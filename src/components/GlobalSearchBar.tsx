import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowRight,
  Building2,
  Calculator,
  CalendarClock,
  Clock,
  FileText,
  Layers,
  ListChecks,
  Plus,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { POPOVER_MOTION } from '../utils/motion';
import { db } from '../services/firebase';
import type { Cliente, Obrigacao, Page, Processo, TarefaEscritorio } from '../types';

export interface GlobalSearchBarProps {
  officeId: string;
  obrigacoes?: Obrigacao[];
  onNavigate: (page: Page, data?: any) => void;
}

type SearchCategory = 'todos' | 'clientes' | 'obrigacoes' | 'processos' | 'tarefas' | 'modulos';

interface SearchEntry {
  id: string;
  category: Exclude<SearchCategory, 'todos'>;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'blue' | 'green' | 'amber' | 'red' | 'neutral';
  searchText: string;
  digitsText?: string;
  page: Page;
  navData?: any;
  scoreBoost?: number;
  icon: 'cliente' | 'obrigacao' | 'processo' | 'tarefa' | 'modulo' | 'calculadora' | 'ferramenta' | 'acao';
}

const RECENT_KEY = 'calc_global_search_recent_v1';

interface RecentItem {
  id: string;
  title: string;
  subtitle?: string;
  page: Page;
  navData?: any;
  icon: SearchEntry['icon'];
}

function normalizeText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function onlyDigits(value: string): string {
  return (value || '').replace(/\D/g, '');
}

function formatDateBr(iso?: string): string {
  if (!iso) return '';
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function formatCompetencia(comp?: string): string {
  if (!comp) return '';
  const match = String(comp).match(/^(\d{4})-(\d{2})/);
  return match ? `${match[2]}/${match[1]}` : comp;
}

const STATIC_ENTRIES: Omit<SearchEntry, 'searchText'>[] = [
  // Ações rápidas
  { id: 'act-novo-cliente', category: 'modulos', title: 'Novo cliente', subtitle: 'Cadastrar empresa ou pessoa física', badge: 'Ação', badgeTone: 'blue', page: 'clientes', navData: { action: 'new' }, icon: 'acao', scoreBoost: 12 },
  { id: 'act-novo-processo', category: 'modulos', title: 'Novo processo', subtitle: 'Iniciar fluxo de etapas', badge: 'Ação', badgeTone: 'blue', page: 'processos', navData: { action: 'new' }, icon: 'acao', scoreBoost: 12 },
  { id: 'act-robo-guias', category: 'modulos', title: 'Robô de Guias e Recibos', subtitle: 'Importação automática de PDFs em lote', badge: 'Obrigações', badgeTone: 'blue', page: 'obrigacoes', navData: { view: 'robo' }, icon: 'acao', scoreBoost: 12 },

  // Módulos principais
  { id: 'mod-dashboard', category: 'modulos', title: 'Painel de Controle', subtitle: 'Resumo operacional, KPIs e calendário', page: 'dashboard', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-central', category: 'modulos', title: 'Central de Trabalho', subtitle: 'Agenda unificada de obrigações, processos e tarefas', page: 'central-trabalho', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-obrigacoes', category: 'modulos', title: 'Obrigações', subtitle: 'Painel, robô de guias e configurações', page: 'obrigacoes', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-processos', category: 'modulos', title: 'Processos', subtitle: 'Fluxo de processos, legalização e modelos', page: 'processos', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-tarefas', category: 'modulos', title: 'Tarefas do Escritório', subtitle: 'Demandas internas e por carteira', page: 'tarefas-escritorio', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-solicitacoes', category: 'modulos', title: 'Solicitações de Documentos', subtitle: 'Pedidos enviados ao Portal do Cliente', page: 'solicitacoes-documentos', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-clientes', category: 'modulos', title: 'Clientes', subtitle: 'Carteira de empresas, contatos, GED e portal', page: 'clientes', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-monitor', category: 'modulos', title: 'Monitor Fiscal', subtitle: 'Consulta de CNPJ, Simples Nacional e MEI', page: 'monitor-fiscal', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-auditoria-al', category: 'modulos', title: 'Auditoria Tributária — Alagoas', subtitle: 'Conferência XML NF-e, ICMS-ST, Antecipado e DIFAL', page: 'auditoria-icms-st-al', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-financeiro', category: 'modulos', title: 'Financeiro', subtitle: 'Contas, fluxo de caixa, receitas, despesas e DRE', page: 'financeiro', icon: 'modulo', scoreBoost: 10 },
  { id: 'mod-utilitarios', category: 'modulos', title: 'Utilitários de Escritório', subtitle: 'Juntar/dividir PDF, leitor XML NF-e, validadores', page: 'ferramentas-pdf', icon: 'ferramenta', scoreBoost: 10 },
  { id: 'mod-equipe', category: 'modulos', title: 'Escritório — Equipe', subtitle: 'Colaboradores, cargos e permissões', page: 'equipe', icon: 'modulo', scoreBoost: 8 },
  { id: 'mod-departamentos', category: 'modulos', title: 'Escritório — Departamentos', subtitle: 'Setores Fiscal, Contábil, Pessoal e Societário', page: 'departamentos', icon: 'modulo', scoreBoost: 8 },
  { id: 'mod-perfil', category: 'modulos', title: 'Escritório — Perfil', subtitle: 'Logo, dados institucionais e conta', page: 'profile', icon: 'modulo', scoreBoost: 8 },
  { id: 'mod-assinatura', category: 'modulos', title: 'Minha Assinatura', subtitle: 'Plano ativo, limites e cobrança', page: 'minha-assinatura', icon: 'modulo', scoreBoost: 6 },
  { id: 'mod-ajuda', category: 'modulos', title: 'Central de Ajuda', subtitle: 'Perguntas frequentes e suporte', page: 'central-ajuda', icon: 'modulo', scoreBoost: 6 },
  { id: 'mod-guias', category: 'modulos', title: 'Guias e Manuais', subtitle: 'Tutoriais passo a passo do sistema', page: 'guias-manuais', icon: 'modulo', scoreBoost: 6 },
  { id: 'mod-juridica', category: 'modulos', title: 'Base Jurídica', subtitle: 'Normas, leis e fundamentação legal', page: 'base-juridica', icon: 'modulo', scoreBoost: 6 },
  { id: 'mod-reports', category: 'modulos', title: 'Central de Relatórios', subtitle: 'Histórico de memórias de cálculo salvas', page: 'reports', icon: 'modulo', scoreBoost: 8 },

  // Calculadoras Fiscais
  { id: 'calc-simples', category: 'modulos', title: 'Simples Nacional', subtitle: 'Calculadora Fiscal · Anexos I a V e Fator R', badge: 'Fiscal', badgeTone: 'green', page: 'simples-nacional', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-simples-presumido', category: 'modulos', title: 'Simples Nacional vs. Lucro Presumido', subtitle: 'Comparativo tributário de regimes', badge: 'Fiscal', badgeTone: 'green', page: 'simples-vs-presumido', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-presumido', category: 'modulos', title: 'Lucro Presumido', subtitle: 'Calculadora Fiscal · IRPJ, CSLL, PIS e COFINS', badge: 'Fiscal', badgeTone: 'green', page: 'lucro-presumido', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-real', category: 'modulos', title: 'Lucro Real Trimestral', subtitle: 'Calculadora Fiscal · Apuração real', badge: 'Fiscal', badgeTone: 'green', page: 'lucro-real-trimestral', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-icms-st', category: 'modulos', title: 'ICMS-ST (Substituição Tributária)', subtitle: 'Calculadora Fiscal · MVA e alíquotas', badge: 'Fiscal', badgeTone: 'green', page: 'icms-st', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-icms-ant', category: 'modulos', title: 'ICMS Antecipado', subtitle: 'Calculadora Fiscal · Entradas interestaduais', badge: 'Fiscal', badgeTone: 'green', page: 'icms-antecipado', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-difal', category: 'modulos', title: 'DIFAL (Diferencial de Alíquota)', subtitle: 'Calculadora Fiscal · Base única e dupla', badge: 'Fiscal', badgeTone: 'green', page: 'difal', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-iss', category: 'modulos', title: 'ISS (Imposto Sobre Serviços)', subtitle: 'Calculadora Fiscal · Serviços municipais', badge: 'Fiscal', badgeTone: 'green', page: 'iss', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-icms-al', category: 'modulos', title: 'ICMS Normal — Alagoas', subtitle: 'Calculadora Fiscal · Operações internas AL', badge: 'Fiscal', badgeTone: 'green', page: 'icms-normal-al', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-plan-anual', category: 'modulos', title: 'Planejamento Tributário Anual', subtitle: 'Simulador comparativo anual', badge: 'Fiscal', badgeTone: 'green', page: 'planejamento-anual', icon: 'calculadora', scoreBoost: 7 },

  // Calculadoras DP / Pessoal
  { id: 'calc-rescisao', category: 'modulos', title: 'Rescisão Trabalhista', subtitle: 'Calculadora DP · Verbas CLT e multa FGTS', badge: 'DP', badgeTone: 'amber', page: 'rescisao', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-ferias', category: 'modulos', title: 'Férias & Abono Pecuniário', subtitle: 'Calculadora DP · 1/3 constitucional e descontos', badge: 'DP', badgeTone: 'amber', page: 'ferias-abono', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-salario', category: 'modulos', title: 'Salário Líquido', subtitle: 'Calculadora DP · INSS e IRRF', badge: 'DP', badgeTone: 'amber', page: 'salario-liquido', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-irrf', category: 'modulos', title: 'IRRF Mensal', subtitle: 'Calculadora DP · Imposto de Renda Retido', badge: 'DP', badgeTone: 'amber', page: 'irrf-mensal', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-irpf', category: 'modulos', title: 'IRPF (Pessoa Física)', subtitle: 'Calculadora DP · Ajuste anual', badge: 'DP', badgeTone: 'amber', page: 'irpf', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-custo-func', category: 'modulos', title: 'Custo de Funcionário', subtitle: 'Calculadora DP · Encargos trabalhistas', badge: 'DP', badgeTone: 'amber', page: 'custo-funcionario', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-fgts', category: 'modulos', title: 'FGTS', subtitle: 'Calculadora DP · Depósito e multa rescisória', badge: 'DP', badgeTone: 'amber', page: 'fgts', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-provisao', category: 'modulos', title: 'Provisão Mensal (13º e Férias)', subtitle: 'Calculadora DP · Encargos mensais', badge: 'DP', badgeTone: 'amber', page: 'provisao-mensal', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-hora', category: 'modulos', title: 'Hora Trabalhada / Extra', subtitle: 'Calculadora DP · Adicional e DSR', badge: 'DP', badgeTone: 'amber', page: 'hora-trabalhada', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-estabilidade', category: 'modulos', title: 'Estabilidade Provisória', subtitle: 'Calculadora DP · Cálculo de indenização', badge: 'DP', badgeTone: 'amber', page: 'estabilidade-provisoria', icon: 'calculadora', scoreBoost: 6 },

  // Calculadoras Gestão
  { id: 'calc-dre', category: 'modulos', title: 'DRE Gerencial', subtitle: 'Calculadora de Gestão · Lucratividade e margens', badge: 'Gestão', badgeTone: 'neutral', page: 'dre-gerencial', icon: 'calculadora', scoreBoost: 8 },
  { id: 'calc-markup', category: 'modulos', title: 'Markup / Precificação', subtitle: 'Calculadora de Gestão · Formação de preço', badge: 'Gestão', badgeTone: 'neutral', page: 'markup', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-breakeven', category: 'modulos', title: 'Ponto de Equilíbrio', subtitle: 'Calculadora de Gestão · Break-even', badge: 'Gestão', badgeTone: 'neutral', page: 'break-even', icon: 'calculadora', scoreBoost: 7 },
  { id: 'calc-giro', category: 'modulos', title: 'Capital de Giro', subtitle: 'Calculadora de Gestão · NCG', badge: 'Gestão', badgeTone: 'neutral', page: 'capital-giro', icon: 'calculadora', scoreBoost: 6 },
  { id: 'calc-ciclo', category: 'modulos', title: 'Ciclo Financeiro', subtitle: 'Calculadora de Gestão · PMR, PME e PMP', badge: 'Gestão', badgeTone: 'neutral', page: 'ciclo-financeiro', icon: 'calculadora', scoreBoost: 6 },
  { id: 'calc-depreciacao', category: 'modulos', title: 'Depreciação de Ativos', subtitle: 'Calculadora de Gestão · Vida útil e taxa', badge: 'Gestão', badgeTone: 'neutral', page: 'depreciacao', icon: 'calculadora', scoreBoost: 6 },
];

const STATIC_KEYWORDS: Record<string, string> = {
  'act-robo-guias': 'robo pdf guias recibos lote importar certidao das darf fgts dctfweb pgdas',
  'mod-dashboard': 'inicio painel home indicadores calendario vencimentos',
  'mod-central': 'agenda fila trabalho prazos vencimentos hoje atrasados',
  'mod-obrigacoes': 'impostos guias certidoes matriz modelos vinculos vencimentos competencia',
  'mod-processos': 'legalizacao abertura alteracao baixa encerramento checklist etapas',
  'mod-tarefas': 'demandas tarefas equipe internas escritorio',
  'mod-solicitacoes': 'pedir documentos cliente portal upload pendencias',
  'mod-clientes': 'empresas cnpj cpf cadastro carteira crm ged documentos',
  'mod-monitor': 'regularidade situacao cadastral receita simples nacional mei cnpj',
  'mod-auditoria-al': 'sefaz alagoas xml nfe icms st antecipado difal fecoep mva',
  'mod-financeiro': 'caixa contas pagar receber saldo receitas despesas dre',
  'mod-utilitarios': 'pdf juntar dividir comprimir converter xml nfe csv excel validador cpf cnpj',
  'calc-simples': 'das fator r anexo i ii iii iv v receita bruta rbt12',
  'calc-rescisao': 'demissao aviso previo fgts multa 40 clt trct',
  'calc-ferias': 'abono pecuniario um terco 1/3 descanso',
};

const CATEGORY_LABELS: Record<Exclude<SearchCategory, 'todos'>, string> = {
  clientes: 'Clientes',
  obrigacoes: 'Obrigações',
  processos: 'Processos',
  tarefas: 'Tarefas',
  modulos: 'Módulos e Calculadoras',
};

const TONE_CLASSES: Record<NonNullable<SearchEntry['badgeTone']>, string> = {
  blue: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]',
  green: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]',
  amber: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]',
  red: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]',
  neutral: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]',
};

function EntryIcon({ type }: { type: SearchEntry['icon'] }) {
  const map = {
    cliente: { Icon: Building2, cls: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' },
    obrigacao: { Icon: CalendarClock, cls: 'bg-[#FEF7E0] text-[#B06000]' },
    processo: { Icon: Layers, cls: 'bg-violet-100 text-violet-700' },
    tarefa: { Icon: ListChecks, cls: 'bg-sky-100 text-sky-700' },
    calculadora: { Icon: Calculator, cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]' },
    ferramenta: { Icon: Wrench, cls: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]' },
    acao: { Icon: Plus, cls: 'bg-[var(--m3-primary)] text-white' },
    modulo: { Icon: FileText, cls: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]' },
  };
  const { Icon, cls } = map[type];
  return (
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${cls}`}>
      <Icon size={15} />
    </span>
  );
}

export default function GlobalSearchBar({ officeId, obrigacoes: obrigacoesProp, onNavigate }: GlobalSearchBarProps) {
  const [queryText, setQueryText] = useState('');
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [category, setCategory] = useState<SearchCategory>('todos');
  const [activeIndex, setActiveIndex] = useState(0);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [obrigacoesLive, setObrigacoesLive] = useState<Obrigacao[]>([]);
  const [processos, setProcessos] = useState<Processo[]>([]);
  const [tarefas, setTarefas] = useState<TarefaEscritorio[]>([]);
  const [recentes, setRecentes] = useState<RecentItem[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      return raw ? JSON.parse(raw).slice(0, 4) : [];
    } catch {
      return [];
    }
  });

  const obrigacoes = obrigacoesLive.length > 0 ? obrigacoesLive : (obrigacoesProp || []);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Atalho Ctrl+K / Cmd+K
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (window.innerWidth < 768) {
          setMobileOpen(true);
          window.setTimeout(() => mobileInputRef.current?.focus(), 40);
        } else {
          setOpen(true);
          inputRef.current?.focus();
          inputRef.current?.select();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Fechar ao clicar fora
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Listeners leves em tempo real para indexar clientes, obrigações, processos e tarefas
  useEffect(() => {
    if (!officeId) return;
    const unsubs = [
      onSnapshot(query(collection(db, 'clientes'), where('userId', '==', officeId)), snap => {
        setClientes(snap.docs.map(d => ({ id: d.id, ...d.data() } as Cliente)));
      }, () => {}),
      onSnapshot(query(collection(db, 'obrigacoes'), where('userId', '==', officeId)), snap => {
        setObrigacoesLive(snap.docs.map(d => ({ id: d.id, ...d.data() } as Obrigacao)));
      }, () => {}),
      onSnapshot(query(collection(db, 'processos'), where('userId', '==', officeId)), snap => {
        setProcessos(snap.docs.map(d => ({ id: d.id, ...d.data() } as Processo)));
      }, () => {}),
      onSnapshot(query(collection(db, 'tarefas_escritorio'), where('userId', '==', officeId)), snap => {
        setTarefas(snap.docs.map(d => ({ id: d.id, ...d.data() } as TarefaEscritorio)));
      }, () => {}),
    ];
    return () => unsubs.forEach(u => u());
  }, [officeId]);

  const clientesById = useMemo(
    () => new Map(clientes.map(c => [c.id, c])),
    [clientes],
  );

  // Índice unificado
  const allEntries = useMemo<SearchEntry[]>(() => {
    const todayIso = new Date().toLocaleDateString('en-CA');

    const staticList: SearchEntry[] = STATIC_ENTRIES.map(item => ({
      ...item,
      searchText: normalizeText(`${item.title} ${item.subtitle || ''} ${STATIC_KEYWORDS[item.id] || ''}`),
    }));

    const clienteList: SearchEntry[] = clientes.map(c => {
      const docNum = c.cnpj || c.cpf || '';
      const isInativo = c.status === 'inativo';
      return {
        id: `cli-${c.id}`,
        category: 'clientes',
        title: c.nome_empresa || 'Cliente sem nome',
        subtitle: [docNum, c.regime_tributario].filter(Boolean).join(' · '),
        badge: isInativo ? 'Inativo' : 'Cliente',
        badgeTone: isInativo ? 'neutral' : 'blue',
        searchText: normalizeText(`${c.nome_empresa} ${docNum} ${c.email || ''} ${c.regime_tributario || ''} ${c.atividade || ''}`),
        digitsText: onlyDigits(docNum),
        page: 'clientes',
        navData: { clienteId: c.id },
        scoreBoost: isInativo ? 2 : 16,
        icon: 'cliente',
      };
    });

    const obrigacaoList: SearchEntry[] = obrigacoes.map(o => {
      const clienteNome = clientesById.get(o.clienteId)?.nome_empresa || '';
      const comp = formatCompetencia(o.mesCompetencia || o.competencia);
      const venc = formatDateBr(o.dataVencimento);
      const concluida = o.status === 'concluido';
      const atrasada = !concluida && Boolean(o.dataVencimento && o.dataVencimento < todayIso);
      const badge = concluida
        ? 'Concluída'
        : atrasada
          ? 'Atrasada'
          : o.status === 'aguardando_cliente'
            ? 'Aguardando'
            : 'Pendente';
      const badgeTone: SearchEntry['badgeTone'] = concluida ? 'green' : atrasada ? 'red' : 'amber';
      return {
        id: `obr-${o.id}`,
        category: 'obrigacoes',
        title: o.titulo || 'Obrigação',
        subtitle: [clienteNome, comp ? `Comp. ${comp}` : '', venc ? `Venc. ${venc}` : ''].filter(Boolean).join(' · '),
        badge,
        badgeTone,
        searchText: normalizeText(`${o.titulo} ${o.apelido || ''} ${clienteNome} ${comp} ${o.mesCompetencia || ''} ${o.idProtocolo || ''} ${o.departamentoPrincipal || ''} ${o.responsavelNome || ''} ${badge}`),
        digitsText: onlyDigits(`${o.idProtocolo || ''} ${clientesById.get(o.clienteId)?.cnpj || ''}`),
        page: 'obrigacoes',
        navData: { obrigacaoId: o.id, selectedObrigacao: o },
        scoreBoost: atrasada ? 11 : concluida ? 4 : 9,
        icon: 'obrigacao',
      };
    });

    const processoList: SearchEntry[] = processos
      .filter(p => !p.arquivado)
      .map(p => {
        const clienteNome = p.clienteId ? clientesById.get(p.clienteId)?.nome_empresa || '' : '';
        const total = p.etapas?.length || 0;
        const done = p.etapas?.filter(e => e.concluido).length || 0;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const concluido = p.status === 'concluido' || (total > 0 && done === total);
        return {
          id: `proc-${p.id}`,
          category: 'processos',
          title: p.titulo || 'Processo',
          subtitle: [clienteNome, p.categoria].filter(Boolean).join(' · '),
          badge: concluido ? 'Concluído' : `${pct}%`,
          badgeTone: concluido ? 'green' : 'blue',
          searchText: normalizeText(`${p.titulo} ${clienteNome} ${p.categoria || ''} processo`),
          page: 'processos',
          navData: { processoId: p.id },
          scoreBoost: concluido ? 4 : 10,
          icon: 'processo',
        };
      });

    const tarefaList: SearchEntry[] = tarefas.map(t => {
      const prazo = formatDateBr(t.prazo);
      const concluida = t.status === 'concluido';
      return {
        id: `tar-${t.id}`,
        category: 'tarefas',
        title: t.titulo || 'Tarefa',
        subtitle: [t.departamentoNome, t.responsavelNome, prazo ? `Prazo ${prazo}` : ''].filter(Boolean).join(' · '),
        badge: concluida ? 'Concluída' : 'Tarefa',
        badgeTone: concluida ? 'green' : 'neutral',
        searchText: normalizeText(`${t.titulo} ${t.departamentoNome || ''} ${t.responsavelNome || ''} tarefa`),
        page: 'tarefas-escritorio',
        navData: { tarefaId: t.id },
        scoreBoost: concluida ? 3 : 8,
        icon: 'tarefa',
      };
    });

    return [...clienteList, ...obrigacaoList, ...processoList, ...tarefaList, ...staticList];
  }, [clientes, clientesById, obrigacoes, processos, tarefas]);

  // Busca com ranking multi-termo + acento-insensível + dígitos CNPJ/CPF
  const { groupedResults, flatResults, countsByCategory } = useMemo(() => {
    const normQuery = normalizeText(queryText);
    const digitsQuery = onlyDigits(queryText);
    const tokens = normQuery.split(/\s+/).filter(Boolean);

    if (tokens.length === 0) {
      const quick = allEntries.filter(e =>
        ['act-novo-cliente', 'act-novo-processo', 'act-robo-guias', 'mod-obrigacoes', 'mod-clientes', 'mod-monitor'].includes(e.id),
      );
      return {
        groupedResults: [{ category: 'modulos' as const, label: 'Acesso rápido', items: quick }],
        flatResults: quick,
        countsByCategory: { todos: quick.length, clientes: 0, obrigacoes: 0, processos: 0, tarefas: 0, modulos: quick.length },
      };
    }

    const scored: { entry: SearchEntry; score: number }[] = [];
    const counts: Record<SearchCategory, number> = {
      todos: 0,
      clientes: 0,
      obrigacoes: 0,
      processos: 0,
      tarefas: 0,
      modulos: 0,
    };

    for (const entry of allEntries) {
      const matchesTokens = tokens.every(tok => {
        if (entry.searchText.includes(tok)) return true;
        const tokDigits = onlyDigits(tok);
        if (tokDigits.length >= 3 && entry.digitsText && entry.digitsText.includes(tokDigits)) return true;
        return false;
      });
      if (!matchesTokens) continue;

      counts.todos += 1;
      counts[entry.category] += 1;

      if (category !== 'todos' && entry.category !== category) continue;

      const normTitle = normalizeText(entry.title);
      let score = entry.scoreBoost || 0;
      if (normTitle === normQuery) score += 100;
      else if (normTitle.startsWith(normQuery)) score += 60;
      else if (normTitle.includes(normQuery)) score += 35;
      else if (tokens.every(tok => normTitle.includes(tok))) score += 25;
      if (digitsQuery.length >= 4 && entry.digitsText?.includes(digitsQuery)) score += 50;

      scored.push({ entry, score });
    }

    scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));

    const order: Exclude<SearchCategory, 'todos'>[] = ['clientes', 'obrigacoes', 'processos', 'tarefas', 'modulos'];
    const maxPerGroup = category === 'todos' ? 5 : 15;
    const groups: { category: Exclude<SearchCategory, 'todos'>; label: string; items: SearchEntry[] }[] = [];

    for (const cat of order) {
      const items = scored.filter(s => s.entry.category === cat).slice(0, maxPerGroup).map(s => s.entry);
      if (items.length > 0) {
        groups.push({ category: cat, label: CATEGORY_LABELS[cat], items });
      }
    }

    const flat = groups.flatMap(g => g.items);
    return { groupedResults: groups, flatResults: flat, countsByCategory: counts };
  }, [allEntries, category, queryText]);

  // Reset activeIndex quando muda a lista
  useEffect(() => {
    setActiveIndex(0);
  }, [queryText, category, open, mobileOpen]);

  // Garante item ativo visível no scroll
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-search-idx="${activeIndex}"]`);
    if (el && typeof (el as HTMLElement).scrollIntoView === 'function') {
      (el as HTMLElement).scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const salvarRecente = (item: RecentItem) => {
    setRecentes(prev => {
      const next = [item, ...prev.filter(r => r.id !== item.id)].slice(0, 4);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignora quota/privado
      }
      return next;
    });
  };

  const selectEntry = (entry: Pick<SearchEntry, 'id' | 'title' | 'subtitle' | 'page' | 'navData' | 'icon'>) => {
    salvarRecente({
      id: entry.id,
      title: entry.title,
      subtitle: entry.subtitle,
      page: entry.page,
      navData: entry.navData,
      icon: entry.icon,
    });
    setQueryText('');
    setCategory('todos');
    setOpen(false);
    setMobileOpen(false);
    inputRef.current?.blur();
    onNavigate(entry.page, entry.navData);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatResults.length > 0) setActiveIndex(i => (i + 1) % flatResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatResults.length > 0) setActiveIndex(i => (i - 1 + flatResults.length) % flatResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatResults[activeIndex] || flatResults[0];
      if (target) selectEntry(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (queryText) {
        setQueryText('');
      } else {
        setOpen(false);
        setMobileOpen(false);
        inputRef.current?.blur();
      }
    }
  };

  const hasQuery = queryText.trim().length > 0;
  let runningIdx = 0;

  const renderDropdownContent = () => (
    <>
      {/* Filtros por categoria quando há termo digitado */}
      {hasQuery && countsByCategory.todos > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#eef2f6] px-3.5 py-2.5">
          {([
            { id: 'todos', label: 'Todos', count: countsByCategory.todos },
            { id: 'clientes', label: 'Clientes', count: countsByCategory.clientes },
            { id: 'obrigacoes', label: 'Obrigações', count: countsByCategory.obrigacoes },
            { id: 'processos', label: 'Processos', count: countsByCategory.processos },
            { id: 'tarefas', label: 'Tarefas', count: countsByCategory.tarefas },
            { id: 'modulos', label: 'Módulos', count: countsByCategory.modulos },
          ] as { id: SearchCategory; label: string; count: number }[])
            .filter(tab => tab.id === 'todos' || tab.count > 0)
            .map(tab => (
              <button
                key={tab.id}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => setCategory(tab.id)}
                className={`m3-pill !py-1 !px-3 text-[11px] tabular-nums ${category === tab.id ? 'm3-pill-active' : ''}`}
              >
                {tab.label}
                <span className="opacity-70">{tab.count}</span>
              </button>
            ))}
        </div>
      )}

      {/* Resultados / Recentes */}
      <div ref={listRef} className="max-h-[min(65vh,460px)] overflow-y-auto py-2 custom-scrollbar">
        {!hasQuery && recentes.length > 0 && (
          <div className="mb-2">
            <div className="flex items-center justify-between px-4 py-1.5">
              <span className="text-[11px] font-semibold text-[#747775]">Recentes</span>
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  setRecentes([]);
                  try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ }
                }}
                className="text-[11px] font-medium text-[#747775] hover:text-[var(--m3-primary)]"
              >
                Limpar
              </button>
            </div>
            {recentes.map(item => (
              <button
                key={`rec-${item.id}`}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => selectEntry(item)}
                className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[var(--m3-surface-low)]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[#747775]">
                  <Clock size={13} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-[var(--m3-on-surface)]">{item.title}</p>
                  {item.subtitle && <p className="truncate text-[11px] text-[#747775]">{item.subtitle}</p>}
                </div>
                <ArrowRight size={14} className="shrink-0 text-[#9aa0a6]" />
              </button>
            ))}
            <div className="mx-4 my-1.5 border-t border-[#eef2f6]" />
          </div>
        )}

        {flatResults.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[#747775]">
              <Search size={18} />
            </div>
            <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhum resultado para “{queryText}”</p>
            <p className="mt-1 text-xs text-[#747775]">
              Tente buscar pelo nome da empresa, CNPJ, nome da obrigação, competência ou calculadora.
            </p>
          </div>
        ) : (
          groupedResults.map((group, gIdx) => (
            <div key={group.category} className={gIdx > 0 ? 'mt-1.5 pt-1.5 border-t border-[#f1f5f9]' : ''}>
              <p className="px-4 py-1 text-[11px] font-semibold text-[#747775]">{group.label}</p>
              {group.items.map(item => {
                const idx = runningIdx++;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-search-idx={idx}
                    onMouseDown={e => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectEntry(item)}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                      isActive
                        ? 'bg-[var(--m3-primary-container)]/45 text-[var(--m3-on-surface)]'
                        : 'hover:bg-[var(--m3-surface-low)] text-[var(--m3-on-surface)]'
                    }`}
                  >
                    <EntryIcon type={item.icon} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold leading-snug">{item.title}</p>
                      {item.subtitle && (
                        <p className="truncate text-[11.5px] text-[#747775] tabular-nums mt-0.5">{item.subtitle}</p>
                      )}
                    </div>
                    {item.badge && (
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${TONE_CLASSES[item.badgeTone || 'neutral']}`}>
                        {item.badge}
                      </span>
                    )}
                    <ArrowRight size={14} className={`shrink-0 transition-transform ${isActive ? 'text-[var(--m3-primary)] translate-x-0.5' : 'text-[#9aa0a6]'}`} />
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Rodapé de atalhos */}
      <div className="flex items-center justify-between border-t border-[#eef2f6] bg-[var(--m3-surface)] px-4 py-2 text-[11px] text-[#747775]">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles size={12} className="text-[var(--m3-primary)]" />
          Busca em clientes, obrigações, processos, tarefas e calculadoras
        </span>
        <span className="hidden sm:inline tabular-nums">↑↓ navegar · Enter abrir · Esc fechar</span>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop: Barra em pílula Liquid Glass */}
      <div ref={containerRef} className="hidden md:flex flex-1 max-w-xl relative">
        <div className="relative w-full group">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 z-10">
            <Search size={16} className="text-[#747775] group-focus-within:text-[var(--m3-primary)] transition-colors" />
          </div>
          <input
            ref={inputRef}
            type="text"
            placeholder="Pesquisar cliente, CNPJ, obrigação, processo ou calculadora..."
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              if (!open) setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            className="m3-input-pill m3-glass-pill w-full pl-11 pr-16 focus:bg-white/95"
          />
          {queryText ? (
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                setQueryText('');
                setCategory('todos');
                inputRef.current?.focus();
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-[#747775] hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)] transition-colors"
              aria-label="Limpar busca"
            >
              <X size={14} />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full bg-[var(--m3-surface-low)]/90 px-2 py-0.5 text-[10.5px] font-medium text-[#5F6368]">
              Ctrl K
            </kbd>
          )}
        </div>

        <AnimatePresence>
          {open && (
            <motion.div
              {...POPOVER_MOTION}
              className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl m3-glass-popover"
            >
              {renderDropdownContent()}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile: Botão circular + modal de busca Liquid Glass */}
      <button
        type="button"
        onClick={() => {
          setMobileOpen(true);
          window.setTimeout(() => mobileInputRef.current?.focus(), 40);
        }}
        className="md:hidden flex h-9 w-9 items-center justify-center rounded-full m3-glass-pill text-[var(--m3-on-surface-variant)] active:scale-95 transition-all"
        aria-label="Pesquisar"
      >
        <Search size={17} />
      </button>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[100] bg-slate-900/35 backdrop-blur-sm p-3 pt-16 md:hidden"
            onClick={e => e.target === e.currentTarget && setMobileOpen(false)}
          >
            <motion.div
              {...POPOVER_MOTION}
              className="mx-auto max-w-lg overflow-hidden rounded-3xl m3-glass-popover"
            >
              <div className="flex items-center gap-2 border-b border-[#eef2f6]/80 px-4 py-3">
                <Search size={17} className="shrink-0 text-[var(--m3-primary)]" />
                <input
                  ref={mobileInputRef}
                  type="text"
                  placeholder="Pesquisar cliente, CNPJ, obrigação..."
                  value={queryText}
                  onChange={e => setQueryText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="flex-1 bg-transparent text-sm text-[var(--m3-on-surface)] placeholder:text-[#747775] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#747775] hover:bg-[var(--m3-surface-low)]"
                  aria-label="Fechar busca"
                >
                  <X size={17} />
                </button>
              </div>
              {renderDropdownContent()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
