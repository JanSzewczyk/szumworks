CREATE TABLE `automatic_merges` (
	`asked_at` integer NOT NULL,
	`facts` text NOT NULL,
	`lowered_at` integer,
	`merged_at` integer,
	`project_id` text NOT NULL,
	`run_id` text PRIMARY KEY NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `automatic_merges_project` ON `automatic_merges` (`project_id`,`merged_at`);--> statement-breakpoint
CREATE TABLE `autonomy` (
	`count_from` integer,
	`is_enabled` integer DEFAULT false NOT NULL,
	`lowered_at` integer,
	`lowered_reason` text,
	`lowered_run_id` text,
	`project_id` text PRIMARY KEY NOT NULL,
	`required` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `discovery` (
	`notes_folder` text DEFAULT '' NOT NULL,
	`project_id` text PRIMARY KEY NOT NULL,
	`seen` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `flow_versions` (
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	`flow` text NOT NULL,
	`version` integer NOT NULL,
	PRIMARY KEY(`flow`, `version`)
);
--> statement-breakpoint
CREATE TABLE `improvements` (
	`created_at` integer NOT NULL,
	`decided_at` integer,
	`evidence` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`known_at_decision` text,
	`project_id` text NOT NULL,
	`run_id` text NOT NULL,
	`size` text NOT NULL,
	`state` text NOT NULL,
	`task_id` text NOT NULL,
	`title` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `improvements_project` ON `improvements` (`project_id`,`state`);--> statement-breakpoint
CREATE INDEX `improvements_task` ON `improvements` (`task_id`);--> statement-breakpoint
ALTER TABLE `run_decisions` ADD `is_automatic` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `runs` ADD `flow_plan` text;--> statement-breakpoint
ALTER TABLE `runs` ADD `is_contained` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `runs` ADD `is_tool_patch` integer;