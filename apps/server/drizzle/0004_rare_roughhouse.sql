CREATE TABLE `cards` (
	`closed` integer NOT NULL,
	`content_id` text NOT NULL,
	`issue_url` text,
	`item_id` text PRIMARY KEY NOT NULL,
	`snapshot` text NOT NULL,
	`task_id` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cards_task` ON `cards` (`task_id`);--> statement-breakpoint
CREATE TABLE `task_history` (
	`at` integer NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`task_id` text NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_history_task` ON `task_history` (`task_id`);