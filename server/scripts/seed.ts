import { runMigrations } from '../src/database/migrate.ts';
import { runSeed } from '../src/database/seed.ts';
import { closeDb } from '../src/database/db.ts';

async function main() {
  console.log('Seeding UBUTUMIRE PLUS database...');
  await runMigrations();
  await runSeed();
  console.log('Seed completed successfully.');
  await closeDb();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
