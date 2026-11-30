-- 1. 模板 key 从旧随机串统一为可读 key。
UPDATE `invitations` SET `template_key` = 'couple-classic' WHERE `template_key` = 'tc00ufeo7r67y';
--> statement-breakpoint
UPDATE `invitations` SET `template_key` = 'parents-classic' WHERE `template_key` = 'th0sxg4o5vj81';
--> statement-breakpoint
-- 2. v2 内容升级为 v3（去掉可由 audience 推导的 people）。
UPDATE `invitations`
SET `content` = json_remove(`content`, '$.people'),
    `content_version` = 3
WHERE `content_version` = 2 AND json_valid(`content`);
--> statement-breakpoint
-- 3. 为已发布且尚无快照的记录回填 published_snapshot，之后公开页只读快照。
UPDATE `invitations`
SET `published_snapshot` = json_object(
  'templateKey', `template_key`,
  'templateVersion', `template_version`,
  'contentVersion', `content_version`,
  'content', json(`content`),
  'templateOptions', CASE
    WHEN `template_options` IS NOT NULL AND json_valid(`template_options`) THEN json(`template_options`)
    ELSE NULL
  END,
  'shareTitle', `share_title`,
  'shareDescription', `share_description`,
  'shareImageUrl', `share_image_url`
)
WHERE `status` = 'published' AND `published_snapshot` IS NULL AND json_valid(`content`);
