import type { APIRoute } from 'astro';
import { normalizeSlugInput, slugSchema } from '../../../../lib/content/slug';
import { isSlugAvailable } from '../../../../lib/repositories/invitations';

const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

export const GET: APIRoute = ({ url }) => {
  const raw = url.searchParams.get('slug') ?? '';
  const normalized = normalizeSlugInput(raw);
  const excludeRaw = url.searchParams.get('excludeId');
  const excludeId = excludeRaw && /^\d+$/.test(excludeRaw) ? Number(excludeRaw) : undefined;

  const parsed = slugSchema.safeParse(normalized);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        data: {
          slug: normalized,
          valid: false,
          available: false,
          reason: parsed.error.issues[0]?.message ?? '访问路径格式不正确',
        },
      }),
      { status: 200, headers },
    );
  }

  const available = isSlugAvailable(parsed.data, excludeId);
  return new Response(
    JSON.stringify({
      data: {
        slug: parsed.data,
        valid: true,
        available,
        reason: available ? null : '该访问路径已被使用，请换一个',
      },
    }),
    { status: 200, headers },
  );
};
