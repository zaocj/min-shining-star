import { expect, test } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { migrateDatabase, planMigrations } from '../src/lib/db/migrate';
import { buildInvitationData } from '../src/lib/content/view-model';
import { publishedSnapshotSchema } from '../src/lib/content/snapshot';
import { COUPLE_TEMPLATE, PARENTS_TEMPLATE } from '../src/templates/manifest';
import { fixtureTable, fixtureV2 } from './fixtures';

test('fresh database receives all Drizzle migrations cleanly and idempotently', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shining-star-mig-fresh-'));
  const dbPath = join(dir, 'fresh.db');
  const db = new Database(dbPath);
  try {
    const firstPlan = planMigrations(db);
    expect(firstPlan.adoptBaseline).toBe(false);
    expect(firstPlan.pendingTags).toEqual(['0000_baseline', '0001_users_owner_snapshot', '0002_data_v3_and_snapshots']);

    migrateDatabase(db);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>).map((r) => r.name);
    expect(tables.includes('users')).toBeTruthy();
    expect(tables.includes('invitations')).toBeTruthy();

    const secondPlan = planMigrations(db);
    expect(secondPlan.adoptBaseline).toBe(false);
    expect(secondPlan.pendingTags).toEqual([]);
    migrateDatabase(db);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('legacy pre-baseline database adopts baseline, renames templates, upgrades v2→v3, backfills snapshots and creates one backup', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shining-star-mig-legacy-'));
  const dbPath = join(dir, 'legacy.db');
  const db = new Database(dbPath);
  try {
    // 模拟旧库：没有 album_slug 列，__drizzle_migrations 里有历史时间戳。
    db.exec(fixtureTable.replace('album_slug TEXT, ', ''));
    db.exec('CREATE TABLE "__drizzle_migrations" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)');
    db.prepare('INSERT INTO "__drizzle_migrations" (hash, created_at) VALUES (?, ?)').run('old-hash', 1700000000000);

    const coupleV2 = fixtureV2('couple');
    const brideV2 = fixtureV2('bride-parents');
    const insert = db.prepare(`INSERT INTO invitations
      (slug,status,template_key,template_version,content_version,content,template_options,noindex,wedding_date,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
    insert.run(coupleV2.slug, 'published', coupleV2.templateKey, 1, 2, coupleV2.content, coupleV2.templateOptions, 1, '2027-01-01', 1, 1);
    insert.run(brideV2.slug, 'draft', brideV2.templateKey, 1, 2, brideV2.content, brideV2.templateOptions, 1, '2027-01-02', 1, 1);
    insert.run('legacy-4abc', 'published', 'classic-red', 1, 1, JSON.stringify({ groom: { name: '甲' }, bride: { name: '乙' } }), null, 1, '2027-01-01', 1, 1);
    db.close();

    const run = (...args: string[]) => spawnSync(process.execPath, ['--experimental-strip-types', resolve('scripts/db-migrate.ts'), ...args], {
      cwd: dir, env: { ...process.env, DATABASE_PATH: dbPath }, encoding: 'utf8',
    });

    const dry = run('--dry-run');
    expect(dry.status, dry.stderr).toBe(0);
    expect(dry.stdout).toMatch(/dry-run/);

    const applied = run();
    expect(applied.status, applied.stderr).toBe(0);
    expect(applied.stdout).toMatch(/已备份/);
    expect(readdirSync(join(dir, 'backups')).length).toBe(1);

    // 再次执行为幂等 no-op，不再产生备份。
    const noop = run();
    expect(noop.status, noop.stderr).toBe(0);
    expect(noop.stdout).toMatch(/已是最新/);
    expect(readdirSync(join(dir, 'backups')).length).toBe(1);

    const verify = new Database(dbPath, { readonly: true });
    try {
      const rows = verify.prepare('SELECT slug, status, template_key, content_version, content, published_snapshot FROM invitations ORDER BY id').all() as Array<{
        slug: string; status: string; template_key: string; content_version: number; content: string; published_snapshot: string | null;
      }>;
      expect(rows[0].template_key).toBe(COUPLE_TEMPLATE);
      expect(rows[0].content_version).toBe(3);
      expect('people' in JSON.parse(rows[0].content)).toBe(false);
      expect(rows[0].published_snapshot).toBeTruthy();
      const snap0 = publishedSnapshotSchema.parse(JSON.parse(rows[0].published_snapshot!));
      const dto = buildInvitationData({
        slug: rows[0].slug, albumSlug: null, noindex: true,
        templateKey: snap0.templateKey, templateVersion: snap0.templateVersion, contentVersion: snap0.contentVersion,
        content: snap0.content, templateOptions: snap0.templateOptions,
        shareTitle: snap0.shareTitle, shareDescription: snap0.shareDescription, shareImageUrl: snap0.shareImageUrl,
      });
      expect(dto.templateId).toBe(COUPLE_TEMPLATE);
      expect(dto.people[0].label).toBe('新郎');

      // draft 记录已升级到 v3 与新模板 key，但没有 published_snapshot。
      expect(rows[1].template_key).toBe(PARENTS_TEMPLATE);
      expect(rows[1].content_version).toBe(3);
      expect(rows[1].published_snapshot).toBeNull();

      // classic-red 旧记录保持 template_key='classic-red' 且已回填快照。
      expect(rows[2].template_key).toBe('classic-red');
      expect(rows[2].content_version).toBe(1);
      expect(rows[2].published_snapshot).toBeTruthy();
      expect(JSON.parse(rows[2].published_snapshot!).templateKey).toBe('classic-red');
    } finally {
      verify.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
