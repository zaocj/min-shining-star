import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import Database from 'better-sqlite3';
import { DEFAULT_MIGRATIONS_FOLDER, migrateDatabase, planMigrations } from '../src/lib/db/migrate.ts';

async function main() {
  const { values, positionals } = parseArgs({
    options: { 'dry-run': { type: 'boolean', default: false } },
    allowPositionals: true,
  });
  if (positionals.length > 0) {
    throw new Error('用法：npm run db:migrate -- [--dry-run]');
  }
  if (!process.env.DATABASE_PATH) {
    throw new Error('缺少 DATABASE_PATH，请在 .env 或进程环境中配置。');
  }

  const databasePath = resolve(process.env.DATABASE_PATH);
  const existed = existsSync(databasePath) && statSync(databasePath).size > 0;
  if (!existed && values['dry-run']) {
    console.log(`数据库尚未创建：${databasePath}。正式执行时将创建并应用全部迁移。`);
    return;
  }

  mkdirSync(dirname(databasePath), { recursive: true });
  const sqlite = new Database(databasePath);
  try {
    sqlite.pragma('busy_timeout = 5000');
    sqlite.pragma('foreign_keys = ON');

    const plan = planMigrations(sqlite, DEFAULT_MIGRATIONS_FOLDER);
    if (!plan.adoptBaseline && plan.pendingTags.length === 0) {
      console.log('数据库已是最新，无需迁移。');
      return;
    }

    if (plan.adoptBaseline) {
      console.log(`检测到既有旧库：将登记基线迁移${plan.addAlbumSlugColumn ? '（并补齐 album_slug 列）' : ''}。`);
    }
    if (plan.pendingTags.length > 0) {
      console.log(`待执行迁移：${plan.pendingTags.join(', ')}`);
    }

    if (values['dry-run']) {
      console.log('dry-run 完成，数据库未修改。');
      return;
    }

    if (existed) {
      const backupDir = resolve(dirname(databasePath), 'backups');
      mkdirSync(backupDir, { recursive: true });
      const backupPath = resolve(backupDir, `before-migrate-${Date.now()}-${randomUUID()}.db`);
      await sqlite.backup(backupPath);
      console.log(`已备份：${backupPath}`);
    }

    migrateDatabase(sqlite, DEFAULT_MIGRATIONS_FOLDER);
    console.log('数据库迁移完成。');
  } finally {
    sqlite.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
