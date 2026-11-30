-- AI draft listing jobs (OpenAI enrich + video render + PENDING native listing)

CREATE TABLE `ai_listing_jobs` (
    `id` VARCHAR(191) NOT NULL,
    `external_listing_id` VARCHAR(36) NOT NULL,
    `status` ENUM('QUEUED', 'ENRICHING', 'RENDERING', 'UPLOADING', 'CREATED', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `listing_id` VARCHAR(36) NULL,
    `error` TEXT NULL,
    `payload` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ai_listing_jobs_status_created_at_idx`(`status`, `created_at` DESC),
    INDEX `ai_listing_jobs_external_listing_id_idx`(`external_listing_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
