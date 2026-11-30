import { expect, test } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { albumSlugSchema } from '../src/lib/content/invitation-schema';
import { fixture, fixtureTable } from './fixtures';

test('album migration backs up once and assignment shares stable photo slugs without changing content', () => {
  const directory = mkdtempSync(join(tmpdir(), 'shining-star-albums-'));
  const path = join(directory, 'test.db');
  const db = new Database(path);
  db.exec(fixtureTable.replace('album_slug TEXT, ', ''));
  const rows = [fixture('groom-parents'), fixture('bride-parents')];
  const insert = db.prepare('INSERT INTO invitations (slug,template_key,content,wedding_date,created_at,updated_at) VALUES (?,?,?,?,?,?)');
  for (const row of rows) insert.run(row.slug, row.templateKey, row.content, '2027-01-01', 1, 1);
  const run = (...args: string[]) => spawnSync(process.execPath, ['--experimental-strip-types', resolve('scripts/albums.ts'), ...args], {
    cwd: directory, env: { ...process.env, DATABASE_PATH: path }, encoding: 'utf8',
  });
  const hasColumn = () => (db.pragma('table_info(invitations)') as Array<{ name: string }>).some((column) => column.name === 'album_slug');
  const albums = () => (db.prepare('SELECT album_slug FROM invitations ORDER BY id').all() as Array<{ album_slug: string | null }>).map((row) => row.album_slug);
  try {
    expect(run('migrate').status).toBe(0); expect(hasColumn()).toBe(false);
    const migration = run('migrate', '--apply'); expect(migration.status, migration.stderr).toBe(0);
    expect(hasColumn()).toBe(true); expect(albums()).toEqual([null, null]);
    const backup = readdirSync(join(directory, 'backups'))[0];
    const snapshot = new Database(join(directory, 'backups', backup), { readonly: true });
    expect((snapshot.pragma('table_info(invitations)') as Array<{ name: string }>).some((column) => column.name === 'album_slug')).toBe(false);
    expect((snapshot.prepare('SELECT count(*) AS n FROM invitations').get() as { n: number }).n).toBe(2); snapshot.close();
    expect(run('migrate', '--apply').status).toBe(0); expect(readdirSync(join(directory, 'backups')).length).toBe(1);
    const slugs = rows.map((row) => row.slug);
    expect(run('assign', ...slugs).status).toBe(0); expect(albums()).toEqual([null, null]);
    expect(run('assign', slugs[0], 'sunknown12345', '--apply').status).not.toBe(0); expect(albums()).toEqual([null, null]);
    const assignment = run('assign', ...slugs, '--apply'); expect(assignment.status, assignment.stderr).toBe(0);
    const album = albums()[0]; expect(albumSlugSchema.safeParse(album).success).toBeTruthy();
    expect(albums()).toEqual([album, album]);
    const backupCount = readdirSync(join(directory, 'backups')).length;
    expect(run('assign', ...slugs, '--apply').status).toBe(0); expect(albums()).toEqual([album, album]);
    expect(readdirSync(join(directory, 'backups')).length).toBe(backupCount);
    expect(run('assign', slugs[1], '--album', 'photoabc123def456', '--apply').status).toBe(0);
    expect(albums()).toEqual([album, 'photoabc123def456']);
    expect(run('assign', ...slugs, '--apply').status).not.toBe(0);
    expect(run('assign', slugs[0], '--album', '../private', '--apply').status).not.toBe(0);
    expect(albums()).toEqual([album, 'photoabc123def456']);
    const stored = db.prepare('SELECT content FROM invitations ORDER BY id').all() as Array<{ content: string }>;
    expect(stored.map((row) => row.content)).toEqual(rows.map((row) => row.content));
  } finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
});
