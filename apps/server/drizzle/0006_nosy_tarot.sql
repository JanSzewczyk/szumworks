CREATE TABLE `routine_cards` (
	`created_at` integer NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`project_id` text NOT NULL,
	`run_id` text NOT NULL,
	`task_id` text,
	`title` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `routine_cards_key` ON `routine_cards` (`project_id`,`kind`,`key`,`task_id`);--> statement-breakpoint
CREATE INDEX `routine_cards_run` ON `routine_cards` (`run_id`);--> statement-breakpoint
CREATE TABLE `routines` (
	`enabled` integer NOT NULL,
	`interval_days` integer NOT NULL,
	`kind` text NOT NULL,
	`last_run_at` integer,
	`member_id` text,
	`message` text NOT NULL,
	`next_run_at` integer,
	`project_id` text NOT NULL,
	`run_id` text,
	PRIMARY KEY(`project_id`, `kind`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `run_costs` (
	`at` integer NOT NULL,
	`cost_usd` real NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` text NOT NULL,
	`step_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `run_costs_at` ON `run_costs` (`at`);--> statement-breakpoint
ALTER TABLE `tasks` ADD `member_id` text REFERENCES members(id) ON DELETE set null;--> statement-breakpoint
INSERT INTO `run_costs` (`at`, `cost_usd`, `run_id`, `step_id`) SELECT coalesce(`finished_at`, `started_at`), `cost_usd`, `run_id`, `id` FROM `run_steps` WHERE `cost_usd` > 0;