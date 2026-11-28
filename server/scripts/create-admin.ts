import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import bcrypt from 'bcryptjs';
import { runMigrations } from '../src/database/migrate.ts';
import { runSeed } from '../src/database/seed.ts';
import { closeDb, execute, queryOne } from '../src/database/db.ts';

async function main() {
  await runMigrations();
  await runSeed();

  const rl = readline.createInterface({ input, output });
  try {
    const email = (await rl.question('Super Admin Email [admin@ubutumire.rw]: ')).trim() || 'admin@ubutumire.rw';
    const firstName = (await rl.question('First Name [Platform]: ')).trim() || 'Platform';
    const lastName = (await rl.question('Last Name [Administrator]: ')).trim() || 'Administrator';
    const password = (await rl.question('Password (min 8 chars): ')).trim();

    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    const adminRole = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', ['super_admin']);
    if (!adminRole) throw new Error('super_admin role missing.');

    const existing = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [email]);
    const passwordHash = await bcrypt.hash(password, 12);

    if (existing) {
      await execute('UPDATE users SET password_hash = ?, status = ?, must_change_password = 0 WHERE id = ?', [
        passwordHash,
        'active',
        existing.id,
      ]);
      const hasRole = await queryOne<{ user_id: number }>(
        'SELECT user_id FROM user_roles WHERE user_id = ? AND role_id = ?',
        [existing.id, adminRole.id],
      );
      if (!hasRole) {
        await execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [existing.id, adminRole.id]);
      }
      console.log(`Updated Super Admin account: ${email}`);
    } else {
      const res = await execute(
        `INSERT INTO users (first_name, last_name, email, country, preferred_language, password_hash, status, email_verified, must_change_password)
         VALUES (?, ?, ?, 'Rwanda', 'en', ?, 'active', 1, 0)`,
        [firstName, lastName, email, passwordHash],
      );
      await execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [res.insertId, adminRole.id]);
      console.log(`Created Super Admin account: ${email}`);
    }
  } finally {
    rl.close();
    await closeDb();
  }
}

main().catch((err) => {
  console.error('Admin creation failed:', err.message);
  process.exit(1);
});
