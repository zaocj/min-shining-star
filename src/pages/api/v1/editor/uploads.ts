import type { APIRoute } from 'astro';
import { maxBytesForKind, MediaValidationError, type MediaKind } from '../../../../lib/media/validate';
import { uploadMediaBuffer } from '../../../../lib/services/uploads';

const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const respond = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers });

export const POST: APIRoute = async ({ request }) => {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return respond({ error: { code: 'INVALID_REQUEST', message: '请使用 multipart/form-data 上传文件' } }, 400);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return respond({ error: { code: 'INVALID_REQUEST', message: '无法解析上传表单数据' } }, 400);
  }

  const kindRaw = form.get('kind');
  if (kindRaw !== 'image' && kindRaw !== 'audio') {
    return respond({ error: { code: 'INVALID_KIND', message: 'kind 参数必须为 image 或 audio' } }, 400);
  }
  const kind: MediaKind = kindRaw;

  const file = form.get('file');
  if (!(file instanceof File)) {
    return respond({ error: { code: 'MISSING_FILE', message: '请选择要上传的文件' } }, 400);
  }

  const limit = maxBytesForKind(kind);
  if (file.size === 0) {
    return respond({ error: { code: 'EMPTY_FILE', message: '上传文件不能为空' } }, 400);
  }
  if (file.size > limit) {
    const mb = Math.round(limit / (1024 * 1024));
    return respond({ error: { code: 'FILE_TOO_LARGE', message: `文件大小不能超过 ${mb} MB` } }, 413);
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadMediaBuffer(buffer, kind);
    return respond({ data: result }, 201);
  } catch (error) {
    if (error instanceof MediaValidationError) {
      return respond({ error: { code: error.code, message: error.message } }, error.status);
    }
    console.error('[uploads-api] Upload failed:', error);
    return respond({ error: { code: 'UPLOAD_FAILED', message: '文件上传失败，请稍后重试' } }, 500);
  }
};
