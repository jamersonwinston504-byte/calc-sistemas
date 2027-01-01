import React, { useState, useEffect, useMemo, useCallback } from 'react';
import PageHelp from '../components/PageHelp';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  LayoutGrid,
  CalendarRange,
  FileText,
  DollarSign,
  ShieldCheck,
  Sparkles,
  CalendarDays,
  Copy,
} from 'lucide-react';
import { db } from '../services/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { Page, SimulationHistoryItem, Obrigacao, Cliente } from '../types';
import { DashboardCalendar } from '../components/DashboardCalendar';
import CentralTrabalho from './CentralTrabalho';
import { motion } from 'motion/react';
import { formatarDocumentoCliente, copiarDocumentoCliente } from '../utils/formatDocumento';
import { SPRING_SNAPPY } from '../utils/motion';

export type DashboardTab = 'visao_geral' | 'central_trabalho';

interface DashboardProps {
  onNavigate: (page: Page, params?: any) => void;
  onEdit: (report: SimulationHistoryItem) => void;
  lockedPessoal: boolean;
  lockedFiscal: boolean;
  lockedGestao: boolean;
  onBloqueado: () => void;
  statistics: SimulationHistoryItem[];
  obrigacoes: any[];
  loading: boolean;
  initialTab?: DashboardTab;
}

const MESES_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const DIAS_SEMANA_MINI = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function formatDateBr(iso?: string): string {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export default function Dashboard({
  onNavigate,
  initialTab = 'visao_geral',
}: DashboardProps) {
  const { currentUser, userData } = useAuth();
  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab);
  const [periodo, setPeriodo] = useState<'total' | 'hoje' | 'semana' | 'mes' | 'ano'>('total');
  const [filtroPrioritarias, setFiltroPrioritarias] = useState<'todas' | 'atrasadas' | 'pendentes'>('todas');
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [showFullCalendar, setShowFullCalendar] = useState(false);

  // Estados para dados reais do Firestore
  const [processosCount, setProcessosCount] = useState(0);
  const [clientesCount, setClientesCount] = useState(0);
  const [listaClientes, setListaClientes] = useState<Cliente[]>([]);
  const [realObrigacoes, setRealObrigacoes] = useState<Obrigacao[]>([]);
  const [listaTarefas, setListaTarefas] = useState<any[]>([]);
  const [listaMovimentacoes, setListaMovimentacoes] = useState<any[]>([]);
  const [listaProcessos, setListaProcessos] = useState<any[]>([]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!currentUser) return;
    const officeId = userData?.officeId || currentUser.uid;

    const unsubProcessos = onSnapshot(
      query(collection(db, 'processos'), where('userId', '==', officeId), where('status', '==', 'em_andamento')),
      snap => setProcessosCount(snap.size),
      err => console.error('Erro listener processos:', err),
    );

    const unsubClientes = onSnapshot(
      query(collection(db, 'clientes'), where('userId', '==', officeId)),
      snap => {
        setClientesCount(snap.size);
        setListaClientes(snap.docs.map(d => ({ id: d.id, ...d.data() } as Cliente)));
      },
      err => console.error('Erro listener clientes:', err),
    );

    const unsubFinanceiro = onSnapshot(
      query(collection(db, 'movimentacoes'), where('userId', '==', officeId), where('tipo', '==', 'receita')),
      snap => setListaMovimentacoes(snap.docs.map(d => ({ ...d.data() } as any))),
      err => console.error('Erro listener financeiro:', err),
    );

    const unsubObrigacoes = onSnapshot(
      query(collection(db, 'obrigacoes'), where('userId', '==', officeId)),
      snap => setRealObrigacoes(snap.docs.map(d => ({ id: d.id, ...d.data() } as Obrigacao))),
      err => console.error('Erro listener obrigações:', err),
    );

    const unsubTodosProcessos = onSnapshot(
      query(collection(db, 'processos'), where('userId', '==', officeId)),
      snap => setListaProcessos(snap.docs.map(d => ({ id: d.id, ...d.data() } as any))),
      err => console.error('Erro listener processos:', err),
    );

    const unsubTarefas = onSnapshot(
      query(collection(db, 'tarefas_escritorio'), where('userId', '==', officeId)),
      snap => setListaTarefas(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      err => console.error('Erro listener tarefas:', err),
    );

    return () => {
      unsubProcessos();
      unsubClientes();
      unsubFinanceiro();
      unsubObrigacoes();
      unsubTodosProcessos();
      unsubTarefas();
    };
  }, [currentUser, userData?.officeId]);

  const filterByPeriod = useCallback((items: any[], dateField: string) => {
    if (periodo === 'total') return items;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const ranges = {
      hoje: {
        start: today,
        end: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999),
      },
      semana: {
        start: new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay()),
        end: new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() + 6, 23, 59, 59, 999),
      },
      mes: {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
      },
      ano: {
        start: new Date(now.getFullYear(), 0, 1),
        end: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999),
      },
    } as const;

    const range = ranges[periodo];
    const startTime = range.start.getTime();
    const endTime = range.end.getTime();

    return items.filter(item => {
      const itemDateRaw = item[dateField];
      if (!itemDateRaw) return false;
      let itemTime: number;
      if (typeof itemDateRaw === 'string') {
        itemTime = /^\d{4}-\d{2}-\d{2}$/.test(itemDateRaw)
          ? new Date(`${itemDateRaw}T12:00:00`).getTime()
          : new Date(itemDateRaw).getTime();
      } else if (itemDateRaw.seconds) {
        itemTime = itemDateRaw.seconds * 1000;
      } else {
        itemTime = new Date(itemDateRaw).getTime();
      }
      return itemTime >= startTime && itemTime <= endTime;
    });
  }, [periodo]);

  const obrigacoesBase = useMemo(() => {
    let list = realObrigacoes;
    if (userData?.role === 'staff' && currentUser) {
      list = list.filter(t => t.responsavelId === currentUser.uid || !t.responsavelId);
    }
    return list;
  }, [realObrigacoes, userData?.role, currentUser]);

  const clientesPorId = useMemo(
    () => new Map(listaClientes.map(c => [c.id, c])),
    [listaClientes],
  );

  const todayIso = useMemo(() => new Date().toLocaleDateString('en-CA'), []);

  const atrasadasCount = useMemo(
    () => obrigacoesBase.filter(t => t.status !== 'concluido' && t.dataVencimento && t.dataVencimento < todayIso).length,
    [obrigacoesBase, todayIso],
  );

  const financeiro = useMemo(() => {
    const regime = userData?.officeData?.regimeContabil || 'competencia';
    const base = listaMovimentacoes.filter(m => {
      const dataRef = regime === 'caixa' ? (m.dataPagamento || m.dataVencimento) : m.dataVencimento;
      if (!dataRef) return false;
      if (m.status === 'pendente' && m.dataVencimento > todayIso) return false;
      const items = filterByPeriod([{ ...m, _dateRef: dataRef }], '_dateRef');
      if (items.length === 0) return false;
      if (regime === 'caixa' && m.status !== 'pago') return false;
      return true;
    });
    const totalR = base.filter(m => m.tipo === 'receita').reduce((acc, m) => acc + (m.valor || 0), 0);
    return { totalReceitas: totalR };
  }, [listaMovimentacoes, filterByPeriod, userData?.officeData?.regimeContabil, todayIso]);

  const filteredObrigacoes = useMemo(() => filterByPeriod(obrigacoesBase, 'dataVencimento'), [obrigacoesBase, filterByPeriod]);
  const obrigacoesAbertasCount = useMemo(
    () => filteredObrigacoes.filter(t => t.status !== 'concluido').length,
    [filteredObrigacoes],
  );
  const tarefasAbertasCount = useMemo(
    () => listaTarefas.filter(t => t.status !== 'concluido').length,
    [listaTarefas],
  );
  const processosAtivosCount = useMemo(
    () => (periodo === 'total' ? processosCount : filterByPeriod(listaProcessos, 'createdAt').length),
    [periodo, processosCount, listaProcessos, filterByPeriod],
  );

  const resumoRegimes = useMemo(() => {
    let simples = 0;
    let presumido = 0;
    let real = 0;
    for (const c of listaClientes) {
      const r = (c.regime_tributario || '').toLowerCase();
      if (r.includes('simples') || r.includes('mei')) simples += 1;
      else if (r.includes('presumido')) presumido += 1;
      else if (r.includes('real')) real += 1;
    }
    const partes: string[] = [];
    if (simples > 0) partes.push(`${simples} Simples`);
    if (presumido > 0) partes.push(`${presumido} Presumido`);
    if (real > 0) partes.push(`${real} Real`);
    return partes.length > 0 ? partes.join(' · ') : 'Base total cadastrada';
  }, [listaClientes]);

  // Obrigações prioritárias ordenadas por urgência (atrasadas primeiro, depois vencimento mais próximo)
  const obrigacoesPrioritarias = useMemo(() => {
    let list = obrigacoesBase.filter(ob => {
      if (selectedDayIso) return ob.dataVencimento === selectedDayIso;
      if (filtroPrioritarias === 'atrasadas') {
        return ob.status !== 'concluido' && ob.dataVencimento && ob.dataVencimento < todayIso;
      }
      if (filtroPrioritarias === 'pendentes') {
        return ob.status !== 'concluido' && (!ob.dataVencimento || ob.dataVencimento >= todayIso);
      }
      return ob.status !== 'concluido';
    });

    list = [...list].sort((a, b) => {
      const da = a.dataVencimento || '9999-12-31';
      const dbStr = b.dataVencimento || '9999-12-31';
      return da.localeCompare(dbStr);
    });

    return list.slice(0, 8);
  }, [obrigacoesBase, filtroPrioritarias, selectedDayIso, todayIso]);

  // Progresso real por departamento
  const entregasPorDepartamento = useMemo(() => {
    const mapa = new Map<string, { nome: string; total: number; concluidas: number }>();
    const mesAtualPrefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    const baseMes = obrigacoesBase.filter(o => (o.dataVencimento || '').startsWith(mesAtualPrefix));
    const fonte = baseMes.length > 0 ? baseMes : obrigacoesBase;

    for (const ob of fonte) {
      const nome = (ob.departamentoPrincipal || (ob as any).departamentoNome || (ob as any).departamento || 'Geral').trim() || 'Geral';
      const atual = mapa.get(nome) || { nome, total: 0, concluidas: 0 };
      atual.total += 1;
      if (ob.status === 'concluido') atual.concluidas += 1;
      mapa.set(nome, atual);
    }

    return [...mapa.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);
  }, [obrigacoesBase, calYear, calMonth]);

  // Mapa de dias do mini-calendário
  const miniCalDays = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const prefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-`;

    const statusByDay = new Map<string, 'atrasado' | 'pendente' | 'concluido'>();
    for (const ob of obrigacoesBase) {
      if (!ob.dataVencimento || !ob.dataVencimento.startsWith(prefix)) continue;
      const iso = ob.dataVencimento.slice(0, 10);
      const prev = statusByDay.get(iso);
      if (ob.status !== 'concluido' && iso < todayIso) {
        statusByDay.set(iso, 'atrasado');
      } else if (ob.status !== 'concluido') {
        if (prev !== 'atrasado') statusByDay.set(iso, 'pendente');
      } else if (!prev) {
        statusByDay.set(iso, 'concluido');
      }
    }

    const cells: Array<{ day: number | null; iso: string | null; status?: 'atrasado' | 'pendente' | 'concluido' }> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push({ day: null, iso: null });
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = `${prefix}${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso, status: statusByDay.get(iso) });
    }
    return cells;
  }, [calYear, calMonth, obrigacoesBase, todayIso]);

  const hoje = new Date();
  const primeiroNome = (userData?.nome || currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Contador').split(' ')[0];
  const officeName = userData?.officeData?.companyName || userData?.nomeEscritorio || 'Calc Sistemas';
  const competenciaAtualLabel = `${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
  const dataHojeLabel = `${hoje.getDate()} de ${MESES_PT[hoje.getMonth()].toLowerCase()}`;

  const faturamentoFormatado = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(financeiro.totalReceitas);

  return (
    <div className="space-y-6">
      {/* Cabeçalho Google M3 */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">
              {activeTab === 'visao_geral' ? `Olá, ${primeiroNome}` : 'Central de Trabalho'}
            </h2>
            {activeTab === 'visao_geral' ? (
              <PageHelp
                title="Painel de Controle"
                description="Resumo operacional em tempo real com indicadores, obrigações prioritárias e agenda mensal."
                items={[
                  'Os números acompanham o período selecionado nos chips ao lado.',
                  'Clique em qualquer dia do calendário para filtrar os vencimentos daquela data.',
                  'Alterne para Central de Trabalho para ver obrigações, processos e tarefas na mesma fila.',
                ]}
              />
            ) : (
              <PageHelp
                title="Central de Trabalho"
                description="Reúne obrigações, próximas etapas de processos e tarefas pontuais em uma única agenda."
                items={[
                  'Filtre por cliente, responsável ou ative Minha fila.',
                  'Clique em qualquer card para abrir diretamente no módulo de origem.',
                ]}
              />
            )}
          </div>
          {activeTab === 'visao_geral' && (
            <p className="text-[13px] text-slate-500 mt-0.5">
              {`${officeName} · Competência ${competenciaAtualLabel} · ${dataHojeLabel}`}
            </p>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          {/* Alternador Visão Geral | Central de Trabalho */}
          <div className="m3-glass-pill inline-flex items-center rounded-full p-1">
            {([
              { id: 'visao_geral', label: 'Visão Geral', Icon: LayoutGrid },
              { id: 'central_trabalho', label: 'Central de Trabalho', Icon: CalendarRange },
            ] as const).map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'text-[var(--m3-on-primary-container)]'
                      : 'text-slate-500 hover:text-[var(--m3-on-surface)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="dashboard-main-tabs"
                      transition={SPRING_SNAPPY}
                      className="m3-glass-active-pill absolute inset-0 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Icon size={13} />
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          {activeTab === 'visao_geral' ? (
            <div className="m3-glass-pill flex items-center gap-0.5 rounded-full p-1 overflow-x-auto no-scrollbar">
              {([
                { id: 'total', label: 'Tudo' },
                { id: 'hoje', label: 'Hoje' },
                { id: 'semana', label: 'Semana' },
                { id: 'mes', label: 'Mês' },
                { id: 'ano', label: 'Ano' },
              ] as const).map(opt => {
                const active = periodo === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriodo(opt.id)}
                    className={`relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition-colors ${
                      active
                        ? 'text-[var(--m3-on-primary-container)] font-semibold'
                        : 'text-slate-600 font-medium hover:text-[var(--m3-on-surface)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboard-periodo-pill"
                        transition={SPRING_SNAPPY}
                        className="m3-glass-active-pill absolute inset-0 rounded-full"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1">
                      {active && <Check size={13} strokeWidth={2.5} />}
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('tarefas-escritorio')}
              className="m3-btn-filled"
            >
              <ListChecks size={15} />
              Nova tarefa
            </button>
          )}
        </div>
      </div>

      {activeTab === 'central_trabalho' ? (
        <CentralTrabalho onNavigate={onNavigate} embedded />
      ) : (
        <>
          {/* Faixa Unificada de KPIs — Google Material 3 */}
          <div className="m3-kpi-strip">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
              <div
                onClick={() => onNavigate('financeiro')}
                className="p-5 cursor-pointer hover:bg-[var(--m3-surface-low)]/50 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Faturamento no período</p>
                <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                  {faturamentoFormatado}
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--m3-success)]">
                  {userData?.officeData?.regimeContabil === 'caixa' ? 'Recebido no período' : 'Faturado no período'}
                </p>
              </div>

              <div
                onClick={() => onNavigate('obrigacoes', { filter: atrasadasCount > 0 ? 'vencidas' : 'pending' })}
                className="p-5 cursor-pointer hover:bg-[var(--m3-surface-low)]/50 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Obrigações em aberto</p>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="text-[24px] font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                    {obrigacoesAbertasCount}
                  </span>
                  {atrasadasCount > 0 && (
                    <span className="text-xs font-semibold text-[var(--m3-error)] tabular-nums">
                      {atrasadasCount} atrasadas
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">Competência {competenciaAtualLabel}</p>
              </div>

              <div
                onClick={() => onNavigate('clientes')}
                className="p-5 cursor-pointer hover:bg-[var(--m3-surface-low)]/50 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Clientes ativos</p>
                <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                  {clientesCount}
                </p>
                <p className="mt-1 text-xs text-slate-500 truncate">{resumoRegimes}</p>
              </div>

              <div
                onClick={() => onNavigate('tarefas-escritorio')}
                className="p-5 cursor-pointer hover:bg-[var(--m3-surface-low)]/50 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Processos &amp; Tarefas</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-[24px] font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                    {tarefasAbertasCount}
                  </span>
                  <span className="text-xs text-slate-500">
                    {tarefasAbertasCount === 1 ? 'tarefa pendente' : 'tarefas pendentes'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {processosAtivosCount} {processosAtivosCount === 1 ? 'processo em andamento' : 'processos em andamento'}
                </p>
              </div>
            </div>
          </div>

          {/* Grade Principal 2 Colunas (Lista Prioritária + Departamentos | Mini-Calendário + Acesso Rápido) */}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_284px] gap-5 items-start">
            {/* Coluna Esquerda */}
            <div className="space-y-5 min-w-0">
              {/* Obrigações Prioritárias */}
              <div className="m3-card overflow-hidden">
                <div className="px-5 pt-5 pb-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="text-[16px] font-semibold text-[var(--m3-on-surface)]">
                        {selectedDayIso ? `Obrigações em ${formatDateBr(selectedDayIso)}` : 'Obrigações prioritárias'}
                      </h3>
                      {atrasadasCount > 0 && !selectedDayIso && (
                        <span className="text-xs font-semibold text-[var(--m3-error)] tabular-nums">
                          {atrasadasCount} atrasadas
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {selectedDayIso && (
                        <button
                          type="button"
                          onClick={() => setSelectedDayIso(null)}
                          className="text-xs font-medium text-slate-500 hover:text-[var(--m3-on-surface)]"
                        >
                          Limpar data
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('obrigacoes')}
                        className="text-xs font-semibold text-[var(--m3-primary)] hover:underline"
                      >
                        Ver todas
                      </button>
                    </div>
                  </div>

                  {!selectedDayIso && (
                    <div className="m3-glass-pill inline-flex items-center gap-0.5 rounded-full p-1 flex-wrap self-start">
                      {([
                        { id: 'todas', label: 'Todas abertas' },
                        { id: 'atrasadas', label: `Atrasadas (${atrasadasCount})` },
                        { id: 'pendentes', label: 'No prazo' },
                      ] as const).map(chip => {
                        const isActive = filtroPrioritarias === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => setFiltroPrioritarias(chip.id)}
                            className={`relative rounded-full px-3 py-1 text-xs transition-colors whitespace-nowrap ${
                              isActive
                                ? 'text-[var(--m3-on-primary-container)] font-semibold'
                                : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] font-medium'
                            }`}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="dashboard-prioritarias-pill"
                                transition={SPRING_SNAPPY}
                                className="m3-glass-active-pill absolute inset-0 rounded-full"
                                aria-hidden="true"
                              />
                            )}
                            <span className="relative z-10">{chip.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Versão Mobile (cards limpos, sem sobreposição) */}
                <div className="md:hidden divide-y divide-[var(--m3-surface-low)] border-t border-[var(--m3-surface-low)]">
                  {obrigacoesPrioritarias.length === 0 ? (
                    <div className="py-10 px-5 text-center text-xs text-slate-500">
                      {selectedDayIso
                        ? 'Nenhuma obrigação com vencimento nesta data.'
                        : 'Nenhuma obrigação pendente neste filtro.'}
                    </div>
                  ) : (
                    obrigacoesPrioritarias.map(ob => {
                      const isDone = ob.status === 'concluido';
                      const isOverdue = !isDone && Boolean(ob.dataVencimento && ob.dataVencimento < todayIso);
                      const clienteObj = clientesPorId.get(ob.clienteId);
                      const clienteNome = clienteObj?.nome_empresa || (ob as any).clienteNome || '—';
                      const clienteCnpj = formatarDocumentoCliente(clienteObj?.cnpj);

                      return (
                        <div
                          key={ob.id}
                          onClick={() => onNavigate('obrigacoes', { selectedObrigacao: ob })}
                          className="px-4 py-3.5 cursor-pointer active:bg-[var(--m3-surface-low)]/70 transition-colors space-y-2"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-[13.5px] font-semibold text-[var(--m3-on-surface)] leading-snug">
                              {ob.titulo}
                            </p>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium ${
                                isOverdue
                                  ? 'text-[var(--m3-error)]'
                                  : isDone
                                    ? 'text-[var(--m3-success)]'
                                    : 'text-[var(--m3-warning)]'
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full shrink-0 ${
                                  isOverdue
                                    ? 'bg-[var(--m3-error)]'
                                    : isDone
                                      ? 'bg-[var(--m3-success)]'
                                      : 'bg-[var(--m3-warning)]'
                                }`}
                              />
                              {isOverdue ? 'Atrasado' : isDone ? 'Concluído' : 'Pendente'}
                            </span>
                          </div>

                          <div className="space-y-0.5">
                            <p className="text-xs font-medium text-slate-600 leading-snug">
                              {clienteNome}
                            </p>
                            {clienteCnpj && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copiarDocumentoCliente(clienteCnpj);
                                }}
                                title={`Clique para copiar: ${clienteCnpj}`}
                                className="inline-flex items-center gap-1 text-[11px] text-[#8E9196] active:text-[var(--m3-primary)] tabular-nums"
                              >
                                <span>{clienteCnpj}</span>
                                <Copy size={10} className="opacity-70" />
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-0.5">
                            <span
                              className={`text-xs tabular-nums font-medium ${
                                isOverdue
                                  ? 'text-[var(--m3-error)]'
                                  : isDone
                                    ? 'text-[var(--m3-success)]'
                                    : 'text-slate-600'
                              }`}
                            >
                              Venc. {formatDateBr(ob.dataVencimento)}
                            </span>
                            <span className="text-xs font-semibold text-[var(--m3-primary)]">
                              {isDone ? 'Abrir' : 'Concluir'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Versão Tablet / Desktop */}
                <div className="hidden md:block w-full overflow-x-auto">
                  <table className="w-full table-fixed text-left border-collapse">
                    <thead>
                      <tr className="border-y border-[var(--m3-surface-low)] text-[11.5px] font-medium text-slate-500">
                        <th className="py-2.5 pl-5 pr-2 font-medium w-[27%]">Obrigação</th>
                        <th className="py-2.5 px-2 font-medium w-[33%]">Cliente</th>
                        <th className="py-2.5 px-2 font-medium hidden 2xl:table-cell w-[12%]">Responsável</th>
                        <th className="py-2.5 px-2 font-medium w-[100px]">Vencimento</th>
                        <th className="py-2.5 px-2 font-medium w-[96px]">Situação</th>
                        <th className="py-2.5 pl-2 pr-5 font-medium text-right w-[72px]">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--m3-surface-low)] text-[13px]">
                      {obrigacoesPrioritarias.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                            {selectedDayIso
                              ? 'Nenhuma obrigação com vencimento nesta data.'
                              : 'Nenhuma obrigação pendente neste filtro.'}
                          </td>
                        </tr>
                      ) : (
                        obrigacoesPrioritarias.map(ob => {
                          const isDone = ob.status === 'concluido';
                          const isOverdue = !isDone && Boolean(ob.dataVencimento && ob.dataVencimento < todayIso);
                          const clienteObj = clientesPorId.get(ob.clienteId);
                          const clienteNome = clienteObj?.nome_empresa || (ob as any).clienteNome || '—';
                          const clienteCnpj = formatarDocumentoCliente(clienteObj?.cnpj);
                          const responsavel = (ob as any).responsavelNome || 'Equipe';

                          return (
                            <tr
                              key={ob.id}
                              onClick={() => onNavigate('obrigacoes', { selectedObrigacao: ob })}
                              className="cursor-pointer hover:bg-[var(--m3-surface-low)]/60 transition-colors"
                            >
                              <td className="py-3 pl-5 pr-2 font-semibold text-[var(--m3-on-surface)] truncate" title={ob.titulo}>
                                {ob.titulo}
                              </td>
                              <td className="py-3 px-2 min-w-0 overflow-hidden">
                                <div className="min-w-0">
                                  <p className="text-slate-700 font-medium truncate" title={clienteNome}>
                                    {clienteNome}
                                  </p>
                                  {clienteCnpj && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        copiarDocumentoCliente(clienteCnpj);
                                      }}
                                      title={`Clique para copiar: ${clienteCnpj}`}
                                      className="inline-flex max-w-full items-center gap-1 text-[11px] text-[#8E9196] hover:text-[var(--m3-primary)] tabular-nums transition-colors"
                                    >
                                      <span className="truncate">{clienteCnpj}</span>
                                      <Copy size={10} className="shrink-0 opacity-60" />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-2 text-slate-500 hidden 2xl:table-cell truncate" title={responsavel}>
                                {responsavel}
                              </td>
                              <td
                                className={`py-3 px-2 tabular-nums font-medium whitespace-nowrap ${
                                  isOverdue
                                    ? 'text-[var(--m3-error)]'
                                    : isDone
                                      ? 'text-[var(--m3-success)]'
                                      : 'text-slate-700'
                                }`}
                              >
                                {formatDateBr(ob.dataVencimento)}
                              </td>
                              <td className="py-3 px-2 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                    isOverdue
                                      ? 'text-[var(--m3-error)]'
                                      : isDone
                                        ? 'text-[var(--m3-success)]'
                                        : 'text-[var(--m3-warning)]'
                                  }`}
                                >
                                  <span
                                    className={`size-1.5 rounded-full shrink-0 ${
                                      isOverdue
                                        ? 'bg-[var(--m3-error)]'
                                        : isDone
                                          ? 'bg-[var(--m3-success)]'
                                          : 'bg-[var(--m3-warning)]'
                                    }`}
                                  />
                                  {isOverdue ? 'Atrasado' : isDone ? 'Concluído' : 'Pendente'}
                                </span>
                              </td>
                              <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                                <span className="text-xs font-semibold text-[var(--m3-primary)] hover:underline">
                                  {isDone ? 'Abrir' : 'Concluir'}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Entregas por Departamento */}
              {entregasPorDepartamento.length > 0 && (
                <div className="m3-card p-5">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="text-[16px] font-semibold text-[var(--m3-on-surface)]">
                      Entregas por departamento
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      Competência {String(calMonth + 1).padStart(2, '0')}/{calYear}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                    {entregasPorDepartamento.map((dep, idx) => {
                      const pct = dep.total > 0 ? Math.round((dep.concluidas / dep.total) * 100) : 0;
                      const barColor =
                        idx < 2 ? 'bg-[var(--m3-primary)]' : idx === 2 ? 'bg-[var(--m3-success)]' : 'bg-slate-600';
                      return (
                        <div key={dep.nome}>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-medium text-[var(--m3-on-surface)] truncate">{dep.nome}</span>
                            <span className="text-slate-500 tabular-nums shrink-0">
                              {dep.concluidas} / {dep.total} · {pct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--m3-surface-container)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Cronograma Completo expansível (preserva o DashboardCalendar completo quando desejado) */}
              {showFullCalendar && (
                <div className="m3-card p-5 overflow-hidden">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">
                        Cronograma completo de obrigações
                      </h3>
                      <p className="text-xs text-slate-500">Visão detalhada por dia, semana, mês ou período</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFullCalendar(false)}
                      className="m3-btn-outlined !py-1.5 !px-3 !text-xs"
                    >
                      Ocultar
                    </button>
                  </div>
                  <DashboardCalendar
                    obrigacoes={obrigacoesBase}
                    clientes={listaClientes}
                    onObrigacaoClick={obrigacao => {
                      if (obrigacao.id === 'OVERDUE_SCROLL') {
                        onNavigate('obrigacoes', { filter: 'vencidas' });
                      } else {
                        onNavigate('obrigacoes', { selectedObrigacao: obrigacao });
                      }
                    }}
                  />
                </div>
              )}
            </div>

            {/* Coluna Direita: Mini-Calendário M3 + Acesso Rápido */}
            <div className="space-y-5">
              {/* Mini-Calendário M3 */}
              <div className="m3-card p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[14px] font-semibold text-[var(--m3-on-surface)]">
                    {MESES_PT[calMonth]} de {calYear}
                  </h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (calMonth === 0) {
                          setCalMonth(11);
                          setCalYear(y => y - 1);
                        } else {
                          setCalMonth(m => m - 1);
                        }
                      }}
                      className="p-1.5 rounded-full text-slate-500 hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)] transition-colors"
                      aria-label="Mês anterior"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (calMonth === 11) {
                          setCalMonth(0);
                          setCalYear(y => y + 1);
                        } else {
                          setCalMonth(m => m + 1);
                        }
                      }}
                      className="p-1.5 rounded-full text-slate-500 hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)] transition-colors"
                      aria-label="Próximo mês"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400 mb-2">
                  {DIAS_SEMANA_MINI.map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {miniCalDays.map((cell, idx) => {
                    if (!cell.day || !cell.iso) return <span key={idx} className="size-8" />;
                    const isToday = cell.iso === todayIso;
                    const isSelected = cell.iso === selectedDayIso;
                    let cls = 'text-slate-700 hover:bg-[var(--m3-surface-low)]';
                    if (isToday) {
                      cls = 'bg-[var(--m3-primary)] text-white font-bold';
                    } else if (isSelected) {
                      cls = 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-bold ring-2 ring-[var(--m3-primary)]';
                    } else if (cell.status === 'atrasado') {
                      cls = 'bg-[var(--m3-error-container)] text-[var(--m3-error)] font-semibold';
                    } else if (cell.status === 'pendente') {
                      cls = 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)] font-semibold';
                    } else if (cell.status === 'concluido') {
                      cls = 'bg-[var(--m3-success-container)] text-[var(--m3-success)] font-semibold';
                    }
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => setSelectedDayIso(prev => (prev === cell.iso ? null : cell.iso))}
                        className={`size-8 mx-auto rounded-full text-xs tabular-nums flex items-center justify-center transition-colors ${cls}`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3.5 border-t border-[var(--m3-surface-low)] flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[var(--m3-error)]" />
                    Atrasado
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[var(--m3-warning)]" />
                    Pendente
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[var(--m3-success)]" />
                    Concluído
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowFullCalendar(v => !v)}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] py-2 text-xs font-medium text-[var(--m3-on-surface-variant)] transition-colors"
                >
                  <CalendarDays size={13} />
                  {showFullCalendar ? 'Ocultar cronograma completo' : 'Expandir cronograma completo'}
                </button>
              </div>

              {/* Acesso Rápido */}
              <div className="m3-card p-5">
                <h3 className="text-[14px] font-semibold text-[var(--m3-on-surface)] mb-3">
                  Acesso rápido
                </h3>
                <div className="space-y-1">
                  {[
                    {
                      label: 'Robô de Guias',
                      icon: Sparkles,
                      action: () => onNavigate('obrigacoes'),
                    },
                    {
                      label: 'Utilitários (PDF, XML e Dados)',
                      icon: FileText,
                      action: () => onNavigate('ferramentas-pdf'),
                    },
                    {
                      label: 'Financeiro & Caixa',
                      icon: DollarSign,
                      action: () => onNavigate('financeiro'),
                    },
                    {
                      label: 'Monitor Fiscal (CNPJ.ws)',
                      icon: ShieldCheck,
                      action: () => onNavigate('monitor-fiscal'),
                    },
                  ].map(item => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.action}
                      className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-[13px] font-medium text-[var(--m3-on-surface)] hover:bg-[var(--m3-surface-low)] transition-colors group"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <item.icon size={15} className="text-slate-500 group-hover:text-[var(--m3-primary)] shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ChevronRight size={14} className="text-slate-400 group-hover:text-[var(--m3-primary)] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
