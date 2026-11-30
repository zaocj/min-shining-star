import { expect, test } from 'vitest';
import { buildInvitationData } from '../src/lib/content/view-model';
import { albumSlugSchema, importRecordSchema, slugSchema } from '../src/lib/content/invitation-schema';
import { generateSlug, isValidSlug, normalizeSlugInput } from '../src/lib/content/slug';
import { COUPLE_TEMPLATE, DEFAULT_MUSIC, PARENTS_TEMPLATE, findTemplate, listTemplates, resolveTemplateKey } from '../src/templates/manifest';
import { templateView } from '../src/lib/content/template-view';
import { fixture, fixtureV2 } from './fixtures';

test('three slugs share two templates with independent dates, order and signatures', () => {
  const [couple, groom, bride] = ['couple', 'groom-parents', 'bride-parents'].map((audience) => buildInvitationData(fixture(audience as 'couple' | 'groom-parents' | 'bride-parents')));
  expect(couple.templateId).not.toBe(groom.templateId);
  expect(groom.templateId).toBe(bride.templateId);
  expect(couple.templateId).toBe(COUPLE_TEMPLATE);
  expect(groom.templateId).toBe(PARENTS_TEMPLATE);
  expect(groom.albumSlug).toBe(bride.albumSlug);
  expect(groom.slug).not.toBe(bride.slug);
  expect(bride.people[0].label).toBe('女儿');
  expect(bride.people[1].label).toBe('女婿');
  expect(bride.wedding.dateText).toBe('2027年1月2日');
  expect(bride.wedding.weekdayText).toBe('星期六');
  expect(groom.wedding.dateText).toBe('2027年1月1日');
  expect(groom.hostSignature).toBe('测试父亲 · 测试母亲 敬邀');
  expect(bride.hosts).toEqual([]); expect(bride.hostSignature).toBeNull();
  expect(JSON.stringify(bride)).not.toMatch(/测试父亲|测试母亲/);
  expect(bride.banquet.receptionText).toBe('09:30'); expect(bride.banquet.startsText).toBe('12:00');
  expect(bride.wedding.at).toMatch(/T10:00/);
  expect(bride.meta.canonicalPath).toBe(`/${bride.slug}`);
});

test('v3 content supports custom slugs, multiple events, optional reception time and non-default timezone', () => {
  const row = fixture();
  const content = JSON.parse(row.content as string);
  row.slug = 'alice-and-bob';
  content.timezone = 'America/Los_Angeles';
  content.weddingAt = '2027-06-15T15:00:00-07:00';
  content.events = [
    {
      type: 'ceremony', title: '草坪仪式', startsAt: '2027-06-15T15:00:00-07:00', receptionAt: null,
      venue: '海滨草坪', address: '1 Ocean Ave', navigation: { provider: 'amap', keyword: '海滨草坪', city: '洛杉矶' }, note: '请提前15分钟入座',
    },
    {
      type: 'banquet', title: '晚宴', startsAt: '2027-06-15T18:30:00-07:00', receptionAt: '2027-06-15T17:30:00-07:00',
      venue: '玫瑰宴会厅', address: '2 Ocean Ave', navigation: { provider: 'amap', keyword: '玫瑰宴会厅', city: '洛杉矶' }, note: null,
    },
  ];
  row.content = JSON.stringify(content);
  const data = buildInvitationData(row);
  expect(data.slug).toBe('alice-and-bob');
  expect(data.wedding.timezone).toBe('America/Los_Angeles');
  expect(data.events.length).toBe(2);
  expect(data.events[0].type).toBe('ceremony');
  expect(data.events[0].receptionText).toBeNull();
  expect(data.events[0].startsText).toBe('15:00');
  expect(data.events[0].note).toBe('请提前15分钟入座');
  expect(data.banquet.title).toBe('晚宴');
  expect(data.banquet.receptionText).toBe('17:30');
  expect(data.banquet.startsText).toBe('18:30');
});

test('v2 records and legacy template IDs upgrade transparently to v3 DTO', () => {
  const legacy = fixtureV2('bride-parents');
  const data = buildInvitationData(legacy);
  expect(data.templateId).toBe(PARENTS_TEMPLATE);
  expect(data.people[0].label).toBe('女儿');
  expect(data.events.length).toBe(1);
  expect(resolveTemplateKey('tc00ufeo7r67y')).toBe(COUPLE_TEMPLATE);
  expect(resolveTemplateKey('th0sxg4o5vj81')).toBe(PARENTS_TEMPLATE);
  expect(findTemplate('couple-classic')?.key).toBe(COUPLE_TEMPLATE);
  expect(listTemplates().length).toBe(6);
});

test('gallery is backend data: changing order, empty gallery and music off preserve meaning', () => {
  const row = fixture(); const content = JSON.parse(row.content as string);
  const second = { ...content.gallery[0], url: 'https://image.minvitation.site/myphotos/section_2.webp' };
  content.gallery = [second, content.gallery[0]]; content.musicUrl = null;
  row.content = JSON.stringify(content);
  const data = buildInvitationData(row);
  expect(data.gallery[0].url).toBe(second.url); expect(data.music.url).toBeNull();
  content.gallery = [{ url: second.url, alt: '不含宽高的相册照片' }]; row.content = JSON.stringify(content);
  expect(buildInvitationData(row).gallery).toEqual(content.gallery);
  content.gallery = []; delete content.musicUrl; row.content = JSON.stringify(content);
  expect(buildInvitationData(row).gallery).toEqual([]);
  expect(buildInvitationData(row).music.url).toBe(DEFAULT_MUSIC);
  delete content.gallery; row.content = JSON.stringify(content);
  expect(buildInvitationData(row).gallery).toEqual([]);
});

test('unsafe data, invalid versions and accidental cross-family signatures fail closed', () => {
  for (const change of [
    (row: ReturnType<typeof fixture>) => { row.templateVersion = 99; },
    (row: ReturnType<typeof fixture>) => { row.contentVersion = 99; },
    (row: ReturnType<typeof fixture>) => { row.albumSlug = '../other-album'; },
    (row: ReturnType<typeof fixture>) => { row.templateKey = 'unknown-template'; },
    (row: ReturnType<typeof fixture>) => { const c = JSON.parse(row.content as string); c.gallery[0].url = 'javascript:alert(1)'; row.content = JSON.stringify(c); },
    (row: ReturnType<typeof fixture>) => { const c = JSON.parse(row.content as string); c.gallery[0].width = 0; row.content = JSON.stringify(c); },
    (row: ReturnType<typeof fixture>) => { const c = JSON.parse(row.content as string); c.hosts = [{ label: '父亲', name: '错误父亲' }]; row.content = JSON.stringify(c); },
    (row: ReturnType<typeof fixture>) => { const c = JSON.parse(row.content as string); c.timezone = 'Mars/Olympus'; row.content = JSON.stringify(c); },
    (row: ReturnType<typeof fixture>) => { row.templateOptions = '{"showCalendar":true}'; },
  ]) {
    const row = fixture('bride-parents'); change(row); expect(() => buildInvitationData(row)).toThrow();
  }
});

test('unified slug schema accepts custom and generated slugs while rejecting invalid and reserved paths', () => {
  for (const valid of ['alice-and-bob', 'sddlh4zxebmfx', '2027-wedding', 'ab12']) {
    expect(slugSchema.safeParse(valid).success, valid).toBe(true);
  }
  for (const invalid of ['abc', 'Alice-Bob', '-alice', 'alice-', 'alice--bob', 'alice_bob', 'a'.repeat(49), 'admin', 'editor', 'templates', 'preview', 'api', 'login']) {
    expect(slugSchema.safeParse(invalid).success, invalid).toBe(false);
  }
  expect(normalizeSlugInput('  Alice_and Bob ')).toBe('alice-and-bob');
  for (let i = 0; i < 10; i++) {
    const generated = generateSlug();
    expect(generated).toMatch(/^s[a-z0-9]{12}$/);
    expect(isValidSlug(generated)).toBe(true);
  }
  expect(albumSlugSchema.safeParse('photoabc123def456').success).toBe(true);
  for (const value of ['phoptabc123def456', 's6jtlzuaybjru', 'photo../secret', 'photoABC123def456']) {
    expect(albumSlugSchema.safeParse(value).success).toBe(false);
  }
});

test('import contract accepts both v2 and v3 and normalizes to v3 + canonical template key', () => {
  const row = fixture(); const data = buildInvitationData(row);
  const record = {
    slug: 'alice-and-bob', templateId: row.templateKey, templateVersion: 1 as const, contentVersion: 3 as const,
    content: JSON.parse(row.content as string), templateOptions: data.templateOptions, shareTitle: null, shareDescription: null,
    shareImage: data.meta.image, noindex: true,
  };
  const parsedV3 = importRecordSchema.parse(record);
  expect(parsedV3.slug).toBe('alice-and-bob');
  expect(parsedV3.templateId).toBe(COUPLE_TEMPLATE);
  expect(parsedV3.contentVersion).toBe(3);

  const v2 = fixtureV2();
  const parsedV2 = importRecordSchema.parse({
    slug: v2.slug, templateId: v2.templateKey, templateVersion: 1, contentVersion: 2,
    content: JSON.parse(v2.content as string), templateOptions: data.templateOptions, shareTitle: null, shareDescription: null,
    shareImage: data.meta.image, noindex: true,
  });
  expect(parsedV2.templateId).toBe(COUPLE_TEMPLATE);
  expect(parsedV2.contentVersion).toBe(3);
  expect('people' in parsedV2.content).toBe(false);

  expect(importRecordSchema.safeParse({ ...record, templateId: PARENTS_TEMPLATE }).success).toBe(false);
  expect(importRecordSchema.safeParse({ ...record, shareImage: { url: data.meta.image.url, alt: '分享封面' } }).success).toBe(false);
});

test('custom cover and avatars survive data validation without inheriting personal media or legal details', () => {
  const row = fixture(); const content = JSON.parse(row.content as string);
  const cover = { url: 'https://images.example.com/demo-cover.jpg', width: 900, height: 1200, alt: '演示封面' };
  content.media = { cover, groomAvatarUrl: 'https://images.example.com/groom.jpg', brideAvatarUrl: 'https://images.example.com/bride.jpg' };
  content.shareImage = cover; content.legal = null; content.gallery = [];
  row.shareImageUrl = cover.url; row.content = JSON.stringify(content);
  const data = buildInvitationData(row); const view = templateView(data);
  expect(view.cover).toEqual(cover); expect(view.groom.avatar).toBe(content.media.groomAvatarUrl);
  expect(view.bride.avatar).toBe(content.media.brideAvatarUrl); expect(view.icp).toBeNull();
  expect(data.meta.image.url).toBe(cover.url); expect(data.legal).toBeNull();
  expect(JSON.stringify(data)).not.toMatch(/myphotos/);
  const original = templateView(buildInvitationData(fixture()));
  expect(original.cover.url).toMatch(/myphotos\/header.webp/); expect(original.icp).toBeTruthy();
});
