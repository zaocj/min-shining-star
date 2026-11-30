import { expect, test } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { fixture, initTestDb } from './fixtures';
import { buildInvitationData } from '../src/lib/content/view-model';
import type { ImportRecordInput } from '../src/lib/content/invitation-schema';

test('import dry-run, transaction update, snapshot population, idempotence, backup and collision guard', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shining-star-import-'));
  const databasePath = join(dir, 'test.db'); const jsonFile = join(dir, 'invitations.json');
  const db = new Database(databasePath); initTestDb(db);
  const row = fixture(); const data = buildInvitationData(row);
  const record: ImportRecordInput = {
    slug: row.slug, albumSlug: row.albumSlug, templateId: row.templateKey, templateVersion: 1, contentVersion: 3,
    content: JSON.parse(row.content as string), templateOptions: data.templateOptions, shareTitle: null, shareDescription: null,
    shareImage: { ...data.meta.image, url: 'https://image.minvitation.site/custom-cover.jpg', width: 1200, height: 630 }, noindex: true,
  };
  const run = (...flags: string[]) => spawnSync(process.execPath, ['--experimental-strip-types', resolve('scripts/invitation-import.ts'), jsonFile, ...flags], {
    cwd: dir, env: { ...process.env, DATABASE_PATH: databasePath }, encoding: 'utf8',
  });
  const count = () => (db.prepare('SELECT count(*) as n FROM invitations').get() as { n: number }).n;
  try {
    writeFileSync(jsonFile, JSON.stringify([record]));
    expect(run().status).toBe(0); expect(count()).toBe(0);
    const imported = run('--apply', '--publish'); expect(imported.status, imported.stderr).toBe(0); expect(imported.stdout).toMatch(/备份/); expect(count()).toBe(1);
    expect(run('--apply', '--publish').status).toBe(0); expect(count()).toBe(1);
    const stored = db.prepare('SELECT status,content,album_slug,published_snapshot FROM invitations').get() as {
      status: string; content: string; album_slug: string | null; published_snapshot: string | null;
    };
    expect(stored.status).toBe('published'); expect(JSON.parse(stored.content).shareImage.width).toBe(1200);
    expect(stored.album_slug).toBe(row.albumSlug);
    expect(stored.published_snapshot).toBeTruthy();
    expect(JSON.parse(stored.published_snapshot!).contentVersion).toBe(3);
    expect(JSON.parse(stored.published_snapshot!).templateKey).toBe(row.templateKey);
    delete record.albumSlug; writeFileSync(jsonFile, JSON.stringify([record]));
    expect(run('--apply').status).toBe(0);
    expect((db.prepare('SELECT album_slug FROM invitations').get() as { album_slug: string | null }).album_slug).toBe(row.albumSlug);
    record.albumSlug = null; writeFileSync(jsonFile, JSON.stringify([record]));
    expect(run('--apply').status).toBe(0);
    expect((db.prepare('SELECT album_slug FROM invitations').get() as { album_slug: string | null }).album_slug).toBeNull();
    record.albumSlug = '../invalid'; writeFileSync(jsonFile, JSON.stringify([record]));
    expect(run('--apply').status).not.toBe(0);
    expect((db.prepare('SELECT album_slug FROM invitations').get() as { album_slug: string | null }).album_slug).toBeNull();
    delete record.albumSlug;
    (record.content as { groom: { name: string } }).groom.name = '另一个新人'; writeFileSync(jsonFile, JSON.stringify([record]));
    expect(run('--apply').status).not.toBe(0); expect(count()).toBe(1);
    expect(JSON.parse((db.prepare('SELECT content FROM invitations').get() as { content: string }).content).groom.name).toBe('测试新郎');
  } finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
});
