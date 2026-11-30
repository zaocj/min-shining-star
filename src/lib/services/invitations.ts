import { coupleSchema } from '../content/schema';
import { isValidSlug } from '../content/slug';
import { parseJsonField, publishedSnapshotSchema } from '../content/snapshot';
import { buildInvitationData } from '../content/view-model';
import type { InvitationRecord } from '../db/schema';
import { findPublishedInvitationBySlug } from '../repositories/invitations';
import { LEGACY_TEMPLATE_KEY } from '../../templates/manifest';
import { resolveGallery } from './gallery';

export async function getPageInvitation(slug: string) {
  const row = findPublishedInvitationBySlug(slug);
  if (!row) return null;
  if (!row.publishedSnapshot) {
    throw new Error(`Published invitation "${slug}" is missing published_snapshot`);
  }
  const snapshot = publishedSnapshotSchema.parse(parseJsonField(row.publishedSnapshot));
  if (snapshot.templateKey === LEGACY_TEMPLATE_KEY) {
    return { kind: 'legacy' as const, couple: coupleSchema.parse(parseJsonField(snapshot.content)) };
  }
  const data = buildInvitationData({
    slug: row.slug,
    albumSlug: row.albumSlug,
    noindex: row.noindex,
    templateKey: snapshot.templateKey,
    templateVersion: snapshot.templateVersion,
    contentVersion: snapshot.contentVersion,
    content: snapshot.content,
    templateOptions: snapshot.templateOptions,
    shareTitle: snapshot.shareTitle,
    shareDescription: snapshot.shareDescription,
    shareImageUrl: snapshot.shareImageUrl,
  });
  return { kind: 'invitation' as const, data: await resolveGallery(data) };
}

export async function getInvitationBySlug(slug: string) {
  if (!isValidSlug(slug)) return null;
  const result = await getPageInvitation(slug);
  return result?.kind === 'invitation' ? result.data : null;
}

/** 从草稿字段构建预览数据（始终强制 noindex）。供草稿预览与编辑器使用。 */
export async function getDraftInvitation(row: InvitationRecord) {
  const data = buildInvitationData({
    slug: row.slug,
    albumSlug: row.albumSlug,
    noindex: true,
    templateKey: row.templateKey,
    templateVersion: row.templateVersion,
    contentVersion: row.contentVersion,
    content: row.content,
    templateOptions: row.templateOptions,
    shareTitle: row.shareTitle,
    shareDescription: row.shareDescription,
    shareImageUrl: row.shareImageUrl,
  });
  return resolveGallery(data);
}
