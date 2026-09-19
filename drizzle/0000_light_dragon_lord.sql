CREATE TABLE `workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`color` text DEFAULT '#0ea5e9' NOT NULL,
	`icon` text DEFAULT 'Sparkles' NOT NULL,
	`is_default` integer DEFAULT 0 NOT NULL,
	`vault_path` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text DEFAULT 'default' NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`template` text DEFAULT 'novel' NOT NULL,
	`settings` text DEFAULT '{}' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_projects_workspace` ON `projects` (`workspace_id`);--> statement-breakpoint
CREATE TABLE `axioms` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text,
	`workspace_id` text DEFAULT 'default' NOT NULL,
	`scope` text DEFAULT 'project' NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`category` text DEFAULT 'custom' NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_axioms_project` ON `axioms` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_axioms_workspace` ON `axioms` (`workspace_id`);--> statement-breakpoint
CREATE INDEX `idx_axioms_scope` ON `axioms` (`scope`);--> statement-breakpoint
CREATE TABLE `characters` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text,
	`workspace_id` text DEFAULT 'default' NOT NULL,
	`scope` text DEFAULT 'project' NOT NULL,
	`name` text NOT NULL,
	`aliases` text DEFAULT '[]' NOT NULL,
	`role` text DEFAULT 'supporting' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`appearance` text DEFAULT '' NOT NULL,
	`visual_anchor_prompt` text DEFAULT '' NOT NULL,
	`personality` text DEFAULT '[]' NOT NULL,
	`backstory` text DEFAULT '' NOT NULL,
	`motivation` text DEFAULT '' NOT NULL,
	`weaknesses` text DEFAULT '[]' NOT NULL,
	`abilities` text DEFAULT '[]' NOT NULL,
	`constraints` text DEFAULT '[]' NOT NULL,
	`current_state` text DEFAULT '{}' NOT NULL,
	`voice_config` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_characters_project` ON `characters` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_characters_workspace` ON `characters` (`workspace_id`);--> statement-breakpoint
CREATE INDEX `idx_characters_scope` ON `characters` (`scope`);--> statement-breakpoint
CREATE TABLE `portrait_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`path` text NOT NULL,
	`expression` text DEFAULT 'default' NOT NULL,
	`seed` integer,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `relationships` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`source_id` text NOT NULL,
	`target_id` text NOT NULL,
	`type` text DEFAULT 'custom' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`affinity` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_relationships_source` ON `relationships` (`source_id`);--> statement-breakpoint
CREATE INDEX `idx_relationships_target` ON `relationships` (`target_id`);--> statement-breakpoint
CREATE TABLE `node_characters` (
	`node_id` text NOT NULL,
	`character_id` text NOT NULL,
	PRIMARY KEY(`node_id`, `character_id`),
	FOREIGN KEY (`node_id`) REFERENCES `outline_nodes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `outline_nodes` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`parent_id` text,
	`title` text NOT NULL,
	`level` text DEFAULT 'chapter' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'idea' NOT NULL,
	`synopsis` text DEFAULT '' NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`ai_summary` text,
	`summary_updated_at` text,
	`location` text,
	`timeline` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `outline_nodes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_outline_project` ON `outline_nodes` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_outline_parent` ON `outline_nodes` (`parent_id`);--> statement-breakpoint
CREATE TABLE `knowledge_entities` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`first_appearance_node_id` text,
	`last_appearance_node_id` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_knowledge_entities_project` ON `knowledge_entities` (`project_id`);--> statement-breakpoint
CREATE TABLE `knowledge_relations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`source_id` text NOT NULL,
	`target_id` text NOT NULL,
	`type` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`strength` integer DEFAULT 0 NOT NULL,
	`established_at_node_id` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_knowledge_relations_source` ON `knowledge_relations` (`source_id`);--> statement-breakpoint
CREATE TABLE `foreshadowing` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`node_id` text NOT NULL,
	`description` text NOT NULL,
	`type` text DEFAULT 'plant' NOT NULL,
	`linked_id` text,
	`resolved` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`node_id`) REFERENCES `outline_nodes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_foreshadowing_project` ON `foreshadowing` (`project_id`);--> statement-breakpoint
CREATE TABLE `rolling_summaries` (
	`node_id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`node_title` text NOT NULL,
	`level` text NOT NULL,
	`summary` text NOT NULL,
	`key_events` text DEFAULT '[]' NOT NULL,
	`character_state_changes` text DEFAULT '[]' NOT NULL,
	`relationship_changes` text DEFAULT '[]' NOT NULL,
	`generated_at` text DEFAULT (datetime('now')) NOT NULL,
	`source_hash` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`node_id`) REFERENCES `outline_nodes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `api_providers` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`default_model` text DEFAULT '' NOT NULL,
	`base_url` text,
	`enabled` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_providers_provider_unique` ON `api_providers` (`provider`);--> statement-breakpoint
CREATE TABLE `cached_models` (
	`provider` text NOT NULL,
	`id` text NOT NULL,
	`name` text NOT NULL,
	`context_window` integer,
	`reasoning` integer DEFAULT 0,
	`description` text,
	`tag` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`provider`, `id`)
);
--> statement-breakpoint
CREATE TABLE `sync_config` (
	`id` text PRIMARY KEY DEFAULT 'default' NOT NULL,
	`type` text DEFAULT 'none' NOT NULL,
	`endpoint` text,
	`bucket` text,
	`last_sync_at` text,
	`config` text DEFAULT '{}' NOT NULL
);
