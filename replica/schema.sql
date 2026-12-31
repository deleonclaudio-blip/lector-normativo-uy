CREATE TABLE `citation_index_state` (
	`document_id` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`indexed_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);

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

CREATE INDEX `court_renames_batch` ON `court_renames` (`batch_id`);
CREATE TABLE `dismissed_citations` (
	`id` text PRIMARY KEY NOT NULL,
	`from_document_id` text NOT NULL,
	`target_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`from_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE UNIQUE INDEX `dismissed_citations_unique` ON `dismissed_citations` (`from_document_id`,`target_key`);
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

CREATE UNIQUE INDEX `documents_kind_number_year` ON `documents` (`kind`,`number`,`year`);
CREATE INDEX `documents_kind_year` ON `documents` (`kind`,`year`);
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

CREATE UNIQUE INDEX `favorites_unique` ON `favorites` (`document_id`,`section_id`);
CREATE INDEX `favorites_created` ON `favorites` (`created_at`);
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

CREATE INDEX `import_runs_document_created` ON `import_runs` (`document_id`,`created_at`);
CREATE TABLE `judgment_citations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`judgment_id` text NOT NULL,
	`target` text NOT NULL,
	`article` text,
	`count` integer NOT NULL,
	FOREIGN KEY (`judgment_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE INDEX `judgment_citations_target` ON `judgment_citations` (`target`,`article`);
CREATE INDEX `judgment_citations_judgment` ON `judgment_citations` (`judgment_id`);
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

CREATE INDEX `judgment_date_fixes_batch` ON `judgment_date_fixes` (`batch_id`);
CREATE INDEX `judgment_date_fixes_document` ON `judgment_date_fixes` (`document_id`);
CREATE TABLE `judgments` (
	`document_id` text PRIMARY KEY NOT NULL,
	`court` text NOT NULL,
	`judgment_number` text,
	`decided_at` text,
	`matter` text,
	`iue` text,
	`judges` text,
	`cpp` text,
	`judgment_type` text,
	`judgment_type_auto` integer,
	`summary` text,
	`header_date` text,
	`header_placed` integer,
	`bjn_checked_at` text,
	`bjn_not_found` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE INDEX `judgments_court_decided` ON `judgments` (`court`,`decided_at`);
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

CREATE UNIQUE INDEX `links_unique` ON `links` (`from_section_id`,`to_section_id`,`relation`);
CREATE INDEX `links_from` ON `links` (`from_document_id`,`from_section_id`);
CREATE INDEX `links_to` ON `links` (`to_document_id`,`to_section_id`);
CREATE TABLE `nonworking_days` (
	`id` text PRIMARY KEY NOT NULL,
	`dates` text NOT NULL,
	`scope` text NOT NULL,
	`city` text,
	`offices` text,
	`issuer` text NOT NULL,
	`resolution` text,
	`resolved_at` text,
	`source_url` text,
	`attachment_url` text,
	`published_at` text,
	`status` text DEFAULT 'pendiente' NOT NULL,
	`note` text,
	`unverified` integer DEFAULT false NOT NULL,
	`confirmed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "nonworking_days_scope" CHECK("nonworking_days"."scope" in ('pais','ciudad','sedes','a_confirmar')),
	CONSTRAINT "nonworking_days_status" CHECK("nonworking_days"."status" in ('pendiente','confirmado','descartado')),
	CONSTRAINT "nonworking_days_confirmed_scope" CHECK("nonworking_days"."status" <> 'confirmado' or "nonworking_days"."scope" <> 'a_confirmar')
);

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

CREATE INDEX `notes_document_section` ON `notes` (`document_id`,`section_id`);
CREATE INDEX `notes_kind_updated` ON `notes` (`kind`,`updated_at`);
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

CREATE INDEX `portal_notices_source_published` ON `portal_notices` (`source`,`published_at`);
CREATE TABLE `portal_sources` (
	`source` text PRIMARY KEY NOT NULL,
	`last_try_at` integer,
	`last_ok_at` integer,
	`error` text,
	`running_since` integer
);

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

CREATE INDEX `section_history_section_saved` ON `section_history` (`section_id`,`saved_at`);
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
	`source_note_links` text,
	`position` integer NOT NULL,
	`source_state` text DEFAULT 'present' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "sections_level" CHECK("sections"."level" in ('libro','parte','titulo','capitulo','seccion','subseccion','articulo','disposicion','otro')),
	CONSTRAINT "sections_source_state" CHECK("sections"."source_state" in ('present','missing_in_source'))
);

CREATE UNIQUE INDEX `sections_document_key` ON `sections` (`document_id`,`key`);
CREATE INDEX `sections_document_position` ON `sections` (`document_id`,`position`);
CREATE INDEX `sections_document_number` ON `sections` (`document_id`,`number`);
CREATE INDEX `sections_parent` ON `sections` (`parent_id`);
CREATE TABLE `text_citations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`from_document_id` text NOT NULL,
	`from_section_id` text NOT NULL,
	`target` text NOT NULL,
	`article` text,
	FOREIGN KEY (`from_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`from_section_id`) REFERENCES `sections`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE INDEX `text_citations_target` ON `text_citations` (`target`,`article`);
CREATE INDEX `text_citations_from` ON `text_citations` (`from_document_id`);
CREATE INDEX `text_citations_section` ON `text_citations` (`from_section_id`);
