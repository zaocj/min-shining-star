import { CURRENT_CONTENT_VERSION, type InvitationContentInput } from '../lib/content/content-schema.ts';
import type { InvitationData } from '../lib/content/invitation-schema.ts';
import type { Audience } from '../lib/content/primitives.ts';
import { buildInvitationData } from '../lib/content/view-model.ts';
import { DEFAULT_MUSIC, templates, type TemplateKey } from './manifest.ts';

export interface TemplatePreviewOptions {
  audience?: string | null;
  opening?: 'envelope' | 'none';
  autoScroll?: boolean;
  music?: boolean;
}

const DEMO_GALLERY = [
  { url: 'https://picsum.photos/seed/wedding-gallery-1/1200/1600.jpg', width: 1200, height: 1600, alt: '示例婚纱照 1' },
  { url: 'https://picsum.photos/seed/wedding-gallery-2/1200/1600.jpg', width: 1200, height: 1600, alt: '示例婚纱照 2' },
  { url: 'https://picsum.photos/seed/wedding-gallery-3/1200/1600.jpg', width: 1200, height: 1600, alt: '示例婚纱照 3' },
  { url: 'https://picsum.photos/seed/wedding-gallery-4/1200/1600.jpg', width: 1200, height: 1600, alt: '示例婚纱照 4' },
];

/** 校验并归一化该模板支持的视角；未传或不匹配时回退到默认视角。 */
export function resolveTemplateAudience(templateKey: TemplateKey, candidate?: string | null): Audience {
  const allowed = templates[templateKey].audiences;
  if (candidate && (allowed as readonly string[]).includes(candidate)) {
    return candidate as Audience;
  }
  return allowed[0];
}

/**
 * 为指定模板生成完整的示例数据（经由 buildInvitationData 校验，不含任何真实个人隐私或媒体）。
 * 供模板预览页与新建草稿时的初始数据复用。
 */
export function buildTemplateDemoContent(templateKey: TemplateKey, audienceInput?: string | null, withMusic = false): {
  audience: Audience;
  content: InvitationContentInput;
  shareImage: { url: string; width: number; height: number; alt: string };
} {
  const template = templates[templateKey];
  const audience = resolveTemplateAudience(templateKey, audienceInput);
  const isGroomParents = audience === 'groom-parents';
  const isBrideParents = audience === 'bride-parents';
  const isParents = isGroomParents || isBrideParents;

  const cover = {
    url: template.previewCover,
    width: 900,
    height: 1200,
    alt: '示例新人婚纱照封面',
  };

  const shareImage = {
    url: `https://picsum.photos/seed/${templateKey}-share/600/600.jpg`,
    width: 600,
    height: 600,
    alt: '林屿与苏念安的婚礼请柬封面',
  };

  const navigation = {
    provider: 'amap' as const,
    keyword: '杭州西子湖四季酒店',
    city: '杭州',
  };
  const multiEvents = !isParents && templateKey !== 'couple-classic';
  const events: InvitationContentInput['events'] = multiEvents
    ? [
        {
          type: 'reception',
          title: '来宾签到与茶歇',
          receptionAt: null,
          startsAt: '2027-05-20T15:30:00+08:00',
          venue: '西子湖四季酒店 · 花园露台',
          address: '浙江省杭州市西湖区灵隐路 5 号',
          navigation,
          note: '领取手写席卡，在庭院合影留念',
        },
        {
          type: 'ceremony',
          title: '婚礼仪式',
          receptionAt: null,
          startsAt: '2027-05-20T16:30:00+08:00',
          venue: '西子湖四季酒店 · 中央草坪',
          address: '浙江省杭州市西湖区灵隐路 5 号',
          navigation,
          note: '交换誓言与戒指，见证人生新篇章',
        },
        {
          type: 'banquet',
          title: '婚宴开席',
          receptionAt: '2027-05-20T17:30:00+08:00',
          startsAt: '2027-05-20T18:08:00+08:00',
          venue: '西子湖四季酒店 · 锦绣宴会厅',
          address: '浙江省杭州市西湖区灵隐路 5 号',
          navigation,
          note: '举杯共庆，共享良辰美馔',
        },
        {
          type: 'party',
          title: '晚间微醺派对',
          receptionAt: null,
          startsAt: '2027-05-20T20:30:00+08:00',
          venue: '西子湖四季酒店 · 星光酒廊',
          address: '浙江省杭州市西湖区灵隐路 5 号',
          navigation,
          note: '音乐、甜点与老友畅谈',
        },
      ]
    : [
        {
          type: 'banquet',
          title: isParents ? '喜宴' : '婚礼仪式与喜宴',
          receptionAt: '2027-05-20T10:30:00+08:00',
          startsAt: '2027-05-20T11:58:00+08:00',
          venue: '西子湖四季酒店 · 锦绣宴会厅',
          address: '浙江省杭州市西湖区灵隐路 5 号',
          navigation,
          note: null,
        },
      ];

  const content: InvitationContentInput = {
    audience,
    groom: { name: '林屿' },
    bride: { name: '苏念安' },
    hosts: isGroomParents
      ? [{ label: '父亲', name: '林建国' }, { label: '母亲', name: '周婉清' }]
      : [],
    familyLabel: isGroomParents ? '林府' : isBrideParents ? '苏府' : null,
    weddingAt: '2027-05-20T11:30:00+08:00',
    timezone: 'Asia/Shanghai',
    lunarText: '农历四月十五',
    events,
    copy: {
      envelopeRoles: isGroomParents
        ? '爱子林屿与儿媳苏念安新婚之喜'
        : isBrideParents
          ? '爱女苏念安与女婿林屿新婚之喜'
          : null,
      heroTagline: '佳期已定 · 敬候佳音',
      announcement: isParents
        ? ['两姓联姻，一堂缔约', '良缘永结，匹配同称']
        : ['从心动到白首，我们决定携手走过余生四季', '诚挚邀请生命中重要的你，共同见证这一刻'],
      inviteLines: isParents
        ? [
            '欣逢吉日良辰，兹定于公历 2027 年 5 月 20 日敬备喜宴。',
            '谨具薄酌，恭候各位亲朋好友拨冗光临，共沐喜悦。',
          ]
        : [
            '好久不见，甚是想念。这一次，我们准备了一场温暖而认真的相聚。',
            '愿你在初夏微风里如约而至，与我们一起分享这份满溢的欢喜。',
          ],
      countdownPrefix: '距离婚礼还有',
      countdownDone: '佳期已至 · 喜结良缘',
      thanks: {
        title: '感谢您的到来',
        message: '山河远阔，人间烟火，感恩一路相伴。\n期待在最好的时节，与您共赴这场爱的盛宴。',
      },
    },
    gallery: DEMO_GALLERY,
    media: {
      cover,
      groomAvatarUrl: 'https://picsum.photos/seed/demo-groom-avatar/320/320.jpg',
      brideAvatarUrl: 'https://picsum.photos/seed/demo-bride-avatar/320/320.jpg',
    },
    musicUrl: withMusic ? DEFAULT_MUSIC : null,
    shareImage,
    legal: null,
  };

  return { audience, content, shareImage };
}

export function buildTemplateDemoData(templateKey: TemplateKey, options: TemplatePreviewOptions = {}): InvitationData {
  const template = templates[templateKey];
  const { content, shareImage } = buildTemplateDemoContent(templateKey, options.audience, options.music ?? false);
  return buildInvitationData({
    slug: `demo-${templateKey}`,
    albumSlug: null,
    templateKey: template.key,
    templateVersion: template.version,
    contentVersion: CURRENT_CONTENT_VERSION,
    content,
    templateOptions: {
      opening: options.opening ?? 'envelope',
      autoScroll: options.autoScroll ?? false,
      showCountdown: true,
      showCalendar: template.showCalendar,
    },
    shareTitle: `${template.name} · 模板预览`,
    shareDescription: template.description,
    shareImageUrl: shareImage.url,
    noindex: true,
  });
}
