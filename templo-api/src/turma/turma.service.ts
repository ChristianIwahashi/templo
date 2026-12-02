import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateTurmaDto } from './dto/create-turma.dto';
import { UpdateTurmaDto } from './dto/update-turma.dto';
import { TransferenciaAlunoService } from 'src/database/transferencia-aluno.service';

@Injectable()
export class TurmaService {
    constructor(
        private prisma: PrismaService,
        private transferenciaService: TransferenciaAlunoService,) { }

    async create(data: CreateTurmaDto) {
        const professorExists = await this.prisma.professor.findUnique({
            where: { idUsuario: data.idProfessor }
        });

        if (!professorExists) {
            throw new NotFoundException('Professor não encontrado. Verifique o ID informado.');
        }

        return await this.prisma.turma.create({
            data: {
                nome: data.nome,
                idProfessor: data.idProfessor
            }
        });
    }

    async findAll(usuarioLogado?: any) {
        let filtro = {}

        if (usuarioLogado) {
            if (usuarioLogado.papel === 'PROFESSOR') {
                filtro = { idProfessor: usuarioLogado.idUsuario };
            } else if (usuarioLogado.papel === 'ALUNO') {
                filtro = { alunos: { some: { idUsuario: usuarioLogado.idUsuario } } };
            }
        }

        return await this.prisma.turma.findMany({
            where: filtro,
            include: {
                professor: {
                    include: {
                        usuario: {
                            select: { nome: true, email: true }
                        }
                    }
                },
                alunos: {
                    include: {
                        usuario: {
                            select: { nome: true }
                        }
                    }
                },
            }
        });
    }

    async getById(idTurma: number, usuarioLogado?: any) {
        const turma = await this.prisma.turma.findUnique({
            where: { idTurma },
            include: {
                professor: {
                    include: { usuario: { select: { nome: true } } }
                },
                alunos: {
                    include: { usuario: { select: { nome: true } } }
                }
            }
        });

        if (!turma) {
            throw new NotFoundException('Turma não encontrada');
        }

        if (usuarioLogado) {
            if (usuarioLogado.papel === 'PROFESSOR' && turma.idProfessor !== usuarioLogado.idUsuario) {
                throw new ForbiddenException('Acesso negado: Você não é o professor responsável por esta turma.');
            }

            if (usuarioLogado.papel === 'ALUNO') {
                const pertenceTurma = turma.alunos.some(aluno => aluno.idUsuario === usuarioLogado.idUsuario);

                if (!pertenceTurma) {
                    throw new ForbiddenException('Acesso negado: Você não está matriculado nesta turma.');
                }
            }
        }

        return turma;
    }

    async update(idTurma: number, data: UpdateTurmaDto) {
        await this.getById(idTurma);

        const professorExists = await this.prisma.professor.findUnique({
            where: { idUsuario: data.idProfessor }
        });

        if (!professorExists) {
            throw new NotFoundException('O novo Professor informado não foi encontrado.');
        }

        return await this.prisma.turma.update({
            where: { idTurma },
            data: {
                nome: data.nome,
                idProfessor: data.idProfessor
            }
        });
    }

    async delete(idTurma: number) {
        await this.getById(idTurma);

        return await this.prisma.turma.delete({
            where: { idTurma }
        });
    }

    async matricularAluno(idTurma: number, idAluno: number) {
        await this.getById(idTurma);

        const { alunoAtualizado, historicoTransferencia, arquivosOrfaosParaRemover } =
            await this.prisma.$transaction(async (tx) => {
                return this.transferenciaService.transferirComSnapshot(tx, idAluno, idTurma);
            });

        await this.transferenciaService.limparArquivosOrfaosDaNuvem(arquivosOrfaosParaRemover);

        return {
            message: `Aluno(a) matriculado(a) com sucesso na turma ${idTurma}!`,
            aluno: alunoAtualizado,
            historicoTransferencia,
        };
    }
}
