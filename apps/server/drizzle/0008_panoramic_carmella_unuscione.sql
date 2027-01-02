CREATE TABLE `eval_cases` (
	`base_commit` text NOT NULL,
	`covered` text NOT NULL,
	`created_at` integer NOT NULL,
	`feature` text,
	`flow` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`is_solved` integer NOT NULL,
	`module_paths` text NOT NULL,
	`project` text NOT NULL,
	`project_id` text NOT NULL,
	`run_cost_usd` real NOT NULL,
	`run_id` text NOT NULL,
	`case_set` text NOT NULL,
	`solution_commit` text NOT NULL,
	`state` text NOT NULL,
	`state_detail` text DEFAULT '' NOT NULL,
	`task` text NOT NULL,
	`tests` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `eval_cases_run` ON `eval_cases` (`run_id`);--> statement-breakpoint
CREATE INDEX `eval_cases_project` ON `eval_cases` (`project_id`);--> statement-breakpoint
CREATE TABLE `eval_trials` (
	`case_id` text NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`evaluation_id` text NOT NULL,
	`gate` integer,
	`id` text PRIMARY KEY NOT NULL,
	`judge_cost_usd` real DEFAULT 0 NOT NULL,
	`judgement` text,
	`number` integer NOT NULL,
	`outcome` text,
	`position` integer NOT NULL,
	`reason` text,
	`rounds` integer DEFAULT 0 NOT NULL,
	`run_id` text,
	`started_at` integer,
	`tests` text,
	`title` text NOT NULL,
	`user_verdict` integer,
	`variant` integer NOT NULL,
	FOREIGN KEY (`evaluation_id`) REFERENCES `evaluations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `eval_trials_place` ON `eval_trials` (`evaluation_id`,`position`);--> statement-breakpoint
CREATE TABLE `evaluations` (
	`budget_usd` real NOT NULL,
	`choice` text,
	`config_version_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`finished_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`judge_model` text NOT NULL,
	`project_id` text NOT NULL,
	`project_name` text NOT NULL,
	`case_set` text NOT NULL,
	`sources_digest` text NOT NULL,
	`status` text NOT NULL,
	`stop_detail` text DEFAULT '' NOT NULL,
	`stop_reason` text,
	`trials` integer NOT NULL,
	`variants` text NOT NULL,
	FOREIGN KEY (`config_version_id`) REFERENCES `config_versions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `evaluations_project` ON `evaluations` (`project_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `run_outcomes` (
	`bug_at` integer,
	`bug_note` text DEFAULT '' NOT NULL,
	`checked_at` integer,
	`ci` text,
	`is_edited` integer,
	`merge_commit` text,
	`revert_commit` text,
	`reverted_at` integer,
	`run_id` text PRIMARY KEY NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
