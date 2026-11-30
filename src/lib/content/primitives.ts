import { z } from 'zod';

// 各版本内容 schema 与对外 DTO 共用的基础字段。
export const text = z.string().trim().min(1).max(2000);
export const isoDateTime = z.iso.datetime({ offset: true });

export const albumSlugSchema = z.string().regex(/^photo[a-z0-9]{12}$/, '相册 slug 必须是 photo 加 12 位小写字母或数字');

export const httpsUrlSchema = z.url().refine((v) => {
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}, '资源必须使用绝对 HTTPS URL');

/** 站内受控上传路径：固定目录、24 位十六进制文件名与白名单后缀，杜绝路径穿越与脚本注入。 */
export const LOCAL_UPLOAD_PATH_PATTERN = /^\/uploads\/(?:images|audio)\/\d{6}\/[a-f0-9]{24}\.(?:jpe?g|png|webp|gif|avif|mp3|m4a|ogg|wav)$/;

/** 媒体资源（封面、头像、相册、背景音乐）：允许绝对 HTTPS URL 或站内本地上传路径。 */
export const mediaUrlSchema = z.string().trim().min(1).refine((v) => {
  if (LOCAL_UPLOAD_PATH_PATTERN.test(v)) return true;
  return httpsUrlSchema.safeParse(v).success;
}, '媒体资源必须使用绝对 HTTPS 链接或站内上传地址');

export const timezoneSchema = z.string().min(1).refine((value) => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
}, '无效的时区');

export const audienceSchema = z.enum(['couple', 'groom-parents', 'bride-parents']);
export type Audience = z.infer<typeof audienceSchema>;
export const personIdSchema = z.enum(['groom', 'bride']);
export type PersonId = z.infer<typeof personIdSchema>;

export const hostSchema = z.object({ label: text, name: text });

export const photoSchema = z.object({
  url: mediaUrlSchema,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alt: text,
});
export const galleryPhotoSchema = photoSchema.partial({ width: true, height: true });

export const mediaSchema = z.object({ cover: photoSchema, groomAvatarUrl: mediaUrlSchema, brideAvatarUrl: mediaUrlSchema });

export const copySchema = z.object({
  envelopeRoles: text.nullable(), heroTagline: text,
  announcement: z.array(text).min(1), inviteLines: z.array(text).min(1),
  countdownPrefix: text, countdownDone: text,
  thanks: z.object({ title: text, message: text }),
});

export const navigationSchema = z.object({ provider: z.literal('amap'), keyword: text, city: text });

export const legalSchema = z.object({ icpNumber: text, owner: text, url: httpsUrlSchema });
