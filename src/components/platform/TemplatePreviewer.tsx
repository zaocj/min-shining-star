import { useState } from 'react';
import { ArrowLeft, Monitor, RotateCcw, Smartphone, Sparkles } from 'lucide-react';
import type { Audience } from '../../lib/content/primitives';

export interface PreviewTemplateInfo {
  key: string;
  name: string;
  subtitle: string;
  category: string;
  themeColor: string;
  audiences: readonly Audience[];
}

const AUDIENCE_LABEL: Record<Audience, string> = {
  couple: '新人自邀',
  'groom-parents': '男方父母版',
  'bride-parents': '女方父母版',
};

export default function TemplatePreviewer({
  template,
  initialAudience,
  initialOpening,
}: {
  template: PreviewTemplateInfo;
  initialAudience: Audience;
  initialOpening: 'envelope' | 'none';
}) {
  const [audience, setAudience] = useState<Audience>(initialAudience);
  const [opening, setOpening] = useState<'envelope' | 'none'>(initialOpening);
  const [viewport, setViewport] = useState<'mobile' | 'desktop'>('mobile');
  const [reloadSeed, setReloadSeed] = useState(0);

  const iframeSrc = `/preview/template/${template.key}?audience=${encodeURIComponent(audience)}&opening=${opening}&r=${reloadSeed}`;
  const useHref = `/editor/new?template=${encodeURIComponent(template.key)}&audience=${encodeURIComponent(audience)}`;

  function switchAudience(next: Audience) {
    if (next === audience) return;
    setAudience(next);
  }

  function switchOpening(next: 'envelope' | 'none') {
    if (next === opening) return;
    setOpening(next);
  }

  function replay() {
    setReloadSeed((n) => n + 1);
  }

  return (
    <div className="flex min-h-svh flex-col bg-[#f4efe9] text-[#2f2a26]">
      {/* 顶部控制栏 */}
      <header className="sticky top-0 z-30 border-b border-[#e4d9cd] bg-[#faf7f2]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* 左侧：返回与模板标题 */}
          <div className="flex min-w-0 items-center gap-3">
            <a
              href="/#collection"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd3c6] bg-white px-3 py-1.5 text-xs font-medium text-[#4f433b] transition-colors hover:bg-[#f5eee6] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>返回精选模板</span>
            </a>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: template.themeColor }}
                />
                <h1 className="truncate font-serif-sc text-sm font-semibold sm:text-base">
                  {template.name}
                </h1>
                <span className="hidden rounded-full bg-[#efe6dc] px-2 py-0.5 text-[11px] text-[#6c5e54] sm:inline-block">
                  {template.category}
                </span>
              </div>
            </div>
          </div>

          {/* 中间：视角切换 / 开场方式 / 视口切换 / 重播 */}
          <div className="order-3 flex w-full flex-wrap items-center justify-center gap-2 border-t border-[#ebe2d7] pt-2.5 md:order-2 md:w-auto md:border-t-0 md:pt-0">
            {template.audiences.length > 1 && (
              <div className="inline-flex rounded-full border border-[#dfd3c6] bg-white p-0.5 text-xs" role="group" aria-label="邀请人视角">
                {template.audiences.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => switchAudience(item)}
                    className={`rounded-full px-3 py-1 font-medium transition-colors ${
                      audience === item ? 'bg-primary text-cream shadow-xs' : 'text-[#6c5e54] hover:text-[#2f2a26]'
                    }`}
                  >
                    {AUDIENCE_LABEL[item]}
                  </button>
                ))}
              </div>
            )}

            <div className="inline-flex rounded-full border border-[#dfd3c6] bg-white p-0.5 text-xs" role="group" aria-label="开场方式">
              <button
                type="button"
                onClick={() => switchOpening('envelope')}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  opening === 'envelope' ? 'bg-[#2f2a26] text-white' : 'text-[#6c5e54] hover:text-[#2f2a26]'
                }`}
              >
                信封开场
              </button>
              <button
                type="button"
                onClick={() => switchOpening('none')}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  opening === 'none' ? 'bg-[#2f2a26] text-white' : 'text-[#6c5e54] hover:text-[#2f2a26]'
                }`}
              >
                直看正文
              </button>
            </div>

            <div className="hidden rounded-full border border-[#dfd3c6] bg-white p-0.5 text-xs md:inline-flex" role="group" aria-label="预览视口">
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                  viewport === 'mobile' ? 'bg-[#efe6dc] text-[#2f2a26]' : 'text-[#6c5e54] hover:text-[#2f2a26]'
                }`}
                aria-label="手机视口预览"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>手机</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                  viewport === 'desktop' ? 'bg-[#efe6dc] text-[#2f2a26]' : 'text-[#6c5e54] hover:text-[#2f2a26]'
                }`}
                aria-label="桌面宽屏预览"
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>宽屏</span>
              </button>
            </div>

            <button
              type="button"
              onClick={replay}
              className="inline-flex items-center gap-1 rounded-full border border-[#dfd3c6] bg-white px-3 py-1.5 text-xs font-medium text-[#4f433b] transition-colors hover:bg-[#f5eee6]"
              title="重新加载预览（可重播信封动效）"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重播</span>
            </button>
          </div>

          {/* 右侧：主行动按钮 */}
          <div className="order-2 flex items-center gap-2 md:order-3">
            <a
              href={useHref}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-cream shadow-sm shadow-primary/25 transition-colors hover:bg-primary-dark sm:px-5 sm:text-sm"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>使用此模板</span>
            </a>
          </div>
        </div>
      </header>

      {/* 预览画布 */}
      <main className="flex flex-1 flex-col items-center justify-center p-0 sm:p-6">
        <div
          className={`relative flex w-full flex-1 flex-col overflow-hidden bg-white transition-all duration-300 ${
            viewport === 'mobile'
              ? 'min-h-[calc(100svh-6.5rem)] sm:min-h-0 sm:h-[min(844px,calc(100svh-7.5rem))] sm:max-w-[390px] sm:flex-none sm:rounded-[38px] sm:border-[10px] sm:border-[#241f1c] sm:shadow-[0_28px_80px_rgba(36,31,28,0.24)]'
              : 'min-h-[calc(100svh-6.5rem)] sm:min-h-[calc(100svh-7.5rem)] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-[#dfd3c6] sm:shadow-[0_20px_60px_rgba(36,31,28,0.12)]'
          }`}
        >
          <iframe
            key={iframeSrc}
            src={iframeSrc}
            title={`${template.name} 实时预览`}
            className="h-full min-h-[calc(100svh-6.5rem)] w-full flex-1 border-0 sm:min-h-0"
          />
        </div>

        <p className="hidden pt-3 text-xs text-[#7c6d61] sm:block">
          当前展示为示例内容（林屿 &amp; 苏念安），点击右上角「使用此模板」即可替换为你的专属婚礼信息。
        </p>
      </main>
    </div>
  );
}
