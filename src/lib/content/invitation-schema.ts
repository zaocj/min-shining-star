import { z } from 'zod';
import { findTemplate, resolveTemplateKey, TEMPLATE_KEYS } from '../../templates/manifest.ts';
import {
  CURRENT_CONTENT_VERSION, eventTypeSchema, invitationContentSchema, storedContentV2Schema, upgradeContentV2,
} from './content-schema.ts';
import {
  albumSlugSchema, audienceSchema, copySchema, galleryPhotoSchema, hostSchema, isoDateTime as at,
  legalSchema, mediaSchema, mediaUrlSchema, navigationSchema, personIdSchema, photoSchema, text, timezoneSchema,
} from './primitives.ts';
import { slugSchema } from './slug.ts';

// 兼容既有引用路径。
export { albumSlugSchema, httpsUrlSchema, photoSchema } from './primitives.ts';
export { slugSchema } from './slug.ts';

export const templateOptionsSchema = z.object({
  opening: z.enum(['envelope', 'none']).default('envelope'),
  autoScroll: z.boolean().default(true),
  showCountdown: z.boolean().default(true),
  showCalendar: z.boolean().default(false),
}).strict();

const eventView = z.object({
  type: eventTypeSchema, title: text,
  startsAt: at, receptionAt: at.nullable(), startsText: text, receptionText: text.nullable(),
  venue: text, address: text, navigation: navigationSchema, note: text.nullable(),
});

/** 模板与 API 消费的统一视图（与存储格式解耦）。 */
export const invitationDataSchema = z.object({
  schemaVersion: z.literal(1), slug: slugSchema,
  albumSlug: albumSlugSchema.nullable(),
  templateId: z.enum(TEMPLATE_KEYS), templateVersion: z.literal(1), audience: audienceSchema,
  people: z.array(z.object({ id: personIdSchema, name: text, label: text })).length(2),
  hosts: z.array(hostSchema), hostSignature: text.nullable(), familyLabel: text.nullable(),
  wedding: z.object({ at, timezone: timezoneSchema, dateText: text, weekdayText: text, lunarText: text.nullable() }),
  /** 主婚宴：第一条 banquet 日程，没有则取第一条日程。现有模板基于此渲染。 */
  banquet: z.object({ title: text, receptionAt: at, startsAt: at, receptionText: text, startsText: text, venue: text, address: text, navigation: navigationSchema }),
  /** 完整日程，供支持多日程的模板使用。 */
  events: z.array(eventView).min(1),
  copy: copySchema, gallery: z.array(galleryPhotoSchema), music: z.object({ url: mediaUrlSchema.nullable() }),
  media: mediaSchema.optional(),
  templateOptions: templateOptionsSchema,
  meta: z.object({ title: text, description: text, canonicalPath: text, image: photoSchema, noindex: z.boolean() }),
  legal: legalSchema.nullable(),
});

/** 导入文件：接受 v2（旧 JSON）或 v3 内容，统一输出为 v3 与规范模板 key。 */
export const importRecordSchema = z.object({
  slug: slugSchema, templateId: z.string().min(1),
  albumSlug: albumSlugSchema.nullable().optional(),
  templateVersion: z.literal(1), contentVersion: z.union([z.literal(2), z.literal(CURRENT_CONTENT_VERSION)]),
  content: z.unknown(), templateOptions: templateOptionsSchema,
  shareTitle: text.nullable(), shareDescription: text.nullable(),
  shareImage: photoSchema, noindex: z.boolean(),
}).transform((value, ctx) => {
  const parsed = value.contentVersion === 2
    ? storedContentV2Schema.safeParse(value.content)
    : invitationContentSchema.safeParse(value.content);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) ctx.addIssue({ code: 'custom', path: ['content', ...issue.path], message: issue.message });
    return z.NEVER;
  }
  const content = value.contentVersion === 2 ? upgradeContentV2(parsed.data as z.output<typeof storedContentV2Schema>) : parsed.data as z.output<typeof invitationContentSchema>;
  const templateKey = resolveTemplateKey(value.templateId);
  const template = findTemplate(value.templateId);
  if (!templateKey || !template || !(template.audiences as readonly string[]).includes(content.audience)) {
    ctx.addIssue({ code: 'custom', path: ['templateId'], message: '模板与邀请人视角不匹配' });
    return z.NEVER;
  }
  if (value.templateOptions.showCalendar && !template.showCalendar) {
    ctx.addIssue({ code: 'custom', path: ['templateOptions', 'showCalendar'], message: '此模板不支持日历' });
    return z.NEVER;
  }
  return { ...value, templateId: templateKey, contentVersion: CURRENT_CONTENT_VERSION, content };
});

export type InvitationData = z.infer<typeof invitationDataSchema>;
export type ImportRecord = z.output<typeof importRecordSchema>;
export type ImportRecordInput = z.input<typeof importRecordSchema>;
export type { InvitationContent, StoredContentV2 } from './content-schema.ts';
