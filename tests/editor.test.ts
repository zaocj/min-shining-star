import { expect, test } from 'vitest';
import {
  buildEditorDefaults, editorPayloadSchema, formatZodErrors, livePreviewPayloadSchema,
} from '../src/lib/content/editor-schema';
import { combineIsoInTimezone, splitIsoInTimezone } from '../src/components/editor/datetime';
import { COUPLE_TEMPLATE, FOREST_TEMPLATE, PARENTS_TEMPLATE, listTemplates } from '../src/templates/manifest';

test('buildEditorDefaults produces valid editor payloads for all registered templates', () => {
  for (const template of listTemplates()) {
    for (const audience of template.audiences) {
      const state = buildEditorDefaults(template.key, audience);
      const parsed = editorPayloadSchema.parse({
        templateKey: state.templateKey,
        slug: state.slug,
        content: state.content,
        templateOptions: state.templateOptions,
        shareTitle: state.shareTitle,
        shareDescription: state.shareDescription,
        noindex: state.noindex,
      });
      expect(parsed.templateKey).toBe(template.key);
      expect(parsed.content.audience).toBe(audience);
    }
  }
});

test('editorPayloadSchema enforces template compatibility and normalizes blank share fields', () => {
  const state = buildEditorDefaults(FOREST_TEMPLATE);
  const parsed = editorPayloadSchema.parse({
    templateKey: state.templateKey,
    slug: 'alice-and-bob-2027',
    content: state.content,
    templateOptions: state.templateOptions,
    shareTitle: '   ',
    shareDescription: '',
    noindex: false,
  });
  expect(parsed.shareTitle).toBeNull();
  expect(parsed.shareDescription).toBeNull();
  expect(parsed.noindex).toBe(false);

  // 模板不支持日历时拒绝 showCalendar: true
  const badCal = editorPayloadSchema.safeParse({
    ...parsed,
    templateOptions: { ...parsed.templateOptions, showCalendar: true },
  });
  expect(badCal.success).toBe(false);
  if (!badCal.success) {
    expect(formatZodErrors(badCal.error).fields['templateOptions.showCalendar']).toBeTruthy();
  }

  // 模板与视角不匹配时拒绝
  const parentsState = buildEditorDefaults(PARENTS_TEMPLATE, 'groom-parents');
  const badAud = editorPayloadSchema.safeParse({
    templateKey: COUPLE_TEMPLATE,
    slug: parentsState.slug,
    content: parentsState.content,
    templateOptions: parentsState.templateOptions,
    shareTitle: null,
    shareDescription: null,
    noindex: true,
  });
  expect(badAud.success).toBe(false);

  // 实时预览允许 slug 暂时为空
  const liveOk = livePreviewPayloadSchema.safeParse({
    ...parsed,
    slug: '',
  });
  expect(liveOk.success).toBe(true);
});

test('timezone date/time split and combine round-trips accurately', () => {
  for (const tz of ['Asia/Shanghai', 'America/Los_Angeles', 'Europe/London']) {
    const iso = combineIsoInTimezone('2027-06-20', '16:45', tz);
    expect(iso).toMatch(/^2027-06-20T16:45:00[+-]\d{2}:\d{2}$/);
    const parts = splitIsoInTimezone(iso, tz);
    expect(parts).toEqual({ date: '2027-06-20', time: '16:45' });
  }
});
