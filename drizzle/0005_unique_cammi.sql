CREATE TABLE `section_history` (
	`id` text PRIMARY KEY NOT NULL,
	`section_id` text NOT NULL,
	`document_id` text NOT NULL,
	`text` text,
	`source_notes` text,
	`source_note_links` text,
	`saved_at` integer NOT NULL,
	FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `section_history_section_saved` ON `section_history` (`section_id`,`saved_at`);