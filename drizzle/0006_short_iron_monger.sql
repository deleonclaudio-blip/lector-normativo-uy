CREATE TABLE `judgment_date_fixes` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_id` text NOT NULL,
	`document_id` text NOT NULL,
	`old_date` text,
	`new_date` text NOT NULL,
	`fixed_at` integer NOT NULL,
	`undone_at` integer,
	FOREIGN KEY (`document_id`) REFERENCES `judgments`(`document_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `judgment_date_fixes_batch` ON `judgment_date_fixes` (`batch_id`);--> statement-breakpoint
CREATE INDEX `judgment_date_fixes_document` ON `judgment_date_fixes` (`document_id`);