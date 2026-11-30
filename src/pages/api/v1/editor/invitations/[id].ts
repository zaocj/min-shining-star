import type { APIRoute } from 'astro';
import { z } from 'zod';
import { canManageInvitation, isHttpsRequest, rememberOwnedDraft } from '../../../../../lib/auth/draft-session';
import {
  CURRENT_CONTENT_VERSION, editorPayloadSchema, editorStateFromRecord, formatZodErrors,
} from '../../../../../lib/content/editor-schema';
import { buildInvitationData } from '../../../../../lib/content/view-model';
import {
  findInvitationById, publishInvitation, saveInvitationDraft, SlugTakenError, unpublishInvitation,
} from '../../../../../lib/repositories/invitations';
import { templates } from '../../../../../templates/manifest';

const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const respond = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers });

function parseId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

const updateBodySchema = z.object({
  mode: z.enum(['draft', 'publish']).default('draft'),
}).and(editorPayloadSchema);

const actionBodySchema = z.object({
  action: z.enum(['unpublish']),
});

function formatMeta(row: NonNullable<ReturnType<typeof findInvitationById>>) {
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    previewToken: row.previewToken,
    previewPath: `/preview/draft/${row.id}?token=${row.previewToken}`,
    publicPath: `/i/${row.slug}`,
    canonicalPath: `/${row.slug}`,
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
  };
}

export const GET: APIRoute = ({ params, cookies }) => {
  const id = parseId(params.id);
  if (!id) return respond({ error: { code: 'INVALID_ID', message: '无效的请柬 ID' } }, 400);
  const row = findInvitationById(id);
  if (!row) return respond({ error: { code: 'NOT_FOUND', message: '未找到该请柬' } }, 404);
  if (!canManageInvitation(cookies, row)) {
    return respond({ error: { code: 'FORBIDDEN', message: '无权访问此请柬草稿' } }, 403);
  }
  return respond({ data: editorStateFromRecord(row) }, 200);
};

export const PUT: APIRoute = async ({ params, request, url, cookies }) => {
  const id = parseId(params.id);
  if (!id) return respond({ error: { code: 'INVALID_ID', message: '无效的请柬 ID' } }, 400);
  const existing = findInvitationById(id);
  if (!existing) return respond({ error: { code: 'NOT_FOUND', message: '未找到该请柬' } }, 404);
  if (!canManageInvitation(cookies, existing)) {
    return respond({ error: { code: 'FORBIDDEN', message: '无权编辑此请柬' } }, 403);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return respond({ error: { code: 'INVALID_JSON', message: '请求体必须是有效的 JSON' } }, 400);
  }

  const parsed = updateBodySchema.safeParse(raw);
  if (!parsed.success) {
    const { message, fields } = formatZodErrors(parsed.error);
    return respond({ error: { code: 'VALIDATION_ERROR', message, fields } }, 422);
  }

  const { mode, ...payload } = parsed.data;
  const template = templates[payload.templateKey];
  try {
    buildInvitationData({
      slug: payload.slug,
      albumSlug: existing.albumSlug,
      templateKey: payload.templateKey,
      templateVersion: template.version,
      contentVersion: CURRENT_CONTENT_VERSION,
      content: payload.content,
      templateOptions: payload.templateOptions,
      shareTitle: payload.shareTitle,
      shareDescription: payload.shareDescription,
      shareImageUrl: payload.content.shareImage?.url ?? null,
      noindex: payload.noindex,
    });
  } catch (error) {
    return respond({ error: { code: 'VALIDATION_ERROR', message: error instanceof Error ? error.message : '数据校验失败' } }, 422);
  }

  try {
    const updated = mode === 'publish'
      ? publishInvitation(id, payload, existing.publishedAt)
      : saveInvitationDraft(id, payload);
    if (!updated) return respond({ error: { code: 'NOT_FOUND', message: '未找到该请柬' } }, 404);
    if (updated.previewToken) {
      rememberOwnedDraft(cookies, updated.id, updated.previewToken, isHttpsRequest(request, url));
    }
    return respond({ data: formatMeta(updated) }, 200);
  } catch (error) {
    if (error instanceof SlugTakenError) {
      return respond({ error: { code: 'SLUG_TAKEN', message: error.message, fields: { slug: error.message } } }, 409);
    }
    console.error('[editor-api] Failed to update invitation:', id, error);
    return respond({ error: { code: 'INTERNAL_ERROR', message: '保存失败，请稍后重试' } }, 500);
  }
};

export const POST: APIRoute = async ({ params, request, cookies }) => {
  const id = parseId(params.id);
  if (!id) return respond({ error: { code: 'INVALID_ID', message: '无效的请柬 ID' } }, 400);
  const existing = findInvitationById(id);
  if (!existing) return respond({ error: { code: 'NOT_FOUND', message: '未找到该请柬' } }, 404);
  if (!canManageInvitation(cookies, existing)) {
    return respond({ error: { code: 'FORBIDDEN', message: '无权操作此请柬' } }, 403);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return respond({ error: { code: 'INVALID_JSON', message: '请求体必须是有效的 JSON' } }, 400);
  }
  const parsed = actionBodySchema.safeParse(raw);
  if (!parsed.success) {
    return respond({ error: { code: 'VALIDATION_ERROR', message: '不支持的操作' } }, 422);
  }

  const updated = unpublishInvitation(id);
  if (!updated) return respond({ error: { code: 'NOT_FOUND', message: '未找到该请柬' } }, 404);
  return respond({ data: formatMeta(updated) }, 200);
};
