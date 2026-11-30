import { invitationDataSchema, templateOptionsSchema } from './invitation-schema.ts';
import { PEOPLE_ORDER, parseStoredContent } from './content-schema.ts';
import { parseJsonField } from './snapshot.ts';
import { DEFAULT_MUSIC, resolveTemplateKey, SHARE_IMAGE, templates } from '../../templates/manifest.ts';

/** 构建页面数据所需的字段：可来自草稿列，也可来自发布快照。content/templateOptions 接受对象或 JSON 字符串。 */
export interface InvitationRow {
  slug: string; albumSlug: string | null; templateKey: string; templateVersion: number; contentVersion: number;
  content: unknown; templateOptions: unknown;
  shareTitle: string | null; shareDescription: string | null; shareImageUrl: string | null; noindex: boolean;
}

export function buildInvitationData(row: InvitationRow) {
  const templateKey = resolveTemplateKey(row.templateKey);
  const template = templateKey ? templates[templateKey] : null;
  if (!templateKey || !template || row.templateVersion !== template.version) {
    throw new Error('Unsupported invitation template or template version');
  }
  const content = parseStoredContent(row.contentVersion, parseJsonField(row.content));
  if (!(template.audiences as readonly string[]).includes(content.audience)) throw new Error('Template/audience mismatch');
  const storedOptions = parseJsonField(row.templateOptions ?? null) ?? {};
  const options = templateOptionsSchema.parse({ showCalendar: template.showCalendar, ...(storedOptions as object) });
  if (options.showCalendar && !template.showCalendar) throw new Error('Calendar not supported by this template');

  const { timezone } = content;
  const date = new Date(content.weddingAt);
  const dateText = new Intl.DateTimeFormat('zh-CN', { timeZone: timezone, year: 'numeric', month: 'long', day: 'numeric' }).format(date);
  const weekdayText = new Intl.DateTimeFormat('zh-CN', { timeZone: timezone, weekday: 'long' }).format(date);
  const clock = (value: string) => new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));

  const people = PEOPLE_ORDER[content.audience].map(([id, label]) => ({ id, label, name: content[id].name }));
  const hostSignature = content.hosts.length ? `${content.hosts.map((host) => host.name).join(' · ')} 敬邀` : null;
  const events = content.events.map((event) => ({
    ...event,
    startsText: clock(event.startsAt),
    receptionText: event.receptionAt ? clock(event.receptionAt) : null,
  }));
  const main = events.find((event) => event.type === 'banquet') ?? events[0];
  const banquet = {
    title: main.title, venue: main.venue, address: main.address, navigation: main.navigation,
    startsAt: main.startsAt, startsText: main.startsText,
    receptionAt: main.receptionAt ?? main.startsAt, receptionText: main.receptionText ?? main.startsText,
  };

  const shareUrl = row.shareImageUrl ?? SHARE_IMAGE.url;
  const shareImage = content.shareImage?.url === shareUrl ? content.shareImage
    : shareUrl === SHARE_IMAGE.url ? { ...SHARE_IMAGE, alt: `${content.groom.name}与${content.bride.name}的婚纱合照` } : null;
  if (!shareImage) throw new Error('Share image metadata is missing');
  const title = row.shareTitle ?? `${people.map((p) => p.name).join(' & ')} · 婚礼请柬`;
  const timing = main.receptionText ? `${main.receptionText}迎宾，${main.startsText}开席` : `${main.startsText}开始`;
  const description = row.shareDescription ?? `${people.map((p) => `${p.label}${p.name}`).join('与')}诚邀您于${dateText}莅临${main.venue}，${timing}。`;

  return invitationDataSchema.parse({
    schemaVersion: 1, slug: row.slug, albumSlug: row.albumSlug, templateId: templateKey, templateVersion: row.templateVersion,
    audience: content.audience, people, hosts: content.hosts, hostSignature, familyLabel: content.familyLabel,
    wedding: { at: content.weddingAt, timezone, dateText, weekdayText, lunarText: content.lunarText },
    banquet, events,
    copy: content.copy, gallery: content.gallery, media: content.media,
    music: { url: content.musicUrl === undefined ? DEFAULT_MUSIC : content.musicUrl },
    templateOptions: options,
    meta: { title, description, canonicalPath: `/${row.slug}`, noindex: row.noindex, image: shareImage },
    legal: content.legal,
  });
}
