CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`number` text,
	`year` integer,
	`title` text NOT NULL,
	`short_title` text,
	`source` text NOT NULL,
	`source_url` text,
	`source_legend` text,
	`promulgated_at` text,
	`published_at` text,
	`fetched_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "documents_kind" CHECK("documents"."kind" in ('constitucion','codigo','texto_ordenado','ley','decreto_ley','decreto','resolucion','acordada_scj','sentencia','otro')),
	CONSTRAINT "documents_source" CHECK("documents"."source" in ('impo','bjn','manual'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documents_kind_number_year` ON `documents` (`kind`,`number`,`year`);--> statement-breakpoint
CREATE INDEX `documents_kind_year` ON `documents` (`kind`,`year`);--> statement-breakpoint
CREATE TABLE `favorites` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`section_id` text,
	`label` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `favorites_unique` ON `favorites` (`document_id`,`section_id`);--> statement-breakpoint
CREATE INDEX `favorites_created` ON `favorites` (`created_at`);--> statement-breakpoint
CREATE TABLE `import_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text,
	`source_url` text NOT NULL,
	`status` text NOT NULL,
	`sections_added` integer DEFAULT 0 NOT NULL,
	`sections_changed` integer DEFAULT 0 NOT NULL,
	`sections_missing` integer DEFAULT 0 NOT NULL,
	`error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "import_runs_status" CHECK("import_runs"."status" in ('ok','failed'))
);
--> statement-breakpoint
CREATE INDEX `import_runs_document_created` ON `import_runs` (`document_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `judgments` (
	`document_id` text PRIMARY KEY NOT NULL,
	`court` text NOT NULL,
	`judgment_number` text,
	`decided_at` text,
	`matter` text,
	`iue` text,
	`judges` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `judgments_court_decided` ON `judgments` (`court`,`decided_at`);--> statement-breakpoint
CREATE TABLE `links` (
	`id` text PRIMARY KEY NOT NULL,
	`from_document_id` text NOT NULL,
	`from_section_id` text,
	`to_document_id` text NOT NULL,
	`to_section_id` text,
	`relation` text NOT NULL,
	`origin` text NOT NULL,
	`comment` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`from_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`from_section_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`to_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`to_section_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "links_relation" CHECK("links"."relation" in ('cita','modifica','deroga','reglamenta','interpreta','aplica','instancia_anterior','instancia_posterior')),
	CONSTRAINT "links_origin" CHECK("links"."origin" in ('impo_nota','detectado','manual'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `links_unique` ON `links` (`from_section_id`,`to_section_id`,`relation`);--> statement-breakpoint
CREATE INDEX `links_from` ON `links` (`from_document_id`,`from_section_id`);--> statement-breakpoint
CREATE INDEX `links_to` ON `links` (`to_document_id`,`to_section_id`);--> statement-breakpoint
CREATE TABLE `notes` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`section_id` text,
	`kind` text DEFAULT 'nota' NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "notes_kind" CHECK("notes"."kind" in ('nota','docencia','revisar'))
);
--> statement-breakpoint
CREATE INDEX `notes_document_section` ON `notes` (`document_id`,`section_id`);--> statement-breakpoint
CREATE INDEX `notes_kind_updated` ON `notes` (`kind`,`updated_at`);--> statement-breakpoint
CREATE TABLE `sections` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`parent_id` text,
	`level` text NOT NULL,
	`key` text NOT NULL,
	`number` text,
	`heading` text,
	`text` text,
	`source_notes` text,
	`position` integer NOT NULL,
	`source_state` text DEFAULT 'present' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "sections_level" CHECK("sections"."level" in ('libro','parte','titulo','capitulo','seccion','subseccion','articulo','disposicion','otro')),
	CONSTRAINT "sections_source_state" CHECK("sections"."source_state" in ('present','missing_in_source'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sections_document_key` ON `sections` (`document_id`,`key`);--> statement-breakpoint
CREATE INDEX `sections_document_position` ON `sections` (`document_id`,`position`);--> statement-breakpoint
CREATE INDEX `sections_document_number` ON `sections` (`document_id`,`number`);--> statement-breakpoint
CREATE INDEX `sections_parent` ON `sections` (`parent_id`);