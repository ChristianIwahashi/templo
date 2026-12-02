/*
  Warnings:

  - You are about to drop the column `idTurma` on the `avisos_aulas` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE `avisos_aulas` DROP FOREIGN KEY `avisos_aulas_idProfessor_fkey`;

-- DropForeignKey
ALTER TABLE `avisos_aulas` DROP FOREIGN KEY `avisos_aulas_idTurma_fkey`;

-- DropIndex
DROP INDEX `avisos_aulas_idProfessor_fkey` ON `avisos_aulas`;

-- DropIndex
DROP INDEX `avisos_aulas_idTurma_fkey` ON `avisos_aulas`;

-- AlterTable
ALTER TABLE `avisos_aulas` DROP COLUMN `idTurma`,
    MODIFY `idProfessor` INTEGER NULL;

-- AlterTable
ALTER TABLE `mensalidades` ADD COLUMN `dataPagamento` DATE NULL;

-- CreateTable
CREATE TABLE `turma_aviso_aula` (
    `idTurma` INTEGER NOT NULL,
    `idAvisoAula` INTEGER NOT NULL,

    PRIMARY KEY (`idTurma`, `idAvisoAula`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `avisos_aulas` ADD CONSTRAINT `avisos_aulas_idProfessor_fkey` FOREIGN KEY (`idProfessor`) REFERENCES `professores`(`idUsuario`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `turma_aviso_aula` ADD CONSTRAINT `turma_aviso_aula_idTurma_fkey` FOREIGN KEY (`idTurma`) REFERENCES `turmas`(`idTurma`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `turma_aviso_aula` ADD CONSTRAINT `turma_aviso_aula_idAvisoAula_fkey` FOREIGN KEY (`idAvisoAula`) REFERENCES `avisos_aulas`(`idAvisoAula`) ON DELETE CASCADE ON UPDATE CASCADE;
