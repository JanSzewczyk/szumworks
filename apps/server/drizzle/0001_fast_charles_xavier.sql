CREATE TABLE `gate_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`status` text NOT NULL,
	`ref` text NOT NULL,
	`commit_sha` text NOT NULL,
	`steps` text NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `gate_runs_project` ON `gate_runs` (`project_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `modules` (
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	`technology` text NOT NULL,
	`profile_id` text NOT NULL,
	`gate_commands` text NOT NULL,
	`depends_on` text NOT NULL,
	`implementer` text,
	PRIMARY KEY(`project_id`, `path`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`remote_url` text,
	`main_branch` text NOT NULL,
	`prepare_command` text NOT NULL,
	`gate_commands` text NOT NULL,
	`env` text NOT NULL,
	`lines` text NOT NULL,
	`enabled` integer NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_path_unique` ON `projects` (`path`);