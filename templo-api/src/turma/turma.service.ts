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
    const { turmaDeletada, arquivosOrfaosParaRemover } = await this.prisma.$transaction(
      async (tx) => {

        const turma = await tx.turma.findUnique({
          where: { idTurma },
          include: {
            alunos: { select: { idUsuario: true } },
            avisosVinculados: { select: { idAvisoAula: true } },
            materiaisBaixados: { select: { idMaterial: true } },
          },
        });

        if (!turma) {
          throw new NotFoundException('Turma não encontrada');
        }

        const idsAlunos = turma.alunos.map((a) => a.idUsuario);
        const idsAvisos = turma.avisosVinculados.map((av) => av.idAvisoAula);
        const idsMateriaisTurma = turma.materiaisBaixados.map((m) => m.idMaterial);

        const arquivosOrfaosParaRemover: string[] = [];

        let idsMateriaisExclusivos: number[] = [];
        if (idsAlunos.length > 0) {
          const vinculosExclusivos = await tx.alunoMaterialDidatico.findMany({
            where: { idAluno: { in: idsAlunos } },
            select: { idMaterial: true },
          });
          idsMateriaisExclusivos = vinculosExclusivos.map((v) => v.idMaterial);

          await Promise.all([
            tx.nota.deleteMany({ where: { idAluno: { in: idsAlunos } } }),
            tx.frequencia.deleteMany({ where: { idAluno: { in: idsAlunos } } }),
            tx.alunoMaterialDidatico.deleteMany({ where: { idAluno: { in: idsAlunos } } }),
          ]);
        }

        const idsMateriaisCandidatos = Array.from(
          new Set([...idsMateriaisTurma, ...idsMateriaisExclusivos]),
        );

        const turmaDeletada = await tx.turma.delete({
          where: { idTurma },
        });

        if (idsAvisos.length > 0) {
          const avisosOrfaos = await tx.avisoAula.findMany({
            where: {
              idAvisoAula: { in: idsAvisos },
              turmasVinculadas: { none: {} },
            },
            select: { idAvisoAula: true, imagemUrl: true },
          });

          if (avisosOrfaos.length > 0) {
            await tx.avisoAula.deleteMany({
              where: {
                idAvisoAula: { in: avisosOrfaos.map((a) => a.idAvisoAula) },
              },
            });

            for (const aviso of avisosOrfaos) {
              if (aviso.imagemUrl) {
                arquivosOrfaosParaRemover.push(aviso.imagemUrl);
              }
            }
          }
        }

        if (idsMateriaisCandidatos.length > 0) {
          const materiaisOrfaos = await tx.materialDidatico.findMany({
            where: {
              idMaterial: { in: idsMateriaisCandidatos },
              turmasVinculadas: { none: {} },
              alunosVinculados: { none: {} },
            },
            select: { idMaterial: true, arquivoUrl: true },
          });

          if (materiaisOrfaos.length > 0) {
            await tx.materialDidatico.deleteMany({
              where: {
                idMaterial: { in: materiaisOrfaos.map((m) => m.idMaterial) },
              },
            });

            for (const mat of materiaisOrfaos) {
              if (mat.arquivoUrl) {
                arquivosOrfaosParaRemover.push(mat.arquivoUrl);
              }
            }
          }
        }

        return { turmaDeletada, arquivosOrfaosParaRemover };
      },
    );

    // 6. Só remove as imagens/PDFs do Cloudflare R2 DEPOIS que o MySQL confirmou o commit
    await this.transferenciaService.limparArquivosOrfaosDaNuvem(
      arquivosOrfaosParaRemover,
    );

    return turmaDeletada;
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
