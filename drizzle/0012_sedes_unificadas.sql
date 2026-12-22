CREATE TABLE `court_renames` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_id` text NOT NULL,
	`document_id` text NOT NULL,
	`old_court` text NOT NULL,
	`new_court` text NOT NULL,
	`renamed_at` integer NOT NULL,
	`undone_at` integer,
	FOREIGN KEY (`document_id`) REFERENCES `judgments`(`document_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `court_renames_batch` ON `court_renames` (`batch_id`);