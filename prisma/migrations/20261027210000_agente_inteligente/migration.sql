-- AlterTable
ALTER TABLE `sales` ADD COLUMN `canal` VARCHAR(191) NOT NULL DEFAULT 'WhatsApp',
    ADD COLUMN `closed_at` DATETIME(3) NULL,
    ADD COLUMN `en_entrenamiento` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `motivo_estimado` VARCHAR(191) NULL,
    ADD COLUMN `motivo_perdido` VARCHAR(191) NULL,
    ADD COLUMN `prob_conversion` DOUBLE NULL,
    ADD COLUMN `resultado` ENUM('ganado', 'perdido') NULL,
    ADD COLUMN `riesgo` VARCHAR(191) NULL,
    ADD COLUMN `temporada` VARCHAR(191) NOT NULL DEFAULT 'Regular';

-- CreateTable
CREATE TABLE `satisfaction_surveys` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sale_id` INTEGER NOT NULL,
    `score` INTEGER NOT NULL,
    `comment` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `satisfaction_surveys_sale_id_key`(`sale_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `satisfaction_surveys` ADD CONSTRAINT `satisfaction_surveys_sale_id_fkey` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
