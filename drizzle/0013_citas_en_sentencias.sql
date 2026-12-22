CREATE TABLE `judgment_citations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`judgment_id` text NOT NULL,
	`target` text NOT NULL,
	`article` text,
	`count` integer NOT NULL,
	FOREIGN KEY (`judgment_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `judgment_citations_target` ON `judgment_citations` (`target`,`article`);--> statement-breakpoint
CREATE INDEX `judgment_citations_judgment` ON `judgment_citations` (`judgment_id`);