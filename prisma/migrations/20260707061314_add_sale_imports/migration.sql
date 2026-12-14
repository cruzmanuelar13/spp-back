/*
  Warnings:

  - Added the required column `total_amount` to the `sale_imports` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `sale_imports` ADD COLUMN `total_amount` DECIMAL(10, 2) NOT NULL;
