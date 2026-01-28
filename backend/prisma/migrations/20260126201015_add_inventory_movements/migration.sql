-- AlterTable
ALTER TABLE `pieza` ADD COLUMN `stock` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `movimiento_inventario` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pieza_id` INTEGER NOT NULL,
    `usuario_id` INTEGER NULL,
    `tipo` ENUM('ENTRADA', 'SALIDA') NOT NULL,
    `cantidad` INTEGER NOT NULL DEFAULT 1,
    `nota` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `movimiento_inventario` ADD CONSTRAINT `movimiento_inventario_pieza_id_fkey` FOREIGN KEY (`pieza_id`) REFERENCES `pieza`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimiento_inventario` ADD CONSTRAINT `movimiento_inventario_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

