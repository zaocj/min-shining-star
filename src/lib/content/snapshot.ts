import { z } from 'zod';

/** DB 中的 JSON 列可能是驱动已解析的对象，也可能是原始字符串（脚本/旧数据）。 */
export function parseJsonField(value: unknown): unknown {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

/**
 * 发布快照：发布时把草稿中影响页面呈现的字段整体冻结。
 * 公开页面只读快照，因此继续编辑草稿不会影响线上；重新发布才会覆盖。
 * slug、album_slug、noindex 属于“站点设置”，不进快照，修改即时生效。
 */
export const publishedSnapshotSchema = z.object({
  templateKey: z.string().min(1),
  templateVersion: z.number().int(),
  contentVersion: z.number().int(),
  content: z.unknown(),
  templateOptions: z.unknown().nullable(),
  shareTitle: z.string().nullable(),
  shareDescription: z.string().nullable(),
  shareImageUrl: z.string().nullable(),
});
export type PublishedSnapshot = z.infer<typeof publishedSnapshotSchema>;

export interface DraftFields {
  templateKey: string; templateVersion: number; contentVersion: number;
  content: unknown; templateOptions: unknown;
  shareTitle: string | null; shareDescription: string | null; shareImageUrl: string | null;
}

export function buildPublishedSnapshot(draft: DraftFields): PublishedSnapshot {
  return publishedSnapshotSchema.parse({
    templateKey: draft.templateKey,
    templateVersion: draft.templateVersion,
    contentVersion: draft.contentVersion,
    content: parseJsonField(draft.content),
    templateOptions: parseJsonField(draft.templateOptions ?? null),
    shareTitle: draft.shareTitle,
    shareDescription: draft.shareDescription,
    shareImageUrl: draft.shareImageUrl,
  });
}
