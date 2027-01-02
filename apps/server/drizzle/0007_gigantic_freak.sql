CREATE TABLE `documents` (
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`run_id` text NOT NULL,
	`step_id` text,
	`task_id` text NOT NULL,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documents_version` ON `documents` (`task_id`,`name`,`version`);--> statement-breakpoint
CREATE TABLE `features` (
	`plan_approved_at` integer,
	`slug` text NOT NULL,
	`spec_approved_at` integer,
	`task_id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `run_evidence` (
	`at` integer NOT NULL,
	`commit_sha` text NOT NULL,
	`criterion` integer NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`is_verified` integer NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`ref` text NOT NULL,
	`run_id` text NOT NULL,
	`step_id` text NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`step_id`) REFERENCES `run_steps`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `run_evidence_run` ON `run_evidence` (`run_id`);--> statement-breakpoint
ALTER TABLE `projects` ADD `start_command` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `start_url` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `run_decisions` ADD `step_id` text;--> statement-breakpoint
ALTER TABLE `run_steps` ADD `module_path` text;--> statement-breakpoint
ALTER TABLE `run_steps` ADD `part` text;--> statement-breakpoint
ALTER TABLE `runs` ADD `module_paths` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `depends_on` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `kind` text DEFAULT 'task' NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `parent_id` text;--> statement-breakpoint
ALTER TABLE `tasks` ADD `parts` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `tasks_parent` ON `tasks` (`parent_id`);--> statement-breakpoint
UPDATE `runs` SET `module_paths` = json_array(`module_path`) WHERE `module_path` IS NOT NULL;
