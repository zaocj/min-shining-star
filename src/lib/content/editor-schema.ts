import { z } from 'zod';
import {
  CURRENT_CONTENT_VERSION, invitationContentSchema, parseStoredContent,
  type InvitationContent,
} from './content-schema.ts';
import { templateOptionsSchema } from './invitation-schema.ts';
import { generateSlug, slugSchema } from './slug.ts';
import { parseJsonField } from './snapshot.ts';
import { buildTemplateDemoContent } from '../../templates/demo.ts';
import {
  resolveTemplateKey, TEMPLATE_KEYS, templates,
  type TemplateKey,
} from '../../templates/manifest.ts';

const optionalTrimmedText = (max: number) =>
  z.string().trim().max(max).nullable().optional().transform((v) => (v && v.length > 0 ? v : null));

/** 编辑器提交、草稿保存与发布共用的校验 Schema。 */
export const editorPayloadSchema = z.object({
  templateKey: z.enum(TEMPLATE_KEYS),
  slug: slugSchema,
  content: invitationContentSchema,
  templateOptions: templateOptionsSchema,
  shareTitle: optionalTrimmedText(120),
  shareDescription: optionalTrimmedText(300),
  noindex: z.boolean().default(true),
}).superRefine((value, ctx) => {
  const template = templates[value.templateKey];
  if (!(template.audiences as readonly string[]).includes(value.content.audience)) {
    ctx.addIssue({ code: 'custom', path: ['content', 'audience'], message: '当前模板不支持该邀请人视角' });
  }
  if (value.templateOptions.showCalendar && !template.showCalendar) {
    ctx.addIssue({ code: 'custom', path: ['templateOptions', 'showCalendar'], message: '当前模板不支持婚礼日历' });
  }
});

export type EditorPayload = z.output<typeof editorPayloadSchema>;
export type EditorPayloadInput = z.input<typeof editorPayloadSchema>;

/** 实时预览专用 Schema：slug 允许为空或未填完（自动回退占位 slug），避免编辑中途打断预览。 */
export const livePreviewPayloadSchema = z.object({
  templateKey: z.enum(TEMPLATE_KEYS),
  slug: z.string().optional(),
  content: invitationContentSchema,
  templateOptions: templateOptionsSchema,
  shareTitle: optionalTrimmedText(120),
  shareDescription: optionalTrimmedText(300),
  noindex: z.boolean().default(true),
}).superRefine((value, ctx) => {
  const template = templates[value.templateKey];
  if (!(template.audiences as readonly string[]).includes(value.content.audience)) {
    ctx.addIssue({ code: 'custom', path: ['content', 'audience'], message: '当前模板不支持该邀请人视角' });
  }
  if (value.templateOptions.showCalendar && !template.showCalendar) {
    ctx.addIssue({ code: 'custom', path: ['templateOptions', 'showCalendar'], message: '当前模板不支持婚礼日历' });
  }
});

export type LivePreviewPayload = z.output<typeof livePreviewPayloadSchema>;

export interface EditorState {
  id: number | null;
  status: 'draft' | 'published' | 'archived';
  previewToken: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  templateKey: TemplateKey;
  slug: string;
  content: InvitationContent;
  templateOptions: z.output<typeof templateOptionsSchema>;
  shareTitle: string | null;
  shareDescription: string | null;
  noindex: boolean;
}

/** 为新建请柬生成可直接预览、可直接保存的初始表单数据。 */
export function buildEditorDefaults(templateKey: TemplateKey, audienceInput?: string | null): EditorState {
  const template = templates[templateKey];
  const { content } = buildTemplateDemoContent(templateKey, audienceInput, false);
  const parsedContent = invitationContentSchema.parse(content);
  return {
    id: null,
    status: 'draft',
    previewToken: null,
    publishedAt: null,
    updatedAt: null,
    templateKey,
    slug: generateSlug(),
    content: parsedContent,
    templateOptions: templateOptionsSchema.parse({
      opening: 'envelope',
      autoScroll: false,
      showCountdown: true,
      showCalendar: template.showCalendar,
    }),
    shareTitle: null,
    shareDescription: null,
    noindex: true,
  };
}

/** 从数据库记录恢复编辑器表单状态。 */
export function editorStateFromRecord(row: {
  id: number;
  status: 'draft' | 'published' | 'archived';
  previewToken: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  templateKey: string;
  contentVersion: number;
  slug: string;
  content: unknown;
  templateOptions: unknown;
  shareTitle: string | null;
  shareDescription: string | null;
  noindex: boolean;
}): EditorState {
  const templateKey = resolveTemplateKey(row.templateKey);
  if (!templateKey) throw new Error(`Unsupported template key: ${row.templateKey}`);
  const template = templates[templateKey];
  const content = parseStoredContent(row.contentVersion, parseJsonField(row.content));
  const rawOptions = (parseJsonField(row.templateOptions ?? null) ?? {}) as Record<string, unknown>;
  const templateOptions = templateOptionsSchema.parse({
    showCalendar: template.showCalendar,
    ...rawOptions,
    ...(template.showCalendar ? {} : { showCalendar: false }),
  });

  return {
    id: row.id,
    status: row.status,
    previewToken: row.previewToken,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    templateKey,
    slug: row.slug,
    content,
    templateOptions,
    shareTitle: row.shareTitle,
    shareDescription: row.shareDescription,
    noindex: row.noindex,
  };
}

/** 将 Zod 校验错误整理为适合前端展示的字段映射与摘要。 */
export function formatZodErrors(error: z.ZodError): { message: string; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.') || '_form';
    if (!fields[path]) fields[path] = issue.message;
  }
  const first = error.issues[0]?.message ?? '请检查填写内容是否完整';
  return { message: first, fields };
}

export function deriveWeddingDate(content: Pick<InvitationContent, 'weddingAt' | 'timezone'>): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: content.timezone }).format(new Date(content.weddingAt));
}

export { CURRENT_CONTENT_VERSION };
