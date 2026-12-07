CREATE TABLE `dismissed_citations` (
	`id` text PRIMARY KEY NOT NULL,
	`from_document_id` text NOT NULL,
	`target_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`from_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dismissed_citations_unique` ON `dismissed_citations` (`from_document_id`,`target_key`);