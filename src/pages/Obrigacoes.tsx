// ============================================================
// Obrigações — Fluxo Calendário Configurações
// ============================================================

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus, Search, X, Check, Trash2, Edit2, Edit3, AlertTriangle, HelpCircle,
  Calendar, ChevronLeft, ChevronRight, Filter, ChevronUp, ChevronDown,
  Clock, User, CheckSquare, Square, Circle, GripVertical, DollarSign, Paperclip,
  Settings, Tag, FileText, Zap, RefreshCw, RefreshCcw, Users, Layout, List, Save, Link as LinkIcon, Download, Globe, CheckCircle, ArrowRight, Library, Layers, History as HistoryIcon, Info, ShieldCheck, AlertCircle, FileCheck, Upload, Eye, EyeOff, Flag, ArrowUpRight, Lock, Copy, CreditCard, MessageCircle, ClipboardList
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  collection, query, where, limit, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp, getDocs, writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, auth, functions, storage } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { seedObrigacoesPadrao } from '../services/seedObrigacoes';
import { seedProcessosPadrao } from '../services/seedProcessos';
import { sendNotification } from '../services/notificationService';
import EnviarParaPortalModal from '../components/EnviarParaPortalModal';
import VinculosModeloDrawer from '../components/VinculosModeloDrawer';
import {
  Obrigacao, ObrigacaoStatus, ObrigacaoPrioridade, ObrigacaoRecorrencia,
  ChecklistItem, TagObrigacao, ModeloObrigacao as ModeloObrigacaoType, Cliente, Funcionario, Page, Departamento,
  TipoObrigacao, RegraExecucao, AjusteFDS, RegraDiaNaoUtil, ConfigVencimento, GrupoObrigacoes, VinculoObrigacao,
} from '../types';
import { gerarBibliotecaObrigacoesPDF, gerarProtocoloEntregaPDF, gerarRelatorioObrigacoesPDF } from '../services/pdfProtocoloService';
import { cleanupRecurringDuplicateObrigacoes } from '../services/ObrigacaoAutomationService';
import ImportarCadastroObrigacoesModal from '../components/ImportarCadastroObrigacoesModal';
import PageHelp from '../components/PageHelp';
import StandardMonthCalendar from '../components/StandardMonthCalendar';
import RoboObrigacoesView from '../components/RoboObrigacoesView';
import {
  ModoFiltroPeriodoObrigacao,
  lerModoFiltroPeriodoObrigacao,
  salvarModoFiltroPeriodoObrigacao,
  obrigacaoPertenceAoMes,
} from '../utils/obrigacaoPeriodo';

function removeUndefinedFields<T extends Record<string, any>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined)
  ) as Partial<T>;
}

function normalizarTexto(valor: string | undefined) {
  return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function getProtocolErrorMessage(error: unknown) {
  const code = (error as { code?: string } | undefined)?.code;

  if (code === 'storage/unauthorized' || code === 'permission-denied') {
    return 'Sem permissão para enviar ou salvar este protocolo. Entre novamente e tente outra vez.';
  }
  if (code === 'storage/unauthenticated') {
    return 'Sua sessão expirou. Entre novamente para concluir o protocolo.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'O espaço de arquivos do sistema atingiu o limite. Tente novamente mais tarde.';
  }

  return 'Não foi possível processar o protocolo. Tente novamente.';
}

function addMonthsToCompetencia(competencia: string | undefined, months = 1) {
  if (!competencia || !/^\d{4}-\d{2}$/.test(competencia)) return null;
  const [year, month] = competencia.split('-').map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatCompetenciaLabel(competencia: string | null | undefined) {
  if (!competencia || !/^\d{4}-\d{2}$/.test(competencia)) return '—';
  const [year, month] = competencia.split('-').map(Number);
  const raw = new Date(year, month - 1, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '—';
}

function formatCompetenciaMesAno(competencia: string | null | undefined) {
  if (!competencia) return '--';
  const match = competencia.match(/^(\d{4})-(\d{2})/);
  if (match) return `${match[2]}/${match[1]}`;
  const altMatch = competencia.match(/^(\d{2})\/(\d{4})$/);
  if (altMatch) return competencia;
  return competencia;
}

function isTipoDocumentoSemValorTributo(tipoDocumento: string | undefined) {
  return ['recibo', 'declaracao', 'folha', 'certidao'].includes((tipoDocumento || '').toLowerCase());
}

function isObrigacaoSemPagamento(obrigacao: any): boolean {
  const tipoDoc = (obrigacao?.tipoDocumento || '').toLowerCase();
  const tipoObr = (obrigacao?.tipoObrigacao || '').toLowerCase();
  const titulo = (obrigacao?.titulo || '').toLowerCase();

  return (
    isTipoDocumentoSemValorTributo(tipoDoc) ||
    tipoObr === 'entrega' ||
    tipoObr === 'certidão' ||
    tipoObr === 'certidao' ||
    obrigacao?.geraGuiaPagamento === false ||
    titulo.includes('declara') ||
    titulo.includes('certidao') ||
    titulo.includes('certidão') ||
    titulo.includes('recibo') ||
    /\bcnd\b|\bcrf\b/.test(titulo)
  );
}

function getDataCienciaCliente(obrigacao: any): string | null {
  if (obrigacao?.lidoEm) return String(obrigacao.lidoEm);

  if (Array.isArray(obrigacao?.historico)) {
    const evento = [...obrigacao.historico]
      .reverse()
      .find((item: any) =>
        item?.tipo === 'ciencia_portal' ||
        (typeof item?.texto === 'string' && item.texto.toLowerCase().includes('visualizado pelo cliente'))
      );
    if (evento?.data) return String(evento.data);
  }

  if (isObrigacaoSemPagamento(obrigacao) && obrigacao?.pagoPeloCliente) {
    return obrigacao?.dataPagamentoCliente ? String(obrigacao.dataPagamentoCliente) : 'confirmado';
  }

  return null;
}

function getSolicitacaoAtualizacaoGuiaPendente(obrigacao: Obrigacao) {
  if (obrigacao.pagoPeloCliente) return null;
  if (obrigacao.solicitacaoAtualizacaoGuia?.status === 'pendente') {
    return obrigacao.solicitacaoAtualizacaoGuia;
  }
  if (obrigacao.solicitacaoAtualizacaoGuia?.status === 'atendida') {
    return null;
  }
  const historico = Array.isArray(obrigacao.historico) ? obrigacao.historico : [];
  for (let i = historico.length - 1; i >= 0; i -= 1) {
    const ev = historico[i];
    if (ev?.tipo === 'reemissao_guia' || (typeof ev?.texto === 'string' && ev.texto.includes('Reemissão com multa/juros'))) {
      return null;
    }
    if (ev?.tipo === 'solicitacao_atualizacao_guia') {
      return {
        status: 'pendente' as const,
        solicitadoEm: String(ev.data || ''),
        solicitadoPor: ev.autor ? String(ev.autor) : undefined,
        novaDataPagamento: ev.novaDataPagamento ? String(ev.novaDataPagamento) : undefined,
        observacao: ev.observacao ? String(ev.observacao) : undefined,
      };
    }
  }
  return null;
}

function obrigacaoTemAnexo(t: Obrigacao) {
  const anyT = t as any;
  return Boolean(
    anyT.comprovanteUrl ||
    anyT.comprovantePath ||
    anyT.linkDocumento ||
    anyT.documentoUrl ||
    anyT.arquivoUrl ||
    (Array.isArray(anyT.anexos) && anyT.anexos.length > 0) ||
    (Array.isArray(anyT.arquivos) && anyT.arquivos.length > 0) ||
    (Array.isArray(anyT.documentos) && anyT.documentos.length > 0)
  );
}

function getCompetenciaPreGeracaoFrontend(referencia = new Date(), antecedenciaDias = 10) {
  const hoje = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());
  const inicioProximoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
  const diffMs = inicioProximoMes.getTime() - hoje.getTime();
  const diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return diasRestantes <= antecedenciaDias
    ? `${inicioProximoMes.getFullYear()}-${String(inicioProximoMes.getMonth() + 1).padStart(2, '0')}`
    : null;
}

function getMaiorCompetenciaObrigacoesPorVinculo(obrigacoes: Obrigacao[], vinculoId?: string | null) {
  if (!vinculoId) return null;

  let maior: string | null = null;
  for (const obrigacao of obrigacoes) {
    if (obrigacao.vinculoId !== vinculoId || !obrigacao.mesCompetencia) continue;
    if (!maior || obrigacao.mesCompetencia > maior) {
      maior = obrigacao.mesCompetencia;
    }
  }

  return maior;
}

// ── Paleta de cores para Tags ────────────────────────────────
export const TAG_CORES: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  blue: { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-500' },
  violet: { bg: 'bg-violet-100', text: 'text-violet-700', border: 'border-violet-200', dot: 'bg-violet-500' },
  indigo: { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-500' },
  amber: { bg: 'bg-amber-100', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
  rose: { bg: 'bg-rose-100', text: 'text-rose-700', border: 'border-rose-200', dot: 'bg-rose-500' },
  slate: { bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-200', dot: 'bg-slate-400' },
  orange: { bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-200', dot: 'bg-orange-500' },
  sky: { bg: 'bg-sky-100', text: 'text-sky-700', border: 'border-sky-200', dot: 'bg-sky-500' },
};

// ── Dicionário de Obrigações Pré-configuradas ────────────────
const OBRIGACOES_PADRAO = [
  // Mensais
  { titulo: 'FGTS Digital', apelido: 'FGTS', diaVenc: 20, tipo: 'mensal' as const, tipoObrigacao: 'Pagamento', regimes: ['Simples Nacional', 'Lucro Presumido', 'Lucro Real'], atividades: ['Comércio', 'Serviço', 'Indústria', 'Misto'], prioridade: 'alta' as ObrigacaoPrioridade, descricao: 'Guia de recolhimento do FGTS dos colaboradores.', checklist: [{ id: '1', texto: 'Conferir horas e rescisões', concluido: false }, { id: '2', texto: 'Gerar guia FGTS Digital', concluido: false }, { id: '3', texto: 'Enviar comprovante ao cliente', concluido: false }] },
  { titulo: 'DAS-MEI', apelido: 'MEI', diaVenc: 20, tipo: 'mensal' as const, tipoObrigacao: 'Pagamento', regimes: ['MEI'], atividades: ['Comércio', 'Serviço', 'Indústria', 'Misto'], prioridade: 'alta' as ObrigacaoPrioridade, descricao: 'Pagamento do imposto mensal fixo do MEI.', checklist: [{ id: '1', texto: 'Acessar Portal do Empreendedor', concluido: false }, { id: '2', texto: 'Gerar DAS', concluido: false }, { id: '3', texto: 'Confirmar pagamento', concluido: false }] },
  { titulo: 'PGDAS — Guia DAS', apelido: 'DAS', diaVenc: 20, tipo: 'mensal' as const, tipoObrigacao: 'Pagamento', regimes: ['Simples Nacional'], atividades: ['Comércio', 'Serviço', 'Indústria', 'Misto'], prioridade: 'alta' as ObrigacaoPrioridade, descricao: 'Apuração do faturamento e geração da guia DAS.', checklist: [{ id: '1', texto: 'Conferir notas fiscais emitidas', concluido: false }, { id: '2', texto: 'Apurar no PGDAS-D', concluido: false }, { id: '3', texto: 'Gerar e enviar guia DAS', concluido: false }] },
  { titulo: 'DCTFWeb', apelido: 'DCTF', diaVenc: 15, tipo: 'mensal' as const, tipoObrigacao: 'Entrega', regimes: ['Lucro Presumido', 'Lucro Real'], atividades: ['Comércio', 'Serviço', 'Indústria', 'Misto'], prioridade: 'alta' as ObrigacaoPrioridade, descricao: 'Declaração de Débitos e Créditos Tributários Federais.', checklist: [{ id: '1', texto: 'Consolidar folha de pagamento', concluido: false }, { id: '2', texto: 'Transmitir DCTFWeb', concluido: false }] },
  { titulo: 'PIS/COFINS', apelido: 'P/C', diaVenc: 25, tipo: 'mensal' as const, tipoObrigacao: 'Pagamento', regimes: ['Lucro Presumido', 'Lucro Real'], atividades: ['Comércio', 'Serviço', 'Indústria', 'Misto'], prioridade: 'media' as ObrigacaoPrioridade, descricao: 'Apuração das contribuições federais sobre a receita.', checklist: [{ id: '1', texto: 'Calcular base PIS/COFINS', concluido: false }, { id: '2', texto: 'Gerar DARF', concluido: false }] },
  { titulo: 'ISSQN', apelido: 'ISS', diaVenc: 10, tipo: 'mensal' as const, tipoObrigacao: 'Pagamento', regimes: ['Simples Nacional', 'Lucro Presumido', 'Lucro Real'], atividades: ['Serviço', 'Misto'], prioridade: 'media' as ObrigacaoPrioridade, descricao: 'ISS — verificar data da prefeitura local.', checklist: [{ id: '1', texto: 'Conferir notas de serviço', concluido: false }, { id: '2', texto: 'Calcular ISS', concluido: false }, { id: '3', texto: 'Enviar guia ao cliente', concluido: false }] },
  { titulo: 'ICMS (Apuração)', apelido: 'ICMS', diaVenc: 9, tipo: 'mensal' as const, tipoObrigacao: 'Pagamento', regimes: ['Simples Nacional', 'Lucro Presumido', 'Lucro Real'], atividades: ['Comércio', 'Indústria', 'Misto'], prioridade: 'media' as ObrigacaoPrioridade, descricao: 'Apuração de ICMS — verificar prazo do estado.', checklist: [{ id: '1', texto: 'Importar XMLs de entrada/saída', concluido: false }, { id: '2', texto: 'Conferir substituição tributária', concluido: false }, { id: '3', texto: 'Gerar guia ICMS', concluido: false }] },

];

// ── Constantes ───────────────────────────────────────────────
type ViewMode = 'fluxo' | 'configuracoes' | 'matriz' | 'robo';

export function useDepartamentosData() {
  const { currentUser, userData } = useAuth();
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);

  useEffect(() => {
    if (!currentUser?.uid) return;
    const effectiveId = userData?.officeId || currentUser.uid;

    return onSnapshot(query(collection(db, 'departamentos'), where('userId', '==', effectiveId)), snap => {
      setDepartamentos(snap.docs.map(d => ({ id: d.id, ...d.data() } as Departamento)));
    });
  }, [currentUser?.uid, userData?.officeId]);

  return departamentos;
}

const COLUNAS: { id: ObrigacaoStatus; label: string; cor: string; bg: string; border: string; dot: string }[] = [
  { id: 'pendente', label: 'Pendente', cor: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-300', dot: 'bg-slate-400' },
  { id: 'em_andamento', label: 'Em andamento', cor: 'text-blue-700', bg: 'bg-blue-100', border: 'border-blue-300', dot: 'bg-blue-500' },
  { id: 'aguardando_cliente', label: 'Aguardando cliente', cor: 'text-amber-700', bg: 'bg-amber-100', border: 'border-amber-300', dot: 'bg-amber-500' },
  { id: 'concluido', label: 'Concluído', cor: 'text-blue-800', bg: 'bg-blue-100', border: 'border-blue-300', dot: 'bg-blue-600' },
];

const PRIORIDADES = [
  { id: 'baixa', label: 'Baixa', cor: 'bg-slate-50 text-slate-600 border-slate-100', dot: 'bg-slate-400' },
  { id: 'media', label: 'Média', cor: 'bg-blue-50 text-blue-600 border-blue-100', dot: 'bg-blue-500' },
  { id: 'alta', label: 'Alta', cor: 'bg-amber-50 text-amber-600 border-amber-100', dot: 'bg-amber-500' },
  { id: 'critico', label: 'Crítico', cor: 'bg-rose-50 text-rose-600 border-rose-100', dot: 'bg-rose-500' },
];

const RECORRENCIAS = [
  { id: 'nenhuma', label: 'Única / Eventual' },
  { id: 'decendial', label: 'Decendial' },
  { id: 'quinzenal', label: 'Quinzenal' },
  { id: 'mensal', label: 'Mensal' },
  { id: 'bimestral', label: 'Bimestral' },
  { id: 'trimestral', label: 'Trimestral' },
  { id: 'quadrimestral', label: 'Quadrimestral' },
  { id: 'semestral', label: 'Semestral' },
  { id: 'anual', label: 'Anual' },
] as const;

const TIPOS_OBRIGACAO_OPCOES: { id: TipoObrigacao; label: string }[] = [
  { id: 'Pagamento', label: 'Pagamento' },
  { id: 'Cadastral', label: 'Cadastral' },
  { id: 'Declaração', label: 'Declaração' },
];

const REGRAS_DIA_NAO_UTIL: { id: RegraDiaNaoUtil; label: string }[] = [
  { id: 'corridos_nao_altera', label: 'Dias Corridos - Não Altera' },
  { id: 'corridos_antecipa', label: 'Dias Corridos - Antecipa' },
  { id: 'corridos_atrasa', label: 'Dias Corridos - Atrasa' },
  { id: 'dias_uteis', label: 'Dias Úteis' },
];

const REGIMES_FILTER = ['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real'];
const ATIVIDADES_FILTER = ['Comércio', 'Serviço', 'Indústria', 'Misto'];

// ── Feriados e Inteligência de Datas ───────────────────────────
const FERIADOS_2026 = [
  '2026-01-01', '2026-02-16', '2026-02-17', '2026-04-03', '2026-04-21',
  '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02',
  '2026-11-15', '2026-12-25'
];

let feriadosDinamicos: string[] = JSON.parse(localStorage.getItem('feriados_cache') || '[]');

const fetchFeriadosNacionais = async () => {
  try {
    const ano = new Date().getFullYear();
    const res = await fetch(`https://brasilapi.com.br/api/feriados/v1/${ano}`);
    if (res.ok) {
      const data = await res.json();
      feriadosDinamicos = data.map((f: any) => f.date);
      localStorage.setItem('feriados_cache', JSON.stringify(feriadosDinamicos));
    }
  } catch (e) {
    console.warn('Usando feriados de fallback:', e);
    feriadosDinamicos = FERIADOS_2026;
  }
};

// Dispara busca inicial
fetchFeriadosNacionais();

const isFeriadoOuFDS = (date: Date, sabadoUtil?: boolean) => {
  const ds = date.getDay();
  if (ds === 0) return true;
  if (ds === 6 && !sabadoUtil) return true;
  const iso = date.toISOString().split('T')[0];
  const lista = feriadosDinamicos.length > 0 ? feriadosDinamicos : FERIADOS_2026;
  return lista.includes(iso);
};

// Função oficial de Inteligência de Datas (Sugerida pelo usuário)
function ajustarDataFDS(data: Date, ajuste: AjusteFDS, sabadoUtil?: boolean) {
  let dataAjustada = new Date(data);
  // Garante que a data está no fuso local para evitar saltos de dia no ISO
  dataAjustada.setHours(12, 0, 0, 0);

  if (ajuste === 'antecipar') {
    while (isFeriadoOuFDS(dataAjustada, sabadoUtil)) {
      dataAjustada.setDate(dataAjustada.getDate() - 1);
    }
  } else if (ajuste === 'postergar') {
    while (isFeriadoOuFDS(dataAjustada, sabadoUtil)) {
      dataAjustada.setDate(dataAjustada.getDate() + 1);
    }
  }
  return dataAjustada;
}




// ── Mini Calendário para Filtro ───────────────────────────────
function MiniCalendarioFiltro({
  valorInicio,
  valorFim,
  onChange,
  obrigacoes,
  mesReferencia,
  onMesChange,
}: {
  valorInicio: string | null;
  valorFim: string | null;
  onChange: (ini: string | null, fim: string | null) => void;
  obrigacoes: Obrigacao[];
  mesReferencia?: string;
  onMesChange?: (mes: string) => void;
}) {
  const [mes, setMes] = useState(() => {
    const ref = valorInicio || (mesReferencia ? `${mesReferencia}-01` : new Date().toISOString().split('T')[0]);
    const [y, m] = ref.split('-').map(Number);
    return { year: y, month: m ? m - 1 : new Date().getMonth() };
  });

  useEffect(() => {
    if (valorInicio) return;

    const ref = mesReferencia ? `${mesReferencia}-01` : new Date().toISOString().split('T')[0];
    const [y, m] = ref.split('-').map(Number);
    setMes({ year: y, month: m ? m - 1 : new Date().getMonth() });
  }, [valorInicio, mesReferencia]);

  const [tipoSelecao, setTipoSelecao] = useState<'dia' | 'semana' | 'mes' | 'periodo'>('dia');

  const handleDateClick = (ds: string) => {
    const date = new Date(ds + 'T12:00:00');

    if (tipoSelecao === 'dia') {
      onChange(ds, null);
    } else if (tipoSelecao === 'semana') {
      const day = date.getDay();
      const diff = date.getDate() - day;
      const start = new Date(date.setDate(diff));
      const end = new Date(date.setDate(diff + 6));
      onChange(start.toISOString().split('T')[0], end.toISOString().split('T')[0]);
    } else if (tipoSelecao === 'mes') {
      const first = new Date(date.getFullYear(), date.getMonth(), 1);
      const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
      onChange(first.toISOString().split('T')[0], last.toISOString().split('T')[0]);
    } else {
      if (!valorInicio || valorFim) {
        onChange(ds, null);
      } else {
        if (ds < valorInicio) {
          onChange(ds, valorInicio);
        } else if (ds === valorInicio) {
          onChange(null, null);
        } else {
          onChange(valorInicio, ds);
        }
      }
    }
  };

  return (
    <div className="bg-white">
      <div className="flex bg-slate-100 p-1 rounded-lg mb-4 border border-slate-200">
        {[
          { id: 'dia', label: 'Dia' },
          { id: 'semana', label: 'Semana' },
          { id: 'mes', label: 'Mês' },
          { id: 'periodo', label: 'Período' },
        ].map(opt => (
          <button
            key={opt.id}
            onClick={() => {
              setTipoSelecao(opt.id as any);
              onChange(null, null);
            }}
            className={`flex-1 py-1.5 rounded-md text-[10px] font-bold transition-all ${tipoSelecao === opt.id ? 'bg-white text-blue-600 shadow-sm shadow-blue-100' : 'text-slate-500 hover:text-slate-700'}`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <StandardMonthCalendar
        year={mes.year}
        month={mes.month}
        compact
        showTodayButton={false}
        onMonthChange={(year, month) => {
          setMes({ year, month });
          onMesChange?.(`${year}-${String(month + 1).padStart(2, '0')}`);
        }}
        onDayClick={handleDateClick}
        selectedDate={valorInicio}
        rangeStart={valorInicio}
        rangeEnd={valorFim}
        getIndicators={date => obrigacoes.some(item => (item.dataVencimento === date || item.dataMeta === date) && item.status !== 'concluido')
          ? [{ id: 'pendente', color: 'bg-amber-500', label: 'Há obrigações pendentes' }]
          : []}
      />
    </div>
  );
}

// ── Matriz de Pendências (Mapa de Guerra) ──────────────────────
function MatrizView({
  obrigacoes,
  clientes,
  onSelectObrigacao,
  userData,
  modelos,
  funcionarios,
  filtroRapido,
  competenciaAtiva,
  modoPeriodo,
  onModoPeriodoChange,
  onMesChange,
}: {
  obrigacoes: Obrigacao[]; clientes: Cliente[]; onSelectObrigacao: (t: Obrigacao) => void;
  onAtivarCliente: (c: Cliente) => void; userData?: any; modelos: ModeloObrigacaoType[]; funcionarios: Funcionario[];
  filtroRapido?: string | null;
  competenciaAtiva?: string;
  modoPeriodo: ModoFiltroPeriodoObrigacao;
  onModoPeriodoChange?: (modo: ModoFiltroPeriodoObrigacao) => void;
  onMesChange?: (mes: string) => void;
}) {
  const departamentos = useDepartamentosData();
  const [mesMatriz, setMesMatriz] = useState(() => competenciaAtiva || new Date().toISOString().substring(0, 7));
  const [visao, setVisao] = useState<'empresa' | 'regra'>('empresa');
  const [filtroDept, setFiltroDept] = useState('');
  const [filtroResp, setFiltroResp] = useState('');

  useEffect(() => {
    if (competenciaAtiva && competenciaAtiva !== mesMatriz) {
      setMesMatriz(competenciaAtiva);
    }
  }, [competenciaAtiva, mesMatriz]);

  const obrigacoesMes = useMemo(() => {
    let ts = obrigacoes.filter(t => obrigacaoPertenceAoMes(t, mesMatriz, modoPeriodo));

    if (filtroDept) ts = ts.filter(t => (t.departamentoPrincipal || '').toLowerCase().trim() === filtroDept.toLowerCase().trim());
    if (filtroResp) ts = ts.filter(t => t.responsavelId === filtroResp);
    return ts;
  }, [obrigacoes, mesMatriz, modoPeriodo, filtroDept, filtroResp]);

  const colunas = useMemo(() =>
    Array.from(new Set(obrigacoesMes.map(t => t.apelido || t.titulo.substring(0, 3).toUpperCase()))).sort(),
    [obrigacoesMes]);

  const obrigacoesAgrupadas = useMemo(() => {
    const map = new Map<string, { label: string; dept: string; obrigacoes: Obrigacao[] }>();
    obrigacoesMes.forEach(t => {
      const key = t.apelido || t.titulo.substring(0, 4).toUpperCase();
      if (!map.has(key)) map.set(key, { label: t.titulo, dept: t.departamentoPrincipal || '—', obrigacoes: [] });
      map.get(key)!.obrigacoes.push(t);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [obrigacoesMes]);

  const clientesComObrigacoes = useMemo(() =>
    clientes.filter(cliente => obrigacoesMes.some(t => t.clienteId === cliente.id)),
    [clientes, obrigacoesMes],
  );

  const resumoMatriz = useMemo(() => {
    const concluidas = obrigacoesMes.filter(t => t.status === 'concluido').length;
    const atrasadas = obrigacoesMes.filter(t => isForaVenc(t)).length;
    const abertas = obrigacoesMes.length - concluidas;
    return {
      obrigacoes: obrigacoesMes.length,
      clientes: clientesComObrigacoes.length,
      regras: obrigacoesAgrupadas.length,
      concluidas,
      atrasadas,
      abertas,
    };
  }, [clientesComObrigacoes.length, obrigacoesAgrupadas.length, obrigacoesMes]);

  const getStatusInfo = (t: Obrigacao) => {
    if (t.status === 'concluido') return { label: 'Concluído', color: 'bg-emerald-500', text: 'text-emerald-700', bg: 'bg-emerald-50' };
    if (isForaVenc(t)) return { label: 'Atrasado', color: 'bg-rose-500', text: 'text-rose-700', bg: 'bg-rose-50' };
    if (t.status === 'em_andamento' || t.status === 'aguardando_cliente') return { label: 'Em Andamento', color: 'bg-amber-500', text: 'text-amber-700', bg: 'bg-amber-50' };
    return { label: 'Pendente', color: 'bg-slate-300', text: 'text-slate-500', bg: 'bg-slate-50' };
  };

  return (
    <div className="space-y-4">
      {/* Header Estilizado */}
      {/* header estilizado */}
      <div className="bg-white border border-slate-200 p-5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button onClick={() => setVisao('empresa')} className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${visao === 'empresa' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Por Empresa</button>
            <button onClick={() => setVisao('regra')} className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${visao === 'regra' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Por Regra</button>
          </div>

          <div className="h-6 w-px bg-slate-200 hidden md:block" />

          <select value={filtroDept} onChange={e => setFiltroDept(e.target.value)} className="text-xs font-bold border-slate-200 rounded-lg py-2 focus:ring-blue-50 focus:border-blue-400">
            <option value="">Departamento</option>
            {departamentos.map(d => <option key={d.id} value={d.nome}>{d.nome}</option>)}
          </select>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {onModoPeriodoChange && (
            <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => onModoPeriodoChange('vencimento')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${modoPeriodo === 'vencimento' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Por vencimento
              </button>
              <button
                type="button"
                onClick={() => onModoPeriodoChange('competencia')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${modoPeriodo === 'competencia' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Por competência
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
            <span className="text-[10px] font-bold text-slate-400 ">{modoPeriodo === 'competencia' ? 'Competência:' : 'Vencimento:'}</span>
            <input
              type="month"
              value={mesMatriz}
              onChange={e => {
                setMesMatriz(e.target.value);
                onMesChange?.(e.target.value);
              }}
              className="bg-transparent border-none p-0 text-xs font-bold text-slate-700 outline-none cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm xl:col-span-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Leitura da Matriz</p>
          <p className="mt-1 text-sm font-bold text-slate-900">{mesMatriz}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {modoPeriodo === 'competencia'
              ? 'A matriz cruza todas as obrigações da competência selecionada, mesmo com vencimento em outro mês.'
              : 'A matriz cruza apenas obrigações já geradas no mês de vencimento selecionado.'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Obrigações</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{resumoMatriz.obrigacoes}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Clientes</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{resumoMatriz.clientes}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Regras</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{resumoMatriz.regras}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Atrasadas</p>
          <p className="mt-1 text-2xl font-bold text-rose-600">{resumoMatriz.atrasadas}</p>
        </div>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-6 px-2 py-1">
        {[
          { color: 'text-emerald-500', label: 'Concluído' },
          { color: 'text-rose-500', label: 'Atrasado' },
          { color: 'text-amber-500', label: 'Em Andamento' },
          { color: 'text-slate-300', label: 'Pendente' },
        ].map(item => (
          <div key={item.label} className="flex items-center gap-1.5 group cursor-default">
            <div className={`w-1 h-3 rounded-full ${item.color.replace('text-', 'bg-')}`} />
            <span className="text-[10px] font-bold text-slate-500 group-hover:text-slate-900 transition-colors">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Tabela Mapa de Guerra */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto custom-scrollbar">
          {obrigacoesMes.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-300">
                <Layers size={26} />
              </div>
              <p className="text-sm font-bold text-slate-700">Nenhuma obrigação gerada para {mesMatriz}</p>
              <p className="mt-1 text-xs font-medium text-slate-400">Salve vínculos ou processe a competência para preencher a matriz.</p>
            </div>
          ) : visao === 'empresa' ? (
            <table className="min-w-full text-left border-collapse table-fixed">
              <thead className="sticky top-0 z-30">
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-6 py-4 text-[10px] font-bold text-slate-500 sticky left-0 bg-slate-50 z-40 w-80 border-r border-slate-200 shadow-[2px_0_5px_rgba(0,0,0,0.02)]">Empresa / Cliente</th>
                  {colunas.map(col => (
                    <th
                      key={col}
                      title={col}
                      className="h-32 w-12 min-w-12 px-1 py-2 text-[10px] font-bold text-slate-600 text-center align-bottom bg-slate-50"
                    >
                      <div className="mx-auto flex h-28 w-8 items-center justify-end rounded-md border border-slate-200 bg-white px-1 py-2 shadow-sm">
                        <span className="matrix-vertical-header">{col}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 italic">
                {clientesComObrigacoes.map(cliente => (
                  <tr key={cliente.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 sticky left-0 bg-white z-20 border-r border-slate-200 shadow-[2px_0_5px_rgba(0,0,0,0.02)]">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-slate-800 not-italic leading-tight">{cliente.nome_empresa}</span>
                        <span className="text-[10px] text-slate-400 font-medium not-italic">{cliente.regime_tributario}</span>
                      </div>
                    </td>
                    {colunas.map(col => {
                      const t = obrigacoesMes.find(x => x.clienteId === cliente.id && (x.apelido === col || x.titulo.substring(0, 3).toUpperCase() === col));
                      if (!t) return <td key={col} className="px-4 py-4 text-center text-slate-100 opacity-20">—</td>;

                      const info = getStatusInfo(t);
                      return (
                        <td key={col} className="px-1 py-3">
                          <motion.div
                            whileHover={{ scale: 1.05 }}
                            onClick={() => onSelectObrigacao(t)}
                            className={`group relative mx-auto h-8 w-8 rounded-lg cursor-pointer transition-all border-2 border-transparent flex flex-col items-center justify-center gap-0.5 ${info.bg} hover:border-slate-300`}
                          >

                            {/* Tooltip Hover */}
                            <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] px-3 py-2 rounded-lg shadow-xl z-50 whitespace-nowrap transition-all transition-transform translate-y-2 group-hover:translate-y-0">
                              <p className="font-bold">{t.titulo}</p>
                              <p className="text-slate-400">Vencimento: {formatDate(t.dataVencimento)}</p>
                              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 rotate-45" />
                            </div>
                          </motion.div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-6 py-4 text-[10px] font-bold text-slate-500 bg-slate-50">Regra / Origem</th>
                  <th className="px-4 py-4 text-[10px] font-bold text-slate-500 text-center">Total</th>
                  <th className="px-4 py-4 text-[10px] font-bold text-emerald-600 text-center">Concluído</th>
                  <th className="px-4 py-4 text-[10px] font-bold text-rose-600 text-center">Atrasado</th>
                  <th className="px-4 py-4 text-[10px] font-bold text-amber-600 text-center">Em Aberto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {obrigacoesAgrupadas.map(([key, info]) => {
                  const total = info.obrigacoes.length;
                  const concluidas = info.obrigacoes.filter(t => t.status === 'concluido').length;
                  const atrasadas = info.obrigacoes.filter(t => isForaVenc(t)).length;
                  const pendentes = total - concluidas;
                  const perc = (concluidas / total) * 100;

                  return (
                    <tr key={key} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getDeptoStylesV3(info.dept).bg} ${getDeptoStylesV3(info.dept).text} border ${getDeptoStylesV3(info.dept).border} shadow-sm group-hover:scale-110 transition-transform`}>
                            <FileText size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-slate-800">{info.label}</p>
                              {info.obrigacoes.some(t => t.foiReemitida) && (
                                <span className="text-[8px] font-bold bg-amber-100/50 text-amber-700 px-2 py-0.5 rounded-full border border-amber-200 shadow-sm flex items-center gap-1 italic animate-pulse">
                                  REEMITIDAS
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 font-bold ">{info.dept}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className="text-sm font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-lg">{total}</span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <div className="flex flex-col items-center">
                          <span className="text-sm font-bold text-emerald-600">{concluidas}</span>
                          <div className="w-16 h-1 mt-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500" style={{ width: `${perc}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className={`text-sm font-bold ${atrasadas > 0 ? 'text-rose-600 bg-rose-50 px-3 py-1 rounded-lg' : 'text-slate-300'}`}>
                          {atrasadas}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className="text-sm font-bold text-amber-600">{pendentes}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Funções de Inteligência de Datas ───────────────────────────

function calcularVencimentoInteligente(config: ConfigVencimento, mesReferencia: string, excecoes?: Record<number, number>, sabadoUtil?: boolean): string {
  const [ano, mes] = mesReferencia.split('-').map(Number); // mesReferencia is YYYY-MM
  const diaBase = excecoes?.[mes] || config.diaBase || 20;
  const mesesOffset = Number.isFinite(config.mesesOffset as number) ? Number(config.mesesOffset) : null;

  const criarDataBase = (year: number, monthIndex: number, day: number) => {
    const ultimoDia = new Date(year, monthIndex + 1, 0).getDate();
    return new Date(year, monthIndex, Math.min(day, ultimoDia));
  };

  const ajustarDiaNaoUtil = (baseDate: Date) => {
    const regraDiaNaoUtil = config.regraDiaNaoUtil
      || (config.ajusteFDS === 'antecipar'
        ? 'corridos_antecipa'
        : config.ajusteFDS === 'postergar'
          ? 'corridos_atrasa'
          : 'corridos_nao_altera');

    if (regraDiaNaoUtil === 'corridos_nao_altera') {
      const dataSemAjuste = new Date(baseDate);
      dataSemAjuste.setHours(12, 0, 0, 0);
      return dataSemAjuste;
    }

    if (regraDiaNaoUtil === 'corridos_antecipa') {
      return ajustarDataFDS(baseDate, 'antecipar', sabadoUtil);
    }

    return ajustarDataFDS(baseDate, 'postergar', sabadoUtil);
  };

  if (mesesOffset !== null) {
    const dataBase = criarDataBase(ano, (mes - 1) + mesesOffset, diaBase);
    return ajustarDiaNaoUtil(dataBase).toISOString().split('T')[0];
  }

  // Regra de mês: atual ou subsequente
  let mesAlvo = mes - 1; // 0-indexed
  if (config.regra === 'mes_subsequente') mesAlvo = mes;
  else if (config.regra === 'segundo_mes_subsequente') mesAlvo = mes + 1;

  // Se for último dia do mês
  if (config.regra === 'ultimo_dia_mes_atual') {
    const dataFim = new Date(ano, mes, 0);
    return ajustarDiaNaoUtil(dataFim).toISOString().split('T')[0];
  }
  if (config.regra === 'ultimo_dia_mes_subsequente') {
    const dataFim = new Date(ano, mes + 1, 0);
    return ajustarDiaNaoUtil(dataFim).toISOString().split('T')[0];
  }

  const dateObj = criarDataBase(ano, mesAlvo, diaBase);
  return ajustarDiaNaoUtil(dateObj).toISOString().split('T')[0];
}

function calcularProximaData(
  dataISO: string,
  recorrencia: string,
  ajusteOuConfig: string | Partial<ConfigVencimento> = 'antecipar',
  sabadoUtil?: boolean,
): string {
  const [y, m, d] = dataISO.split('-').map(Number);
  let novaData = new Date(y, m - 1, d);

  if (recorrencia === 'decendial') novaData.setDate(novaData.getDate() + 10);
  else if (recorrencia === 'quinzenal') novaData.setDate(novaData.getDate() + 15);
  else if (recorrencia === 'mensal') novaData.setMonth(novaData.getMonth() + 1);
  else if (recorrencia === 'bimestral') novaData.setMonth(novaData.getMonth() + 2);
  else if (recorrencia === 'trimestral') novaData.setMonth(novaData.getMonth() + 3);
  else if (recorrencia === 'quadrimestral') novaData.setMonth(novaData.getMonth() + 4);
  else if (recorrencia === 'semestral') novaData.setMonth(novaData.getMonth() + 6);
  else if (recorrencia === 'anual') novaData.setFullYear(novaData.getFullYear() + 1);
  else return dataISO;

  const ajuste = typeof ajusteOuConfig === 'string'
    ? ajusteOuConfig
    : ajusteOuConfig.regraDiaNaoUtil === 'corridos_antecipa'
      ? 'antecipar'
      : ajusteOuConfig.regraDiaNaoUtil === 'corridos_nao_altera'
        ? 'manter'
        : 'postergar';

  novaData.setHours(12, 0, 0, 0);
  if (ajuste !== 'manter') {
    novaData = ajustarDataFDS(novaData, ajuste as AjusteFDS, sabadoUtil);
  }
  return novaData.toISOString().substring(0, 10);
}

function hoje() { return new Date().toISOString().split('T')[0]; }

function isVencida(d?: string) { return !!d && d < hoje(); }
function isVenceHoje(d?: string) { return d === hoje(); }
function formatDate(d?: string) {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}
function getPrioridade(id: ObrigacaoPrioridade) { return PRIORIDADES.find(p => p.id === id)!; }
function isForaMeta(t: Obrigacao) {
  return !!t.dataMeta && t.dataMeta < hoje() && t.status !== 'concluido' && !isVencida(t.dataVencimento);
}
function isForaVenc(t: Obrigacao) {
  return isVencida(t.dataVencimento) && t.status !== 'concluido';
}



const getDeptoStylesV3 = (depto?: string) => {
  const def = { bg: 'bg-slate-50', text: 'text-slate-600', dot: 'bg-slate-400', light: 'bg-slate-50', border: 'border-slate-100', solid: 'bg-slate-500', textSolid: 'text-white' };
  if (!depto) return def;
  const d = depto.toLowerCase();

  if (d.includes('fiscal'))
    return { bg: 'bg-blue-50', text: 'text-blue-600', dot: 'bg-blue-500', light: 'bg-blue-50', border: 'border-blue-100', solid: 'bg-blue-600', textSolid: 'text-white' };

  if (d.includes('pessoal') || d.includes('dp'))
    return { bg: 'bg-orange-50', text: 'text-orange-600', dot: 'bg-orange-500', light: 'bg-orange-50', border: 'border-orange-100', solid: 'bg-orange-500', textSolid: 'text-white' };

  if (d.includes('contábil') || d.includes('contabil'))
    return { bg: 'bg-emerald-50', text: 'text-emerald-600', dot: 'bg-emerald-500', light: 'bg-emerald-50', border: 'border-emerald-100', solid: 'bg-emerald-500', textSolid: 'text-white' };

  if (d.includes('legal') || d.includes('societário'))
    return { bg: 'bg-violet-50', text: 'text-violet-600', dot: 'bg-violet-500', light: 'bg-violet-50', border: 'border-violet-100', solid: 'bg-violet-500', textSolid: 'text-white' };

  return { bg: 'bg-slate-50', text: 'text-slate-700', dot: 'bg-slate-400', light: 'bg-slate-50', border: 'border-slate-200', solid: 'bg-slate-600', textSolid: 'text-white' };

  return def;
};

// ── Componente principal ─────────────────────────────────────

export default function ObrigacoesPage({
  initialAction,
  initialFilter,
  initialView,
  initialObrigacaoId,
  initialSelectedObrigacao,
  onClearInitial,
  onNavigate,
}: {
  initialAction?: string;
  initialFilter?: string;
  initialView?: ViewMode;
  initialObrigacaoId?: string;
  initialSelectedObrigacao?: Obrigacao;
  onClearInitial?: () => void;
  onNavigate?: (p: Page) => void;
}) {
  const { currentUser, userData, isModuloBloqueado } = useAuth();
  const effectiveUserId = userData?.officeId || currentUser?.uid;
  const isOfficeOwner = !!currentUser?.uid && currentUser.uid === effectiveUserId;
  const canDeleteGeneratedObrigacoes = userData?.role === 'admin' || isOfficeOwner;
  const [obrigacoes, setObrigacoes] = useState<Obrigacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFiltro, setStatusFiltro] = useState<ObrigacaoStatus | 'todos'>('todos');
  const [prioridadeFiltro, setPrioridadeFiltro] = useState<ObrigacaoPrioridade | 'todos'>('todos');
  const [responsavelFiltro, setResponsavelFiltro] = useState<string>('todos');
  const [clienteFiltro, setClienteFiltro] = useState<string>('todos');
  const departamentos = useDepartamentosData();

  const [dataFiltroInicio, setDataFiltroInicio] = useState<string | null>(null);
  const [dataFiltroFim, setDataFiltroFim] = useState<string | null>(null);

  const [modalAberto, setModalAberto] = useState(false);
  const [obrigacaoEditando, setObrigacaoEditando] = useState<Obrigacao | null>(null);
  const [novaObrigacao, setNovaObrigacao] = useState(obrigacaoVazia());
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [tags, setTags] = useState<TagObrigacao[]>([]);
  const [modelos, setModelos] = useState<ModeloObrigacaoType[]>([]);
  const [vinculos, setVinculos] = useState<VinculoObrigacao[]>([]);
  const [view, setView] = useState<ViewMode>(() => {
    const v = localStorage.getItem('obrigacoes_view');
    if (v === 'matriz' || v === 'fluxo' || v === 'configuracoes' || v === 'robo') return v as ViewMode;
    return 'fluxo';
  });
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [showCalendarWidget, setShowCalendarWidget] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtroCliente, setFiltroCliente] = useState('');
  const [filtroDepartamento, setFiltroDepartamento] = useState('');
  const [filtroPrioridade, setFiltroPrioridade] = useState('');
  const [filtroTag, setFiltroTag] = useState('');
  const [filtroStatusPainel, setFiltroStatusPainel] = useState('');
  const [filtroForaMeta, setFiltroForaMeta] = useState(false);
  const [filtroComprovante, setFiltroComprovante] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showModeloModal, setShowModeloModal] = useState(false);
  const [showImportacaoCadastro, setShowImportacaoCadastro] = useState(false);
  const [editando, setEditando] = useState<Obrigacao | null>(null);
  const [dataInicialModal, setDataInicialModal] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<Obrigacao | null>(null);
  const [confirmBatchDeleteOpen, setConfirmBatchDeleteOpen] = useState(false);
  const [modeloInicial, setModeloInicial] = useState<ModeloObrigacaoType | null>(null);
  const [portalObrigacao, setPortalObrigacao] = useState<Obrigacao | null>(null);
  const [clienteConfigurar, setClienteConfigurar] = useState<Cliente | null>(null);
  const [vincularInitialKey, setVincularInitialKey] = useState('');
  const [conclusaoModalOpen, setConclusaoModalOpen] = useState(false);
  const [obrigacaoEmConclusao, setObrigacaoEmConclusao] = useState<Obrigacao | null>(null);
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [selectedObrigacaoForDetail, setSelectedObrigacaoForDetail] = useState<Obrigacao | null>(null);
  const [filtroRapido, setFiltroRapido] = useState<string | null>(null);
  const [competenciaPainel, setCompetenciaPainel] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [modoPeriodo, setModoPeriodo] = useState<ModoFiltroPeriodoObrigacao>(() => lerModoFiltroPeriodoObrigacao());

  const handleModoPeriodoChange = useCallback((novoModo: ModoFiltroPeriodoObrigacao) => {
    setModoPeriodo(novoModo);
    salvarModoFiltroPeriodoObrigacao(novoModo);
    if (novoModo === 'competencia') {
      setDataFiltroInicio(null);
      setDataFiltroFim(null);
    }
  }, []);

  const handleFinalizarObrigacao = async (data: {
    linkDocumento?: string;
    semMovimento: boolean;
    justificativaSemMovimento?: string;
    tipoDocumento?: string;
    valorTotal?: number;
    valorPrincipal?: number;
    valorMulta?: number;
    valorJuros?: number;
    dataVencimento?: string;
    infoAdicionalPortal?: string;
    exibirPortalCliente?: boolean;
    competencia?: string;
  }, obrigacaoOverride?: Obrigacao) => {
    const obrigacaoParaFinalizar = obrigacaoOverride || obrigacaoEmConclusao;
    if (!obrigacaoParaFinalizar) return;
    const user = currentUser;
    if (!user) return;

    const agora = new Date().toISOString();
    const idProtocolo = `PROT-${Date.now()}-${obrigacaoParaFinalizar.id.substring(0, 4).toUpperCase()}`;

    const responsavel = funcionarios.find(f => f.id === obrigacaoParaFinalizar.responsavelId);
    const responsavelNome = responsavel ? responsavel.nome : 'Equipe Calc';
    const { valorTotal, valorPrincipal, valorMulta, valorJuros, dataVencimento, ...restData } = data;
    const solicitacaoPendente = getSolicitacaoAtualizacaoGuiaPendente(obrigacaoParaFinalizar);
    const temAcrescimo = (valorMulta || 0) > 0 || (valorJuros || 0) > 0;
    const vencimentoFinal = dataVencimento || obrigacaoParaFinalizar.dataVencimento;

    const historicoAtualizado = (solicitacaoPendente || temAcrescimo)
      ? [
          ...(obrigacaoParaFinalizar.historico || []),
          {
            tipo: 'reemissao_guia',
            data: agora,
            autor: user.displayName || user.email || 'Escritório',
            texto: `Guia finalizada${temAcrescimo ? ' com multa/juros' : ''}: Total R$ ${(valorTotal || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}${temAcrescimo ? ` (Principal R$ ${(valorPrincipal || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · Multa R$ ${(valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · Juros R$ ${(valorJuros || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })})` : ''}${vencimentoFinal ? ` | Vencimento: ${vencimentoFinal.split('-').reverse().join('/')}` : ''}`,
          },
        ]
      : undefined;

    const payload = removeUndefinedFields({
      status: 'concluido' as ObrigacaoStatus,
      updatedAt: serverTimestamp(),
      concluidoEm: agora,
      concluidoPor: user.displayName || user.email || '',
      idProtocolo,
      responsavelNome,
      valorApurado: valorTotal,
      valorPrincipal: valorPrincipal && valorPrincipal > 0 ? valorPrincipal : undefined,
      valorMulta: valorMulta && valorMulta > 0 ? valorMulta : undefined,
      valorJuros: valorJuros && valorJuros > 0 ? valorJuros : undefined,
      dataVencimento: dataVencimento || undefined,
      ...(temAcrescimo || solicitacaoPendente
        ? {
            foiReemitida: true,
            tipoEnvioPortal: temAcrescimo ? 'multa_juros' : undefined,
            lidoEm: '',
          }
        : {}),
      ...(solicitacaoPendente
        ? {
            solicitacaoAtualizacaoGuia: {
              ...solicitacaoPendente,
              status: 'atendida' as const,
              atendidoEm: agora,
              atendidoPor: user.displayName || user.email || 'Escritório',
            },
          }
        : {}),
      ...(historicoAtualizado ? { historico: historicoAtualizado } : {}),
      ...(restData as any)
    }) as Partial<Obrigacao>;

    try {
      await updateDoc(doc(db, 'obrigacoes', obrigacaoParaFinalizar.id), payload);

      toast.success(`Protocolo ${idProtocolo} gerado com sucesso!`);

      setConclusaoModalOpen(false);
      setObrigacaoEmConclusao(null);
    } catch (err: any) {
      console.error('Erro ao finalizar obrigação:', err, payload);
      toast.error('Ocorreu um erro ao finalizar a obrigação.');
      throw err;
    }
  };

  const handleBaixaJustificadaEmLote = async (justificativa: string) => {
    const user = currentUser;
    if (!user || selecionadas.length === 0) return;

    setLoading(true);
    const batch = writeBatch(db);
    const agora = new Date().toISOString();
    const protBase = `PROT-LOTE-${Date.now()}`;

    for (const id of selecionadas) {
      const obrigacao = obrigacoes.find(t => t.id === id);
      if (!obrigacao) continue;

      const idProtocolo = `${protBase}-${id.substring(0, 4).toUpperCase()}`;

      const responsavel = funcionarios.find(f => f.id === obrigacao.responsavelId);
      const responsavelNome = responsavel ? responsavel.nome : 'Equipe Calc';

      const payload: Partial<Obrigacao> = {
        status: 'concluido' as ObrigacaoStatus,
        semMovimento: true,
        justificativaSemMovimento: justificativa,
        concluidoEm: agora,
        concluidoPor: user.displayName || user.email || '',
        idProtocolo,
        responsavelNome,
        updatedAt: serverTimestamp()
      };

      batch.update(doc(db, 'obrigacoes', id), payload);
    }

    try {
      await batch.commit();
      sendNotification(user.uid, 'Baixa em Lote', `${selecionadas.length} Obrigações concluídas com justificativa.`, 'success');
      setSelecionadas([]);
      setBatchModalOpen(false);
    } catch (err) {
      console.error(err);
      sendNotification(user.uid, 'Erro', 'Falha ao processar baixa em lote.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const matrizBloqueada = isModuloBloqueado('matrizPendencias');

  // ── Dados em tempo real ──
  useEffect(() => {
    if (!currentUser) return;

    setLoading(true);
    const safetyTimer = setTimeout(() => setLoading(false), 5000);

    const effectiveId = userData?.officeId || currentUser.uid;
    const q = query(collection(db, 'obrigacoes'), where('userId', '==', effectiveId));
    const unsub = onSnapshot(q, snap => {
      clearTimeout(safetyTimer);
      setObrigacoes(
        snap.docs
          .map(d => ({ id: d.id, ...d.data() } as Obrigacao))
      );
      setLoading(false);
    }, (err) => {
      console.error("Erro no listener de obrigações (ObrigacoesPage):", err);
      clearTimeout(safetyTimer);
      setLoading(false);
    });

    return () => {
      clearTimeout(safetyTimer);
      unsub();
    };
  }, [currentUser?.uid, userData?.officeId]);

  // O painel de detalhes mantém uma cópia da obrigação selecionada. Mantê-la
  // sincronizada evita que campos alterados na lista fiquem visualmente antigos.
  useEffect(() => {
    setSelectedObrigacaoForDetail((atual) => {
      if (!atual) return atual;
      return obrigacoes.find((obrigacao) => obrigacao.id === atual.id) || atual;
    });
  }, [obrigacoes]);

  useEffect(() => {
    // Lógica Mobile-First: Força fluxo se a tela for pequena
    const handleResize = () => {
      if (window.innerWidth < 768 && view === 'matriz') {
        setView('fluxo');
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, [view]);

  useEffect(() => {
    if (!currentUser || !userData) return;

    // Usar officeId se disponível para membros da equipe (manager/staff)
    const effectiveId = userData.officeId || currentUser.uid;

    const loaders = [
      getDocs(query(collection(db, 'clientes'), where('userId', '==', effectiveId), limit(300))).then(s => setClientes(s.docs.map(d => ({ id: d.id, ...d.data() } as Cliente)))),
      getDocs(query(collection(db, 'funcionarios'), where('userId', '==', effectiveId), limit(200))).then(s => setFuncionarios(s.docs.map(d => ({ id: d.id, ...d.data() } as Funcionario)))),
    ];
    Promise.all(loaders).catch(() => { });

    const unsubTags = onSnapshot(query(collection(db, 'tags_obrigacoes'), where('userId', '==', effectiveId)), snap => {
      setTags(snap.docs.map(d => ({ id: d.id, ...d.data() } as TagObrigacao)));
    });
    const unsubMod = onSnapshot(query(collection(db, 'modelos_obrigacoes'), where('userId', '==', effectiveId)), snap => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as ModeloObrigacaoType));
      setModelos(docs.sort((a, b) => (a.titulo || '').localeCompare(b.titulo || '')));

      // Só cria a biblioteca inicial em escritórios sem seed. Migrações de versão
      // são explícitas para preservar IDs de modelos e vínculos existentes.
      if (!localStorage.getItem(`modelos_seeded_${effectiveId}`) && docs.length === 0) {
        seedObrigacoesPadrao(effectiveId).catch(console.error);
      }
    });
    const unsubVinculos = onSnapshot(query(collection(db, 'vinculos_obrigacoes'), where('userId', '==', effectiveId)), snap => {
      setVinculos(snap.docs.map(d => ({ id: d.id, ...d.data() } as VinculoObrigacao)));
    });
    return () => { unsubTags(); unsubMod(); unsubVinculos(); };
  }, [currentUser?.uid, userData?.officeId]);

  useEffect(() => {
    if (!currentUser || !userData) return;
    const effectiveId = userData.officeId || currentUser.uid;
    const cleanupKey = `obrigacoes_recurrence_cleanup_v1_${effectiveId}`;

    if (localStorage.getItem(cleanupKey)) return;

    cleanupRecurringDuplicateObrigacoes(effectiveId)
      .then(removidas => {
        if (removidas > 0) {
          toast.success(`${removidas} obrigações duplicadas de recorrência foram limpas.`);
        }
        localStorage.setItem(cleanupKey, '1');
      })
      .catch(err => {
        console.error('Erro ao limpar duplicadas de recorrência:', err);
      });
  }, [currentUser?.uid, userData?.officeId]);

  useEffect(() => {
    if (initialAction === 'new') {
      setView('configuracoes');
      localStorage.setItem('obrigacoes_view', 'configuracoes');
      handleNova();
      onClearInitial?.();
    }
  }, [initialAction]);

  useEffect(() => {
    if (initialFilter === 'pending' || initialFilter === 'vencidas') {
      setView('fluxo');
      setFiltroRapido(initialFilter === 'vencidas' ? 'vencidas' : initialFilter === 'pending' ? 'pendentes' : null);

      if (initialFilter === 'vencidas' || initialFilter === 'pending') {
        setDataFiltroInicio(null);
        setDataFiltroFim(null);
        setCompetenciaPainel('');
      }
      onClearInitial?.();
    }
  }, [initialFilter]);

  useEffect(() => {
    if (initialView) {
      setVincularInitialKey('');
      setView(initialView);
      localStorage.setItem('obrigacoes_view', initialView);
      onClearInitial?.();
    }
  }, [initialView]);

  useEffect(() => {
    if (initialSelectedObrigacao) {
      setView('fluxo');
      localStorage.setItem('obrigacoes_view', 'fluxo');
      const liveMatch = obrigacoes.find(o => o.id === initialSelectedObrigacao.id);
      setSelectedObrigacaoForDetail(liveMatch || initialSelectedObrigacao);
      onClearInitial?.();
      return;
    }
    if (!initialObrigacaoId || obrigacoes.length === 0) return;
    const found = obrigacoes.find(o => o.id === initialObrigacaoId);
    if (found) {
      setView('fluxo');
      localStorage.setItem('obrigacoes_view', 'fluxo');
      setSelectedObrigacaoForDetail(found);
      onClearInitial?.();
    }
  }, [initialObrigacaoId, initialSelectedObrigacao, obrigacoes]);

  const switchView = (v: ViewMode) => {
    setVincularInitialKey('');
    setView(v);
    localStorage.setItem('obrigacoes_view', v);
  };

  const abrirPainelNaCompetencia = useCallback((competencia: string) => {
    setCompetenciaPainel(competencia);
    setModoPeriodo('competencia');
    setFiltroRapido(null);
    setDataFiltroInicio(null);
    setDataFiltroFim(null);
    setBusca('');
    setView('fluxo');
    localStorage.setItem('obrigacoes_view', 'fluxo');
  }, []);

  const mesPfx = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const hj = hoje();

  // ── Filtragem e Dashboard Dinâmico ───────────────────────────
  const obrigacoesBaseDashboard = useMemo(() => {
    return obrigacoes.filter(t => {
      // 1. Filtro Hierárquico (RBAC)
      const isStaff = userData?.role === 'staff';
      let matchRole = true;
      if (isStaff) {
        // Staff vê o que é dele OU o que está sem responsável (filtro de balcão)
        matchRole = t.responsavelId === currentUser?.uid || !t.responsavelId;
      }

      const nomeC = clientes.find(c => c.id === t.clienteId)?.nome_empresa ?? '';
      const matchBusca = !busca ||
        (t.titulo || '').toLowerCase().includes(busca.toLowerCase()) ||
        (t.apelido || '').toLowerCase().includes(busca.toLowerCase()) ||
        nomeC.toLowerCase().includes(busca.toLowerCase());
      const matchCliente = !filtroCliente || t.clienteId === filtroCliente;
      const matchDepartamento = !filtroDepartamento || (t.departamentoPrincipal || '').toLowerCase().trim() === filtroDepartamento.toLowerCase().trim();
      const matchPrio = !filtroPrioridade || t.prioridade === filtroPrioridade;
      const matchTag = !filtroTag || (t.tagIds || []).includes(filtroTag);
      const matchStatus = !filtroStatusPainel
        || (filtroStatusPainel === 'pendentes' ? t.status !== 'concluido' : t.status === filtroStatusPainel);
      const matchForaMeta = !filtroForaMeta || isForaMeta(t);
      const matchComprovante = !filtroComprovante || obrigacaoTemAnexo(t);
      const matchCompetencia = !competenciaPainel || obrigacaoPertenceAoMes(t, competenciaPainel, modoPeriodo);

      return matchRole && matchBusca && matchCliente && matchDepartamento && matchPrio && matchTag && matchStatus && matchForaMeta && matchComprovante && matchCompetencia;
    });
  }, [obrigacoes, userData, currentUser, clientes, busca, filtroCliente, filtroDepartamento, filtroPrioridade, filtroTag, filtroStatusPainel, filtroForaMeta, filtroComprovante, competenciaPainel, modoPeriodo]);

  const obrigacoesFiltradas = useMemo(() => {
    return obrigacoesBaseDashboard.filter(t => {
      // 1. Filtros Rápidos (KPI Cards) - Agora operam de forma aditiva se houver filtro de data,
      // mas mantêm sua lógica central.
      if (filtroRapido) {
        let matchRapido = true;
        if (filtroRapido === 'hoje') matchRapido = (t.dataVencimento === hj && t.status !== 'concluido');
        else if (filtroRapido === 'vencidas') matchRapido = isForaVenc(t);
        else if (filtroRapido === 'pendentes') matchRapido = t.status !== 'concluido';
        else if (filtroRapido === 'aguardando') matchRapido = t.status === 'aguardando_cliente';
        else if (filtroRapido === 'concluidas') {
          // Se houver filtro de data, respeita o período selecionado, senão usa o mês atual
          if (dataFiltroInicio) {
            matchRapido = t.status === 'concluido';
          } else {
            matchRapido = (t.status === 'concluido' && (t.concluidoEm || '').startsWith(mesPfx));
          }
        }
        else if (filtroRapido === 'fora_meta') matchRapido = isForaMeta(t);

        if (!matchRapido) return false;
      }

      // 2. Filtro de Data (Agenda Lateral)
      if (dataFiltroInicio) {
        const dVenc = t.dataVencimento || '';
        const dConc = (t.concluidoEm || '').split('T')[0];

        const isMatch = (d: string) => {
          if (!d) return false;
          if (dataFiltroFim) return d >= dataFiltroInicio && d <= dataFiltroFim;
          return d.startsWith(dataFiltroInicio);
        };

        // Se estiver filtrando especificamente por concluídas, a data de referência deve ser a data de conclusão
        if (filtroRapido === 'concluidas') {
          return isMatch(dConc);
        }

        // Caso contrário, verifica vencimento ou meta
        return isMatch(dVenc);
      }

      return true;
    });
  }, [obrigacoesBaseDashboard, filtroRapido, dataFiltroInicio, dataFiltroFim, hj, mesPfx]);

  const matchesAgendaPeriodo = useCallback((t: Obrigacao, usarConclusao = false) => {
    if (!dataFiltroInicio) return true;

    const dVenc = t.dataVencimento || '';
    const dConc = (t.concluidoEm || '').split('T')[0];

    const isMatch = (d: string) => {
      if (!d) return false;
      if (dataFiltroFim) return d >= dataFiltroInicio && d <= dataFiltroFim;
      return d.startsWith(dataFiltroInicio);
    };

    if (usarConclusao) return isMatch(dConc);
    return isMatch(dVenc);
  }, [dataFiltroInicio, dataFiltroFim]);

  const handleNova = () => {
    setEditando(null);
    setDataInicialModal('');
    setModeloInicial(null);
    setShowModal(false);
    setShowModeloModal(true);
  };

  const handleEditar = (t: Obrigacao) => { setEditando(t); setDataInicialModal(''); setModeloInicial(null); setShowModal(true); };
  const handleDeletar = async () => {
    if (!confirmDelete) return;

    const isLocked = !canDeleteGeneratedObrigacoes && userData?.role === 'staff' && (confirmDelete.modeloId || modelos.some(m => m.titulo === confirmDelete.titulo));
    if (isLocked) {
      setConfirmDelete(null);
      return;
    }

    await deleteDoc(doc(db, 'obrigacoes', confirmDelete.id));
    setConfirmDelete(null);
  };

  const handleDeletarSelecionadas = async () => {
    if (selecionadas.length === 0) return;

    const selecionadasDocs = selecionadas
      .map(id => obrigacoes.find(t => t.id === id))
      .filter((t): t is Obrigacao => !!t);

    const deletaveis = selecionadasDocs.filter(t => {
      const isLocked = !canDeleteGeneratedObrigacoes && userData?.role === 'staff' && (t.modeloId || modelos.some(m => m.titulo === t.titulo));
      return !isLocked;
    });

    if (deletaveis.length === 0) {
      toast.error('Nenhuma das obrigações selecionadas pode ser excluída.');
      setConfirmBatchDeleteOpen(false);
      return;
    }

    const batch = writeBatch(db);
    deletaveis.forEach(t => batch.delete(doc(db, 'obrigacoes', t.id)));
    await batch.commit();

    if (deletaveis.length < selecionadasDocs.length) {
      toast.success(`${deletaveis.length} obrigações excluídas. Algumas bloqueadas foram mantidas.`);
    } else {
      toast.success(`${deletaveis.length} obrigações excluídas com sucesso.`);
    }

    setSelecionadas([]);
    setConfirmBatchDeleteOpen(false);
  };

  const handleStatusChange = async (id: string, status: ObrigacaoStatus) => {
    const user = currentUser;
    if (!user) return;

    const obrigacaoOriginal = obrigacoes.find(t => t.id === id);
    if (!obrigacaoOriginal) return;

    if (status === 'concluido') {
      setObrigacaoEmConclusao(obrigacaoOriginal);
      setConclusaoModalOpen(true);
      return;
    }

    const payload: any = { status, updatedAt: serverTimestamp() };
    await updateDoc(doc(db, 'obrigacoes', id), payload);

    sendNotification(
      user.uid,
      'Status Atualizado',
      `A obrigação "${obrigacaoOriginal.titulo}" foi marcada como ${status.replace('_', ' ')}.`,
      'info'
    );
  };

  const handleUpdateObrigacao = async (id: string, partial: Partial<Obrigacao>) => {
    try {
      await updateDoc(doc(db, 'obrigacoes', id), { ...partial, updatedAt: serverTimestamp() });
      setSelectedObrigacaoForDetail((atual) => (
        atual?.id === id ? { ...atual, ...partial } : atual
      ));
      toast.success('Informação atualizada!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao atualizar obrigação.');
    }
  };

  const nomeCliente = useCallback((id?: string) => clientes.find(c => c.id === id)?.nome_empresa ?? '', [clientes]);

  const obrigacoesResumoAgenda = useMemo(
    () => obrigacoesBaseDashboard.filter(t => matchesAgendaPeriodo(t, false)),
    [obrigacoesBaseDashboard, matchesAgendaPeriodo]
  );
  const obrigacoesResumoConcluidas = useMemo(
    () => obrigacoesBaseDashboard.filter(t => matchesAgendaPeriodo(t, true)),
    [obrigacoesBaseDashboard, matchesAgendaPeriodo]
  );

  // Cards de resumo dinâmicos, acompanhando o período selecionado na agenda
  const qtdHoje = useMemo(() => obrigacoesResumoAgenda.filter(t => t.dataVencimento === hj && t.status !== 'concluido').length, [obrigacoesResumoAgenda, hj]);
  const qtdAtrasadas = useMemo(() => obrigacoesResumoAgenda.filter(t => isForaVenc(t)).length, [obrigacoesResumoAgenda]);
  const qtdPendentes = useMemo(() => obrigacoesResumoAgenda.filter(t => t.status !== 'concluido').length, [obrigacoesResumoAgenda]);
  const qtdConcluidas = useMemo(() => {
    return obrigacoesResumoConcluidas.filter(t => {
      if (dataFiltroInicio) return t.status === 'concluido';
      return t.status === 'concluido' && (t.concluidoEm || '').startsWith(mesPfx);
    }).length;
  }, [obrigacoesResumoConcluidas, dataFiltroInicio, mesPfx]);

  const handleExportarPDF = () => {
    gerarRelatorioObrigacoesPDF(obrigacoesFiltradas, clientes);
  };

  const handleExportarPendenciasPDF = () => {
    const pendencias = obrigacoesFiltradas.filter(t => t.status !== 'concluido');
    gerarRelatorioObrigacoesPDF(pendencias, clientes);
  };

  const isPainelOperacional = view === 'fluxo' || view === 'matriz';
  const responsavelPadraoImportacao = useMemo(() => {
    const jamerson = funcionarios.find(funcionario => normalizarTexto(funcionario.nome) === 'jamerson winston');
    return {
      id: jamerson?.id || currentUser?.uid || '',
      nome: jamerson?.nome || userData?.nome || 'Jamerson Winston',
    };
  }, [funcionarios, currentUser?.uid, userData?.nome]);
  const viewMeta: Record<ViewMode, { title: string; description: string }> = {
    fluxo: {
      title: 'Obrigações',
      description: modoPeriodo === 'competencia'
        ? `Exibindo todas as obrigações da competência ${formatCompetenciaMesAno(competenciaPainel)} (independentemente do mês de vencimento).`
        : `A agenda lateral define o mês de vencimento. O painel mostra as obrigações com vencimento em ${formatCompetenciaMesAno(competenciaPainel)}.`,
    },
    matriz: {
      title: 'Matriz de Obrigações',
      description: modoPeriodo === 'competencia'
        ? `Cruze clientes e obrigações da competência ${formatCompetenciaMesAno(competenciaPainel)} para enxergar volume, atraso e distribuição da operação.`
        : `Cruze clientes e obrigações com vencimento em ${formatCompetenciaMesAno(competenciaPainel)} para enxergar volume, atraso e distribuição da operação.`,
    },
    robo: {
      title: 'Robô de Guias e Recibos',
      description: 'Arraste vários arquivos de uma vez para leitura automática, validação rápida e envio em lote para as obrigações e Portal do Cliente.',
    },
    configuracoes: {
      title: 'Configurações de Obrigações',
      description: 'Organize modelos, vínculos e regras de geração em um só lugar.',
    },
  };


  return (
    <div className="max-w-full space-y-5">

      {/* Cabeçalho Unificado — Google Material 3 */}
      <div className="space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">{viewMeta[view].title}</h2>
            <PageHelp
              title={viewMeta[view].title}
              description={view === 'fluxo'
                ? 'Controle aqui as obrigações contábeis, fiscais e trabalhistas geradas para cada cliente e competência.'
                : view === 'matriz'
                  ? 'Use esta visão para comparar clientes e obrigações, identificando rapidamente volume, pendências e atrasos.'
                  : view === 'robo'
                    ? 'Envie várias guias, recibos, declarações e certidões em lote. O sistema extrai os dados automaticamente, deixa pendente o que precisar de ajuste e protocola tudo em 1 clique.'
                    : 'Defina os modelos, vínculos e regras que determinam quais obrigações serão geradas para cada cliente.'}
              items={view === 'fluxo'
                ? ['Acompanhe vencimento, responsável e situação.', 'Registre andamento, conclusão, protocolo e documentos.', 'Obrigações recorrentes são geradas pelos vínculos configurados.']
                : view === 'robo'
                  ? ['Arraste vários PDFs de uma vez (DAS, DARF, FGTS, DCTFWeb, PGDAS, Certidões, Folha e Recibos).', 'Revise empresa, obrigação, valor e escolha se envia ao Portal do Cliente ou salva só no sistema.', 'Valide e protocole tudo em lote com 1 clique.']
                  : []}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPainelOperacional && (
              <button
                type="button"
                onClick={handleExportarPendenciasPDF}
                className="m3-btn-outlined h-9 px-4 text-xs whitespace-nowrap"
              >
                <Download size={14} />
                Exportar pendentes
              </button>
            )}

            {view === 'configuracoes' && (
              <button
                type="button"
                onClick={() => setShowImportacaoCadastro(true)}
                className="m3-btn-outlined h-9 px-4 text-xs whitespace-nowrap"
              >
                <Upload size={14} />
                Importar cadastro XLSX
              </button>
            )}
          </div>
        </div>

        {/* Barra de Navegação em Pílulas separada das ações */}
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'fluxo', label: 'Painel', Icon: List, locked: false },
            { id: 'matriz', label: 'Matriz', Icon: Layers, locked: matrizBloqueada },
            { id: 'robo', label: 'Robô de Guias', Icon: Zap, locked: false },
            { id: 'configuracoes', label: 'Configurações', Icon: Settings, locked: false },
          ] as const).map(({ id, label, Icon, locked }) => (
            <button
              key={id}
              type="button"
              onClick={() => locked ? null : switchView(id)}
              title={locked ? 'Disponível no Plano Escritório' : undefined}
              className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs whitespace-nowrap transition-colors ${view === id
                ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                : 'bg-[var(--m3-surface-lowest)] text-[var(--m3-on-surface-variant)] font-medium hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)] border border-[var(--m3-outline-variant)]'
                } ${locked ? 'cursor-not-allowed opacity-50' : ''}`}
            >
              <Icon size={15} />
              {label}
              {locked && <Lock size={11} className="shrink-0" />}
            </button>
          ))}
        </div>
      </div>

      {/* Faixa Unificada de KPIs M3 */}
      {isPainelOperacional && (
        <div className="m3-kpi-strip">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
            {[
              { id: 'hoje', label: 'Vencem hoje', sub: 'Prioridade do dia', value: qtdHoje, color: 'text-[var(--m3-warning)]' },
              { id: 'vencidas', label: 'Atrasadas', sub: 'Prioridade imediata', value: qtdAtrasadas, color: 'text-[var(--m3-error)]' },
              { id: 'pendentes', label: 'Pendentes no período', sub: `Competência ${formatCompetenciaMesAno(competenciaPainel)}`, value: qtdPendentes, color: 'text-[var(--m3-on-surface)]' },
              { id: 'concluidas', label: 'Entregues no período', sub: 'Concluídas', value: qtdConcluidas, color: 'text-[var(--m3-success)]' },
            ].map(({ id, label, sub, value, color }) => {
              const active = filtroRapido === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroRapido(active ? null : id)}
                  className={`p-5 text-left transition-colors relative ${
                    active ? 'bg-[var(--m3-primary-container)]/40' : 'hover:bg-[var(--m3-surface-low)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">{label}</span>
                    {active && (
                      <span className="rounded-full bg-[var(--m3-primary)] px-2 py-0.5 text-[10px] font-semibold text-white">
                        Filtro ativo
                      </span>
                    )}
                  </div>
                  <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${color}`}>{value}</p>
                  <p className="mt-1 text-xs text-slate-500 truncate">{sub}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Content Layout with Sidebar */}
      <div className="flex flex-col lg:flex-row gap-5">
        {/* Sidebar Lateral (Desktop) */}
        {isPainelOperacional && (
          <div className="hidden lg:flex w-[288px] xl:w-[316px] 2xl:w-[336px] flex-col gap-5 shrink-0">
            {/* Bloco Agenda / Mini Calendário */}
            <div className="m3-card p-5">
              <div className="flex items-center justify-between mb-3 px-0.5">
                <h4 className="text-[13.5px] font-semibold text-[var(--m3-on-surface)]">Agenda</h4>
                <span className="text-[11px] font-semibold text-[var(--m3-primary)]">
                  {modoPeriodo === 'competencia' ? 'Por competência' : 'Por vencimento'}
                </span>
              </div>

              <div className="flex bg-[var(--m3-surface-low)] p-1 rounded-full mb-3 border border-[var(--m3-outline-variant)]">
                <button
                  type="button"
                  onClick={() => handleModoPeriodoChange('vencimento')}
                  className={`flex-1 py-1.5 rounded-full text-[11.5px] font-semibold transition-colors ${modoPeriodo === 'vencimento' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-slate-500 hover:text-[var(--m3-on-surface)]'}`}
                >
                  Por vencimento
                </button>
                <button
                  type="button"
                  onClick={() => handleModoPeriodoChange('competencia')}
                  className={`flex-1 py-1.5 rounded-full text-[11.5px] font-semibold transition-colors ${modoPeriodo === 'competencia' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-slate-500 hover:text-[var(--m3-on-surface)]'}`}
                >
                  Por competência
                </button>
              </div>

              {modoPeriodo === 'competencia' && (
                <p className="text-[11px] text-slate-600 bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)] rounded-xl px-3 py-2 mb-3 leading-relaxed">
                  Mostrando todas as obrigações da competência <strong className="text-[var(--m3-on-surface)]">{formatCompetenciaMesAno(competenciaPainel)}</strong>, mesmo quando o vencimento cai em outro mês.
                </p>
              )}

              <div className="bg-slate-50 rounded-lg p-2 border border-slate-100">
                <MiniCalendarioFiltro
                  valorInicio={dataFiltroInicio}
                  valorFim={dataFiltroFim}
                  onChange={(ini, fim) => {
                    setDataFiltroInicio(ini);
                    setDataFiltroFim(fim);
                  }}
                  obrigacoes={obrigacoesBaseDashboard}
                  mesReferencia={competenciaPainel}
                  onMesChange={setCompetenciaPainel}
                />
              </div>

              {(dataFiltroInicio || dataFiltroFim) && (
                <button
                  onClick={() => {
                    setDataFiltroInicio(null);
                    setDataFiltroFim(null);
                  }}
                  className="w-full mt-4 py-2.5 bg-white border border-slate-200 text-slate-500 rounded-lg text-xs font-bold hover:border-blue-400 hover:text-blue-600 transition-all flex items-center justify-center gap-2"
                >
                  <X size={12} /> Limpar Filtro
                </button>
              )}
            </div>

            {/* Filtros Persistentes */}
            {tags.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-6">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-[10px] font-bold text-slate-400 ml-1">
                    Etiquetas
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map(tag => (
                      <button key={tag.id} onClick={() => setFiltroTag(filtroTag === tag.id ? '' : tag.id)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${filtroTag === tag.id ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-300'}`}>
                        {tag.nome}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Área Principal */}
        <div className="flex-1 min-w-0 space-y-6">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            {isPainelOperacional && (
              <div className="hidden md:flex flex-1 gap-2.5 items-center">
                <div className="relative flex-1 group">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
                  <input type="text" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Pesquisar por obrigação, cliente ou descrição..."
                    className="m3-input-pill w-full pl-10 pr-4 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]" />
                </div>
                <button
                  onClick={() => setShowMobileFilters(true)}
                  className="hidden lg:inline-flex m3-btn-outlined h-10 px-4 text-xs border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                >
                  <Filter size={15} />
                  Filtro avançado
                  {(filtroCliente || filtroDepartamento || filtroPrioridade || filtroTag || filtroStatusPainel || filtroComprovante || filtroForaMeta) && (
                    <span className="size-2 rounded-full bg-[var(--m3-primary)]" />
                  )}
                </button>
              </div>
            )}

            {/* Seletores de Visão - Desktop (Removido daqui e movido para o Header principal) */}

            {/* Mobile Navigation / Actions */}
            <div className="flex md:hidden items-center gap-2">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
                <input type="text" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar..." className="m3-input-pill w-full pl-10 pr-3 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]" />
              </div>
              <button onClick={() => setShowMobileFilters(true)} className="h-10 w-10 flex items-center justify-center bg-white rounded-full text-[var(--m3-on-surface-variant)] shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <Filter size={16} />
              </button>
              <button onClick={() => setShowCalendarWidget(!showCalendarWidget)} className={`h-10 w-10 flex items-center justify-center rounded-full shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${dataFiltroInicio ? 'bg-[var(--m3-primary)] text-white' : 'bg-white text-[var(--m3-on-surface-variant)]'}`}>
                <Calendar size={16} />
              </button>
            </div>
          </div>

          {/* Gaveta de Filtros Mobile */}
          <AnimatePresence>
            {showMobileFilters && (
              <div className="fixed inset-0 z-[300]">
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowMobileFilters(false)}
                  className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
                <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                  className="absolute bottom-0 left-0 right-0 lg:left-1/2 lg:right-auto lg:bottom-auto lg:top-1/2 lg:-translate-x-1/2 lg:-translate-y-1/2 lg:w-full lg:max-w-2xl bg-white rounded-t-xl lg:rounded-xl p-6 space-y-6 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900">Filtro avançado</h3>
                    <button onClick={() => setShowMobileFilters(false)} className="p-2 rounded-lg bg-slate-100 text-slate-500"><X size={20} /></button>
                  </div>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-2 ml-1">Visualizar mês por</label>
                        <div className="flex bg-white p-1 rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => handleModoPeriodoChange('vencimento')}
                            className={`flex-1 py-1.5 rounded-md text-xs font-bold transition-all ${modoPeriodo === 'vencimento' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                          >
                            Vencimento
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModoPeriodoChange('competencia')}
                            className={`flex-1 py-1.5 rounded-md text-xs font-bold transition-all ${modoPeriodo === 'competencia' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                          >
                            Competência
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-2 ml-1">
                          {modoPeriodo === 'competencia' ? 'Mês da competência' : 'Mês do vencimento'}
                        </label>
                        <input
                          type="month"
                          value={competenciaPainel}
                          onChange={e => setCompetenciaPainel(e.target.value)}
                          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-2 ml-1">Cliente</label>
                      <select value={filtroCliente} onChange={e => setFiltroCliente(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 bg-white">
                        <option value="">Todos os clientes</option>
                        {clientes.map(c => <option key={c.id} value={c.id}>{c.nome_empresa}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-2 ml-1">Departamento</label>
                      <select value={filtroDepartamento} onChange={e => setFiltroDepartamento(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 bg-white">
                        <option value="">Todos os departamentos</option>
                        {departamentos.map(d => <option key={d.id} value={d.nome}>{d.nome}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-2 ml-1">Status</label>
                        <select value={filtroStatusPainel} onChange={e => setFiltroStatusPainel(e.target.value)}
                          className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 bg-white">
                          <option value="">Todos</option>
                          <option value="pendentes">Pendentes</option>
                          <option value="concluido">Concluídos</option>
                          <option value="em_andamento">Em andamento</option>
                          <option value="aguardando_cliente">Aguardando cliente</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-2 ml-1">Prioridade</label>
                        <select value={filtroPrioridade} onChange={e => setFiltroPrioridade(e.target.value)}
                          className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 bg-white">
                          <option value="">Todas</option>
                          {PRIORIDADES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-2 ml-1">Etiqueta</label>
                        <select value={filtroTag} onChange={e => setFiltroTag(e.target.value)}
                          className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 bg-white">
                          <option value="">Todas</option>
                          {tags.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center gap-3 p-3 bg-emerald-50/50 rounded-lg border border-emerald-100 cursor-pointer">
                      <input type="checkbox" checked={filtroComprovante} onChange={e => setFiltroComprovante(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
                      <div className="flex-1">
                        <p className="text-[11px] font-bold text-emerald-800 leading-tight">Mostrar apenas com anexo</p>
                        <p className="text-[10px] text-emerald-700/70">Inclui comprovante, guia, documento ou arquivo vinculado.</p>
                      </div>
                    </label>
                    <label className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100 cursor-pointer">
                      <input type="checkbox" checked={filtroForaMeta} onChange={e => setFiltroForaMeta(e.target.checked)} className="w-4 h-4 accent-slate-700" />
                      <div className="flex-1">
                        <p className="text-[11px] font-bold text-slate-700 leading-tight">Mostrar apenas fora da meta</p>
                      </div>
                    </label>

                    <button onClick={() => setShowMobileFilters(false)} className="w-full py-3 bg-blue-600 text-white rounded-lg font-bold shadow-sm shadow-blue-500/20 transition-all active:scale-95">Ver resultados</button>
                    <button onClick={() => { setFiltroCliente(''); setFiltroDepartamento(''); setFiltroPrioridade(''); setFiltroTag(''); setFiltroStatusPainel(''); setFiltroForaMeta(false); setFiltroComprovante(false); setDataFiltroInicio(null); setDataFiltroFim(null); setShowMobileFilters(false); }}
                      className="w-full py-2 text-xs font-bold text-slate-400 hover:text-rose-500 transition-colors">Limpar todos os filtros</button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* Barra de Ações em Massa */}
          <AnimatePresence>
            {selecionadas.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 50 }}
                className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-slate-900 text-white px-8 py-4 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-8 min-w-[400px]"
              >
                <div className="flex items-center gap-3 pr-8 border-r border-slate-700">
                  <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-bold text-sm">
                    {selecionadas.length}
                  </div>
                  <span className="text-sm font-bold ">Obrigações selecionadas</span>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setConfirmBatchDeleteOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-rose-500/15 hover:bg-rose-500/25 rounded-lg text-xs font-bold text-rose-100 transition-all"
                  >
                    <Trash2 size={14} className="text-rose-300" />
                    Excluir Selecionadas
                  </button>

                  <button
                    onClick={() => setBatchModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-xs font-bold transition-all"
                  >
                    <CheckCircle size={14} className="text-emerald-400" />
                    Baixa Justificada (Sem Movimento)
                  </button>

                  <button
                    onClick={() => setSelecionadas([])}
                    className="text-xs font-bold text-slate-400 hover:text-white transition-colors"
                  >
                    Desmarcar Tudo
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Conteúdo principal */}
          <AnimatePresence mode="wait">
            <motion.div key={view} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
              {loading ? (
                <div className="flex justify-center items-center py-24">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                </div>
              ) : view === 'fluxo' ? (
                <FluxoView
                  obrigacoes={obrigacoesFiltradas}
                  tags={tags}
                  onEditar={handleEditar}
                  onDeletar={setConfirmDelete}
                  onStatusChange={handleStatusChange}
                  nomeCliente={nomeCliente}
                  clientes={clientes}
                  onEnviarPortal={setPortalObrigacao}
                  onSelectObrigacao={setSelectedObrigacaoForDetail}
                  userData={userData}
                  canDeleteGeneratedObrigacoes={canDeleteGeneratedObrigacoes}
                  modelos={modelos}
                  funcionarios={funcionarios}
                  selecionadas={selecionadas}
                  onToggleSelecao={(id) => setSelecionadas(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])}
                  onToggleTodos={() => {
                    if (selecionadas.length === obrigacoesFiltradas.length) setSelecionadas([]);
                    else setSelecionadas(obrigacoesFiltradas.map(t => t.id));
                  }}
                />
              ) : view === 'matriz' ? (
                <MatrizView
                  obrigacoes={obrigacoesFiltradas}
                  clientes={clientes}
                  onSelectObrigacao={setSelectedObrigacaoForDetail}
                  onAtivarCliente={setClienteConfigurar}
                  userData={userData}
                  modelos={modelos}
                  funcionarios={funcionarios}
                  filtroRapido={filtroRapido}
                  competenciaAtiva={competenciaPainel}
                  modoPeriodo={modoPeriodo}
                  onModoPeriodoChange={handleModoPeriodoChange}
                  onMesChange={setCompetenciaPainel}
                />
              ) : view === 'robo' ? (
                <RoboObrigacoesView
                  obrigacoes={obrigacoes}
                  clientes={clientes}
                  funcionarios={funcionarios}
                  currentUser={currentUser}
                  userData={userData}
                />
              ) : (
                <ConfiguracoesView
                  tags={tags} modelos={modelos} clientes={clientes} obrigacoes={obrigacoes} funcionarios={funcionarios} vinculos={vinculos}
                  onUsarModelo={(m) => { setVincularInitialKey(`modelo:${m.id}`); setView('configuracoes'); }}
                  onVincularEmMassa={(key) => { setVincularInitialKey(key); setView('configuracoes'); }}
                  onAbrirPainelNaCompetencia={abrirPainelNaCompetencia}
                  userData={userData}
                  vincularInitialKey={vincularInitialKey}
                  onNovaModelo={() => handleNova()}
                />
              )}
            </motion.div>
          </AnimatePresence>

        </div> {/* Fim da Área Principal */}
      </div> {/* Fim do Layout com Sidebar */}

      {/* Modais Globais de Obrigações */}
      <AnimatePresence>
        {showModeloModal && (
          <ModeloFormModal
            modelo={null}
            userData={userData}
            onClose={() => setShowModeloModal(false)}
          />
        )}
        {showImportacaoCadastro && currentUser && (
          <ImportarCadastroObrigacoesModal
            officeId={userData?.officeId || currentUser.uid}
            responsavelId={responsavelPadraoImportacao.id}
            responsavelNome={responsavelPadraoImportacao.nome}
            onClose={() => setShowImportacaoCadastro(false)}
          />
        )}
        {showModal && (
          <ObrigacaoFormModal
            obrigacao={editando}
            dataInicial={dataInicialModal}
            modeloInicial={modeloInicial}
            clientes={clientes}
            funcionarios={funcionarios}
            tags={tags}
            modelos={modelos}
            userData={userData}
            onClose={() => { setShowModal(false); setEditando(null); setModeloInicial(null); }}
          />
        )}
        {clienteConfigurar && (
          <ConfigObrigacoesEmpresaModal
            cliente={clienteConfigurar}
            modelos={modelos}
            funcionarios={funcionarios}
            userData={userData}
            onClose={() => setClienteConfigurar(null)}
          />
        )}
        {conclusaoModalOpen && obrigacaoEmConclusao && (
          <ModalConclusaoObrigacao
            obrigacao={obrigacaoEmConclusao}
            onClose={() => { setConclusaoModalOpen(false); setObrigacaoEmConclusao(null); }}
            onFinalizar={handleFinalizarObrigacao}
          />
        )}
        {batchModalOpen && (
          <ModalBaixaLote
            count={selecionadas.length}
            onClose={() => setBatchModalOpen(false)}
            onConfirm={handleBaixaJustificadaEmLote}
          />
        )}
        {confirmBatchDeleteOpen && (
          <ModalExcluirLote
            count={selecionadas.length}
            onClose={() => setConfirmBatchDeleteOpen(false)}
            onConfirm={handleDeletarSelecionadas}
          />
        )}

        {selectedObrigacaoForDetail && (() => {
          const liveObrigacao = obrigacoes.find(o => o.id === selectedObrigacaoForDetail.id) || selectedObrigacaoForDetail;
          return (
            <ModalObrigacaoDetalhes
              obrigacao={liveObrigacao}
              onClose={() => setSelectedObrigacaoForDetail(null)}
              onEdit={() => {
                setEditando(liveObrigacao);
                setShowModal(true);
                setSelectedObrigacaoForDetail(null);
              }}
              onUpdate={handleUpdateObrigacao}
              onStatusChange={handleStatusChange}
              onFinalizar={(data) => handleFinalizarObrigacao(data, liveObrigacao)}
              clientes={clientes}
              funcionarios={funcionarios}
              tags={tags}
              modelos={modelos}
              userData={userData}
            />
          );
        })()}
      </AnimatePresence>

      {/* Confirmar exclusão */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
            onClick={e => { if (e.target === e.currentTarget) setConfirmDelete(null); }}>
            <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-lg shadow-2xl w-full max-w-sm p-6 text-center space-y-4">
              <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mx-auto">
                <AlertTriangle size={22} className="text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Excluir obrigação?</h3>
                <p className="text-sm text-slate-500 mt-1"><strong>{confirmDelete.titulo}</strong> será removida permanentemente.</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setConfirmDelete(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors">Cancelar</button>
                <button onClick={handleDeletar}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition-colors">Excluir</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Enviar para Portal */}
      {portalObrigacao && (() => {
        const clienteSelecionado = clientes.find(c => c.id === portalObrigacao.clienteId) ?? null;
        return (
          <EnviarParaPortalModal
            titulo={portalObrigacao.titulo}
            valorApurado={0}
            tipo="federal"
            origemCalculadora="obrigacoes"
            clienteSelecionado={clienteSelecionado}
            diaVencimentoPadrao={portalObrigacao.dataVencimento ? Number(portalObrigacao.dataVencimento.split('-')[2]) : 20}
            dataVencimentoInicial={portalObrigacao.dataVencimento}
            obrigacaoId={portalObrigacao.id}
            onClose={() => setPortalObrigacao(null)}
          />
        );
      })()}
    </div>
  );
}

interface ObrigacaoViewProps {
  obrigacoes: Obrigacao[]; tags: TagObrigacao[];
  onEditar: (t: Obrigacao) => void; onDeletar: (t: Obrigacao) => void;
  onStatusChange: (id: string, s: ObrigacaoStatus) => void;
  nomeCliente: (id?: string) => string;
  clientes?: Cliente[];
  onEnviarPortal?: (t: Obrigacao) => void;
  onSelectObrigacao: (t: Obrigacao) => void;
  userData?: any;
  canDeleteGeneratedObrigacoes?: boolean;
  modelos: ModeloObrigacaoType[];
  funcionarios: Funcionario[];
}

type ObrigacaoSortKey = 'titulo' | 'status' | 'responsavel' | 'competencia' | 'vencimento' | 'meta' | 'prioridade';

function FluxoView({
  obrigacoes, tags, onEditar, onDeletar, onStatusChange, nomeCliente,
  clientes, onEnviarPortal, onSelectObrigacao, userData, canDeleteGeneratedObrigacoes = false, modelos, funcionarios, selecionadas, onToggleSelecao, onToggleTodos
}: ObrigacaoViewProps & {
  clientes: Cliente[];
  selecionadas: string[];
  onToggleSelecao: (id: string) => void;
  onToggleTodos: () => void;
}) {
  // Removidos filtros locais pois agora são globais no Header
  const [sortConfig, setSortConfig] = useState<{ key: ObrigacaoSortKey; direction: 'asc' | 'desc' }>({
    key: 'vencimento',
    direction: 'asc',
  });

  const toggleSort = (key: ObrigacaoSortKey) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const sortedObrigacoes = useMemo(() => {
    const priorityOrder: Record<string, number> = { critico: 0, alta: 1, media: 2, baixa: 3 };
    const statusOrder: Record<string, number> = { pendente: 0, em_andamento: 1, aguardando_cliente: 2, concluido: 3 };

    const getValue = (t: Obrigacao) => {
      switch (sortConfig.key) {
        case 'titulo':
          return `${t.titulo || ''} ${nomeCliente(t.clienteId)}`.toLowerCase();
        case 'status':
          return statusOrder[t.status || 'pendente'] ?? 99;
        case 'responsavel':
          return (funcionarios.find(f => f.id === t.responsavelId)?.nome || 'Equipe').toLowerCase();
        case 'competencia':
          return t.mesCompetencia || '';
        case 'vencimento':
          return t.dataVencimento || '';
        case 'meta':
          return t.dataMeta || '';
        case 'prioridade':
          return priorityOrder[t.prioridade || 'media'] ?? 99;
        default:
          return '';
      }
    };

    return [...obrigacoes].sort((a, b) => {
      const aValue = getValue(a);
      const bValue = getValue(b);
      const result = typeof aValue === 'number' && typeof bValue === 'number'
        ? aValue - bValue
        : String(aValue).localeCompare(String(bValue), 'pt-BR');
      return sortConfig.direction === 'asc' ? result : -result;
    });
  }, [obrigacoes, sortConfig, nomeCliente, funcionarios]);

  const SortHeader = ({ sortKey, children, className = 'px-2.5 py-3.5' }: { sortKey: ObrigacaoSortKey; children: React.ReactNode; className?: string }) => (
    <th className={className}>
      <button
        type="button"
        onClick={() => toggleSort(sortKey)}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5F6368] hover:text-[var(--m3-primary)] transition-colors whitespace-nowrap"
      >
        {children}
        {sortConfig.key === sortKey
          ? (sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)
          : <ChevronUp size={12} className="opacity-30" />}
      </button>
    </th>
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="lg:hidden">
          {obrigacoes.length === 0 ? (
            <div className="py-20 text-center">
              <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-200"><ClipboardList size={24} /></div>
              <p className="text-sm text-slate-400 font-bold italic">Nenhuma obrigação gerada para os filtros atuais.</p>
              <p className="mt-1 text-[11px] font-medium text-slate-300">Ajuste a competência ou publique vínculos para gerar novos itens.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedObrigacoes.map(t => {
                const status = COLUNAS.find(s => s.id === t.status) || COLUNAS[0];
                const prio = getPrioridade(t.prioridade);
                const isVenc = isForaVenc(t);
                const vHoje = isVenceHoje(t.dataVencimento);
                return (
                  <div key={t.id} onClick={() => onSelectObrigacao(t)} className={`p-4 space-y-4 active:bg-slate-50 ${selecionadas.includes(t.id) ? 'bg-blue-50/30' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <button onClick={(e) => { e.stopPropagation(); onToggleSelecao(t.id); }} className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${selecionadas.includes(t.id) ? 'bg-blue-600 border-blue-600' : 'border-slate-200 bg-white'}`}>
                          {selecionadas.includes(t.id) && <Check size={12} className="text-white" />}
                        </button>
                        <div className="space-y-0.5">
                          <p className={`text-sm font-bold text-slate-800 ${t.status === 'concluido' ? 'line-through text-slate-400' : ''}`}>{t.titulo}</p>
                          <p className="text-[10px] font-medium text-slate-500">{nomeCliente(t.clienteId)}</p>
                        </div>
                      </div>
                      <div className={`px-2 py-0.5 rounded text-[9px] font-bold border shrink-0 ${status.bg} ${status.cor} ${status.border}`}>
                        {status.label}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-slate-50/70 border border-slate-100 rounded-lg p-2.5">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight mb-1">Competência</p>
                        <div className="text-[11px] font-bold text-slate-700">{formatCompetenciaMesAno(t.mesCompetencia)}</div>
                      </div>
                      <div className="bg-slate-50/70 border border-slate-100 rounded-lg p-2.5">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight mb-1">Vencimento</p>
                        <div className={`flex items-center gap-1 text-[11px] font-bold ${isVenc ? 'text-rose-600' : vHoje ? 'text-orange-600' : 'text-slate-700'}`}>
                          <Calendar size={10} />
                          {formatDate(t.dataVencimento) || 's/ data'}
                        </div>
                      </div>
                      <div className="bg-slate-50/70 border border-slate-100 rounded-lg p-2.5">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight mb-1">meta interna</p>
                        <div className="text-[11px] font-bold text-slate-700">{t.dataMeta ? formatDate(t.dataMeta) : 'n/a'}</div>
                      </div>
                      <div className="bg-slate-50/70 border border-slate-100 rounded-lg p-2.5">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight mb-1">Prioridade</p>
                        <div className={`flex items-center gap-1 text-[10px] font-bold ${prio.cor.replace('border-', 'text-')}`}>
                          <div className={`w-1.5 h-1.5 rounded-full ${prio.cor.replace('text-', 'bg-').replace('border-', 'bg-')}`} />
                          {prio.label}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex gap-1.5">
                        {t.idProtocolo && (
                          <span className="text-[8px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border border-slate-200 ">
                            id: {t.idProtocolo}
                          </span>
                        )}
                        {t.foiReemitida && (
                          <span className="text-[8px] font-bold bg-amber-50 text-amber-600 px-1.5 py-0.5 rounded border border-amber-100 italic">
                            reemitida
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {t.status === 'concluido' && (
                          <button onClick={(e) => { e.stopPropagation(); gerarProtocoloEntregaPDF(t, nomeCliente(t.clienteId)); }} className="p-2 bg-blue-50 text-blue-600 rounded-lg border border-blue-100">
                            <ShieldCheck size={14} />
                          </button>
                        )}
                        {((!t.modeloId && !modelos.some(m => m.titulo === t.titulo)) || canDeleteGeneratedObrigacoes) && (
                          <button onClick={(e) => { e.stopPropagation(); onDeletar(t); }} className="p-2 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="hidden lg:block w-full">
          <table className="w-full table-fixed text-left">
            <thead className="bg-[var(--m3-surface)]/80 border-b border-[#eef2f6]">
              <tr>
                <th className="pl-4 pr-1 py-3.5 w-10">
                  <button onClick={onToggleTodos} className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all ${selecionadas.length > 0 && selecionadas.length === obrigacoes.length ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)]' : 'border-[#C4C7C5] bg-white'}`}>
                    {selecionadas.length > 0 && <Check size={11} className={selecionadas.length === obrigacoes.length ? 'text-white' : 'text-[var(--m3-primary)]'} />}
                  </button>
                </th>
                <SortHeader sortKey="titulo" className="px-2 py-3.5">Obrigação / Cliente</SortHeader>
                <SortHeader sortKey="status" className="px-2.5 py-3.5 w-[108px] 2xl:w-[124px]">Status</SortHeader>
                <SortHeader sortKey="responsavel" className="px-2.5 py-3.5 w-[102px] 2xl:w-[124px]">Responsável</SortHeader>
                <SortHeader sortKey="competencia" className="px-2.5 py-3.5 w-[94px] 2xl:w-[112px]">Competência</SortHeader>
                <SortHeader sortKey="vencimento" className="px-2.5 py-3.5 w-[104px] 2xl:w-[120px]">Vencimento</SortHeader>
                <SortHeader sortKey="meta" className="px-2.5 py-3.5 w-[102px] 2xl:w-[118px] hidden min-[1420px]:table-cell">Meta interna</SortHeader>
                <SortHeader sortKey="prioridade" className="px-2.5 py-3.5 w-[90px] 2xl:w-[104px] hidden 2xl:table-cell">Prioridade</SortHeader>
                <th className="pl-2 pr-4 py-3.5 w-[76px] 2xl:w-[88px] text-[11px] font-semibold text-[#5F6368] text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {obrigacoes.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-[#5F6368] text-sm">Nenhuma obrigação gerada para os filtros atuais</td>
                </tr>
              ) : (
                sortedObrigacoes.map(t => {
                  const status = COLUNAS.find(s => s.id === t.status) || COLUNAS[0];
                  const prio = getPrioridade(t.prioridade);
                  const responsavel = funcionarios.find(f => f.id === t.responsavelId);
                  const isVenc = isForaVenc(t);
                  const vHoje = isVenceHoje(t.dataVencimento);
                  const protCurto = t.idProtocolo
                    ? (t.idProtocolo.length > 12 ? `PROT · ${t.idProtocolo.slice(-4)}` : t.idProtocolo)
                    : '';
                  return (
                    <tr key={t.id}
                      onClick={() => onSelectObrigacao(t)}
                      className={`hover:bg-[var(--m3-surface)]/80 transition-colors group cursor-pointer ${selecionadas.includes(t.id) ? 'bg-[var(--m3-primary-container)]/20' : ''}`}>
                      <td className="pl-4 pr-1 py-3.5 align-middle">
                        <button onClick={(e) => { e.stopPropagation(); onToggleSelecao(t.id); }} className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all ${selecionadas.includes(t.id) ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)]' : 'border-[#C4C7C5] bg-white group-hover:border-[var(--m3-primary)]'}`}>
                          {selecionadas.includes(t.id) && <Check size={11} className="text-white" />}
                        </button>
                      </td>
                      <td className="px-2 py-3.5 align-middle min-w-0">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p
                              title={t.titulo}
                              className={`text-[13px] font-semibold text-[var(--m3-on-surface)] truncate flex items-center gap-1 min-w-0 ${t.status === 'concluido' ? 'line-through text-[#8E9196]' : ''}`}
                            >
                              <span className="truncate">{t.titulo}</span>
                              {t.modeloId && (
                                <span title="Item vinculado à Lista (Bloqueado)" className="shrink-0">
                                  <Lock size={11} className="text-[#8E9196]" />
                                </span>
                              )}
                            </p>
                            {protCurto && (
                              <span
                                className="shrink-0 text-[10px] font-medium bg-[var(--m3-surface-low)] text-[#5F6368] px-2 py-0.5 rounded-full tabular-nums"
                                title={`Protocolo: ${t.idProtocolo}`}
                              >
                                {protCurto}
                              </span>
                            )}
                            {t.foiReemitida && (
                              <span className="shrink-0 text-[10px] font-semibold bg-[#FEF7E0] text-[#B06000] px-2 py-0.5 rounded-full" title="Esta obrigação foi reemitida com juros/multas">
                                Reemitida
                              </span>
                            )}
                          </div>

                          <p
                            title={nomeCliente(t.clienteId)}
                            className="text-[11.5px] font-medium text-[#5F6368] truncate"
                          >
                            {nomeCliente(t.clienteId)}
                          </p>

                          {(() => {
                            const semPagamento = isObrigacaoSemPagamento(t);
                            const mostrarPago = Boolean(t.pagoPeloCliente && !semPagamento);
                            const dataCiencia = getDataCienciaCliente(t);
                            const solAtualizacao = getSolicitacaoAtualizacaoGuiaPendente(t);
                            const cienciaTooltip = dataCiencia && dataCiencia !== 'confirmado'
                              ? `O cliente visualizou este documento no portal em ${new Date(dataCiencia).toLocaleString('pt-BR')}`
                              : 'O cliente visualizou este documento no portal';
                            if (!mostrarPago && !solAtualizacao && !(t.status === 'concluido' && !t.semMovimento)) return null;
                            return (
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                {solAtualizacao && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#B06000] bg-[#FEF7E0] px-2 py-0.5 rounded-full whitespace-nowrap"
                                    title={
                                      solAtualizacao.novaDataPagamento
                                        ? `Cliente solicitou atualização da guia para ${formatDate(solAtualizacao.novaDataPagamento)}${solAtualizacao.observacao ? ` · ${solAtualizacao.observacao}` : ''}`
                                        : 'Cliente solicitou atualização da guia vencida'
                                    }
                                  >
                                    <RefreshCw size={10} className="shrink-0" />
                                    Atualização solicitada
                                    {solAtualizacao.novaDataPagamento ? ` · ${formatDate(solAtualizacao.novaDataPagamento)}` : ''}
                                  </span>
                                )}
                                {mostrarPago && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--m3-primary)] bg-[var(--m3-primary-container)]/60 px-2 py-0.5 rounded-full whitespace-nowrap">
                                    Pago
                                  </span>
                                )}
                                {t.status === 'concluido' && !t.semMovimento && (
                                  dataCiencia ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--m3-success)] bg-[var(--m3-success-container)] px-2 py-0.5 rounded-full whitespace-nowrap" title={cienciaTooltip}>
                                      Visualizado
                                    </span>
                                  ) : (
                                    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${t.dataVencimento && (new Date(t.dataVencimento).getTime() - new Date().getTime() < 48 * 3600000)
                                      ? 'bg-[#FCE8E6] text-[#B3261E]'
                                      : 'bg-[#FEF7E0] text-[#B06000]'
                                      }`} title="O cliente ainda não clicou em visualizar no portal dele">
                                      <EyeOff size={10} className="shrink-0" /> Ciência Pendente
                                    </span>
                                  )
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="px-2.5 py-3.5 align-middle">
                        <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${status.bg} ${status.cor}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-2.5 py-3.5 align-middle min-w-0">
                        <span title={responsavel?.nome || 'Equipe'} className="block truncate text-xs font-medium text-[var(--m3-on-surface-variant)]">
                          {responsavel?.nome || 'Equipe'}
                        </span>
                      </td>
                      <td className="px-2.5 py-3.5 align-middle">
                        <span className="inline-flex items-center rounded-full bg-[var(--m3-surface-low)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-on-surface-variant)] tabular-nums whitespace-nowrap">
                          {formatCompetenciaMesAno(t.mesCompetencia)}
                        </span>
                      </td>
                      <td className="px-2.5 py-3.5 align-middle">
                        <div className="flex flex-col">
                          <span className={`text-xs font-semibold tabular-nums whitespace-nowrap ${isVenc ? 'text-[var(--m3-error)]' : vHoje ? 'text-[#B06000]' : 'text-[var(--m3-on-surface)]'}`}>
                            {formatDate(t.dataVencimento) || 'S/ Data'}
                          </span>
                          {t.dataMeta && (
                            <span className={`min-[1420px]:hidden text-[10px] font-medium tabular-nums whitespace-nowrap ${isForaMeta(t) ? 'text-[var(--m3-success)]' : 'text-[#5F6368]'}`}>
                              Meta {formatDate(t.dataMeta)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-3.5 align-middle hidden min-[1420px]:table-cell">
                        <span className={`text-xs font-medium tabular-nums whitespace-nowrap ${isForaMeta(t) ? 'text-[var(--m3-success)]' : 'text-[#5F6368]'}`}>
                          {t.dataMeta ? formatDate(t.dataMeta) : '--'}
                        </span>
                      </td>
                      <td className="px-2.5 py-3.5 align-middle hidden 2xl:table-cell">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${prio.cor}`}>
                          {prio.label}
                        </span>
                      </td>
                      <td className="pl-2 pr-4 py-3.5 align-middle text-right">
                        <div className="flex items-center justify-end gap-1">
                          {t.status === 'concluido' && (
                            <button onClick={(e) => { e.stopPropagation(); gerarProtocoloEntregaPDF(t, nomeCliente(t.clienteId)); }} title={t.foiReemitida ? "Imprimir Protocolo (Guia Reemitida)" : "Imprimir Protocolo Digital"} className={`p-1.5 rounded-full transition-colors ${t.foiReemitida ? 'text-[#B06000] bg-[#FEF7E0] hover:brightness-95' : 'text-[var(--m3-primary)] bg-[var(--m3-primary-container)]/60 hover:bg-[var(--m3-primary-container)]'}`}>
                              <ShieldCheck size={14} />
                            </button>
                          )}
                          {(!t.modeloId && !modelos.some(m => m.titulo === t.titulo)) || canDeleteGeneratedObrigacoes ? (
                            <button onClick={(e) => { e.stopPropagation(); onDeletar(t); }} className="p-1.5 text-[#8E9196] hover:text-[var(--m3-error)] hover:bg-[var(--m3-error-container)] rounded-full transition-colors"><Trash2 size={14} /></button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// (CalendarioView removido em favor do MiniCalendarioFiltro no Header)

// ── Central de Configurações ─────────────────────────────────
interface ConfiguracoesViewProps {
  tags: TagObrigacao[];
  modelos: ModeloObrigacaoType[];
  clientes: Cliente[];
  obrigacoes: Obrigacao[];
  funcionarios: Funcionario[];
  vinculos: VinculoObrigacao[];
  onUsarModelo: (m: ModeloObrigacaoType) => void;
  onVincularEmMassa: (key: string) => void;
  onAbrirPainelNaCompetencia: (competencia: string) => void;
  onNovaModelo: () => void;
  userData: any;
  vincularInitialKey?: string;
}

function ConfiguracoesView({ modelos, vinculos, clientes, obrigacoes, funcionarios, tags, userData, onUsarModelo, onVincularEmMassa, onAbrirPainelNaCompetencia, onNovaModelo, vincularInitialKey }: ConfiguracoesViewProps) {
  const [activeTab, setActiveTab] = useState<'modelos' | 'vincular'>('modelos');

  useEffect(() => {
    if (vincularInitialKey) {
      setActiveTab('vincular');
    }
  }, [vincularInitialKey]);

  return (
    <div className="flex flex-col">
      <div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <button
              onClick={() => setActiveTab('modelos')}
              className={`w-full sm:w-auto px-6 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${activeTab === 'modelos' ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/10' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 hover:text-blue-600'}`}
            >
              <Library size={14} /> Cadastros e Regras
            </button>
            <button
              onClick={() => setActiveTab('vincular')}
              className={`w-full sm:w-auto px-6 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${activeTab === 'vincular' ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/10' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 hover:text-blue-600'}`}
            >
              <Zap size={14} /> Vincular obrigações
            </button>
          </div>

          <button
            onClick={onNovaModelo}
            className="flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-xs font-semibold text-white shadow-sm shadow-blue-500/10 transition-all hover:bg-blue-700 active:scale-95"
          >
            <Plus size={16} />
            <span>Novo modelo</span>
          </button>
        </div>
      </div>

      <div className="flex-1 pt-6">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'modelos' && (
            <ModelosTab
              modelos={modelos}
              clientes={clientes}
              funcionarios={funcionarios}
              vinculos={vinculos}
              onUsar={onUsarModelo}
              onVincularEmMassa={(id) => {
                onVincularEmMassa(id);
                setActiveTab('vincular');
              }}
              userData={userData}
            />
          )}
          {activeTab === 'vincular' && (
            <div className="bg-white rounded-xl p-4 md:p-8 border border-slate-200 shadow-sm overflow-hidden">
              <VinculadorTab
                modelos={modelos}
                clientes={clientes}
                obrigacoes={obrigacoes}
                userData={userData}
                onBack={() => setActiveTab('modelos')}
                onPublicado={onAbrirPainelNaCompetencia}
                embedded={true}
                initialKey={vincularInitialKey}
              />
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}

// ── Aba: Dicionário de Etiquetas (Tags) ──────────────────────
function TagsTab({ tags, userData }: { tags: TagObrigacao[]; userData: any }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagObrigacao | null>(null);
  const [filter, setFilter] = useState('');

  const filteredTags = tags.filter(t =>
    t.nome.toLowerCase().includes(filter.toLowerCase())
  );

  const handleDelete = async (id: string, nome: string) => {
    if (!window.confirm(`Tem certeza que deseja excluir a etiqueta "${nome}"?`)) return;
    try {
      await deleteDoc(doc(db, 'tags_obrigacoes', id));
      const effectiveId = userData?.officeId || userData?.uid;
      sendNotification(effectiveId, 'Etiqueta Removida', `A etiqueta "${nome}" foi excluída.`, 'info');
    } catch (e: any) {
      console.error(e);
      const effectiveId = userData?.officeId || userData?.uid;
      if (e.code === 'permission-denied') {
        toast.error('Erro de permissão ao excluir etiqueta.');
      } else {
        sendNotification(effectiveId, 'Erro', 'Não foi possível excluir a etiqueta.', 'error');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Dicionário de Etiquetas</h3>
          <p className="text-sm text-slate-500 font-medium">Gerencie as cores e categorias das suas obrigações</p>
        </div>
        <button
          onClick={() => { setEditingTag(null); setModalOpen(true); }}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/20 active:scale-95 text-sm"
        >
          <Plus size={18} /> Nova Etiqueta
        </button>
      </div>

      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
          <Search size={18} />
        </span>
        <input
          type="text"
          placeholder="Buscar etiquetas..."
          value={filter}
          onChange={e => setFilter(e.target.value)}
          className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-11 pr-4 py-3 text-sm font-medium text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-all"
        />
      </div>

      {filteredTags.length === 0 ? (
        <div className="py-20 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
          <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center mx-auto mb-4 shadow-sm border border-slate-100">
            <Tag size={28} className="text-slate-300" />
          </div>
          <p className="text-slate-500 font-bold">Nenhuma etiqueta encontrada</p>
          <p className="text-xs text-slate-400 mt-1 font-medium">Crie uma nova etiqueta para organizar suas obrigações</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredTags.map(tag => (
            <div
              key={tag.id}
              className="group bg-white p-4 rounded-lg border border-slate-200 hover:border-blue-200 hover:shadow-md transition-all flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-4 h-4 rounded-full"
                  style={{ backgroundColor: tag.cor }}
                />
                <span className="text-sm font-bold text-slate-700">{tag.nome}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => { setEditingTag(tag); setModalOpen(true); }}
                  className="p-2 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-lg transition-colors"
                >
                  <Edit2 size={16} />
                </button>
                <button
                  onClick={() => handleDelete(tag.id, tag.nome)}
                  className="p-2 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <TagFormModal
          tag={editingTag}
          onClose={() => setModalOpen(false)}
          userData={userData}
        />
      )}
    </div>
  );
}

function TagFormModal({ tag, onClose, userData }: { tag: TagObrigacao | null; onClose: () => void; userData: any }) {
  const { currentUser } = useAuth();
  const isEditing = !!tag;
  const [nome, setNome] = useState(tag?.nome || '');
  const [cor, setCor] = useState(tag?.cor || '#3b82f6');
  const [salvando, setSalvando] = useState(false);

  const colors = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
    '#8b5cf6', '#ec4899', '#06b6d4', '#475569',
    '#f43f5e', '#a855f7', '#6366f1', '#22c55e'
  ];

  const handleSalvar = async () => {
    if (!nome.trim()) return;
    setSalvando(true);
    const user = currentUser;
    if (!user) return;
    const effectiveId = userData?.officeId || user.uid;

    try {
      const payload = {
        nome: nome.trim(),
        cor,
        userId: userData.officeId || user.uid,
        updatedAt: serverTimestamp()
      };

      if (isEditing) {
        await updateDoc(doc(db, 'tags_obrigacoes', tag.id), payload);
        sendNotification(effectiveId, 'Etiqueta Atualizada', `"${nome}" foi salva com sucesso.`, 'success');
      } else {
        await addDoc(collection(db, 'tags_obrigacoes'), {
          ...payload,
          createdAt: serverTimestamp()
        });
        sendNotification(effectiveId, 'Nova Etiqueta', `"${nome}" adicionada ao dicionário.`, 'success');
      }
      onClose();
    } catch (e: any) {
      console.error(e);
      if (e.code === 'permission-denied') {
        toast.error('Erro de permissão ao salvar etiqueta.');
      } else {
        toast.error('Erro ao salvar etiqueta. Tente novamente.');
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[300] flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden text-slate-800">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-800">{isEditing ? 'Editar Etiqueta' : 'Nova Etiqueta'}</h3>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-400"><X size={20} /></button>
        </div>
        <div className="p-6 space-y-6">
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-2">Nome da Etiqueta</label>
            <input
              autoFocus
              type="text"
              value={nome}
              onChange={e => setNome(e.target.value)}
              placeholder="Ex: Urgente, Auditoria..."
              className="w-full border border-slate-200 rounded-lg px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all placeholder:text-slate-300"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-3">Selecione uma Cor</label>
            <div className="grid grid-cols-6 gap-3">
              {colors.map(c => (
                <button
                  key={c}
                  onClick={() => setCor(c)}
                  className={`w-10 h-10 rounded-xl transition-all flex items-center justify-center ${cor === c ? 'scale-90 ring-4 ring-offset-2 ring-blue-500/20 shadow-lg' : 'hover:scale-105'}`}
                  style={{ backgroundColor: c }}
                >
                  {cor === c && <Check size={18} className="text-white" />}
                </button>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-slate-50 flex items-center gap-3">
              <input
                type="color"
                value={cor}
                onChange={e => setCor(e.target.value)}
                className="w-8 h-8 rounded-lg cursor-pointer border-none p-0 bg-transparent"
              />
              <span className="text-[10px] font-bold text-slate-400 italic">Cor Personalizada</span>
            </div>
          </div>
        </div>
        <div className="p-6 bg-slate-50/50 flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 text-sm font-bold text-slate-500 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors">Cancelar</button>
          <button
            disabled={!nome.trim() || salvando}
            onClick={handleSalvar}
            className="flex-[2] py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-lg transition-all shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {salvando ? <RefreshCw className="animate-spin" size={18} /> : <span>{isEditing ? 'Salvar Edição' : 'Criar Etiqueta'}</span>}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Aba: Modelos ─────────────────────────────────────────────
function ModelosTab({ modelos, clientes, funcionarios, vinculos, onUsar, onVincularEmMassa, userData }: { modelos: ModeloObrigacaoType[]; clientes: Cliente[]; funcionarios: Funcionario[]; vinculos: VinculoObrigacao[]; onUsar: (m: ModeloObrigacaoType) => void; onVincularEmMassa?: (key: string) => void; userData: any }) {
  const { currentUser } = useAuth();
  const departamentos = useDepartamentosData();
  const [filtro, setFiltro] = useState('');
  const [filtroDepartamentoBiblioteca, setFiltroDepartamentoBiblioteca] = useState('');
  const [editando, setEditando] = useState<ModeloObrigacaoType | null>(null);
  const [visualizando, setVisualizando] = useState<ModeloObrigacaoType | null>(null);
  const [modeloVinculos, setModeloVinculos] = useState<ModeloObrigacaoType | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [confirmDelMod, setConfirmDelMod] = useState<ModeloObrigacaoType | null>(null);

  const effectiveUserId = userData?.officeId || currentUser?.uid;
  const isOfficeOwner = !!currentUser?.uid && currentUser.uid === effectiveUserId;
  const isAdmin = userData?.role === 'admin' || isOfficeOwner || !userData?.role; // O dono do escritório também administra os cadastros.
  const [gerandoPadrao, setGerandoPadrao] = useState(false);
  const canEditModelos = userData?.role !== 'viewer';


  const handleEdit = (m: ModeloObrigacaoType) => { setEditando(m); setShowForm(true); };
  const handleDelete = async () => {
    if (!confirmDelMod) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'modelos_obrigacoes', confirmDelMod.id));
      vinculos
        .filter(vinculo => vinculo.modeloId === confirmDelMod.id)
        .forEach(vinculo => batch.delete(doc(db, 'vinculos_obrigacoes', vinculo.id)));
      await batch.commit();
      toast.success('Cadastro da obrigação e seus vínculos foram excluídos.');
      setConfirmDelMod(null);
    } catch (error) {
      console.error('Erro ao excluir cadastro da obrigação:', error);
      toast.error('Não foi possível excluir o cadastro da obrigação.');
    }
  };

  const modelosFiltrados = modelos.filter(m => {
    const matchTexto = (m.titulo || '').toLowerCase().includes(filtro.toLowerCase()) || (m.apelido || '').toLowerCase().includes(filtro.toLowerCase());
    const matchDepartamento = !filtroDepartamentoBiblioteca || (m.departamentoPrincipal || '').toLowerCase().trim() === filtroDepartamentoBiblioteca.toLowerCase().trim();
    return matchTexto && matchDepartamento;
  });

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold text-[var(--m3-on-surface)] text-[17px]">Cadastros de obrigações</h3>
        <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">Cada cadastro tem uma regra de geração. Ele só vira obrigação quando estiver vinculado a um cliente.</p>
      </div>

      <div className="m3-card p-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Esquerda: Busca + Select de Departamento */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0 max-w-md">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
              <input
                type="text"
                value={filtro}
                onChange={e => setFiltro(e.target.value)}
                placeholder="Filtrar por nome ou apelido..."
                className="m3-input-pill w-full pl-10 pr-4"
              />
            </div>
            <select
              value={filtroDepartamentoBiblioteca}
              onChange={e => setFiltroDepartamentoBiblioteca(e.target.value)}
              className="m3-select-pill w-full sm:w-auto shrink-0"
            >
              <option value="">Todos os departamentos</option>
              {departamentos.map(d => <option key={d.id} value={d.nome}>{d.nome}</option>)}
            </select>
          </div>

          {/* Direita: Criar modelos padrão + Exportar PDF na mesma linha */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                disabled={gerandoPadrao}
                onClick={async () => {
                  const effectiveId = userData?.officeId || userData?.uid;
                  if (!effectiveId) {
                    toast.error('Erro: Usuário não identificado para gerar padrões.');
                    return;
                  }

                  setGerandoPadrao(true);
                  try {
                    // Executa ambos em paralelo
                    await Promise.all([
                      seedObrigacoesPadrao(effectiveId, true),
                      seedProcessosPadrao(effectiveId, true)
                    ]);
                  } catch (error) {
                    console.error('Erro ao gerar modelos padrão:', error);
                    // O erro já é tratado internamente nos services com toasts, mas garantimos aqui também se necessário
                  } finally {
                    setGerandoPadrao(false);
                  }
                }}
                className="m3-btn-outlined h-9 px-3.5 text-xs whitespace-nowrap disabled:opacity-50"
              >
                {gerandoPadrao ? (
                  <RefreshCw size={14} className="animate-spin text-amber-500" />
                ) : (
                  <Zap size={14} className="text-amber-500" />
                )}
                {gerandoPadrao ? 'Gerando...' : 'Criar modelos padrão'}
              </button>
            )}
            <button
              type="button"
              onClick={() => gerarBibliotecaObrigacoesPDF(modelosFiltrados, filtroDepartamentoBiblioteca)}
              className="m3-btn-tonal h-9 px-3.5 text-xs whitespace-nowrap"
            >
              <Download size={14} /> Exportar PDF
            </button>
          </div>
        </div>
      </div>

      <div className="m3-card overflow-hidden">
        <div className="lg:hidden">
          {modelosFiltrados.length === 0 ? (
            <div className="py-20 text-center">
              <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-200"><FileText size={24} /></div>
              <p className="text-sm text-slate-400 font-bold italic">Nenhum modelo encontrado.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {modelosFiltrados.map(m => {
                const qtdVinculos = vinculos.filter(v => v.modeloId === m.id && v.status === 'ativo').length;
                const cobertura = clientes.length ? Math.round((qtdVinculos / clientes.length) * 100) : 0;
                return (
                  <div key={m.id} onClick={() => setVisualizando(m)} className="p-4 space-y-4 active:bg-slate-50">
                    <div className="space-y-2">
                      <p className="text-base font-bold text-slate-800 leading-tight">{m.titulo}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {m.regimes?.slice(0, 3).map(r => (
                          <span key={r} className="text-[9px] font-bold text-slate-400 border border-slate-200 px-2 py-1 rounded-lg">{r}</span>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Tipo / Dep.</p>
                        <p className="mt-1 text-sm font-bold text-slate-700">{m.departamentoPrincipal || 'Geral'}</p>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">{m.tipoObrigacao === 'Pagamento' ? 'Tributo' : 'AcessÃ³ria'}</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">FrequÃªncia</p>
                        <span className={`mt-2 inline-flex px-2.5 py-1 rounded-lg text-[10px] font-bold border ${m.recorrencia === 'mensal' ? 'bg-blue-50 text-blue-700 border-blue-100' : 'bg-white text-slate-600 border-slate-200'}`}>
                          {m.recorrencia === 'mensal' ? 'Mensal' : (m.recorrencia === 'anual' ? 'Anual' : 'Ãšnica')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex -space-x-2">
                          {[...Array(Math.min(3, qtdVinculos))].map((_, i) => (
                            <div key={i} className="w-6 h-6 rounded-full border-2 border-white bg-slate-200 flex items-center justify-center text-[8px] font-bold text-slate-500">
                              <Users size={9} />
                            </div>
                          ))}
                        </div>
                        <span className="text-xs font-bold text-slate-700">{qtdVinculos} de {clientes.length} <span className="text-[10px] text-slate-400">empresas</span></span>
                      </div>
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                        <div className={cobertura === 100 ? 'h-full bg-emerald-500' : 'h-full bg-blue-500'} style={{ width: `${cobertura}%` }} />
                      </div>

                      {canEditModelos && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button onClick={(e) => { e.stopPropagation(); setModeloVinculos(m); }} title="Gerenciar vínculos"
                            className="p-2 bg-slate-50 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-xl transition-all active:scale-95">
                            <LinkIcon size={14} />
                          </button>
                          {isAdmin && (
                            <button onClick={(e) => { e.stopPropagation(); onVincularEmMassa?.(`modelo:${m.id}`); }} title="Vincular obrigações"
                              className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl transition-all active:scale-95">
                              <Zap size={14} />
                            </button>
                          )}
                          <button onClick={(e) => { e.stopPropagation(); setEditando(m); setShowForm(true); }} title="Editar Regras"
                            className="p-2 bg-slate-50 hover:bg-slate-900 text-slate-400 hover:text-white rounded-xl transition-all shadow-sm">
                            <Edit2 size={14} />
                          </button>
                          {isAdmin && (
                            <button onClick={(e) => { e.stopPropagation(); setConfirmDelMod(m); }} title="Excluir"
                              className="p-2 bg-slate-50 hover:bg-rose-600 text-slate-400 hover:text-white rounded-xl transition-all">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="px-6 py-4 text-[10px] font-bold text-slate-400 ">Obrigação / Atividade</th>
                <th className="px-6 py-4 text-[10px] font-bold text-slate-400 ">Tipo / Dep.</th>
                <th className="px-4 py-4 text-[10px] font-bold text-slate-400 ">Frequência</th>
                <th className="px-4 py-4 text-[10px] font-bold text-slate-400 ">Vínculos Ativos</th>
                {canEditModelos && <th className="px-6 py-4 text-[10px] font-bold text-slate-400 text-right">Ações Rápidas</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {modelosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={canEditModelos ? 5 : 4} className="py-20 text-center">
                    <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-200"><FileText size={24} /></div>
                    <p className="text-sm text-slate-400 font-bold italic">Nenhum modelo encontrado.</p>
                  </td>
                </tr>
              ) : modelosFiltrados.map(m => {
                const qtdVinculos = vinculos.filter(v => v.modeloId === m.id && v.status === 'ativo').length;
                const cobertura = clientes.length ? Math.round((qtdVinculos / clientes.length) * 100) : 0;
                return (
                  <tr key={m.id} onClick={() => setVisualizando(m)} className="hover:bg-slate-50/50 transition-colors cursor-pointer">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-800">{m.titulo}</p>
                          <div className="flex gap-1 mt-1">
                            {m.regimes?.slice(0, 3).map(r => (
                              <span key={r} className="text-[8px] font-bold text-slate-400 border border-slate-200 px-1 rounded ">{r}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-[10px] font-bold text-slate-600 ">{m.departamentoPrincipal || 'Geral'}</p>
                      <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">{m.tipoObrigacao === 'Pagamento' ? 'Tributo' : 'Acessória'}</p>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`px-2 py-1 rounded-lg text-[9px] font-bold border ${m.recorrencia === 'mensal' ? 'bg-blue-50 text-blue-700 border-blue-100' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                        {m.recorrencia === 'mensal' ? 'Mensal' : (m.recorrencia === 'anual' ? 'Anual' : 'Única')}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <div className="flex -space-x-2">
                          {[...Array(Math.min(3, qtdVinculos))].map((_, i) => (
                            <div key={i} className="w-5 h-5 rounded-full border-2 border-white bg-slate-200 flex items-center justify-center text-[8px] font-bold text-slate-500">
                              <Users size={8} />
                            </div>
                          ))}
                        </div>
                        <div className="min-w-[88px]">
                          <span className="text-xs font-bold text-slate-700">{qtdVinculos} de {clientes.length}</span>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div className={cobertura === 100 ? 'h-full bg-emerald-500' : 'h-full bg-blue-500'} style={{ width: `${cobertura}%` }} />
                          </div>
                        </div>
                      </div>
                    </td>
                    {canEditModelos && (
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={(e) => { e.stopPropagation(); setModeloVinculos(m); }} title="Gerenciar vínculos"
                            className="p-2 bg-slate-50 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-xl transition-all active:scale-95">
                            <LinkIcon size={14} />
                          </button>
                          {isAdmin && (
                            <button onClick={() => onVincularEmMassa?.(`modelo:${m.id}`)} title="Vincular obrigações"
                              className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl transition-all active:scale-95">
                              <Zap size={14} />
                            </button>
                          )}
                          <button onClick={(e) => { e.stopPropagation(); setEditando(m); setShowForm(true); }} title="Editar Regras"
                            className="p-2 bg-slate-50 hover:bg-slate-900 text-slate-400 hover:text-white rounded-xl transition-all shadow-sm">
                            <Edit2 size={14} />
                          </button>
                          {isAdmin && (
                            <button onClick={(e) => { e.stopPropagation(); setConfirmDelMod(m); }} title="Excluir"
                              className="p-2 bg-slate-50 hover:bg-rose-600 text-slate-400 hover:text-white rounded-xl transition-all">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>



      {/* Modais e Drawers */}
      <AnimatePresence>
        {visualizando && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[280] flex justify-end"
            onClick={() => setVisualizando(null)}
          >
            <motion.aside
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ type: 'spring', damping: 28, stiffness: 220 }}
              className="w-full max-w-md bg-white h-full shadow-2xl p-6 overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <p className="text-[10px] font-bold text-blue-600 mb-2">Visualização da Biblioteca</p>
                  <h3 className="text-xl font-bold text-slate-900 leading-tight">{visualizando.titulo}</h3>
                  <p className="text-xs text-slate-500 mt-2">{visualizando.descricao || 'Sem descricao cadastrada.'}</p>
                </div>
                <button onClick={() => setVisualizando(null)} className="p-2 rounded-lg hover:bg-slate-100 text-slate-400">
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 py-5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400">Departamento</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">{visualizando.departamentoPrincipal || 'Geral'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[9px] font-bold text-slate-400 ">Tipo</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">{visualizando.tipoObrigacao === 'Pagamento' ? 'Tributo' : 'Acessória'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[9px] font-bold text-slate-400 ">Frequência</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">{visualizando.recorrencia === 'nenhuma' ? 'Única' : visualizando.recorrencia}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[9px] font-bold text-slate-400 ">Prioridade</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">{visualizando.prioridade === 'media' ? 'Média' : (visualizando.prioridade === 'alta' ? 'Alta' : (visualizando.prioridade === 'baixa' ? 'Baixa' : visualizando.prioridade))}</p>
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 mb-2">Regimes compatíveis</p>
                  <div className="flex flex-wrap gap-2">
                    {(visualizando.regimes?.length ? visualizando.regimes : ['Todos']).map(r => (
                      <span key={r} className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 text-[10px] font-bold ">{r}</span>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-bold text-slate-400 mb-2">Checklist padrao</p>
                  <div className="space-y-2">
                    {visualizando.checklist?.length ? visualizando.checklist.map(item => (
                      <div key={item.id} className="flex items-center gap-2 p-2 rounded-lg border border-slate-100 bg-slate-50 text-xs font-semibold text-slate-600">
                        <CheckSquare size={13} className="text-blue-500" />
                        {item.texto}
                      </div>
                    )) : <p className="text-xs text-slate-400 italic">Nenhum item de checklist cadastrado.</p>}
                  </div>
                </div>
              </div>

              {canEditModelos && (
                <button
                  onClick={() => { setEditando(visualizando); setVisualizando(null); setShowForm(true); }}
                  className="w-full mt-8 py-3 bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-800 transition-all"
                >
                  <Edit2 size={14} /> Editar Regras
                </button>
              )}
            </motion.aside>
          </motion.div>
        )}
        {showForm && <ModeloFormModal modelo={editando} userData={userData} onClose={() => { setShowForm(false); setEditando(null); }} />}

        {modeloVinculos && (
          <VinculosModeloDrawer
            modelo={modeloVinculos}
            clientes={clientes}
            funcionarios={funcionarios}
            vinculos={vinculos}
            userData={userData}
            onClose={() => setModeloVinculos(null)}
          />
        )}

        {confirmDelMod && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
            onClick={e => { if (e.target === e.currentTarget) setConfirmDelMod(null); }}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              className="bg-white rounded-lg shadow-2xl w-full max-w-sm p-6 text-center space-y-4">
              <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mx-auto text-rose-600"><AlertTriangle size={24} /></div>
              <div>
                <p className="font-bold text-slate-900 text-lg">Excluir cadastro da obrigação?</p>
                <p className="text-sm text-slate-500 mt-1 italic">“{confirmDelMod.titulo}” e todos os seus vínculos serão removidos. As obrigações já geradas serão preservadas no histórico.</p>
              </div>
              <div className="flex gap-3 mt-2">
                <button onClick={() => setConfirmDelMod(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
                <button onClick={handleDelete} className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold">Confirmar Exclusão</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Aba: Biblioteca Auxiliar ──────────────────────────────────
// Removida por solicitação do usuário para priorizar o fluxo principal de modelos e vínculos.

// ── Aba: Vinculador em Massa ─────────────────────────────────
function VinculadorTab({ modelos, clientes, obrigacoes, userData, initialKey = '', onBack, onPublicado, embedded = false }: { modelos: ModeloObrigacaoType[]; clientes: Cliente[]; obrigacoes: Obrigacao[]; userData: any; initialKey?: string; onBack: () => void; onPublicado?: (competencia: string) => void; embedded?: boolean }) {
  const { currentUser } = useAuth();
  const departamentos = useDepartamentosData();
  const [selectedModeloIds, setSelectedModeloIds] = useState<string[]>([]);
  const [selectedClienteIds, setSelectedClienteIds] = useState<string[]>([]);
  const [searchModelo, setSearchModelo] = useState('');
  const [filtroDepartamentoModelo, setFiltroDepartamentoModelo] = useState('');
  const [searchCliente, setSearchCliente] = useState('');
  const [dataInicio, setDataInicio] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    d.setDate(1);
    return d.toISOString().substring(0, 7); // YYYY-MM
  });
  const [gerando, setGerando] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sucesso, setSucesso] = useState(0);
  const [vinculosAtivos, setVinculosAtivos] = useState<VinculoObrigacao[]>([]);
  const [searchVinculo, setSearchVinculo] = useState('');
  const [competenciaManual, setCompetenciaManual] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    d.setDate(1);
    return d.toISOString().substring(0, 7);
  });
  const [processandoCompetencia, setProcessandoCompetencia] = useState(false);
  const [processandoVinculoId, setProcessandoVinculoId] = useState<string | null>(null);
  const [ultimoProcessamentoManual, setUltimoProcessamentoManual] = useState<{
    competencia: string;
    geradas: number;
    puladas: number;
    erros: number;
    processedAt: string;
  } | null>(null);

  useEffect(() => {
    const user = currentUser;
    if (!user) return;
    const effectiveId = userData?.officeId || user.uid;
    const q = query(collection(db, 'vinculos_obrigacoes'), where('userId', '==', effectiveId));
    return onSnapshot(q, snap => {
      setVinculosAtivos(snap.docs.map(d => ({ id: d.id, ...d.data() } as VinculoObrigacao)));
    });
  }, [userData?.officeId]);

  const toggleAutoGenerate = async (vinculoId: string, currentState: boolean) => {
    try {
      await updateDoc(doc(db, 'vinculos_obrigacoes', vinculoId), {
        autoGenerate: !currentState,
        updatedAt: serverTimestamp()
      });
      toast.success(!currentState ? 'Automação ativada' : 'Automação desativada');
    } catch (e) {
      toast.error('Erro ao atualizar vínculo');
    }
  };

  const removerVinculo = async (vinculoId: string) => {
    if (!confirm('Deseja realmente remover este vínculo automático? As obrigações já geradas não serão excluídas.')) return;
    try {
      await deleteDoc(doc(db, 'vinculos_obrigacoes', vinculoId));
      toast.success('Vínculo removido');
    } catch (e) {
      toast.error('Erro ao remover vínculo');
    }
  };

  // Inicialização se vier de um atalho
  useEffect(() => {
    if (initialKey) {
      const [type, id] = initialKey.split(':');
      if (type === 'modelo') {
        setSelectedModeloIds([id]);
      }
    }
  }, [initialKey]);

  const modelosFiltrados = useMemo(() => {
    return modelos.filter(m => {
      const matchTexto = !searchModelo || m.titulo.toLowerCase().includes(searchModelo.toLowerCase()) || m.apelido?.toLowerCase().includes(searchModelo.toLowerCase());
      const matchDept = !filtroDepartamentoModelo || (m.departamentoPrincipal || '').toLowerCase().trim() === filtroDepartamentoModelo.toLowerCase().trim();
      return matchTexto && matchDept;
    });
  }, [modelos, searchModelo, filtroDepartamentoModelo]);

  const clientesFiltrados = useMemo(() => {
    if (!searchCliente) return clientes;
    const term = searchCliente.toLowerCase();
    return clientes.filter(c => c.nome_empresa.toLowerCase().includes(term) || c.cnpj?.includes(term));
  }, [clientes, searchCliente]);

  const modelosSelecionados = modelos.filter(m => selectedModeloIds.includes(m.id));
  const clientesSelecionados = clientes.filter(c => selectedClienteIds.includes(c.id));
  const competenciaPreGeracaoGlobal = useMemo(() => getCompetenciaPreGeracaoFrontend(new Date(), 10), []);
  const resumoAutomacao = useMemo(() => {
    const ativos = vinculosAtivos.filter(v => v.autoGenerate !== false && v.status === 'ativo').length;
    const pausados = vinculosAtivos.filter(v => v.autoGenerate === false || v.status !== 'ativo').length;
    return {
      ativos,
      pausados,
      proximaCompetencia: competenciaPreGeracaoGlobal || addMonthsToCompetencia(dataInicio, 0),
      janelaAberta: !!competenciaPreGeracaoGlobal,
    };
  }, [competenciaPreGeracaoGlobal, dataInicio, vinculosAtivos]);
  const vinculosFiltrados = useMemo(() => {
    const term = searchVinculo.toLowerCase().trim();
    if (!term) return vinculosAtivos;

    return vinculosAtivos.filter(v => {
      const cliente = clientes.find(item => item.id === v.clienteId);
      const modelo = modelos.find(item => item.id === v.modeloId);
      return (
        cliente?.nome_empresa.toLowerCase().includes(term) ||
        cliente?.cnpj?.includes(term) ||
        modelo?.titulo.toLowerCase().includes(term) ||
        modelo?.apelido?.toLowerCase().includes(term)
      );
    });
  }, [clientes, modelos, searchVinculo, vinculosAtivos]);

  const executarProcessamentoCompetencia = async (vinculoIds: string[], contexto: 'global' | 'vinculo') => {
    const user = currentUser;
    if (!user) return;

    if (!competenciaManual) {
      toast.error('Selecione a competência que deseja processar.');
      return;
    }

    if (vinculoIds.length === 0) {
      toast.error(contexto === 'global'
        ? 'Nenhum vínculo automático ativo para processar.'
        : 'Este vínculo não está disponível para processamento.');
      return;
    }

    const gerarObrigacoesFn = httpsCallable<
      { competencia: string; userId: string; vinculoIds: string[] },
      { geradas: number; puladas: number; erros: Array<{ erro: string }> }
    >(functions, 'gerarObrigacoes');

    const resultado = await gerarObrigacoesFn({
      competencia: competenciaManual,
      userId: userData.officeId || user.uid,
      vinculoIds,
    });

    const { geradas, puladas, erros } = resultado.data;
    setUltimoProcessamentoManual({
      competencia: competenciaManual,
      geradas,
      puladas,
      erros: erros.length,
      processedAt: new Date().toISOString(),
    });

    if (erros.length > 0) {
      toast.error(`Processamento sob demanda concluído com ${erros.length} erro(s). ${geradas} criadas e ${puladas} já existiam.`);
    } else if (puladas > 0) {
      toast.success(`Competência ${competenciaManual} processada. ${geradas} criadas e ${puladas} já existiam.`);
    } else {
      toast.success(`Competência ${competenciaManual} processada com ${geradas} obrigações criadas.`);
    }
  };

  const handleProcessarCompetencia = async () => {
    const vinculoIds = vinculosAtivos
      .filter(v => v.status === 'ativo' && v.autoGenerate !== false)
      .map(v => v.id)
      .filter(Boolean);

    setProcessandoCompetencia(true);
    try {
      await executarProcessamentoCompetencia(vinculoIds, 'global');
    } catch (e) {
      console.error('Erro ao processar competência sob demanda:', e);
      toast.error('Falha ao processar a competência sob demanda.');
    } finally {
      setProcessandoCompetencia(false);
    }
  };

  const handleProcessarCompetenciaPorVinculo = async (vinculoId: string) => {
    setProcessandoVinculoId(vinculoId);
    try {
      await executarProcessamentoCompetencia([vinculoId], 'vinculo');
    } catch (e) {
      console.error('Erro ao processar competência por vínculo:', e);
      toast.error('Falha ao processar a competência para este vínculo.');
    } finally {
      setProcessandoVinculoId(null);
    }
  };

  const handleGerar = async () => {
    const user = currentUser;
    if (!user || selectedModeloIds.length === 0 || selectedClienteIds.length === 0) return;

    setGerando(true);
    setProgress(0);
    try {
      const totalSteps = selectedClienteIds.length * selectedModeloIds.length;
      let count = 0;

      const batchLimit = 500;
      let currentBatch = writeBatch(db);
      let batchCount = 0;
      const vinculosAtuais = new Map(vinculosAtivos.map(v => [v.id, v]));
      const vinculoIdsProcessados: string[] = [];

      for (const cId of selectedClienteIds) {
        for (const mId of selectedModeloIds) {
          const modelo = modelos.find(m => m.id === mId);
          if (!modelo) continue;

          // 1. Criar ou Atualizar Vínculo (Persistência)
          const vinculoId = `${cId}_${mId}`;
          vinculoIdsProcessados.push(vinculoId);
          const vRef = doc(db, 'vinculos_obrigacoes', vinculoId);
          currentBatch.set(vRef, {
            id: vinculoId,
            clienteId: cId,
            modeloId: mId,
            userId: userData.officeId || user.uid,
            status: 'ativo',
            updatedAt: serverTimestamp(),
            dataVinculo: serverTimestamp(),
            autoGenerate: true,
            recorrencia: modelo.recorrencia || 'mensal',
            startMonth: vinculosAtuais.get(vinculoId)?.startMonth || dataInicio,
            lastGeneratedMonth: vinculosAtuais.get(vinculoId)?.lastGeneratedMonth || null,
          }, { merge: true });
          batchCount++;

          count++;
          setProgress((count / totalSteps) * 100);

          if (batchCount >= batchLimit - 5) {
            await currentBatch.commit();
            currentBatch = writeBatch(db);
            batchCount = 0;
          }
        }
      }

      if (batchCount > 0) await currentBatch.commit();
      setProgress(100);

      const gerarObrigacoesFn = httpsCallable<
        { competencia: string; userId: string; vinculoIds: string[] },
        { geradas: number; puladas: number; erros: Array<{ erro: string }> }
      >(functions, 'gerarObrigacoes');
      const resultado = await gerarObrigacoesFn({
        competencia: dataInicio,
        userId: userData.officeId || user.uid,
        vinculoIds: vinculoIdsProcessados,
      });

      const { geradas, puladas, erros } = resultado.data;
      setSucesso(vinculoIdsProcessados.length);
      const effectId = userData?.officeId || user.uid;
      sendNotification(effectId, 'Vínculos salvos', `${selectedModeloIds.length} modelos foram vinculados a ${selectedClienteIds.length} clientes.`, 'success');
      if (erros.length > 0) {
        toast.error(`Processamento concluído com ${erros.length} erro(s). ${geradas} obrigações criadas e ${puladas} já existiam.`);
      } else if (puladas > 0) {
        toast.success(`${geradas} obrigações criadas na competência inicial. ${puladas} já existiam.`);
      } else {
        toast.success(`${geradas} obrigações criadas na competência inicial.`);
      }

      setTimeout(() => {
        setSucesso(0);
        setSelectedModeloIds([]);
        setSelectedClienteIds([]);
        if (onPublicado) onPublicado(dataInicio);
        else onBack();
      }, 3000);
    } catch (e: any) {
      console.error('Erro no vínculo em massa:', e);
      const effectId = userData?.officeId || user.uid;
      if (e.code === 'permission-denied') {
        toast.error('Erro de permissão ao gerar obrigações.');
      } else {
        sendNotification(effectId, 'Erro', 'Ocorreu um erro ao processar o vínculo.', 'error');
      }
    } finally {
      setGerando(false);
    }
  };

  const toggleModelo = (id: string) => {
    setSelectedModeloIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleCliente = (id: string) => {
    setSelectedClienteIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const selecionarPorRegime = (regime: string) => {
    const ids = clientesFiltrados.filter(c => c.regime_tributario === regime).map(c => c.id);
    setSelectedClienteIds(prev => Array.from(new Set([...prev, ...ids])));
  };

  const selecionarTodosModelos = () => {
    setSelectedModeloIds(modelosFiltrados.map(m => m.id));
  };

  return (
    <div className="space-y-6">
      {gerando && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-md z-[300] flex items-center justify-center p-6">
          <div className="bg-white rounded-xl p-10 max-w-md w-full shadow-2xl text-center space-y-6">
            <div className="w-20 h-20 bg-blue-600 rounded-full flex items-center justify-center mx-auto shadow-xl">
              <RefreshCw size={32} className="text-white animate-spin" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-800 ">Salvando vínculos</h3>
              <p className="text-sm text-slate-500 mt-1">Ativando modelos para os clientes e processando a competência inicial...</p>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[10px] font-bold text-blue-600 ">
                <span>Progresso</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <motion.div animate={{ width: `${progress}%` }} className="h-full bg-blue-600" />
              </div>
            </div>
          </div>
        </div>
      )}

      {sucesso > 0 && (
        <div className="fixed inset-0 bg-blue-600 z-[300] flex items-center justify-center p-6">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center text-white space-y-6">
            <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mx-auto border border-white/30 backdrop-blur-lg">
              <Check size={48} strokeWidth={3} />
            </div>
            <div>
              <h2 className="text-3xl font-bold">Vínculos publicados!</h2>
              <p className="text-blue-100 font-medium text-lg mt-2">{sucesso} vínculo(s) foram salvos e a competência inicial foi processada.</p>
            </div>
          </motion.div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="lg:col-span-2 m3-card overflow-hidden">
          <div className="p-5 md:p-6 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-primary-container)] px-3 py-1 text-[11px] font-semibold text-[var(--m3-on-primary-container)]">
                <Zap size={12} />
                Vincular obrigações
              </div>
              <div>
                <h3 className="text-lg font-bold text-[var(--m3-on-surface)]">Ative modelos por competência inicial</h3>
                <p className="mt-0.5 max-w-xl text-[13px] text-[var(--m3-on-surface-variant)]">
                  Selecione modelos e clientes. O sistema salva os vínculos e solicita ao backend a geração da competência inicial.
                </p>
              </div>
              {embedded && (
                <button
                  type="button"
                  onClick={onBack}
                  className="m3-btn-outlined h-8 px-3.5 text-xs"
                >
                  <ChevronLeft size={14} />
                  Voltar para configurações
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#eef2f6] bg-[var(--m3-surface-lowest)] xl:min-w-[460px]">
              <div className="px-4 py-2.5">
                <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Modelos</p>
                <p className="mt-1 text-2xl font-bold text-[var(--m3-on-surface)] tabular-nums">{selectedModeloIds.length}</p>
              </div>
              <div className="px-4 py-2.5">
                <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Clientes</p>
                <p className="mt-1 text-2xl font-bold text-[var(--m3-on-surface)] tabular-nums">{selectedClienteIds.length}</p>
              </div>
              <div className="px-4 py-2.5">
                <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Competência</p>
                <p className="mt-1.5 text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums">{dataInicio || 'Não definida'}</p>
              </div>
              <div className="px-4 py-2.5">
                <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Motor</p>
                <p className="mt-1.5 text-sm font-semibold text-[var(--m3-on-surface)]">Competência inicial</p>
              </div>
            </div>
          </div>
        </div>

        {/* OBRIGACOES */}
        <div className="m3-card flex flex-col h-[600px] min-h-0 overflow-hidden">
          <div className="p-5 border-b border-[#eef2f6]">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h3 className="font-semibold text-[var(--m3-on-surface)] text-sm">1. Quais obrigações vincular?</h3>
                <p className="text-[11px] text-[var(--m3-on-surface-variant)] mt-0.5">Escolha as regras que vão gerar as obrigações da competência</p>
              </div>
              <button type="button" onClick={selecionarTodosModelos} className="text-xs font-semibold text-[var(--m3-primary)] hover:underline">Selecionar tudo</button>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" size={16} />
                <input
                  type="text"
                  placeholder="Pesquisar obrigação..."
                  value={searchModelo}
                  onChange={e => setSearchModelo(e.target.value)}
                  className="m3-input-pill w-full pl-10 pr-4"
                />
              </div>
              <select
                value={filtroDepartamentoModelo}
                onChange={e => setFiltroDepartamentoModelo(e.target.value)}
                className="m3-select-pill shrink-0 min-w-[140px]"
              >
                <option value="">Depts...</option>
                {departamentos.map(d => <option key={d.id} value={d.nome}>{d.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-1 custom-scrollbar">
            {modelosFiltrados.map(m => {
              const isSelected = selectedModeloIds.includes(m.id);
              return (
                <div key={m.id} onClick={() => toggleModelo(m.id)}
                  className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border ${isSelected ? 'bg-[var(--m3-primary-container)]/45 border-[var(--m3-primary)]/30' : 'bg-white border-transparent hover:bg-[var(--m3-surface-low)]'}`}>
                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all shrink-0 ${isSelected ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)]' : 'border-slate-300 bg-white'}`}>
                    {isSelected && <Check size={12} className="text-white" strokeWidth={3.5} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-semibold truncate ${isSelected ? 'text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface)]'}`}>{m.titulo}</p>
                    <p className="text-[11px] text-[var(--m3-on-surface-variant)]">{m.departamentoPrincipal || 'Sem departamento'}</p>
                  </div>
                  <span className="rounded-full bg-[var(--m3-surface-low)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--m3-on-surface-variant)]">
                    {m.recorrencia || 'mensal'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* CLIENTES */}
        <div className="m3-card flex flex-col h-[600px] min-h-0 overflow-hidden">
          <div className="p-5 border-b border-[#eef2f6]">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h3 className="font-semibold text-[var(--m3-on-surface)] text-sm">2. Para quais clientes?</h3>
                <p className="text-[11px] text-[var(--m3-on-surface-variant)] mt-0.5">Monte a carteira que receberá os vínculos escolhidos</p>
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => setSelectedClienteIds(clientesFiltrados.map(c => c.id))} className="text-xs font-semibold text-[var(--m3-primary)] hover:underline">Tudo</button>
                <button type="button" onClick={() => setSelectedClienteIds([])} className="text-xs font-semibold text-[var(--m3-error)] hover:underline">Limpar</button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-3">
              {[
                { value: 'Simples Nacional', label: 'Simples' },
                { value: 'MEI', label: 'MEI' },
                { value: 'Lucro Presumido', label: 'Presumido' },
                { value: 'Lucro Real', label: 'Real' },
              ].map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => selecionarPorRegime(value)}
                  className="m3-pill text-[11px] px-3 py-1"
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" size={16} />
              <input
                type="text"
                placeholder="Pesquisar cliente ou CNPJ..."
                value={searchCliente}
                onChange={e => setSearchCliente(e.target.value)}
                className="m3-input-pill w-full pl-10 pr-4"
              />
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-1 custom-scrollbar">
            {clientesFiltrados.map(c => {
              const isSelected = selectedClienteIds.includes(c.id);
              return (
                <div key={c.id} onClick={() => toggleCliente(c.id)}
                  className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border ${isSelected ? 'bg-[var(--m3-primary-container)]/45 border-[var(--m3-primary)]/30' : 'bg-white border-transparent hover:bg-[var(--m3-surface-low)]'}`}>
                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all shrink-0 ${isSelected ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)]' : 'border-slate-300 bg-white'}`}>
                    {isSelected && <Check size={12} className="text-white" strokeWidth={3.5} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p title={c.nome_empresa} className={`text-xs font-semibold truncate ${isSelected ? 'text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface)]'}`}>{c.nome_empresa}</p>
                    <p className="text-[11px] text-[var(--m3-on-surface-variant)]">{c.regime_tributario || 'Sem regime'}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* FOOTER ACTION */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col gap-6 shadow-sm">
        <div className="grid gap-3 xl:grid-cols-[1.1fr_1.1fr_0.8fr]">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Modelos selecionados</p>
            <p className="mt-2 text-sm font-bold text-slate-900">
              {modelosSelecionados.length ? modelosSelecionados.slice(0, 2).map(m => m.titulo).join(' • ') : 'Nenhum modelo selecionado'}
            </p>
            {modelosSelecionados.length > 2 && (
              <p className="mt-1 text-[11px] font-medium text-slate-500">+{modelosSelecionados.length - 2} modelo(s)</p>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Clientes selecionados</p>
            <p className="mt-2 text-sm font-bold text-slate-900">
              {clientesSelecionados.length ? clientesSelecionados.slice(0, 2).map(c => c.nome_empresa).join(' • ') : 'Nenhum cliente selecionado'}
            </p>
            {clientesSelecionados.length > 2 && (
              <p className="mt-1 text-[11px] font-medium text-slate-500">+{clientesSelecionados.length - 2} cliente(s)</p>
            )}
          </div>
          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-500">Resultado esperado</p>
            <p className="mt-2 text-sm font-bold text-slate-900">
              {selectedModeloIds.length * selectedClienteIds.length} vínculo(s) a publicar
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-500">Depois do vínculo, o sistema gera obrigações idempotentes por competência.</p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex flex-col md:flex-row gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 pl-1">Competência inicial</label>
              <input
                type="month"
                value={dataInicio}
                onChange={e => setDataInicio(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-blue-500 transition-all w-48"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-slate-400 pl-1">Regra do fluxo</label>
              <div className="flex h-11 items-center rounded-xl border border-blue-100 bg-blue-50 px-4 text-[10px] font-bold text-blue-700">
                Modelo define. Vínculo ativa. Sistema gera.
              </div>
            </div>
          </div>

          <button
            onClick={handleGerar}
            disabled={selectedModeloIds.length === 0 || selectedClienteIds.length === 0 || gerando}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-100 disabled:text-slate-400 text-white px-8 py-4 rounded-xl font-bold transition-all flex flex-col items-center min-w-[250px] group active:scale-95"
          >
            <div className="flex items-center gap-2">
              <Zap size={18} fill="currentColor" />
              <span className=" text-sm">Vincular obrigações</span>
            </div>
            <span className="text-[9px] text-blue-200 mt-1 ">
              {selectedModeloIds.length} modelos • {selectedClienteIds.length} clientes • {dataInicio}
            </span>
          </button>
        </div>
      </div>

      {/* VÍNCULOS ATIVOS */}
      <div className="space-y-4 pt-6">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Automação ativa</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{resumoAutomacao.ativos}</p>
            <p className="mt-1 text-[11px] text-slate-500">Vínculos ativos que entram na pré-geração automática.</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Próxima competência</p>
            <p className="mt-1 text-sm font-bold text-slate-900">{formatCompetenciaLabel(resumoAutomacao.proximaCompetencia)}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {resumoAutomacao.janelaAberta
                ? 'A janela global de 10 dias já está aberta para pré-geração.'
                : 'A próxima competência ainda aguarda a abertura da janela global de 10 dias.'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Pausados ou inativos</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{resumoAutomacao.pausados}</p>
            <p className="mt-1 text-[11px] text-slate-500">Esses vínculos ficam fora da automação até serem reativados.</p>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">Apoio operacional</p>
              <p className="mt-1 text-sm font-bold text-slate-900">Processar competência sob demanda</p>
              <p className="mt-1 text-[11px] text-slate-500">Use quando quiser adiantar um mês específico ou validar a geração sem esperar a janela automática.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="month"
                value={competenciaManual}
                onChange={e => setCompetenciaManual(e.target.value)}
                className="rounded-xl border border-blue-100 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-400"
              />
              <button
                onClick={handleProcessarCompetencia}
                disabled={processandoCompetencia}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-500/20 transition-all hover:bg-blue-700 disabled:opacity-50"
              >
                {processandoCompetencia ? <RefreshCw size={14} className="animate-spin" /> : <Zap size={14} />}
                <span>Processar competência</span>
              </button>
            </div>
          </div>
          {ultimoProcessamentoManual && (
            <div className="mt-4 rounded-2xl border border-white/80 bg-white/90 px-4 py-3 shadow-sm">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Último processamento sob demanda</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{formatCompetenciaLabel(ultimoProcessamentoManual.competencia)}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Executado em {new Date(ultimoProcessamentoManual.processedAt).toLocaleString('pt-BR')}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-emerald-600">Criadas</p>
                    <p className="mt-1 text-lg font-bold text-emerald-700">{ultimoProcessamentoManual.geradas}</p>
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-amber-600">Existiam</p>
                    <p className="mt-1 text-lg font-bold text-amber-700">{ultimoProcessamentoManual.puladas}</p>
                  </div>
                  <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-rose-600">Erros</p>
                    <p className="mt-1 text-lg font-bold text-rose-700">{ultimoProcessamentoManual.erros}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Origens publicadas</h3>
              <p className="text-[10px] text-slate-400 font-medium tracking-tight">Cada vínculo conecta cliente e modelo para gerar obrigações por competência</p>
            </div>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por cliente ou modelo..."
              value={searchVinculo}
              onChange={e => setSearchVinculo(e.target.value)}
              className="m3-input-pill w-full pl-10 pr-4"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="max-h-[350px] overflow-y-auto custom-scrollbar">
            {vinculosAtivos.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <LinkIcon size={32} className="mx-auto mb-3 opacity-20" />
                <p className="text-xs font-bold">Nenhuma origem publicada</p>
                <p className="text-[10px]">Publique um lote acima para criar os vínculos da competência</p>
              </div>
            ) : vinculosFiltrados.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <Search size={28} className="mx-auto mb-3 opacity-20" />
                <p className="text-xs font-bold">Nenhum vínculo encontrado</p>
                <p className="text-[10px]">Ajuste a busca para localizar cliente ou modelo vinculado</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[#F8FAFD] border-b border-[#eef2f6] z-10">
                  <tr>
                    <th className="px-6 py-3 text-[11px] font-semibold text-[#747775]">Cliente / Empresa</th>
                    <th className="px-6 py-3 text-[11px] font-semibold text-[#747775]">Modelo vinculado</th>
                    <th className="px-6 py-3 text-[11px] font-semibold text-[#747775] text-center">Recorrência</th>
                    <th className="px-6 py-3 text-[11px] font-semibold text-[#747775] text-center">Automação</th>
                    <th className="px-6 py-3 text-[11px] font-semibold text-[#747775] w-10 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {vinculosFiltrados.map(v => {
                    const c = clientes.find(client => client.id === v.clienteId);
                    const m = modelos.find(model => model.id === v.modeloId);
                    const ultimaCompetenciaReal = getMaiorCompetenciaObrigacoesPorVinculo(obrigacoes, v.id);
                    const ultimaCompetencia = ultimaCompetenciaReal || null;
                    const proximaCompetencia = ultimaCompetencia
                      ? addMonthsToCompetencia(ultimaCompetencia, 1) || dataInicio
                      : (v.startMonth || dataInicio);
                    const competenciaEmJanela = competenciaPreGeracaoGlobal && competenciaPreGeracaoGlobal === proximaCompetencia;
                    return (
                      <tr key={v.id} className="hover:bg-[#F8FAFD] transition-colors group">
                        <td className="px-6 py-4">
                          <p className="text-xs font-semibold text-[#1F1F1F]">{c?.nome_empresa || 'Cliente não encontrado'}</p>
                          <p className="text-[11px] text-[#747775] tabular-nums">{c?.cnpj}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <div className="size-2 rounded-full bg-[var(--m3-primary)]" />
                            <span className="text-xs font-semibold text-[#303030]">{m?.titulo || 'Modelo não encontrado'}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="text-[11px] bg-[#F0F4F9] px-2.5 py-1 rounded-full font-semibold text-[#444746] capitalize">
                            {v.recorrencia || 'mensal'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col items-center gap-2">
                            <button
                              onClick={() => toggleAutoGenerate(v.id!, !!v.autoGenerate)}
                              className={`flex items-center gap-2 px-3 py-1 rounded-full transition-all ${v.autoGenerate ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#F0F4F9] text-[#747775]'}`}
                            >
                              <div className={`size-2 rounded-full transition-all ${v.autoGenerate ? 'bg-[#137333]' : 'bg-[#C4C7C5]'}`} />
                              <span className="text-[11px] font-semibold">{v.autoGenerate ? 'Ativo' : 'Pausado'}</span>
                            </button>
                            <div className="space-y-0.5 text-center tabular-nums">
                              <p className="text-[11px] font-medium text-[#747775]">
                                Última: <span className="text-[#303030] font-semibold">{ultimaCompetencia ? formatCompetenciaLabel(ultimaCompetencia) : 'Ainda não gerada'}</span>
                              </p>
                              <p className="text-[11px] font-medium text-[#747775]">
                                Próxima: <span className="text-[#303030] font-semibold">{formatCompetenciaLabel(proximaCompetencia)}</span>
                              </p>
                              <p className={`text-[10px] font-semibold ${competenciaEmJanela ? 'text-[var(--m3-primary)]' : 'text-[#747775]'}`}>
                                {competenciaEmJanela ? 'Na janela dos 10 dias' : 'Fora da janela global'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1 opacity-0 transition-all group-hover:opacity-100">
                            <button
                              onClick={() => handleProcessarCompetenciaPorVinculo(v.id!)}
                              disabled={processandoVinculoId === v.id}
                              title="Processar esta competência só para este vínculo"
                              className="p-2 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all disabled:opacity-50"
                            >
                              {processandoVinculoId === v.id ? <RefreshCw size={14} className="animate-spin" /> : <Zap size={14} />}
                            </button>
                            <button
                              onClick={() => removerVinculo(v.id!)}
                              className="p-2 text-slate-200 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Modal: Modelo de Obrigação ───────────────────────────────
function ModeloFormModal({ modelo, userData, onClose }: { modelo: ModeloObrigacaoType | null; userData: any; onClose: () => void }) {
  const { currentUser } = useAuth();
  const departamentos = useDepartamentosData();
  const isEditing = !!modelo;
  const [form, setForm] = useState({
    titulo: modelo?.titulo ?? '',
    apelido: modelo?.apelido ?? '',
    descricao: modelo?.descricao ?? '',
    prioridade: modelo?.prioridade ?? 'media' as ObrigacaoPrioridade,
    recorrencia: modelo?.recorrencia ?? 'mensal' as ObrigacaoRecorrencia, // Default mensal para contabilidade
    checklist: modelo?.checklist ?? [] as ChecklistItem[],
    regimes: modelo?.regimes ?? [] as string[],
    atividades: modelo?.atividades ?? [] as string[],
    tipoObrigacao: modelo?.tipoObrigacao ?? 'Pagamento' as TipoObrigacao,
    departamentoPrincipal: modelo?.departamentoPrincipal ?? 'Fiscal',
    exibirPortalCliente: modelo?.exibirPortalCliente ?? true,
    geraGuiaPagamento: modelo?.geraGuiaPagamento ?? ((modelo?.tipoObrigacao ?? 'Pagamento') === 'Pagamento'),
    configVencimento: modelo?.configVencimento ?? {
      diaBase: 20,
      regra: 'mes_subsequente',
      ajusteFDS: 'antecipar',
      marginDays: 2,
      mesesOffset: 1,
      regraDiaNaoUtil: 'corridos_antecipa',
    } as ConfigVencimento,
    excecoesVencimento: (modelo?.excecoesVencimento || {}) as Record<number, number>,
    observacaoCliente: modelo?.observacaoCliente ?? '',
    autoGenerateNext: modelo?.autoGenerateNext ?? false,
    aguardandoCliente: modelo?.aguardandoCliente ?? false,
    entregaFisica: modelo?.entregaFisica ?? false,
    controleVencimento: modelo?.controleVencimento ?? true,
    sabadoUtil: modelo?.sabadoUtil ?? false,
    recalculo: modelo?.recalculo ?? false,
    permissaoAcesso: modelo?.permissaoAcesso ?? false,
    novoItem: '',
  });

  // Estado para simulação
  const [simCompetencia, setSimCompetencia] = useState('');
  const [simResultado, setSimResultado] = useState<{
    competenciaLabel: string;
    vencimento: string;
    ajustado: boolean;
    meta: string;
  } | null>(null);

  // Funções para Exceções
  const [exMes, setExMes] = useState(1);
  const [exDia, setExDia] = useState(15);
  const [propagarMudancas, setPropagarMudancas] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const set = (f: string, v: any) => setForm(x => ({ ...x, [f]: v }));

  const addItem = () => {
    const txt = form.novoItem.trim();
    if (!txt) return;
    set('checklist', [...form.checklist, { id: crypto.randomUUID(), texto: txt, concluido: false }]);
    set('novoItem', '');
  };

  const removeItem = (id: string) => set('checklist', form.checklist.filter((c: ChecklistItem) => c.id !== id));

  const handleSalvar = async () => {
    if (!form.titulo.trim()) { setErro('Informe o título.'); return; }
    const user = currentUser;
    if (!user) return;
    setSalvando(true);
    const ownerId = modelo?.userId || userData.officeId || user.uid;
    const payload: any = {
      userId: ownerId,
      titulo: form.titulo.trim(),
      apelido: form.apelido.trim(),
      descricao: form.descricao || null,
      prioridade: form.prioridade,
      recorrencia: form.recorrencia,
      checklist: form.checklist,
      regimes: form.regimes,
      atividades: form.atividades,
      tipoObrigacao: form.tipoObrigacao,
      departamentoPrincipal: form.departamentoPrincipal,
      exibirPortalCliente: form.exibirPortalCliente,
      geraGuiaPagamento: form.tipoObrigacao === 'Pagamento' ? form.geraGuiaPagamento : false,
      aguardandoCliente: form.aguardandoCliente,
      configVencimento: form.configVencimento,
      excecoesVencimento: form.excecoesVencimento,
      observacaoCliente: form.observacaoCliente.trim() || null,
      autoGenerateNext: form.autoGenerateNext,
      entregaFisica: form.entregaFisica,
      controleVencimento: form.controleVencimento,
      sabadoUtil: form.sabadoUtil,
      recalculo: form.recalculo,
      permissaoAcesso: form.permissaoAcesso,
      updatedAt: serverTimestamp(),
    };
    try {
      if (isEditing && modelo) {
        await updateDoc(doc(db, 'modelos_obrigacoes', modelo.id), payload);
        sendNotification(user.uid, 'Modelo Atualizado', `As regras da obrigação "${payload.titulo}" foram salvas.`, 'success');

        // Propagação do Master Edit
        if (propagarMudancas) {
          const q = query(
            collection(db, 'obrigacoes'),
            where('userId', '==', ownerId)
          );
          const snapshot = await getDocs(q);
          let batch = writeBatch(db);
          let pendingWrites = 0;
          let propagatedCount = 0;

          for (const d of snapshot.docs) {
            const obrigacaoData = d.data() as Obrigacao;
            if (obrigacaoData.modeloId !== modelo.id || obrigacaoData.status === 'concluido') continue;
            batch.update(d.ref, {
              userId: obrigacaoData.userId || ownerId,
              titulo: payload.titulo,
              descricao: payload.descricao,
              prioridade: payload.prioridade,
              departamentoPrincipal: payload.departamentoPrincipal,
              tipoObrigacao: payload.tipoObrigacao,
              exibirPortalCliente: payload.exibirPortalCliente,
              geraGuiaPagamento: payload.geraGuiaPagamento,
              checklist: payload.checklist.map((c: ChecklistItem) => ({ ...c, concluido: false })),
              updatedAt: serverTimestamp()
            });
            pendingWrites += 1;
            propagatedCount += 1;

            if (pendingWrites === 450) {
              await batch.commit();
              batch = writeBatch(db);
              pendingWrites = 0;
            }
          }
          if (pendingWrites > 0) await batch.commit();
          sendNotification(user.uid, 'Sincronização Ativa', `Alterações propagadas para as obrigações em aberto.`, 'info');
        }

      } else {
        await addDoc(collection(db, 'modelos_obrigacoes'), { ...payload, userId: userData.officeId || user.uid, createdAt: serverTimestamp() });
        sendNotification(user.uid, 'Novo Modelo Criado', `"${payload.titulo}" foi adicionado à sua biblioteca.`, 'success');
      }
      onClose();
    } catch (e) {
      console.error('Erro ao salvar modelo:', e);
      setErro('Erro ao salvar: ' + (e instanceof Error ? e.message : 'Verifique sua conexão.'));
      setSalvando(false);
    }
  };

  const simular = () => {
    if (!simCompetencia) return;
    const config = form.configVencimento;
    const [ano, mes] = simCompetencia.split('-').map(Number);
    const vencimentoCalculado = calcularVencimentoInteligente(config, simCompetencia, form.excecoesVencimento, form.sabadoUtil);
    const resVencDate = new Date(`${vencimentoCalculado}T12:00:00`);
    const [yV, mV, dV] = vencimentoCalculado.split('-');

    // Meta
    const margin = config.marginDays || 0;
    const dateMeta = new Date(resVencDate);
    dateMeta.setDate(resVencDate.getDate() - margin);
    const dMetaStr = dateMeta.toISOString().split('T')[0];
    const [yM, mM, dM] = dMetaStr.split('-');

    // Nomes de meses
    const meses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    const nomeMesComp = meses[mes - 1];

    setSimResultado({
      competenciaLabel: `${nomeMesComp}/${ano}`,
      vencimento: `${dV}/${mV}/${yV}`,
      ajustado: Boolean(config.regraDiaNaoUtil && config.regraDiaNaoUtil !== 'corridos_nao_altera'),
      meta: `${dM}/${mM}/${yM}`,
    });
  };

  const addExcecao = () => {
    if (form.excecoesVencimento[exMes]) return;
    set('excecoesVencimento', { ...form.excecoesVencimento, [exMes]: exDia });
  };

  const removeExcecao = (mes: number) => {
    const next = { ...form.excecoesVencimento };
    delete next[mes];
    set('excecoesVencimento', next);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white rounded-lg shadow-2xl w-full max-w-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">{isEditing ? 'Editar modelo de obrigação' : 'Novo modelo de obrigação'}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Nome do modelo <span className="text-rose-500">*</span></label>
              <input
                autoFocus
                type="text"
                value={form.titulo}
                onChange={e => set('titulo', e.target.value)}
                placeholder="Ex.: DAS - Simples Nacional"
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 placeholder:text-slate-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Tipo de obrigação</label>
              <select
                value={form.tipoObrigacao}
                onChange={e => {
                  const tipo = e.target.value as TipoObrigacao;
                  set('tipoObrigacao', tipo);
                  set('geraGuiaPagamento', tipo === 'Pagamento');
                }}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
              >
                {TIPOS_OBRIGACAO_OPCOES.map(tipo => <option key={tipo.id} value={tipo.id}>{tipo.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Departamento</label>
              <select
                value={form.departamentoPrincipal}
                onChange={e => set('departamentoPrincipal', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
              >
                <option value="">Selecionar...</option>
                {departamentos.map(d => <option key={d.id} value={d.nome}>{d.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Meta Interna</label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={form.configVencimento.marginDays || 0}
                  onChange={e => set('configVencimento', { ...form.configVencimento, marginDays: parseInt(e.target.value) || 0 })}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 pr-16 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">dias antes</span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Frequência</label>
              <select
                value={form.recorrencia}
                onChange={e => set('recorrencia', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
              >
                {RECORRENCIAS.filter(r => r.id !== 'nenhuma').map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Meses</label>
              <input
                type="number"
                min={0}
                value={form.configVencimento.mesesOffset ?? 0}
                onChange={e => set('configVencimento', {
                  ...form.configVencimento,
                  mesesOffset: parseInt(e.target.value) || 0,
                  regra: (parseInt(e.target.value) || 0) <= 0 ? 'mes_atual' : (parseInt(e.target.value) || 0) === 1 ? 'mes_subsequente' : 'segundo_mes_subsequente',
                })}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Data do vencimento</label>
              <input
                type="number"
                min={1}
                max={31}
                value={form.configVencimento.diaBase}
                onChange={e => set('configVencimento', { ...form.configVencimento, diaBase: parseInt(e.target.value) || 1 })}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Data não útil</label>
              <select
                value={form.configVencimento.regraDiaNaoUtil || 'corridos_antecipa'}
                onChange={e => set('configVencimento', {
                  ...form.configVencimento,
                  regraDiaNaoUtil: e.target.value as RegraDiaNaoUtil,
                  ajusteFDS: e.target.value === 'corridos_antecipa' ? 'antecipar' : e.target.value === 'corridos_nao_altera' ? 'manter' : 'postergar',
                })}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
              >
                {REGRAS_DIA_NAO_UTIL.map(regra => <option key={regra.id} value={regra.id}>{regra.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Sábado é dia útil?</label>
              <select
                value={form.sabadoUtil ? 'true' : 'false'}
                onChange={e => set('sabadoUtil', e.target.value === 'true')}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
              >
                <option value="true">Sim</option>
                <option value="false">Não</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Observações</label>
              <textarea
                value={form.descricao}
                onChange={e => set('descricao', e.target.value)}
                rows={3}
                className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white resize-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-sm font-semibold text-slate-700">Simular vencimento</p>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Competência</label>
                <input
                  type="month"
                  value={simCompetencia}
                  onChange={e => setSimCompetencia(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white"
                />
              </div>
              <button
                type="button"
                onClick={simular}
                className="px-4 py-2.5 rounded-xl border border-blue-200 bg-white text-sm font-semibold text-blue-600 hover:bg-blue-50"
              >
                Simular vencimento
              </button>
            </div>
            {simResultado && (
              <div className="rounded-xl border border-blue-100 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 space-y-1">
                <p className="text-slate-600 font-medium">
                  Referente à Competência <b>{simResultado.competenciaLabel}</b>:
                </p>
                <p className="text-[11px] text-slate-900 font-bold flex flex-wrap items-center gap-1.5 tabular-nums">
                  <span>📅 Vencimento será em:</span>
                  <span className="text-blue-600 underline">{simResultado.vencimento}</span>
                  {simResultado.ajustado && (
                    <span className="text-amber-600 text-[9px] font-bold">
                      (Ajustado conforme a regra de dia não útil)
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-blue-600 font-bold flex flex-wrap items-center gap-1.5 mt-1 tabular-nums">
                  <span>🎯 Meta Interna (Final):</span>
                  <span>{simResultado.meta}</span>
                  <span className="text-[9px] text-slate-400 font-medium">
                    (Prazo para a equipe concluir a obrigação)
                  </span>
                </p>
              </div>
            )}
          </div>

          {erro && <p className="text-xs text-rose-500 font-semibold bg-rose-50 px-3 py-2 rounded-lg">{erro}</p>}
        </div>

        <div className="flex flex-col gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
          {isEditing && (
            <label className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-3 cursor-pointer">
              <input
                type="checkbox"
                checked={propagarMudancas}
                onChange={e => setPropagarMudancas(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
              <div>
                <p className="text-xs font-bold text-blue-700 uppercase">Propagar alterações</p>
                <p className="text-[10px] text-blue-500 font-medium">Atualiza automaticamente as obrigações pendentes baseadas neste modelo.</p>
              </div>
            </label>
          )}
          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
            <button
              onClick={handleSalvar}
              disabled={salvando}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {salvando ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Check size={15} />}
              {salvando ? 'Salvando...' : 'Salvar modelo'}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}


// ── Função Auxiliar de Inicialização ────────────────────────
function obrigacaoVazia(): Omit<Obrigacao, 'id' | 'userId' | 'createdAt' | 'updatedAt'> {
  return {
    titulo: '',
    descricao: '',
    clienteId: '',
    status: 'pendente' as ObrigacaoStatus,
    prioridade: 'media' as ObrigacaoPrioridade,
    dataVencimento: '',
    dataMeta: '',
    departamentoPrincipal: '',
    responsavelId: '',
    recorrencia: 'nenhuma' as ObrigacaoRecorrencia,
    checklist: [] as ChecklistItem[],
    tagIds: [] as string[],
    observacaoCliente: '',
    modeloId: '',
    autoGenerateNext: false,
    exibirPortalCliente: true,
    geraGuiaPagamento: true,
    tipoObrigacao: 'Pagamento' as const,
    linkDocumento: '',
    aguardandoCliente: false,
  };
}

// ── Modal: Obrigação (criar / editar) ───────────────────────
interface ObrigacaoFormModalProps {
  obrigacao: Obrigacao | null; dataInicial: string; modeloInicial: ModeloObrigacaoType | null;
  clientes: Cliente[]; funcionarios: Funcionario[]; tags: TagObrigacao[]; modelos: ModeloObrigacaoType[];
  userData: any;
  onClose: () => void;
}

function ObrigacaoFormModal({ obrigacao, dataInicial, modeloInicial, clientes, funcionarios, tags, modelos, userData, onClose }: ObrigacaoFormModalProps) {
  const departamentos = useDepartamentosData();
  const isEditing = !!obrigacao;
  const { currentUser, isModuloBloqueado: checkModulo } = useAuth();
  const portalBloqueadoPlano = checkModulo('portal'); // Essencial: não pode usar Portal
  const configPadrao: ConfigVencimento = {
    diaBase: 20,
    regra: 'mes_subsequente',
    ajusteFDS: 'antecipar',
    marginDays: 2,
    mesesOffset: 1,
    regraDiaNaoUtil: 'corridos_antecipa',
  };

  // Para o fluxo novo, só tratamos como origem controlada quando há modeloId explícito
  const modelMatch = useMemo(() => {
    if (obrigacao?.modeloId) return modelos.find(m => m.id === obrigacao.modeloId);
    return modeloInicial;
  }, [obrigacao, modeloInicial, modelos]);

  const isLocked = !!(userData?.role === 'staff' && modelMatch);

  const [form, setForm] = useState(() => {
    if (obrigacao) {
      return {
        titulo: obrigacao.titulo, descricao: obrigacao.descricao ?? '',
        clienteId: obrigacao.clienteId ?? '', status: obrigacao.status,
        prioridade: obrigacao.prioridade, dataVencimento: obrigacao.dataVencimento ?? '',
        dataMeta: obrigacao.dataMeta ?? '',
        departamentoPrincipal: obrigacao.departamentoPrincipal ?? '',
        responsavelId: obrigacao.responsavelId ?? '', recorrencia: obrigacao.recorrencia ?? 'nenhuma' as ObrigacaoRecorrencia,
        configVencimento: modelMatch?.configVencimento ?? configPadrao,
        sabadoUtil: obrigacao.sabadoUtil ?? modelMatch?.sabadoUtil ?? false,
        checklist: obrigacao.checklist ?? [] as ChecklistItem[],
        tagIds: obrigacao.tagIds ?? [] as string[],
        observacaoCliente: obrigacao.observacaoCliente ?? '',
        modeloId: obrigacao.modeloId ?? '',
        autoGenerateNext: obrigacao.autoGenerateNext ?? false,
        exibirPortalCliente: obrigacao.exibirPortalCliente ?? true,
        geraGuiaPagamento: obrigacao.geraGuiaPagamento ?? true,
        tipoObrigacao: obrigacao.tipoObrigacao ?? 'Pagamento',
        linkDocumento: obrigacao.linkDocumento ?? '',
        aguardandoCliente: obrigacao.aguardandoCliente ?? false,
        novoItem: '',
      };
    }
    const base = {
      ...obrigacaoVazia(),
      dataVencimento: dataInicial,
      departamentoPrincipal: modeloInicial?.departamentoPrincipal ?? '',
      novoItem: '',
      tagIds: [] as string[],
      checklist: [] as ChecklistItem[],
      modeloId: modeloInicial?.id ?? '',
      aguardandoCliente: false,
      configVencimento: modeloInicial?.configVencimento ?? configPadrao,
      sabadoUtil: modeloInicial?.sabadoUtil ?? false,
    };
    if (modeloInicial) {
      return {
        ...base, titulo: modeloInicial.titulo, descricao: modeloInicial.descricao ?? '',
        prioridade: modeloInicial.prioridade, recorrencia: modeloInicial.recorrencia ?? 'nenhuma',
        checklist: (modeloInicial.checklist || []).map(c => ({ ...c, concluido: false })),
        observacaoCliente: modeloInicial.observacaoCliente ?? '',
        autoGenerateNext: modeloInicial.autoGenerateNext ?? false,
        tipoObrigacao: modeloInicial.tipoObrigacao ?? 'Pagamento',
        geraGuiaPagamento: modeloInicial.geraGuiaPagamento ?? ((modeloInicial.tipoObrigacao ?? 'Pagamento') === 'Pagamento'),
      };
    }
    return base;
  });
  const origemControladaPorModelo = !!modelMatch || !!form.modeloId;

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [simCompetencia, setSimCompetencia] = useState('');
  const [simResultado, setSimResultado] = useState('');

  const set = (f: string, v: any) => setForm(x => ({ ...x, [f]: v }));

  const simularVencimento = () => {
    if (!simCompetencia) return;
    const vencimento = calcularVencimentoInteligente(
      form.configVencimento,
      simCompetencia,
      undefined,
      form.sabadoUtil,
    );
    const dataVencimento = new Date(`${vencimento}T12:00:00`);
    const dataMeta = new Date(dataVencimento);
    dataMeta.setDate(dataMeta.getDate() - (form.configVencimento.marginDays || 0));
    setSimResultado(`${formatDate(vencimento)} | Meta interna: ${formatDate(dataMeta.toISOString().split('T')[0])}`);
  };

  const addItem = () => {
    if (isLocked) return;
    const txt = form.novoItem.trim();
    if (!txt) return;
    set('checklist', [...form.checklist, { id: crypto.randomUUID(), texto: txt, concluido: false }]);
    set('novoItem', '');
  };

  const toggleCheck = (id: string) =>
    set('checklist', form.checklist.map((c: ChecklistItem) => c.id === id ? { ...c, concluido: !c.concluido } : c));

  const handleSalvar = async () => {
    if (!obrigacao || !isEditing) { setErro('Criação manual de obrigações está desativada. Use modelos e vínculos.'); return; }
    if (!form.titulo.trim()) { setErro('Informe o título da obrigação.'); return; }
    setSalvando(true); setErro('');
    const user = currentUser;
    if (!user) { setErro('Usuário não autenticado.'); setSalvando(false); return; }
    try {
      const competenciaBase =
        obrigacao?.mesCompetencia ||
        (dataInicial ? dataInicial.slice(0, 7) : '') ||
        new Date().toISOString().slice(0, 7);
      const dataVencimentoCalculada = form.dataVencimento
        || calcularVencimentoInteligente(form.configVencimento, competenciaBase, undefined, form.sabadoUtil);
      let dataMetaCalculada = form.dataMeta || null;
      if (!dataMetaCalculada) {
        const dataMetaBase = new Date(`${dataVencimentoCalculada}T12:00:00`);
        dataMetaBase.setDate(dataMetaBase.getDate() - (form.configVencimento.marginDays || 0));
        dataMetaCalculada = dataMetaBase.toISOString().split('T')[0];
      }

      let payload: any = {
        status: form.status,
        responsavelId: form.responsavelId || null,
        checklist: form.checklist,
        updatedAt: serverTimestamp(),
      };

      if (!isLocked) {
        payload = {
          ...payload,
          titulo: form.titulo.trim(),
          descricao: form.descricao || null,
          clienteId: form.clienteId || null,
          prioridade: form.prioridade,
          dataVencimento: dataVencimentoCalculada || null,
          dataMeta: dataMetaCalculada || null,
          recorrencia: form.recorrencia || 'nenhuma',
          tagIds: form.tagIds,
          modeloId: form.modeloId || null,
          observacaoCliente: form.observacaoCliente || null,
          autoGenerateNext: form.autoGenerateNext || false,
          exibirPortalCliente: form.exibirPortalCliente,
          geraGuiaPagamento: form.tipoObrigacao === 'Pagamento' ? form.geraGuiaPagamento : false,
          tipoObrigacao: form.tipoObrigacao,
          departamentoPrincipal: form.departamentoPrincipal || null,
          linkDocumento: form.linkDocumento || null,
          aguardandoCliente: form.aguardandoCliente || false,
          configVencimento: form.configVencimento,
          sabadoUtil: form.sabadoUtil,
          mesCompetencia: competenciaBase,
        };
      }
      if (form.status === 'concluido' && (!obrigacao || obrigacao.status !== 'concluido')) {
        payload.concluidoEm = new Date().toISOString();
        payload.concluidoPor = user.displayName || user.email || '';
      }
      await updateDoc(doc(db, 'obrigacoes', obrigacao.id), payload);

      sendNotification(
        user.uid,
        'Obrigação atualizada',
        `A obrigação "${form.titulo}" foi atualizada com sucesso.`,
        'info'
      );

      onClose();
    } catch (err: any) {
      console.error('Erro ao salvar obrigação:', err);
      if (err.code === 'permission-denied') {
        setErro('Permissão negada. Verifique se você tem autorização para realizar esta operação.');
      } else {
        setErro('Erro ao salvar. Verifique sua conexão e tente novamente.');
      }
      setSalvando(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
        className="bg-white rounded-lg shadow-2xl w-full max-w-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {origemControladaPorModelo ? 'Editar obrigação' : 'Editar obrigação legada'}
            </h2>
            {isLocked && <p className="text-[9px] text-blue-600 font-bold ">Biblioteca Blindada: Bloqueio Ativo</p>}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
          {origemControladaPorModelo ? (
            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">Origem da obrigação</p>
              <div className="mt-2 grid gap-3 md:grid-cols-3">
                <div>
                  <p className="text-[10px] font-bold text-slate-400">Modelo</p>
                  <p className="text-sm font-bold text-slate-800">{modelMatch?.titulo || form.titulo}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400">Recorrência</p>
                  <p className="text-sm font-bold text-slate-800">{modelMatch?.recorrencia || form.recorrencia || 'nenhuma'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400">Leitura</p>
                  <p className="text-sm font-bold text-slate-800">Obrigação derivada de vínculo/modelo</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-600">Obrigação legada</p>
              <p className="mt-2 text-sm font-medium text-slate-700">Este item foi criado antes do fluxo por vínculo. Ele continua editável, mas novas obrigações devem nascer apenas do motor automático.</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Nome da obrigação <span className="text-rose-500">*</span></label>
              <input autoFocus type="text" value={form.titulo} onChange={e => set('titulo', e.target.value)} placeholder="Ex.: DAS - Simples Nacional"
                disabled={isLocked}
                className={`w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 placeholder:text-slate-400 ${isLocked ? 'bg-slate-50 text-slate-400 cursor-not-allowed' : ''}`} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Tipo de obrigação</label>
              <select value={form.tipoObrigacao} onChange={e => {
                const tipo = e.target.value as TipoObrigacao;
                set('tipoObrigacao', tipo);
                set('geraGuiaPagamento', tipo === 'Pagamento');
              }}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white">
                {TIPOS_OBRIGACAO_OPCOES.map(tipo => <option key={tipo.id} value={tipo.id}>{tipo.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Departamento</label>
              <select value={form.departamentoPrincipal} onChange={e => set('departamentoPrincipal', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white">
                <option value="">Selecionar...</option>
                {departamentos.map(d => <option key={d.id} value={d.nome}>{d.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Status</label>
              <select value={form.status} onChange={e => set('status', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white">
                {COLUNAS.map(coluna => <option key={coluna.id} value={coluna.id}>{coluna.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Prioridade</label>
              <select value={form.prioridade} onChange={e => set('prioridade', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white">
                {PRIORIDADES.map(prioridade => <option key={prioridade.id} value={prioridade.id}>{prioridade.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Vencimento da obrigação</label>
              <input type="date" value={form.dataVencimento}
                onChange={e => set('dataVencimento', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Meta Interna da Obrigação</label>
              <input type="date" value={form.dataMeta}
                onChange={e => set('dataMeta', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Observações</label>
              <textarea value={form.descricao} onChange={e => set('descricao', e.target.value)} rows={3}
                className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white resize-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Responsável</label>
              <select value={form.responsavelId} onChange={e => set('responsavelId', e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 bg-white">
                <option value="">Selecionar...</option>
                {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </div>
          </div>

          {/* Portal visibility logic */}
          {portalBloqueadoPlano && (
            <p className="text-[10px] text-slate-400 font-medium italic">
              No Plano Essencial, as obrigações ficam visíveis apenas internamente. Faça upgrade para liberar o Portal do Cliente.
            </p>
          )}

          {/* Checklist */}
          <div className="space-y-3 pt-2">
            <label className="block text-[10px] font-bold text-slate-400 flex items-center gap-2 px-1">
              <List size={12} className="text-blue-500" /> Checklist de Execução
            </label>
            <div className="space-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
              {form.checklist.map((item: ChecklistItem) => (
                <div key={item.id} className="flex items-center gap-2 group/item">
                  <button onClick={() => toggleCheck(item.id)} className="shrink-0 text-slate-400 hover:text-blue-600 transition-colors">
                    {item.concluido ? <CheckSquare size={16} className="text-emerald-500" /> : <Square size={16} />}
                  </button>
                  <span className={`flex-1 text-sm font-medium ${item.concluido ? 'line-through text-slate-400' : 'text-slate-700'}`}>{item.texto}</span>
                  {!isLocked && (
                    <button onClick={() => set('checklist', form.checklist.filter((c: ChecklistItem) => c.id !== item.id))}
                      className="p-0.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-500 transition-all">
                      <X size={12} />
                    </button>
                  )}
                </div>
              ))}

              {!isLocked && (
                <div className="flex gap-2 pt-1">
                  <input type="text" value={form.novoItem} onChange={e => set('novoItem', e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }}
                    placeholder="Adicionar item..." className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500" />
                  <button onClick={addItem} className="p-1.5 bg-white border border-slate-200 text-slate-400 hover:text-blue-600 hover:border-blue-600 rounded-lg transition-colors">
                    <Plus size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Histórico de Auditoria */}
          {obrigacao?.historico && obrigacao.historico.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <label className="block text-[10px] font-bold text-slate-400 flex items-center gap-2">
                <HistoryIcon size={12} /> Histórico de Auditoria
              </label>
              <div className="space-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                {obrigacao.historico.map((log, idx: number) => (
                  <div key={idx} className="flex gap-3 text-[11px] leading-relaxed">
                    <span className="text-slate-400 font-medium tabular-nums shrink-0">{new Date(log.data).toLocaleDateString('pt-BR')} {new Date(log.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="text-slate-600 font-bold shrink-0">{log.autor}:</span>
                    <span className="text-slate-500">{log.texto}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {erro && <p className="text-xs text-rose-500 font-semibold bg-rose-50 px-3 py-2 rounded-lg">{erro}</p>}
        </div>

        <div className="flex gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
          <button onClick={handleSalvar} disabled={salvando}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60 flex items-center justify-center gap-2">
            {salvando ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Check size={15} />}
            {salvando ? 'Salvando...' : 'Salvar obrigação'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function formatarMoedaCampo(valor?: number): string {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) return '';
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function aplicarMascaraMoeda(val: string): string {
  const numeric = val.replace(/\D/g, '');
  if (!numeric) return '';
  return (parseFloat(numeric) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseMoedaCampo(val: string): number {
  if (!val) return 0;
  const parsed = parseFloat(val.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function isObrigacaoEmAtrasoHoje(dataVencimento?: string): boolean {
  if (!dataVencimento || !/^\d{4}-\d{2}-\d{2}/.test(dataVencimento)) return false;
  const hojeIso = new Date().toLocaleDateString('en-CA');
  return dataVencimento.slice(0, 10) < hojeIso;
}

// ── Modal: Detalhes da Obrigação (Google Workspace / M3) ──────────────────
function ModalObrigacaoDetalhes({
  obrigacao, onClose, onEdit, onStatusChange, onFinalizar, onUpdate,
  clientes, funcionarios, tags: _tags, modelos, userData
}: {
  obrigacao: Obrigacao; onClose: () => void; onEdit: () => void;
  onStatusChange: (id: string, s: ObrigacaoStatus) => void;
  onFinalizar?: (data?: any) => Promise<void> | void;
  onUpdate: (id: string, partial: Partial<Obrigacao>) => Promise<void>;
  clientes: Cliente[]; funcionarios: Funcionario[]; tags: TagObrigacao[];
  modelos: ModeloObrigacaoType[]; userData: any;
}) {
  const cliente = clientes.find(c => c.id === obrigacao.clienteId);
  const responsavel = funcionarios.find(f => f.id === obrigacao.responsavelId);
  const modeloOrigem = obrigacao.modeloId ? modelos.find(m => m.id === obrigacao.modeloId) : null;
  const status = COLUNAS.find(c => c.id === obrigacao.status) || COLUNAS[0];
  const prio = PRIORIDADES.find(p => p.id === obrigacao.prioridade) || PRIORIDADES[1];
  const { isModuloBloqueado: checkModulo, currentUser } = useAuth();

  const solicitacaoPendente = getSolicitacaoAtualizacaoGuiaPendente(obrigacao);
  const emAtraso = isObrigacaoEmAtrasoHoje(obrigacao.dataVencimento);
  const valorPrincipalInicial = obrigacao.valorPrincipal ?? obrigacao.valorApurado;

  // --- Lógica de Entrega Integrada ---
  const [exibirEntrega, setExibirEntrega] = useState(false);
  const [reemitindo, setReemitindo] = useState(false);
  const [opcao, setOpcao] = useState<'movimento' | 'sem_movimento'>(obrigacao.tipoObrigacao === 'Pagamento' ? 'movimento' : 'sem_movimento');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [justificativa, setJustificativa] = useState('');
  const [progresso, setProgresso] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [entregaErro, setEntregaErro] = useState('');

  const [tipoDocumento, setTipoDocumento] = useState<string>('declaracao');
  const [valorTotal, setValorTotal] = useState<string>(() => formatarMoedaCampo(valorPrincipalInicial));
  const [valorMulta, setValorMulta] = useState<string>(() => formatarMoedaCampo(obrigacao.valorMulta));
  const [valorJuros, setValorJuros] = useState<string>(() => formatarMoedaCampo(obrigacao.valorJuros));
  const [incluirAcrescimos, setIncluirAcrescimos] = useState<boolean>(
    () => Boolean(emAtraso || solicitacaoPendente || (obrigacao.valorMulta || 0) > 0 || (obrigacao.valorJuros || 0) > 0)
  );
  const [competencia, setCompetencia] = useState<string>('');
  const [exibirPortal, setExibirPortal] = useState(true);
  const [infoAdicional, setInfoAdicional] = useState('');
  const [novoVencimento, setNovoVencimento] = useState<string>(
    solicitacaoPendente?.novaDataPagamento || obrigacao.dataVencimento || ''
  );
  const [tipoAtualizacaoPortal, setTipoAtualizacaoPortal] = useState<'correcao' | 'complementar' | 'multa_juros'>(
    solicitacaoPendente ? 'multa_juros' : 'correcao'
  );
  const [observacaoAtualizacao, setObservacaoAtualizacao] = useState('');
  const documentoSemValorTributo = isTipoDocumentoSemValorTributo(tipoDocumento);
  // Concluir internamente não significa que houve protocolo, envio ou documento
  // para o cliente. O protocolo nativo sempre registra um idProtocolo.
  const possuiProtocolo = Boolean(obrigacao.idProtocolo);

  // Auto-Preenchimento Inteligente
  useEffect(() => {
    if (obrigacao.mesCompetencia) {
      setCompetencia(formatCompetenciaMesAno(obrigacao.mesCompetencia));
    } else if (obrigacao.dataVencimento) {
      const d = new Date(obrigacao.dataVencimento);
      d.setMonth(d.getMonth() - 1);
      setCompetencia(d.toISOString().substring(0, 7).split('-').reverse().join('/'));
    } else {
      setCompetencia(new Date().toISOString().substring(0, 7).split('-').reverse().join('/'));
    }

    const t = obrigacao.titulo.toLowerCase();
    if (t.includes('fgts') || t.includes('inss') || t.includes('das') || t.includes('pis') || t.includes('cofins') || t.includes('guia') || t.includes('imposto') || t.includes('darf') || t.includes('iss') || t.includes('icms') || obrigacao.tipoObrigacao === 'Pagamento') {
      setTipoDocumento('guia');
      setOpcao('movimento');
    } else if (t.includes('folha') || t.includes('pagamento') || t.includes('pro-labore')) {
      setTipoDocumento('folha');
      setOpcao('movimento');
      setValorTotal('');
    } else if (t.includes('recibo') || t.includes('comprovante')) {
      setTipoDocumento('recibo');
      setOpcao('movimento');
      setValorTotal('');
    } else {
      setTipoDocumento('declaracao');
      setValorTotal('');
    }

    const sol = getSolicitacaoAtualizacaoGuiaPendente(obrigacao);
    setValorTotal(formatarMoedaCampo(obrigacao.valorPrincipal ?? obrigacao.valorApurado));
    setValorMulta(formatarMoedaCampo(obrigacao.valorMulta));
    setValorJuros(formatarMoedaCampo(obrigacao.valorJuros));
    setNovoVencimento(sol?.novaDataPagamento || obrigacao.dataVencimento || '');
    setIncluirAcrescimos(
      Boolean(isObrigacaoEmAtrasoHoje(obrigacao.dataVencimento) || sol || (obrigacao.valorMulta || 0) > 0 || (obrigacao.valorJuros || 0) > 0)
    );
  }, [obrigacao.id]);

  const handleValorChange = (val: string) => setValorTotal(aplicarMascaraMoeda(val));
  const handleMultaChange = (val: string) => setValorMulta(aplicarMascaraMoeda(val));
  const handleJurosChange = (val: string) => setValorJuros(aplicarMascaraMoeda(val));

  const principalNum = parseMoedaCampo(valorTotal);
  const multaNum = (!documentoSemValorTributo && incluirAcrescimos) ? parseMoedaCampo(valorMulta) : 0;
  const jurosNum = (!documentoSemValorTributo && incluirAcrescimos) ? parseMoedaCampo(valorJuros) : 0;
  const totalGuiaFinalizar = Number((principalNum + multaNum + jurosNum).toFixed(2));

  const multaReemissaoNum = (tipoAtualizacaoPortal === 'multa_juros' || incluirAcrescimos) ? parseMoedaCampo(valorMulta) : 0;
  const jurosReemissaoNum = (tipoAtualizacaoPortal === 'multa_juros' || incluirAcrescimos) ? parseMoedaCampo(valorJuros) : 0;
  const totalGuiaReemissao = Number((principalNum + multaReemissaoNum + jurosReemissaoNum).toFixed(2));

  const handleFinalizarEProtocolar = async () => {
    setCarregando(true);
    setEntregaErro('');
    try {
      const currentUid = currentUser?.uid;
      if (!currentUid) throw new Error('Usuário não autenticado');

      let linkDoc = '';
      if (opcao === 'movimento' && arquivo) {
        const fileRef = ref(storage, `documentos/${currentUid}/obrigacoes/${obrigacao.id}/${arquivo.name}`);
        const uploadTask = uploadBytesResumable(fileRef, arquivo);
        await new Promise<void>((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snap) => setProgresso((snap.bytesTransferred / snap.totalBytes) * 100),
            reject,
            () => {
              getDownloadURL(uploadTask.snapshot.ref)
                .then((url) => {
                  linkDoc = url;
                  resolve();
                })
                .catch(reject);
            }
          );
        });
      }

      if (onFinalizar) {
        await onFinalizar({
          linkDocumento: linkDoc || undefined,
          semMovimento: opcao === 'sem_movimento',
          justificativaSemMovimento: opcao === 'sem_movimento' ? justificativa : undefined,
          tipoDocumento,
          valorTotal: documentoSemValorTributo ? 0 : totalGuiaFinalizar,
          valorPrincipal: documentoSemValorTributo ? 0 : principalNum,
          valorMulta: documentoSemValorTributo ? 0 : multaNum,
          valorJuros: documentoSemValorTributo ? 0 : jurosNum,
          dataVencimento: incluirAcrescimos && novoVencimento ? novoVencimento : undefined,
          competencia,
          exibirPortalCliente: exibirPortal,
          infoAdicionalPortal: infoAdicional || undefined
        });
      }
      onClose();
    } catch (err) {
      console.error('Erro ao processar protocolo:', err);
      setEntregaErro(getProtocolErrorMessage(err));
    } finally { setCarregando(false); }
  };

  const handleAtualizarEnvioCliente = async () => {
    if (!arquivo) {
      setEntregaErro('Selecione o arquivo que será enviado ao cliente.');
      return;
    }
    setCarregando(true);
    setEntregaErro('');
    try {
      const currentUid = currentUser?.uid;
      if (!currentUid) throw new Error('Usuário não autenticado');

      const fileRef = ref(storage, `documentos/${currentUid}/obrigacoes/${obrigacao.id}/reemissao_${Date.now()}_${arquivo.name}`);
      const uploadTask = uploadBytesResumable(fileRef, arquivo);

      let linkDoc = '';
      await new Promise<void>((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          (snap) => setProgresso((snap.bytesTransferred / snap.totalBytes) * 100),
          reject,
          () => {
            getDownloadURL(uploadTask.snapshot.ref)
              .then((url) => {
                linkDoc = url;
                resolve();
              })
              .catch(reject);
          }
        );
      });

      const valNum = totalGuiaReemissao;
      const temAcrescimo = multaReemissaoNum > 0 || jurosReemissaoNum > 0;
      const tipoLabel = tipoAtualizacaoPortal === 'correcao'
        ? 'Correção de arquivo'
        : tipoAtualizacaoPortal === 'complementar'
          ? 'Guia complementar'
          : 'Reemissão com multa/juros';
      const observacao = observacaoAtualizacao.trim()
        || (tipoAtualizacaoPortal === 'correcao'
          ? 'Arquivo corrigido enviado pelo contador.'
          : tipoAtualizacaoPortal === 'complementar'
            ? 'Guia complementar disponibilizada pelo contador.'
            : 'Guia reemitida com multa e juros.');
      const itemAtualizado = {
        url: linkDoc,
        path: linkDoc,
        valor: valNum || 0,
        vencimento: novoVencimento || '',
        dataUpload: new Date().toISOString(),
        autor: userData?.nome || 'Sistema',
        observacao
      };

      if (tipoAtualizacaoPortal === 'complementar') {
        await onUpdate(obrigacao.id, {
          exibirPortalCliente: true,
          tipoEnvioPortal: 'complementar',
          guiasComplementares: [...(obrigacao.guiasComplementares || []), itemAtualizado],
          observacaoCliente: observacao,
          infoAdicionalPortal: observacao,
          historico: [
            ...(obrigacao.historico || []),
            {
              data: new Date().toISOString(),
              autor: userData?.nome || 'Sistema',
              texto: `Guia complementar enviada ao cliente. Valor: R$ ${(valNum || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} | Vencimento: ${novoVencimento ? novoVencimento.split('-').reverse().join('/') : 'S/ Data'}`
            }
          ]
        });

        toast.success('Guia complementar enviada ao Portal do Cliente.');
        onClose();
        return;
      }

      const historicoAntigo = obrigacao.historicoGuias || [];
      const novaGuiaHistorico = {
        url: obrigacao.linkDocumento || '',
        path: obrigacao.linkDocumento || '',
        valor: obrigacao.valorApurado || 0,
        vencimento: obrigacao.dataVencimento || '',
        dataUpload: obrigacao.concluidoEm || new Date().toISOString(),
        autor: userData?.nome || 'Sistema'
      };

      const solAtual = getSolicitacaoAtualizacaoGuiaPendente(obrigacao);
      const agoraReemissao = new Date().toISOString();

      await onUpdate(obrigacao.id, {
        linkDocumento: linkDoc,
        valorApurado: valNum,
        valorPrincipal: principalNum > 0 ? principalNum : undefined,
        valorMulta: multaReemissaoNum > 0 ? multaReemissaoNum : 0,
        valorJuros: jurosReemissaoNum > 0 ? jurosReemissaoNum : 0,
        dataVencimento: novoVencimento,
        exibirPortalCliente: true,
        tipoEnvioPortal: tipoAtualizacaoPortal,
        observacaoCliente: observacao,
        infoAdicionalPortal: observacao,
        foiReemitida: true,
        lidoEm: '',
        ...(solAtual
          ? {
              solicitacaoAtualizacaoGuia: {
                ...solAtual,
                status: 'atendida',
                atendidoEm: agoraReemissao,
                atendidoPor: userData?.nome || 'Escritório',
              },
            }
          : {}),
        historicoGuias: [...historicoAntigo, novaGuiaHistorico],
        historico: [
          ...(obrigacao.historico || []),
          {
            tipo: 'reemissao_guia',
            data: agoraReemissao,
            autor: userData?.nome || 'Sistema',
            texto: `${tipoLabel}: arquivo atualizado no Portal do Cliente. Total: R$ ${(valNum || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}${temAcrescimo ? ` (Principal R$ ${principalNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · Multa R$ ${multaReemissaoNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · Juros R$ ${jurosReemissaoNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})` : ''} | Vencimento: ${novoVencimento ? novoVencimento.split('-').reverse().join('/') : 'S/ Data'}`
          }
        ]
      });

      toast.success(`${tipoLabel} enviada ao Portal do Cliente.`);
      onClose();
    } catch (err) {
      setEntregaErro('Erro ao atualizar o envio. Tente novamente.');
    } finally { setCarregando(false); }
  };

  const handleReenviarPortal = async () => {
    setCarregando(true);
    setEntregaErro('');
    try {
      const agora = new Date().toISOString();
      await onUpdate(obrigacao.id, {
        exibirPortalCliente: true,
        historico: [
          ...(obrigacao.historico || []),
          {
            data: agora,
            autor: userData?.nome || 'Sistema',
            texto: 'Obrigação reenviada ao Portal do Cliente.'
          }
        ]
      });
      toast.success('Obrigação reenviada para o Portal do Cliente.');
    } catch (err) {
      setEntregaErro('Erro ao reenviar para o portal. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const fieldInputCls =
    'w-full h-10 rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 text-sm font-medium text-[var(--m3-on-surface)] outline-none transition-all focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15';

  const moneyBoxCls =
    'flex items-center gap-2 h-10 rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 transition-all focus-within:bg-white focus-within:border-[var(--m3-primary)]/40 focus-within:ring-2 focus-within:ring-[var(--m3-primary)]/15';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] z-[250] flex items-center justify-end"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>

      <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 240 }}
        className="w-full max-w-2xl h-full bg-[var(--m3-surface)] shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}>

        {/* Header Superior M3 */}
        <div className="bg-white sticky top-0 z-30 border-b border-[#eef2f6] px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center hover:bg-[var(--m3-surface-low)] rounded-full text-[var(--m3-on-surface-variant)] transition-colors"
              title="Fechar"
            >
              <ArrowRight size={19} />
            </button>
            <div className="h-5 w-px bg-[#eef2f6]" />

            <div className="flex flex-col">
              <span className="text-[11px] font-medium text-[#5F6368] leading-none mb-1">Status da obrigação</span>
              <select
                value={obrigacao.status}
                onChange={(e) => onStatusChange(obrigacao.id, e.target.value as ObrigacaoStatus)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border-0 outline-none cursor-pointer transition-all hover:brightness-95 appearance-none ${status.bg} ${status.cor}`}
              >
                {COLUNAS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>

            {obrigacao.idProtocolo && (
              <>
                <div className="h-5 w-px bg-[#eef2f6]" />
                <div className="flex flex-col min-w-0">
                  <span className="text-[11px] font-medium text-[#5F6368] leading-none mb-1">Protocolo</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(obrigacao.idProtocolo || '');
                      toast.success('Protocolo copiado!');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-on-surface)] hover:bg-[var(--m3-primary-container)] hover:text-[var(--m3-on-primary-container)] transition-colors text-xs font-semibold tabular-nums"
                    title="Copiar número do protocolo"
                  >
                    <Copy size={12} />
                    <span className="truncate max-w-[160px]">{obrigacao.idProtocolo}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] text-[var(--m3-on-surface-variant)] text-xs font-semibold transition-colors"
            >
              Editar
            </button>
            {obrigacao.status === 'concluido' && possuiProtocolo && (
              <button
                type="button"
                onClick={() => {
                  const obrigacaoComResponsavel = {
                    ...obrigacao,
                    responsavelNome: obrigacao.responsavelNome || responsavel?.nome || 'Equipe Calc'
                  };
                  gerarProtocoloEntregaPDF(obrigacaoComResponsavel, cliente?.nome_empresa || '');
                }}
                className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white text-xs font-semibold transition-colors"
              >
                Gerar PDF
              </button>
            )}
          </div>
        </div>

        {/* Abas de Navegação M3 */}
        <div className="flex bg-white px-6 border-b border-[#eef2f6] gap-2">
          <button
            type="button"
            onClick={() => setExibirEntrega(false)}
            className={`px-4 py-3 text-xs font-semibold relative transition-colors ${!exibirEntrega ? 'text-[var(--m3-primary)]' : 'text-[#5F6368] hover:text-[var(--m3-on-surface)]'}`}
          >
            Dados da obrigação
            {!exibirEntrega && <motion.div layoutId="tab-underline" className="absolute bottom-0 left-3 right-3 h-0.5 bg-[var(--m3-primary)] rounded-full" />}
          </button>
          <button
            type="button"
            onClick={() => setExibirEntrega(true)}
            className={`px-4 py-3 text-xs font-semibold relative transition-colors ${exibirEntrega ? 'text-[var(--m3-primary)]' : 'text-[#5F6368] hover:text-[var(--m3-on-surface)]'}`}
          >
            {obrigacao.status === 'concluido' ? (possuiProtocolo ? 'Protocolo e guia' : 'Conclusão interna') : 'Conclusão e entrega'}
            {exibirEntrega && <motion.div layoutId="tab-underline" className="absolute bottom-0 left-3 right-3 h-0.5 bg-[var(--m3-primary)] rounded-full" />}
          </button>
        </div>

        {/* Conteúdo Principal Scrollable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">

          {!exibirEntrega ? (
            /* CONTEÚDO 1: DETALHES GERAIS */
            <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-[var(--m3-on-surface)] leading-snug">{obrigacao.titulo}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-[var(--m3-primary-container)]/70 px-3 py-1 text-xs font-medium text-[var(--m3-on-primary-container)]">
                    {cliente?.nome_empresa || 'Cliente não identificado'}
                  </span>
                  {obrigacao.foiReemitida && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-3 py-1 text-xs font-medium text-[#B06000]">
                      <RefreshCw size={12} />
                      Guia atualizada / reemitida
                    </span>
                  )}
                  {emAtraso && obrigacao.status !== 'concluido' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-error-container)] px-3 py-1 text-xs font-medium text-[var(--m3-error)]">
                      Em atraso
                    </span>
                  )}
                </div>
              </div>

              {solicitacaoPendente && (
                <div className="rounded-2xl bg-[#FEF7E0] p-4 sm:p-5 text-[#7A4100] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/85 text-[#B06000]">
                      <RefreshCw size={17} />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-[#7A4100]">
                        O cliente solicitou atualização desta guia vencida
                      </p>
                      <p className="text-xs text-[#7A4100]/90 tabular-nums">
                        {solicitacaoPendente.novaDataPagamento
                          ? `Nova data desejada para pagamento: ${formatDate(solicitacaoPendente.novaDataPagamento)}`
                          : 'O cliente solicitou recálculo com multa e juros.'}
                        {solicitacaoPendente.solicitadoEm
                          ? ` · Pedido em ${new Date(solicitacaoPendente.solicitadoEm).toLocaleDateString('pt-BR')} às ${new Date(solicitacaoPendente.solicitadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                          : ''}
                      </p>
                      {solicitacaoPendente.observacao && (
                        <p className="text-xs text-[#7A4100]/85 italic">
                          “{solicitacaoPendente.observacao}”
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTipoAtualizacaoPortal('multa_juros');
                      setIncluirAcrescimos(true);
                      if (solicitacaoPendente.novaDataPagamento) {
                        setNovoVencimento(solicitacaoPendente.novaDataPagamento);
                      }
                      setExibirEntrega(true);
                      setReemitindo(true);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#B06000] hover:brightness-95 px-4 h-9 text-xs font-semibold text-white transition-all"
                  >
                    <RefreshCw size={13} />
                    Reemitir guia agora
                  </button>
                </div>
              )}

              {/* Faixa única de metadados (sem caixotes aninhados) */}
              <div className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
                  <div className="p-4">
                    <p className="text-[11px] font-medium text-[#5F6368]">Competência</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums">
                      {formatCompetenciaMesAno(obrigacao.mesCompetencia)}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-medium text-[#5F6368]">Origem</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--m3-on-surface)] truncate" title={modeloOrigem?.titulo || 'Obrigação avulsa'}>
                      {modeloOrigem?.titulo || 'Obrigação avulsa'}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-medium text-[#5F6368]">Prioridade</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--m3-on-surface)]">{prio.label}</p>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-medium text-[#5F6368]">Tipo</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--m3-on-surface)]">{obrigacao.tipoObrigacao || 'Pagamento'}</p>
                  </div>
                </div>

                <div className="border-t border-[#eef2f6] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
                  <div className="p-4">
                    <p className="text-[11px] font-medium text-[#5F6368]">Responsável operacional</p>
                    <select
                      value={obrigacao.responsavelId || ''}
                      onChange={(e) => {
                        const f = funcionarios.find(fn => fn.id === e.target.value);
                        onUpdate(obrigacao.id, {
                          responsavelId: e.target.value,
                          responsavelNome: f ? f.nome : 'Pendente'
                        });
                      }}
                      className="mt-1 w-full bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] outline-none cursor-pointer hover:text-[var(--m3-primary)] transition-colors"
                    >
                      <option value="">Pendente</option>
                      {funcionarios.map(f => (
                        <option key={f.id} value={f.id}>{f.nome}</option>
                      ))}
                    </select>
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-medium text-[#5F6368]">Vencimento</p>
                    <input
                      type="date"
                      value={obrigacao.dataVencimento || ''}
                      onChange={(e) => onUpdate(obrigacao.id, { dataVencimento: e.target.value })}
                      className="mt-1 w-full bg-transparent text-sm font-semibold text-[var(--m3-error)] tabular-nums outline-none cursor-pointer"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-medium text-[#5F6368]">Meta interna</p>
                    <input
                      type="date"
                      value={obrigacao.dataMeta || ''}
                      onChange={(e) => onUpdate(obrigacao.id, { dataMeta: e.target.value })}
                      className="mt-1 w-full bg-transparent text-sm font-semibold text-[var(--m3-success)] tabular-nums outline-none cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {obrigacao.linkDocumento && (
                <div className="flex flex-col gap-3 rounded-2xl bg-[var(--m3-success-container)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[var(--m3-success)]">Documento já vinculado</p>
                    <p className="mt-0.5 text-xs text-[var(--m3-success)]/85">
                      O arquivo foi anexado ao CALC e esta obrigação está {obrigacao.status === 'concluido' ? 'concluída' : 'pendente'}.
                    </p>
                  </div>
                  <a
                    href={obrigacao.linkDocumento}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--m3-success)] px-4 h-9 text-xs font-semibold text-white transition-all hover:brightness-95"
                  >
                    Abrir documento
                  </a>
                </div>
              )}

              {/* Descrição e Checklist */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2.5">
                  <label className="block text-xs font-semibold text-[var(--m3-on-surface)]">
                    Contexto da obrigação
                  </label>
                  <textarea
                    value={obrigacao.descricao || ''}
                    onChange={(e) => onUpdate(obrigacao.id, { descricao: e.target.value })}
                    placeholder="Adicione observações operacionais sobre esta obrigação..."
                    className="w-full rounded-md bg-[var(--m3-surface-low)] border border-transparent p-3.5 text-xs font-medium text-[var(--m3-on-surface)] leading-relaxed min-h-[128px] outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 transition-all resize-none"
                  />
                </div>

                <div className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--m3-on-surface)]">Checklist (etapas)</p>
                  <div className="divide-y divide-[#f1f5f9]">
                    {obrigacao.checklist && obrigacao.checklist.length > 0 ? (
                      obrigacao.checklist.map((item) => (
                        <div key={item.id} className="flex items-center gap-3 py-2.5">
                          <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${item.concluido ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)] text-white' : 'border-[#C4C7C5]'}`}>
                            {item.concluido && <Check size={12} strokeWidth={3} />}
                          </div>
                          <span className={`text-xs font-medium ${item.concluido ? 'text-[#8E9196] line-through' : 'text-[var(--m3-on-surface)]'}`}>
                            {item.texto}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="py-10 text-center">
                        <p className="text-xs text-[#8E9196]">Nenhum passo definido</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Ação principal */}
              {obrigacao.status === 'concluido' && possuiProtocolo ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleReenviarPortal}
                    disabled={carregando}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] px-5 h-10 text-white text-xs font-semibold transition-all disabled:opacity-60"
                  >
                    {carregando ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    {carregando ? 'Reenviando...' : 'Reenviar ao portal'}
                  </button>
                </div>
              ) : obrigacao.status === 'concluido' ? (
                <div className="w-full rounded-2xl bg-[var(--m3-success-container)] px-5 py-4 text-center">
                  <p className="text-sm font-semibold text-[var(--m3-success)]">Concluída internamente</p>
                  <p className="mt-0.5 text-xs text-[var(--m3-success)]/85">
                    Nenhum protocolo ou envio ao cliente foi criado{obrigacao.linkDocumento ? '; o documento vinculado permanece disponível.' : '.'}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setExibirEntrega(true)}
                  className="w-full h-11 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2"
                >
                  Concluir e entregar obrigação
                </button>
              )}
            </div>
          ) : (
            /* CONTEÚDO 2: PROTOCOLO / FINALIZAÇÃO */
            <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-5">
              {obrigacao.status === 'concluido' ? (
                <div className="space-y-5">
                  {!reemitindo ? (
                    <div className="rounded-2xl bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
                      <div className="space-y-1">
                        <h3 className="text-base font-semibold text-[var(--m3-on-surface)]">
                          {possuiProtocolo ? 'Obrigação protocolada' : 'Obrigação concluída internamente'}
                        </h3>
                        <p className="text-xs text-[#5F6368]">
                          {possuiProtocolo
                            ? (obrigacao.exibirPortalCliente ? 'Registrada e enviada ao Portal do Cliente' : 'Registrada no CALC, sem envio ao cliente')
                            : 'Concluída no CALC, sem protocolo ou envio ao cliente'}
                        </p>
                      </div>

                      {/* Faixa de metadados sem bordas pesadas */}
                      <div className="rounded-xl bg-[var(--m3-surface)] grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
                        <div className="p-4">
                          <p className="text-[11px] font-medium text-[#5F6368]">Finalizado em</p>
                          <p className="mt-1 text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums">
                            {obrigacao.concluidoEm ? `${formatDate(obrigacao.concluidoEm.split('T')[0])} às ${obrigacao.concluidoEm.split('T')[1].substring(0, 5)}` : '-'}
                          </p>
                          {obrigacao.concluidoPor && <p className="mt-0.5 text-xs text-[#5F6368]">Por {obrigacao.concluidoPor}</p>}
                        </div>
                        {possuiProtocolo && obrigacao.exibirPortalCliente && (() => {
                          const cienciaIso = getDataCienciaCliente(obrigacao);
                          const cienciaDt = cienciaIso && cienciaIso !== 'confirmado' ? new Date(cienciaIso) : null;
                          const cienciaValida = cienciaDt && !Number.isNaN(cienciaDt.getTime());
                          return (
                            <div className="p-4">
                              <p className="text-[11px] font-medium text-[#5F6368]">Ciência do cliente</p>
                              <p className="mt-1 text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums">
                                {cienciaValida
                                  ? `${cienciaDt.toLocaleDateString('pt-BR')} às ${cienciaDt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                                  : cienciaIso
                                    ? 'Visualizado no portal'
                                    : 'Aguardando leitura'}
                              </p>
                            </div>
                          );
                        })()}
                        {!possuiProtocolo && (
                          <div className="p-4">
                            <p className="text-[11px] font-medium text-[var(--m3-success)]">Tipo de conclusão</p>
                            <p className="mt-1 text-sm font-semibold text-[var(--m3-success)]">Interna — sem envio ao cliente</p>
                          </div>
                        )}
                        {possuiProtocolo && !obrigacao.exibirPortalCliente && (
                          <div className="p-4">
                            <p className="text-[11px] font-medium text-[#B06000]">Portal do Cliente</p>
                            <p className="mt-1 text-sm font-semibold text-[#7A4100]">Não enviado por decisão confirmada</p>
                          </div>
                        )}
                      </div>

                      {!possuiProtocolo && obrigacao.linkDocumento && (
                        <div className="p-4 bg-[var(--m3-success-container)] rounded-xl flex items-center justify-between gap-4">
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-[var(--m3-success)]">Documento vinculado</p>
                            <p className="text-xs text-[var(--m3-success)]/85">Arquivo anexado na conclusão interna</p>
                          </div>
                          <a href={obrigacao.linkDocumento} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center rounded-full bg-white px-4 h-9 text-xs font-semibold text-[var(--m3-success)] hover:brightness-95 transition-all">
                            Abrir documento
                          </a>
                        </div>
                      )}

                      {possuiProtocolo && !documentoSemValorTributo && (
                        <div className="p-4 bg-[var(--m3-primary-container)]/40 rounded-xl flex items-center justify-between gap-4">
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-xs font-semibold text-[var(--m3-on-primary-container)]">Guia principal ativa</p>
                            <p className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums">
                              R$ {(obrigacao.valorApurado || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </p>
                            {((obrigacao.valorMulta || 0) > 0 || (obrigacao.valorJuros || 0) > 0) && (
                              <p className="text-xs text-[#5F6368] tabular-nums">
                                Principal R$ {(obrigacao.valorPrincipal ?? Math.max(0, (obrigacao.valorApurado || 0) - (obrigacao.valorMulta || 0) - (obrigacao.valorJuros || 0))).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                {(obrigacao.valorMulta || 0) > 0 ? ` · Multa R$ ${(obrigacao.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}
                                {(obrigacao.valorJuros || 0) > 0 ? ` · Juros R$ ${(obrigacao.valorJuros || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}
                              </p>
                            )}
                          </div>
                          {obrigacao.linkDocumento && (
                            <a href={obrigacao.linkDocumento} target="_blank" rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center rounded-full bg-white px-4 h-9 text-xs font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary)] hover:text-white transition-colors">
                              Visualizar
                            </a>
                          )}
                        </div>
                      )}

                      {/* Histórico de Versões de Guias */}
                      {possuiProtocolo && !documentoSemValorTributo && obrigacao.historicoGuias && obrigacao.historicoGuias.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[#5F6368]">Histórico de reemissões</p>
                          <div className="divide-y divide-[#f1f5f9] rounded-xl bg-[var(--m3-surface)] px-4">
                            {obrigacao.historicoGuias.map((h, i) => (
                              <div key={i} className="flex items-center justify-between py-3">
                                <div className="space-y-0.5">
                                  <p className="text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums">
                                    Reemitida em {new Date(h.dataUpload).toLocaleDateString('pt-BR')}
                                  </p>
                                  <p className="text-xs text-[#5F6368] tabular-nums">
                                    Valor anterior: R$ {h.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </p>
                                </div>
                                <a href={h.url} target="_blank" rel="noopener noreferrer" className="p-2 hover:bg-white rounded-full text-[#5F6368] hover:text-[var(--m3-primary)] transition-colors">
                                  <Download size={15} />
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {possuiProtocolo && obrigacao.guiasComplementares && obrigacao.guiasComplementares.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[#5F6368]">Guias complementares</p>
                          <div className="divide-y divide-[#eef2f6] rounded-xl bg-[var(--m3-primary-container)]/30 px-4">
                            {obrigacao.guiasComplementares.map((g, i) => (
                              <div key={i} className="flex items-center justify-between py-3">
                                <div className="space-y-0.5">
                                  <p className="text-xs font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                                    Complementar {g.vencimento ? `· venc. ${g.vencimento.split('-').reverse().join('/')}` : ''}
                                  </p>
                                  <p className="text-xs text-[#5F6368] tabular-nums">
                                    R$ {(g.valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </p>
                                </div>
                                <a href={g.url} target="_blank" rel="noopener noreferrer" className="p-2 hover:bg-white rounded-full text-[var(--m3-primary)] transition-colors">
                                  <Download size={15} />
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {possuiProtocolo && obrigacao.semMovimento && (
                        <div className="p-4 bg-[#FEF7E0] rounded-xl space-y-1.5">
                          <p className="text-xs font-semibold text-[#7A4100]">Entrega sem movimento</p>
                          <p className="text-xs text-[#7A4100]/90 italic leading-relaxed">
                            “{obrigacao.justificativaSemMovimento}”
                          </p>
                        </div>
                      )}

                      <div className="pt-2 flex flex-col gap-2.5">
                        {possuiProtocolo && obrigacao.exibirPortalCliente && (
                          <button
                            type="button"
                            onClick={() => setReemitindo(true)}
                            className="w-full h-11 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white text-xs font-semibold transition-all flex items-center justify-center gap-2"
                          >
                            <RefreshCw size={14} />
                            Corrigir, complementar ou reemitir com multa/juros
                          </button>
                        )}
                        {possuiProtocolo && (
                          <button
                            type="button"
                            onClick={() => {
                              const tPdf = { ...obrigacao, responsavelNome: responsavel?.nome || 'Equipe Calc' };
                              gerarProtocoloEntregaPDF(tPdf, cliente?.nome_empresa || '');
                            }}
                            className="w-full h-10 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] text-[var(--m3-on-surface)] text-xs font-semibold transition-colors flex items-center justify-center gap-2"
                          >
                            Reemitir comprovante em PDF
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExibirEntrega(false)}
                          className="w-full py-2 text-xs font-medium text-[#5F6368] hover:text-[var(--m3-on-surface)] transition-colors"
                        >
                          Voltar aos detalhes
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* FORMULÁRIO DE REEMISSÃO (M3) */
                    <div className="rounded-2xl bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5 animate-in fade-in slide-in-from-bottom-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <h3 className="text-base font-semibold text-[var(--m3-on-surface)]">Atualizar envio ao cliente</h3>
                          <p className="text-xs text-[#5F6368]">
                            Envie uma correção, guia complementar ou reemissão com multa e juros
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReemitindo(false)}
                          className="p-2 hover:bg-[var(--m3-surface-low)] rounded-full text-[#5F6368] transition-colors"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[var(--m3-primary-container)]/45 text-xs text-[var(--m3-on-primary-container)] leading-relaxed">
                        {tipoAtualizacaoPortal === 'complementar'
                          ? 'A guia complementar será adicionada ao portal sem remover o documento principal já enviado.'
                          : 'O arquivo atual será substituído no portal e a versão anterior ficará guardada no histórico desta obrigação.'}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-[#5F6368]">Tipo de atualização</label>
                          <select
                            value={tipoAtualizacaoPortal}
                            onChange={e => {
                              const next = e.target.value as 'correcao' | 'complementar' | 'multa_juros';
                              setTipoAtualizacaoPortal(next);
                              if (next === 'multa_juros') setIncluirAcrescimos(true);
                            }}
                            className={fieldInputCls}
                          >
                            <option value="correcao">Correção do arquivo enviado</option>
                            <option value="complementar">Guia complementar</option>
                            <option value="multa_juros">Reemissão com multa e juros</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-[#5F6368]">Nova data de vencimento</label>
                          <input
                            type="date"
                            value={novoVencimento}
                            onChange={e => setNovoVencimento(e.target.value)}
                            className={`${fieldInputCls} tabular-nums`}
                          />
                        </div>
                      </div>

                      {/* Composição de valores: Principal + Multa + Juros */}
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-[#5F6368]">
                            {tipoAtualizacaoPortal === 'multa_juros' || incluirAcrescimos ? 'Valor principal do tributo (R$)' : 'Valor da guia (R$)'}
                          </label>
                          <div className={moneyBoxCls}>
                            <span className="text-xs font-semibold text-[#8E9196]">R$</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={valorTotal}
                              onChange={e => handleValorChange(e.target.value)}
                              placeholder="0,00"
                              className="bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full placeholder:text-[#C4C7C5]"
                            />
                          </div>
                        </div>

                        {tipoAtualizacaoPortal === 'multa_juros' || incluirAcrescimos ? (
                          <div className="rounded-xl bg-[#FEF7E0]/65 p-4 space-y-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#7A4100]">Acréscimos por atraso</span>
                              {tipoAtualizacaoPortal !== 'multa_juros' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIncluirAcrescimos(false);
                                    setValorMulta('');
                                    setValorJuros('');
                                  }}
                                  className="text-xs font-medium text-[#7A4100]/80 hover:text-[#7A4100]"
                                >
                                  Remover
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-[#7A4100]">Multa (R$)</label>
                                <div className="flex items-center gap-2 h-10 rounded-md bg-white border border-transparent px-3.5 focus-within:border-[#B06000]/40 focus-within:ring-2 focus-within:ring-[#B06000]/15 transition-all">
                                  <span className="text-xs font-semibold text-[#8E9196]">R$</span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={valorMulta}
                                    onChange={e => handleMultaChange(e.target.value)}
                                    placeholder="0,00"
                                    className="bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full placeholder:text-[#C4C7C5]"
                                  />
                                </div>
                              </div>
                              <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-[#7A4100]">Juros (R$)</label>
                                <div className="flex items-center gap-2 h-10 rounded-md bg-white border border-transparent px-3.5 focus-within:border-[#B06000]/40 focus-within:ring-2 focus-within:ring-[#B06000]/15 transition-all">
                                  <span className="text-xs font-semibold text-[#8E9196]">R$</span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={valorJuros}
                                    onChange={e => handleJurosChange(e.target.value)}
                                    placeholder="0,00"
                                    className="bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full placeholder:text-[#C4C7C5]"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-2.5 border-t border-[#B06000]/15">
                              <span className="text-xs font-medium text-[#7A4100]">Total atualizado da guia</span>
                              <span className="text-base font-bold text-[#7A4100] tabular-nums">
                                {totalGuiaReemissao.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIncluirAcrescimos(true)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] px-3.5 h-8 text-xs font-medium text-[var(--m3-on-surface-variant)] transition-colors"
                          >
                            + Adicionar multa e juros por atraso
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-[#5F6368]">Anexar arquivo atualizado (PDF)</label>
                        <div className="relative group cursor-pointer">
                          <input
                            type="file"
                            onChange={e => setArquivo(e.target.files?.[0] || null)}
                            className="absolute inset-0 opacity-0 cursor-pointer z-20"
                          />
                          <div className={`w-full py-6 border border-dashed rounded-2xl flex flex-col items-center justify-center gap-1.5 transition-all ${arquivo ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35' : 'border-[#C4C7C5] bg-[var(--m3-surface)] hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/20'}`}>
                            <Upload size={18} className={arquivo ? 'text-[var(--m3-primary)]' : 'text-[#5F6368]'} />
                            <span className={`text-xs font-semibold ${arquivo ? 'text-[var(--m3-primary)]' : 'text-[var(--m3-on-surface-variant)]'}`}>
                              {arquivo ? arquivo.name : 'Clique ou arraste o novo arquivo PDF'}
                            </span>
                            {arquivo && <span className="text-[11px] text-[var(--m3-primary)]">Arquivo pronto para envio</span>}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-[#5F6368]">Mensagem para o cliente</label>
                        <textarea
                          value={observacaoAtualizacao}
                          onChange={e => setObservacaoAtualizacao(e.target.value)}
                          rows={2}
                          placeholder="Explique o motivo da atualização ou recálculo da guia..."
                          className="w-full rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 py-2.5 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 transition-all resize-none"
                        />
                      </div>

                      {entregaErro && (
                        <p className="p-3 bg-[var(--m3-error-container)] text-[var(--m3-error)] text-xs font-medium rounded-xl">
                          {entregaErro}
                        </p>
                      )}

                      <div className="flex gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setReemitindo(false)}
                          className="flex-1 h-10 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] text-xs font-semibold text-[var(--m3-on-surface-variant)] transition-colors"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleAtualizarEnvioCliente}
                          disabled={carregando || !arquivo}
                          className="flex-[2] h-10 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white text-xs font-semibold transition-all flex items-center justify-center disabled:opacity-50"
                        >
                          {carregando ? 'Processando...' : 'Enviar guia atualizada ao cliente'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Formulário de Finalização — Google Workspace / M3 */
                <div className="rounded-2xl bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-[var(--m3-on-surface)]">Finalizar obrigação</h3>
                    <p className="text-xs text-[#5F6368]">
                      {checkModulo('protocolo')
                        ? 'A finalização não gera protocolo neste plano.'
                        : 'O protocolo e a guia serão disponibilizados automaticamente no Portal do Cliente'}
                    </p>
                  </div>

                  {solicitacaoPendente && (
                    <div className="rounded-xl bg-[#FEF7E0] px-4 py-3 text-xs text-[#7A4100] flex items-center gap-2.5">
                      <RefreshCw size={15} className="shrink-0 text-[#B06000]" />
                      <span className="tabular-nums">
                        Cliente solicitou recálculo{solicitacaoPendente.novaDataPagamento ? ` para pagamento em ${formatDate(solicitacaoPendente.novaDataPagamento)}` : ''}. Informe abaixo o valor principal, multa e juros.
                      </span>
                    </div>
                  )}

                  {/* Toggle Movimento/Sem Movimento em pílula M3 */}
                  <div className="flex p-1 bg-[var(--m3-surface-low)] rounded-full">
                    <button
                      type="button"
                      onClick={() => setOpcao('movimento')}
                      className={`flex-1 h-9 rounded-full text-xs font-semibold transition-all ${opcao === 'movimento' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_3px_rgba(15,23,42,0.08)]' : 'text-[#5F6368] hover:text-[var(--m3-on-surface)]'}`}
                    >
                      Com movimento
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpcao('sem_movimento')}
                      className={`flex-1 h-9 rounded-full text-xs font-semibold transition-all ${opcao === 'sem_movimento' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_3px_rgba(15,23,42,0.08)]' : 'text-[#5F6368] hover:text-[var(--m3-on-surface)]'}`}
                    >
                      Sem movimento
                    </button>
                  </div>

                  {/* Metadados */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#5F6368]">Tipo de documento</label>
                      <select
                        value={tipoDocumento}
                        onChange={e => {
                          setTipoDocumento(e.target.value);
                          if (isTipoDocumentoSemValorTributo(e.target.value)) {
                            setValorTotal('');
                            setValorMulta('');
                            setValorJuros('');
                          }
                        }}
                        className={fieldInputCls}
                      >
                        <option value="guia">Guia de Imposto</option>
                        <option value="folha">Folha de Pagamento</option>
                        <option value="declaracao">Recibo / Declaração</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#5F6368]">Competência</label>
                      <input
                        type="text"
                        value={competencia}
                        onChange={e => setCompetencia(e.target.value)}
                        placeholder="MM/AAAA"
                        className={`${fieldInputCls} tabular-nums`}
                      />
                    </div>
                  </div>

                  {opcao === 'movimento' ? (
                    <div className="space-y-4">
                      {/* Valor Principal + Multa/Juros */}
                      {!documentoSemValorTributo && (
                        <div className="space-y-3">
                          <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-[#5F6368]">
                              {incluirAcrescimos ? 'Valor principal do tributo (R$)' : 'Valor do tributo (R$)'}
                            </label>
                            <div className={moneyBoxCls}>
                              <span className="text-xs font-semibold text-[#8E9196]">R$</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={valorTotal}
                                onChange={e => handleValorChange(e.target.value)}
                                placeholder="0,00"
                                className="bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full placeholder:text-[#C4C7C5]"
                              />
                            </div>
                          </div>

                          {incluirAcrescimos ? (
                            <div className="rounded-xl bg-[#FEF7E0]/65 p-4 space-y-3.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#7A4100]">
                                  Acréscimos por atraso (multa e juros)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIncluirAcrescimos(false);
                                    setValorMulta('');
                                    setValorJuros('');
                                  }}
                                  className="text-xs font-medium text-[#7A4100]/80 hover:text-[#7A4100]"
                                >
                                  Ocultar
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1.5">
                                  <label className="block text-xs font-medium text-[#7A4100]">Multa (R$)</label>
                                  <div className="flex items-center gap-2 h-10 rounded-md bg-white border border-transparent px-3 focus-within:border-[#B06000]/40 focus-within:ring-2 focus-within:ring-[#B06000]/15 transition-all">
                                    <span className="text-xs font-semibold text-[#8E9196]">R$</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={valorMulta}
                                      onChange={e => handleMultaChange(e.target.value)}
                                      placeholder="0,00"
                                      className="bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full placeholder:text-[#C4C7C5]"
                                    />
                                  </div>
                                </div>
                                <div className="space-y-1.5">
                                  <label className="block text-xs font-medium text-[#7A4100]">Juros (R$)</label>
                                  <div className="flex items-center gap-2 h-10 rounded-md bg-white border border-transparent px-3 focus-within:border-[#B06000]/40 focus-within:ring-2 focus-within:ring-[#B06000]/15 transition-all">
                                    <span className="text-xs font-semibold text-[#8E9196]">R$</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={valorJuros}
                                      onChange={e => handleJurosChange(e.target.value)}
                                      placeholder="0,00"
                                      className="bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full placeholder:text-[#C4C7C5]"
                                    />
                                  </div>
                                </div>
                                <div className="space-y-1.5">
                                  <label className="block text-xs font-medium text-[#7A4100]">Novo vencimento</label>
                                  <input
                                    type="date"
                                    value={novoVencimento}
                                    onChange={e => setNovoVencimento(e.target.value)}
                                    className="w-full h-10 rounded-md bg-white border border-transparent px-3 text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none focus:border-[#B06000]/40 focus:ring-2 focus:ring-[#B06000]/15 transition-all"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-2.5 border-t border-[#B06000]/15">
                                <span className="text-xs font-medium text-[#7A4100]">
                                  Total da guia (principal + multa + juros)
                                </span>
                                <span className="text-base font-bold text-[#7A4100] tabular-nums">
                                  {totalGuiaFinalizar.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setIncluirAcrescimos(true)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] px-3.5 h-8 text-xs font-medium text-[var(--m3-on-surface-variant)] transition-colors"
                            >
                              + Adicionar multa e juros por atraso
                            </button>
                          )}
                        </div>
                      )}

                      {/* Upload */}
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-[#5F6368]">Anexar PDF</label>
                        {obrigacao.linkDocumento && (
                          <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--m3-success-container)] px-3.5 py-2.5">
                            <span className="text-xs font-medium text-[var(--m3-success)]">Já existe um documento vinculado.</span>
                            <a href={obrigacao.linkDocumento} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[var(--m3-success)] underline">
                              Abrir atual
                            </a>
                          </div>
                        )}
                        <div className="relative group cursor-pointer">
                          <input
                            type="file"
                            onChange={e => setArquivo(e.target.files?.[0] || null)}
                            className="absolute inset-0 opacity-0 cursor-pointer z-20"
                          />
                          <div className={`w-full py-5 border border-dashed rounded-2xl flex items-center justify-center gap-2 transition-all ${arquivo ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35' : 'border-[#C4C7C5] bg-[var(--m3-surface)] hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/20'}`}>
                            <Upload size={16} className={arquivo ? 'text-[var(--m3-primary)]' : 'text-[#5F6368]'} />
                            <span className={`text-xs font-semibold ${arquivo ? 'text-[var(--m3-primary)]' : 'text-[var(--m3-on-surface-variant)]'}`}>
                              {arquivo ? arquivo.name : 'Selecionar documento'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#5F6368]">Justificativa da inatividade</label>
                      <textarea
                        value={justificativa}
                        onChange={e => setJustificativa(e.target.value)}
                        rows={3}
                        className="w-full rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 py-2.5 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 transition-all resize-none"
                        placeholder="Informe o motivo da falta de movimento..."
                      />
                    </div>
                  )}

                  {/* Rodapé e Ações */}
                  <div className="pt-4 border-t border-[#eef2f6] space-y-4">
                    <div className="flex items-center justify-between p-3.5 bg-[var(--m3-surface)] rounded-xl">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-[var(--m3-on-surface)] flex items-center gap-1.5">
                          Publicar no Portal do Cliente
                          {checkModulo('portal') && <Lock size={12} className="text-amber-500" />}
                        </p>
                        <p className="text-[11px] text-[#5F6368]">
                          {checkModulo('portal') ? 'Indisponível no plano atual' : 'Visível para o cliente baixar e confirmar'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => !checkModulo('portal') && setExibirPortal(!exibirPortal)}
                        className={`w-11 h-6 rounded-full transition-all relative ${exibirPortal && !checkModulo('portal') ? 'bg-[var(--m3-primary)]' : 'bg-[#C4C7C5]'} ${checkModulo('portal') ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm ${exibirPortal && !checkModulo('portal') ? 'left-6' : 'left-1'}`} />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <textarea
                        value={infoAdicional}
                        onChange={e => setInfoAdicional(e.target.value)}
                        placeholder="Mensagem adicional ou observações para o cliente..."
                        rows={2}
                        className="w-full rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 py-2.5 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 transition-all resize-none"
                      />
                    </div>

                    {entregaErro && (
                      <p className="p-3 bg-[var(--m3-error-container)] text-[var(--m3-error)] text-xs font-medium rounded-xl">
                        {entregaErro}
                      </p>
                    )}

                    <div className="flex gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setExibirEntrega(false)}
                        className="flex-1 h-10 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] text-xs font-semibold text-[var(--m3-on-surface-variant)] transition-colors"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleFinalizarEProtocolar}
                        disabled={carregando}
                        className="flex-[2] h-10 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white text-xs font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {carregando ? 'Processando...' : checkModulo('protocolo') ? 'Apenas finalizar' : 'Finalizar e protocolar'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé Externo M3 */}
        <div className="px-6 py-3.5 bg-white border-t border-[#eef2f6] flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-[#5F6368]">Registrada no sistema</span>
            <p className="text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums">
              {formatDate(obrigacao.createdAt?.toDate?.()?.toISOString()?.split('T')[0] || '') || '-'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 h-9 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] text-xs font-semibold text-[var(--m3-on-surface)] transition-colors"
          >
            Fechar
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Modal de Conclusão Inteligente (Google Workspace / M3) ──────────────────────────
function ModalConclusaoObrigacao({
  obrigacao,
  onClose,
  onFinalizar
}: {
  obrigacao: Obrigacao;
  onClose: () => void;
  onFinalizar: (data: {
    linkDocumento?: string;
    semMovimento: boolean;
    justificativaSemMovimento?: string;
    tipoDocumento?: string;
    valorTotal?: number;
    valorPrincipal?: number;
    valorMulta?: number;
    valorJuros?: number;
    dataVencimento?: string;
    infoAdicionalPortal?: string;
    exibirPortalCliente?: boolean;
    competencia?: string;
  }) => Promise<void>;
}) {
  const { currentUser } = useAuth();
  const solicitacaoPendente = getSolicitacaoAtualizacaoGuiaPendente(obrigacao);
  const emAtraso = isObrigacaoEmAtrasoHoje(obrigacao.dataVencimento);

  const [opcao, setOpcao] = useState<'movimento' | 'sem_movimento'>(obrigacao.tipoObrigacao === 'Pagamento' ? 'movimento' : 'sem_movimento');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [justificativa, setJustificativa] = useState('');
  const [progresso, setProgresso] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const [tipoDocumento, setTipoDocumento] = useState<string>(obrigacao.tipoObrigacao === 'Pagamento' ? 'guia' : 'declaracao');
  const [valorTotal, setValorTotal] = useState<string>(() => formatarMoedaCampo(obrigacao.valorPrincipal ?? obrigacao.valorApurado));
  const [valorMulta, setValorMulta] = useState<string>(() => formatarMoedaCampo(obrigacao.valorMulta));
  const [valorJuros, setValorJuros] = useState<string>(() => formatarMoedaCampo(obrigacao.valorJuros));
  const [incluirAcrescimos, setIncluirAcrescimos] = useState<boolean>(
    () => Boolean(emAtraso || solicitacaoPendente || (obrigacao.valorMulta || 0) > 0 || (obrigacao.valorJuros || 0) > 0)
  );
  const [novoVencimento, setNovoVencimento] = useState<string>(
    solicitacaoPendente?.novaDataPagamento || obrigacao.dataVencimento || ''
  );
  const [competencia, setCompetencia] = useState<string>(() => {
    if (obrigacao.mesCompetencia) {
      return formatCompetenciaMesAno(obrigacao.mesCompetencia);
    }
    if (obrigacao.dataVencimento) {
      const d = new Date(obrigacao.dataVencimento);
      d.setMonth(d.getMonth() - 1);
      return d.toISOString().substring(0, 7).split('-').reverse().join('/');
    }
    return new Date().toISOString().substring(0, 7).split('-').reverse().join('/');
  });
  const [exibirPortal, setExibirPortal] = useState(true);
  const [infoAdicional, setInfoAdicional] = useState('');
  const documentoSemValorTributo = isTipoDocumentoSemValorTributo(tipoDocumento);

  const principalNum = parseMoedaCampo(valorTotal);
  const multaNum = (!documentoSemValorTributo && incluirAcrescimos) ? parseMoedaCampo(valorMulta) : 0;
  const jurosNum = (!documentoSemValorTributo && incluirAcrescimos) ? parseMoedaCampo(valorJuros) : 0;
  const totalGuiaNum = Number((principalNum + multaNum + jurosNum).toFixed(2));

  const handleUploadEFinalizar = async () => {
    setCarregando(true);
    setErro('');
    try {
      const currentUid = currentUser?.uid;
      if (!currentUid) throw new Error('Usuário não autenticado');

      let linkDocumento = '';

      if (opcao === 'movimento') {
        if (!arquivo && (obrigacao.geraGuiaPagamento || obrigacao.tipoObrigacao === 'Pagamento')) {
          setErro('Por favor, anexe o documento/guia para concluir com movimento.');
          setCarregando(false);
          return;
        }

        if (arquivo) {
          const fileRef = ref(storage, `documentos/${currentUid}/obrigacoes/${obrigacao.id}/${arquivo.name}`);
          const uploadTask = uploadBytesResumable(fileRef, arquivo);

          await new Promise<void>((resolve, reject) => {
            uploadTask.on('state_changed',
              (snapshot) => {
                const p = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                setProgresso(p);
              },
              (error) => reject(error),
              () => {
                getDownloadURL(uploadTask.snapshot.ref)
                  .then((url) => {
                    linkDocumento = url;
                    resolve();
                  })
                  .catch(reject);
              }
            );
          });
        }
      }

      await onFinalizar({
        linkDocumento: linkDocumento || undefined,
        semMovimento: opcao === 'sem_movimento',
        justificativaSemMovimento: opcao === 'sem_movimento' ? justificativa : undefined,
        tipoDocumento,
        valorTotal: documentoSemValorTributo ? 0 : totalGuiaNum,
        valorPrincipal: documentoSemValorTributo ? 0 : principalNum,
        valorMulta: documentoSemValorTributo ? 0 : multaNum,
        valorJuros: documentoSemValorTributo ? 0 : jurosNum,
        dataVencimento: incluirAcrescimos && novoVencimento ? novoVencimento : undefined,
        competencia,
        exibirPortalCliente: exibirPortal,
        infoAdicionalPortal: infoAdicional || undefined
      });
    } catch (err: any) {
      console.error('Erro ao processar conclusão:', err);
      setErro(getProtocolErrorMessage(err));
    } finally {
      setCarregando(false);
    }
  };

  const fieldInputCls =
    'w-full h-10 rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 text-sm font-medium text-[var(--m3-on-surface)] outline-none transition-all focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] z-[300] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.div initial={{ scale: 0.96, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 16 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">

        <div className="px-6 py-4 border-b border-[#eef2f6] flex items-center justify-between bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-full flex items-center justify-center shrink-0">
              <CheckCircle size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">Protocolo de entrega</h2>
              <p className="text-xs text-[#5F6368] truncate">{obrigacao.titulo}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-[var(--m3-surface-low)] rounded-full transition-colors text-[#5F6368]">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--m3-surface-low)] rounded-full">
            <button
              type="button"
              onClick={() => setOpcao('movimento')}
              className={`h-9 rounded-full text-xs font-semibold transition-all flex items-center justify-center gap-2 ${opcao === 'movimento' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_3px_rgba(15,23,42,0.08)]' : 'text-[#5F6368] hover:text-[var(--m3-on-surface)]'}`}
            >
              <FileText size={14} />
              Com movimento
            </button>
            <button
              type="button"
              onClick={() => setOpcao('sem_movimento')}
              className={`h-9 rounded-full text-xs font-semibold transition-all flex items-center justify-center gap-2 ${opcao === 'sem_movimento' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_3px_rgba(15,23,42,0.08)]' : 'text-[#5F6368] hover:text-[var(--m3-on-surface)]'}`}
            >
              <AlertCircle size={14} />
              Sem movimento
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#5F6368]">Tipo de documento</label>
              <select
                value={tipoDocumento}
                onChange={e => {
                  setTipoDocumento(e.target.value);
                  if (isTipoDocumentoSemValorTributo(e.target.value)) {
                    setValorTotal('');
                    setValorMulta('');
                    setValorJuros('');
                  }
                }}
                className={fieldInputCls}
              >
                <option value="guia">Guia de Imposto</option>
                <option value="folha">Folha de Pagamento</option>
                <option value="declaracao">Declaração Acessória</option>
                <option value="recibo">Recibo / Comprovante</option>
                <option value="outros">Outros Documentos</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#5F6368]">Competência</label>
              <input
                type="text"
                value={competencia}
                onChange={e => setCompetencia(e.target.value)}
                placeholder="MM/AAAA"
                className={`${fieldInputCls} tabular-nums`}
              />
            </div>
          </div>

          {opcao === 'movimento' && (
            <>
              {!documentoSemValorTributo && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#5F6368]">
                      {incluirAcrescimos ? 'Valor principal do tributo (R$)' : 'Valor do tributo (R$)'}
                    </label>
                    <div className="flex items-center gap-2 h-10 rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 focus-within:bg-white focus-within:border-[var(--m3-primary)]/40 focus-within:ring-2 focus-within:ring-[var(--m3-primary)]/15 transition-all">
                      <span className="text-xs font-semibold text-[#8E9196]">R$</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={valorTotal}
                        onChange={e => setValorTotal(aplicarMascaraMoeda(e.target.value))}
                        placeholder="0,00"
                        className="bg-transparent text-sm font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full placeholder:text-[#C4C7C5]"
                      />
                    </div>
                  </div>

                  {incluirAcrescimos ? (
                    <div className="rounded-xl bg-[#FEF7E0]/65 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#7A4100]">Acréscimos por atraso</span>
                        <button
                          type="button"
                          onClick={() => {
                            setIncluirAcrescimos(false);
                            setValorMulta('');
                            setValorJuros('');
                          }}
                          className="text-xs font-medium text-[#7A4100]/80 hover:text-[#7A4100]"
                        >
                          Ocultar
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-[#7A4100]">Multa (R$)</label>
                          <div className="flex items-center gap-1.5 h-9 rounded-md bg-white px-2.5">
                            <span className="text-[11px] font-semibold text-[#8E9196]">R$</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={valorMulta}
                              onChange={e => setValorMulta(aplicarMascaraMoeda(e.target.value))}
                              placeholder="0,00"
                              className="bg-transparent text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-[#7A4100]">Juros (R$)</label>
                          <div className="flex items-center gap-1.5 h-9 rounded-md bg-white px-2.5">
                            <span className="text-[11px] font-semibold text-[#8E9196]">R$</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={valorJuros}
                              onChange={e => setValorJuros(aplicarMascaraMoeda(e.target.value))}
                              placeholder="0,00"
                              className="bg-transparent text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none w-full"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-[#7A4100]">Vencimento</label>
                          <input
                            type="date"
                            value={novoVencimento}
                            onChange={e => setNovoVencimento(e.target.value)}
                            className="w-full h-9 rounded-md bg-white px-2 text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums outline-none"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[#B06000]/15">
                        <span className="text-xs font-medium text-[#7A4100]">Total da guia</span>
                        <span className="text-sm font-bold text-[#7A4100] tabular-nums">
                          {totalGuiaNum.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIncluirAcrescimos(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] px-3.5 h-8 text-xs font-medium text-[var(--m3-on-surface-variant)] transition-colors"
                    >
                      + Adicionar multa e juros por atraso
                    </button>
                  )}
                </div>
              )}

              <div className={`border border-dashed rounded-2xl p-6 transition-all text-center ${arquivo ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/30' : 'border-[#C4C7C5] bg-[var(--m3-surface)] hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/20'}`}>
                <input
                  type="file"
                  id="upload-guia"
                  className="hidden"
                  onChange={e => setArquivo(e.target.files?.[0] || null)}
                />
                <label htmlFor="upload-guia" className="cursor-pointer space-y-2 block">
                  <div className="w-11 h-11 bg-white rounded-full shadow-[0_1px_3px_rgba(15,23,42,0.06)] flex items-center justify-center mx-auto">
                    {arquivo ? <FileCheck className="text-[var(--m3-primary)]" size={20} /> : <Upload className="text-[#5F6368]" size={20} />}
                  </div>
                  {arquivo ? (
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[var(--m3-on-surface)] truncate max-w-[260px] mx-auto">{arquivo.name}</p>
                      <p className="text-[11px] text-[var(--m3-primary)] font-medium">Clique para alterar</p>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[var(--m3-on-surface)]">Clique para anexar o documento</p>
                      <p className="text-[11px] text-[#5F6368]">PDF ou imagem da guia</p>
                    </div>
                  )}
                </label>
              </div>

              {progresso > 0 && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium text-[#5F6368] tabular-nums">
                    <span>Enviando documento...</span>
                    <span>{Math.round(progresso)}%</span>
                  </div>
                  <div className="h-1.5 bg-[var(--m3-surface-low)] rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--m3-primary)] transition-all duration-300" style={{ width: `${progresso}%` }} />
                  </div>
                </div>
              )}
            </>
          )}

          {opcao === 'sem_movimento' && (
            <div className="space-y-3 animate-in fade-in slide-in-from-top-2">
              <label className="block text-xs font-medium text-[#5F6368]">Justificativa da inatividade</label>
              <textarea
                value={justificativa}
                onChange={e => setJustificativa(e.target.value)}
                placeholder="Ex.: Cliente informou que não houve faturamento no período de apuração..."
                className="w-full rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 py-2.5 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 min-h-[96px] resize-none transition-all"
              />
              <div className="bg-[#FEF7E0] rounded-xl p-3.5 flex gap-2.5 text-[#7A4100]">
                <Info size={16} className="shrink-0 mt-0.5 text-[#B06000]" />
                <p className="text-xs leading-relaxed">
                  <strong>Nota técnica:</strong> gera um protocolo de ciência digital informando ao cliente que a obrigação foi concluída sem movimento.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3.5 pt-2 border-t border-[#eef2f6]">
            <div className="flex items-center justify-between p-3.5 bg-[var(--m3-surface)] rounded-xl">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${exibirPortal ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'bg-[var(--m3-surface-container)] text-[#5F6368]'}`}>
                  <Globe size={16} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--m3-on-surface)]">Exibir no Portal do Cliente</p>
                  <p className="text-[11px] text-[#5F6368]">Permitir download e ciência digital</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExibirPortal(!exibirPortal)}
                className={`w-11 h-6 rounded-full transition-all relative ${exibirPortal ? 'bg-[var(--m3-primary)]' : 'bg-[#C4C7C5]'}`}
              >
                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm ${exibirPortal ? 'left-6' : 'left-1'}`} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#5F6368]">Observação para o cliente</label>
              <textarea
                value={infoAdicional}
                onChange={e => setInfoAdicional(e.target.value)}
                placeholder="O que o cliente verá ao acessar o documento no portal..."
                rows={2}
                className="w-full rounded-md bg-[var(--m3-surface-low)] border border-transparent px-3.5 py-2.5 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 resize-none transition-all"
              />
            </div>
          </div>

          {erro && (
            <div className="flex items-center gap-2 p-3 bg-[var(--m3-error-container)] text-[var(--m3-error)] rounded-xl">
              <AlertCircle size={15} className="shrink-0" />
              <p className="text-xs font-medium">{erro}</p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-white border-t border-[#eef2f6] flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={carregando}
            className="flex-1 h-10 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] text-xs font-semibold text-[var(--m3-on-surface-variant)] transition-colors disabled:opacity-50"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handleUploadEFinalizar}
            disabled={carregando}
            className="flex-[2] h-10 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white text-xs font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {carregando ? <RefreshCw size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
            {carregando ? 'Processando...' : 'Finalizar e protocolar'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Wizard de Ativação: Configuração por Empresa ────────────────
function ConfigObrigacoesEmpresaModal({ cliente, modelos, funcionarios, userData, onClose }: {
  cliente: Cliente; modelos: ModeloObrigacaoType[]; funcionarios: Funcionario[]; userData: any; onClose: () => void
}) {
  const { currentUser } = useAuth();
  const [selecionados, setSelecionados] = useState<Record<string, { ativo: boolean; responsavelId: string }>>({});
  const [salvando, setSalvando] = useState(false);
  const [competenciaInicial, setCompetenciaInicial] = useState(() => new Date().toISOString().substring(0, 7));

  useEffect(() => {
    const user = currentUser;
    if (!user) return;

    const effectiveId = userData?.officeId || user.uid;
    const carregarVinculos = async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'vinculos_obrigacoes'),
          where('userId', '==', effectiveId),
          where('clienteId', '==', cliente.id),
        ));

        const next: Record<string, { ativo: boolean; responsavelId: string }> = {};
        let competenciaEncontrada = '';

        snap.forEach((docSnap) => {
          const data = docSnap.data() as any;
          next[data.modeloId] = {
            ativo: data.status === 'ativo' && data.autoGenerate !== false,
            responsavelId: data.responsavelEspecificoId || '',
          };

          if (!competenciaEncontrada && typeof data.startMonth === 'string' && /^\d{4}-\d{2}$/.test(data.startMonth)) {
            competenciaEncontrada = data.startMonth;
          }
        });

        setSelecionados(next);
        if (competenciaEncontrada) {
          setCompetenciaInicial(competenciaEncontrada);
        }
      } catch (error) {
        console.error('Erro ao carregar vínculos do cliente:', error);
      }
    };

    carregarVinculos();
  }, [cliente.id, currentUser, userData?.officeId]);

  const toggleObrigacao = (mid: string) => {
    setSelecionados(prev => ({
      ...prev,
      [mid]: { ativo: !prev[mid]?.ativo, responsavelId: prev[mid]?.responsavelId || '' }
    }));
  };

  const setResponsavel = (mid: string, rid: string) => {
    setSelecionados(prev => ({
      ...prev,
      [mid]: { ativo: !!prev[mid]?.ativo, responsavelId: rid }
    }));
  };

  const handleSalvar = async () => {
    setSalvando(true);
    const user = currentUser;
    if (!user) {
      setSalvando(false);
      return;
    }
    const effectiveId = userData.officeId || user.uid;

    try {
      const batch = writeBatch(db);
      const vinculoIdsProcessados: string[] = [];

      for (const [mid, config] of Object.entries(selecionados)) {
        if (!config.ativo) continue;
        const m = modelos.find(mod => mod.id === mid);
        if (!m) continue;

        const vinculoId = `${cliente.id}_${mid}`;
        vinculoIdsProcessados.push(vinculoId);
        const vinculoRef = doc(db, 'vinculos_obrigacoes', vinculoId);
        batch.set(vinculoRef, {
          id: vinculoId,
          clienteId: cliente.id,
          modeloId: mid,
          userId: effectiveId,
          status: 'ativo',
          autoGenerate: true,
          recorrencia: m.recorrencia || 'mensal',
          startMonth: competenciaInicial,
          responsavelEspecificoId: config.responsavelId || null,
          dataVinculo: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }

      await batch.commit();

      const gerarObrigacoesFn = httpsCallable<
        { competencia: string; userId: string; vinculoIds: string[] },
        { geradas: number; puladas: number; erros: Array<{ erro: string }> }
      >(functions, 'gerarObrigacoes');

      const resultado = await gerarObrigacoesFn({
        competencia: competenciaInicial,
        userId: effectiveId,
        vinculoIds: vinculoIdsProcessados,
      });

      const { geradas, puladas, erros } = resultado.data;
      if (erros.length > 0) {
        toast.error(`Vínculos salvos com ${erros.length} erro(s). ${geradas} obrigações criadas e ${puladas} já existiam.`);
      } else if (puladas > 0) {
        toast.success(`${vinculoIdsProcessados.length} vínculo(s) salvos. ${geradas} obrigações criadas e ${puladas} já existiam.`);
      } else {
        toast.success(`${vinculoIdsProcessados.length} vínculo(s) salvos e ${geradas} obrigações criadas.`);
      }
      onClose();
    } catch (e: any) {
      console.error(e);
      if (e.code === 'permission-denied') {
        toast.error('Erro de permissão ao publicar vínculos.');
      } else {
        toast.error('Falha ao salvar vínculos da empresa. Tente novamente.');
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[250] flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-100">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white text-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
              <ShieldCheck size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold ">Vínculos da empresa: {cliente.nome_empresa}</h2>
              <p className="text-slate-400 text-[10px] font-bold ">Ative modelos e processe a competência inicial pelo backend</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400 hover:text-slate-600"><X size={20} /></button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto flex-1 bg-slate-50/30">
          <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
            <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600 mb-2">Competência inicial</label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="month"
                value={competenciaInicial}
                onChange={e => setCompetenciaInicial(e.target.value)}
                className="w-full sm:w-52 bg-white border border-blue-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-blue-500"
              />
              <p className="text-[11px] text-slate-500">Os vínculos serão salvos primeiro. Depois o sistema processa esta competência sem depender de geração no navegador.</p>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-400 px-1">Modelos para vincular</h3>
            <div className="space-y-2">
              {modelos.map(m => (
                <div key={m.id} className={`bg-white p-5 rounded-lg border transition-all flex items-center gap-4 ${selecionados[m.id]?.ativo ? 'border-blue-200 shadow-lg shadow-blue-500/5' : 'border-slate-100 opacity-60'}`}>
                  <div className="flex-1 flex items-center gap-4">
                    <button onClick={() => toggleObrigacao(m.id)}
                      className={`w-10 h-5 rounded-full transition-all relative p-1 ${selecionados[m.id]?.ativo ? 'bg-blue-600' : 'bg-slate-300'}`}>
                      <div className={`absolute top-0.5 bottom-0.5 w-4 h-4 bg-white rounded-full transition-all ${selecionados[m.id]?.ativo ? 'left-5' : 'left-0.5'}`} />
                    </button>
                    <div>
                      <p className="text-[11px] font-bold text-slate-800 ">{m.titulo}</p>
                      <p className="text-[9px] text-slate-400 font-bold ">{m.apelido || 'SEM SIGLA'} • {m.tipoObrigacao === 'Pagamento' ? 'Tributo' : 'Acessória'}</p>
                    </div>
                  </div>
                  <div className="w-44">
                    <select value={selecionados[m.id]?.responsavelId || ''} onChange={e => setResponsavel(m.id, e.target.value)}
                      className="w-full bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 text-[10px] font-bold text-slate-700 outline-none focus:border-blue-500 transition-all cursor-pointer">
                      <option value="">Sem Responsável</option>
                      {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-slate-100 bg-white flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 text-[11px] font-bold text-slate-500 hover:bg-slate-50 rounded-lg border border-slate-200 transition-colors ">Cancelar</button>
          <button onClick={handleSalvar} disabled={salvando || Object.values(selecionados).filter(s => s.ativo).length === 0}
            className="flex-[2] py-3 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-all shadow-sm shadow-blue-500/10 flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] ">
            {salvando ? <RefreshCw className="animate-spin" size={16} /> : <span>VINCULAR OBRIGAÇÕES</span>}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Modal de Baixa em Lote ────────────────────────────────
function ModalBaixaLote({
  count,
  onClose,
  onConfirm
}: {
  count: number;
  onClose: () => void;
  onConfirm: (j: string) => Promise<void>;
}) {
  const [justificativa, setJustificativa] = useState('');
  const [carregando, setCarregando] = useState(false);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[300] flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }}
        className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100">
        <div className="p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-amber-50 rounded-lg flex items-center justify-center mx-auto mb-4 border border-amber-100">
              <AlertCircle size={32} className="text-amber-600" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 ">Baixa Justificada em Lote</h2>
            <p className="text-xs text-slate-500 font-bold ">Você selecionou {count} obrigações</p>
          </div>

          <div className="space-y-3">
            <label className="block text-[10px] font-bold text-slate-400 ml-1">Justificativa Padrão</label>
            <textarea
              value={justificativa}
              onChange={e => setJustificativa(e.target.value)}
              placeholder="Ex: Todas as empresas selecionadas estão inativas ou não faturaram no período..."
              className="w-full border border-slate-200 rounded-lg px-4 py-3 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 min-h-[120px] resize-none bg-slate-50"
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 py-3 text-xs font-bold text-slate-500 hover:bg-slate-50 rounded-lg border border-slate-200 "
            >
              Cancelar
            </button>
            <button
              onClick={() => { setCarregando(true); onConfirm(justificativa).finally(() => setCarregando(false)); }}
              disabled={!justificativa || carregando}
              className="flex-[2] py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 "
            >
              {carregando ? <RefreshCw size={16} className="animate-spin" /> : <Check size={16} />}
              Confirmar Baixa
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ModalExcluirLote({
  count,
  onClose,
  onConfirm
}: {
  count: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [carregando, setCarregando] = useState(false);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[300] flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }}
        className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100">
        <div className="p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-rose-50 rounded-lg flex items-center justify-center mx-auto mb-4 border border-rose-100">
              <Trash2 size={30} className="text-rose-600" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 ">Excluir em Lote</h2>
            <p className="text-xs text-slate-500 font-bold ">
              Você está prestes a excluir {count} obrigações selecionadas.
            </p>
            <p className="text-[11px] text-rose-500 font-semibold">
              Esta ação não pode ser desfeita.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 py-3 text-xs font-bold text-slate-500 hover:bg-slate-50 rounded-lg border border-slate-200 "
            >
              Cancelar
            </button>
            <button
              onClick={() => { setCarregando(true); onConfirm().finally(() => setCarregando(false)); }}
              disabled={carregando}
              className="flex-[2] py-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 "
            >
              {carregando ? <RefreshCw size={16} className="animate-spin" /> : <Trash2 size={16} />}
              Excluir Selecionadas
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
