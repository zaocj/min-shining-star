import { dirname, join, resolve } from 'node:path';
import {
  COS_BUCKET, COS_PUBLIC_BASE_URL, COS_REGION, COS_SECRET_ID, COS_SECRET_KEY,
  DATABASE_PATH, UPLOAD_DIR, UPLOAD_STORAGE,
} from 'astro:env/server';
import {
  createCosMediaStorage, createLocalMediaStorage, resolveUploadStorageMode,
  type MediaStorage, type UploadResult, type UploadStorageMode,
} from '../media/storage';
import type { MediaKind } from '../media/validate';

let cachedStorage: MediaStorage | undefined;

export function getLocalUploadDir(): string {
  if (UPLOAD_DIR?.trim()) return resolve(UPLOAD_DIR.trim());
  return join(dirname(resolve(DATABASE_PATH)), 'uploads');
}

export function getActiveUploadStorageMode(): UploadStorageMode {
  return resolveUploadStorageMode(UPLOAD_STORAGE, {
    secretId: COS_SECRET_ID,
    secretKey: COS_SECRET_KEY,
    bucket: COS_BUCKET,
    region: COS_REGION,
  });
}

function getMediaStorage(): MediaStorage {
  if (cachedStorage) return cachedStorage;
  const mode = getActiveUploadStorageMode();
  cachedStorage = mode === 'cos'
    ? createCosMediaStorage({
      secretId: COS_SECRET_ID ?? '',
      secretKey: COS_SECRET_KEY ?? '',
      bucket: COS_BUCKET ?? '',
      region: COS_REGION ?? '',
      publicBaseUrl: COS_PUBLIC_BASE_URL,
    })
    : createLocalMediaStorage(getLocalUploadDir());
  return cachedStorage;
}

export async function uploadMediaBuffer(buffer: Buffer, kind: MediaKind): Promise<UploadResult> {
  return getMediaStorage().upload(buffer, kind);
}
