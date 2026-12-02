import { useEffect, useState } from "react";
import { Api } from "../api/api";
import { AxiosError } from "axios";
import { gerarPdfHistoricoTransferencia, type HistoricoTransferenciaSnapshot } from "../utils/gerarPdfHistorico";

export interface AlunoNaTurma {
  idUsuario: number;
  usuario: {
    nome: string;
    email: string;
  };
}
export interface ProfessorNaTurma {
  idUsuario: number;
  usuario: {
    nome: string;
    email: string;
  };
}
export interface TurmaCompleta {
  idTurma: number;
  nome: string;
  idProfessor: number;
  professor: ProfessorNaTurma;
  alunos: AlunoNaTurma[];
}
export interface ProfessorOpcao {
  idUsuario: number;
  nome: string;
  ativo: boolean;
}
export interface AlunoOpcao {
  idUsuario: number;
  nome: string;
  email: string;
  idTurmaAtual?: number | null;
}

export function UseGerenciarTurmas() {
  const [turmas, setTurmas] = useState<TurmaCompleta[]>([]);
  const [professores, setProfessores] = useState<ProfessorOpcao[]>([]);
  const [alunosDisponiveis, setAlunosDisponiveis] = useState<AlunoOpcao[]>([]);
  const [nomeTurma, setNomeTurma] = useState('');
  const [idProfessorSelecionado, setIdProfessorSelecionado] = useState<string>('');
  const [idAlunoSelecionado, setIdAlunoSelecionado] = useState<string>('');
  const [pesquisa, setPesquisa] = useState('');
  const [turmaExpandidaId, setTurmaExpandidaId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [erroModal, setErroModal] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isMatricularModalOpen, setIsMatricularModalOpen] = useState(false);
  const [turmaSelecionada, setTurmaSelecionada] = useState<TurmaCompleta | null>(null);
  const [isConfirmAddOpen, setIsConfirmAddOpen] = useState(false);
  const [isConfirmEditOpen, setIsConfirmEditOpen] = useState(false);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isConfirmMatricularOpen, setIsConfirmMatricularOpen] = useState(false);
  const [ultimoHistoricoPdf, setUltimoHistoricoPdf] = useState<HistoricoTransferenciaSnapshot | null>(null);

  useEffect(() => {
    async function carregarDados() {
      try {
        setLoading(true);
        const [turmasRes, usuariosRes] = await Promise.all([
          Api.get('/turma'),
          Api.get('/usuario')
        ]);

        setTurmas(turmasRes.data);

        const listaProfessores = usuariosRes.data
          .filter((u: any) => u.papel === 'PROFESSOR' && u.ativo)
          .map((p: any) => ({
            idUsuario: p.idUsuario,
            nome: p.nome,
            ativo: p.ativo
          }));

        const listaAlunos = usuariosRes.data
          .filter((u: any) => u.papel === 'ALUNO' && u.ativo)
          .map((a: any) => ({
            idUsuario: a.idUsuario,
            nome: a.nome,
            email: a.email,
            idTurmaAtual: a.aluno?.idTurma ?? null
          }));

        setProfessores(listaProfessores);
        setAlunosDisponiveis(listaAlunos);
      } catch (error) {
        console.error(error);
        setErro('Não foi possível carregar as turmas e dados de usuários.');
      } finally {
        setLoading(false);
      }
    }
    carregarDados();
  }, []);

  async function atualizarTurmas() {
    try {
      const [turmasRes, usuariosRes] = await Promise.all([
        Api.get('/turma'),
        Api.get('/usuario')
      ]);
      setTurmas(turmasRes.data);

      const listaAlunos = usuariosRes.data
        .filter((u: any) => u.papel === 'ALUNO' && u.ativo)
        .map((a: any) => ({
          idUsuario: a.idUsuario,
          nome: a.nome,
          email: a.email,
          idTurmaAtual: a.aluno?.idTurma ?? null
        }));
      setAlunosDisponiveis(listaAlunos);
    } catch (error) {
      console.error(error);
    }
  }

  //Modais
  function abrirModalCriar() {
    setIdProfessorSelecionado('');
    setNomeTurma('');
    setErroModal('');
    setSucesso('');
    setIsAddModalOpen(true);
  }
  function abrirModalEditar(turma: TurmaCompleta) {
    setTurmaSelecionada(turma);
    setIdProfessorSelecionado(turma.idProfessor.toString());
    setNomeTurma(turma.nome);
    setErroModal('');
    setSucesso('');
    setIsEditModalOpen(true);
  }
  function abrirModalMatricularAluno(turma: TurmaCompleta) {
    setTurmaSelecionada(turma);
    setIdAlunoSelecionado('');
    setErro('');
    setSucesso('');
    setIsMatricularModalOpen(true);
  }
  function prepararDeletar(turma: TurmaCompleta) {
    setTurmaSelecionada(turma);
    setErro('');
    setSucesso('');
    setIsConfirmDeleteOpen(true);
  }
  function fecharModais() {
    setIsAddModalOpen(false);
    setIsEditModalOpen(false);
    setIsConfirmDeleteOpen(false);
    setIsMatricularModalOpen(false);
    setIsConfirmMatricularOpen(false);
    setErroModal('');
  }
  function prepararCriar() {
    if (!idProfessorSelecionado) {
      setErroModal('Selecione um professor responsável para a turma.');
      return;
    }
    setErroModal('');
    setIsConfirmAddOpen(true);
  }
  function prepararEditar() {
    if (!idProfessorSelecionado) {
      setErroModal('Selecione um professor responsável.');
      return;
    }
    setErroModal('');
    setIsConfirmEditOpen(true);
  }
  function prepararMatricular() {
    if (!idAlunoSelecionado) {
      setErroModal('Selecione um aluno para vincular a esta turma.');
      return;
    }
    setErroModal('');
    setIsConfirmMatricularOpen(true);
  }

  //POST Turma
  async function executarCriarTurma() {
    setIsConfirmAddOpen(false);
    setSalvando(true);
    setErroModal('');

    try {
      await Api.post('/turma', {
        nome: nomeTurma,
        idProfessor: Number(idProfessorSelecionado)
      });

      setSucesso('Turma criada com sucesso!');
      await atualizarTurmas();
      setIsAddModalOpen(false);
    } catch (error) {
      if (error instanceof AxiosError) {
        setErroModal(error.response?.data?.message || 'Erro ao criar turma.');
      } else {
        setErroModal('Erro inesperado.');
      }
    } finally {
      setSalvando(false);
    }
  }

  //PUT Turma
  async function executarEditarTurma() {
    if (!turmaSelecionada) return;
    setIsConfirmEditOpen(false);
    setSalvando(true);
    setErroModal('');

    try {
      await Api.put(`/turma/${turmaSelecionada.idTurma}`, {
        nome: nomeTurma,
        idProfessor: Number(idProfessorSelecionado)
      });

      setSucesso('Professor responsável atualizado com sucesso!');
      await atualizarTurmas();
      setIsEditModalOpen(false);
    } catch (error) {
      if (error instanceof AxiosError) {
        setErroModal(error.response?.data?.message || 'Erro ao atualizar turma.');
      } else {
        setErroModal('Erro inesperado.');
      }
    } finally {
      setSalvando(false);
    }
  }

  //POST Turma(matricular)
  async function executarMatricularAluno() {
    if (!turmaSelecionada || !idAlunoSelecionado) return;
    setIsConfirmMatricularOpen(false);
    setSalvando(true);
    setErroModal('');
    setErro('');
    setSucesso('');
    setUltimoHistoricoPdf(null);

    try {
      const response = await Api.post(`/turma/${turmaSelecionada.idTurma}/matricular`, {
        idAluno: Number(idAlunoSelecionado)
      });

      if (response.data?.historicoTransferencia) {
        const snapshot: HistoricoTransferenciaSnapshot = response.data.historicoTransferencia;
        setUltimoHistoricoPdf(snapshot);
        gerarPdfHistoricoTransferencia(snapshot);
        setSucesso('Aluno transferido! Histórico da turma anterior zerado e PDF gerado com sucesso.');
      } else {
        setSucesso('Aluno vinculado à turma com sucesso!');
      }

      await atualizarTurmas();
      setIsMatricularModalOpen(false);
    } catch (error) {
      if (error instanceof AxiosError) {
        setErroModal(error.response?.data?.message || 'Erro ao vincular aluno.');
      } else {
        setErroModal('Erro inesperado ao vincular aluno.');
      }
    } finally {
      setSalvando(false);
    }
  }

  //DELETE Turma
  async function executarDeletarTurma() {
    if (!turmaSelecionada) return;
    setIsConfirmDeleteOpen(false);
    setSalvando(true);
    setErro('');

    try {
      await Api.delete(`/turma/${turmaSelecionada.idTurma}`);
      setSucesso('Turma excluída permanentemente!');
      await atualizarTurmas();
    } catch (error) {
      if (error instanceof AxiosError) {
        setErro(error.response?.data?.message || 'Erro ao excluir turma.');
      } else {
        setErro('Erro inesperado.');
      }
    } finally {
      setSalvando(false);
    }
  }

  //Filtragem dinâmica
  const alunoSelecionadoObj = alunosDisponiveis.find(
    a => a.idUsuario.toString() === idAlunoSelecionado
  );

  const turmasFiltradas = turmas.filter(t => {
    const termo = pesquisa.toLowerCase();

    const bateId = t.idTurma.toString().includes(termo);
    const bateNomeTurma = t.nome ? t.nome.toLowerCase().includes(termo) : false;
    const bateProfessor = t.professor?.usuario?.nome ? t.professor.usuario.nome.toLowerCase().includes(termo) : false;
    const bateAluno = t.alunos?.some(a => a.usuario.nome.toLowerCase().includes(termo)) || false;

    return bateId || bateNomeTurma || bateProfessor || bateAluno;
  });

  const isTransferenciaDeOutraTurma =
    alunoSelecionadoObj?.idTurmaAtual != null &&
    alunoSelecionadoObj.idTurmaAtual !== turmaSelecionada?.idTurma;

  return {
    turmasFiltradas,
    professores,
    alunosDisponiveis,
    idProfessorSelecionado,
    setIdProfessorSelecionado,
    idAlunoSelecionado,
    setIdAlunoSelecionado,
    alunoSelecionadoObj,
    pesquisa,
    setPesquisa,
    turmaExpandidaId,
    setTurmaExpandidaId,
    loading,
    salvando,
    erro,
    erroModal,
    sucesso,
    isAddModalOpen,
    setIsAddModalOpen,
    isEditModalOpen,
    setIsEditModalOpen,
    isMatricularModalOpen,
    setIsMatricularModalOpen,
    isConfirmAddOpen,
    setIsConfirmAddOpen,
    isConfirmEditOpen,
    setIsConfirmEditOpen,
    isConfirmDeleteOpen,
    setIsConfirmDeleteOpen,
    fecharModais,
    isConfirmMatricularOpen,
    setIsConfirmMatricularOpen,
    turmaSelecionada,
    abrirModalCriar,
    abrirModalEditar,
    abrirModalMatricularAluno,
    prepararDeletar,
    prepararCriar,
    prepararEditar,
    prepararMatricular,
    executarCriarTurma,
    executarEditarTurma,
    executarMatricularAluno,
    executarDeletarTurma,
    nomeTurma,
    setNomeTurma,
    ultimoHistoricoPdf,
    isTransferenciaDeOutraTurma
  };
}