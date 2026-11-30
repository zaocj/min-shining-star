import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import COS from 'cos-nodejs-sdk-v5';
import { httpsUrlSchema } from '../content/primitives.ts';
import { validateMediaBuffer, type MediaKind } from './validate.ts';

export type UploadStorageMode = 'local' | 'cos';
export type UploadStorageConfigMode = 'auto' | UploadStorageMode;

export interface UploadResult {
  url: string;
  key: string;
  storage: UploadStorageMode;
  kind: MediaKind;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
}

export interface MediaStorage {
  readonly mode: UploadStorageMode;
  upload(buffer: Buffer, kind: MediaKind): Promise<UploadResult>;
}

export interface CosUploadConfig {
  secretId: string;
  secretKey: string;
  bucket: string;
  region: string;
  publicBaseUrl: string;
}

export interface CosPutBackend {
  putObject(params: { Key: string; Body: Buffer; ContentType: string; CacheControl: string }): Promise<unknown>;
}

/** 严格匹配受控本地上传相对路径，杜绝路径穿越。 */
export const RELATIVE_UPLOAD_PATH_PATTERN = /^(images|audio)\/\d{6}\/[a-f0-9]{24}\.(jpe?g|png|webp|gif|avif|mp3|m4a|ogg|wav)$/;

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
};

export function mimeTypeForUploadPath(relativePath: string): string | null {
  const match = RELATIVE_UPLOAD_PATH_PATTERN.exec(relativePath);
  if (!match) return null;
  return MIME_BY_EXT[match[2]] ?? null;
}

function buildRelativeKey(kind: MediaKind, ext: string, now = new Date()): string {
  const folder = kind === 'image' ? 'images' : 'audio';
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const id = randomBytes(12).toString('hex');
  return `${folder}/${yyyy}${mm}/${id}.${ext}`;
}

export function hasCosCredentials(config: Partial<CosUploadConfig>): boolean {
  return Boolean(
    config.secretId?.trim() &&
    config.secretKey?.trim() &&
    config.bucket?.trim() &&
    config.region?.trim(),
  );
}

export function resolveUploadStorageMode(
  configured: UploadStorageConfigMode,
  cosConfig: Partial<CosUploadConfig>,
): UploadStorageMode {
  if (configured === 'local') return 'local';
  if (configured === 'cos') return 'cos';
  return hasCosCredentials(cosConfig) ? 'cos' : 'local';
}

export function createLocalMediaStorage(uploadDir: string, now?: () => Date): MediaStorage {
  const root = resolve(uploadDir);
  return {
    mode: 'local',
    async upload(buffer, kind) {
      const detected = validateMediaBuffer(buffer, kind);
      const relativeKey = buildRelativeKey(kind, detected.ext, now ? now() : new Date());
      const targetPath = join(root, relativeKey);
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFile(targetPath, buffer);
      return {
        url: `/uploads/${relativeKey}`,
        key: relativeKey,
        storage: 'local',
        kind,
        mimeType: detected.mimeType,
        size: buffer.length,
        width: detected.width,
        height: detected.height,
      };
    },
  };
}

function createCosPutBackend(config: CosUploadConfig): CosPutBackend {
  const client = new COS({ SecretId: config.secretId, SecretKey: config.secretKey, Timeout: 30000 });
  const location = { Bucket: config.bucket, Region: config.region };
  return {
    putObject: (params) => client.putObject({ ...location, ...params }),
  };
}

export function createCosMediaStorage(
  config: CosUploadConfig,
  backend?: CosPutBackend,
  now?: () => Date,
): MediaStorage {
  for (const field of ['secretId', 'secretKey', 'bucket', 'region'] as const) {
    if (!config[field]?.trim()) throw new Error(`COS upload configuration missing: ${field}`);
  }
  const base = new URL(httpsUrlSchema.parse(config.publicBaseUrl));
  if (base.pathname !== '/' || base.search || base.hash) {
    throw new Error('COS_PUBLIC_BASE_URL must be an HTTPS origin');
  }
  const client = backend ?? createCosPutBackend(config);
  return {
    mode: 'cos',
    async upload(buffer, kind) {
      const detected = validateMediaBuffer(buffer, kind);
      const relativeKey = buildRelativeKey(kind, detected.ext, now ? now() : new Date());
      const cosKey = `uploads/${relativeKey}`;
      await client.putObject({
        Key: cosKey,
        Body: buffer,
        ContentType: detected.mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      });
      return {
        url: `${base.origin}/${cosKey}`,
        key: cosKey,
        storage: 'cos',
        kind,
        mimeType: detected.mimeType,
        size: buffer.length,
        width: detected.width,
        height: detected.height,
      };
    },
  };
}
