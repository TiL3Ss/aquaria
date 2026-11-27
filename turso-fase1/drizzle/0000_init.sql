CREATE TABLE `bodega_cargo_types` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slots_used` real NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE TABLE `bodega_config` (
	`id` text PRIMARY KEY NOT NULL,
	`cols` integer DEFAULT 7 NOT NULL,
	`rows` integer DEFAULT 6 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE TABLE `bodega_history` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text,
	`product_name` text NOT NULL,
	`action` text NOT NULL,
	`changes` text,
	`user_id` text,
	`user_name` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	FOREIGN KEY (`product_id`) REFERENCES `bodega_products`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `bodega_products` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`calibre` text NOT NULL,
	`fecha_venc` text,
	`medicado` integer DEFAULT false NOT NULL,
	`cargo_type_id` text,
	`ubicacion` text,
	`seccion` text NOT NULL,
	`seccion_half` integer DEFAULT false,
	`active` integer DEFAULT true,
	`created_by` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`nivel` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`cargo_type_id`) REFERENCES `bodega_cargo_types`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `checklist_custom_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`label` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checklist_custom_tasks_key_key` ON `checklist_custom_tasks` (`key`);--> statement-breakpoint
CREATE TABLE `checklist_module_config` (
	`id` text PRIMARY KEY NOT NULL,
	`module_slug` text NOT NULL,
	`item_key` text NOT NULL,
	`label` text NOT NULL,
	`is_default` integer DEFAULT false,
	`active` integer DEFAULT true,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`sort_order` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checklist_module_config_module_slug_item_key_key` ON `checklist_module_config` (`module_slug`,`item_key`);--> statement-breakpoint
CREATE TABLE `checklist_responses` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`item_key` text NOT NULL,
	`checked` integer DEFAULT false,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checklist_responses_log_id_item_key_key` ON `checklist_responses` (`log_id`,`item_key`);--> statement-breakpoint
CREATE TABLE `ff_feeding_plan` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`sobrante_variant` text NOT NULL,
	`dieta_variant` text NOT NULL,
	`calibre_1` text,
	`calibre_2` text,
	`calibre_1_pct` real,
	`calibre_2_pct` real,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ff_feeding_plan_log_id_key` ON `ff_feeding_plan` (`log_id`);--> statement-breakpoint
CREATE TABLE `ff_feeding_plan_rows` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`tk_id` text NOT NULL,
	`sobrante_balde_kg` real,
	`sobrante_tolva_kg` real,
	`dieta_tolva_kg` real,
	`dieta_balde_cal1_kg` real,
	`dieta_balde_cal2_kg` real,
	`real_tolva_kg` real,
	`real_balde_cal1_kg` real,
	`real_balde_cal2_kg` real,
	`real_total_kg` real,
	`dieta_tolva_cal2_kg` real,
	`real_tolva_cal2_kg` real,
	FOREIGN KEY (`plan_id`) REFERENCES `ff_feeding_plan`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ff_feeding_plan_rows_plan_id_tk_id_key` ON `ff_feeding_plan_rows` (`plan_id`,`tk_id`);--> statement-breakpoint
CREATE TABLE `fisicoquimicos` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`identifier` text NOT NULL,
	`time_slot` text NOT NULL,
	`o2_saturation` real,
	`dissolved_o2` real,
	`temperature` real,
	`ph` real,
	`orp` real,
	`salinity` real,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fisicoquimicos_log_id_identifier_time_slot_key` ON `fisicoquimicos` (`log_id`,`identifier`,`time_slot`);--> statement-breakpoint
CREATE TABLE `fry_machine_room` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`water_intake` real,
	`rotofilter_pressure_bar` real,
	`blower_active` text,
	`pump_line_before` real,
	`pump_line_after` real,
	`flowmeter_lpm` real,
	`ozone_manometer_bar` real,
	`active_pumps` integer,
	`manifold_pressure` real,
	`pump_sector_water_level` text,
	`pump_sector_operational` integer,
	`camera12_drain` integer,
	`camera12_water_level` real,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`sal_manual` integer,
	`sal_manual_kg` real,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fry_machine_room_log_id_key` ON `fry_machine_room` (`log_id`);--> statement-breakpoint
CREATE TABLE `fry_numeric_params` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`slot_number` integer NOT NULL,
	`temperature` real,
	`ph` real,
	`salinity` real,
	`ozone_pct` real,
	`orp` real,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`time_taken` text,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fry_numeric_params_log_id_slot_number_key` ON `fry_numeric_params` (`log_id`,`slot_number`);--> statement-breakpoint
CREATE INDEX `idx_fry_numeric_params_log` ON `fry_numeric_params` (`log_id`);--> statement-breakpoint
CREATE TABLE `fry_slot_header` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`time_slot` text NOT NULL,
	`o2_pressure_bar` real,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fry_slot_header_log_id_time_slot_key` ON `fry_slot_header` (`log_id`,`time_slot`);--> statement-breakpoint
CREATE INDEX `idx_fry_slot_header_log` ON `fry_slot_header` (`log_id`);--> statement-breakpoint
CREATE TABLE `fry_tank_readings` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`time_slot` text NOT NULL,
	`identifier` text NOT NULL,
	`o2_saturation` real,
	`dissolved_o2` real,
	`tank_intake_m3h` real,
	`base_ml` real,
	`dose_ml` real,
	`fish_behavior` text,
	`feed_loss` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`beacon_status` text,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fry_tank_readings_log_id_time_slot_identifier_key` ON `fry_tank_readings` (`log_id`,`time_slot`,`identifier`);--> statement-breakpoint
CREATE INDEX `idx_fry_tank_readings_log` ON `fry_tank_readings` (`log_id`);--> statement-breakpoint
CREATE TABLE `log_parameters` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text NOT NULL,
	`pump_main_bar` real,
	`pump_biofilter_bar` real,
	`flowmeter_lpm` real,
	`buffer_tank_bar` real,
	`water_intake` real,
	`well_level` text,
	`intake_value` real,
	`chemical_b_kg` real,
	`chemical_cc` real,
	`bicarbonate_kg` real,
	`chloride_kg` real,
	`metabisulfite` real,
	`feeding_type` text,
	`feeding_amount` real,
	`ozone_pct` real,
	`flowmeter_room_lpm` real,
	`osmosis_value` text,
	`ph_ff` real,
	`salinity_ff` real,
	`orp_ff` real,
	`pozo_intake_m3h` real,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `log_parameters_log_id_key` ON `log_parameters` (`log_id`);--> statement-breakpoint
CREATE TABLE `logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`module_id` text NOT NULL,
	`log_date` text NOT NULL,
	`shift` text NOT NULL,
	`operator_name` text NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`additional_operators` text,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`module_id`) REFERENCES `modules`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `logs_module_id_log_date_shift_key` ON `logs` (`module_id`,`log_date`,`shift`);--> statement-breakpoint
CREATE TABLE `modules` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`active` integer DEFAULT true
);
--> statement-breakpoint
CREATE UNIQUE INDEX `modules_slug_key` ON `modules` (`slug`);--> statement-breakpoint
CREATE TABLE `muestreo_estanques` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`sort_order` integer DEFAULT 1 NOT NULL,
	`fecha` text NOT NULL,
	`grupo` text,
	`numero_estanque` text NOT NULL,
	`responsable` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`observaciones` text,
	FOREIGN KEY (`session_id`) REFERENCES `muestreo_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muestreo_estanques_session_id_sort_order_key` ON `muestreo_estanques` (`session_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_muestreo_estanques_session` ON `muestreo_estanques` (`session_id`);--> statement-breakpoint
CREATE TABLE `muestreo_filas` (
	`id` text PRIMARY KEY NOT NULL,
	`estanque_id` text NOT NULL,
	`numero_pez` integer NOT NULL,
	`peso` real,
	`op_izq` integer,
	`op_der` integer,
	`observaciones` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	FOREIGN KEY (`estanque_id`) REFERENCES `muestreo_estanques`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muestreo_filas_estanque_id_numero_pez_key` ON `muestreo_filas` (`estanque_id`,`numero_pez`);--> statement-breakpoint
CREATE INDEX `idx_muestreo_filas_estanque` ON `muestreo_filas` (`estanque_id`);--> statement-breakpoint
CREATE TABLE `muestreo_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text,
	`con_operculos` integer DEFAULT false NOT NULL,
	`peso_unit` text DEFAULT 'gramos' NOT NULL,
	`cantidad_estanques` integer DEFAULT 1 NOT NULL,
	`peces_por_estanque` integer DEFAULT 30 NOT NULL,
	`created_by` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	`module_slug` text,
	`session_date` text,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muestreo_sessions_module_date_unique` ON `muestreo_sessions` (`module_slug`,`session_date`);--> statement-breakpoint
CREATE INDEX `idx_muestreo_sessions_log_id` ON `muestreo_sessions` (`log_id`);--> statement-breakpoint
CREATE TABLE `pozo_readings` (
	`id` text PRIMARY KEY NOT NULL,
	`log_id` text,
	`time_slot` text NOT NULL,
	`temperature` real,
	`o2_saturation` real,
	`dissolved_o2` real,
	FOREIGN KEY (`log_id`) REFERENCES `logs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pozo_readings_log_id_time_slot_key` ON `pozo_readings` (`log_id`,`time_slot`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`rut` text NOT NULL,
	`full_name` text NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT 'operator' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	FOREIGN KEY (`id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_rut_key` ON `profiles` (`rut`);--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user_id_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user_id_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`username` text,
	`display_username` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_username_unique` ON `user` (`username`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);