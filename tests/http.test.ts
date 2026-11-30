import { afterAll, beforeAll, expect, test } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import Database from 'better-sqlite3';
import { fixture, initTestDb, snapshotJson } from './fixtures';

const dir = mkdtempSync(join(tmpdir(), 'shining-star-http-'));
const cosCalls = join(dir, 'cos-calls.jsonl');
const servers: ChildProcess[] = [];
let base: string; let cosBase: string;
async function startServer(extraEnv: NodeJS.ProcessEnv = {}, preload?: string) {
  const probe = createServer(); await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done));
  const port = (probe.address() as { port: number }).port; await new Promise<void>((done) => probe.close(() => done()));
  const address = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [...(preload ? ['--require', preload] : []), resolve('dist/server/entry.mjs')], {
    cwd: process.cwd(), env: { ...process.env, GALLERY_SOURCE: 'database', NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DATABASE_PATH: join(dir, 'test.db'), SITE_URL: 'https://test.example', ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  servers.push(server);
  let output = '';
  server.stdout?.on('data', (chunk) => { output += chunk; }); server.stderr?.on('data', (chunk) => { output += chunk; });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try { await fetch(address); return address; } catch { if (server.exitCode !== null) throw new Error(output); await new Promise((done) => setTimeout(done, 50)); }
  }
  throw new Error('Standalone server did not start: ' + output);
}
beforeAll(async () => {
  const db = new Database(join(dir, 'test.db')); initTestDb(db);
  const insert = db.prepare(`INSERT INTO invitations
    (slug,album_slug,status,template_key,template_version,content_version,content,template_options,share_image_url,published_snapshot,noindex,wedding_date,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const audience of ['couple', 'groom-parents', 'bride-parents'] as const) {
    const row = fixture(audience);
    insert.run(row.slug, row.albumSlug, 'published', row.templateKey, row.templateVersion, row.contentVersion, row.content, row.templateOptions, row.shareImageUrl, snapshotJson(row), 1, '2027-01-01', 1, 1);
  }
  const row = fixture();
  const snap = snapshotJson(row);
  // 自定义 slug，并且草稿已修改但未重新发布——公开页面与 API 必须继续返回快照中的旧标题与姓名。
  const customDraft = JSON.parse(row.content as string);
  customDraft.groom.name = '未发布的新名字';
  insert.run('alice-and-bob', null, 'published', row.templateKey, row.templateVersion, row.contentVersion, JSON.stringify(customDraft), row.templateOptions, null, snap, 1, '2027-01-01', 1, 1);

  insert.run('sdraftabc1234', row.albumSlug, 'draft', row.templateKey, row.templateVersion, row.contentVersion, row.content, row.templateOptions, null, null, 1, '2027-01-01', 1, 1);
  insert.run('sbrokenab1234', row.albumSlug, 'published', row.templateKey, row.templateVersion, row.contentVersion, '{broken', row.templateOptions, null, '{broken', 1, '2027-01-01', 1, 1);
  insert.run('snoalbum12345', null, 'published', row.templateKey, row.templateVersion, row.contentVersion, row.content, row.templateOptions, null, snap, 1, '2027-01-01', 1, 1);
  insert.run('semptyabc1234', 'photoemptyabc1234', 'published', row.templateKey, row.templateVersion, row.contentVersion, row.content, row.templateOptions, null, snap, 1, '2027-01-01', 1, 1);
  insert.run('sbadalbum1234', '../other-album', 'published', row.templateKey, row.templateVersion, row.contentVersion, row.content, row.templateOptions, null, snap, 1, '2027-01-01', 1, 1);
  for (const [slug, audience] of [['sdemodata1234', 'couple'], ['sdemopar12345', 'groom-parents']] as const) {
    const demo = fixture(audience); const content = JSON.parse(demo.content as string);
    const cover = { url: 'https://images.example.com/demo-cover.jpg', width: 900, height: 1200, alt: '演示封面' };
    content.media = { cover, groomAvatarUrl: 'https://images.example.com/groom.jpg', brideAvatarUrl: 'https://images.example.com/bride.jpg' };
    content.shareImage = cover; content.legal = null; content.gallery = [];
    demo.content = JSON.stringify(content);
    demo.shareImageUrl = cover.url;
    insert.run(slug, demo.albumSlug, 'published', demo.templateKey, demo.templateVersion, demo.contentVersion, demo.content, demo.templateOptions, cover.url, snapshotJson(demo), 1, '2027-01-01', 1, 1);
  }
  const legacySnapshot = JSON.stringify({
    templateKey: 'classic-red', templateVersion: 1, contentVersion: 1,
    content: JSON.parse(row.content as string), templateOptions: null,
    shareTitle: null, shareDescription: null, shareImageUrl: null,
  });
  insert.run('legacy-4abc', null, 'published', 'classic-red', 1, 1, row.content, null, null, legacySnapshot, 1, '2027-01-01', 1, 1);
  db.close();
  base = await startServer();
  // Replace only the external SDK transport in this child process; exercise the built API and SSR.
  const preload = join(dir, 'cos-stub.cjs');
  const sdk = createRequire(import.meta.url).resolve('cos-nodejs-sdk-v5');
  writeFileSync(preload, `
    const COS = require(${JSON.stringify(sdk)});
    const assert = require('node:assert/strict');
    COS.prototype.getBucket = async function (params) {
      assert.equal(params.Bucket, 'photos-1250000000');
      assert.equal(params.Region, 'ap-guangzhou');
      assert.ok(params.Prefix.startsWith('usersphotos/photo'));
      require('node:fs').appendFileSync(${JSON.stringify(cosCalls)}, JSON.stringify(params.Prefix) + '\\n');
      if (params.Prefix === 'usersphotos/photoerr123abc456/') throw new Error('AccessDenied');
      const names = params.Prefix === 'usersphotos/photoabc123def456/' ? ['10.png', '2.png'] : [];
      return { Contents: names.map((name) => ({ Key: params.Prefix + name, ETag: 'v1', Size: '100' })), IsTruncated: 'false' };
    };
    COS.prototype.getObject = async function () {
      throw new Error('Gallery listing must not download image contents');
    };
    COS.prototype.putObject = async function (params) {
      assert.equal(params.Bucket, 'photos-1250000000');
      assert.equal(params.Region, 'ap-guangzhou');
      assert.ok(params.Key.startsWith('uploads/'));
      return { ETag: '"uploaded-v1"' };
    };
  `);
  cosBase = await startServer({ GALLERY_SOURCE: 'cos', UPLOAD_STORAGE: 'cos', COS_SECRET_ID: 'test-secret-id', COS_SECRET_KEY: 'test-secret-key', COS_BUCKET: 'photos-1250000000', COS_REGION: 'ap-guangzhou', COS_PUBLIC_BASE_URL: 'https://images.example.com' }, preload);
});
afterAll(async () => {
  await Promise.all(servers.map(async (server) => { if (server.exitCode === null) { server.kill(); await new Promise((done) => server.once('exit', done)); } }));
  rmSync(dir, { recursive: true, force: true });
});

test('COS uses the stored album slug in API and SSR, shares albums and isolates missing, empty and invalid albums', async () => {
  const response = await fetch(`${cosBase}/api/v1/invitations/s6jtlzuaybjru`);
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data.gallery.map((photo: { url: string }) => photo.url)).toEqual([
    'https://images.example.com/usersphotos/photoabc123def456/2.png',
    'https://images.example.com/usersphotos/photoabc123def456/10.png',
  ]);
  expect(data.albumSlug).toBe('photoabc123def456');
  expect(Object.keys(data.gallery[0]).sort()).toEqual(['alt', 'url']);
  expect(JSON.stringify(data)).not.toMatch(/test-secret|section_1.webp/);
  const page = await fetch(`${cosBase}/s6jtlzuaybjru`);
  expect(page.status).toBe(200); expect(await page.text()).toMatch(/usersphotos\/photoabc123def456\/2.png/);
  const shared = await fetch(`${cosBase}/api/v1/invitations/s10nxtffcpevs`);
  expect((await shared.json()).data.gallery).toEqual(data.gallery);
  const query = await fetch(`${cosBase}/api/v1/invitations/s6jtlzuaybjru?albumSlug=photoerr123abc456`);
  expect((await query.json()).data.gallery).toEqual(data.gallery);
  const calls = readFileSync(cosCalls, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  expect(calls).toEqual(['usersphotos/photoabc123def456/']);
  const empty = await fetch(`${cosBase}/api/v1/invitations/semptyabc1234`);
  expect(empty.status).toBe(200); expect((await empty.json()).data.gallery).toEqual([]);
  const noAlbum = await fetch(`${cosBase}/api/v1/invitations/snoalbum12345`);
  const missingData = (await noAlbum.json()).data;
  expect(noAlbum.status).toBe(200); expect(missingData.albumSlug).toBeNull(); expect(missingData.gallery).toEqual([]);
  const emptyPage = await fetch(`${cosBase}/semptyabc1234`);
  expect(await emptyPage.text()).not.toMatch(/aria-label="婚礼相册"/);
  expect((await fetch(`${cosBase}/api/v1/invitations/sbadalbum1234`)).status).toBe(500);
  const failed = await fetch(`${cosBase}/api/v1/invitations/sddlh4zxebmfx`);
  expect(failed.status).toBe(500); expect((await failed.json()).error.code).toBe('INVITATION_UNAVAILABLE');
  for (const slug of ['unknown', 'sdraftabc1234']) expect((await fetch(`${cosBase}/api/v1/invitations/${slug}`)).status).toBe(404);
});

test('custom slugs work in both SSR and API, and draft edits never leak into published snapshot', async () => {
  const apiRes = await fetch(`${base}/api/v1/invitations/alice-and-bob`);
  expect(apiRes.status).toBe(200);
  const { data } = await apiRes.json();
  expect(data.slug).toBe('alice-and-bob');
  expect(data.people[0].name).toBe('测试新郎');
  expect(JSON.stringify(data)).not.toMatch(/未发布的新名字/);

  const pageRes = await fetch(`${base}/alice-and-bob`);
  expect(pageRes.status).toBe(200);
  const html = await pageRes.text();
  expect(html).toMatch(/测试新郎/);
  expect(html).not.toMatch(/未发布的新名字/);
  expect(html).toMatch(/https:\/\/test\.example\/alice-and-bob/);
});

test('API returns full data for all three independent slugs and keeps media URLs', async () => {
  const results = await Promise.all(['sddlh4zxebmfx', 's10nxtffcpevs', 's6jtlzuaybjru'].map(async (slug) => {
    const response = await fetch(`${base}/api/v1/invitations/${slug}`); expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const { data } = await response.json(); expect(data.slug).toBe(slug); expect(data.gallery.length).toBe(1); expect(data.meta).toBeTruthy(); return data;
  }));
  expect(results[1].templateId).toBe(results[2].templateId); expect(results[2].people[0].label).toBe('女儿');
  expect(JSON.stringify(results[2])).not.toMatch(/测试父亲|测试母亲|previewToken|DATABASE_PATH/);
});

test('SSR serves meaningful static HTML and metadata, with legacy pages intact', async () => {
  const response = await fetch(`${base}/s6jtlzuaybjru`); const html = await response.text();
  expect(response.status).toBe(200); expect(response.headers.get('cache-control')!).toMatch(/s-maxage=60/);
  expect(html).toMatch(/女方测试场地/); expect(html).toMatch(/2027年1月2日/); expect(html).toMatch(/<title>[^<]*测试新娘/);
  expect(html).toMatch(/https:\/\/test\.example\/s6jtlzuaybjru/); expect(html).toMatch(/og:image/);
  expect(html).not.toMatch(/测试父亲|测试母亲/); expect(html).toMatch(/<main[^>]*invitation-content/);
  const legacy = await fetch(`${base}/legacy-4abc`); expect(legacy.status).toBe(200); expect(await legacy.text()).toMatch(/测试新郎/);
});

test('both templates render independent demo media, preload and metadata without old portraits or legal details', async () => {
  for (const slug of ['sdemodata1234', 'sdemopar12345']) {
    const response = await fetch(`${base}/${slug}`); expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toMatch(/rel="preload"[^>]*href="https:\/\/images\.example\.com\/demo-cover\.jpg"/);
    expect(html).toMatch(/src="https:\/\/images\.example\.com\/demo-cover\.jpg"/);
    expect(html).not.toMatch(/myphotos\/(?:header|groom_avatar|bride_avatar|share-cover)|测试备案号|测试主办者/);
  }
});

test('queries cannot switch audience; API and error states retain proper methods and caching', async () => {
  const response = await fetch(`${base}/api/v1/invitations/s6jtlzuaybjru?from=groom-parents`);
  expect((await response.json()).data.audience).toBe('bride-parents');
  for (const slug of ['unknown', 'sdraftabc1234', 'legacy-4abc', 'admin', 'editor']) {
    const missing = await fetch(`${base}/api/v1/invitations/${slug}`); expect(missing.status).toBe(404); expect(missing.headers.get('cache-control')).toBe('no-store');
  }
  const broken = await fetch(`${base}/api/v1/invitations/sbrokenab1234`); expect(broken.status).toBe(500); expect((await broken.json()).error.code).toBe('INVITATION_UNAVAILABLE');
  const post = await fetch(`${base}/api/v1/invitations/sddlh4zxebmfx`, { method: 'POST' }); expect(post.status).toBe(405); expect(post.headers.get('allow')).toBe('GET, HEAD');
  const head = await fetch(`${base}/api/v1/invitations/sddlh4zxebmfx`, { method: 'HEAD' }); expect(head.status).toBe(200); expect(await head.text()).toBe('');
  for (const suffix of ['?x=1', '']) {
    const page = await fetch(`${base}/sddlh4zxebmfx${suffix}`, { headers: { Cookie: 'test=1' } }); expect(page.headers.get('cache-control')).toBe('no-store');
  }
});

test('homepage style filters, legacy gallery redirect, interactive preview and raw preview frames work end-to-end', async () => {
  const home = await fetch(`${base}/`);
  expect(home.status).toBe(200);
  const homeHtml = await home.text();
  expect(homeHtml).toContain('精选请柬模板');
  expect(homeHtml).not.toMatch(/模板广场|按婚礼色系筛选/);
  expect(homeHtml).toContain('/templates/couple-classic');
  for (const templateName of ['中式红 · 新人版', '中式红 · 父母版', '森系自然 · 花环庄园', '星空夜幕 · 鎏金星轨', '水墨国风 · 展卷婚书', '法式复古 · 勃艮第庄园']) {
    expect(homeHtml).toContain(templateName);
  }

  const params = new URLSearchParams({ category: '星空浪漫' });
  const gallery = await fetch(`${base}/templates?${params}&palette=navy`, { redirect: 'manual' });
  expect(gallery.status).toBe(301);
  expect(gallery.headers.get('location')).toBe(`/?${params}#collection`);

  const byCategory = await fetch(`${base}/?${params}`);
  expect(byCategory.status).toBe(200);
  const catHtml = await byCategory.text();
  expect(catHtml).toMatch(/星空夜幕 · 鎏金星轨/);
  const visibleCards = (catHtml.match(/<article\b[^>]*>/g) ?? []).filter((tag) => !/\shidden(?:\s|=|>)/.test(tag));
  expect(visibleCards).toHaveLength(1);
  expect(visibleCards[0]).toContain('data-category="星空浪漫"');

  for (const key of ['forest-garden', 'starry-night', 'ink-wash', 'french-vintage']) {
    const res = await fetch(`${base}/preview/template/${key}?opening=none`);
    expect(res.status, key).toBe(200);
    const html = await res.text();
    expect(html).toMatch(new RegExp(`data-template="${key}"`));
    expect(html).toMatch(/林屿/);
    expect(html).toMatch(/苏念安/);
    expect(html).toMatch(/婚礼仪式/);
    expect(html).not.toContain('picsum.photos');
  }

  const previewShell = await fetch(`${base}/templates/parents-classic?audience=bride-parents`);
  expect(previewShell.status).toBe(200);
  expect(await previewShell.text()).toMatch(/中式红 · 父母版/);

  const previewFrame = await fetch(`${base}/preview/template/parents-classic?audience=bride-parents&opening=none`);
  expect(previewFrame.status).toBe(200);
  expect(previewFrame.headers.get('cache-control')).toBe('no-store');
  expect(previewFrame.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  const frameHtml = await previewFrame.text();
  expect(frameHtml).toMatch(/noindex, nofollow/);
  expect(frameHtml).toMatch(/苏念安/);
  expect(frameHtml).toMatch(/女儿/);
  expect(frameHtml).toMatch(/data-opened="true"/);
  expect(frameHtml).not.toMatch(/myphotos|林建国|周婉清/);

  const editorEntry = await fetch(`${base}/editor/new?template=couple-classic`);
  expect(editorEntry.status).toBe(200);
  expect(await editorEntry.text()).toMatch(/中式红 · 新人版/);

  const aliasRedirect = await fetch(`${base}/templates/tc00ufeo7r67y`, { redirect: 'manual' });
  expect(aliasRedirect.status).toBe(302);
  expect(aliasRedirect.headers.get('location')).toBe('/templates/couple-classic');

  expect((await fetch(`${base}/templates/non-existent`)).status).toBe(404);
  expect((await fetch(`${base}/preview/template/non-existent`)).status).toBe(404);
  expect((await fetch(`${base}/editor/new?template=non-existent`)).status).toBe(404);
});

test('full editor flow: slug check, live preview, draft isolation, publish to /i/[slug], snapshot isolation and unpublish', async () => {
  // 1. Slug 格式与唯一性校验
  const okSlug = await (await fetch(`${base}/api/v1/slugs/check?slug=mingyuan-shihan`)).json();
  expect(okSlug.data.valid).toBe(true);
  expect(okSlug.data.available).toBe(true);

  const takenSlug = await (await fetch(`${base}/api/v1/slugs/check?slug=alice-and-bob`)).json();
  expect(takenSlug.data.valid).toBe(true);
  expect(takenSlug.data.available).toBe(false);

  const reservedSlug = await (await fetch(`${base}/api/v1/slugs/check?slug=editor`)).json();
  expect(reservedSlug.data.valid).toBe(false);
  expect(reservedSlug.data.available).toBe(false);

  // 2. 构造草稿载荷并测试 POST /preview/live 实时渲染
  const baseRow = fixture();
  const baseContent = JSON.parse(baseRow.content as string);
  baseContent.groom.name = '张明远';
  baseContent.bride.name = '陈诗涵';
  baseContent.legal = null;
  const draftPayload = {
    templateKey: 'forest-garden',
    slug: 'mingyuan-shihan',
    content: baseContent,
    templateOptions: { opening: 'none', autoScroll: false, showCountdown: true, showCalendar: false },
    shareTitle: '张明远 & 陈诗涵 · 森系婚礼请柬',
    shareDescription: '诚邀您见证我们的幸福时刻',
    noindex: true,
  };

  const liveRes = await fetch(`${base}/preview/live`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ ...draftPayload, slug: '' }),
  });
  expect(liveRes.status).toBe(200);
  expect(liveRes.headers.get('cache-control')).toBe('no-store');
  const liveHtml = await liveRes.text();
  expect(liveHtml).toMatch(/data-template="forest-garden"/);
  expect(liveHtml).toMatch(/张明远/);
  expect(liveHtml).toMatch(/陈诗涵/);

  const badLive = await fetch(`${base}/preview/live`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ ...draftPayload, content: { ...baseContent, groom: { name: '' } } }),
  });
  expect(badLive.status).toBe(422);

  // 3. 保存草稿并拿到创建者 Cookie 与 previewToken
  const createRes = await fetch(`${base}/api/v1/editor/invitations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ mode: 'draft', ...draftPayload }),
  });
  expect(createRes.status).toBe(201);
  const setCookie = createRes.headers.get('set-cookie') ?? '';
  expect(setCookie).toMatch(/ss_drafts=/);
  const cookieHeader = setCookie.split(';')[0];
  const created = (await createRes.json()).data as {
    id: number; slug: string; status: string; previewToken: string; previewPath: string; publicPath: string;
  };
  expect(created.status).toBe('draft');
  expect(created.slug).toBe('mingyuan-shihan');
  expect(created.previewToken).toBeTruthy();

  // 重复 slug 创建返回 409
  const dupRes = await fetch(`${base}/api/v1/editor/invitations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ mode: 'draft', ...draftPayload }),
  });
  expect(dupRes.status).toBe(409);

  // 排除自身 ID 时 slug 校验为可用
  const selfSlug = await (await fetch(`${base}/api/v1/slugs/check?slug=mingyuan-shihan&excludeId=${created.id}`)).json();
  expect(selfSlug.data.available).toBe(true);

  // 草稿状态：公开页 /i/{slug} 与 /{slug} 必须返回 404
  expect((await fetch(`${base}/i/mingyuan-shihan`)).status).toBe(404);
  expect((await fetch(`${base}/mingyuan-shihan`)).status).toBe(404);

  // 陌生人无法预览草稿、无法访问编辑器、无法修改
  expect((await fetch(`${base}/preview/draft/${created.id}`)).status).toBe(404);
  expect((await fetch(`${base}/preview/draft/${created.id}?token=wrong-token`)).status).toBe(404);
  expect((await fetch(`${base}/editor/${created.id}`)).status).toBe(403);
  expect((await fetch(`${base}/api/v1/editor/invitations/${created.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ mode: 'publish', ...draftPayload }),
  })).status).toBe(403);

  // 创建者（Cookie 或 ?token=）可以预览草稿、访问编辑器与我的请柬
  const draftByToken = await fetch(`${base}${created.previewPath}`);
  expect(draftByToken.status).toBe(200);
  expect(draftByToken.headers.get('cache-control')).toBe('no-store');
  const draftHtml = await draftByToken.text();
  expect(draftHtml).toMatch(/noindex, nofollow/);
  expect(draftHtml).toMatch(/张明远/);

  const draftByCookie = await fetch(`${base}/preview/draft/${created.id}`, { headers: { Cookie: cookieHeader } });
  expect(draftByCookie.status).toBe(200);

  const editPage = await fetch(`${base}/editor/${created.id}`, { headers: { Cookie: cookieHeader } });
  expect(editPage.status).toBe(200);
  expect(await editPage.text()).toMatch(/张明远/);

  const dashPage = await fetch(`${base}/dashboard`, { headers: { Cookie: cookieHeader } });
  expect(dashPage.status).toBe(200);
  expect(await dashPage.text()).toMatch(/mingyuan-shihan/);

  // 4. 正式发布后，/i/{slug} 与 /{slug} 均可公开访问且带完整 OG Meta
  const pubRes = await fetch(`${base}/api/v1/editor/invitations/${created.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookieHeader },
    body: JSON.stringify({ mode: 'publish', ...draftPayload }),
  });
  expect(pubRes.status).toBe(200);
  expect((await pubRes.json()).data.status).toBe('published');

  for (const path of ['/i/mingyuan-shihan', '/mingyuan-shihan']) {
    const pubPage = await fetch(`${base}${path}`);
    expect(pubPage.status, path).toBe(200);
    const html = await pubPage.text();
    expect(html).toMatch(/张明远 &amp; 陈诗涵 · 森系婚礼请柬/);
    expect(html).toMatch(/property="og:description" content="诚邀您见证我们的幸福时刻"/);
    expect(html).toMatch(/data-template="forest-garden"/);
  }

  // 5. 发布后继续修改并保存草稿，公开页仍保持快照旧数据，仅草稿预览变化
  const editedContent = { ...baseContent, groom: { name: '张明远草稿版' } };
  const saveDraftAgain = await fetch(`${base}/api/v1/editor/invitations/${created.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookieHeader },
    body: JSON.stringify({ mode: 'draft', ...draftPayload, content: editedContent }),
  });
  expect(saveDraftAgain.status).toBe(200);

  const publicAfterEdit = await (await fetch(`${base}/i/mingyuan-shihan`)).text();
  expect(publicAfterEdit).toMatch(/张明远/);
  expect(publicAfterEdit).not.toMatch(/张明远草稿版/);

  const draftAfterEdit = await (await fetch(`${base}/preview/draft/${created.id}`, { headers: { Cookie: cookieHeader } })).text();
  expect(draftAfterEdit).toMatch(/张明远草稿版/);

  // 6. 撤回发布后，公开页立即恢复 404
  const unpubRes = await fetch(`${base}/api/v1/editor/invitations/${created.id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookieHeader },
    body: JSON.stringify({ action: 'unpublish' }),
  });
  expect(unpubRes.status).toBe(200);
  expect((await unpubRes.json()).data.status).toBe('draft');
  expect((await fetch(`${base}/i/mingyuan-shihan`)).status).toBe(404);
});

test('local and COS uploads handle images, audio Range streaming, security rejections and OG URL resolution', async () => {
  // 构造最小合法 PNG (640x480) 与 MP3 (ID3)
  const png = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.writeUInt32BE(13, 8); png.write('IHDR', 12, 'ascii');
  png.writeUInt32BE(640, 16); png.writeUInt32BE(480, 20);
  const mp3 = Buffer.concat([Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x00', 'binary'), Buffer.from('0123456789abcdef'.repeat(4))]);

  // 1. 本地上传图片并直接通过 /uploads/... 读取
  const imgForm = new FormData();
  imgForm.set('kind', 'image');
  imgForm.set('file', new Blob([png], { type: 'image/png' }), 'cover.png');
  const imgUp = await fetch(`${base}/api/v1/editor/uploads`, { method: 'POST', headers: { Origin: base }, body: imgForm });
  expect(imgUp.status).toBe(201);
  const imgData = (await imgUp.json()).data as { url: string; storage: string; width: number; height: number };
  expect(imgData.storage).toBe('local');
  expect(imgData.width).toBe(640);
  expect(imgData.height).toBe(480);
  expect(imgData.url).toMatch(/^\/uploads\/images\/\d{6}\/[a-f0-9]{24}\.png$/);

  const servedImg = await fetch(`${base}${imgData.url}`);
  expect(servedImg.status).toBe(200);
  expect(servedImg.headers.get('content-type')).toBe('image/png');
  expect(servedImg.headers.get('x-content-type-options')).toBe('nosniff');
  expect(servedImg.headers.get('cache-control')!).toMatch(/immutable/);
  expect(Buffer.from(await servedImg.arrayBuffer())).toEqual(png);

  // 2. 本地上传音频并校验 HTTP Range (206 Partial Content)
  const audioForm = new FormData();
  audioForm.set('kind', 'audio');
  audioForm.set('file', new Blob([mp3], { type: 'audio/mpeg' }), 'bgm.mp3');
  const audioUp = await fetch(`${base}/api/v1/editor/uploads`, { method: 'POST', headers: { Origin: base }, body: audioForm });
  expect(audioUp.status).toBe(201);
  const audioData = (await audioUp.json()).data as { url: string; storage: string };
  expect(audioData.storage).toBe('local');

  const ranged = await fetch(`${base}${audioData.url}`, { headers: { Range: 'bytes=0-15' } });
  expect(ranged.status).toBe(206);
  expect(ranged.headers.get('accept-ranges')).toBe('bytes');
  expect(ranged.headers.get('content-range')).toBe(`bytes 0-15/${mp3.length}`);
  expect((await ranged.arrayBuffer()).byteLength).toBe(16);

  // 3. 安全拦截：拒绝伪造 SVG、路径穿越
  const badForm = new FormData();
  badForm.set('kind', 'image');
  badForm.set('file', new Blob(['<svg onload="alert(1)"/>'], { type: 'image/jpeg' }), 'fake.jpg');
  expect((await fetch(`${base}/api/v1/editor/uploads`, { method: 'POST', headers: { Origin: base }, body: badForm })).status).toBe(415);
  expect((await fetch(`${base}/uploads/images/202611/not-found.png`)).status).toBe(404);
  expect((await fetch(`${base}/uploads/..%2Ftest.db`)).status).toBe(404);

  // 4. 使用本地上传的图片与音频发布请柬，OG Meta 必须解析为绝对 HTTPS URL
  const row = fixture();
  const content = JSON.parse(row.content as string);
  content.media = {
    cover: { url: imgData.url, width: 640, height: 480, alt: '本地封面' },
    groomAvatarUrl: imgData.url,
    brideAvatarUrl: imgData.url,
  };
  content.shareImage = { url: imgData.url, width: 640, height: 480, alt: '分享图' };
  content.gallery = [{ url: imgData.url, width: 640, height: 480, alt: '相册图' }];
  content.musicUrl = audioData.url;
  content.legal = null;
  const pub = await fetch(`${base}/api/v1/editor/invitations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({
      mode: 'publish',
      templateKey: 'couple-classic',
      slug: 'local-media-demo',
      content,
      templateOptions: { opening: 'none', autoScroll: false, showCountdown: true, showCalendar: true },
      shareTitle: null,
      shareDescription: null,
      noindex: true,
    }),
  });
  expect(pub.status).toBe(201);
  const pubHtml = await (await fetch(`${base}/i/local-media-demo`)).text();
  expect(pubHtml).toMatch(new RegExp(`property="og:image" content="https://test\\.example${imgData.url.replace(/\./g, '\\.')}"`));
  expect(pubHtml).toMatch(new RegExp(`src="${imgData.url.replace(/\./g, '\\.')}"`));

  // 5. COS 模式上传返回 COS 自定义 HTTPS 域名 URL
  const cosForm = new FormData();
  cosForm.set('kind', 'image');
  cosForm.set('file', new Blob([png], { type: 'image/png' }), 'cos-cover.png');
  const cosUp = await fetch(`${cosBase}/api/v1/editor/uploads`, { method: 'POST', headers: { Origin: cosBase }, body: cosForm });
  expect(cosUp.status).toBe(201);
  const cosData = (await cosUp.json()).data as { url: string; storage: string; width: number };
  expect(cosData.storage).toBe('cos');
  expect(cosData.width).toBe(640);
  expect(cosData.url).toMatch(/^https:\/\/images\.example\.com\/uploads\/images\/\d{6}\/[a-f0-9]{24}\.png$/);
});
