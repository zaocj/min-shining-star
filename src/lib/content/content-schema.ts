import { z } from 'zod';
import {
  audienceSchema, copySchema, galleryPhotoSchema, hostSchema, isoDateTime, legalSchema,
  mediaSchema, mediaUrlSchema, navigationSchema, personIdSchema, photoSchema, text, timezoneSchema,
  type Audience, type PersonId,
} from './primitives.ts';

/** 新写入的内容一律使用此版本；旧版本只在读取时升级。 */
export const CURRENT_CONTENT_VERSION = 3 as const;

/** 人物顺序与称呼由邀请人视角决定，不再逐条存储。 */
export const PEOPLE_ORDER = {
  couple: [['groom', '新郎'], ['bride', '新娘']],
  'groom-parents': [['groom', '儿子'], ['bride', '儿媳']],
  'bride-parents': [['bride', '女儿'], ['groom', '女婿']],
} as const satisfies Record<Audience, readonly (readonly [PersonId, string])[]>;

function checkHosts(value: { audience: Audience; hosts: unknown[] }, ctx: z.RefinementCtx) {
  if (value.audience === 'bride-parents' && value.hosts.length) {
    ctx.addIssue({ code: 'custom', path: ['hosts'], message: '女方父母版不公开父母姓名' });
  }
  if (value.audience === 'couple' && value.hosts.length) {
    ctx.addIssue({ code: 'custom', path: ['hosts'], message: '新人版不展示父母署名' });
  }
}

// ---------------------------------------------------------------------------
// v3：通用内容模型（当前版本）
// ---------------------------------------------------------------------------

export const eventTypeSchema = z.enum(['ceremony', 'banquet', 'reception', 'party', 'other']);

export const eventSchema = z.object({
  type: eventTypeSchema,
  title: text,
  startsAt: isoDateTime,
  /** 迎宾/签到时间，可选。 */
  receptionAt: isoDateTime.nullable().default(null),
  venue: text,
  address: text,
  navigation: navigationSchema,
  note: text.nullable().default(null),
}).refine((event) => event.receptionAt === null || Date.parse(event.receptionAt) <= Date.parse(event.startsAt), {
  path: ['receptionAt'], message: '迎宾时间不能晚于开始时间',
});

export const invitationContentSchema = z.object({
  audience: audienceSchema.default('couple'),
  groom: z.object({ name: text }),
  bride: z.object({ name: text }),
  hosts: z.array(hostSchema).max(10).default([]),
  familyLabel: text.nullable().default(null),
  weddingAt: isoDateTime,
  timezone: timezoneSchema.default('Asia/Shanghai'),
  lunarText: text.nullable().default(null),
  /** 日程安排：至少一项，可含典礼、婚宴、晚宴等，按展示顺序排列。 */
  events: z.array(eventSchema).min(1).max(10),
  copy: copySchema,
  gallery: z.array(galleryPhotoSchema).max(200).default([]),
  media: mediaSchema.optional(),
  /** undefined 表示使用模板默认音乐，null 表示关闭音乐。 */
  musicUrl: mediaUrlSchema.nullable().optional(),
  shareImage: photoSchema.optional(),
  legal: legalSchema.nullable().default(null),
}).superRefine(checkHosts);

export type InvitationContent = z.output<typeof invitationContentSchema>;
export type InvitationContentInput = z.input<typeof invitationContentSchema>;
export type InvitationEvent = z.output<typeof eventSchema>;

// ---------------------------------------------------------------------------
// v2：首批三份请柬的存储格式，仅用于读取旧数据与导入旧 JSON。
// ---------------------------------------------------------------------------

const personOrderV2 = z.array(z.object({ id: personIdSchema, label: text })).length(2)
  .refine((people) => new Set(people.map((p) => p.id)).size === 2, '双方必须各出现一次');

export const storedContentV2Schema = z.object({
  audience: audienceSchema,
  groom: z.object({ name: text }), bride: z.object({ name: text }),
  people: personOrderV2,
  hosts: z.array(hostSchema).max(10), familyLabel: text.nullable(),
  weddingAt: isoDateTime, timezone: z.literal('Asia/Shanghai'), lunarText: text.nullable(),
  events: z.array(z.object({
    type: z.literal('banquet'), title: text,
    receptionAt: isoDateTime, startsAt: isoDateTime, venue: text, address: text, navigation: navigationSchema,
  })).length(1),
  copy: copySchema,
  gallery: z.array(galleryPhotoSchema).max(200).default([]),
  shareImage: photoSchema.optional(),
  media: mediaSchema.optional(),
  musicUrl: mediaUrlSchema.nullable().optional(),
  legal: legalSchema.nullable(),
}).superRefine((value, ctx) => {
  checkHosts(value, ctx);
  const expected = PEOPLE_ORDER[value.audience];
  if (value.people.some((p, i) => p.id !== expected[i][0] || p.label !== expected[i][1])) {
    ctx.addIssue({ code: 'custom', path: ['people'], message: '人物顺序或称呼与邀请人视角不符' });
  }
  const event = value.events[0];
  const date = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: value.timezone }).format(new Date(iso));
  if (date(event.startsAt) !== date(value.weddingAt) || date(event.receptionAt) !== date(value.weddingAt) || Date.parse(event.receptionAt) > Date.parse(event.startsAt)) {
    ctx.addIssue({ code: 'custom', path: ['events'], message: '婚宴日期或迎宾/开席顺序不正确' });
  }
});
export type StoredContentV2 = z.output<typeof storedContentV2Schema>;

/** v2 → v3：去掉可由 audience 推导的 people，其余字段结构兼容。 */
export function upgradeContentV2(content: StoredContentV2): InvitationContent {
  const { people: _people, ...rest } = content;
  return invitationContentSchema.parse(rest);
}

/** 按存储版本解析内容并统一升级为当前版本。未知版本直接报错（fail closed）。 */
export function parseStoredContent(version: number, raw: unknown): InvitationContent {
  if (version === CURRENT_CONTENT_VERSION) return invitationContentSchema.parse(raw);
  if (version === 2) return upgradeContentV2(storedContentV2Schema.parse(raw));
  throw new Error(`Unsupported content version: ${version}`);
}
