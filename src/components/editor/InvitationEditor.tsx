import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Check, Copy, ExternalLink, Eye, FileText, Globe, Image as ImageIcon,
  Calendar, Link2, Loader2, PenLine, RefreshCw, Save, Send, Sparkles, X,
} from 'lucide-react';
import type { InvitationContent } from '../../lib/content/content-schema';
import type { EditorState } from '../../lib/content/editor-schema';
import type { Audience } from '../../lib/content/primitives';
import type { TemplateKey } from '../../templates/manifest';
import {
  BasicPanel, CopyPanel, MediaPanel, PublishPanel, SchedulePanel,
  type EditorTemplateSummary, type SlugCheckResult,
} from './EditorSections';

type TabId = 'basic' | 'schedule' | 'copy' | 'media' | 'publish';

const TABS: Array<{ id: TabId; label: string; icon: typeof FileText }> = [
  { id: 'basic', label: '基本信息', icon: Sparkles },
  { id: 'schedule', label: '宴席与日程', icon: Calendar },
  { id: 'copy', label: '邀请文案', icon: FileText },
  { id: 'media', label: '相册与音乐', icon: ImageIcon },
  { id: 'publish', label: '路径与分享', icon: Link2 },
];

export default function InvitationEditor({
  initialState,
  templates,
  siteOrigin,
  defaultMusicUrl,
  uploadStorageMode,
}: {
  initialState: EditorState;
  templates: readonly EditorTemplateSummary[];
  siteOrigin: string;
  defaultMusicUrl: string;
  uploadStorageMode: 'local' | 'cos';
}) {
  const [recordId, setRecordId] = useState<number | null>(initialState.id);
  const [status, setStatus] = useState<EditorState['status']>(initialState.status);
  const [previewToken, setPreviewToken] = useState<string | null>(initialState.previewToken);
  const [templateKey, setTemplateKey] = useState<TemplateKey>(initialState.templateKey);
  const [slug, setSlug] = useState<string>(initialState.slug);
  const [content, setContent] = useState<InvitationContent>(initialState.content);
  const [templateOptions, setTemplateOptions] = useState(initialState.templateOptions);
  const [shareTitle, setShareTitle] = useState<string | null>(initialState.shareTitle);
  const [shareDescription, setShareDescription] = useState<string | null>(initialState.shareDescription);
  const [noindex, setNoindex] = useState<boolean>(initialState.noindex);

  const [activeTab, setActiveTab] = useState<TabId>('basic');
  const [mobilePane, setMobilePane] = useState<'form' | 'preview'>('form');
  const [dirty, setDirty] = useState(false);

  // 实时预览状态
  const [previewOpening, setPreviewOpening] = useState<'none' | 'envelope'>('none');
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewStatus, setPreviewStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewRefreshSeed, setPreviewRefreshSeed] = useState(0);

  // Slug 唯一性校验状态
  const [slugCheck, setSlugCheck] = useState<SlugCheckResult>({ status: 'idle', message: null });

  // 保存 / 发布状态
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | 'unpublish' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [publishedDialog, setPublishedDialog] = useState<{ slug: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const previewAbort = useRef<AbortController | null>(null);

  const payload = useMemo(
    () => ({
      templateKey,
      slug,
      content,
      templateOptions,
      shareTitle,
      shareDescription,
      noindex,
    }),
    [templateKey, slug, content, templateOptions, shareTitle, shareDescription, noindex],
  );

  // 实时预览（防抖 400ms POST /preview/live -> iframe srcDoc）
  useEffect(() => {
    setPreviewStatus('loading');
    const timer = window.setTimeout(async () => {
      previewAbort.current?.abort();
      const controller = new AbortController();
      previewAbort.current = controller;
      try {
        const res = await fetch('/preview/live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            ...payload,
            templateOptions: {
              ...payload.templateOptions,
              opening: previewOpening,
              autoScroll: false,
            },
          }),
        });
        if (controller.signal.aborted) return;
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          setPreviewStatus('error');
          setPreviewError(body?.error?.message ?? '请检查表单填写内容');
          return;
        }
        const html = await res.text();
        if (controller.signal.aborted) return;
        setPreviewHtml(html);
        setPreviewStatus('ready');
        setPreviewError(null);
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
        setPreviewStatus('error');
        setPreviewError('预览加载失败，请稍后刷新');
      }
    }, 400);

    return () => {
      window.clearTimeout(timer);
    };
  }, [payload, previewOpening, previewRefreshSeed]);

  // Slug 实时格式 + 唯一性校验（防抖 350ms）
  useEffect(() => {
    setSlugCheck({ status: 'checking', message: null });
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ slug });
        if (recordId) params.set('excludeId', String(recordId));
        const res = await fetch(`/api/v1/slugs/check?${params.toString()}`, { signal: controller.signal });
        const json = await res.json();
        if (controller.signal.aborted) return;
        const data = json.data as { valid: boolean; available: boolean; reason: string | null };
        if (!data.valid) {
          setSlugCheck({ status: 'invalid', message: data.reason ?? '路径格式不正确' });
        } else if (!data.available) {
          setSlugCheck({ status: 'taken', message: data.reason ?? '该路径已被占用' });
        } else {
          setSlugCheck({ status: 'available', message: null });
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setSlugCheck({ status: 'idle', message: null });
        }
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [slug, recordId]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }

  function handleSelectTemplate(nextKey: TemplateKey) {
    const nextMeta = templates.find((t) => t.key === nextKey);
    if (!nextMeta) return;
    setTemplateKey(nextKey);
    setDirty(true);
    // 切换模板时自动对齐其支持的视角与日历能力
    if (!nextMeta.audiences.includes(content.audience)) {
      handleChangeAudience(nextMeta.audiences[0]);
    }
    if (!nextMeta.showCalendar && templateOptions.showCalendar) {
      setTemplateOptions((prev) => ({ ...prev, showCalendar: false }));
    }
  }

  function handleChangeAudience(nextAudience: Audience) {
    setDirty(true);
    setContent((prev) => ({
      ...prev,
      audience: nextAudience,
      hosts: nextAudience === 'groom-parents'
        ? (prev.hosts.length > 0 ? prev.hosts : [{ label: '父亲', name: '林建国' }, { label: '母亲', name: '周婉清' }])
        : [],
      familyLabel: nextAudience === 'couple' ? null : (prev.familyLabel ?? '林府'),
    }));
  }

  function handleChangeContent(updater: (prev: InvitationContent) => InvitationContent) {
    setDirty(true);
    setContent(updater);
  }

  function handleChangeOptions(patch: Partial<typeof templateOptions>) {
    setDirty(true);
    setTemplateOptions((prev) => ({ ...prev, ...patch }));
  }

  function handleChangeShare(patch: {
    shareTitle?: string | null;
    shareDescription?: string | null;
    noindex?: boolean;
    shareImageUrl?: string;
    shareImageWidth?: number;
    shareImageHeight?: number;
  }) {
    setDirty(true);
    if (patch.shareTitle !== undefined) setShareTitle(patch.shareTitle);
    if (patch.shareDescription !== undefined) setShareDescription(patch.shareDescription);
    if (patch.noindex !== undefined) setNoindex(patch.noindex);
    if (patch.shareImageUrl !== undefined) {
      setContent((prev) => ({
        ...prev,
        shareImage: {
          url: patch.shareImageUrl!,
          width: patch.shareImageWidth ?? prev.shareImage?.width ?? 600,
          height: patch.shareImageHeight ?? prev.shareImage?.height ?? 600,
          alt: prev.shareImage?.alt ?? `${prev.groom.name}与${prev.bride.name}的婚礼请柬`,
        },
      }));
    }
  }

  async function submit(mode: 'draft' | 'publish') {
    setSavingMode(mode);
    setFormError(null);
    setFieldErrors({});
    try {
      const endpoint = recordId ? `/api/v1/editor/invitations/${recordId}` : '/api/v1/editor/invitations';
      const method = recordId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, ...payload }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const err = json?.error;
        setFormError(err?.message ?? '保存失败，请检查填写内容');
        if (err?.fields) {
          setFieldErrors(err.fields);
          if (err.fields.slug) setActiveTab('publish');
        }
        return;
      }

      const data = json.data as {
        id: number;
        slug: string;
        status: EditorState['status'];
        previewToken: string | null;
      };
      const wasNew = recordId === null;
      setRecordId(data.id);
      setStatus(data.status);
      setPreviewToken(data.previewToken);
      setSlug(data.slug);
      setDirty(false);

      if (wasNew && typeof window !== 'undefined') {
        window.history.replaceState(null, '', `/editor/${data.id}`);
      }

      if (mode === 'publish') {
        setPublishedDialog({ slug: data.slug });
      } else {
        showToast('草稿已保存');
      }
    } catch {
      setFormError('网络异常，请稍后重试');
    } finally {
      setSavingMode(null);
    }
  }

  async function handleUnpublish() {
    if (!recordId) return;
    setSavingMode('unpublish');
    setFormError(null);
    try {
      const res = await fetch(`/api/v1/editor/invitations/${recordId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unpublish' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setFormError(json?.error?.message ?? '撤回失败，请稍后重试');
        return;
      }
      setStatus('draft');
      showToast('已撤回为草稿，公开链接现已关闭');
    } finally {
      setSavingMode(null);
    }
  }

  function copyWithFeedback(key: string, value: string) {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  }

  const statusBadge =
    status === 'published'
      ? dirty
        ? { label: '已发布 · 有未发布更改', cls: 'bg-amber-100 text-amber-800 border-amber-200' }
        : { label: '已发布', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
      : recordId
        ? dirty
          ? { label: '草稿 · 有未保存更改', cls: 'bg-amber-100 text-amber-800 border-amber-200' }
          : { label: '草稿已保存', cls: 'bg-[#efe6dc] text-[#6b4f3a] border-[#dfd3c6]' }
        : { label: '新建草稿（未保存）', cls: 'bg-[#efe6dc] text-[#6b4f3a] border-[#dfd3c6]' };

  return (
    <div className="flex min-h-svh flex-col bg-[#f5efe7] text-[#2f2a26]">
      {/* 顶部编辑器工具栏 */}
      <header className="sticky top-0 z-30 border-b border-[#e5d9cc] bg-[#faf7f2]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <a
              href="/dashboard"
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#dfd3c6] bg-white px-3 py-1.5 text-xs font-medium text-[#4a403a] hover:bg-[#f5eee6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">我的请柬</span>
            </a>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate font-serif-sc text-sm font-semibold sm:text-base">
                  {content.groom.name || '新郎'} &amp; {content.bride.name || '新娘'}
                </h1>
                <span className={`hidden rounded-full border px-2.5 py-0.5 text-[11px] font-medium sm:inline-block ${statusBadge.cls}`}>
                  {statusBadge.label}
                </span>
              </div>
              <p className="hidden text-[11px] text-[#7c6d61] md:block">
                访问路径：/i/{slug || '未设置'}
              </p>
            </div>
          </div>

          {/* 移动端 编辑/预览 切换 */}
          <div className="inline-flex rounded-xl border border-[#e3d7ca] bg-[#f2eae0] p-0.5 text-xs lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePane('form')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 font-medium ${
                mobilePane === 'form' ? 'bg-white text-[#2f2a26] shadow-2xs' : 'text-[#6c5e54]'
              }`}
            >
              <PenLine className="h-3.5 w-3.5" /> 编辑
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 font-medium ${
                mobilePane === 'preview' ? 'bg-white text-[#2f2a26] shadow-2xs' : 'text-[#6c5e54]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" /> 预览
            </button>
          </div>

          {/* 右侧：保存草稿 / 正式发布 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingMode !== null}
              onClick={() => void submit('draft')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d8c9b8] bg-white px-3.5 py-2 text-xs font-medium text-[#2f2a26] transition-colors hover:bg-[#f5eee6] disabled:opacity-50 sm:px-4 sm:text-sm"
            >
              {savingMode === 'draft' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>保存草稿</span>
            </button>
            <button
              type="button"
              disabled={savingMode !== null}
              onClick={() => void submit('publish')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-cream shadow-sm shadow-primary/25 transition-colors hover:bg-primary-dark disabled:opacity-50 sm:px-5 sm:text-sm"
            >
              {savingMode === 'publish' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>{status === 'published' ? '更新线上版本' : '正式发布'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 错误提示条 / 轻提示 */}
      {formError && (
        <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-center text-xs font-medium text-red-700">
          {formError}
        </div>
      )}
      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#241f1c] px-5 py-2.5 text-xs font-medium text-[#faf7f2] shadow-lg">
          {toast}
        </div>
      )}

      {/* 主体：左表单 + 右实时预览 */}
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_450px]">
        {/* 左侧表单区 */}
        <section className={`border-r border-[#e5d9cc] px-4 py-5 sm:px-6 lg:block ${mobilePane === 'form' ? 'block' : 'hidden'}`}>
          {/* 标签栏 */}
          <nav className="mb-5 flex flex-wrap gap-1.5" aria-label="编辑模块">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                    active
                      ? 'bg-[#2f2a26] text-[#faf7f2] shadow-2xs'
                      : 'border border-[#e3d7ca] bg-white text-[#5d5047] hover:border-[#cbb8a5] hover:text-[#2f2a26]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {activeTab === 'basic' && (
            <BasicPanel
              templates={templates}
              templateKey={templateKey}
              content={content}
              templateOptions={templateOptions}
              errors={fieldErrors}
              onSelectTemplate={handleSelectTemplate}
              onChangeAudience={handleChangeAudience}
              onChangeContent={handleChangeContent}
              onChangeOptions={handleChangeOptions}
            />
          )}
          {activeTab === 'schedule' && (
            <SchedulePanel content={content} onChangeContent={handleChangeContent} />
          )}
          {activeTab === 'copy' && (
            <CopyPanel content={content} onChangeContent={handleChangeContent} />
          )}
          {activeTab === 'media' && (
            <MediaPanel
              content={content}
              defaultMusicUrl={defaultMusicUrl}
              uploadStorageMode={uploadStorageMode}
              onChangeContent={handleChangeContent}
            />
          )}
          {activeTab === 'publish' && (
            <PublishPanel
              siteOrigin={siteOrigin}
              id={recordId}
              status={status}
              previewToken={previewToken}
              slug={slug}
              slugCheck={slugCheck}
              shareTitle={shareTitle}
              shareDescription={shareDescription}
              noindex={noindex}
              content={content}
              onChangeSlug={(nextSlug) => { setDirty(true); setSlug(nextSlug); }}
              onChangeShare={handleChangeShare}
              onUnpublish={() => void handleUnpublish()}
              unpublishing={savingMode === 'unpublish'}
            />
          )}
        </section>

        {/* 右侧实时预览手机画布 */}
        <aside className={`flex-col items-center bg-[#ede4d8] px-4 py-5 lg:sticky lg:top-[57px] lg:flex lg:h-[calc(100svh-57px)] ${mobilePane === 'preview' ? 'flex' : 'hidden'}`}>
          {/* 预览状态与模式切换 */}
          <div className="mb-3 flex w-full max-w-[390px] items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-[#5d5047]">
              {previewStatus === 'loading' && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>实时渲染中…</span>
                </>
              )}
              {previewStatus === 'ready' && (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>实时预览已同步</span>
                </>
              )}
              {previewStatus === 'error' && (
                <span className="truncate text-amber-700" title={previewError ?? undefined}>
                  ⚠ {previewError ?? '有字段待完善'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-[#dfd3c6] bg-[#faf7f2] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewOpening('none')}
                  className={`cursor-pointer rounded-md px-2 py-1 font-medium ${
                    previewOpening === 'none' ? 'bg-white text-[#2f2a26] shadow-2xs' : 'text-[#7c6d61]'
                  }`}
                >
                  正文
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpening('envelope')}
                  className={`cursor-pointer rounded-md px-2 py-1 font-medium ${
                    previewOpening === 'envelope' ? 'bg-white text-[#2f2a26] shadow-2xs' : 'text-[#7c6d61]'
                  }`}
                >
                  信封
                </button>
              </div>
              <button
                type="button"
                aria-label="刷新实时预览"
                onClick={() => setPreviewRefreshSeed((n) => n + 1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#dfd3c6] bg-[#faf7f2] text-[#5d5047] hover:bg-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 390px 拟真手机外框 */}
          <div className="relative h-[min(760px,calc(100svh-136px))] w-full max-w-[390px] overflow-hidden rounded-[38px] border-[9px] border-[#241f1c] bg-white shadow-[0_24px_64px_rgba(36,31,28,0.26)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-2 z-20 h-4 w-20 -translate-x-1/2 rounded-full bg-[#241f1c]/90"
            />
            {previewHtml ? (
              <iframe
                title="婚礼请柬实时预览"
                srcDoc={previewHtml}
                className="h-full w-full border-0 bg-white"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[#7c6d61]">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span>正在生成实时预览…</span>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* 发布成功弹窗 */}
      {publishedDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-3xl border border-[#e8dfd5] bg-white p-6 shadow-2xl">
            <button
              type="button"
              aria-label="关闭弹窗"
              onClick={() => setPublishedDialog(null)}
              className="absolute right-4 top-4 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#7c6d61] hover:bg-[#f5eee6]"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Globe className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-serif-sc text-xl font-semibold text-[#2f2a26]">婚礼请柬已正式发布</h2>
            <p className="mt-1.5 text-sm text-[#6c5e54]">
              现在可以将下方公开分享链接发送给亲朋好友；后续修改草稿不会影响线上页面，直到你再次点击「更新线上版本」。
            </p>

            <div className="mt-5 space-y-2.5">
              {[
                { key: 'short', label: '推荐分享链接', path: `/i/${publishedDialog.slug}` },
                { key: 'root', label: '短路径链接', path: `/${publishedDialog.slug}` },
              ].map((item) => {
                const fullUrl = `${siteOrigin}${item.path}`;
                return (
                  <div key={item.key} className="rounded-xl border border-[#ece3d9] bg-[#faf7f2] p-3">
                    <p className="text-[11px] font-medium text-[#7c6d61]">{item.label}</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <code className="min-w-0 flex-1 truncate text-xs text-[#2f2a26]">{fullUrl}</code>
                      <button
                        type="button"
                        onClick={() => copyWithFeedback(item.key, fullUrl)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#dfd3c6] bg-white px-2.5 py-1 text-xs hover:bg-[#f5eee6]"
                      >
                        {copiedKey === item.key ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedKey === item.key ? '已复制' : '复制'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPublishedDialog(null)}
                className="cursor-pointer rounded-full border border-[#dfd3c6] px-4 py-2 text-sm text-[#5d5047] hover:bg-[#f5eee6]"
              >
                继续编辑
              </button>
              <a
                href={`/i/${publishedDialog.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-medium text-cream hover:bg-primary-dark"
              >
                <span>打开公开页</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
