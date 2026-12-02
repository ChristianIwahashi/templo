import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UploadService } from 'src/upload/upload.service';

export interface HistoricoTransferenciaSnapshot {
  aluno: {
    idUsuario: number;
    nome: string;
    email: string;
    dataNascimento: Date;
  };
  turmaAnterior: {
    idTurma: number;
    nome: string;
    professorNome: string;
  } | null;
  novaTurma: {
    idTurma: number;
    nome: string;
  } | null;
  dataTransferencia: string;
  mediaGeral: number;
  percentualFrequencia: number;
  notas: {
    idNota: number;
    valor: number;
    tipo: string;
    data: Date;
    professorNome: string;
  }[];
  frequencias: {
    idFrequencia: number;
    dataAula: Date;
    presenca: boolean;
    professorNome: string;
  }[];
}

@Injectable()
export class TransferenciaAlunoService {
  constructor(private readonly uploadService: UploadService) { }

  async transferirComSnapshot(
    tx: Prisma.TransactionClient,
    idAluno: number,
    novaTurmaId: number | null,
  ): Promise<{
    alunoAtualizado: any;
    historicoTransferencia: HistoricoTransferenciaSnapshot | null;
    arquivosOrfaosParaRemover: string[];
  }> {
    //Busca o aluno e sua turma atual
    const aluno = await tx.aluno.findUnique({
      where: { idUsuario: idAluno },
      include: {
        usuario: true,
        turma: {
          include: {
            professor: { include: { usuario: true } },
          },
        },
      },
    });

    if (!aluno) {
      throw new NotFoundException('Aluno não encontrado.');
    }

    //Valida a turma de destino
    let novaTurmaInfo: { idTurma: number; nome: string } | null = null;
    if (novaTurmaId !== null) {
      const turmaDestino = await tx.turma.findUnique({
        where: { idTurma: novaTurmaId },
      });
      if (!turmaDestino) {
        throw new NotFoundException('Turma de destino não encontrada.');
      }
      novaTurmaInfo = {
        idTurma: turmaDestino.idTurma,
        nome: turmaDestino.nome || `Turma ${turmaDestino.idTurma}`,
      };
    }

    //Verifica se o aluno está saindo de uma turma existente para outra ou sendo desvinculado
    const estaSaindoDeTurmaExistente =
      aluno.idTurma !== null && aluno.idTurma !== novaTurmaId;

    let historicoTransferencia: HistoricoTransferenciaSnapshot | null = null;
    let arquivosOrfaosParaRemover: string[] = [];

    if (estaSaindoDeTurmaExistente) {
      const [notas, frequencias] = await Promise.all([
        tx.nota.findMany({
          where: { idAluno },
          include: { professor: { include: { usuario: true } } },
          orderBy: { data: 'asc' },
        }),
        tx.frequencia.findMany({
          where: { idAluno },
          include: { professor: { include: { usuario: true } } },
          orderBy: { dataAula: 'asc' },
        }),
      ]);

      //Coleta os dados do aluno para o PDF caso realmente tiver notas ou chamadas na turma anterior
      if (notas.length > 0 || frequencias.length > 0) {
        const somaNotas = notas.reduce((acc, n) => acc + n.valor, 0);
        const mediaGeral = notas.length > 0 ? Number((somaNotas / notas.length).toFixed(2)) : 0;

        const totalAulas = frequencias.length;
        const presencas = frequencias.filter((f) => f.presenca).length;
        const percentualFrequencia =
          totalAulas > 0 ? Math.round((presencas / totalAulas) * 100) : 0;

        historicoTransferencia = {
          aluno: {
            idUsuario: aluno.idUsuario,
            nome: aluno.usuario.nome,
            email: aluno.usuario.email,
            dataNascimento: aluno.dataNascimento,
          },
          turmaAnterior: aluno.turma
            ? {
              idTurma: aluno.turma.idTurma,
              nome: aluno.turma.nome || `Turma ${aluno.turma.idTurma}`,
              professorNome: aluno.turma.professor?.usuario?.nome || 'Não informado',
            }
            : null,
          novaTurma: novaTurmaInfo,
          dataTransferencia: new Date().toISOString(),
          mediaGeral,
          percentualFrequencia,
          notas: notas.map((n) => ({
            idNota: n.idNota,
            valor: n.valor,
            tipo: n.tipo,
            data: n.data,
            professorNome: n.professor?.usuario?.nome || '-',
          })),
          frequencias: frequencias.map((f) => ({
            idFrequencia: f.idFrequencia,
            dataAula: f.dataAula,
            presenca: f.presenca,
            professorNome: f.professor?.usuario?.nome || '-',
          })),
        };
      }

      const vinculosExclusivos = await tx.alunoMaterialDidatico.findMany({
        where: { idAluno },
        select: { idMaterial: true },
      });
      const idsMateriaisDoAluno = vinculosExclusivos.map((v) => v.idMaterial);

      //Zera o histórico acadêmico da turma antiga dentro da mesma transação
      await Promise.all([
        tx.nota.deleteMany({ where: { idAluno } }),
        tx.frequencia.deleteMany({ where: { idAluno } }),
        tx.alunoMaterialDidatico.deleteMany({ where: { idAluno } }),
      ]);

      if (idsMateriaisDoAluno.length > 0) {
        const materiaisOrfaos = await tx.materialDidatico.findMany({
          where: {
            idMaterial: { in: idsMateriaisDoAluno },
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

          arquivosOrfaosParaRemover = materiaisOrfaos.map((m) => m.arquivoUrl);
        }
      }
    }

    //Atualiza a turma do aluno
    const alunoAtualizado = await tx.aluno.update({
      where: { idUsuario: idAluno },
      data: { idTurma: novaTurmaId },
    });

    return { alunoAtualizado, historicoTransferencia, arquivosOrfaosParaRemover };
  }

  async limparArquivosOrfaosDaNuvem(urls: string[]): Promise<void> {
    if (!urls || urls.length === 0) return;

    await Promise.allSettled(
      urls.map((url) => this.uploadService.deletarDaNuvem(url)),
    );
  }
}