import { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';

export interface UploadedMediaItem {
  url: string;
  storage: 'local' | 'cos';
  kind: 'image' | 'audio';
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  fileName: string;
}

const ACCEPT_BY_KIND = {
  image: 'image/jpeg,image/png,image/webp,image/gif,image/avif,.jpg,.jpeg,.png,.webp,.gif,.avif',
  audio: 'audio/mpeg,audio/mp4,audio/ogg,audio/wav,.mp3,.m4a,.ogg,.wav',
} as const;

export default function MediaUploadButton({
  kind,
  label,
  multiple = false,
  compact = false,
  onUploaded,
  onError,
}: {
  kind: 'image' | 'audio';
  label: string;
  multiple?: boolean;
  compact?: boolean;
  onUploaded: (items: UploadedMediaItem[]) => void;
  onError: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setProgress({ done: 0, total: files.length });
    const uploaded: UploadedMediaItem[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const form = new FormData();
        form.set('kind', kind);
        form.set('file', file);
        const res = await fetch('/api/v1/editor/uploads', { method: 'POST', body: form });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          errors.push(`${file.name}：${json?.error?.message ?? '上传失败'}`);
        } else if (json?.data) {
          uploaded.push({ ...json.data, fileName: file.name });
        }
      } catch {
        errors.push(`${file.name}：网络异常`);
      }
      setProgress({ done: i + 1, total: files.length });
    }

    if (inputRef.current) inputRef.current.value = '';
    setProgress(null);

    if (uploaded.length > 0) onUploaded(uploaded);
    if (errors.length > 0) onError(errors.join('；'));
  }

  const busy = progress !== null;
  const busyText = busy && progress.total > 1 ? `上传中 ${progress.done}/${progress.total}` : '上传中…';

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept={ACCEPT_BY_KIND[kind]}
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className={
          compact
            ? 'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#dfd3c6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4a403a] transition-colors hover:bg-[#f5eee6] disabled:opacity-50'
            : 'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-medium text-cream shadow-2xs transition-colors hover:bg-primary-dark disabled:opacity-50'
        }
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
        <span>{busy ? busyText : label}</span>
      </button>
    </>
  );
}
