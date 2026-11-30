import { expect, test } from 'vitest';
import { buildTemplateDemoData, resolveTemplateAudience } from '../src/templates/demo';
import { COUPLE_TEMPLATE, PARENTS_TEMPLATE, listTemplates } from '../src/templates/manifest';

test('every registered template generates valid demo data for all supported audiences without personal media', () => {
  for (const template of listTemplates()) {
    for (const audience of template.audiences) {
      const data = buildTemplateDemoData(template.key, { audience });
      expect(data.templateId).toBe(template.key);
      expect(data.audience).toBe(audience);
      expect(data.meta.noindex).toBe(true);
      expect(data.legal).toBeNull();
      expect(data.gallery.length > 0).toBeTruthy();
      expect(JSON.stringify(data)).not.toMatch(/myphotos/);
    }
  }
});

test('template demo audience resolution falls back safely and supports opening/music flags', () => {
  expect(resolveTemplateAudience(COUPLE_TEMPLATE, 'bride-parents')).toBe('couple');
  expect(resolveTemplateAudience(PARENTS_TEMPLATE, 'bride-parents')).toBe('bride-parents');
  expect(resolveTemplateAudience(PARENTS_TEMPLATE, 'unknown')).toBe('groom-parents');

  const noEnvelope = buildTemplateDemoData(COUPLE_TEMPLATE, { opening: 'none', music: true });
  expect(noEnvelope.templateOptions.opening).toBe('none');
  expect(noEnvelope.music.url).toBeTruthy();

  const brideParents = buildTemplateDemoData(PARENTS_TEMPLATE, { audience: 'bride-parents' });
  expect(brideParents.people[0].label).toBe('女儿');
  expect(brideParents.hosts.length).toBe(0);
  expect(brideParents.hostSignature).toBeNull();

  const groomParents = buildTemplateDemoData(PARENTS_TEMPLATE, { audience: 'groom-parents' });
  expect(groomParents.people[0].label).toBe('儿子');
  expect(groomParents.hostSignature).toBeTruthy();
});
