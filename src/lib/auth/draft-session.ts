import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';
import type { InvitationRecord } from '../db/schema';

export const DRAFT_COOKIE_NAME = 'ss_drafts';
const MAX_COOKIE_DRAFTS = 24;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 天

export function generatePreviewToken(): string {
  return randomBytes(24).toString('base64url');
}

export function timingSafeEqualStr(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** 从 HttpOnly Cookie 解析当前浏览器创建的草稿凭证：id → previewToken。 */
export function readOwnedTokens(cookies: AstroCookies): Map<number, string> {
  const raw = cookies.get(DRAFT_COOKIE_NAME)?.value;
  const map = new Map<number, string>();
  if (!raw) return map;
  for (const part of raw.split(',')) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const id = Number(part.slice(0, colon));
    const token = part.slice(colon + 1);
    if (Number.isInteger(id) && id > 0 && token.length >= 16) {
      map.set(id, token);
    }
  }
  return map;
}

export function isHttpsRequest(request: Request, url: URL): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === 'https';
  return url.protocol === 'https:';
}

export function rememberOwnedDraft(
  cookies: AstroCookies,
  id: number,
  token: string,
  secure: boolean,
): void {
  const map = readOwnedTokens(cookies);
  map.delete(id);
  map.set(id, token);
  // 仅保留最近的 MAX_COOKIE_DRAFTS 条，控制 Cookie 体积。
  const entries = [...map.entries()].slice(-MAX_COOKIE_DRAFTS);
  const serialized = entries.map(([itemId, itemToken]) => `${itemId}:${itemToken}`).join(',');
  cookies.set(DRAFT_COOKIE_NAME, serialized, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
    secure,
  });
}

/**
 * 判断当前请求是否有权编辑/管理该请柬。
 * 待第 2 步接入登录系统后，当 row.ownerId != null 时在此扩展校验已登录用户 ID。
 */
export function canManageInvitation(cookies: AstroCookies, row: Pick<InvitationRecord, 'id' | 'ownerId' | 'previewToken'>): boolean {
  if (row.ownerId !== null) return false;
  if (!row.previewToken) return false;
  const held = readOwnedTokens(cookies).get(row.id);
  return timingSafeEqualStr(held, row.previewToken);
}

/** 判断当前请求是否有权查看草稿预览：创建者本人或持有有效预览 token。 */
export function canPreviewDraft(
  cookies: AstroCookies,
  row: Pick<InvitationRecord, 'id' | 'ownerId' | 'previewToken'>,
  queryToken?: string | null,
): boolean {
  if (canManageInvitation(cookies, row)) return true;
  if (queryToken && row.previewToken) {
    return timingSafeEqualStr(queryToken, row.previewToken);
  }
  return false;
}
