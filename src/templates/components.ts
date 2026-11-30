// 模板 key → Astro 组件。新增模板时：在 manifest.ts 登记元数据，并在此处登记组件。
import CoupleClassic from './couple-classic/Template.astro';
import ParentsClassic from './parents-classic/Template.astro';
import ForestGarden from './forest-garden/Template.astro';
import StarryNight from './starry-night/Template.astro';
import InkWash from './ink-wash/Template.astro';
import FrenchVintage from './french-vintage/Template.astro';
import type { TemplateKey } from './manifest';

export const templateComponents: Record<TemplateKey, typeof CoupleClassic> = {
  'couple-classic': CoupleClassic,
  'parents-classic': ParentsClassic,
  'forest-garden': ForestGarden,
  'starry-night': StarryNight,
  'ink-wash': InkWash,
  'french-vintage': FrenchVintage,
};
