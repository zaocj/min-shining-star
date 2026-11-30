import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, Plus, RefreshCw, Trash2, AlertCircle, CheckCircle2, Loader2, HardDrive, Cloud } from 'lucide-react';
import type { InvitationContent, InvitationEvent } from '../../lib/content/content-schema';
import type { Audience } from '../../lib/content/primitives';
import { generateSlug, normalizeSlugInput } from '../../lib/content/slug';
import type { TemplateKey } from '../../templates/manifest';
import { combineIsoInTimezone, splitIsoInTimezone, TIMEZONE_OPTIONS } from './datetime';
import MediaUploadButton, { type UploadedMediaItem } from './MediaUploadButton';

export interface EditorTemplateSummary {
  key: TemplateKey;
  name: string;
  subtitle: string;
  category: string;
  themeColor: string;
  audiences: readonly Audience[];
  showCalendar: boolean;
}

export interface SlugCheckResult {
  status: 'idle' | 'checking' | 'available' | 'invalid' | 'taken';
  message: string | null;
}

export const AUDIENCE_OPTIONS: Record<Audience, string> = {
  couple: '新人自邀',
  'groom-parents': '男方父母版',
  'bride-parents': '女方父母版',
};

const EVENT_TYPE_OPTIONS: Array<{ value: InvitationEvent['type']; label: string }> = [
  { value: 'reception', label: '迎宾签到' },
  { value: 'ceremony', label: '婚礼仪式' },
  { value: 'banquet', label: '喜宴开席' },
  { value: 'party', label: '晚间派对' },
  { value: 'other', label: '其他环节' },
];

const inputClass =
  'w-full rounded-xl border border-[#dfd4c7] bg-white px-3.5 py-2.5 text-sm text-[#2f2a26] placeholder:text-[#a6988c] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15';
const labelClass = 'mb-1.5 block text-xs font-medium text-[#5a4d44]';

export function BasicPanel({
  templates,
  templateKey,
  content,
  templateOptions,
  errors,
  onSelectTemplate,
  onChangeAudience,
  onChangeContent,
  onChangeOptions,
}: {
  templates: readonly EditorTemplateSummary[];
  templateKey: TemplateKey;
  content: InvitationContent;
  templateOptions: { opening: 'envelope' | 'none'; autoScroll: boolean; showCountdown: boolean; showCalendar: boolean };
  errors: Record<string, string>;
  onSelectTemplate: (key: TemplateKey) => void;
  onChangeAudience: (audience: Audience) => void;
  onChangeContent: (updater: (prev: InvitationContent) => InvitationContent) => void;
  onChangeOptions: (patch: Partial<typeof templateOptions>) => void;
}) {
  const currentTemplate = templates.find((t) => t.key === templateKey) ?? templates[0];
  const { date: weddingDate, time: weddingTime } = splitIsoInTimezone(content.weddingAt, content.timezone);

  function updateWeddingDateTime(nextDate: string, nextTime: string, nextTz = content.timezone) {
    const nextIso = combineIsoInTimezone(nextDate, nextTime, nextTz);
    onChangeContent((prev) => ({ ...prev, timezone: nextTz, weddingAt: nextIso }));
  }

  return (
    <div className="space-y-6">
      {/* 模板与视角 */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5">
        <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">模板风格与邀请视角</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="ed-template">当前模板</label>
            <select
              id="ed-template"
              value={templateKey}
              onChange={(e) => onSelectTemplate(e.target.value as TemplateKey)}
              className={inputClass}
            >
              {templates.map((item) => (
                <option key={item.key} value={item.key}>
                  [{item.category}] {item.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="ed-audience">邀请人视角</label>
            <select
              id="ed-audience"
              value={content.audience}
              onChange={(e) => onChangeAudience(e.target.value as Audience)}
              className={inputClass}
            >
              {currentTemplate.audiences.map((aud) => (
                <option key={aud} value={aud}>{AUDIENCE_OPTIONS[aud]}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 新人信息 */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5">
        <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">新人与署名信息</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="ed-groom">新郎姓名 *</label>
            <input
              id="ed-groom"
              type="text"
              value={content.groom.name}
              onChange={(e) => onChangeContent((prev) => ({ ...prev, groom: { name: e.target.value } }))}
              placeholder="例如：林屿"
              className={inputClass}
            />
            {errors['content.groom.name'] && <p className="mt-1 text-xs text-red-600">{errors['content.groom.name']}</p>}
          </div>
          <div>
            <label className={labelClass} htmlFor="ed-bride">新娘姓名 *</label>
            <input
              id="ed-bride"
              type="text"
              value={content.bride.name}
              onChange={(e) => onChangeContent((prev) => ({ ...prev, bride: { name: e.target.value } }))}
              placeholder="例如：苏念安"
              className={inputClass}
            />
            {errors['content.bride.name'] && <p className="mt-1 text-xs text-red-600">{errors['content.bride.name']}</p>}
          </div>
        </div>

        {content.audience !== 'couple' && (
          <div className="mt-4">
            <label className={labelClass} htmlFor="ed-family">府第称谓（选填）</label>
            <input
              id="ed-family"
              type="text"
              value={content.familyLabel ?? ''}
              onChange={(e) => onChangeContent((prev) => ({ ...prev, familyLabel: e.target.value.trim() ? e.target.value : null }))}
              placeholder="例如：林府 / 苏府"
              className={inputClass}
            />
          </div>
        )}

        {content.audience === 'groom-parents' && (
          <div className="mt-4 border-t border-[#f0e7dc] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5a4d44]">父母署名（男方父母版展示）</span>
              <button
                type="button"
                onClick={() => onChangeContent((prev) => ({ ...prev, hosts: [...prev.hosts, { label: '父亲', name: '' }] }))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#f5eee6] px-2.5 py-1 text-xs font-medium text-[#5a4d44] hover:bg-[#ebe0d3]"
              >
                <Plus className="h-3.5 w-3.5" /> 添加署名
              </button>
            </div>
            <div className="mt-3 space-y-2.5">
              {content.hosts.map((host, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={host.label}
                    onChange={(e) => onChangeContent((prev) => ({
                      ...prev,
                      hosts: prev.hosts.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                    }))}
                    placeholder="称谓（如 父亲）"
                    className={`${inputClass} max-w-[120px]`}
                  />
                  <input
                    type="text"
                    value={host.name}
                    onChange={(e) => onChangeContent((prev) => ({
                      ...prev,
                      hosts: prev.hosts.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                    }))}
                    placeholder="姓名"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    aria-label="删除此署名"
                    onClick={() => onChangeContent((prev) => ({ ...prev, hosts: prev.hosts.filter((_, i) => i !== idx) }))}
                    className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#e6dbd0] text-[#8a7a6e] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 婚礼日期时间 */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5">
        <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">婚礼日期与时间</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className={labelClass} htmlFor="ed-date">婚礼日期 *</label>
            <input
              id="ed-date"
              type="date"
              value={weddingDate}
              onChange={(e) => updateWeddingDateTime(e.target.value, weddingTime)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ed-time">典礼/主时间 *</label>
            <input
              id="ed-time"
              type="time"
              value={weddingTime}
              onChange={(e) => updateWeddingDateTime(weddingDate, e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ed-lunar">农历日期（选填）</label>
            <input
              id="ed-lunar"
              type="text"
              value={content.lunarText ?? ''}
              onChange={(e) => onChangeContent((prev) => ({ ...prev, lunarText: e.target.value.trim() ? e.target.value : null }))}
              placeholder="例如：农历四月十五"
              className={inputClass}
            />
          </div>
        </div>
        <div className="mt-4">
          <label className={labelClass} htmlFor="ed-tz">时区</label>
          <select
            id="ed-tz"
            value={content.timezone}
            onChange={(e) => updateWeddingDateTime(weddingDate, weddingTime, e.target.value)}
            className={inputClass}
          >
            {TIMEZONE_OPTIONS.map((tz) => (
              <option key={tz.value} value={tz.value}>{tz.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 展示开关 */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5">
        <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">交互与模块开关</h3>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#ece3d9] bg-[#fcfaf7] px-3.5 py-3 text-sm">
            <span>信封/封面开场动画</span>
            <input
              type="checkbox"
              checked={templateOptions.opening === 'envelope'}
              onChange={(e) => onChangeOptions({ opening: e.target.checked ? 'envelope' : 'none' })}
              className="h-4 w-4 accent-primary"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#ece3d9] bg-[#fcfaf7] px-3.5 py-3 text-sm">
            <span>开启后自动缓缓下滑</span>
            <input
              type="checkbox"
              checked={templateOptions.autoScroll}
              onChange={(e) => onChangeOptions({ autoScroll: e.target.checked })}
              className="h-4 w-4 accent-primary"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#ece3d9] bg-[#fcfaf7] px-3.5 py-3 text-sm">
            <span>展示婚礼倒计时</span>
            <input
              type="checkbox"
              checked={templateOptions.showCountdown}
              onChange={(e) => onChangeOptions({ showCountdown: e.target.checked })}
              className="h-4 w-4 accent-primary"
            />
          </label>
          {currentTemplate.showCalendar && (
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#ece3d9] bg-[#fcfaf7] px-3.5 py-3 text-sm">
              <span>展示当月婚礼日历</span>
              <input
                type="checkbox"
                checked={templateOptions.showCalendar}
                onChange={(e) => onChangeOptions({ showCalendar: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
}

export function SchedulePanel({
  content,
  onChangeContent,
}: {
  content: InvitationContent;
  onChangeContent: (updater: (prev: InvitationContent) => InvitationContent) => void;
}) {
  const { date: weddingDate } = splitIsoInTimezone(content.weddingAt, content.timezone);

  function updateEvent(index: number, updater: (event: InvitationEvent) => InvitationEvent) {
    onChangeContent((prev) => ({
      ...prev,
      events: prev.events.map((ev, i) => (i === index ? updater(ev) : ev)),
    }));
  }

  function addEvent() {
    const base = content.events[0];
    const nextEvent: InvitationEvent = {
      type: 'ceremony',
      title: '婚礼仪式',
      startsAt: combineIsoInTimezone(weddingDate, '16:30', content.timezone),
      receptionAt: null,
      venue: base?.venue ?? '婚宴酒店',
      address: base?.address ?? '详细地址',
      navigation: base?.navigation ?? { provider: 'amap', keyword: '婚宴酒店', city: '杭州' },
      note: null,
    };
    onChangeContent((prev) => ({ ...prev, events: [...prev.events, nextEvent] }));
  }

  function moveEvent(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= content.events.length) return;
    onChangeContent((prev) => {
      const next = [...prev.events];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, events: next };
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">日程安排与地点导航</h3>
          <p className="text-xs text-[#7c6d61]">第 1 条“喜宴开席”日程将作为主场地与地图导航入口。</p>
        </div>
        <button
          type="button"
          onClick={addEvent}
          disabled={content.events.length >= 10}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-medium text-cream hover:bg-primary-dark disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> 添加日程
        </button>
      </div>

      {content.events.map((event, index) => {
        const starts = splitIsoInTimezone(event.startsAt, content.timezone);
        const reception = event.receptionAt ? splitIsoInTimezone(event.receptionAt, content.timezone) : null;
        return (
          <div key={index} className="rounded-2xl border border-[#eae0d5] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#f1e8dd] pb-3">
              <span className="text-xs font-semibold tracking-wider text-primary">
                日程 #{index + 1} · {EVENT_TYPE_OPTIONS.find((t) => t.value === event.type)?.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="上移日程"
                  disabled={index === 0}
                  onClick={() => moveEvent(index, -1)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e6dbd0] text-[#6c5e54] hover:bg-[#f5eee6] disabled:opacity-35"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="下移日程"
                  disabled={index === content.events.length - 1}
                  onClick={() => moveEvent(index, 1)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e6dbd0] text-[#6c5e54] hover:bg-[#f5eee6] disabled:opacity-35"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="删除日程"
                  disabled={content.events.length <= 1}
                  onClick={() => onChangeContent((prev) => ({ ...prev, events: prev.events.filter((_, i) => i !== index) }))}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e6dbd0] text-[#8a7a6e] hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>日程类型</label>
                <select
                  value={event.type}
                  onChange={(e) => updateEvent(index, (ev) => ({ ...ev, type: e.target.value as InvitationEvent['type'] }))}
                  className={inputClass}
                >
                  {EVENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>环节名称 *</label>
                <input
                  type="text"
                  value={event.title}
                  onChange={(e) => updateEvent(index, (ev) => ({ ...ev, title: e.target.value }))}
                  placeholder="例如：婚礼仪式与喜宴"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>日期与开始时间 *</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={starts.date}
                    onChange={(e) => updateEvent(index, (ev) => ({
                      ...ev,
                      startsAt: combineIsoInTimezone(e.target.value, starts.time, content.timezone),
                      receptionAt: reception ? combineIsoInTimezone(e.target.value, reception.time, content.timezone) : null,
                    }))}
                    className={inputClass}
                  />
                  <input
                    type="time"
                    value={starts.time}
                    onChange={(e) => updateEvent(index, (ev) => ({
                      ...ev,
                      startsAt: combineIsoInTimezone(starts.date, e.target.value, content.timezone),
                    }))}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>迎宾/签到时间（选填，须不晚于开始时间）</label>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={reception?.time ?? ''}
                    onChange={(e) => updateEvent(index, (ev) => ({
                      ...ev,
                      receptionAt: e.target.value ? combineIsoInTimezone(starts.date, e.target.value, content.timezone) : null,
                    }))}
                    className={inputClass}
                  />
                  {event.receptionAt && (
                    <button
                      type="button"
                      onClick={() => updateEvent(index, (ev) => ({ ...ev, receptionAt: null }))}
                      className="shrink-0 cursor-pointer text-xs text-[#8a7a6e] hover:text-primary"
                    >
                      清空
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className={labelClass}>场地名称 *</label>
                <input
                  type="text"
                  value={event.venue}
                  onChange={(e) => updateEvent(index, (ev) => ({ ...ev, venue: e.target.value }))}
                  placeholder="例如：西子湖四季酒店 · 锦绣宴会厅"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>详细地址 *</label>
                <input
                  type="text"
                  value={event.address}
                  onChange={(e) => updateEvent(index, (ev) => ({ ...ev, address: e.target.value }))}
                  placeholder="例如：浙江省杭州市西湖区灵隐路 5 号"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>高德导航检索词 *</label>
                <input
                  type="text"
                  value={event.navigation.keyword}
                  onChange={(e) => updateEvent(index, (ev) => ({ ...ev, navigation: { ...ev.navigation, keyword: e.target.value } }))}
                  placeholder="用于唤起高德地图定位"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>所在城市 *</label>
                <input
                  type="text"
                  value={event.navigation.city}
                  onChange={(e) => updateEvent(index, (ev) => ({ ...ev, navigation: { ...ev.navigation, city: e.target.value } }))}
                  placeholder="例如：杭州"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>环节说明（选填，多日程时间轴显示）</label>
                <input
                  type="text"
                  value={event.note ?? ''}
                  onChange={(e) => updateEvent(index, (ev) => ({ ...ev, note: e.target.value.trim() ? e.target.value : null }))}
                  placeholder="例如：领取手写席卡，草坪自由合影"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CopyPanel({
  content,
  onChangeContent,
}: {
  content: InvitationContent;
  onChangeContent: (updater: (prev: InvitationContent) => InvitationContent) => void;
}) {
  const toLines = (textValue: string) => {
    const lines = textValue.split('\n').map((line) => line.trim()).filter(Boolean);
    return lines.length > 0 ? lines : ['诚邀莅临'];
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5 space-y-4">
        <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">封面与邀请正文</h3>

        <div>
          <label className={labelClass} htmlFor="ed-tagline">封面副标题 *</label>
          <input
            id="ed-tagline"
            type="text"
            value={content.copy.heroTagline}
            onChange={(e) => onChangeContent((prev) => ({ ...prev, copy: { ...prev.copy, heroTagline: e.target.value } }))}
            className={inputClass}
          />
        </div>

        {content.audience !== 'couple' && (
          <div>
            <label className={labelClass} htmlFor="ed-env-roles">信封称呼文案（父母版显示）</label>
            <input
              id="ed-env-roles"
              type="text"
              value={content.copy.envelopeRoles ?? ''}
              onChange={(e) => onChangeContent((prev) => ({
                ...prev,
                copy: { ...prev.copy, envelopeRoles: e.target.value.trim() ? e.target.value : null },
              }))}
              placeholder="例如：爱子林屿与儿媳苏念安新婚之喜"
              className={inputClass}
            />
          </div>
        )}

        <div>
          <label className={labelClass} htmlFor="ed-announce">喜讯导语（每行一句）*</label>
          <textarea
            id="ed-announce"
            rows={3}
            value={content.copy.announcement.join('\n')}
            onChange={(e) => onChangeContent((prev) => ({
              ...prev,
              copy: { ...prev.copy, announcement: toLines(e.target.value) },
            }))}
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="ed-invite">邀请语正文（每行一段）*</label>
          <textarea
            id="ed-invite"
            rows={4}
            value={content.copy.inviteLines.join('\n')}
            onChange={(e) => onChangeContent((prev) => ({
              ...prev,
              copy: { ...prev.copy, inviteLines: toLines(e.target.value) },
            }))}
            className={inputClass}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5 space-y-4">
        <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">倒计时与致谢</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="ed-cd-pre">倒计时标题 *</label>
            <input
              id="ed-cd-pre"
              type="text"
              value={content.copy.countdownPrefix}
              onChange={(e) => onChangeContent((prev) => ({ ...prev, copy: { ...prev.copy, countdownPrefix: e.target.value } }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ed-cd-done">婚礼当天提示语 *</label>
            <input
              id="ed-cd-done"
              type="text"
              value={content.copy.countdownDone}
              onChange={(e) => onChangeContent((prev) => ({ ...prev, copy: { ...prev.copy, countdownDone: e.target.value } }))}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label className={labelClass} htmlFor="ed-thanks-title">致谢标题 *</label>
          <input
            id="ed-thanks-title"
            type="text"
            value={content.copy.thanks.title}
            onChange={(e) => onChangeContent((prev) => ({
              ...prev,
              copy: { ...prev.copy, thanks: { ...prev.copy.thanks, title: e.target.value } },
            }))}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="ed-thanks-msg">致谢正文 *</label>
          <textarea
            id="ed-thanks-msg"
            rows={3}
            value={content.copy.thanks.message}
            onChange={(e) => onChangeContent((prev) => ({
              ...prev,
              copy: { ...prev.copy, thanks: { ...prev.copy.thanks, message: e.target.value } },
            }))}
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
}

function fileNameToCaption(fileName: string, fallback: string): string {
  const stem = fileName.replace(/\.[^.]+$/, '').trim();
  return stem ? stem.slice(0, 60) : fallback;
}

export function MediaPanel({
  content,
  defaultMusicUrl,
  uploadStorageMode,
  onChangeContent,
}: {
  content: InvitationContent;
  defaultMusicUrl: string;
  uploadStorageMode: 'local' | 'cos';
  onChangeContent: (updater: (prev: InvitationContent) => InvitationContent) => void;
}) {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const cover = content.media?.cover ?? {
    url: 'https://picsum.photos/seed/couple-classic-cover/900/1200.jpg',
    width: 900,
    height: 1200,
    alt: '新人婚纱照封面',
  };
  const groomAvatarUrl = content.media?.groomAvatarUrl ?? 'https://picsum.photos/seed/demo-groom-avatar/320/320.jpg';
  const brideAvatarUrl = content.media?.brideAvatarUrl ?? 'https://picsum.photos/seed/demo-bride-avatar/320/320.jpg';

  const musicMode = content.musicUrl === null ? 'none' : content.musicUrl === defaultMusicUrl || content.musicUrl === undefined ? 'default' : 'custom';

  function updateMedia(patch: Partial<NonNullable<InvitationContent['media']>>) {
    onChangeContent((prev) => ({
      ...prev,
      media: {
        cover,
        groomAvatarUrl,
        brideAvatarUrl,
        ...prev.media,
        ...patch,
      },
    }));
  }

  function handleCoverUploaded([item]: UploadedMediaItem[]) {
    if (!item) return;
    setUploadError(null);
    updateMedia({
      cover: {
        url: item.url,
        width: item.width ?? cover.width,
        height: item.height ?? cover.height,
        alt: cover.alt || fileNameToCaption(item.fileName, '新人婚纱照封面'),
      },
    });
  }

  function handleGalleryBatchUploaded(items: UploadedMediaItem[]) {
    setUploadError(null);
    onChangeContent((prev) => ({
      ...prev,
      gallery: [
        ...prev.gallery,
        ...items.map((item, idx) => ({
          url: item.url,
          ...(item.width && item.height ? { width: item.width, height: item.height } : {}),
          alt: fileNameToCaption(item.fileName, `婚纱照 ${prev.gallery.length + idx + 1}`),
        })),
      ].slice(0, 200),
    }));
  }

  function handleMusicUploaded([item]: UploadedMediaItem[]) {
    if (!item) return;
    setUploadError(null);
    onChangeContent((prev) => ({ ...prev, musicUrl: item.url }));
  }

  function movePhoto(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= content.gallery.length) return;
    onChangeContent((prev) => {
      const next = [...prev.gallery];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, gallery: next };
    });
  }

  return (
    <div className="space-y-5">
      {/* 存储模式与错误提示 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#eae0d5] bg-[#fcfaf7] px-4 py-3 text-xs text-[#6c5e54]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#3d332c]">
          {uploadStorageMode === 'cos' ? <Cloud className="h-4 w-4 text-primary" /> : <HardDrive className="h-4 w-4 text-primary" />}
          当前上传存储：{uploadStorageMode === 'cos' ? '腾讯云 COS 对象存储' : '本地持久化存储'}
        </span>
        <span>支持本地直传或粘贴 HTTPS 链接（图片 ≤10MB，音频 ≤20MB）</span>
      </div>

      {uploadError && (
        <div role="alert" className="flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError(null)} className="shrink-0 cursor-pointer underline">关闭</button>
        </div>
      )}

      {/* 封面与头像 */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">封面与新人头像</h3>
          <MediaUploadButton
            kind="image"
            label="上传封面"
            onUploaded={handleCoverUploaded}
            onError={setUploadError}
          />
        </div>
        <div className="flex flex-col gap-4 sm:flex-row">
          <img
            src={cover.url}
            alt="封面预览"
            className="h-28 w-21 shrink-0 rounded-xl border border-[#e6dbd0] bg-[#f5eee6] object-cover"
          />
          <div className="flex-1 space-y-3">
            <div>
              <label className={labelClass} htmlFor="ed-cover-url">封面大图地址（上传自动回填或填 HTTPS）*</label>
              <input
                id="ed-cover-url"
                type="text"
                value={cover.url}
                onChange={(e) => updateMedia({ cover: { ...cover, url: e.target.value } })}
                placeholder="https://... 或点击上方上传"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="ed-cover-alt">封面图片说明</label>
              <input
                id="ed-cover-alt"
                type="text"
                value={cover.alt}
                onChange={(e) => updateMedia({ cover: { ...cover, alt: e.target.value } })}
                className={inputClass}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[#f1e8dd] pt-4 sm:grid-cols-2">
          <div className="flex items-center gap-3">
            <img src={groomAvatarUrl} alt="新郎头像" className="h-12 w-12 shrink-0 rounded-full border border-[#e6dbd0] object-cover" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#5a4d44]" htmlFor="ed-groom-avatar">新郎头像</label>
                <MediaUploadButton
                  kind="image"
                  label="上传"
                  compact
                  onUploaded={([item]) => { if (item) { setUploadError(null); updateMedia({ groomAvatarUrl: item.url }); } }}
                  onError={setUploadError}
                />
              </div>
              <input
                id="ed-groom-avatar"
                type="text"
                value={groomAvatarUrl}
                onChange={(e) => updateMedia({ groomAvatarUrl: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <img src={brideAvatarUrl} alt="新娘头像" className="h-12 w-12 shrink-0 rounded-full border border-[#e6dbd0] object-cover" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#5a4d44]" htmlFor="ed-bride-avatar">新娘头像</label>
                <MediaUploadButton
                  kind="image"
                  label="上传"
                  compact
                  onUploaded={([item]) => { if (item) { setUploadError(null); updateMedia({ brideAvatarUrl: item.url }); } }}
                  onError={setUploadError}
                />
              </div>
              <input
                id="ed-bride-avatar"
                type="text"
                value={brideAvatarUrl}
                onChange={(e) => updateMedia({ brideAvatarUrl: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 相册列表 */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">婚纱相册（{content.gallery.length} 张）</h3>
            <p className="text-xs text-[#7c6d61]">支持批量上传、调整顺序或粘贴外链；清空后相册区块自动隐藏。</p>
          </div>
          <div className="flex items-center gap-2">
            <MediaUploadButton
              kind="image"
              label="批量上传照片"
              multiple
              onUploaded={handleGalleryBatchUploaded}
              onError={setUploadError}
            />
            <button
              type="button"
              onClick={() => onChangeContent((prev) => ({
                ...prev,
                gallery: [
                  ...prev.gallery,
                  {
                    url: `https://picsum.photos/seed/wedding-extra-${prev.gallery.length + 1}/1200/1600.jpg`,
                    width: 1200,
                    height: 1600,
                    alt: `婚纱照 ${prev.gallery.length + 1}`,
                  },
                ],
              }))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#dfd3c6] bg-[#faf7f2] px-3 py-2 text-xs font-medium text-[#4a3e37] hover:bg-[#f1e8dd]"
            >
              <Plus className="h-3.5 w-3.5" /> 添加外链
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {content.gallery.map((photo, index) => (
            <div key={index} className="flex items-center gap-3 rounded-xl border border-[#efe6dc] bg-[#fcfaf7] p-2.5">
              <img src={photo.url} alt={photo.alt} className="h-14 w-11 shrink-0 rounded-lg bg-[#ece3d9] object-cover" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={photo.url}
                    onChange={(e) => onChangeContent((prev) => ({
                      ...prev,
                      gallery: prev.gallery.map((p, i) => (i === index ? { ...p, url: e.target.value } : p)),
                    }))}
                    placeholder="图片地址"
                    className="min-w-0 flex-1 rounded-lg border border-[#e3d8cb] bg-white px-2.5 py-1.5 text-xs text-[#2f2a26]"
                  />
                  <MediaUploadButton
                    kind="image"
                    label="替换"
                    compact
                    onUploaded={([item]) => {
                      if (!item) return;
                      setUploadError(null);
                      onChangeContent((prev) => ({
                        ...prev,
                        gallery: prev.gallery.map((p, i) =>
                          i === index
                            ? {
                              ...p,
                              url: item.url,
                              ...(item.width && item.height ? { width: item.width, height: item.height } : {}),
                            }
                            : p,
                        ),
                      }));
                    }}
                    onError={setUploadError}
                  />
                </div>
                <input
                  type="text"
                  value={photo.alt}
                  onChange={(e) => onChangeContent((prev) => ({
                    ...prev,
                    gallery: prev.gallery.map((p, i) => (i === index ? { ...p, alt: e.target.value } : p)),
                  }))}
                  placeholder="照片配文"
                  className="w-full rounded-lg border border-[#e3d8cb] bg-white px-2.5 py-1.5 text-xs text-[#2f2a26]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-label="上移照片"
                  disabled={index === 0}
                  onClick={() => movePhoto(index, -1)}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[#e3d8cb] bg-white text-[#6c5e54] disabled:opacity-35"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="下移照片"
                  disabled={index === content.gallery.length - 1}
                  onClick={() => movePhoto(index, 1)}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[#e3d8cb] bg-white text-[#6c5e54] disabled:opacity-35"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </div>
              <button
                type="button"
                aria-label="删除照片"
                onClick={() => onChangeContent((prev) => ({ ...prev, gallery: prev.gallery.filter((_, i) => i !== index) }))}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#8a7a6e] hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 背景音乐 */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">背景音乐</h3>
          <MediaUploadButton
            kind="audio"
            label="上传本地音乐"
            onUploaded={handleMusicUploaded}
            onError={setUploadError}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'default', label: '默认浪漫配乐' },
            { id: 'none', label: '关闭音乐' },
            { id: 'custom', label: '自定义/已上传' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'none') onChangeContent((prev) => ({ ...prev, musicUrl: null }));
                else if (item.id === 'default') onChangeContent((prev) => ({ ...prev, musicUrl: defaultMusicUrl }));
                else onChangeContent((prev) => ({ ...prev, musicUrl: prev.musicUrl || defaultMusicUrl }));
              }}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                musicMode === item.id
                  ? 'border-primary bg-primary/8 text-primary'
                  : 'border-[#e3d8cb] bg-[#fcfaf7] text-[#5d5047] hover:border-[#cbb8a5]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {musicMode === 'custom' && (
          <div>
            <label className={labelClass} htmlFor="ed-music-url">音乐地址（MP3 / M4A / OGG / WAV）</label>
            <input
              id="ed-music-url"
              type="text"
              value={content.musicUrl ?? ''}
              onChange={(e) => onChangeContent((prev) => ({ ...prev, musicUrl: e.target.value.trim() || null }))}
              placeholder="https://example.com/wedding-song.mp3 或点击上方上传"
              className={inputClass}
            />
          </div>
        )}

        {content.musicUrl && (
          <audio controls preload="none" src={content.musicUrl} className="w-full" />
        )}
      </div>
    </div>
  );
}

export function PublishPanel({
  siteOrigin,
  id,
  status,
  previewToken,
  slug,
  slugCheck,
  shareTitle,
  shareDescription,
  noindex,
  content,
  onChangeSlug,
  onChangeShare,
  onUnpublish,
  unpublishing,
}: {
  siteOrigin: string;
  id: number | null;
  status: 'draft' | 'published' | 'archived';
  previewToken: string | null;
  slug: string;
  slugCheck: SlugCheckResult;
  shareTitle: string | null;
  shareDescription: string | null;
  noindex: boolean;
  content: InvitationContent;
  onChangeSlug: (value: string) => void;
  onChangeShare: (patch: { shareTitle?: string | null; shareDescription?: string | null; noindex?: boolean; shareImageUrl?: string; shareImageWidth?: number; shareImageHeight?: number }) => void;
  onUnpublish: () => void;
  unpublishing: boolean;
}) {
  const [shareUploadError, setShareUploadError] = useState<string | null>(null);
  const autoTitle = `${content.groom.name} & ${content.bride.name} · 婚礼请柬`;
  const autoDesc = `诚邀您参加 ${content.groom.name} 与 ${content.bride.name} 的婚礼 · ${content.events[0]?.venue ?? ''}`;
  const shareImageUrl = content.shareImage?.url ?? content.media?.cover.url ?? 'https://picsum.photos/seed/share/600/600.jpg';
  const publicShareUrl = `${siteOrigin}/i/${slug}`;
  const draftShareUrl = id && previewToken ? `${siteOrigin}/preview/draft/${id}?token=${previewToken}` : null;

  function copyText(text: string) {
    void navigator.clipboard?.writeText(text);
  }

  return (
    <div className="space-y-5">
      {/* 自定义路径 Slug */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">自定义访问路径（Slug）</h3>
          <button
            type="button"
            onClick={() => onChangeSlug(generateSlug())}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#f5eee6] px-2.5 py-1 text-xs text-[#5d5047] hover:bg-[#ebe0d3]"
          >
            <RefreshCw className="h-3 w-3" /> 随机生成
          </button>
        </div>
        <p className="text-xs text-[#7c6d61]">
          仅允许小写字母、数字和单个连字符（4–48 位），例如 <code className="rounded bg-[#f5eee6] px-1.5 py-0.5 text-[#2f2a26]">alice-and-bob</code>。
        </p>

        <div className="flex items-stretch overflow-hidden rounded-xl border border-[#dfd4c7] bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
          <span className="flex items-center border-r border-[#ece3d9] bg-[#faf7f2] px-3 text-xs text-[#7c6d61]">
            {siteOrigin.replace(/^https?:\/\//, '')}/i/
          </span>
          <input
            type="text"
            aria-label="自定义访问路径"
            value={slug}
            onChange={(e) => onChangeSlug(normalizeSlugInput(e.target.value))}
            placeholder="alice-and-bob"
            className="min-w-0 flex-1 px-3 py-2.5 text-sm text-[#2f2a26] focus:outline-none"
          />
        </div>

        {/* 校验反馈 */}
        <div className="flex items-center gap-1.5 text-xs">
          {slugCheck.status === 'checking' && (
            <span className="inline-flex items-center gap-1 text-[#7c6d61]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在校验唯一性…
            </span>
          )}
          {slugCheck.status === 'available' && (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> 路径格式正确且可用
            </span>
          )}
          {(slugCheck.status === 'invalid' || slugCheck.status === 'taken') && (
            <span className="inline-flex items-center gap-1 text-red-600">
              <AlertCircle className="h-3.5 w-3.5" /> {slugCheck.message}
            </span>
          )}
        </div>
      </div>

      {/* 微信/社交媒体分享卡片 OG Meta */}
      <div className="rounded-2xl border border-[#eae0d5] bg-white p-5 space-y-4">
        <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">分享卡片信息（OG Meta）</h3>
        <div>
          <label className={labelClass} htmlFor="ed-share-title">分享标题（留空则自动生成）</label>
          <input
            id="ed-share-title"
            type="text"
            value={shareTitle ?? ''}
            onChange={(e) => onChangeShare({ shareTitle: e.target.value || null })}
            placeholder={autoTitle}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="ed-share-desc">分享简介（留空则自动生成）</label>
          <textarea
            id="ed-share-desc"
            rows={2}
            value={shareDescription ?? ''}
            onChange={(e) => onChangeShare({ shareDescription: e.target.value || null })}
            placeholder={autoDesc}
            className={inputClass}
          />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#5a4d44]" htmlFor="ed-share-img">分享缩略图地址（上传或填 HTTPS）</label>
            <MediaUploadButton
              kind="image"
              label="上传分享图"
              compact
              onUploaded={([item]) => {
                if (!item) return;
                setShareUploadError(null);
                onChangeShare({ shareImageUrl: item.url, shareImageWidth: item.width, shareImageHeight: item.height });
              }}
              onError={setShareUploadError}
            />
          </div>
          <input
            id="ed-share-img"
            type="text"
            value={shareImageUrl}
            onChange={(e) => onChangeShare({ shareImageUrl: e.target.value })}
            className={inputClass}
          />
          {shareUploadError && <p className="mt-1 text-xs text-red-600">{shareUploadError}</p>}
        </div>

        {/* 模拟社交分享卡片效果 */}
        <div className="rounded-xl border border-[#ece3d9] bg-[#f8f4ee] p-3">
          <p className="mb-2 text-[11px] text-[#8a7a6e]">微信 / 社交媒体分享卡片示意</p>
          <div className="flex items-center gap-3 rounded-lg bg-white p-3 shadow-2xs">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#2f2a26]">{shareTitle || autoTitle}</p>
              <p className="mt-1 line-clamp-2 text-xs text-[#7c6d61]">{shareDescription || autoDesc}</p>
            </div>
            <img src={shareImageUrl} alt="分享封面" className="h-14 w-14 shrink-0 rounded-md bg-[#eee] object-cover" />
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#ece3d9] bg-[#fcfaf7] px-3.5 py-3 text-sm">
          <div>
            <p className="font-medium text-[#2f2a26]">禁止搜索引擎收录（推荐开启）</p>
            <p className="text-xs text-[#7c6d61]">仅持有链接的亲友可访问，保护新人隐私</p>
          </div>
          <input
            type="checkbox"
            checked={noindex}
            onChange={(e) => onChangeShare({ noindex: e.target.checked })}
            className="h-4 w-4 accent-primary"
          />
        </label>
      </div>

      {/* 草稿私密预览与发布状态管理 */}
      {(draftShareUrl || status === 'published') && (
        <div className="rounded-2xl border border-[#eae0d5] bg-white p-5 space-y-4">
          <h3 className="font-serif-sc text-base font-semibold text-[#2f2a26]">预览与发布链接</h3>

          {draftShareUrl && (
            <div className="rounded-xl border border-[#ece3d9] bg-[#fcfaf7] p-3.5">
              <p className="text-xs font-medium text-[#5a4d44]">私密草稿预览链接（仅创建者/持有链接者可见）</p>
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2.5 py-1.5 text-xs text-[#4a403a]">
                  {draftShareUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(draftShareUrl)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#dfd3c6] bg-white px-2.5 py-1.5 text-xs hover:bg-[#f5eee6]"
                >
                  <Copy className="h-3.5 w-3.5" /> 复制
                </button>
                <a
                  href={`/preview/draft/${id}?token=${previewToken}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#dfd3c6] bg-white px-2.5 py-1.5 text-xs hover:bg-[#f5eee6]"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 打开
                </a>
              </div>
            </div>
          )}

          {status === 'published' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <Check className="h-4 w-4" /> 已正式发布 · 公开访问链接
                </span>
                <button
                  type="button"
                  disabled={unpublishing}
                  onClick={onUnpublish}
                  className="cursor-pointer text-xs text-red-600 underline underline-offset-4 hover:text-red-700 disabled:opacity-50"
                >
                  {unpublishing ? '撤回中…' : '撤回为草稿'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2.5 py-1.5 text-xs text-emerald-950">
                  {publicShareUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(publicShareUrl)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs text-emerald-800 hover:bg-emerald-50"
                >
                  <Copy className="h-3.5 w-3.5" /> 复制
                </button>
                <a
                  href={`/i/${slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs text-white hover:bg-emerald-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 访问
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
