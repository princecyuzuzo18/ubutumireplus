import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';
import { env } from '../config/env.ts';

export interface RunResult {
  insertId: number;
  affectedRows: number;
}

interface TxContext {
  driver: 'sqlite' | 'mariadb';
  conn?: mysql.PoolConnection;
}

const txStorage = new AsyncLocalStorage<TxContext>();
let sqliteTxChain: Promise<void> = Promise.resolve();

let sqliteInstance: DatabaseSync | null = null;
let mariadbPool: mysql.Pool | null = null;

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function getSqliteDb(): DatabaseSync {
  if (!sqliteInstance) {
    ensureDir(path.dirname(env.sqlitePath));
    sqliteInstance = new DatabaseSync(env.sqlitePath);
    sqliteInstance.exec('PRAGMA foreign_keys = ON;');
    sqliteInstance.exec('PRAGMA journal_mode = WAL;');
  }
  return sqliteInstance;
}

export function getMariaDbPool(): mysql.Pool {
  if (!mariadbPool) {
    mariadbPool = mysql.createPool({
      host: env.dbHost,
      port: env.dbPort,
      user: env.dbUser,
      password: env.dbPassword,
      database: env.dbName,
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
      multipleStatements: true,
    });
  }
  return mariadbPool;
}

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const ctx = txStorage.getStore();
  if (env.dbDriver === 'mariadb') {
    const executor = ctx?.driver === 'mariadb' && ctx.conn ? ctx.conn : getMariaDbPool();
    const [rows] = await executor.execute(sql, params as any[]);
    return rows as T[];
  }
  const stmt = getSqliteDb().prepare(sql);
  const rows = stmt.all(...(params as (string | number | null | Uint8Array)[]));
  return rows as T[];
}

export async function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function execute(sql: string, params: unknown[] = []): Promise<RunResult> {
  const ctx = txStorage.getStore();
  if (env.dbDriver === 'mariadb') {
    const executor = ctx?.driver === 'mariadb' && ctx.conn ? ctx.conn : getMariaDbPool();
    const [res] = await executor.execute<mysql.ResultSetHeader>(sql, params as any[]);
    return {
      insertId: Number(res.insertId || 0),
      affectedRows: Number(res.affectedRows || 0),
    };
  }
  const stmt = getSqliteDb().prepare(sql);
  const res = stmt.run(...(params as (string | number | null | Uint8Array)[]));
  return {
    insertId: Number(res.lastInsertRowid || 0),
    affectedRows: Number(res.changes || 0),
  };
}

export async function withTransaction<T>(fn: () => Promise<T>): Promise<T> {
  const existingCtx = txStorage.getStore();
  if (existingCtx) {
    return fn();
  }

  if (env.dbDriver === 'mariadb') {
    const conn = await getMariaDbPool().getConnection();
    await conn.beginTransaction();
    try {
      const result = await txStorage.run({ driver: 'mariadb', conn }, fn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  let releaseLock!: () => void;
  const previousLock = sqliteTxChain;
  sqliteTxChain = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  await previousLock;

  const db = getSqliteDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = await txStorage.run({ driver: 'sqlite' }, fn);
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors if transaction already aborted
    }
    throw err;
  } finally {
    releaseLock();
  }
}

export async function execRaw(sql: string): Promise<void> {
  if (env.dbDriver === 'mariadb') {
    await getMariaDbPool().query(sql);
    return;
  }
  getSqliteDb().exec(sql);
}

export function nowSql(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export async function closeDb(): Promise<void> {
  if (sqliteInstance) {
    sqliteInstance.close();
    sqliteInstance = null;
  }
  if (mariadbPool) {
    await mariadbPool.end();
    mariadbPool = null;
  }
}
