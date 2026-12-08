CREATE TABLE `citation_index_state` (
	`document_id` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`indexed_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `text_citations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`from_document_id` text NOT NULL,
	`from_section_id` text NOT NULL,
	`target` text NOT NULL,
	`article` text,
	FOREIGN KEY (`from_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`from_section_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `text_citations_target` ON `text_citations` (`target`,`article`);--> statement-breakpoint
CREATE INDEX `text_citations_from` ON `text_citations` (`from_document_id`);--> statement-breakpoint
CREATE INDEX `text_citations_section` ON `text_citations` (`from_section_id`);