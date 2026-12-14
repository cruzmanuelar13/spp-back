/*
  Warnings:

  - Added the required column `address_delivery` to the `sales` table without a default value. This is not possible if the table is not empty.
  - Added the required column `client_id` to the `sales` table without a default value. This is not possible if the table is not empty.
  - Added the required column `payment_method` to the `sales` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `sales` ADD COLUMN `address_delivery` VARCHAR(191) NOT NULL,
    ADD COLUMN `client_id` INTEGER NOT NULL,
    ADD COLUMN `payment_method` ENUM('efectivo', 'tarjeta', 'transferencia') NOT NULL,
    ADD COLUMN `status` ENUM('pendiente', 'confirmado', 'en_preparacion', 'listo', 'entregado', 'cancelado') NOT NULL DEFAULT 'pendiente';

-- CreateTable
CREATE TABLE `client` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_client_id_fkey` FOREIGN KEY (`client_id`) REFERENCES `client`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
