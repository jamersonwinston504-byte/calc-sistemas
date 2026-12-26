import React, { useState, useEffect, useMemo, useCallback } from 'react';
import PageHelp from '../components/PageHelp';
import {
  Calculator, Users, Clock, Zap, BarChart3, CheckCircle2,
  TrendingUp, TrendingDown, FileText, Layout, ListChecks,
  LayoutGrid, CalendarRange
} from 'lucide-react';
import { db } from '../services/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { Page, SimulationHistoryItem, Obrigacao, Cliente } from '../types';
import { DashboardCalendar } from '../components/DashboardCalendar';
import CentralTrabalho from './CentralTrabalho';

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

export default function Dashboard({
  onNavigate, onEdit, lockedPessoal, lockedFiscal, lockedGestao,
  onBloqueado, statistics, obrigacoes, loading, initialTab = 'visao_geral'
}: DashboardProps) {
  const { currentUser, userData } = useAuth();
  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab);
  const [periodo, setPeriodo] = useState<'total' | 'hoje' | 'semana' | 'mes' | 'ano'>('total');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Estados para dados reais
  const [processosCount, setProcessosCount] = useState(0);
  const [clientesCount, setClientesCount] = useState(0);
  const [listaClientes, setListaClientes] = useState<Cliente[]>([]);
  const [realObrigacoes, setRealObrigacoes] = useState<Obrigacao[]>([]);
  const [listaTarefas, setListaTarefas] = useState<any[]>([]);
  const [loadingRealData, setLoadingRealData] = useState(true);

  // Buscar dados reais do Firestore
  useEffect(() => {
    if (!currentUser) return;
    const officeId = userData?.officeId || currentUser.uid;

    setLoadingRealData(true);

    // 1. Processos em Aberto
    const qProcessos = query(
      collection(db, 'processos'),
      where('userId', '==', officeId),
      where('status', '==', 'em_andamento')
    );
    const unsubProcessos = onSnapshot(qProcessos,
      (snap) => setProcessosCount(snap.size),
      (err) => console.error("Erro listener processos:", err)
    );

    // 2. Clientes Ativos
    const qClientes = query(
      collection(db, 'clientes'),
      where('userId', '==', officeId)
    );
    const unsubClientes = onSnapshot(qClientes,
      (snap) => {
        setClientesCount(snap.size);
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Cliente));
        setListaClientes(docs);
      },
      (err) => console.error("Erro listener clientes:", err)
    );

    // 3. Movimentações Financeiras (Receitas)
    const qFinanceiro = query(
      collection(db, 'movimentacoes'),
      where('userId', '==', officeId),
      where('tipo', '==', 'receita')
    );
    const unsubFinanceiro = onSnapshot(qFinanceiro,
      (snap) => {
        const docs = snap.docs.map(d => ({ ...d.data() } as any));
        setListaMovimentacoes(docs);
      },
      (err) => console.error("Erro listener financeiro:", err)
    );

    // 4. Todas as Obrigações
    const qObrigacoes = query(
      collection(db, 'obrigacoes'),
      where('userId', '==', officeId)
    );
    const unsubObrigacoes = onSnapshot(qObrigacoes,
      (snap) => {
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Obrigacao));
        setRealObrigacoes(docs);
        setLoadingRealData(false);
      },
      (err) => {
        console.error("Erro listener obrigações:", err);
        setLoadingRealData(false);
      }
    );

    // 5. Todos os Processos (para filtrar por período)
    const qTodosProcessos = query(
      collection(db, 'processos'),
      where('userId', '==', officeId)
    );
    const unsubTodosProcessos = onSnapshot(qTodosProcessos,
      (snap) => {
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
        setListaProcessos(docs);
      },
      (err) => console.error("Erro listener processos:", err)
    );

    // 6. Tarefas pontuais do escritório
    const qTarefas = query(
      collection(db, 'tarefas_escritorio'),
      where('userId', '==', officeId)
    );
    const unsubTarefas = onSnapshot(qTarefas,
      (snap) => setListaTarefas(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      (err) => console.error("Erro listener tarefas:", err)
    );

    // 7. Automação de Obrigações Recorrentes

    return () => {
      unsubProcessos();
      unsubClientes();
      unsubFinanceiro();
      unsubObrigacoes();
      unsubTodosProcessos();
      unsubTarefas();
    };
  }, [currentUser, userData?.officeId]);

  const [listaMovimentacoes, setListaMovimentacoes] = useState<any[]>([]);
  const [listaProcessos, setListaProcessos] = useState<any[]>([]);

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
    // Filtro de Segurança / Role
    if (userData?.role === 'staff' && currentUser) {
      list = list.filter(t => t.responsavelId === currentUser.uid || !t.responsavelId);
    }
    return list;
  }, [realObrigacoes, userData?.role, currentUser]);

  const atrasadasCount = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return obrigacoesBase.filter(t => t.status !== 'concluido' && t.dataVencimento && t.dataVencimento < today).length;
  }, [obrigacoesBase]);

  const periodLabel = useMemo(() => {
    switch (periodo) {
      case 'hoje': return 'Hoje';
      case 'semana': return 'Esta semana';
      case 'mes': return 'Este mês';
      case 'ano': return 'Este ano';
      default: return 'Tudo';
    }
  }, [periodo]);

  const financeiro = useMemo(() => {
    const regime = userData?.officeData?.regimeContabil || 'competencia';
    const hj = new Date().toISOString().split('T')[0];

    const base = listaMovimentacoes.filter(m => {
      const dataRef = regime === 'caixa' ? (m.dataPagamento || m.dataVencimento) : m.dataVencimento;
      if (!dataRef) return false;

      // REGRA: Excluir pendências futuras (maiores que hoje) de ambas do dashboard
      if (m.status === 'pendente' && m.dataVencimento > hj) return false;

      // Filtro de período do Dashboard
      const items = filterByPeriod([{ ...m, _dateRef: dataRef }], '_dateRef');
      if (items.length === 0) return false;

      if (regime === 'caixa' && m.status !== 'pago') return false;
      return true;
    });

    const receitas = base.filter(m => m.tipo === 'receita');
    const despesas = base.filter(m => m.tipo === 'despesa');

    const totalR = receitas.reduce((acc, m) => acc + (m.valor || 0), 0);
    const totalD = despesas.reduce((acc, m) => acc + (m.valor || 0), 0);

    return {
      totalReceitas: totalR,
      totalDespesas: totalD,
      saldo: totalR - totalD
    };
  }, [listaMovimentacoes, periodo, filterByPeriod, userData?.officeData?.regimeContabil]);

  const clientesFiltrados = useMemo(() => filterByPeriod(listaClientes, 'createdAt'), [listaClientes, filterByPeriod]);
  const processosFiltrados = useMemo(() => filterByPeriod(listaProcessos, 'createdAt'), [listaProcessos, filterByPeriod]);
  const tarefasFiltradas = useMemo(() => filterByPeriod(listaTarefas, 'createdAt'), [listaTarefas, filterByPeriod]);
  
  const filteredObrigacoes = useMemo(() => filterByPeriod(obrigacoesBase, 'dataVencimento'), [obrigacoesBase, filterByPeriod]);
  const filteredStats = useMemo(() => filterByPeriod(statistics, 'data'), [statistics, filterByPeriod]);

  const stats = [
    {
      id: 'faturamento',
      label: `Faturamento (${periodLabel})`,
      value: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financeiro.totalReceitas),
      icon: <TrendingUp size={18} />,
      color: 'text-emerald-600',
      bg: 'bg-emerald-50',
      border: 'border-emerald-100',
      sub: userData?.officeData?.regimeContabil === 'caixa' ? 'Recebido no período' : 'Faturado no período',
      badge: false
    },
    {
      id: 'clientes',
      label: periodo === 'total' ? 'Clientes ativos' : `Novos clientes (${periodLabel})`,
      value: periodo === 'total' ? clientesCount : clientesFiltrados.length,
      icon: <Users size={18} />,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
      border: 'border-blue-100',
      sub: periodo === 'total' ? 'Base total cadastrada' : 'Adquiridos no período',
      badge: false
    },
    {
      id: 'obrigacoes',
      label: `Obrigações (${periodLabel})`,
      value: filteredObrigacoes.filter(t => t.status !== 'concluido').length,
      icon: <Clock size={18} />,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
      border: 'border-amber-100',
      sub: 'Aguardando execução',
      badge: false
    },
    {
      id: 'processos',
      label: periodo === 'total' ? 'Processos em aberto' : `Novos processos (${periodLabel})`,
      value: periodo === 'total' ? processosCount : processosFiltrados.length,
      icon: <Layout size={18} />,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50',
      border: 'border-indigo-100',
      sub: periodo === 'total' ? 'Workflows ativos' : 'Iniciados no período',
      badge: false
    },
    {
      id: 'tarefas-escritorio',
      label: periodo === 'total' ? 'Tarefas abertas' : `Novas tarefas (${periodLabel})`,
      value: periodo === 'total' ? listaTarefas.filter(t => t.status !== 'concluido').length : tarefasFiltradas.length,
      icon: <ListChecks size={18} />,
      color: 'text-violet-600',
      bg: 'bg-violet-50',
      border: 'border-violet-100',
      sub: periodo === 'total' ? 'Ações internas pendentes' : 'Criadas no período',
      badge: false
    },
  ];

  const popularTools = [
    { label: 'Novo Processo', sub: 'Serviços', action: () => onNavigate('processos', { action: 'new' }) },
    { label: 'Central de Trabalho', sub: 'Agenda operacional', action: () => setActiveTab('central_trabalho') },
    { label: 'Utilitários de Escritório', sub: 'PDF, XML e Dados', action: () => onNavigate('ferramentas-pdf') },
    { label: 'Financeiro', sub: 'Gestão de Caixa', action: () => onNavigate('financeiro') },
  ];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-800 tracking-tight">
              {activeTab === 'visao_geral' ? 'Painel de Controle' : 'Central de Trabalho'}
            </h2>
            {activeTab === 'visao_geral' ? (
              <PageHelp
                title="Painel de Controle"
                description="Apresenta um resumo da operação do escritório, com indicadores, atalhos e os vencimentos que exigem atenção."
                items={[
                  'Os números acompanham o período selecionado.',
                  'O calendário permite abrir as obrigações diretamente.',
                  'Use a aba Central de Trabalho para ver obrigações, processos e tarefas em uma única fila.',
                ]}
              />
            ) : (
              <PageHelp
                title="Central de Trabalho"
                description="Reúne em uma única agenda tudo o que exige atenção do escritório, sem substituir os módulos de origem."
                items={[
                  'Obrigações aparecem pela data de vencimento.',
                  'Processos aparecem pela próxima etapa pendente.',
                  'Tarefas pontuais aparecem pelo prazo definido pela equipe.',
                ]}
              />
            )}
          </div>
          <p className="text-[10px] text-slate-500 mt-0.5 font-medium">
            {activeTab === 'visao_geral'
              ? 'Resumo operacional em tempo real e cronograma de vencimentos.'
              : 'Obrigações, próximas etapas de processos e tarefas em uma única agenda.'}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-3">
          {/* Abas do Painel: Visão Geral | Central de Trabalho */}
          <div className="inline-flex bg-slate-100/90 p-1 rounded-xl border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('visao_geral')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'visao_geral'
                  ? 'bg-white text-blue-600 shadow-sm border border-slate-100'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
              }`}
            >
              <LayoutGrid size={14} />
              Visão Geral
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('central_trabalho')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'central_trabalho'
                  ? 'bg-white text-blue-600 shadow-sm border border-slate-100'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
              }`}
            >
              <CalendarRange size={14} />
              Central de Trabalho
            </button>
          </div>

          {activeTab === 'visao_geral' ? (
            <>
              {atrasadasCount > 0 && (
                <button
                  onClick={() => onNavigate('obrigacoes', { filter: 'vencidas' })}
                  className="flex items-center gap-3 px-4 py-2 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 animate-pulse hover:bg-rose-100 transition-all group"
                >
                  <div className="size-8 bg-rose-600 rounded-lg flex items-center justify-center text-white shrink-0 shadow-sm shadow-rose-200">
                    <Clock size={16} />
                  </div>
                  <div className="text-left">
                    <p className="text-[9px] font-bold text-slate-500 leading-none mb-0.5">Atenção crítica</p>
                    <p className="text-[11px] font-semibold leading-none">{atrasadasCount} obrigações estão em atraso</p>
                  </div>
                </button>
              )}

              {/* Filtro de Período Alinhado ao Cabeçalho */}
              <div className="flex bg-slate-100/80 p-1 rounded-xl border border-slate-200 shadow-sm overflow-x-auto no-scrollbar">
                {[
                  { id: 'total', label: 'Tudo' },
                  { id: 'hoje', label: 'Hoje' },
                  { id: 'semana', label: 'Semana' },
                  { id: 'mes', label: 'Mês' },
                  { id: 'ano', label: 'Ano' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setPeriodo(opt.id as any)}
                    className={`whitespace-nowrap flex items-center gap-1.5 text-[10px] font-semibold px-4 py-1.5 rounded-lg transition-all ${periodo === opt.id
                      ? 'bg-white text-blue-600 shadow-sm border border-slate-100'
                      : 'text-slate-500 hover:text-slate-800 hover:bg-white/50'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('tarefas-escritorio')}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 active:scale-95"
            >
              <ListChecks size={16} />
              Nova tarefa
            </button>
          )}
        </div>
      </div>

      {activeTab === 'central_trabalho' ? (
        <CentralTrabalho onNavigate={onNavigate} embedded />
      ) : (
        <>
          {/* KPI Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {stats.map((stat, idx) => (
              <div
                key={idx}
                onClick={() => {
                  if (stat.id === 'obrigacoes') onNavigate('obrigacoes', { filter: 'pending' });
                  else if (stat.id === 'clientes') onNavigate('clientes');
                  else if (stat.id === 'processos') onNavigate('processos');
                  else if (stat.id === 'tarefas-escritorio') onNavigate('tarefas-escritorio');
                }}
                className={`
                  bg-white border border-slate-200 rounded-xl p-4 transition-all duration-300 group flex flex-col justify-between relative overflow-hidden
                  ${stat.id !== 'faturamento' ? 'cursor-pointer hover:border-blue-300 hover:shadow-xl hover:shadow-blue-200/20 active:scale-[0.98]' : 'hover:border-slate-300'}
                `}
              >
                <div className="absolute top-0 right-0 p-4 opacity-70 group-hover:opacity-100 transition-opacity group-hover:scale-110 duration-500">
                  <div className={`p-2 rounded-xl ${stat.bg} ${stat.border} border shadow-sm`}>
                    <div className={stat.color}>{stat.icon}</div>
                  </div>
                </div>
                <div className="relative z-10 w-3/4">
                  <p className="text-[9px] font-semibold text-slate-400 mb-2">{stat.label}</p>
                  <p className="text-xl font-bold text-slate-900 tracking-tight mb-3">{stat.value}</p>
                </div>
                <div className="relative z-10 mt-auto flex items-center gap-2">
                  {stat.badge ? (
                    <span className={`inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold ${stat.color} ${stat.bg} border ${stat.border}`}>{stat.sub}</span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-500">{stat.sub}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Acesso Rápido */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {popularTools.map((item, idx) => (
              <button
                key={idx}
                onClick={item.action}
                className="bg-gradient-to-tr from-white to-slate-50 border border-slate-200 p-3.5 rounded-xl hover:border-slate-300 hover:shadow-lg hover:shadow-slate-200/50 transition-all duration-300 text-left flex flex-col gap-1 relative overflow-hidden group cursor-pointer z-20"
              >
                <div className="absolute -right-6 -top-6 w-24 h-24 bg-slate-100/50 rounded-full group-hover:scale-150 transition-transform duration-700 opacity-50 pointer-events-none"></div>
                <p className="text-sm font-bold text-slate-800 group-hover:text-blue-600 transition-colors z-10 relative">{item.label}</p>
                <p className="text-[10px] font-medium text-slate-400 z-10 relative">{item.sub}</p>
              </button>
            ))}
          </div>

          {/* Seção do Calendário de Obrigações */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 ">Cronograma de Obrigações</h3>
                  <p className="text-[10px] text-slate-400 font-medium">Gestão de Prazos e Conformidade</p>
                </div>
              </div>
              <button
                onClick={() => onNavigate('obrigacoes')}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-50 hover:bg-blue-600 hover:text-white border border-slate-200 hover:border-blue-500 rounded-xl transition-all shadow-sm flex items-center gap-2"
              >
                Acessar Módulo
                <BarChart3 size={14} />
              </button>
            </div>

            <DashboardCalendar
              obrigacoes={obrigacoesBase}
              clientes={listaClientes}
              onObrigacaoClick={(obrigacao) => {
                if (obrigacao.id === 'OVERDUE_SCROLL') {
                  onNavigate('obrigacoes', { filter: 'vencidas' });
                } else {
                  onNavigate('obrigacoes', { selectedObrigacao: obrigacao });
                }
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}
