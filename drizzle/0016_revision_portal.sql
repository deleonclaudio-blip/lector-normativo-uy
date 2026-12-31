CREATE TABLE `portal_notices` (
	`url` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`title` text NOT NULL,
	`published_at` text NOT NULL,
	`relevant` integer NOT NULL,
	`text` text,
	`dates` text,
	`attachments` text,
	`error` text,
	`declaration_ids` text,
	`previous_text` text,
	`changed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `portal_notices_source_published` ON `portal_notices` (`source`,`published_at`);--> statement-breakpoint
CREATE TABLE `portal_sources` (
	`source` text PRIMARY KEY NOT NULL,
	`last_try_at` integer,
	`last_ok_at` integer,
	`error` text,
	`running_since` integer
);
--> statement-breakpoint
ALTER TABLE `nonworking_days` ADD `unverified` integer DEFAULT false NOT NULL;