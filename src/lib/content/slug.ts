import { z } from 'zod';

// 唯一的请柬访问路径规则：页面、API、编辑器与写库共用。不依赖 Node API，浏览器端也可直接引入。
export const SLUG_MIN_LENGTH = 4;
export const SLUG_MAX_LENGTH = 48;

// 与站点一级路由同名、或容易被误认为官方页面的路径。新增顶级路由时同步补充。
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'about', 'account', 'admin', 'api', 'app', 'assets', 'auth', 'create', 'dashboard', 'edit', 'editor',
  'favicon', 'fonts', 'health', 'help', 'invitation', 'invitations', 'invite', 'login', 'logout', 'media',
  'new', 'preview', 'privacy', 'public', 'register', 'robots', 'settings', 'signin', 'signout', 'signup',
  'sitemap', 'static', 'support', 'template', 'templates', 'terms', 'upload', 'uploads', 'user', 'users', 'www',
]);

export const slugSchema = z.string()
  .min(SLUG_MIN_LENGTH, `访问路径至少 ${SLUG_MIN_LENGTH} 个字符`)
  .max(SLUG_MAX_LENGTH, `访问路径最多 ${SLUG_MAX_LENGTH} 个字符`)
  .regex(/^[a-z0-9-]+$/, '访问路径只能包含小写字母、数字和连字符')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, '连字符不能位于开头、结尾，也不能连续出现')
  .refine((value) => !RESERVED_SLUGS.has(value), '该访问路径为系统保留，请换一个');

export function isValidSlug(value: string) {
  return slugSchema.safeParse(value).success;
}

/** 输入框友好化：去首尾空格、转小写、空白与下划线转连字符。结果仍需 slugSchema 校验。 */
export function normalizeSlugInput(input: string) {
  return input.trim().toLowerCase().replace(/[\s_]+/g, '-');
}

const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** 默认随机路径：`s` + 12 位小写字母数字（至少各含一个字母和数字），用户可再改成自定义路径。 */
export function generateSlug() {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const body = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
    if (/[a-z]/.test(body) && /[0-9]/.test(body)) return `s${body}`;
  }
}
