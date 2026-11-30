export type MediaKind = 'image' | 'audio';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB

export class MediaValidationError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'MediaValidationError';
    this.status = status;
    this.code = code;
  }
}

export interface DetectedMedia {
  kind: MediaKind;
  ext: 'jpg' | 'png' | 'webp' | 'gif' | 'avif' | 'mp3' | 'm4a' | 'ogg' | 'wav';
  mimeType: string;
  width?: number;
  height?: number;
}

export function maxBytesForKind(kind: MediaKind): number {
  return kind === 'image' ? MAX_IMAGE_BYTES : MAX_AUDIO_BYTES;
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } | undefined {
  let offset = 2;
  while (offset + 9 <= buf.length) {
    if (buf[offset] !== 0xff) break;
    while (offset < buf.length && buf[offset] === 0xff) offset++;
    if (offset >= buf.length) break;
    const marker = buf[offset++];
    // 独立无长度段：SOI/EOI/TEM/RST0-7
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buf.length) break;
    const segmentLength = buf.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buf.length) break;
    // SOF0 / SOF1 / SOF2 / SOF3（常见基线、渐进 JPEG）
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3) {
      if (segmentLength >= 7) {
        const height = buf.readUInt16BE(offset + 3);
        const width = buf.readUInt16BE(offset + 5);
        if (width > 0 && height > 0) return { width, height };
      }
      break;
    }
    offset += segmentLength;
  }
  return undefined;
}

function readWebpDimensions(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.length < 30) return undefined;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  if (chunk === 'VP8L' && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  return undefined;
}

export function readImageDimensions(buf: Buffer, ext: DetectedMedia['ext']): { width: number; height: number } | undefined {
  if (ext === 'png' && buf.length >= 24 && buf.toString('ascii', 12, 16) === 'IHDR') {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  if (ext === 'gif' && buf.length >= 10) {
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  if (ext === 'webp') return readWebpDimensions(buf);
  if (ext === 'jpg') return readJpegDimensions(buf);
  return undefined;
}

function sniffImage(buf: Buffer): Omit<DetectedMedia, 'width' | 'height'> | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: 'image', ext: 'jpg', mimeType: 'image/jpeg' };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { kind: 'image', ext: 'png', mimeType: 'image/png' };
  }
  if (buf.length >= 6) {
    const sig6 = buf.toString('ascii', 0, 6);
    if (sig6 === 'GIF87a' || sig6 === 'GIF89a') {
      return { kind: 'image', ext: 'gif', mimeType: 'image/gif' };
    }
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { kind: 'image', ext: 'webp', mimeType: 'image/webp' };
  }
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis') {
      return { kind: 'image', ext: 'avif', mimeType: 'image/avif' };
    }
  }
  return null;
}

function sniffAudio(buf: Buffer): Omit<DetectedMedia, 'width' | 'height'> | null {
  // MP3: ID3 标签头或 MPEG 帧同步头（11 位全 1 且非保留层）
  if (buf.length >= 3 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    return { kind: 'audio', ext: 'mp3', mimeType: 'audio/mpeg' };
  }
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && (buf[1] & 0x06) !== 0 && (buf[1] & 0x18) !== 0x08) {
    return { kind: 'audio', ext: 'mp3', mimeType: 'audio/mpeg' };
  }
  // OGG
  if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'OggS') {
    return { kind: 'audio', ext: 'ogg', mimeType: 'audio/ogg' };
  }
  // WAV
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
    return { kind: 'audio', ext: 'wav', mimeType: 'audio/wav' };
  }
  // M4A / MP4 音频容器
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (['M4A ', 'M4B ', 'mp42', 'isom', 'dash'].includes(brand)) {
      return { kind: 'audio', ext: 'm4a', mimeType: 'audio/mp4' };
    }
  }
  return null;
}

/** 通过文件字节魔数与大小校验上传内容，不信任前端声明的 MIME 或后缀。 */
export function validateMediaBuffer(buf: Buffer, expectedKind: MediaKind): DetectedMedia {
  if (buf.length === 0) {
    throw new MediaValidationError(400, 'EMPTY_FILE', '上传文件不能为空');
  }
  const limit = maxBytesForKind(expectedKind);
  if (buf.length > limit) {
    const mb = Math.round(limit / (1024 * 1024));
    throw new MediaValidationError(413, 'FILE_TOO_LARGE', `文件大小不能超过 ${mb} MB`);
  }

  const detected = expectedKind === 'image' ? sniffImage(buf) : sniffAudio(buf);
  if (!detected) {
    const allowed = expectedKind === 'image' ? 'JPG、PNG、WebP、GIF、AVIF 图片' : 'MP3、M4A、OGG、WAV 音频';
    throw new MediaValidationError(415, 'UNSUPPORTED_MEDIA_TYPE', `不支持的文件格式，请上传有效的 ${allowed}`);
  }

  const dims = expectedKind === 'image' ? readImageDimensions(buf, detected.ext) : undefined;
  return { ...detected, ...dims };
}
