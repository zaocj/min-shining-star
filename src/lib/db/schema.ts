import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { PublishedSnapshot } from '../content/snapshot.ts';

// 迁移由 drizzle-kit generate 生成到 drizzle/，通过 npm run db:migrate 执行。
const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
};

// 登录方式（邮箱/手机号）在鉴权阶段确定；至少需要一种联系方式。
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email'),
  phone: text('phone'),
  displayName: text('display_name'),
  ...timestamps,
}, (table) => [
  uniqueIndex('users_email_unique').on(table.email),
  uniqueIndex('users_phone_unique').on(table.phone),
  check('users_contact_check', sql`${table.email} is not null or ${table.phone} is not null`),
]);

export const invitations = sqliteTable('invitations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** 创建者；早期导入的请柬为 null。 */
  ownerId: integer('owner_id').references(() => users.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull(),
  albumSlug: text('album_slug'),
  status: text('status', { enum: ['draft', 'published', 'archived'] }).notNull().default('draft'),
  // ---- 草稿（编辑器读写）----
  templateKey: text('template_key').notNull(),
  templateVersion: integer('template_version').notNull().default(1),
  contentVersion: integer('content_version').notNull().default(1),
  content: text('content', { mode: 'json' }).$type<unknown>().notNull(),
  templateOptions: text('template_options', { mode: 'json' }).$type<unknown>(),
  shareTitle: text('share_title'),
  shareDescription: text('share_description'),
  shareImageUrl: text('share_image_url'),
  // ---- 已发布版本（公开页面只读这里）----
  publishedSnapshot: text('published_snapshot', { mode: 'json' }).$type<PublishedSnapshot>(),
  // ---- 站点设置 ----
  noindex: integer('noindex', { mode: 'boolean' }).notNull().default(true),
  previewToken: text('preview_token'),
  /** 由草稿 content.weddingAt 派生（YYYY-MM-DD），用于列表排序与筛选。 */
  weddingDate: text('wedding_date').notNull(),
  publishedAt: integer('published_at', { mode: 'timestamp' }),
  ...timestamps,
}, (table) => [
  uniqueIndex('invitations_slug_unique').on(table.slug),
  index('invitations_status_idx').on(table.status),
  index('invitations_owner_idx').on(table.ownerId),
  check('invitations_status_check', sql`${table.status} in ('draft', 'published', 'archived')`),
]);

export type UserRow = typeof users.$inferSelect;
export type InvitationRecord = typeof invitations.$inferSelect;
