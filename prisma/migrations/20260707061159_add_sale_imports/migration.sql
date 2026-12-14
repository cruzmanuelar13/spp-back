-- CreateTable
CREATE TABLE `sale_imports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `file_name` VARCHAR(191) NOT NULL,
    `file_type` VARCHAR(191) NOT NULL,
    `file_size` INTEGER NOT NULL,
    `total_rows` INTEGER NOT NULL,
    `sales_created` INTEGER NOT NULL,
    `errors_count` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('procesado', 'con_errores', 'error') NOT NULL,
    `uploaded_by` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sale_imports` ADD CONSTRAINT `sale_imports_uploaded_by_fkey` FOREIGN KEY (`uploaded_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
