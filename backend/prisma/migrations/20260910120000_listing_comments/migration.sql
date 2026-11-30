-- Public listing comments (authenticated authors or guest name/email).

CREATE TABLE `listing_comments` (
    `id` VARCHAR(191) NOT NULL,
    `listing_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NULL,
    `guest_name` VARCHAR(100) NULL,
    `guest_email` VARCHAR(255) NULL,
    `body` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `listing_comments_listing_id_created_at_idx` ON `listing_comments`(`listing_id`, `created_at` DESC);
CREATE INDEX `listing_comments_author_id_idx` ON `listing_comments`(`author_id`);

ALTER TABLE `listing_comments` ADD CONSTRAINT `listing_comments_listing_id_fkey` FOREIGN KEY (`listing_id`) REFERENCES `listings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `listing_comments` ADD CONSTRAINT `listing_comments_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
