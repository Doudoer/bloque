-- DropForeignKey
ALTER TABLE `pieza` DROP FOREIGN KEY `Pieza_ubicacion_id_fkey`;

-- DropForeignKey
ALTER TABLE `pieza` DROP FOREIGN KEY `Pieza_vehiculo_id_fkey`;

-- AlterTable
ALTER TABLE `pieza` ADD COLUMN `descripcion` VARCHAR(191) NULL,
    ADD COLUMN `motor` VARCHAR(191) NULL,
    ADD COLUMN `transmision` VARCHAR(191) NULL;

-- AddForeignKey
ALTER TABLE `pieza` ADD CONSTRAINT `pieza_vehiculo_id_fkey` FOREIGN KEY (`vehiculo_id`) REFERENCES `vehiculo`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pieza` ADD CONSTRAINT `pieza_ubicacion_id_fkey` FOREIGN KEY (`ubicacion_id`) REFERENCES `ubicacion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
