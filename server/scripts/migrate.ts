import { runMigrations } from '../src/database/migrate.ts';
import { closeDb } from '../src/database/db.ts';

async function main() {
  console.log('Running UBUTUMIRE PLUS database migrations...');
  await runMigrations();
  console.log('Migrations completed successfully.');
  await closeDb();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
