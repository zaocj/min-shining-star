import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { CURRENT_CONTENT_VERSION, deriveWeddingDate, type EditorPayload } from '../content/editor-schema';
import { isValidSlug } from '../content/slug';
import { buildPublishedSnapshot } from '../content/snapshot';
import { getDb } from '../db/client';
import { invitations, type InvitationRecord } from '../db/schema';
import { templates } from '../../templates/manifest';

export class SlugTakenError extends Error {
  readonly slug: string;
  constructor(slug: string) {
    super(`访问路径 "${slug}" 已被占用，请更换一个。`);
    this.name = 'SlugTakenError';
    this.slug = slug;
  }
}

function isSlugConstraintError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: string }).code;
  const message = error.message ?? '';
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || message.includes('invitations.slug');
}

/** 公开查询仅返回快照与站点设置，不读取草稿内容、ownerId 或 previewToken。 */
export function findPublishedInvitationBySlug(slug: string) {
  if (!isValidSlug(slug)) return null;

  return getDb().select({
    id: invitations.id,
    slug: invitations.slug,
    albumSlug: invitations.albumSlug,
    noindex: invitations.noindex,
    publishedSnapshot: invitations.publishedSnapshot,
    publishedAt: invitations.publishedAt,
  })
    .from(invitations)
    .where(and(eq(invitations.slug, slug), eq(invitations.status, 'published')))
    .get() ?? null;
}

/** 校验 slug 是否合法且未被任何记录占用（含草稿与归档）；编辑自身时传入 excludeId。 */
export function isSlugAvailable(slug: string, excludeId?: number): boolean {
  if (!isValidSlug(slug)) return false;
  const condition = excludeId === undefined
    ? eq(invitations.slug, slug)
    : and(eq(invitations.slug, slug), ne(invitations.id, excludeId));
  const existing = getDb().select({ id: invitations.id }).from(invitations).where(condition).get();
  return existing === undefined;
}

export function findInvitationById(id: number): InvitationRecord | null {
  return getDb().select().from(invitations).where(eq(invitations.id, id)).get() ?? null;
}

export function findInvitationsByIds(ids: number[]): InvitationRecord[] {
  if (ids.length === 0) return [];
  return getDb().select()
    .from(invitations)
    .where(inArray(invitations.id, ids))
    .orderBy(desc(invitations.updatedAt))
    .all();
}

export function listInvitationsByOwner(ownerId: number): InvitationRecord[] {
  return getDb().select()
    .from(invitations)
    .where(eq(invitations.ownerId, ownerId))
    .orderBy(desc(invitations.updatedAt))
    .all();
}

function toDraftColumnValues(payload: EditorPayload) {
  const template = templates[payload.templateKey];
  const shareImageUrl = payload.content.shareImage?.url ?? null;
  return {
    slug: payload.slug,
    templateKey: payload.templateKey,
    templateVersion: template.version,
    contentVersion: CURRENT_CONTENT_VERSION,
    content: payload.content as unknown,
    templateOptions: payload.templateOptions as unknown,
    shareTitle: payload.shareTitle,
    shareDescription: payload.shareDescription,
    shareImageUrl,
    noindex: payload.noindex,
    weddingDate: deriveWeddingDate(payload.content),
  };
}

export function createInvitation(
  payload: EditorPayload,
  options: { publish: boolean; previewToken: string; ownerId?: number | null },
): InvitationRecord {
  const now = new Date();
  const cols = toDraftColumnValues(payload);
  const publishedSnapshot = options.publish ? buildPublishedSnapshot(cols) : null;
  try {
    return getDb().insert(invitations).values({
      ownerId: options.ownerId ?? null,
      albumSlug: null,
      status: options.publish ? 'published' : 'draft',
      ...cols,
      publishedSnapshot,
      previewToken: options.previewToken,
      publishedAt: options.publish ? now : null,
      createdAt: now,
      updatedAt: now,
    }).returning().get();
  } catch (error) {
    if (isSlugConstraintError(error)) throw new SlugTakenError(payload.slug);
    throw error;
  }
}

/** 仅更新草稿列，绝不覆盖已发布快照与发布状态。 */
export function saveInvitationDraft(id: number, payload: EditorPayload): InvitationRecord | null {
  const now = new Date();
  const cols = toDraftColumnValues(payload);
  try {
    return getDb().update(invitations)
      .set({ ...cols, updatedAt: now })
      .where(eq(invitations.id, id))
      .returning()
      .get() ?? null;
  } catch (error) {
    if (isSlugConstraintError(error)) throw new SlugTakenError(payload.slug);
    throw error;
  }
}

/** 原子写入草稿列并生成最新 published_snapshot，将状态置为 published。 */
export function publishInvitation(id: number, payload: EditorPayload, existingPublishedAt: Date | null): InvitationRecord | null {
  const now = new Date();
  const cols = toDraftColumnValues(payload);
  const publishedSnapshot = buildPublishedSnapshot(cols);
  try {
    return getDb().update(invitations)
      .set({
        ...cols,
        status: 'published',
        publishedSnapshot,
        publishedAt: existingPublishedAt ?? now,
        updatedAt: now,
      })
      .where(eq(invitations.id, id))
      .returning()
      .get() ?? null;
  } catch (error) {
    if (isSlugConstraintError(error)) throw new SlugTakenError(payload.slug);
    throw error;
  }
}

/** 撤回发布：状态回到 draft 并清空公开快照，公开访问立即返回 404。 */
export function unpublishInvitation(id: number): InvitationRecord | null {
  return getDb().update(invitations)
    .set({
      status: 'draft',
      publishedSnapshot: null,
      updatedAt: new Date(),
    })
    .where(eq(invitations.id, id))
    .returning()
    .get() ?? null;
}
