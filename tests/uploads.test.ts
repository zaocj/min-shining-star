import { expect, test } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mediaUrlSchema } from '../src/lib/content/primitives';
import {
  createCosMediaStorage, createLocalMediaStorage, mimeTypeForUploadPath, resolveUploadStorageMode,
} from '../src/lib/media/storage';
import { MAX_IMAGE_BYTES, MediaValidationError, validateMediaBuffer } from '../src/lib/media/validate';

function makePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function makeJpeg(width: number, height: number): Buffer {
  const buf = Buffer.alloc(20);
  buf[0] = 0xff; buf[1] = 0xd8; // SOI
  buf[2] = 0xff; buf[3] = 0xc0; // SOF0
  buf.writeUInt16BE(11, 4);     // length
  buf[6] = 8;                   // precision
  buf.writeUInt16BE(height, 7);
  buf.writeUInt16BE(width, 9);
  buf[18] = 0xff; buf[19] = 0xd9;
  return buf;
}

function makeGif(width: number, height: number): Buffer {
  const buf = Buffer.alloc(14);
  buf.write('GIF89a', 0, 'ascii');
  buf.writeUInt16LE(width, 6);
  buf.writeUInt16LE(height, 8);
  return buf;
}

function makeMp3(): Buffer {
  return Buffer.concat([Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x00', 'binary'), Buffer.alloc(64, 0xaa)]);
}

function makeWav(): Buffer {
  const buf = Buffer.alloc(44);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36, 4);
  buf.write('WAVE', 8, 'ascii');
  return buf;
}

function expectMediaError(fn: () => unknown, status: number) {
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(MediaValidationError);
  expect((caught as MediaValidationError).status).toBe(status);
}

test('validateMediaBuffer detects real image/audio magic bytes, parses dimensions and rejects unsafe files', () => {
  const png = validateMediaBuffer(makePng(640, 480), 'image');
  expect(png).toEqual({ kind: 'image', ext: 'png', mimeType: 'image/png', width: 640, height: 480 });

  const jpg = validateMediaBuffer(makeJpeg(1200, 1600), 'image');
  expect(jpg).toEqual({ kind: 'image', ext: 'jpg', mimeType: 'image/jpeg', width: 1200, height: 1600 });

  const gif = validateMediaBuffer(makeGif(320, 240), 'image');
  expect(gif).toEqual({ kind: 'image', ext: 'gif', mimeType: 'image/gif', width: 320, height: 240 });

  const mp3 = validateMediaBuffer(makeMp3(), 'audio');
  expect(mp3.ext).toBe('mp3');
  expect(mp3.mimeType).toBe('audio/mpeg');

  const wav = validateMediaBuffer(makeWav(), 'audio');
  expect(wav.ext).toBe('wav');
  expect(wav.mimeType).toBe('audio/wav');

  // 拒绝 SVG、HTML、空文件、类型错配与超大文件
  expectMediaError(() => validateMediaBuffer(Buffer.from('<svg onload="alert(1)"></svg>'), 'image'), 415);
  expectMediaError(() => validateMediaBuffer(Buffer.from('<html>evil</html>'), 'image'), 415);
  expectMediaError(() => validateMediaBuffer(Buffer.alloc(0), 'image'), 400);
  expectMediaError(() => validateMediaBuffer(makeMp3(), 'image'), 415);
  expectMediaError(() => validateMediaBuffer(makePng(10, 10), 'audio'), 415);
  expectMediaError(() => validateMediaBuffer(Buffer.alloc(MAX_IMAGE_BYTES + 1), 'image'), 413);
});

test('local storage writes validated image/audio files and returns safe mediaUrlSchema paths', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'shining-star-local-upload-'));
  try {
    const fixedNow = () => new Date('2026-11-26T08:00:00Z');
    const storage = createLocalMediaStorage(dir, fixedNow);
    const pngBuf = makePng(900, 1200);
    const img = await storage.upload(pngBuf, 'image');
    expect(img.storage).toBe('local');
    expect(img.url).toMatch(/^\/uploads\/images\/202611\/[a-f0-9]{24}\.png$/);
    expect(img.width).toBe(900);
    expect(img.height).toBe(1200);
    expect(mediaUrlSchema.safeParse(img.url).success).toBe(true);
    expect(existsSync(join(dir, img.key))).toBe(true);
    expect(readFileSync(join(dir, img.key))).toEqual(pngBuf);

    const mp3 = await storage.upload(makeMp3(), 'audio');
    expect(mp3.url).toMatch(/^\/uploads\/audio\/202611\/[a-f0-9]{24}\.mp3$/);
    expect(mediaUrlSchema.safeParse(mp3.url).success).toBe(true);

    expect(mimeTypeForUploadPath(img.key)).toBe('image/png');
    expect(mimeTypeForUploadPath('../etc/passwd')).toBeNull();
    expect(mimeTypeForUploadPath('images/202611/evil.svg')).toBeNull();
    expect(mediaUrlSchema.safeParse('/uploads/../secret.png').success).toBe(false);
    expect(mediaUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('COS storage uploads with immutable cache headers and auto mode resolves cleanly', async () => {
  const calls: Array<{ Key: string; ContentType: string; CacheControl: string; size: number }> = [];
  const cos = createCosMediaStorage(
    {
      secretId: 'id', secretKey: 'key', bucket: 'bucket-1', region: 'ap-guangzhou',
      publicBaseUrl: 'https://images.example.com/',
    },
    {
      async putObject(params) {
        calls.push({ Key: params.Key, ContentType: params.ContentType, CacheControl: params.CacheControl, size: params.Body.length });
      },
    },
    () => new Date('2026-11-26T08:00:00Z'),
  );

  const res = await cos.upload(makeJpeg(1000, 1500), 'image');
  expect(res.storage).toBe('cos');
  expect(res.url).toMatch(/^https:\/\/images\.example\.com\/uploads\/images\/202611\/[a-f0-9]{24}\.jpg$/);
  expect(res.width).toBe(1000);
  expect(res.height).toBe(1500);
  expect(calls.length).toBe(1);
  expect(calls[0].ContentType).toBe('image/jpeg');
  expect(calls[0].CacheControl).toMatch(/immutable/);

  expect(resolveUploadStorageMode('auto', {})).toBe('local');
  expect(resolveUploadStorageMode('auto', { secretId: 'a', secretKey: 'b', bucket: 'c', region: 'd' })).toBe('cos');
  expect(resolveUploadStorageMode('local', { secretId: 'a', secretKey: 'b', bucket: 'c', region: 'd' })).toBe('local');
  expect(resolveUploadStorageMode('cos', {})).toBe('cos');
});
