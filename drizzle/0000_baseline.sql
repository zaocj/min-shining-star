CREATE TABLE `invitations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`album_slug` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`template_key` text NOT NULL,
	`template_version` integer DEFAULT 1 NOT NULL,
	`content_version` integer DEFAULT 1 NOT NULL,
	`content` text NOT NULL,
	`template_options` text,
	`share_title` text,
	`share_description` text,
	`share_image_url` text,
	`noindex` integer DEFAULT true NOT NULL,
	`preview_token` text,
	`wedding_date` text NOT NULL,
	`published_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "invitations_status_check" CHECK("invitations"."status" in ('draft', 'published', 'archived'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_slug_unique` ON `invitations` (`slug`);--> statement-breakpoint
CREATE INDEX `invitations_status_idx` ON `invitations` (`status`);