import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { formatarData } from './formatters';

export interface HistoricoTransferenciaSnapshot {
  aluno: {
    idUsuario: number;
    nome: string;
    email: string;
    dataNascimento: string;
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
    data: string;
    professorNome: string;
  }[];
  frequencias: {
    idFrequencia: number;
    dataAula: string;
    presenca: boolean;
    professorNome: string;
  }[];
}

export function gerarPdfHistoricoTransferencia(dados: HistoricoTransferenciaSnapshot) {
  const doc = new jsPDF();

  doc.setFillColor(0, 96, 186); // #0060ba
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Assoka Nichiyougakkou - Templo Honpa Hongwanji de Lins', 14, 13);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Histórico Acadêmico Arquivado por Transferência de Turma', 14, 21);

  //Dados do Aluno e da Transferência
  doc.setTextColor(31, 41, 55);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Dados do Estudante', 14, 38);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Nome: ${dados.aluno.nome} (ID #${dados.aluno.idUsuario})`, 14, 45);
  doc.text(`E-mail: ${dados.aluno.email}`, 14, 51);
  doc.text(`Data de Nascimento: ${formatarData(dados.aluno.dataNascimento)}`, 14, 57);

  doc.text(
    `Turma Anterior: ${dados.turmaAnterior ? `${dados.turmaAnterior.nome} (Prof. ${dados.turmaAnterior.professorNome})` : '-'}`,
    14,
    65,
  );
  doc.text(
    `Nova Turma: ${dados.novaTurma ? dados.novaTurma.nome : 'Desvinculado de turma'}`,
    14,
    71,
  );
  doc.text(`Data da Transferência: ${formatarData(dados.dataTransferencia)}`, 14, 77);

  //Resumo
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Resumo Final na Turma Anterior -> Média Geral: ${dados.mediaGeral.toFixed(1)} | Frequência: ${dados.percentualFrequencia}%`,
    14,
    86,
  );

  let posY = 92;

  //Notas
  doc.setFontSize(11);
  doc.text('Registro de Notas', 14, posY);

  autoTable(doc, {
    startY: posY + 3,
    head: [['Data', 'Avaliação / Tipo', 'Professor', 'Nota']],
    body:
      dados.notas.length > 0
        ? dados.notas.map((n) => [
            formatarData(n.data),
            n.tipo,
            n.professorNome,
            n.valor.toFixed(1),
          ])
        : [['-', 'Nenhuma nota registrada', '-', '-']],
    headStyles: { fillColor: [0, 96, 186] },
    styles: { fontSize: 9 },
  });

  posY = (doc as any).lastAutoTable.finalY + 12;

  //Frequência
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Registro de Frequência', 14, posY);

  autoTable(doc, {
    startY: posY + 3,
    head: [['Data da Aula', 'Presença', 'Professor']],
    body:
      dados.frequencias.length > 0
        ? dados.frequencias.map((f) => [
            formatarData(f.dataAula),
            f.presenca ? 'Presente' : 'Falta',
            f.professorNome,
          ])
        : [['-', 'Nenhuma chamada registrada', '-']],
    headStyles: { fillColor: [92, 176, 255] },
    styles: { fontSize: 9 },
  });

  //Salva o arquivo PDF
  const limparNomeArquivo = (texto: string) =>
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const nomeLimpo = limparNomeArquivo(dados.aluno.nome) || 'Aluno';
  const turmaLimpa = limparNomeArquivo(dados.turmaAnterior?.nome || 'Turma_Anterior') || 'Turma_Anterior';
  doc.save(`Historico_${nomeLimpo}_${turmaLimpa}.pdf`);
}