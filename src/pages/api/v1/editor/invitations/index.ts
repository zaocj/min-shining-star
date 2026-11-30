import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generatePreviewToken, isHttpsRequest, rememberOwnedDraft } from '../../../../../lib/auth/draft-session';
import { CURRENT_CONTENT_VERSION, editorPayloadSchema, formatZodErrors } from '../../../../../lib/content/editor-schema';
import { buildInvitationData } from '../../../../../lib/content/view-model';
import { createInvitation, SlugTakenError } from '../../../../../lib/repositories/invitations';
import { templates } from '../../../../../templates/manifest';

const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const respond = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers });

const createBodySchema = z.object({
  mode: z.enum(['draft', 'publish']).default('draft'),
}).and(editorPayloadSchema);

export const POST: APIRoute = async ({ request, url, cookies }) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return respond({ error: { code: 'INVALID_JSON', message: '请求体必须是有效的 JSON' } }, 400);
  }

  const parsed = createBodySchema.safeParse(raw);
  if (!parsed.success) {
    const { message, fields } = formatZodErrors(parsed.error);
    return respond({ error: { code: 'VALIDATION_ERROR', message, fields } }, 422);
  }

  const { mode, ...payload } = parsed.data;
  const template = templates[payload.templateKey];
  // 写入前走一遍完整 DTO 校验，确保渲染层零隐患。
  try {
    buildInvitationData({
      slug: payload.slug,
      albumSlug: null,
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

  const previewToken = generatePreviewToken();
  try {
    const created = createInvitation(payload, { publish: mode === 'publish', previewToken });
    rememberOwnedDraft(cookies, created.id, previewToken, isHttpsRequest(request, url));
    return respond({
      data: {
        id: created.id,
        slug: created.slug,
        status: created.status,
        previewToken: created.previewToken,
        previewPath: `/preview/draft/${created.id}?token=${created.previewToken}`,
        publicPath: `/i/${created.slug}`,
        canonicalPath: `/${created.slug}`,
        updatedAt: created.updatedAt.toISOString(),
        publishedAt: created.publishedAt ? created.publishedAt.toISOString() : null,
      },
    }, 201);
  } catch (error) {
    if (error instanceof SlugTakenError) {
      return respond({ error: { code: 'SLUG_TAKEN', message: error.message, fields: { slug: error.message } } }, 409);
    }
    console.error('[editor-api] Failed to create invitation:', error);
    return respond({ error: { code: 'INTERNAL_ERROR', message: '保存失败，请稍后重试' } }, 500);
  }
};
