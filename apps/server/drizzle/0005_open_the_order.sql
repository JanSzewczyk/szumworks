CREATE TABLE `config_versions` (
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `process_groups` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`label` text NOT NULL,
	`pid` integer NOT NULL,
	`started_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `review_notes` (
	`file` text,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`line` integer,
	`run_id` text NOT NULL,
	`severity` text NOT NULL,
	`step_id` text NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`step_id`) REFERENCES `run_steps`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `review_notes_run` ON `review_notes` (`run_id`);--> statement-breakpoint
CREATE TABLE `run_decisions` (
	`at` integer NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`reason` text NOT NULL,
	`review_ms` integer NOT NULL,
	`run_id` text NOT NULL,
	`waiting_ms` integer NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `run_decisions_run` ON `run_decisions` (`run_id`);--> statement-breakpoint
CREATE TABLE `run_events` (
	`at` integer NOT NULL,
	`command` text,
	`duration_ms` integer,
	`exit_code` integer,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`run_id` text NOT NULL,
	`step_id` text NOT NULL,
	`text` text NOT NULL,
	`tool` text,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`step_id`) REFERENCES `run_steps`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `run_events_run` ON `run_events` (`run_id`,`id`);--> statement-breakpoint
CREATE TABLE `run_questions` (
	`answer` text,
	`answered_at` integer,
	`asked_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`question` text NOT NULL,
	`run_id` text NOT NULL,
	`step_id` text NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`step_id`) REFERENCES `run_steps`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `run_questions_run` ON `run_questions` (`run_id`);--> statement-breakpoint
CREATE TABLE `run_steps` (
	`attempt` integer NOT NULL,
	`cache_read_tokens` integer DEFAULT 0 NOT NULL,
	`cache_write_tokens` integer DEFAULT 0 NOT NULL,
	`changed_files` text NOT NULL,
	`config_version_id` text,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`duration_ms` integer,
	`end_commit` text,
	`failure` text,
	`finished_at` integer,
	`gate` text,
	`id` text PRIMARY KEY NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`kind` text NOT NULL,
	`member_id` text,
	`member_name` text,
	`member_version` integer,
	`model` text,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`position` integer NOT NULL,
	`result` text,
	`reverted_files` text NOT NULL,
	`role` text,
	`round` integer NOT NULL,
	`run_id` text NOT NULL,
	`session_id` text,
	`start_commit` text NOT NULL,
	`started_at` integer NOT NULL,
	`status` text NOT NULL,
	`transcript_path` text,
	`turns` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`config_version_id`) REFERENCES `config_versions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `run_steps_run` ON `run_steps` (`run_id`,`position`);--> statement-breakpoint
CREATE INDEX `run_steps_member` ON `run_steps` (`member_id`);--> statement-breakpoint
CREATE TABLE `runs` (
	`base_commit` text NOT NULL,
	`base_ref` text NOT NULL,
	`branch` text NOT NULL,
	`ci` text,
	`config_version_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`failure` text,
	`finished_at` integer,
	`flow` text NOT NULL,
	`head_commit` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`module_path` text,
	`project_id` text NOT NULL,
	`project_name` text NOT NULL,
	`pr_url` text,
	`published_commit` text,
	`resume_at` integer,
	`status` text NOT NULL,
	`task` text NOT NULL,
	`task_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`config_version_id`) REFERENCES `config_versions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `runs_task` ON `runs` (`task_id`);--> statement-breakpoint
CREATE INDEX `runs_project` ON `runs` (`project_id`,`created_at`);