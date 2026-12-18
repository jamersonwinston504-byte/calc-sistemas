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
}

export default function Processos({ onNavigate, initialAction }: ProcessosPageProps) {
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
    }
  }, [initialAction]);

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
  <div className="space-y-6 pb-20 p-2 md:p-0">
  <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
  <div>
  <div className="flex items-center gap-2">
  <h2 className="text-2xl font-bold text-slate-900">
  Fluxo de processos
  </h2>
  <PageHelp title="Fluxo de processos" description="Use para serviços que passam por várias etapas até a entrega, normalmente vinculados a um cliente." items={["Cada processo segue um modelo de etapas e checklist.", "Permite controlar responsável, prazo, impedimentos e progresso.", "O cliente pode acompanhar o andamento quando essa opção estiver habilitada."]} />
  </div>
  <p className="text-sm font-medium text-slate-500 mt-1">Controle de jornadas e checklists inteligentes</p>
  </div>

  <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full md:w-auto">
  <button
  onClick={() => setShowTemplates(true)}
  className="flex w-full sm:w-auto items-center justify-center gap-2 bg-white border border-slate-200 text-slate-600 font-semibold px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-all text-xs"
  >
  <Settings2 size={16} />
  Modelos
  </button>

  <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
  <button onClick={() => gerarRelatorioListaProcessosPDF(processos, clientes)}
  className="flex w-full sm:w-auto items-center justify-center gap-1.5 text-[11px] font-bold text-slate-500 hover:text-blue-600 border border-slate-200 hover:border-blue-300 rounded-lg px-3 py-1.5 transition-colors bg-white">
  <FileText size={14} /> Gerar Relatório PDF
  </button>
  <button
  onClick={() => { setEditando(null); setShowModal(true); }}
  className="flex w-full sm:w-auto items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 rounded-lg transition-all text-xs shadow-sm shadow-blue-500/10"
  >
  <Plus size={16} />
  Novo Processo
  </button>
  </div>
  </div>
  </header>

  {/* KPI Cards */}
  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
  {[
  { label: 'Fluxos Ativos', val: ativos, color: 'text-blue-600', sub: 'Processos em andamento' },
  { label: 'Concluídos/Mês', val: concluidosEsteMes, color: 'text-emerald-600', sub: 'Total de entregas no período' },
  { label: 'Tempo Médio (Dias)', val: slaMedio, color: 'text-slate-600', sub: 'Média de execução das etapas' },
  { label: 'Clientes em Fila', val: clientesUnicos, color: 'text-orange-600', sub: 'Empresas com processos ativos' }
  ].map((kpi, i) => (
  <div key={i} className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm hover:shadow-md transition-shadow">
  <p className="text-xs font-bold text-slate-500 mb-1">{kpi.label}</p>
  <h4 className={`text-2xl font-bold ${kpi.color}`}>{kpi.val}</h4>
  <p className="text-[10px] font-medium text-slate-400 mt-1">{kpi.sub}</p>
  </div>
  ))}
  </div>

  {filaEtapas.length > 0 && (
  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
  <div className="flex items-center justify-between mb-4"><div><h3 className="text-sm font-bold text-slate-900">Fila operacional de etapas</h3><p className="text-[10px] text-slate-400 font-medium">Pendências ordenadas pelo prazo mais próximo</p></div><span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">{filaEtapas.length} etapas</span></div>
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
  {filaEtapas.slice(0, 9).map(({ processo, etapa, cliente }: any) => { const prazo = prazoEtapa(etapa, processo.dataEntregaEstimada); const alerta = statusPrazo(prazo, etapa.diasEstimados); const responsavel = funcionarios.find((f: any) => f.id === etapa.responsavelId || f.uid === etapa.responsavelId)?.nome || 'Sem responsável'; return <button key={`${processo.id}-${etapa.id}`} onClick={() => { setEditando(processo); setShowModal(true); }} className="text-left p-3 rounded-lg border border-slate-100 hover:border-blue-200 hover:bg-blue-50/30 transition-all"><p className="text-[11px] font-bold text-slate-800 truncate">{etapa.titulo}</p><p className="text-[9px] text-slate-400 truncate">{processo.titulo} · {cliente?.nome_empresa || 'Cliente'}</p><div className="mt-2 flex items-center justify-between gap-2"><span className="text-[9px] font-bold text-slate-500">{responsavel}</span>{prazo && <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border ${alerta?.className || 'bg-slate-50 text-slate-500 border-slate-100'}`}>{alerta?.label || formatProcessDate(prazo)}</span>}</div></button> })}
  </div>
  </div>
  )}

  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
  <div className="flex flex-col sm:flex-row flex-1 gap-3">
  <div className="relative flex-1 max-w-md">
  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
  <input
  type="text" value={busca} onChange={e => setBusca(e.target.value)}
  placeholder="Buscar por cliente ou título do processo..."
  className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-700 font-medium outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all bg-white shadow-sm shadow-slate-200/50"
  />
  </div>

  <div className="flex flex-wrap gap-2">
  {[...['todos', 'em_andamento', 'suspenso', 'concluido'], ...(isAdminUser ? ['arquivados'] : [])].map(id => (
  <button
  key={id} onClick={() => setFiltroStatus(id)}
  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all shadow-sm ${filtroStatus === id ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
  >
  {id === 'todos' ? 'Todos' : id === 'em_andamento' ? 'Em andamento' : id === 'suspenso' ? 'Impedidos' : id === 'arquivados' ? 'Arquivados' : 'Concluídos'}
  </button>
  ))}
  </div>
  </div>

  <div className="bg-slate-100/80 p-1 rounded-lg flex items-center border border-slate-200/50 self-start lg:self-auto w-full sm:w-auto overflow-x-auto">
  {[
  { id: 'lista', label: 'Lista', icon: <List size={14} /> },
  { id: 'pipeline', label: 'Funil', icon: <Kanban size={14} /> },
  ].map(v => (
  <button
  key={v.id} onClick={() => setViewMode(v.id as any)}
  className={`px-4 py-1.5 rounded-lg transition-all flex items-center gap-2 text-xs font-semibold ${viewMode === v.id ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
  >
  {v.icon} {v.label}
  </button>
  ))}
  </div>
  </div>

  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
     <span className="text-xs font-bold text-slate-500 flex items-center mr-2">Filtrar por Departamento:</span>
     <button onClick={() => setFiltroDepartamento('todos')} className={`px-3 py-1 rounded-lg text-[10px] font-semibold border ${filtroDepartamento === 'todos' ? 'bg-slate-800 text-white border-slate-800 shadow-sm' : 'bg-white text-slate-400 border-slate-200 shadow-sm'}`}>Todos</button>
     
     {/* Botão Geral fixo para Admin/Manager */}
     {(isAdminUser || userData?.role === 'manager') && (
       <button 
         onClick={() => setFiltroDepartamento('Geral')} 
         className={`px-3 py-1 rounded-lg text-[10px] font-semibold border transition-all ${filtroDepartamento === 'Geral' ? 'bg-slate-600 text-white border-slate-600 shadow-sm' : 'bg-white text-slate-400 border-slate-200 shadow-sm'}`}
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
         // Staff talvez não devesse ver filtros de depto se só vê as suas, 
         // mas vamos deixar ver o seu depto se quiser filtrar.
         return d.id === userData?.departmentId;
       }
       return true; // Admin vê todos
     })
     .map(d => {
  const active = filtroDepartamento === d.nome;
  const color = d.cor || '#2563eb';
  return (
  <button
  key={d.id}
  onClick={() => setFiltroDepartamento(d.nome)}
  style={active ? { backgroundColor: color, borderColor: color, color: '#fff' } : { borderColor: `${color}55`, color }}
  className="px-3 py-1 rounded-lg text-[10px] font-semibold border bg-white shadow-sm transition-all"
  >
  {d.nome}
  </button>
  );
  })}
  </div>

  <AnimatePresence mode="wait">
  {viewMode === 'lista' ? (
  <motion.div key="list" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="grid grid-cols-1 gap-4">
  {loading ? (
  <div className="py-20 flex justify-center"><div className="animate-spin size-8 border-2 border-blue-600 border-t-transparent rounded-full" /></div>
  ) : processosFiltrados.length === 0 ? (
  <div className="p-20 text-center bg-white border border-dashed border-slate-200 rounded-lg shadow-sm">
  <div className="size-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6 text-slate-300"><Briefcase size={40} /></div>
  <h3 className="text-xl font-bold text-slate-900 leading-tight">Nenhum processo por aqui</h3>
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
  <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-0 md:p-6 overflow-hidden">
  <motion.div initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="bg-white md:rounded-lg w-full max-w-5xl h-full md:h-[90vh] flex flex-col overflow-hidden relative border border-slate-200 shadow-2xl">

  <div className="p-5 md:p-6 border-b border-slate-100 bg-white shrink-0">
  <div className="flex items-start justify-between mb-4">
  <div className="flex items-center gap-4">
  <div className="size-14 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 shadow-inner"><Building2 size={24} /></div>
  <div>
  <h3 className="text-xl md:text-2xl font-bold text-slate-900 ">{form.titulo || 'Novo Processo'}</h3>
  <div className="flex items-center gap-2 mt-1">
  <span className="text-xs font-bold text-slate-500">{clienteSelecionado?.nome_empresa || 'Selecionar Cliente'}</span>
  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100">{form.etapas?.filter(e => !e.concluido).length} Pendentes</span>
  </div>
  </div>
  </div>
  <button onClick={onClose} className="p-3 bg-slate-50 hover:bg-slate-100 rounded-lg text-slate-400 transition-all"><X size={20} /></button>
  </div>
  <div className="space-y-2">
  <div className="flex justify-between items-end">
  <span className="text-[10px] font-bold text-slate-400">Progresso Geral</span>
  <span className="text-sm font-bold text-blue-600">{progress}%</span>
  </div>
  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
  <motion.div initial={{ width: 0 }} animate={{ width: `${progress}%` }} className="h-full bg-blue-600 rounded-full" />
  </div>
  </div>
  </div>

  <div className="flex-1 flex flex-col md:flex-row min-h-0">
  <div className="flex-1 overflow-y-auto p-5 md:p-8 space-y-6 bg-slate-50/30">
  {step === 1 ? (
  <div className="space-y-8 py-10">
  <div className="text-center">
  <h4 className="text-2xl font-bold text-slate-900 mb-2 leading-tight">Qual jornada vamos iniciar?</h4>
  <p className="text-sm text-slate-500 font-medium">Selecione um cliente e aplique um modelo técnico.</p>
  </div>
  <div className="max-w-xl mx-auto space-y-6">
  <div>
  <label className="text-xs font-bold text-slate-600 mb-2 block">Cliente Alvo</label>
  <select
  value={form.clienteId} onChange={e => setForm({ ...form, clienteId: e.target.value })}
  className="w-full p-4 bg-white border border-slate-200 rounded-md shadow-sm text-sm font-bold outline-none focus:border-blue-600 transition-all"
  >
  <option value="">Selecione um cliente...</option>
  {clientes.map(c => <option key={c.id} value={c.id}>{c.nome_empresa || c.nome}</option>)}
  </select>
  </div>
  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
  {templates.map(t => (
  <button
  key={t.id} onClick={() => handleApplyTemplate(t)}
  className="p-6 bg-white border border-slate-200 rounded-lg text-left hover:border-blue-600 transition-all group"
  >
  <div className="size-10 bg-slate-50 rounded-md flex items-center justify-center text-slate-400 mb-4 group-hover:bg-blue-50 group-hover:text-blue-600 transition-all"><Layers size={20} /></div>
  <h4 className="font-bold text-slate-900 text-sm ">{t.titulo}</h4>
  <p className="text-[10px] font-semibold text-slate-400 mt-1">{t.etapasPadrao?.length} Etapas • {t.categoria}</p>
  </button>
  ))}
  </div>
  </div>
  </div>
  ) : (
  <div className="space-y-4 max-w-2xl mx-auto">
  {[...(form.etapas || [])].sort((a: any, b: any) => (a.ordem || 0) - (b.ordem || 0)).map((etapa: any) => {
  const prazo = prazoEtapa(etapa, form.dataEntregaEstimada);
  const alerta = statusPrazo(prazo, etapa.diasEstimados, etapa.concluido);
  const dependencia = (form.etapas || []).find((item: any) => item.id === etapa.dependeDeId);
  const checklistPendente = (etapa.checklist || []).some((item: any) => !item.concluido);
  const bloqueada = !etapa.concluido && ((dependencia && !dependencia.concluido) || checklistPendente);
  return (
  <div key={etapa.id} className={`p-6 bg-white border rounded-lg transition-all ${etapa.concluido ? 'border-slate-100 opacity-60' : 'border-slate-200 shadow-sm shadow-slate-100'}`}>
  <div className="flex items-center gap-4">
  <button
  onClick={() => {
  if (bloqueada) return alert(dependencia && !dependencia.concluido ? `Conclua primeiro a etapa “${dependencia.titulo}”.` : 'Conclua todos os itens do checklist antes de finalizar esta etapa.');
  const updated = (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, concluido: !item.concluido } : item);
  setForm({ ...form, etapas: updated });
  }}
  className={`size-6 rounded-md flex items-center justify-center transition-all ${etapa.concluido ? 'bg-emerald-500' : bloqueada ? 'bg-slate-100 border-2 border-slate-300 cursor-not-allowed' : 'border-2 border-slate-200'}`}
  >
  {etapa.concluido && <CheckCircle2 size={16} className="text-white" />}
  </button>
  <div className="flex-1">
  <h4 className={`text-sm font-bold ${etapa.concluido ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{etapa.titulo}</h4>
  <p className="text-[10px] text-slate-500 font-bold">{etapa.instrucoes}</p>
  <div className="mt-2 flex flex-wrap items-center gap-2"><label className="text-[9px] font-bold text-slate-400">Depende de</label><select value={etapa.dependeDeId || ''} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, dependeDeId: e.target.value || undefined } : item) })} className="text-[10px] border border-slate-200 rounded px-2 py-1 text-slate-600 outline-none"><option value="">Nenhuma etapa</option>{(form.etapas || []).filter((item: any) => item.id !== etapa.id && (item.ordem || 0) < (etapa.ordem || 0)).map((item: any) => <option key={item.id} value={item.id}>{item.titulo}</option>)}</select>{bloqueada && <span className="text-[9px] font-bold text-amber-600">Bloqueada</span>}</div>
  {(etapa.checklist || []).length > 0 && <div className="mt-2 space-y-1">{etapa.checklist.map((item: any) => <label key={item.id} className="flex items-center gap-2 text-[9px] text-slate-500"><input type="checkbox" checked={item.concluido} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((itemEtapa: any) => itemEtapa.id === etapa.id ? { ...itemEtapa, checklist: itemEtapa.checklist.map((check: any) => check.id === item.id ? { ...check, concluido: e.target.checked } : check) } : itemEtapa) })} />{item.texto}</label>)}</div>}
  <div className="mt-2 flex items-center gap-2"><label className="text-[9px] font-bold text-slate-400">Responsável</label><select value={etapa.responsavelId || ''} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, responsavelId: e.target.value || undefined } : item) })} className="text-[10px] border border-slate-200 rounded px-2 py-1 text-slate-600 outline-none focus:border-blue-500"><option value="">Usar responsável do processo</option>{funcionarios.map((funcionario: any) => <option key={funcionario.id || funcionario.uid} value={funcionario.id || funcionario.uid}>{funcionario.nome || funcionario.email}</option>)}</select></div>
  <div className="mt-3 flex flex-wrap items-center gap-2">
  <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1"><Calendar size={12} /> Prazo: {formatProcessDate(prazo)}</span>
  {alerta && <span className={`text-[9px] font-bold px-2 py-0.5 rounded border ${alerta.className}`}>{alerta.label}</span>}
  <label className="ml-auto text-[9px] font-bold text-slate-400 flex items-center gap-2">Ajustar prazo
  <input type="date" value={etapa.dataLimite || ''} onChange={e => setForm({ ...form, etapas: (form.etapas || []).map((item: any) => item.id === etapa.id ? { ...item, dataLimite: e.target.value } : item) })} className="border border-slate-200 rounded px-2 py-1 text-[10px] text-slate-600 outline-none focus:border-blue-500" />
  </label>
  </div>
  </div>
  </div>
  </div>
  );
  })}
  
  <div className="mt-8 p-6 bg-blue-50/30 border border-blue-100 rounded-lg">
     <label className="text-xs font-bold text-slate-600 mb-2 block">Departamento do Processo</label>
     <select
       value={form.categoria}
       onChange={e => setForm({ ...form, categoria: e.target.value })}
       className="w-full p-3 bg-white border border-slate-200 rounded-md shadow-sm text-sm font-bold outline-none focus:border-blue-600 transition-all"
     >
       <option value="Geral">Geral (Global)</option>
       {departamentos.map((d: any) => (
         <option key={d.id} value={d.nome}>{d.nome}</option>
       ))}
     </select>
     <p className="text-[10px] text-slate-400 font-medium mt-2">Isso define quais gestores poderão visualizar este processo.</p>
   </div>
  </div>
  )}
  </div>

  <div className="w-full md:w-80 bg-white p-6 space-y-6 md:border-l border-slate-100 overflow-y-auto">
  <AcompanhamentoWidget
  form={form} setForm={setForm} hasAccess={hasAccessAcompanhamento}
  processoId={processo?.id} clienteNome={clienteSelecionado?.nome_empresa}
  clienteCelular={(clienteSelecionado as any)?.celular || (clienteSelecionado as any)?.telefone || (clienteSelecionado as any)?.whatsapp}
  />

  <div className="p-4 bg-white border border-slate-100 rounded-lg shadow-sm space-y-3">
  <div>
  <label className="text-[10px] font-bold text-slate-600 mb-1 block">Cliente do processo</label>
  <select value={form.clienteId || ''} onChange={e => setForm({ ...form, clienteId: e.target.value })} className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500">
  <option value="">Selecione um cliente...</option>
  {clientes.map((cliente: any) => <option key={cliente.id} value={cliente.id}>{cliente.nome_empresa || cliente.nome}</option>)}
  </select>
  {processo && processo.clienteId !== form.clienteId && <p className="mt-1 text-[9px] font-medium text-amber-600">A troca será confirmada ao salvar e registrada no histórico.</p>}
  </div>
  <div>
  <label className="text-[10px] font-bold text-slate-600 mb-1 block">Responsável do processo</label>
  <select value={form.responsavelId || ''} onChange={e => setForm({ ...form, responsavelId: e.target.value || undefined })} className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500">
  <option value="">Sem responsável definido</option>
  {funcionarios.map((funcionario: any) => <option key={funcionario.id || funcionario.uid} value={funcionario.id || funcionario.uid}>{funcionario.nome || funcionario.email}</option>)}
  </select>
  </div>
  </div>

  <div className="p-4 bg-blue-50/40 border border-blue-100 rounded-lg space-y-3">
  <div>
  <label className="text-[10px] font-bold text-blue-700 mb-1 block">Início do processo</label>
  <input type="date" value={dateOnly(form.dataInicio)} onChange={e => setForm({ ...form, dataInicio: e.target.value, etapas: programarEtapas(form.etapas || [], e.target.value) })} className="w-full bg-white border border-blue-100 rounded-md px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500" />
  </div>
  <div>
  <label className="text-[10px] font-bold text-blue-700 mb-1 block">Prazo final</label>
  <input type="date" value={dateOnly(form.dataEntregaEstimada)} onChange={e => setForm({ ...form, dataEntregaEstimada: e.target.value })} className="w-full bg-white border border-blue-100 rounded-md px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500" />
  </div>
  <p className="text-[9px] text-blue-700/80 font-medium">A previsão das etapas usa dias úteis. O prazo final limita qualquer etapa que ultrapasse essa data.</p>
  </div>

  <div className="p-4 bg-rose-50/50 border border-rose-100 rounded-lg">
  <label className="text-[10px] font-bold text-rose-500 mb-2 block">Impedimento do processo</label>
  <select
  value={form.status || 'em_andamento'}
  onChange={e => setForm({ ...form, status: e.target.value as any })}
  className="w-full bg-white border border-rose-100 rounded-md px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-rose-400"
  >
  <option value="em_andamento">Em andamento</option>
  <option value="suspenso">Impedido</option>
  </select>
  <p className="text-[10px] text-rose-500/80 font-medium mt-2">Use "Impedido" quando o processo depender de cliente, órgão ou pendência externa.</p>
  </div>

  <div className="p-4 bg-white border border-slate-100 rounded-lg shadow-sm">
  <label className="flex items-center gap-3 cursor-pointer group">
  <div className="relative flex items-center">
  <input
  type="checkbox"
  checked={form.exibirPortalCliente || false}
  onChange={e => setForm({ ...form, exibirPortalCliente: e.target.checked })}
  className="peer appearance-none size-5 border-2 border-slate-200 rounded-md checked:bg-blue-600 checked:border-blue-600 transition-all cursor-pointer"
  />
  <CheckCircle2 size={12} className="absolute left-1 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" />
  </div>
  <div className="flex-1">
  <p className="text-[10px] font-bold text-slate-900">Exibir no Portal do Cliente</p>
  <p className="text-[9px] text-slate-400 font-medium">Permite que o cliente acompanhe este processo</p>
  </div>
  </label>
  </div>

  <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg">
  <h4 className="text-[10px] font-bold text-slate-400 mb-3">Relatório Técnico</h4>
  <textarea
  value={form.parecerRelatorio} onChange={e => setForm({ ...form, parecerRelatorio: e.target.value })}
  className="w-full bg-white border border-slate-200 rounded-md p-3 text-xs font-medium min-h-[80px] outline-none"
  placeholder="Escreva o parecer final..."
  />
  <button onClick={handleGeneratePDF} className="w-full mt-3 py-2.5 bg-slate-900 text-white rounded-md text-[10px] font-bold flex items-center justify-center gap-2 transition-all active:scale-95"><FileText size={14} /> Gerar Relatório PDF</button>
  </div>

  {processo && (
  <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg">
  <h4 className="text-[10px] font-bold text-slate-500 mb-2">Histórico do processo</h4>
  <div className="space-y-2 max-h-32 overflow-y-auto">
  {((form.auditoria || []) as any[]).slice().reverse().slice(0, 6).map((registro: any) => <div key={registro.id} className="text-[9px] text-slate-500"><span className="font-bold text-slate-700">{registro.acao}</span>{registro.detalhes ? ` — ${registro.detalhes}` : ''}<br /><span className="text-slate-400">{registro.autorNome} · {formatProcessDate(registro.data)}</span></div>)}
  {!form.auditoria?.length && <p className="text-[9px] text-slate-400">O histórico passa a ser registrado nas próximas alterações.</p>}
  </div>
  </div>
  )}

  <div className="space-y-2">
  <button onClick={saveProcess} disabled={saving} className="w-full py-4 bg-blue-600 text-white rounded-md text-[10px] font-bold shadow-md shadow-blue-500/10 active:scale-95 transition-all outline-none">
  {saving ? 'Gravando...' : processo ? 'Salvar Alterações' : 'Iniciar Processo'}
  </button>
  {processo && <button onClick={() => arquivarProcesso(Boolean(processo.arquivado))} disabled={saving} className="w-full py-2.5 border border-slate-200 text-slate-600 rounded-md text-[10px] font-bold hover:bg-slate-50 transition-all">{processo.arquivado ? 'Restaurar Processo' : 'Arquivar Processo'}</button>}
  {processo && isAdminUser && <button onClick={excluirProcesso} disabled={saving} className="w-full py-2.5 border border-rose-100 text-rose-600 rounded-md text-[10px] font-bold hover:bg-rose-50 transition-all">Excluir definitivamente</button>}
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
  <div className="flex gap-6 overflow-x-auto pb-8 min-h-[600px] scrollbar-thin scrollbar-thumb-slate-200">
  {colunas.map(col => (
  <div key={col.id} className="flex-1 min-w-[300px] space-y-4">
  <div className="flex items-center justify-between px-2">
  <div className="flex items-center gap-2">
  <div className={`w-1 h-3 rounded-full ${col.id === 'concluido' ? 'bg-emerald-500' : col.id === 'suspenso' ? 'bg-rose-500' : 'bg-blue-500'}`} />
  <h4 className="text-[10px] font-bold text-slate-500">{col.label}</h4>
  </div>
  <span className="text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">{processos.filter((p: any) => p.status === col.id || (col.id === 'pendente' && !p.status)).length}</span>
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
  <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[60] flex items-center justify-center p-6">
  <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white md:rounded-lg w-full max-w-6xl h-full md:h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
  <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
  <div className="flex items-center gap-3">

  <div>
  <h3 className="text-xl font-bold text-slate-900 ">Modelos de Processos</h3>
  <p className="text-[10px] font-bold text-slate-400 ">Configure seus fluxos de trabalho e checklists padrão</p>
  </div>
  </div>
  <button onClick={onClose} className="p-3 bg-slate-50 hover:bg-slate-100 rounded-lg text-slate-400 transition-all active:scale-95"><X size={20} /></button>
  </div>
  <div className="flex-1 flex overflow-hidden">
  <div className="w-80 border-r border-slate-100 p-5 overflow-y-auto space-y-3 bg-slate-50/50">
  <button onClick={() => setSelected({})} className="w-full p-4 bg-white border border-dashed border-slate-200 rounded-lg text-[10px] font-bold text-slate-400 hover:border-blue-500 hover:text-blue-600 hover:bg-blue-50/30 transition-all mb-2 flex items-center justify-center gap-2 outline-none">
  <Plus size={14} /> Novo Modelo
  </button>
  <button 
    onClick={() => seedProcessosPadrao(effectiveId, true)} 
    className="w-full p-4 bg-emerald-50/50 border border-emerald-100 rounded-lg text-[10px] font-bold text-emerald-600 hover:bg-emerald-50 transition-all mb-4 flex items-center justify-center gap-2 outline-none"
  >
    <Zap size={14} /> Gerar Padrão
  </button>
  {templates.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)).map((t: any) => (
  <div key={t.id} className="group relative">
    <button onClick={() => setSelected(t)} className={`w-full p-4 rounded-lg text-left transition-all border ${selected?.id === t.id ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-600/20' : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'}`}>
      <div className="text-xs font-bold ">{t.titulo}</div>
      <div className={`text-[10px] mt-1 font-bold ${selected?.id === t.id ? 'text-blue-100' : 'text-slate-400'}`}>
        {t.categoria} • {t.etapasPadrao?.length || 0} Etapas
      </div>
    </button>
    {selected?.id !== t.id && (
      <button 
        onClick={(e) => { e.stopPropagation(); handleDelete(t.id); }}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 bg-rose-50 text-rose-500 rounded-lg opacity-0 group-hover:opacity-100 transition-all hover:bg-rose-600 hover:text-white shadow-sm"
      >
        <Trash2 size={14} />
      </button>
    )}
  </div>
  ))}
  </div>
  <div className="flex-1 p-0 overflow-y-auto bg-white">
  {selected ? (
  <StageConstructor template={selected} onSave={handleSave} onDelete={handleDelete} loading={loading} departamentos={departamentos} />
  ) : (
  <div className="h-full flex flex-col items-center justify-center text-slate-300">
  <Layers size={48} className="mb-4 opacity-20" />
  <p className="text-xs font-bold ">Selecione um template para editar</p>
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
  <div className="h-full flex flex-col bg-slate-50/30">
  <div className="flex-1 p-8 overflow-y-auto">
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 max-w-7xl mx-auto">
  {/* COLUNA ESQUERDA: CONFIGURAÇÕES GERAIS */}
  <div className="lg:col-span-4 space-y-6">
  <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-6">
  <div className="flex items-center gap-3 pb-4 border-b border-slate-50">

  <div>
  <h4 className="text-sm font-bold text-slate-900 ">Configurações Base</h4>
  <p className="text-[10px] font-bold text-slate-400 ">Defina o escopo do modelo</p>
  </div>
  </div>

  <div className="space-y-5">
  <div className="space-y-2">
  <label className="text-[10px] font-bold text-slate-400 ml-1">Nome do Fluxo</label>
  <input
  type="text" value={form.titulo}
  onChange={e => setForm({ ...form, titulo: e.target.value })}
  placeholder="Ex: Abertura de Empresa LTDA"
  className="w-full px-4 py-3 bg-slate-50/50 border border-slate-100 rounded-lg text-sm font-bold text-slate-700 outline-none focus:border-blue-500 focus:bg-white transition-all shadow-inner"
  />
  </div>

  <div className="space-y-2">
  <label className="text-[10px] font-bold text-slate-400 ml-1">Departamento Responsável</label>
  <select
  value={form.categoria}
  onChange={e => setForm({ ...form, categoria: e.target.value })}
  className="w-full px-4 py-3 bg-slate-50/50 border border-slate-100 rounded-lg text-sm font-bold text-slate-700 outline-none focus:border-blue-500 focus:bg-white transition-all appearance-none"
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

  <div className="space-y-2">
  <label className="text-[10px] font-bold text-slate-400 ml-1">Instruções Gerais (Descritivo)</label>
  <textarea
  value={form.descricao}
  onChange={e => setForm({ ...form, descricao: e.target.value })}
  placeholder="Descreva o objetivo deste processo para a equipe..."
  className="w-full px-4 py-3 bg-slate-50/50 border border-slate-100 rounded-lg text-sm font-medium text-slate-600 min-h-[120px] outline-none focus:border-blue-500 focus:bg-white transition-all shadow-inner"
  />
  </div>
  </div>
  </div>


  </div>

  {/* COLUNA DIREITA: CONSTRUTOR DE ETAPAS (CARDS) */}
  <div className="lg:col-span-8 space-y-6">
  <div className="flex items-center justify-between mb-2">
  <div className="flex items-center gap-3">

  <div>
  <h4 className="text-sm font-bold text-slate-900 ">Fluxograma de Etapas</h4>
  <p className="text-[10px] font-bold text-slate-400 ">Defina a ordem e o tempo de cada ação</p>
  </div>
  </div>
  <button
  onClick={addEtapa}
  className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold transition-all shadow-lg active:scale-95 outline-none"
  >
  <Plus size={14} /> Nova Etapa
  </button>
  </div>

  <Reorder.Group axis="y" values={form.etapasPadrao} onReorder={reorderEtapas} className="space-y-4">
  {form.etapasPadrao.map((etapa: any, idx: number) => (
  <Reorder.Item
  key={etapa.id || idx}
  value={etapa}
  className="group p-5 bg-white border border-slate-200 rounded-lg shadow-sm hover:border-blue-300 hover:shadow-xl hover:shadow-slate-200/40 transition-all flex items-center gap-5 cursor-grab active:cursor-grabbing relative overflow-hidden"
  >
  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-slate-100 group-hover:bg-blue-600 transition-colors" />

  <div className="text-slate-300 group-hover:text-blue-500 transition-colors">
  <GripVertical size={24} />
  </div>

  <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
  <div className="sm:col-span-8 space-y-1.5">
  <div className="flex items-center gap-3">
  <span className="text-[11px] font-bold bg-blue-50 text-blue-600 size-6 flex items-center justify-center rounded-lg border border-blue-100">{idx + 1}</span>
  <input
  type="text" value={etapa.titulo}
  onChange={e => {
  const copy = [...form.etapasPadrao];
  copy[idx].titulo = e.target.value;
  setForm({ ...form, etapasPadrao: copy });
  }}
  placeholder="Título da Etapa"
  className="flex-1 bg-transparent border-none text-sm font-bold text-slate-800 outline-none placeholder:text-slate-300 focus:text-blue-600"
  />
  </div>
  <input
  type="text" value={etapa.instrucoes}
  onChange={e => {
  const copy = [...form.etapasPadrao];
  copy[idx].instrucoes = e.target.value;
  setForm({ ...form, etapasPadrao: copy });
  }}
  placeholder="Dica ou instrução rápida para o executor..."
  className="w-full bg-transparent border-none text-[11px] font-medium text-slate-400 outline-none placeholder:text-slate-200 ml-9"
  />
  </div>

  <div className="sm:col-span-3">
  <div className="flex items-center gap-3 bg-slate-50 px-4 py-3 rounded-lg border border-slate-100 group-focus-within:border-blue-200 transition-all">
  <Timer size={14} className="text-slate-400" />
  <div className="flex-1 flex flex-col">
  <span className="text-[9px] font-semibold text-slate-400">Prazo Interno</span>
  <div className="flex items-center gap-1">
  <input
  type="number" min={0} value={etapa.diasEstimados}
  onChange={e => {
  const copy = [...form.etapasPadrao];
  copy[idx].diasEstimados = Number(e.target.value);
  setForm({ ...form, etapasPadrao: copy });
  }}
  className="w-8 bg-transparent border-none text-xs font-bold text-slate-700 outline-none"
  />
  <span className="text-[10px] font-semibold text-slate-400">Dias</span>
  </div>
  </div>
  </div>
  </div>

  <div className="sm:col-span-1 flex items-center justify-end">
  <button
  onClick={() => {
  const copy = [...form.etapasPadrao];
  copy.splice(idx, 1);
  setForm({ ...form, etapasPadrao: copy });
  }}
  className="p-2.5 text-slate-200 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
  >
  <Trash2 size={20} />
  </button>
  </div>
  </div>
  </Reorder.Item>
  ))}
  </Reorder.Group>

  {form.etapasPadrao.length === 0 && (
  <div className="py-24 bg-white border-2 border-dashed border-slate-200 rounded-lg flex flex-col items-center justify-center text-center shadow-inner">
  <div className="size-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
  <Layers size={32} className="text-slate-200" />
  </div>
  <h3 className="text-base font-bold text-slate-900 mb-2">Seu fluxo está vazio</h3>
  <p className="text-xs text-slate-400 font-medium max-w-[280px]">Comece adicionando a primeira etapa para dar vida a este modelo de processo.</p>
  <button onClick={addEtapa} className="mt-8 px-8 py-4 bg-blue-600 text-white rounded-lg font-semibold text-xs hover:bg-blue-700 transition-all shadow-lg active:scale-95">+ Adicionar Primeira Etapa</button>
  </div>
  )}
  </div>
  </div>
  </div>

  {/* Footer com Meta Total e Ações */}
  <div className="px-10 py-6 border-t border-slate-200 bg-white flex flex-col sm:flex-row items-center justify-between gap-6 shrink-0 shadow-[0_-4px_20px_rgba(0,0,0,0.03)] selection:bg-blue-100">
  <div className="flex items-center gap-5">

  <div>
  <span className="text-[10px] font-semibold text-slate-400 block leading-none mb-1">Prazo Total Acumulado</span>
  <span className="text-xl font-bold text-slate-900 ">{metaTotal} <span className="text-xs font-semibold text-slate-400 ml-1">Dias Úteis para Entrega</span></span>
  </div>
  </div>

  <div className="flex items-center gap-3">
  {template.id && (
    <button 
      onClick={() => onDelete(template.id)} 
      disabled={loading}
      className="px-6 py-4 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-lg text-[11px] font-bold transition-all flex items-center gap-2 active:scale-95"
    >
      <Trash2 size={16} />
      Excluir Modelo
    </button>
  )}
  <button onClick={() => onSave(form)} disabled={loading || !form.titulo} className="px-12 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-semibold active:scale-95 transition-all shadow-xl shadow-blue-200 disabled:opacity-50 flex items-center gap-3">
  <Save size={16} />
  {loading ? 'Salvando Alterações...' : 'Confirmar e Publicar Modelo'}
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
  <div onClick={onEdit} className="bg-white p-5 rounded-lg border border-slate-200 hover:border-blue-300 transition-all cursor-pointer group flex items-center gap-6">
  <div className="size-12 bg-slate-50 border border-slate-100 rounded-md flex items-center justify-center text-slate-400 shrink-0 group-hover:text-blue-600 transition-all"><Layers size={22} /></div>
  <div className="flex-1">
  <h4 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{processo.titulo}</h4>
  <div className="flex items-center gap-2 mt-0.5">
  <p className="text-[10px] font-semibold text-slate-500">{cliente?.nome_empresa || 'Cliente'}</p>
  {processo.categoria && processo.categoria !== 'Geral' && (
  <>
  <span className="text-slate-200">•</span>
  <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100 uppercase tracking-tighter">
  {processo.categoria}
  </span>
  </>
  )}
  </div>
  {prazo && <div className="flex items-center gap-2 mt-2"><span className="text-[10px] font-bold text-slate-500 flex items-center gap-1"><Calendar size={12} /> Prazo final: {formatProcessDate(prazo)}</span>{alerta && <span className={`text-[9px] font-bold px-2 py-0.5 rounded border ${alerta.className}`}>{alerta.label}</span>}</div>}
  </div>
  <div className="text-right flex flex-col items-end gap-1.5 min-w-[120px]">
  <span className="text-[10px] font-bold text-slate-400">{Math.round(prog)}%</span>
  <div className="h-1.5 w-full bg-slate-50 rounded-full overflow-hidden"><div className="h-full bg-blue-600 rounded-full" style={{ width: `${prog}%` }} /></div>
  </div>
  </div>
  );
}
