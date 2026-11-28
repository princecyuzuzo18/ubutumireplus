import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { env } from './server/src/config/env.ts';
import { createApiApp } from './server/src/app.ts';
import { runMigrations } from './server/src/database/migrate.ts';
import { runSeed } from './server/src/database/seed.ts';
import { startReminderWorker, stopReminderWorker } from './server/src/services/reminderEngine.ts';

async function bootstrap() {
  await runMigrations();
  await runSeed();
  startReminderWorker();

  const app = createApiApp();

  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`UBUTUMIRE PLUS server running on http://0.0.0.0:${env.port} (${env.dbDriver} mode)`);
  });

  const shutdown = () => {
    stopReminderWorker();
    server.close(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start UBUTUMIRE PLUS server:', err);
  process.exit(1);
});
