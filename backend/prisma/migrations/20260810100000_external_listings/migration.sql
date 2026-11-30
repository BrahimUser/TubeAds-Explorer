-- CreateTable external listings subsystem (isolated from listings/orders)

CREATE TABLE `external_sources` (
    `id` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `config_json` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `external_global_config` (
    `id` VARCHAR(20) NOT NULL DEFAULT 'default',
    `external_enabled_globally` BOOLEAN NOT NULL DEFAULT false,
    `default_max_listings` INTEGER NOT NULL DEFAULT 5,
    `default_display_mode` ENUM('OWN_ONLY', 'EXTERNAL_ONLY', 'BOTH') NOT NULL DEFAULT 'BOTH',
    `listing_ttl_days` INTEGER NOT NULL DEFAULT 30,
    `og_metadata_fetch_enabled` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `external_category_config` (
    `category_id` VARCHAR(50) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `max_listings` INTEGER NOT NULL DEFAULT 5,
    `display_mode` ENUM('OWN_ONLY', 'EXTERNAL_ONLY', 'BOTH') NULL,
    `enabled_source_ids` JSON NOT NULL,
    `source_priority` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`category_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `external_category_mappings` (
    `id` VARCHAR(191) NOT NULL,
    `category_id` VARCHAR(50) NOT NULL,
    `source_id` VARCHAR(50) NOT NULL,
    `external_path_or_slug` VARCHAR(512) NOT NULL DEFAULT '',
    `search_keywords` VARCHAR(500) NOT NULL DEFAULT '',
    `search_url_template` VARCHAR(512) NOT NULL DEFAULT '',

    UNIQUE INDEX `external_category_mappings_category_id_source_id_key`(`category_id`, `source_id`),
    INDEX `external_category_mappings_category_id_idx`(`category_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `external_listings` (
    `id` VARCHAR(191) NOT NULL,
    `source_id` VARCHAR(50) NOT NULL,
    `external_id` VARCHAR(255) NOT NULL,
    `category_id` VARCHAR(50) NOT NULL,
    `title` VARCHAR(500) NOT NULL,
    `description` TEXT NULL,
    `price_cents` INTEGER NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'MAD',
    `location` VARCHAR(200) NOT NULL DEFAULT '',
    `thumbnail_url` VARCHAR(512) NOT NULL DEFAULT '',
    `seller_name` VARCHAR(255) NOT NULL DEFAULT '',
    `original_url` VARCHAR(1024) NOT NULL,
    `published_at` DATETIME(3) NULL,
    `collected_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NULL,
    `status` ENUM('PENDING_REVIEW', 'ACTIVE', 'EXPIRED', 'REMOVED', 'UNAVAILABLE', 'REJECTED') NOT NULL DEFAULT 'PENDING_REVIEW',
    `raw_metadata` JSON NULL,
    `reviewed_by` VARCHAR(36) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `external_listings_source_id_external_id_key`(`source_id`, `external_id`),
    INDEX `external_listings_category_id_status_collected_at_idx`(`category_id`, `status`, `collected_at` DESC),
    INDEX `external_listings_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `external_listing_images` (
    `id` VARCHAR(191) NOT NULL,
    `listing_id` VARCHAR(191) NOT NULL,
    `url` VARCHAR(512) NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    INDEX `external_listing_images_listing_id_sort_order_idx`(`listing_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `external_listing_fetches` (
    `id` VARCHAR(191) NOT NULL,
    `source_id` VARCHAR(50) NULL,
    `category_id` VARCHAR(50) NULL,
    `status` ENUM('RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED') NOT NULL DEFAULT 'RUNNING',
    `fetched_count` INTEGER NOT NULL DEFAULT 0,
    `added_count` INTEGER NOT NULL DEFAULT 0,
    `updated_count` INTEGER NOT NULL DEFAULT 0,
    `removed_count` INTEGER NOT NULL DEFAULT 0,
    `rejected_count` INTEGER NOT NULL DEFAULT 0,
    `duplicate_count` INTEGER NOT NULL DEFAULT 0,
    `last_error` TEXT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finished_at` DATETIME(3) NULL,

    INDEX `external_listing_fetches_started_at_idx`(`started_at` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `external_listing_fetch_events` (
    `id` VARCHAR(191) NOT NULL,
    `fetch_id` VARCHAR(191) NOT NULL,
    `level` VARCHAR(20) NOT NULL DEFAULT 'info',
    `message` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `external_listing_fetch_events_fetch_id_created_at_idx`(`fetch_id`, `created_at` ASC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `external_category_mappings` ADD CONSTRAINT `external_category_mappings_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `external_sources`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `external_listings` ADD CONSTRAINT `external_listings_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `external_sources`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `external_listing_images` ADD CONSTRAINT `external_listing_images_listing_id_fkey` FOREIGN KEY (`listing_id`) REFERENCES `external_listings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `external_listing_fetches` ADD CONSTRAINT `external_listing_fetches_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `external_sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `external_listing_fetch_events` ADD CONSTRAINT `external_listing_fetch_events_fetch_id_fkey` FOREIGN KEY (`fetch_id`) REFERENCES `external_listing_fetches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
