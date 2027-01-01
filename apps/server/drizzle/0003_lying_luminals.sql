CREATE TABLE `checks` (
	`enabled` integer NOT NULL,
	`fingerprint` text,
	`interval_minutes` integer NOT NULL,
	`kind` text NOT NULL,
	`last_run_at` integer,
	`message` text NOT NULL,
	`next_run_at` integer,
	`outcome` text,
	`project_id` text NOT NULL,
	PRIMARY KEY(`project_id`, `kind`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`check_kind` text,
	`created_at` integer NOT NULL,
	`criteria` text NOT NULL,
	`description` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`line` text NOT NULL,
	`local_only` integer NOT NULL,
	`module_paths` text NOT NULL,
	`priority` text NOT NULL,
	`project_id` text NOT NULL,
	`state` text NOT NULL,
	`title` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tasks_project` ON `tasks` (`project_id`);