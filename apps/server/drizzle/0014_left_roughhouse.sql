ALTER TABLE `member_templates` ADD `builtin` text;--> statement-breakpoint
CREATE UNIQUE INDEX `member_templates_builtin_unique` ON `member_templates` (`builtin`);