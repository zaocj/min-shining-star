import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate as drizzleMigrate } from 'drizzle-orm/better-sqlite3/migrator';

export const DEFAULT_MIGRATIONS_FOLDER = resolve(new URL('../../../drizzle', import.meta.url).pathname);

interface JournalEntry {
  idx: number;
  tag: string;
  when: number;
}

function readJournal(migrationsFolder: string): JournalEntry[] {
  const raw = readFileSync(join(migrationsFolder, 'meta/_journal.json'), 'utf8');
  return (JSON.parse(raw) as { entries: JournalEntry[] }).entries;
}

function tableExists(sqlite: Database.Database, name: string): boolean {
  const row = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  return row !== undefined;
}

function getLastAppliedTimestamp(sqlite: Database.Database): number | null {
  if (!tableExists(sqlite, '__drizzle_migrations')) return null;
  const row = sqlite.prepare('SELECT created_at FROM "__drizzle_migrations" ORDER BY created_at DESC LIMIT 1').get() as { created_at: number | string } | undefined;
  return row ? Number(row.created_at) : null;
}

export interface MigrationPlan {
  adoptBaseline: boolean;
  addAlbumSlugColumn: boolean;
  pendingTags: string[];
}

/** 计算给定数据库待执行的迁移，不产生任何写操作。 */
export function planMigrations(sqlite: Database.Database, migrationsFolder = DEFAULT_MIGRATIONS_FOLDER): MigrationPlan {
  const entries = readJournal(migrationsFolder);
  if (entries.length === 0) return { adoptBaseline: false, addAlbumSlugColumn: false, pendingTags: [] };

  const baseline = entries[0];
  const hasInvitations = tableExists(sqlite, 'invitations');
  const lastApplied = getLastAppliedTimestamp(sqlite);
  const adoptBaseline = hasInvitations && (lastApplied === null || lastApplied < baseline.when);

  let addAlbumSlugColumn = false;
  if (adoptBaseline) {
    const columns = sqlite.pragma('table_info(invitations)') as Array<{ name: string }>;
    addAlbumSlugColumn = !columns.some((col) => col.name === 'album_slug');
  }

  const effectiveLast = adoptBaseline ? baseline.when : lastApplied;
  const pendingTags = entries
    .filter((entry) => effectiveLast === null || entry.when > effectiveLast)
    .map((entry) => entry.tag);

  return { adoptBaseline, addAlbumSlugColumn, pendingTags };
}

/**
 * 接管基线并执行 Drizzle 迁移：
 * - 新建空库：顺序执行 0000_baseline 及后续所有迁移；
 * - 已有旧库（尚无 0000_baseline 记录）：先补齐 album_slug（如缺失）并登记 0000_baseline，再顺序执行 0001+；
 * - 已接管库：幂等跳过已执行迁移，仅执行新增迁移。
 */
export function migrateDatabase(sqlite: Database.Database, migrationsFolder = DEFAULT_MIGRATIONS_FOLDER): MigrationPlan {
  const plan = planMigrations(sqlite, migrationsFolder);
  if (!plan.adoptBaseline && plan.pendingTags.length === 0) return plan;

  if (plan.adoptBaseline) {
    const baseline = readJournal(migrationsFolder)[0];
    const baselineSql = readFileSync(join(migrationsFolder, `${baseline.tag}.sql`), 'utf8');
    const hash = createHash('sha256').update(baselineSql).digest('hex');
    sqlite.transaction(() => {
      if (plan.addAlbumSlugColumn) {
        sqlite.exec('ALTER TABLE `invitations` ADD COLUMN `album_slug` TEXT;');
      }
      sqlite.exec(`CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at numeric
      )`);
      sqlite.prepare('INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (?, ?)').run(hash, baseline.when);
    })();
  }

  if (plan.pendingTags.length > 0) {
    drizzleMigrate(drizzle(sqlite), { migrationsFolder });
  }
  return plan;
}
