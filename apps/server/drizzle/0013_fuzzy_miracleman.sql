ALTER TABLE `modules` DROP COLUMN `implementer`;--> statement-breakpoint
ALTER TABLE `modules` DROP COLUMN `profile_id`;--> statement-breakpoint
DELETE FROM `settings` WHERE `key` = 'technology-profiles';