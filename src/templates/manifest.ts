// 模板元数据注册表。保持不依赖 React/Astro，API、导入脚本与编辑器都能直接使用。
// 组件映射见 ./components.ts（只在页面渲染时加载）。
import type { Audience } from '../lib/content/primitives.ts';

export const DEFAULT_MUSIC = 'https://image.minvitation.site/auido/jintianwoyaojiageini-96k.mp3';
export const SHARE_IMAGE = {
  url: 'https://image.minvitation.site/myphotos/share-cover.jpg',
  width: 600,
  height: 600,
};

/** 早期只展示姓名的旧版请柬，仅保留公开访问兼容，不再新建。 */
export const LEGACY_TEMPLATE_KEY = 'classic-red';

export const COUPLE_TEMPLATE = 'couple-classic';
export const PARENTS_TEMPLATE = 'parents-classic';
export const FOREST_TEMPLATE = 'forest-garden';
export const STARRY_TEMPLATE = 'starry-night';
export const INK_TEMPLATE = 'ink-wash';
export const FRENCH_TEMPLATE = 'french-vintage';

export const AUDIENCE_LABELS: Record<Audience, string> = {
  couple: '新人自邀',
  'groom-parents': '男方父母',
  'bride-parents': '女方父母',
};

export const templates = {
  [COUPLE_TEMPLATE]: {
    key: COUPLE_TEMPLATE,
    name: '中式红 · 新人版',
    subtitle: '绯红丝带 · 鎏金信封',
    description: '火漆信封开场、婚纱相册轮播、婚礼日历、倒计时与高德地图导航，适合新人亲自向亲友发出的婚礼邀请。',
    category: '中式经典',
    tags: ['火漆信封', '相册轮播', '婚礼日历', '地图导航'],
    version: 1,
    audiences: ['couple'] as readonly Audience[],
    themeColor: '#931434',
    accentColor: '#c9a25e',
    surfaceColor: '#fefbf4',
    previewCover: 'https://picsum.photos/seed/couple-classic-cover/900/1200.jpg',
    showCalendar: true,
    preloadFonts: [] as readonly string[],
    /** 迁移前使用的随机模板 ID；仅用于读取旧导入文件。 */
    aliases: ['tc00ufeo7r67y'],
  },
  [PARENTS_TEMPLATE]: {
    key: PARENTS_TEMPLATE,
    name: '中式红 · 父母版',
    subtitle: '典雅朱红 · 敬备喜宴',
    description: '以父母名义向长辈亲友发出的典雅喜帖，支持男方/女方父母两种称呼视角与敬邀署名，大方得体。',
    category: '中式经典',
    tags: ['折页信封', '男女方视角', '长辈署名', '一键导航'],
    version: 1,
    audiences: ['groom-parents', 'bride-parents'] as readonly Audience[],
    themeColor: '#a51020',
    accentColor: '#d9a441',
    surfaceColor: '#fbf5ec',
    previewCover: 'https://picsum.photos/seed/parents-classic-cover/900/1200.jpg',
    showCalendar: false,
    preloadFonts: ['/fonts/parents-calligraphy.woff2'] as readonly string[],
    aliases: ['th0sxg4o5vj81'],
  },
  [FOREST_TEMPLATE]: {
    key: FOREST_TEMPLATE,
    name: '森系自然 · 花环庄园',
    subtitle: '牛皮纸纹 · 植物花环',
    description: '藤蔓花环手绘开场、拍立得贴纸相册与橄榄绿手账风排版，适合户外草坪与花园主题婚礼。',
    category: '森系自然',
    tags: ['花环动效', '拍立得相册', '多日程时间轴', '户外草坪'],
    version: 1,
    audiences: ['couple'] as readonly Audience[],
    themeColor: '#4a5a2a',
    accentColor: '#c98f7a',
    surfaceColor: '#f6f0e2',
    previewCover: 'https://picsum.photos/seed/forest-garden-cover/900/1200.jpg',
    showCalendar: false,
    preloadFonts: [] as readonly string[],
    aliases: [] as readonly string[],
  },
  [STARRY_TEMPLATE]: {
    key: STARRY_TEMPLATE,
    name: '星空夜幕 · 鎏金星轨',
    subtitle: '深蓝夜空 · 星图连线',
    description: '轻触点亮星座连线开场、流星夜幕与鎏金排版，自带梦幻氛围，适合晚宴与浪漫星空主题婚礼。',
    category: '星空浪漫',
    tags: ['星座点亮', '夜空流星', '多日程星轨', '晚宴推荐'],
    version: 1,
    audiences: ['couple'] as readonly Audience[],
    themeColor: '#171040',
    accentColor: '#e8c872',
    surfaceColor: '#0b0925',
    previewCover: 'https://picsum.photos/seed/starry-night-cover/900/1200.jpg',
    showCalendar: false,
    preloadFonts: [] as readonly string[],
    aliases: [] as readonly string[],
  },
  [INK_TEMPLATE]: {
    key: INK_TEMPLATE,
    name: '水墨国风 · 展卷婚书',
    subtitle: '宣纸淡墨 · 朱砂印章',
    description: '画卷徐徐展开的东方雅韵开场，配以远山剪影、书法标题与朱砂印章，呈现新中式留白美学。',
    category: '水墨国风',
    tags: ['展卷开场', '宣纸水墨', '多日程仪程', '新中式'],
    version: 1,
    audiences: ['couple'] as readonly Audience[],
    themeColor: '#2c2924',
    accentColor: '#9e2a22',
    surfaceColor: '#f4efe2',
    previewCover: 'https://picsum.photos/seed/ink-wash-cover/900/1200.jpg',
    showCalendar: false,
    preloadFonts: ['/fonts/parents-calligraphy.woff2'] as readonly string[],
    aliases: [] as readonly string[],
  },
  [FRENCH_TEMPLATE]: {
    key: FRENCH_TEMPLATE,
    name: '法式复古 · 勃艮第庄园',
    subtitle: '香槟金线 · 酒红火漆',
    description: '双线烫金画框、拱门主视觉与勃艮第酒红火漆封笺，兼具法式优雅与经典庄园仪式感。',
    category: '法式复古',
    tags: ['火漆启封', '拱门相框', '多日程流程', '庄园复古'],
    version: 1,
    audiences: ['couple'] as readonly Audience[],
    themeColor: '#6e2230',
    accentColor: '#b89448',
    surfaceColor: '#f6f0e4',
    previewCover: 'https://picsum.photos/seed/french-vintage-cover/900/1200.jpg',
    showCalendar: false,
    preloadFonts: [] as readonly string[],
    aliases: [] as readonly string[],
  },
} as const;

export type TemplateKey = keyof typeof templates;
export type TemplateMeta = (typeof templates)[TemplateKey];
export const TEMPLATE_KEYS = Object.keys(templates) as [TemplateKey, ...TemplateKey[]];

const aliases = new Map<string, TemplateKey>(
  Object.values(templates).flatMap((template) => template.aliases.map((alias) => [alias, template.key] as const)),
);

/** 返回规范模板 key；兼容旧随机 ID，未知返回 null。 */
export function resolveTemplateKey(id: string): TemplateKey | null {
  if (Object.hasOwn(templates, id)) return id as TemplateKey;
  return aliases.get(id) ?? null;
}

export function findTemplate(id: string): TemplateMeta | null {
  const key = resolveTemplateKey(id);
  return key ? templates[key] : null;
}

export function listTemplates(): TemplateMeta[] {
  return TEMPLATE_KEYS.map((key) => templates[key]);
}

export function listTemplateCategories(): string[] {
  return [...new Set(listTemplates().map((template) => template.category))];
}
