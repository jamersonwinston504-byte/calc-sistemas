import { useState, useEffect, useMemo } from 'react';
import { db, auth } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { collection, query, where, onSnapshot, addDoc, updateDoc, doc, serverTimestamp, deleteDoc, limit, arrayUnion } from 'firebase/firestore';
import { Processo, Cliente, TemplateProcesso, TemplateEtapa, ComentarioProcesso, Page } from '../types';
import {
 Plus, Search, Filter, Clock, CheckCircle,
 AlertTriangle, MoreVertical, Trash2, Edit2,
 ChevronRight, ChevronDown, CheckCircle2, Circle,
 Layout, List, Kanban, TrendingUp, Calendar,
 User, Building2, Layers, Timer, Zap, FileText,
 X, MessageSquare, ExternalLink, HelpCircle,
 Briefcase, ArrowRight, ShieldCheck, Mail, Phone,
 Copy, Settings2, GripVertical, Save
} from 'lucide-react';
import { motion, AnimatePresence, Reorder } from 'motion/react';
import { AcompanhamentoWidget } from '../components/AcompanhamentoWidget';
import { gerarProcessoPDF, gerarRelatorioListaProcessosPDF } from '../services/pdfProtocoloService';
import { seedProcessosPadrao } from '../services/seedProcessos';
import { toast } from 'react-hot-toast';
import PageHelp from '../components/PageHelp';

// --- Templates Padrão (Seeds para evitar bug de seleção vazia) ---
const DEFAULT_TEMPLATES: TemplateProcesso[] = [
  {
    id: 'sys-abertura-empresa',
    titulo: 'Abertura de Empresa (LTDA/SLU)',
    categoria: 'Legal / Societário',
    userId: 'system',
    etapasPadrao: [
      { titulo: 'Viabilidade', instrucoes: 'Consulta prévia de nome e endereço na Prefeitura/Junta Comercial.', diasEstimados: 2, checklist: ['Consulta Deferida'] },
      { titulo: 'DBE (Redesim)', instrucoes: 'Preenchimento do Documento Básico de Entrada no CNPJ.', diasEstimados: 2, checklist: ['DBE Transmitido'] },
      { titulo: 'Contrato Social', instrucoes: 'Elaboração e coleta de assinaturas (físicas ou digitais).', diasEstimados: 2, checklist: ['Contrato Assinado'] },
      { titulo: 'Protocolo na Junta', instrucoes: 'Envio da documentação para registro e obtenção do NIRE/CNPJ.', diasEstimados: 5, checklist: ['Registro Efetuado', 'CNPJ Gerado'] },
      { titulo: 'Inscrição Municipal/Alvará', instrucoes: 'Protocolo na prefeitura para liberação de notas fiscais.', diasEstimados: 3, checklist: ['Alvará Liberado', 'Inscrição Municipal'] },
      { titulo: 'Configuração no Calc', instrucoes: 'Cadastrar a nova empresa no sistema e definir a Matriz de Obrigações.', diasEstimados: 1, checklist: ['Empresa Cadastrada', 'Obrigações Definidas'] }
    ]
  },
  {
    id: 'sys-alteracao-contratual',
    titulo: 'Alteração Contratual',
    categoria: 'Legal / Societário',
    userId: 'system',
    etapasPadrao: [
      { titulo: 'Viabilidade de Local', instrucoes: 'Verificar se a nova atividade é permitida no endereço pretendido.', diasEstimados: 2, checklist: ['Viabilidade Aprovada'] },
      { titulo: 'Protocolo Web (Junta)', instrucoes: 'Gerar FCN/REMP e pagar taxas da Junta Comercial.', diasEstimados: 1, checklist: ['Taxas Pagas', 'FCN Gerada'] },
      { titulo: 'Alteração Contratual', instrucoes: 'Elaborar o aditivo ao contrato social.', diasEstimados: 2, checklist: ['Aditivo Pronto'] },
      { titulo: 'Registro na Junta', instrucoes: 'Protocolar o aditivo assinado digitalmente.', diasEstimados: 4, checklist: ['Alteração Registrada'] },
      { titulo: 'Atualização Cadastral', instrucoes: 'Atualizar Receita Federal, Estado e Prefeitura.', diasEstimados: 3, checklist: ['RFB Atualizada', 'SEFAZ/Prefeitura'] }
    ]
  },
  {
    id: 'sys-admissao-funcionario',
    titulo: 'Processo de Admissão',
    categoria: 'Pessoal (DP)',
    userId: 'system',
    etapasPadrao: [
      { titulo: 'Documentação do Funcionário', instrucoes: 'Coleta de RG, CPF, Carteira de Trabalho e comprovantes.', diasEstimados: 2, checklist: ['Documentos Recebidos'] },
      { titulo: 'Exame Admissional', instrucoes: 'Encaminhar o colaborador para a clínica de medicina do trabalho.', diasEstimados: 2, checklist: ['ASO Recebido'] },
      { titulo: 'Cadastro no eSocial', instrucoes: 'Enviar o evento S-2200 relativo ao vínculo empregatício.', diasEstimados: 1, checklist: ['Evento Transmitido'] },
      { titulo: 'Contrato de Trabalho', instrucoes: 'Impressão e coleta de assinatura no contrato e declarações.', diasEstimados: 1, checklist: ['Contrato Assinado'] },
      { titulo: 'Configuração na Folha', instrucoes: 'Lançar os dados no sistema de folha de pagamento.', diasEstimados: 1, checklist: ['Cadastro no Sistema'] }
    ]
  },
  {
    id: 'sys-baixa-empresa',
    titulo: 'Baixa/Encerramento',
    categoria: 'Legal / Societário',
    userId: 'system',
    etapasPadrao: [
      { titulo: 'Distrato Social', instrucoes: 'Elaborar e registrar o distrato social na Junta Comercial.', diasEstimados: 3, checklist: ['Distrato Registrado'] },
      { titulo: 'Baixa no CNPJ', instrucoes: 'Solicitar o DBE de extinção via Redesim.', diasEstimados: 2, checklist: ['CNPJ Baixado'] },
      { titulo: 'Baixa Estadual/Municipal', instrucoes: 'Encerrar as inscrições nos órgãos fazendários locais.', diasEstimados: 3, checklist: ['Inscrições Baixadas'] },
      { titulo: 'Certidões Negativas', instrucoes: 'Extrair CNDs finais para comprovar a inexistência de pendências.', diasEstimados: 2, checklist: ['CND RFB', 'CND FGTS', 'CND Trabalhista'] },
      { titulo: 'Arquivamento Digital', instrucoes: 'Organizar e salvar todos os documentos no GED por 5 anos.', diasEstimados: 1, checklist: ['Scanner Completo', 'Backup Realizado'] }
    ]
  }
];

// --- Utilitários ---
const sanitize = (obj: any) => {
 const newObj = { ...obj };
 Object.keys(newObj).forEach(key => {
 if (newObj[key] === undefined) delete newObj[key];
 });
 return newObj;
};

const hojeProcesso = () => new Date().toLocaleDateString('en-CA');
const dateOnly = (value: any) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-CA');
};
const formatProcessDate = (value: any) => {
  const date = dateOnly(value);
  return date ? date.split('-').reverse().join('/') : 'Sem prazo';
};
const addBusinessDays = (start: string, days: number) => {
  const date = new Date(`${start || hojeProcesso()}T12:00:00`);
  let remaining = Math.max(0, Number(days) || 0);
  while (remaining > 0) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) remaining -= 1;
  }
  return date.toLocaleDateString('en-CA');
};
const programarEtapas = (etapas: any[], inicio: string) => {
  let cursor = inicio || hojeProcesso();
  return etapas.map((etapa, index) => {
    cursor = addBusinessDays(cursor, etapa.diasEstimados || 1);
    return { ...etapa, ordem: etapa.ordem || index + 1, dataPrevista: cursor };
  });
};
const prazoEtapa = (etapa: any, prazoFinal?: any) => {
  const etapaData = etapa.dataLimite || etapa.dataPrevista || '';
  const final = dateOnly(prazoFinal);
  return final && (!etapaData || final < etapaData) ? final : etapaData;
};
const statusPrazo = (prazo: string, diasEstimados = 1, concluida = false) => {
  if (concluida || !prazo) return null;
  const hoje = hojeProcesso();
  if (prazo < hoje) return { label: 'Atrasada', className: 'bg-rose-50 text-rose-600 border-rose-100' };
  const alerta = addBusinessDays(hoje, Math.max(1, Math.ceil((Number(diasEstimados) || 1) * 0.3)));
  if (prazo <= alerta) return { label: 'Atenção', className: 'bg-amber-50 text-amber-700 border-amber-100' };
  return { label: 'No prazo', className: 'bg-emerald-50 text-emerald-700 border-emerald-100' };
};

const maskCNPJ = (v: string) => {
 v = v.replace(/\D/g, "");
 if (v.length > 14) v = v.slice(0, 14);
 return v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
};

interface ProcessosPageProps {
 onNavigate: (page: Page) => void;
 initialAction?: string;
 initialProcessoId?: string;
 onClearInitial?: () => void;
}

export default function Processos({ onNavigate, initialAction, initialProcessoId, onClearInitial }: ProcessosPageProps) {
 const { currentUser, userData, planStatus } = useAuth();
 const [processos, setProcessos] = useState<Processo[]>([]);
 const [clientes, setClientes] = useState<Cliente[]>([]);
 const [templates, setTemplates] = useState<TemplateProcesso[]>([]);
 const [funcionarios, setFuncionarios] = useState<any[]>([]);
 const [departamentos, setDepartamentos] = useState<any[]>([]);
 const [loading, setLoading] = useState(true);
 const [viewMode, setViewMode] = useState<'lista' | 'pipeline'>('lista');
 const [showModal, setShowModal] = useState(false);
 const [editando, setEditando] = useState<Processo | null>(null);
 const [busca, setBusca] = useState('');
 const [filtroStatus, setFiltroStatus] = useState('todos');
 const [filtroDepartamento, setFiltroDepartamento] = useState('todos');
 const [showTemplates, setShowTemplates] = useState(false);

 const hasAccessAcompanhamento = ['consultor', 'escritorio', 'teste'].includes(planStatus.toLowerCase());
 const hasAccessGestao = hasAccessAcompanhamento;
 const isEscritorio = hasAccessGestao;

 const effectiveId = useMemo(() => userData?.officeId || currentUser?.uid, [userData?.officeId, currentUser?.uid]);
 const isOfficeOwner = !!currentUser?.uid && currentUser.uid === effectiveId;
 const isAdminUser = userData?.role === 'admin' || isOfficeOwner;

 useEffect(() => {
 if (!currentUser || !effectiveId) return;

 setLoading(true);
 const safetyTimer = setTimeout(() => setLoading(false), 5000);

 const qProcessos = query(collection(db, 'processos'), where('userId', '==', effectiveId));
 const unsubProcessos = onSnapshot(qProcessos, (snap) => {
 clearTimeout(safetyTimer);
 setProcessos(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Processo)));
 setLoading(false);
 }, () => {
 clearTimeout(safetyTimer);
 setLoading(false);
 });

 const qClientes = query(collection(db, 'clientes'), where('userId', '==', effectiveId));
 const unsubClientes = onSnapshot(qClientes, (snap) => {
 setClientes(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Cliente)));
 });

 const qTemplates = query(collection(db, 'templates_processos'), where('userId', '==', effectiveId));
 const unsubTemplates = onSnapshot(qTemplates, (snap) => {
 setTemplates(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as TemplateProcesso)));
 });

 const qFunc = query(collection(db, 'equipe'), where('userId', '==', effectiveId));
 const unsubFunc = onSnapshot(qFunc, (snap) => {
 setFuncionarios(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
 });

 const qDep = query(collection(db, 'departamentos'), where('userId', '==', effectiveId));
 const unsubDep = onSnapshot(qDep, (snap) => {
 setDepartamentos(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
 });

 return () => {
 clearTimeout(safetyTimer);
 unsubProcessos(); unsubClientes();
 unsubTemplates(); unsubFunc(); unsubDep();
 };
 }, [currentUser?.uid, effectiveId]);

  // Seed automático de modelos de processos
  useEffect(() => {
    if (effectiveId && isAdminUser) {
      seedProcessosPadrao(effectiveId);
    }
  }, [effectiveId, isAdminUser]);

 useEffect(() => {
    if (initialAction === 'new') {
      setEditando(null);
      setShowModal(true);
      onClearInitial?.();
    }
  }, [initialAction]);

  useEffect(() => {
    if (!initialProcessoId || processos.length === 0) return;
    const found = processos.find(p => p.id === initialProcessoId);
    if (found) {
      if (found.arquivado) setFiltroStatus('arquivados');
      setEditando(found);
      setShowModal(true);
      onClearInitial?.();
    }
  }, [initialProcessoId, processos]);

  const processosFiltrados = useMemo(() => {
    return processos.filter(p => {
      const arquivado = p.arquivado === true;
      if (filtroStatus === 'arquivados' ? !arquivado : arquivado) return false;
      // Regras de RBAC
      const isManager = userData?.role === 'manager';
      const isStaff = userData?.role === 'staff';

      // Sanitização da categoria para comparação
      const catProcesso = (p.categoria || '').toLowerCase().trim();
      const isGeneral = !catProcesso || catProcesso === 'geral';

      // Encontrar o nome do departamento do usuário logado (se for manager)
      const userDeptName = departamentos.find(d => d.id === userData?.departmentId)?.nome;
      const userDeptNomeLower = (userDeptName || '').toLowerCase().trim();

      let matchRole = true;
      if (isAdminUser) {
        matchRole = true;
      } else if (isManager) {
        // Se for manager, vê processos da sua categoria, processos sem categoria ou categoria 'Geral'
        matchRole = isGeneral || (userDeptNomeLower !== '' && catProcesso === userDeptNomeLower);
      } else if (isStaff) {
        // Staff vê o que é responsável ou o que criou
        matchRole = p.responsavelId === currentUser?.uid || p.createdBy === currentUser?.uid;
      }

      if (!matchRole) return false;

      const buscaLower = busca.toLowerCase().trim();
      const matchBusca = !buscaLower || 
        (p.titulo || '').toLowerCase().includes(buscaLower) ||
        clientes.find(c => c.id === p.clienteId)?.nome_empresa?.toLowerCase().includes(buscaLower);
      
      const matchStatus = filtroStatus === 'todos' || filtroStatus === 'arquivados' || p.status === filtroStatus;
      
      const filtroDepLower = filtroDepartamento.toLowerCase().trim();
      
      const matchDep = filtroDepartamento === 'todos' || 
                       (filtroDepLower === 'geral' ? isGeneral : (
                         catProcesso === filtroDepLower ||
                         // Mapeamentos inteligentes para legados e nomes similares
                         (filtroDepLower.includes('legal') && (catProcesso.includes('legal') || catProcesso.includes('legalização'))) ||
                         (filtroDepLower.includes('pessoal') && (catProcesso.includes('pessoal') || catProcesso.includes('dp'))) ||
                         (filtroDepLower.includes('dp') && (catProcesso.includes('pessoal') || catProcesso.includes('dp')))
                       ));

      return matchBusca && matchStatus && matchDep;
    });
  }, [processos, busca, filtroStatus, filtroDepartamento, clientes, userData, currentUser?.uid, departamentos, isAdminUser]);

  const ativos = processos.filter(p => p.status === 'em_andamento').length;
  const concluidosEsteMes = processos.filter(p => p.status === 'concluido').length;
  const processosComSla = processos.filter(p => p.status === 'concluido' && p.createdAt && p.updatedAt);
  const slaMedio = processosComSla.length
  ? Math.round(processosComSla.reduce((sum, p: any) => {
  const inicio = p.createdAt?.toDate?.() || new Date(p.createdAt);
  const fim = p.updatedAt?.toDate?.() || new Date(p.updatedAt);
  return sum + Math.max(0, Math.ceil((fim.getTime() - inicio.getTime()) / 86400000));
  }, 0) / processosComSla.length)
  : 0;

  const clientesUnicos = new Set(processos.filter(p => p.status === 'em_andamento').map(p => p.clienteId)).size;
  const filaEtapas = useMemo(() => processos.filter(p => !p.arquivado && p.status !== 'concluido').flatMap(p => (p.etapas || []).filter((e: any) => !e.concluido).map((etapa: any) => ({ processo: p, etapa, cliente: clientes.find(c => c.id === p.clienteId) }))).sort((a: any, b: any) => String(prazoEtapa(a.etapa, a.processo.dataEntregaEstimada) || '9999-12-31').localeCompare(String(prazoEtapa(b.etapa, b.processo.dataEntregaEstimada) || '9999-12-31'))), [processos, clientes]);

  return (
  <div className="space-y-5 pb-20">
  <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
  <div className="flex items-center gap-2">
  <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">
  Fluxo de processos
  </h2>
  <PageHelp title="Fluxo de processos" description="Use para serviços que passam por várias etapas até a entrega, normalmente vinculados a um cliente." items={["Cada processo segue um modelo de etapas e checklist.", "Permite controlar responsável, prazo, impedimentos e progresso.", "O cliente pode acompanhar o andamento quando essa opção estiver habilitada."]} />
  </div>

  <div className="flex flex-wrap items-center gap-2">
  <button
  type="button"
  onClick={() => setShowTemplates(true)}
  className="m3-btn-outlined"
  >
  <Settings2 size={15} />
  Modelos
  </button>

  <button
  type="button"
  onClick={() => gerarRelatorioListaProcessosPDF(processos, clientes)}
  className="m3-btn-outlined"
  >
  <FileText size={14} /> Gerar Relatório PDF
  </button>

  <button
  type="button"
  onClick={() => { setEditando(null); setShowModal(true); }}
  className="m3-btn-filled"
  >
  <Plus size={15} />
  Novo Processo
  </button>
  </div>
  </header>

  {/* Faixa Unificada de KPIs M3 */}
  <div className="m3-kpi-strip">
  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
  {[
  { label: 'Fluxos Ativos', val: ativos, color: 'text-[var(--m3-primary)]', sub: 'Processos em andamento' },
  { label: 'Concluídos / Mês', val: concluidosEsteMes, color: 'text-[var(--m3-success)]', sub: 'Total de entregas no período' },
  { label: 'Tempo Médio (Dias)', val: slaMedio, color: 'text-[var(--m3-on-surface)]', sub: 'Média de execução das etapas' },
  { label: 'Clientes em Fila', val: clientesUnicos, color: 'text-[var(--m3-warning)]', sub: 'Empresas com processos ativos' }
  ].map((kpi, i) => (
  <div key={i} className="p-5">
  <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
  <h4 className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${kpi.color}`}>{kpi.val}</h4>
  <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
  </div>
  ))}
  </div>
  </div>

  {filaEtapas.length > 0 && (
  <div className="m3-card p-5">
  <div className="flex items-center justify-between mb-4">
  <div>
  <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Fila operacional de etapas</h3>
  <p className="text-xs text-slate-500">Pendências ordenadas pelo prazo mais próximo</p>
  </div>
  <span className="rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] text-xs font-semibold px-3 py-1 tabular-nums">{filaEtapas.length} etapas</span>
  </div>
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
  {filaEtapas.slice(0, 9).map(({ processo, etapa, cliente }: any) => { const prazo = prazoEtapa(etapa, processo.dataEntregaEstimada); const alerta = statusPrazo(prazo, etapa.diasEstimados); const responsavel = funcionarios.find((f: any) => f.id === etapa.responsavelId || f.uid === etapa.responsavelId)?.nome || 'Sem responsável'; return <button key={`${processo.id}-${etapa.id}`} onClick={() => { setEditando(processo); setShowModal(true); }} className="text-left p-3.5 rounded-2xl border border-[var(--m3-outline-variant)] hover:bg-[var(--m3-surface-low)]/70 transition-colors"><p className="text-[13px] font-semibold text-[var(--m3-on-surface)] truncate">{etapa.titulo}</p><p className="text-xs text-slate-500 truncate mt-0.5">{processo.titulo} · {cliente?.nome_empresa || 'Cliente'}</p><div className="mt-2.5 flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-500">{responsavel}</span>{prazo && <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${alerta?.className || 'bg-[var(--m3-surface-low)] text-slate-600 border-transparent'}`}>{alerta?.label || formatProcessDate(prazo)}</span>}</div></button> })}
  </div>
  </div>
  )}

  {/* Barra de Filtros M3 */}
  <div className="m3-card p-4 space-y-3">
  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
  <div className="flex flex-col sm:flex-row flex-1 items-stretch sm:items-center gap-2.5">
  <div className="relative flex-1 max-w-sm">
  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
  <input
  type="text" value={busca} onChange={e => setBusca(e.target.value)}
  placeholder="Buscar por cliente ou título do processo..."
  className="m3-input-pill w-full pl-10 pr-4"
  />
  </div>

  <div className="flex flex-wrap gap-1.5">
  {[...['todos', 'em_andamento', 'suspenso', 'concluido'], ...(isAdminUser ? ['arquivados'] : [])].map(id => (
  <button
  key={id} type="button" onClick={() => setFiltroStatus(id)}
  className={`m3-pill ${filtroStatus === id ? 'm3-pill-active' : ''}`}
  >
  {id === 'todos' ? 'Todos' : id === 'em_andamento' ? 'Em andamento' : id === 'suspenso' ? 'Impedidos' : id === 'arquivados' ? 'Arquivados' : 'Concluídos'}
  </button>
  ))}
  </div>
  </div>

  <div className="bg-[var(--m3-surface-low)] p-1 rounded-full flex items-center border border-[var(--m3-outline-variant)] self-start lg:self-auto">
  {[
  { id: 'lista', label: 'Lista', icon: <List size={14} /> },
  { id: 'pipeline', label: 'Funil', icon: <Kanban size={14} /> },
  ].map(v => (
  <button
  key={v.id} type="button" onClick={() => setViewMode(v.id as any)}
  className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center gap-1.5 text-xs font-semibold ${viewMode === v.id ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-slate-500 hover:text-[var(--m3-on-surface)]'}`}
  >
  {v.icon} {v.label}
  </button>
  ))}
  </div>
  </div>

  <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--m3-surface-low)]">
     <span className="text-xs font-medium text-slate-500 mr-1.5">Departamento:</span>
     <button type="button" onClick={() => setFiltroDepartamento('todos')} className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${filtroDepartamento === 'todos' ? 'bg-[#1F1F1F] text-white' : 'bg-[var(--m3-surface-low)] text-slate-600 hover:bg-[var(--m3-surface-container)]'}`}>Todos</button>
     
     {/* Botão Geral fixo para Admin/Manager */}
     {(isAdminUser || userData?.role === 'manager') && (
       <button
         type="button"
         onClick={() => setFiltroDepartamento('Geral')}
         className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${filtroDepartamento === 'Geral' ? 'bg-[#1F1F1F] text-white' : 'bg-[var(--m3-surface-low)] text-slate-600 hover:bg-[var(--m3-surface-container)]'}`}
       >
         Geral
       </button>
     )}
  {departamentos
     .filter(d => {
       if (isAdminUser) {
         return true;
       }
       if (userData?.role === 'manager') {
         return d.id === userData?.departmentId;
       }
       if (userData?.role === 'staff') {
         return d.id === userData?.departmentId;
       }
       return true;
     })
     .map(d => {
  const active = filtroDepartamento === d.nome;
  const color = d.cor || '#0B57D0';
  return (
  <button
  key={d.id}
  type="button"
  onClick={() => setFiltroDepartamento(d.nome)}
  style={active ? { backgroundColor: color, color: '#fff' } : { backgroundColor: `${color}18`, color }}
  className="px-3 py-1 rounded-full text-xs font-semibold transition-all hover:opacity-90"
  >
  {d.nome}
  </button>
  );
  })}
  </div>
  </div>

  <AnimatePresence mode="wait">
  {viewMode === 'lista' ? (
  <motion.div key="list" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="grid grid-cols-1 gap-4">
  {loading ? (
  <div className="py-20 flex justify-center"><div className="animate-spin size-8 border-2 border-blue-600 border-t-transparent rounded-full" /></div>
  ) : processosFiltrados.length === 0 ? (
  <div className="m3-card py-16 px-6 text-center flex flex-col items-center justify-center">
  <div className="size-16 bg-[#F0F4F9] rounded-2xl flex items-center justify-center mx-auto mb-4 text-[var(--m3-on-surface-variant)]"><Briefcase size={30} /></div>
  <h3 className="text-lg font-bold text-[var(--m3-on-surface)] leading-tight">Nenhum processo por aqui</h3>
  <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1.5 max-w-sm">
    Inicie um fluxo para organizar etapas, prazos em dias úteis e acompanhar entregas com o cliente.
  </p>
  <button
    type="button"
    onClick={() => { setEditando(null); setShowModal(true); }}
    className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-[#D3E3FD] hover:bg-[#c2d9fc] text-[#041E49] rounded-full text-xs font-semibold transition-colors"
  >
    <Plus size={15} />
    Criar primeiro processo
  </button>
  </div>
  ) : (
  processosFiltrados.map(p => (
  <ProcessSlimCard key={p.id} processo={p} cliente={clientes.find(c => c.id === p.clienteId)} onEdit={() => { setEditando(p); setShowModal(true); }} />
  ))
  )}
  </motion.div>
  ) : (
  <PipelineView processos={processosFiltrados} clientes={clientes} onEdit={(p: any) => { setEditando(p); setShowModal(true); }} />
  )}
  </AnimatePresence>

  <AnimatePresence>
  {showModal && (
  <ProcessoViewModal
  processo={editando}
  templates={templates.length > 0 ? templates : DEFAULT_TEMPLATES}
  clientes={clientes}
  funcionarios={funcionarios}
  departamentos={departamentos}
  effectiveId={effectiveId}
  hasAccessAcompanhamento={hasAccessAcompanhamento} isEscritorio={isEscritorio}
  isAdminUser={isAdminUser}
  actor={{ id: currentUser?.uid || '', nome: userData?.nome || currentUser?.displayName || currentUser?.email || 'Usuário' }}
  onClose={() => { setShowModal(false); setEditando(null); }}
  />
  )}
  {showTemplates && (
  <TemplatesManagerModal templates={templates.filter(t => !t.id?.startsWith('sys-'))} departamentos={departamentos} effectiveId={effectiveId} onClose={() => setShowTemplates(false)} />
  )}
  </AnimatePresence>
  </div>
  );
}

// --- Componentes Auxiliares ---

function ProcessoViewModal({ processo, templates, clientes, funcionarios = [], departamentos = [], effectiveId, hasAccessAcompanhamento, isEscritorio, isAdminUser = false, actor, onClose }: any) {
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(processo ? 2 : 1);
  const [novoComentario, setNovoComentario] = useState('');

  const [form, setForm] = useState<Partial<Processo>>(() => {
  if (processo) return {
  ...processo,
  dataInicio: dateOnly(processo.dataInicio) || dateOnly(processo.createdAt) || hojeProcesso(),
  dataEntregaEstimada: dateOnly(processo.dataEntregaEstimada)
  };
  return {
  titulo: '',
  clienteId: '',
  status: 'em_andamento',
  dataInicio: hojeProcesso(),
  dataEntregaEstimada: '',
  etapas: [],
  comentarios: [],
  categoria: 'Geral'
  };
  });

  const clienteSelecionado = clientes.find(c => c.id === form.clienteId);
  const responsavelNome = funcionarios.find((f: any) => f.id === form.responsavelId || f.uid === form.responsavelId)?.nome || 'Equipe Calc';
  const criarAuditoria = (acao: string, detalhes?: string) => ({ id: crypto.randomUUID(), acao, detalhes: detalhes || undefined, data: new Date().toISOString(), autorId: actor?.id || undefined, autorNome: actor?.nome || 'Usuário' });

  const handleApplyTemplate = (template: TemplateProcesso) => {
  setForm({
  ...form,
  titulo: template.titulo,
  categoria: template.categoria || 'Geral',
  etapas: programarEtapas(template.etapasPadrao.map((ep, idx) => ({
  id: crypto.randomUUID(),
  titulo: ep.titulo,
  concluido: false,
  instrucoes: ep.instrucoes,
  diasEstimados: ep.diasEstimados || 1,
  responsavelId: form.responsavelId || undefined,
  ordem: idx + 1,
  checklist: (ep.checklist || []).map(c => ({ id: crypto.randomUUID(), texto: c, concluido: false }))
  })), dateOnly(form.dataInicio) || hojeProcesso())
  });
  setStep(2);
  };

  const handleGeneratePDF = () => {
  if (!clienteSelecionado) return alert('Cliente não identificado.');
  gerarProcessoPDF(form as any, clienteSelecionado, responsavelNome);
  };

  const saveProcess = async () => {
  if (!form.clienteId || !form.titulo) return alert('Escolha o cliente e o título.');
  setSaving(true);
  try {
  const isFinished = form.etapas?.every(e => e.concluido);
  let publicExpiresAt = form.publicExpiresAt;
  if (isFinished && form.publicToken) {
  const expireDate = new Date();
  expireDate.setDate(expireDate.getDate() + 60);
  publicExpiresAt = expireDate.toISOString();
  }

  const clienteOriginal = processo ? clientes.find(c => c.id === processo.clienteId) : null;
  if (processo && processo.clienteId !== form.clienteId && !window.confirm(`Trocar o cliente deste processo de “${clienteOriginal?.nome_empresa || 'cliente atual'}” para “${clienteSelecionado?.nome_empresa || 'novo cliente'}”? As etapas e o histórico serão preservados.`)) {
    setSaving(false);
    return;
  }
  const dataInicio = dateOnly(form.dataInicio) || hojeProcesso();
  const etapas = programarEtapas(form.etapas || [], dataInicio);
  const { auditoria: _, ...formSemAuditoria } = form as any;
  const payload = sanitize({
  ...formSemAuditoria,
  dataInicio,
  dataEntregaEstimada: dateOnly(form.dataEntregaEstimada) || null,
  etapas,
  status: form.status === 'suspenso' ? 'suspenso' : isFinished ? 'concluido' : 'em_andamento',
  publicExpiresAt,
  updatedAt: serverTimestamp(),
  userId: effectiveId
  });

  if (processo) {
  const auditorias = [] as any[];
  if (processo.clienteId !== form.clienteId) auditorias.push(criarAuditoria('Cliente alterado', `${clienteOriginal?.nome_empresa || 'Cliente anterior'} → ${clienteSelecionado?.nome_empresa || 'Novo cliente'}`));
  if ((processo.responsavelId || '') !== (form.responsavelId || '')) auditorias.push(criarAuditoria('Responsável alterado', `${funcionarios.find((f: any) => f.id === processo.responsavelId || f.uid === processo.responsavelId)?.nome || 'Sem responsável'} → ${responsavelNome}`));
  if (dateOnly(processo.dataEntregaEstimada) !== dateOnly(form.dataEntregaEstimada)) auditorias.push(criarAuditoria('Prazo final alterado', `${formatProcessDate(processo.dataEntregaEstimada)} → ${formatProcessDate(form.dataEntregaEstimada)}`));
  if (processo.status !== (isFinished ? 'concluido' : form.status === 'suspenso' ? 'suspenso' : 'em_andamento')) auditorias.push(criarAuditoria(isFinished ? 'Processo concluído' : 'Status do processo alterado'));
  await updateDoc(doc(db, 'processos', processo.id), { ...payload, ...(auditorias.length ? { auditoria: arrayUnion(...auditorias) } : {}) });
  } else {
  await addDoc(collection(db, 'processos'), { 
     ...payload, 
     createdAt: serverTimestamp(),
     createdBy: auth.currentUser?.uid,
     auditoria: [criarAuditoria('Processo criado')]
  });
  }
  onClose();
  } catch (e) {
  console.error(e);
  alert('Erro ao salvar processo.');
  } finally {
  setSaving(false);
  }
  };

  const arquivarProcesso = async (restaurar = false) => {
    if (!processo) return;
    const acao = restaurar ? 'restaurar' : 'arquivar';
    if (!window.confirm(`Deseja ${acao} este processo? ${restaurar ? 'Ele voltará à lista operacional.' : 'Ele sairá da lista operacional, mas poderá ser restaurado.'}`)) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'processos', processo.id), {
        arquivado: !restaurar,
        arquivadoEm: restaurar ? null : serverTimestamp(),
        arquivadoPor: restaurar ? null : actor?.nome || 'Usuário',
        updatedAt: serverTimestamp(),
        auditoria: arrayUnion(criarAuditoria(restaurar ? 'Processo restaurado' : 'Processo arquivado')),
      });
      onClose();
    } catch (error) { console.error(error); alert('Não foi possível atualizar o arquivamento.'); }
    finally { setSaving(false); }
  };

  const excluirProcesso = async () => {
    if (!processo || !isAdminUser) return;
    if (!window.confirm('Excluir este processo definitivamente? Esta ação não poderá ser desfeita. Prefira arquivar quando quiser manter o histórico.')) return;
    setSaving(true);
    try { await deleteDoc(doc(db, 'processos', processo.id)); onClose(); }
    catch (error) { console.error(error); alert('Não foi possível excluir o processo.'); }
    finally { setSaving(false); }
  };

  const progress = form.etapas?.length ? Math.round((form.etapas.filter(e => e.concluido).length / form.etapas.length) * 100) : 0;

  return (
  <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm z-50 flex items-center justify-center p-0 md:p-6 overflow-hidden">
  <motion.div initial={{ y: 36, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="bg-white md:rounded-2xl w-full max-w-5xl h-full md:h-[90vh] flex flex-col overflow-hidden relative shadow-2xl">

  <div className="px-6 py-5 border-b border-[#eef2f6] bg-white shrink-0">
  <div className="flex items-start justify-between mb-4">
  <div className="flex items-center gap-3.5 min-w-0">
  <div className="size-12 bg-[var(--m3-primary-container)] rounded-2xl flex items-center justify-center text-[var(--m3-on-primary-container)] shrink-0"><Building2 size={22} /></div>
  <div className="min-w-0">
  <h3 className="text-lg md:text-xl font-bold text-[var(--m3-on-surface)] truncate">{form.titulo || 'Novo Processo'}</h3>
  <div className="flex flex-wrap items-center gap-2 mt-1">
  <span className="text-xs font-medium text-[var(--m3-on-surface-variant)] truncate">{clienteSelecionado?.nome_empresa || 'Selecionar cliente'}</span>
  <span className="text-[11px] font-semibold text-[var(--m3-success)] bg-[var(--m3-success-container)] px-2.5 py-0.5 rounded-full tabular-nums">{form.etapas?.filter(e => !e.concluido).length} pendentes</span>
  </div>
  </div>
  </div>
  <button type="button" onClick={onClose} className="p-2 hover:bg-[var(--m3-surface-low)] rounded-full text-[var(--m3-on-surface-variant)] transition-colors"><X size={20} /></button>
  </div>
  <div className="space-y-1.5">
  <div className="flex justify-between items-end">
  <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Progresso geral</span>
  <span className="text-xs font-bold text-[var(--m3-primary)] tabular-nums">{progress}%</span>
  </div>
  <div className="h-2 w-full bg-[#F0F4F9] rounded-full overflow-hidden">
  <motion.div initial={{ width: 0 }} animate={{ width: `${progress}%` }} className="h-full bg-[var(--m3-primary)] rounded-full" />
  </div>
  </div>
  </div>

  <div className="flex-1 flex flex-col md:flex-row min-h-0">
  <div className="flex-1 overflow-y-auto p-5 md:p-7 space-y-6 bg-white custom-scrollbar">
  {step === 1 ? (
  <div className="space-y-7 py-4">
  <div className="text-center">
  <h4 className="text-xl font-bold text-[var(--m3-on-surface)] mb-1.5 leading-tight">Qual jornada vamos iniciar?</h4>
  <p className="text-xs text-[var(--m3-on-surface-variant)]">Selecione o cliente alvo e aplique um modelo técnico.</p>
  </div>
  <div className="max-w-xl mx-auto space-y-6">
  <div>
  <label className="text-xs font-semibold text-[var(--m3-on-surface-variant)] mb-2 block">Cliente Alvo</label>
  <select
  value={form.clienteId} onChange={e => setForm({ ...form, clienteId: e.target.value })}
  className="w-full px-4 py-3 bg-[#F0F4F9] border border-transparent rounded-xl text-sm font-semibold text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] transition-all"
  >
  <option value="">Selecione um cliente...</option>
  {clientes.map(c => <option key={c.id} value={c.id}>{c.nome_empresa || c.nome}</option>)}
  </select>
  </div>
  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
  {templates.map(t => (
  <button
  key={t.id} type="button" onClick={() => handleApplyTemplate(t)}
  className="p-5 bg-[#F8FAFD] hover:bg-[var(--m3-primary-container)]/35 border border-[#eef2f6] hover:border-[var(--m3-primary)]/40 rounded-2xl text-left transition-all group"
  >
  <div className="size-10 bg-white rounded-xl flex items-center justify-center text-[var(--m3-on-surface-variant)] mb-3.5 group-hover:bg-[var(--m3-primary-container)] group-hover:text-[var(--m3-on-primary-container)] transition-colors"><Layers size={19} /></div>
  <h4 className="font-semibold text-[var(--m3-on-surface)] text-sm">{t.titulo}</h4>
  <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] mt-1 tabular-nums">{t.etapasPadrao?.length} etapas • {t.categoria}</p>
  </button>
  ))}
  </div>
  </div>
  </div>
  ) : (
  <div className="space-y-4 max-w-2xl mx-auto">
  {/* Seletor único de Cliente + Departamento na coluna principal */}
  <div className="p-4 bg-[#F8FAFD] rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-4">
  <div>
  <label className="text-xs font-medium text-[var(--m3-on-surface-variant)] mb-1.5 block">Cliente Alvo</label>
  <select
    value={form.clienteId || ''}
    onChange={e => setForm({ ...form, clienteId: e.target.value })}
    className="w-full px-3.5 py-2.5 bg-white border border-[#e5eaf2] rounded-xl text-xs font-semibold text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] transition-all"
  >
    <option value="">Selecione um cliente...</option>
    {clientes.map((cliente: any) => <option key={cliente.id} value={cliente.id}>{cliente.nome_empresa || cliente.nome}</option>)}
  </select>
  {processo && processo.clienteId !== form.clienteId && <p className="mt-1 text-[10px] font-medium text-amber-600">A troca será confirmada ao salvar e registrada no histórico.</p>}
  </div>
  <div>
  <label className="text-xs font-medium text-[var(--m3-on-surface-variant)] mb-1.5 block">Departamento do Processo</label>
  <select
    value={form.categoria}
    onChange={e => setForm({ ...form, categoria: e.target.value })}
    className="w-full px-3.5 py-2.5 bg-white border border-[#e5eaf2] rounded-xl text-xs font-semibold text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] transition-all"
  >
    <option value="Geral">Geral (Global)</option>
    {departamentos.map((d: any) => (
      <option key={d.id} value={d.nome}>{d.nome}</option>
    ))}
  </select>
  </div>
  </div>

  {[...(form.etapas || [])].sort((a: any, b: any) => (a.ordem || 0) - (b.ordem || 0)).map((etapa: any) => {
  const prazo = prazoEtapa(etapa, form.dataEntregaEstimada);
  const alerta = statusPrazo(prazo, etapa.diasEstimados, etapa.concluido);
  const dependencia = (form.etapas || []).find((item: any) => item.id === etapa.dependeDeId);
  const checklistPendente = (etapa.checklist || []).some((item: any) => !item.concluido);
  const bloqueada = !etapa.concluido && ((dependencia && !dependencia.concluido) || checklistPendente);
  return (
  <div key={etapa.id} className={`p-5 bg-white border rounded-2xl transition-all ${etapa.concluido ? 'border-[#eef2f6] opacity-65' : 'border-[#e5eaf2]'}`}>
  <div className="flex items-start gap-3.5">
  <button
  type="button"
  onClick={() => {
  if (bloqueada) return alert(dependencia && !dependencia.concluido ? `Conclua primeiro a etapa “${dependencia.titulo}”.` : 'Conclua todos os itens do checklist antes de finalizar esta etapa.');
  const updated = (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, concluido: !item.concluido } : item);
  setForm({ ...form, etapas: updated });
  }}
  className={`mt-0.5 size-6 rounded-full flex items-center justify-center shrink-0 transition-all ${etapa.concluido ? 'bg-emerald-500' : bloqueada ? 'bg-slate-100 border-2 border-slate-300 cursor-not-allowed' : 'border-2 border-slate-300 hover:border-[var(--m3-primary)]'}`}
  >
  {etapa.concluido && <CheckCircle2 size={15} className="text-white" />}
  </button>
  <div className="flex-1 min-w-0">
  <h4 className={`text-sm font-semibold ${etapa.concluido ? 'text-slate-400 line-through' : 'text-[var(--m3-on-surface)]'}`}>{etapa.titulo}</h4>
  {etapa.instrucoes && <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">{etapa.instrucoes}</p>}
  <div className="mt-2.5 flex flex-wrap items-center gap-2">
    <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Depende de</label>
    <select value={etapa.dependeDeId || ''} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, dependeDeId: e.target.value || undefined } : item) })} className="text-[11px] bg-[#F0F4F9] border-0 rounded-full px-3 py-1 text-[var(--m3-on-surface)] outline-none">
      <option value="">Nenhuma etapa</option>
      {(form.etapas || []).filter((item: any) => item.id !== etapa.id && (item.ordem || 0) < (etapa.ordem || 0)).map((item: any) => <option key={item.id} value={item.id}>{item.titulo}</option>)}
    </select>
    {bloqueada && <span className="text-[10px] font-semibold text-amber-700 bg-[#FEF7E0] px-2.5 py-0.5 rounded-full">Bloqueada</span>}
  </div>
  {(etapa.checklist || []).length > 0 && <div className="mt-2.5 space-y-1.5">{etapa.checklist.map((item: any) => <label key={item.id} className="flex items-center gap-2 text-xs text-[var(--m3-on-surface-variant)]"><input type="checkbox" className="rounded accent-[var(--m3-primary)]" checked={item.concluido} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((itemEtapa: any) => itemEtapa.id === etapa.id ? { ...itemEtapa, checklist: itemEtapa.checklist.map((check: any) => check.id === item.id ? { ...check, concluido: e.target.checked } : check) } : itemEtapa) })} />{item.texto}</label>)}</div>}
  <div className="mt-2.5 flex items-center gap-2">
    <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">Responsável</label>
    <select value={etapa.responsavelId || ''} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, responsavelId: e.target.value || undefined } : item) })} className="text-[11px] bg-[#F0F4F9] border-0 rounded-full px-3 py-1 text-[var(--m3-on-surface)] outline-none">
      <option value="">Usar responsável do processo</option>
      {funcionarios.map((funcionario: any) => <option key={funcionario.id || funcionario.uid} value={funcionario.id || funcionario.uid}>{funcionario.nome || funcionario.email}</option>)}
    </select>
  </div>
  <div className="mt-3 pt-2.5 border-t border-[#eef2f6] flex flex-wrap items-center gap-2">
  <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] flex items-center gap-1 tabular-nums"><Calendar size={12} /> Prazo: {formatProcessDate(prazo)}</span>
  {alerta && <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${alerta.className}`}>{alerta.label}</span>}
  <label className="ml-auto text-[11px] font-medium text-[var(--m3-on-surface-variant)] flex items-center gap-2">Ajustar prazo
  <input type="date" value={etapa.dataLimite || ''} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, dataLimite: e.target.value } : item) })} className="bg-[#F0F4F9] border-0 rounded-full px-3 py-1 text-[11px] text-[var(--m3-on-surface)] outline-none tabular-nums" />
  </label>
  </div>
  </div>
  </div>
  </div>
  );
  })}
  </div>
  )}
  </div>

  {/* Painel Lateral Tonal Único (sem caixotes coloridos aninhados) */}
  <div className="w-full md:w-[320px] shrink-0 bg-[#F8FAFD] px-5 py-2 md:border-l border-[#e5eaf2] overflow-y-auto custom-scrollbar divide-y divide-[#e5eaf2]">
  <div className="py-4">
  <AcompanhamentoWidget
  form={form} setForm={setForm} hasAccess={hasAccessAcompanhamento}
  processoId={processo?.id} clienteNome={clienteSelecionado?.nome_empresa}
  clienteCelular={(clienteSelecionado as any)?.celular || (clienteSelecionado as any)?.telefone || (clienteSelecionado as any)?.whatsapp}
  />
  </div>

  <div className="py-4 space-y-2">
  <label className="text-xs font-semibold text-[var(--m3-on-surface)] block">Responsável</label>
  <select value={form.responsavelId || ''} onChange={e => setForm({ ...form, responsavelId: e.target.value || undefined })} className="w-full bg-white border border-[#e5eaf2] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] transition-colors">
  <option value="">Sem responsável definido</option>
  {funcionarios.map((funcionario: any) => <option key={funcionario.id || funcionario.uid} value={funcionario.id || funcionario.uid}>{funcionario.nome || funcionario.email}</option>)}
  </select>
  </div>

  <div className="py-4 space-y-3">
  <p className="text-xs font-semibold text-[var(--m3-on-surface)]">Início / Prazo final</p>
  <div className="space-y-2.5">
  <div>
  <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] mb-1 block">Início do processo</label>
  <input type="date" value={dateOnly(form.dataInicio)} onChange={e => setForm({ ...form, dataInicio: e.target.value, etapas: programarEtapas(form.etapas || [], e.target.value) })} className="w-full bg-white border border-[#e5eaf2] rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] tabular-nums" />
  </div>
  <div>
  <label className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] mb-1 block">Prazo final</label>
  <input type="date" value={dateOnly(form.dataEntregaEstimada)} onChange={e => setForm({ ...form, dataEntregaEstimada: e.target.value })} className="w-full bg-white border border-[#e5eaf2] rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] tabular-nums" />
  </div>
  </div>
  <p className="text-[11px] text-[var(--m3-on-surface-variant)] leading-relaxed">A previsão das etapas usa dias úteis. O prazo final limita qualquer etapa que ultrapasse essa data.</p>
  </div>

  <div className="py-4 space-y-2">
  <label className="text-xs font-semibold text-[var(--m3-on-surface)] block">Impedimento</label>
  <select
  value={form.status || 'em_andamento'}
  onChange={e => setForm({ ...form, status: e.target.value as any })}
  className="w-full bg-white border border-[#e5eaf2] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)]"
  >
  <option value="em_andamento">Em andamento</option>
  <option value="suspenso">Impedido</option>
  </select>
  <p className="text-[11px] text-[var(--m3-on-surface-variant)] leading-relaxed">Use &ldquo;Impedido&rdquo; quando o processo depender de cliente, órgão ou pendência externa.</p>
  </div>

  <div className="py-4">
  <label className="flex items-start gap-3 cursor-pointer group">
  <div className="relative flex items-center mt-0.5">
  <input
  type="checkbox"
  checked={form.exibirPortalCliente || false}
  onChange={e => setForm({ ...form, exibirPortalCliente: e.target.checked })}
  className="peer appearance-none size-4 border-2 border-slate-300 rounded checked:bg-[var(--m3-primary)] checked:border-[var(--m3-primary)] transition-all cursor-pointer"
  />
  <CheckCircle2 size={11} className="absolute left-0.5 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" />
  </div>
  <div className="flex-1">
  <p className="text-xs font-semibold text-[var(--m3-on-surface)]">Exibir no Portal do Cliente</p>
  <p className="text-[11px] text-[var(--m3-on-surface-variant)] mt-0.5">Permite que o cliente acompanhe este processo</p>
  </div>
  </label>
  </div>

  <div className="py-4 space-y-2.5">
  <h4 className="text-xs font-semibold text-[var(--m3-on-surface)]">Relatório Técnico</h4>
  <textarea
  value={form.parecerRelatorio} onChange={e => setForm({ ...form, parecerRelatorio: e.target.value })}
  className="w-full bg-white border border-[#e5eaf2] rounded-xl p-3 text-xs font-medium text-[var(--m3-on-surface)] min-h-[76px] outline-none focus:border-[var(--m3-primary)]"
  placeholder="Escreva o parecer final..."
  />
  <button type="button" onClick={handleGeneratePDF} className="m3-btn-outlined w-full py-2 text-xs"><FileText size={14} /> Gerar Relatório PDF</button>
  </div>

  {processo && (
  <div className="py-4 space-y-2">
  <h4 className="text-xs font-semibold text-[var(--m3-on-surface)]">Histórico do processo</h4>
  <div className="space-y-2 max-h-32 overflow-y-auto custom-scrollbar">
  {((form.auditoria || []) as any[]).slice().reverse().slice(0, 6).map((registro: any) => <div key={registro.id} className="text-[11px] text-[var(--m3-on-surface-variant)]"><span className="font-semibold text-[var(--m3-on-surface)]">{registro.acao}</span>{registro.detalhes ? ` — ${registro.detalhes}` : ''}<br /><span className="text-[10px] text-slate-400 tabular-nums">{registro.autorNome} · {formatProcessDate(registro.data)}</span></div>)}
  {!form.auditoria?.length && <p className="text-[11px] text-slate-400">O histórico passa a ser registrado nas próximas alterações.</p>}
  </div>
  </div>
  )}

  <div className="py-4 space-y-2">
  <button type="button" onClick={saveProcess} disabled={saving} className="m3-btn-filled w-full py-3 text-xs disabled:opacity-50">
  {saving ? 'Gravando...' : processo ? 'Salvar alterações' : 'Iniciar processo'}
  </button>
  {processo && <button type="button" onClick={() => arquivarProcesso(Boolean(processo.arquivado))} disabled={saving} className="m3-btn-outlined w-full py-2.5 text-xs">{processo.arquivado ? 'Restaurar processo' : 'Arquivar processo'}</button>}
  {processo && isAdminUser && <button type="button" onClick={excluirProcesso} disabled={saving} className="w-full py-2.5 rounded-full text-rose-600 text-xs font-semibold hover:bg-rose-50 transition-colors">Excluir definitivamente</button>}
  </div>
  </div>
  </div>
  </motion.div>
  </div>
  );
}



function PipelineView({ processos, clientes, onEdit }: any) {
  const colunas = [
  { id: 'pendente', label: 'Não iniciado', color: 'bg-slate-100', text: 'text-slate-600' },
  { id: 'em_andamento', label: 'Em execução', color: 'bg-blue-50', text: 'text-blue-600' },
  { id: 'suspenso', label: 'Impedido', color: 'bg-rose-50', text: 'text-rose-600' },
  { id: 'concluido', label: 'Finalizado', color: 'bg-emerald-50', text: 'text-emerald-600' }
  ];

  return (
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pb-8 min-h-[540px]">
  {colunas.map(col => (
  <div key={col.id} className="min-w-0 space-y-4">
  <div className="flex items-center justify-between px-2">
  <div className="flex items-center gap-2">
  <div className={`w-1.5 h-3.5 rounded-full ${col.id === 'concluido' ? 'bg-[#137333]' : col.id === 'suspenso' ? 'bg-[#B3261E]' : 'bg-[var(--m3-primary)]'}`} />
  <h4 className="text-xs font-semibold text-[var(--m3-on-surface)]">{col.label}</h4>
  </div>
  <span className="text-[11px] font-semibold text-[var(--m3-on-surface-variant)] bg-white px-2.5 py-0.5 rounded-full shadow-[0_1px_2px_rgba(15,23,42,0.04)] tabular-nums">{processos.filter((p: any) => p.status === col.id || (col.id === 'pendente' && !p.status)).length}</span>
  </div>

  <div className="space-y-4">
  {processos.filter((p: any) => p.status === col.id || (col.id === 'pendente' && !p.status)).map((p: any) => {
  const cliente = clientes.find((c: any) => c.id === p.clienteId);
  const done = p.etapas?.filter((e: any) => e.concluido).length || 0;
  const total = p.etapas?.length || 0;
  const prog = total > 0 ? (done / total) * 100 : 0;
  const prazo = dateOnly(p.dataEntregaEstimada);
  const alerta = statusPrazo(prazo, p.etapas?.reduce((sum: number, etapa: any) => sum + (Number(etapa.diasEstimados) || 1), 0), p.status === 'concluido');

  return (
  <motion.div
  key={p.id} layoutId={p.id} onClick={() => onEdit(p)}
  className="bg-white p-5 rounded-lg border border-slate-100 shadow-sm hover:shadow-xl hover:border-blue-200 transition-all cursor-pointer group relative overflow-hidden"
  >
  <div className="flex justify-between items-start mb-3">
  <div className="size-10 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400 group-hover:bg-blue-50 group-hover:text-blue-600 transition-all"><Layers size={18} /></div>
  </div>
  <h4 className="text-sm font-bold text-slate-900 leading-tight mb-1">{p.titulo}</h4>
  <p className="text-[10px] font-bold text-slate-400 truncate">{cliente?.nome_empresa || 'Cliente'}</p>
  {prazo && <div className="mt-2 flex items-center gap-2"><span className="text-[9px] font-bold text-slate-500 flex items-center gap-1"><Calendar size={11} /> {formatProcessDate(prazo)}</span>{alerta && <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border ${alerta.className}`}>{alerta.label}</span>}</div>}

  <div className="mt-4 pt-4 border-t border-slate-50">
  <div className="flex justify-between items-center mb-1.5">
  <span className="text-[9px] font-bold text-slate-400">{done}/{total} Etapas</span>
  <span className="text-[10px] font-bold text-blue-600">{Math.round(prog)}%</span>
  </div>
  <div className="h-1 w-full bg-slate-50 rounded-full overflow-hidden">
  <div className="h-full bg-blue-600 rounded-full" style={{ width: `${prog}%` }} />
  </div>
  </div>
  </motion.div>
  );
  })}
  </div>
  </div>
  ))}
  </div>
  );
}

function TemplatesManagerModal({ templates, departamentos, effectiveId, onClose }: any) {
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<any>(null);

  const handleSave = async (data: any) => {
    setLoading(true);
    try {
      if (selected?.id) {
        await updateDoc(doc(db, 'templates_processos', selected.id), { ...data, updatedAt: serverTimestamp() });
      } else {
        await addDoc(collection(db, 'templates_processos'), { ...data, userId: effectiveId, createdAt: serverTimestamp() });
      }
      onClose();
    } catch (e) {
      console.error(e);
      toast.error('Erro ao salvar template');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (templateId: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este modelo permanentemente?')) return;
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'templates_processos', templateId));
      setSelected(null);
      toast.success('Modelo excluído com sucesso');
    } catch (e) {
      console.error(e);
      toast.error('Erro ao excluir modelo');
    } finally {
      setLoading(false);
    }
  };

  return (
  <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm z-[60] flex items-center justify-center p-2 sm:p-5">
  <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white rounded-2xl w-[95vw] max-w-[1280px] h-[92vh] flex flex-col overflow-hidden shadow-2xl">
  <div className="px-6 py-4 border-b border-[#eef2f6] flex items-center justify-between bg-white shrink-0">
  <div>
  <h3 className="text-lg font-bold tracking-tight text-[var(--m3-on-surface)]">Modelos de Processos</h3>
  <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">Configure seus fluxos de trabalho e checklists padrão</p>
  </div>
  <button type="button" onClick={onClose} className="p-2 hover:bg-[var(--m3-surface-low)] rounded-full text-[var(--m3-on-surface-variant)] transition-colors"><X size={20} /></button>
  </div>

  <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
  <div className="w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-[#eef2f6] p-4 overflow-y-auto space-y-2.5 bg-[#F8FAFD] custom-scrollbar">
  <div className="grid grid-cols-2 md:grid-cols-1 gap-2 pb-2 border-b border-[#eef2f6]">
  <button type="button" onClick={() => setSelected({})} className="w-full py-2.5 px-4 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] hover:brightness-95 rounded-full text-xs font-semibold transition-all flex items-center justify-center gap-2 outline-none">
  <Plus size={14} /> Novo modelo
  </button>
  <button
    type="button"
    onClick={() => seedProcessosPadrao(effectiveId, true)}
    className="w-full py-2 px-4 bg-white border border-[#e5eaf2] hover:bg-[var(--m3-surface-low)] rounded-full text-xs font-medium text-[var(--m3-on-surface-variant)] transition-all flex items-center justify-center gap-2 outline-none"
  >
    <Zap size={13} className="text-emerald-600" /> Gerar padrão
  </button>
  </div>
  <div className="space-y-1.5 pt-1">
  {templates.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)).map((t: any) => (
  <div key={t.id} className="group relative">
    <button type="button" onClick={() => setSelected(t)} className={`w-full px-3.5 py-3 rounded-xl text-left transition-colors ${selected?.id === t.id ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'bg-transparent text-[var(--m3-on-surface)] hover:bg-white'}`}>
      <div className="text-xs font-semibold pr-7 leading-snug" title={t.titulo}>{t.titulo}</div>
      <div className={`text-[11px] mt-0.5 tabular-nums ${selected?.id === t.id ? 'text-[var(--m3-on-primary-container)]/80 font-medium' : 'text-[var(--m3-on-surface-variant)]'}`}>
        {t.categoria} • {t.etapasPadrao?.length || 0} etapas
      </div>
    </button>
    {selected?.id !== t.id && (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); handleDelete(t.id); }}
        title="Excluir modelo"
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-white text-rose-500 rounded-full opacity-0 group-hover:opacity-100 transition-all hover:bg-rose-50"
      >
        <Trash2 size={14} />
      </button>
    )}
  </div>
  ))}
  </div>
  </div>

  <div className="flex-1 p-0 overflow-hidden bg-white flex flex-col min-w-0">
  {selected ? (
  <StageConstructor key={selected.id || 'new'} template={selected} onSave={handleSave} onDelete={handleDelete} loading={loading} departamentos={departamentos} />
  ) : (
  <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
  <div className="size-14 rounded-2xl bg-[#F0F4F9] flex items-center justify-center mb-3 text-slate-400">
  <Layers size={26} />
  </div>
  <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Selecione um modelo para editar</p>
  <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1">Ou clique em &ldquo;Novo modelo&rdquo; na coluna à esquerda.</p>
  </div>
  )}
  </div>
  </div>
  </motion.div>
  </div>
  );
}

function StageConstructor({ template, onSave, onDelete, loading, departamentos }: any) {
  const [form, setForm] = useState({
  titulo: template.titulo || '',
  categoria: template.categoria || (departamentos?.[0]?.nome || 'Geral'),
  descricao: template.descricao || '',
  etapasPadrao: template.etapasPadrao || []
  });

  const addEtapa = () => {
  setForm({
  ...form,
  etapasPadrao: [
  ...form.etapasPadrao,
  { id: crypto.randomUUID(), titulo: 'Nova Etapa', instrucoes: '', diasEstimados: 1, checklist: [] }
  ]
  });
  };

  const reorderEtapas = (newOrder: any[]) => {
  setForm({ ...form, etapasPadrao: newOrder });
  };

  const metaTotal = form.etapasPadrao.reduce((acc: number, curr: any) => acc + (Number(curr.diasEstimados) || 0), 0);

  return (
  <div className="h-full flex flex-col bg-white min-w-0">
  <div className="flex-1 overflow-y-auto custom-scrollbar">
  {/* FAIXA SUPERIOR COMPACTA: CONFIGURAÇÕES BASE (Libera largura total para o fluxograma) */}
  <div className="bg-[#F8FAFD] border-b border-[#eef2f6] px-6 py-5">
  <div className="flex items-center justify-between mb-3.5">
  <div>
  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--m3-on-surface-variant)]">Configurações base</h4>
  </div>
  <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] tabular-nums">
  {form.etapasPadrao.length} {form.etapasPadrao.length === 1 ? 'etapa configurada' : 'etapas configuradas'}
  </span>
  </div>

  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
  <div className="md:col-span-8 space-y-1.5 min-w-0">
  <label className="text-xs font-medium text-[var(--m3-on-surface-variant)] block">Nome do Fluxo</label>
  <input
  type="text" value={form.titulo}
  onChange={e => setForm({ ...form, titulo: e.target.value })}
  placeholder="Ex: Rescisão de Contrato de Trabalho"
  className="w-full px-4 py-2.5 bg-white border border-[#e5eaf2] rounded-xl text-sm font-semibold text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] transition-all"
  />
  </div>

  <div className="md:col-span-4 space-y-1.5 min-w-0">
  <label className="text-xs font-medium text-[var(--m3-on-surface-variant)] block">Departamento Responsável</label>
  <select
  value={form.categoria}
  onChange={e => setForm({ ...form, categoria: e.target.value })}
  className="w-full px-4 py-2.5 bg-white border border-[#e5eaf2] rounded-xl text-sm font-medium text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] transition-all"
  >
  {departamentos.length > 0 ? departamentos.map((d: any) => (
  <option key={d.id} value={d.nome}>{d.nome}</option>
  )) : (
  <>
  <option value="Geral">Geral</option>
  <option value="Fiscal">Fiscal</option>
  <option value="Pessoal">Pessoal</option>
  <option value="Contábil">Contábil</option>
  </>
  )}
  </select>
  </div>

  <div className="md:col-span-12 space-y-1.5 min-w-0">
  <label className="text-xs font-medium text-[var(--m3-on-surface-variant)] block">Instruções Gerais (Descritivo)</label>
  <textarea
  rows={2}
  value={form.descricao}
  onChange={e => setForm({ ...form, descricao: e.target.value })}
  placeholder="Descreva o objetivo deste processo para a equipe..."
  className="w-full px-4 py-2.5 bg-white border border-[#e5eaf2] rounded-xl text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] transition-all resize-y"
  />
  </div>
  </div>
  </div>

  {/* FLUXOGRAMA DE ETAPAS EM LARGURA TOTAL */}
  <div className="p-6 space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3">
  <div>
  <h4 className="text-sm font-bold text-[var(--m3-on-surface)]">Fluxograma de Etapas</h4>
  <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">Arraste para reordenar e defina o prazo interno de cada ação</p>
  </div>
  <button
  type="button"
  onClick={addEtapa}
  className="m3-btn-filled h-9 px-4 text-xs"
  >
  <Plus size={14} /> Nova etapa
  </button>
  </div>

  <Reorder.Group axis="y" values={form.etapasPadrao} onReorder={reorderEtapas} className="divide-y divide-[#eef2f6] rounded-2xl bg-[#F8FAFD] px-2">
  {form.etapasPadrao.map((etapa: any, idx: number) => (
  <Reorder.Item
  key={etapa.id || idx}
  value={etapa}
  className="group py-3.5 px-3 bg-transparent hover:bg-white rounded-xl transition-colors flex flex-col sm:flex-row sm:items-center gap-3.5 cursor-grab active:cursor-grabbing"
  >
  <div className="flex items-center gap-3 shrink-0">
  <div className="text-slate-300 group-hover:text-[var(--m3-primary)] transition-colors">
  <GripVertical size={18} />
  </div>
  <span className="text-xs font-bold bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] size-7 flex items-center justify-center rounded-full tabular-nums shrink-0">{idx + 1}</span>
  </div>

  <div className="flex-1 min-w-0 space-y-1">
  <input
  type="text" value={etapa.titulo}
  onChange={e => {
  const copy = [...form.etapasPadrao];
  copy[idx].titulo = e.target.value;
  setForm({ ...form, etapasPadrao: copy });
  }}
  title={etapa.titulo}
  placeholder="Título da etapa"
  className="w-full bg-transparent border-0 text-[13.5px] font-semibold text-[var(--m3-on-surface)] outline-none placeholder:text-slate-400 focus:text-[var(--m3-primary)]"
  />
  <input
  type="text" value={etapa.instrucoes}
  onChange={e => {
  const copy = [...form.etapasPadrao];
  copy[idx].instrucoes = e.target.value;
  setForm({ ...form, etapasPadrao: copy });
  }}
  title={etapa.instrucoes}
  placeholder="Dica ou instrução rápida para o executor..."
  className="w-full bg-transparent border-0 text-xs text-[var(--m3-on-surface-variant)] outline-none placeholder:text-slate-400"
  />
  </div>

  <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
  <div className="flex items-center gap-2 bg-[#F0F4F9] group-hover:bg-[#F0F4F9] px-3.5 py-2 rounded-full">
  <Timer size={13} className="text-[var(--m3-on-surface-variant)] shrink-0" />
  <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] whitespace-nowrap">Prazo Interno</span>
  <input
  type="number" min={0} value={etapa.diasEstimados}
  onChange={e => {
  const copy = [...form.etapasPadrao];
  copy[idx].diasEstimados = Number(e.target.value);
  setForm({ ...form, etapasPadrao: copy });
  }}
  className="w-11 bg-white rounded-full px-2 py-0.5 text-center text-xs font-bold text-[var(--m3-on-surface)] outline-none tabular-nums"
  />
  <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">dias</span>
  </div>

  <button
  type="button"
  onClick={() => {
  const copy = [...form.etapasPadrao];
  copy.splice(idx, 1);
  setForm({ ...form, etapasPadrao: copy });
  }}
  title="Remover etapa"
  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-full transition-colors shrink-0"
  >
  <Trash2 size={16} />
  </button>
  </div>
  </Reorder.Item>
  ))}
  </Reorder.Group>

  {form.etapasPadrao.length === 0 && (
  <div className="py-16 bg-[#F8FAFD] border border-dashed border-[#C4C7C5] rounded-2xl flex flex-col items-center justify-center text-center px-6">
  <div className="size-14 bg-white rounded-2xl flex items-center justify-center mb-4 text-slate-400">
  <Layers size={26} />
  </div>
  <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Seu fluxo está vazio</h3>
  <p className="text-xs text-[var(--m3-on-surface-variant)] max-w-xs mt-1">Comece adicionando a primeira etapa para dar vida a este modelo de processo.</p>
  <button type="button" onClick={addEtapa} className="mt-5 px-5 py-2.5 bg-[#D3E3FD] text-[#041E49] hover:bg-[#c2d9fc] rounded-full font-semibold text-xs transition-colors">+ Adicionar primeira etapa</button>
  </div>
  )}
  </div>
  </div>

  {/* Footer com Meta Total e Ações */}
  <div className="px-6 py-4 border-t border-[#eef2f6] bg-white flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0">
  <div>
  <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] block leading-none mb-1">Prazo total acumulado</span>
  <span className="text-lg font-bold text-[var(--m3-on-surface)] tabular-nums">{metaTotal} <span className="text-xs font-medium text-[var(--m3-on-surface-variant)] ml-0.5">dias úteis para entrega</span></span>
  </div>

  <div className="flex items-center gap-2.5">
  {template.id && (
    <button
      type="button"
      onClick={() => onDelete(template.id)}
      disabled={loading}
      className="px-4 py-2.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-full text-xs font-semibold transition-colors flex items-center gap-2"
    >
      <Trash2 size={14} />
      Excluir modelo
    </button>
  )}
  <button type="button" onClick={() => onSave(form)} disabled={loading || !form.titulo} className="m3-btn-filled px-6 py-2.5 text-xs disabled:opacity-50">
  <Save size={15} />
  {loading ? 'Salvando alterações...' : 'Confirmar e publicar modelo'}
  </button>
  </div>
  </div>
  </div>
  );
}

function ProcessSlimCard({ processo, cliente, onEdit }: any) {
  const etapas = processo.etapas || [];
  const done = etapas.filter((e: any) => e.concluido).length;
  const prog = etapas.length > 0 ? (done / etapas.length) * 100 : 0;
  const prazo = dateOnly(processo.dataEntregaEstimada);
  const alerta = statusPrazo(prazo, etapas.reduce((sum: number, etapa: any) => sum + (Number(etapa.diasEstimados) || 1), 0), processo.status === 'concluido');

  return (
  <div onClick={onEdit} className="m3-card p-5 hover:border-[var(--m3-primary)]/40 transition-all cursor-pointer group flex items-center gap-5">
  <div className="size-11 bg-[#F0F4F9] rounded-xl flex items-center justify-center text-[var(--m3-on-surface-variant)] shrink-0 group-hover:bg-[var(--m3-primary-container)] group-hover:text-[var(--m3-on-primary-container)] transition-colors"><Layers size={20} /></div>
  <div className="flex-1 min-w-0">
  <h4 className="text-sm font-semibold text-[var(--m3-on-surface)] group-hover:text-[var(--m3-primary)] transition-colors truncate">{processo.titulo}</h4>
  <div className="flex items-center gap-2 mt-0.5">
  <p className="text-xs font-medium text-[var(--m3-on-surface-variant)] truncate">{cliente?.nome_empresa || 'Cliente'}</p>
  {processo.categoria && processo.categoria !== 'Geral' && (
  <>
  <span className="text-slate-300">•</span>
  <span className="text-[10px] font-semibold text-[var(--m3-on-primary-container)] bg-[var(--m3-primary-container)]/70 px-2 py-0.5 rounded-full">
  {processo.categoria}
  </span>
  </>
  )}
  </div>
  {prazo && <div className="flex items-center gap-2 mt-2"><span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] flex items-center gap-1 tabular-nums"><Calendar size={12} /> Prazo final: {formatProcessDate(prazo)}</span>{alerta && <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${alerta.className}`}>{alerta.label}</span>}</div>}
  </div>
  <div className="text-right flex flex-col items-end gap-1.5 min-w-[120px]">
  <span className="text-xs font-semibold text-[var(--m3-on-surface-variant)] tabular-nums">{Math.round(prog)}%</span>
  <div className="h-1.5 w-full bg-[#F0F4F9] rounded-full overflow-hidden"><div className="h-full bg-[var(--m3-primary)] rounded-full" style={{ width: `${prog}%` }} /></div>
  </div>
  </div>
  );
}
