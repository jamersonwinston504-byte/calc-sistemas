import { useState, useEffect, useMemo } from 'react';
import {
  collection, query, where, orderBy, onSnapshot
} from 'firebase/firestore';
import {
  CalendarDays, List, LogOut, History, ChevronLeft, ChevronRight, X,
  MessageCircle, ExternalLink, Building2, PlayCircle, Briefcase,
  Bell, Search, User, AlertCircle, Clock, CheckCircle2, Play,
  FileText, Download, Users
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { TributoCalendario, PageName, Processo, MemoriaCalculoPortal } from '../types';
import TributoCard from '../components/TributoCard';
import CalendarioMes from '../components/CalendarioMes';
import CalculadorasPortal from '../components/CalculadorasPortal';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

function resolverStatusPortal(t: any): 'disponivel' | 'processamento' | 'aguardando' {
  if (t.status === 'concluido') return 'disponivel';
  if (t.status === 'aguardando_cliente') return 'aguardando';
  return 'processamento';
}

function formatarDia(dia: number, mes: number, ano: number): string {
  return `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`;
}

function getStatusHistorico(t: any): 'pago' | 'vencido' | 'em_aberto' {
  if (t.pagoPeloCliente || t.status === 'pago') return 'pago';
  if (!t.dataVencimento) return 'em_aberto';
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const venc = new Date(t.dataVencimento + 'T00:00:00');
  if (venc < hoje) return 'vencido';
  return 'em_aberto';
}

function formatMoeda(v?: number): string {
  return v != null ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '-';
}

function formatDataBR(s?: string): string {
  return s ? new Date(s + 'T00:00:00').toLocaleDateString('pt-BR') : '-';
}

function formatCompetencia(t: any): string {
  return t.competencia || t.mesCompetencia || (t.dataVencimento ? t.dataVencimento.slice(0, 7) : '-');
}

interface DashboardProps {
  onNavigate: (page: PageName) => void;
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const { currentUser, clienteData, activeClienteData, empresasDisponiveis, setActiveClienteId, officeData } = useAuth();
  const [obrigacoes, setObrigacoes] = useState<any[]>([]);
  const [taxes, setTaxes] = useState<any[]>([]);
  const [processos, setProcessos] = useState<Processo[]>([]);
  const [activeTab, setActiveTab] = useState<'obrigacoes' | 'processos' | 'documentos' | 'calculadoras'>('obrigacoes');
  const [abaObrigacoes, setAbaObrigacoes] = useState<'agenda' | 'historico'>('agenda');
  const [abaProcessos, setAbaProcessos] = useState<'ativos' | 'concluidos'>('ativos');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'disponivel' | 'processamento' | 'aguardando'>('todos');
  const [documentos, setDocumentos] = useState<any[]>([]);
  const [memoriasCalculo, setMemoriasCalculo] = useState<MemoriaCalculoPortal[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  // Histórico filters
  const [buscaH, setBuscaH] = useState('');
  const [filtroAnoH, setFiltroAnoH] = useState('');
  const [filtroMesH, setFiltroMesH] = useState('');
  const [filtroStatusH, setFiltroStatusH] = useState<'todos' | 'pago' | 'vencido' | 'em_aberto'>('todos');

  // Helper para dias para vencer
  const getVencimentoInfo = (dateStr?: string) => {
    if (!dateStr) return null;
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const venc = new Date(dateStr + 'T00:00:00');
    const dias = Math.round((venc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));

    if (dias < 0) return { label: 'Vencido', color: 'text-rose-600 bg-rose-50 border-rose-100' };
    if (dias === 0) return { label: 'Vence Hoje', color: 'text-amber-600 bg-amber-50 border-amber-100' };
    return { label: `${dias} dias`, color: 'text-blue-600 bg-blue-50 border-blue-100' };
  };

  const [selectedTributo, setSelectedTributo] = useState<TributoCalendario | null>(null);

  const hoje = new Date();
  const [mesSelecionado, setMesSelecionado] = useState(hoje.getMonth() + 1);
  const [anoSelecionado, setAnoSelecionado] = useState(hoje.getFullYear());

  const [diaFiltro, setDiaFiltro] = useState<number | null>(null);

  useEffect(() => {
    if (!currentUser || !activeClienteData) return;

    // 1. Escuta Obrigacoes Fiscais
    const qT = query(
      collection(db, 'obrigacoes'),
      where('clienteId', '==', activeClienteData.clienteId),
      where('exibirPortalCliente', '==', true)
    );
    const unsubT = onSnapshot(qT, snap => {
      setObrigacoes(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    // 2. Escuta Tributos (Calculadoras)
    const qTrib = query(
      collection(db, 'tributos_calendario'),
      where('clienteId', '==', activeClienteData.clienteId)
    );
    const unsubTrib = onSnapshot(qTrib, snap => {
      setTaxes(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    // 3. Escuta Processos
    const qProc = query(
      collection(db, 'processos'),
      where('clienteId', '==', activeClienteData.clienteId),
      where('exibirPortalCliente', '==', true)
    );
    const unsubProc = onSnapshot(qProc, snap => {
      setProcessos(snap.docs.map(d => ({ id: d.id, ...d.data() } as any)));
    });

    // 4. Escuta Documentos (GED)
    const qDocs = query(
      collection(db, 'clientes', activeClienteData.clienteId, 'documentos')
    );
    const unsubDocs = onSnapshot(qDocs, snap => {
      const docsList = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      docsList.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setDocumentos(docsList);
    });

    const qMemorias = query(
      collection(db, 'memorias_calculo_portal'),
      where('clienteId', '==', activeClienteData.clienteId),
      where('contadorUserId', '==', activeClienteData.contadorUserId)
    );
    const unsubMemorias = onSnapshot(qMemorias, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as MemoriaCalculoPortal));
      list.sort((a, b) => (b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0));
      setMemoriasCalculo(list);
    }, err => {
      console.error('Erro ao carregar memórias de cálculo:', err);
      setMemoriasCalculo([]);
    });

    return () => {
      unsubT();
      unsubTrib();
      unsubProc();
      unsubDocs();
      unsubMemorias();
    };
  }, [currentUser, activeClienteData]);

  const tributos = [...obrigacoes, ...taxes];

  const tributosMes = tributos.filter(t => {
    if (!t.dataVencimento) return false;
    const [y, m] = t.dataVencimento.split('-').map(Number);
    return y === anoSelecionado && m === mesSelecionado;
  });

  const tributosFiltrados = tributosMes.filter(t => {
    const s = resolverStatusPortal(t);
    if (filtroStatus !== 'todos' && s !== filtroStatus) return false;
    if (diaFiltro) {
      const d = Number(t.dataVencimento.split('-')[2]);
      return d === diaFiltro;
    }
    return true;
  });



  const contadores = {
    aguardando: tributosMes.filter(t => resolverStatusPortal(t) === 'aguardando').length,
    processamento: tributosMes.filter(t => resolverStatusPortal(t) === 'processamento').length,
    disponivel: tributosMes.filter(t => resolverStatusPortal(t) === 'disponivel').length,
  };

  // Histórico computed values
  const anosDisponiveis = useMemo(() => {
    const set = new Set(tributos.map(t => t.dataVencimento?.split('-')[0]).filter(Boolean) as string[]);
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [tributos]);

  const qtdVencidos = useMemo(() =>
    tributos.filter(t => getStatusHistorico(t) === 'vencido').length,
    [tributos]);

  const tributosFiltradosH = useMemo(() => {
    return tributos.filter(t => {
      const statusH = getStatusHistorico(t);
      if (filtroStatusH !== 'todos' && statusH !== filtroStatusH) return false;
      if (filtroAnoH && t.dataVencimento && !t.dataVencimento.startsWith(filtroAnoH)) return false;
      if (filtroMesH && t.dataVencimento) {
        const mes = t.dataVencimento.split('-')[1];
        if (mes !== String(filtroMesH).padStart(2, '0')) return false;
      }
      if (buscaH.trim()) {
        const b = buscaH.toLowerCase();
        const titulo = (t.titulo || '').toLowerCase();
        const comp = formatCompetencia(t).toLowerCase();
        if (!titulo.includes(b) && !comp.includes(b)) return false;
      }
      return true;
    }).sort((a, b) => (b.dataVencimento || '').localeCompare(a.dataVencimento || ''));
  }, [tributos, filtroStatusH, filtroAnoH, filtroMesH, buscaH]);

  const calcularProgresso = (p: Processo) => {
    const total = p.etapas?.length || 0;
    if (total === 0) return 0;
    const concluidas = p.etapas?.filter(e => e.concluido).length || 0;
    return Math.round((concluidas / total) * 100);
  };

  const navegarMes = (delta: number) => {
    let m = mesSelecionado + delta;
    let a = anoSelecionado;
    if (m > 12) { m = 1; a++; }
    if (m < 1) { m = 12; a--; }
    setMesSelecionado(m);
    setAnoSelecionado(a);
    setDiaFiltro(null);
  };

  // Limpa o número do WhatsApp para o link
  const rawWhatsapp = officeData?.whatsapp || '';
  let cleaned = rawWhatsapp.replace(/\D/g, '');
  if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
  if (cleaned.length > 0 && cleaned.length <= 11) cleaned = '55' + cleaned;
  const linkWhats = cleaned ? `https://wa.me/${cleaned}` : '';

  const handleAbrirSuporte = () => {
    if (!linkWhats) {
      alert("WhatsApp não configurado pelo escritório.");
      return;
    }
    window.open(linkWhats, '_blank');
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 pb-20">
      {/* Header White-Label Premium */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 h-20 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-6 h-full flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-4">
              {officeData?.logoUrl ? (
                <img src={officeData.logoUrl} alt="Logo" className="h-12 w-auto object-contain" />
              ) : (
                <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-blue-100">
                  <Building2 size={24} />
                </div>
              )}
              <div>
                <h1 className="text-sm font-bold text-slate-900 leading-none">
                  {officeData?.companyName || 'Calc Contabilidade'}
                </h1>
                <p className="text-[10px] font-semibold text-blue-600 mt-1.5 flex items-center gap-2">
                  Portal do Cliente
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigate('historico')}
                className="w-10 h-10 flex items-center justify-center bg-slate-50 border border-slate-200 text-slate-400 rounded-lg hover:bg-slate-100 hover:text-blue-600 transition-all"
                title="Notificações"
              >
                <Bell size={18} />
              </button>
              <div className="h-8 w-[1px] bg-slate-200 mx-2" />
              <div className="flex items-center gap-4">
                <div className="hidden sm:block text-right">
                  {empresasDisponiveis.length > 1 ? (
                    <select
                      value={activeClienteData?.clienteId || ''}
                      onChange={e => setActiveClienteId(e.target.value)}
                      className="max-w-[300px] text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded-lg px-2 py-1 outline-none focus:border-blue-400"
                    >
                      {empresasDisponiveis.map(empresa => (
                        <option key={empresa.clienteId} value={empresa.clienteId}>{empresa.nomeEmpresa}</option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs font-bold text-slate-900 leading-none truncate max-w-[300px]">{activeClienteData?.nomeEmpresa || 'Minha Empresa'}</p>
                  )}
                  <p className="text-[10px] font-semibold text-slate-400 mt-1">{activeClienteData?.cnpj || 'Painel de Controle'}</p>
                </div>
                <button
                  onClick={() => signOut(auth)}
                  className="flex items-center gap-2 px-4 py-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 rounded-lg transition-all"
                >
                  <LogOut size={18} />
                  <span className="text-xs font-bold hidden md:block">Sair</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 pt-12 pb-32">
        <div className="grid grid-cols-1 gap-10">

          <div className="space-y-8">
            <div className="flex bg-white/60 backdrop-blur-md p-1.5 rounded-lg border border-slate-200 w-fit gap-1 overflow-x-auto scrollbar-none">
              {[
                { id: 'obrigacoes', label: 'Obrigações', icon: CalendarDays },
                { id: 'processos', label: 'Processos', icon: Briefcase },
                { id: 'documentos', label: 'Documentos PDF', icon: FileText },
                { id: 'calculadoras', label: 'Cálculos', icon: FileText },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-semibold text-xs transition-all whitespace-nowrap ${activeTab === tab.id
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                    : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  <tab.icon size={16} />
                  {tab.label}
                </button>
              ))}
              <button
                onClick={() => onNavigate('meu-contador')}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg font-semibold text-xs transition-all whitespace-nowrap text-slate-400 hover:text-slate-600 hover:bg-slate-50"
              >
                <Users size={16} /> Meu Contador
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {activeTab === 'obrigacoes' && (
                  <div className="space-y-6">
                    {/* Sub-tabs: Agenda / Histórico */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setAbaObrigacoes('agenda')}
                        className={`flex items-center gap-2 px-5 py-2 rounded-lg font-semibold text-xs transition-all ${abaObrigacoes === 'agenda'
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                          : 'bg-white text-slate-400 border border-slate-200 hover:text-slate-600 hover:bg-slate-50'
                          }`}
                      >
                        <CalendarDays size={14} /> Agenda
                      </button>
                      <button
                        onClick={() => setAbaObrigacoes('historico')}
                        className={`relative flex items-center gap-2 px-5 py-2 rounded-lg font-semibold text-xs transition-all ${abaObrigacoes === 'historico'
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                          : 'bg-white text-slate-400 border border-slate-200 hover:text-slate-600 hover:bg-slate-50'
                          }`}
                      >
                        <History size={14} /> Histórico
                        {qtdVencidos > 0 && (
                          <span className="ml-1 min-w-[18px] h-[18px] bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center px-1 shadow-sm">
                            {qtdVencidos}
                          </span>
                        )}
                      </button>
                    </div>

                    <AnimatePresence mode="wait">
                      {abaObrigacoes === 'agenda' ? (
                        <motion.div
                          key="agenda"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18 }}
                          className="space-y-8"
                        >
                          {/* Filtro de Período */}
                          <div className="flex items-center justify-between bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                            <div className="flex items-center gap-4">
                              <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600">
                                <CalendarDays size={20} />
                              </div>
                              <div>
                                <h3 className="font-bold text-slate-900 text-sm">Agenda de obrigações</h3>
                                <p className="text-[10px] text-slate-400 font-semibold">{MESES[mesSelecionado - 1]} {anoSelecionado}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-lg">
                              <button onClick={() => navegarMes(-1)} className="p-2 rounded-md hover:bg-white hover:shadow-sm text-slate-400 hover:text-blue-600 transition-all active:scale-95">
                                <ChevronLeft size={18} />
                              </button>
                              <div className="px-4 text-center min-w-[120px]">
                                <p className="text-[10px] font-semibold text-slate-900">{MESES[mesSelecionado - 1]}</p>
                              </div>
                              <button onClick={() => navegarMes(1)} className="p-2 rounded-md hover:bg-white hover:shadow-sm text-slate-400 hover:text-blue-600 transition-all active:scale-95">
                                <ChevronRight size={18} />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                            <div className="xl:col-span-5 space-y-6">
                              <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-sm">
                                <CalendarioMes
                                  ano={anoSelecionado}
                                  mes={mesSelecionado}
                                  tributos={tributosMes}
                                  onDiaClick={(d) => setDiaFiltro(diaFiltro === d ? null : d)}
                                  diaSelecionado={diaFiltro}
                                />
                              </div>
                              <div className="flex items-center gap-6 px-2">
                                <div className="flex items-center gap-2">
                                  <div className="w-2 h-2 rounded-full bg-rose-500" />
                                  <span className="text-[10px] font-semibold text-slate-400">Pendência</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="w-2 h-2 rounded-full bg-amber-400" />
                                  <span className="text-[10px] font-semibold text-slate-400">Escritório</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                                  <span className="text-[10px] font-semibold text-slate-400">Disponível</span>
                                </div>
                              </div>
                            </div>

                            <div className="xl:col-span-7 flex flex-col gap-4">
                              <div className="flex items-center justify-between px-1">
                                <h3 className="text-xs font-bold text-slate-500">Próximos vencimentos</h3>
                              </div>
                              <div className="space-y-4">
                                {tributosFiltrados.length === 0 ? (
                                  <div className="bg-white border border-dashed border-slate-200 rounded-lg py-20 text-center px-6 shadow-sm">
                                    <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-200">
                                      <X size={24} />
                                    </div>
                                    <p className="text-xs text-slate-400 font-semibold">Nada para este período.</p>
                                  </div>
                                ) : (
                                  tributosFiltrados.map(t => (
                                    <div key={t.id} onClick={() => setSelectedTributo(t)} className="cursor-pointer">
                                      <TributoCard tributo={t} compact />
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="historico"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.18 }}
                          className="space-y-5"
                        >
                          {/* Filtros */}
                          <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm">
                            <div className="flex flex-wrap items-center gap-3">
                              {/* Busca */}
                              <div className="relative flex-1 min-w-[160px]">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="text"
                                  placeholder="Buscar obrigação..."
                                  value={buscaH}
                                  onChange={e => setBuscaH(e.target.value)}
                                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-400 focus:bg-white transition-all"
                                />
                              </div>
                              {/* Ano */}
                              <select
                                value={filtroAnoH}
                                onChange={e => setFiltroAnoH(e.target.value)}
                                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 focus:outline-none focus:border-blue-400 transition-all"
                              >
                                <option value="">Todos os anos</option>
                                {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
                              </select>
                              {/* Mês */}
                              <select
                                value={filtroMesH}
                                onChange={e => setFiltroMesH(e.target.value)}
                                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 focus:outline-none focus:border-blue-400 transition-all"
                              >
                                <option value="">Todos os meses</option>
                                {MESES.map((m, i) => (
                                  <option key={i + 1} value={String(i + 1).padStart(2, '0')}>{m}</option>
                                ))}
                              </select>
                              {/* Status */}
                              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
                                {(['todos', 'pago', 'vencido', 'em_aberto'] as const).map(s => (
                                  <button
                                    key={s}
                                    onClick={() => setFiltroStatusH(s)}
                                    className={`px-3 py-1.5 rounded-md text-[10px] font-semibold transition-all ${filtroStatusH === s
                                      ? s === 'vencido'
                                        ? 'bg-rose-500 text-white'
                                        : s === 'pago'
                                          ? 'bg-emerald-500 text-white'
                                          : s === 'em_aberto'
                                            ? 'bg-blue-500 text-white'
                                            : 'bg-slate-700 text-white'
                                      : 'text-slate-400 hover:text-slate-600'
                                      }`}
                                  >
                                    {s === 'todos' ? 'Todos' : s === 'pago' ? 'Pago' : s === 'vencido' ? 'Vencido' : 'Em Aberto'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Tabela Desktop */}
                          <div className="hidden sm:block bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
                            {tributosFiltradosH.length === 0 ? (
                              <div className="py-20 text-center">
                                <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-200">
                                  <FileText size={24} />
                                </div>
                                <p className="text-xs font-semibold text-slate-400">Nenhuma obrigação encontrada</p>
                              </div>
                            ) : (
                              <table className="w-full text-left">
                                <thead>
                                  <tr className="border-b border-slate-100 bg-slate-50">
                                    <th className="px-6 py-4 text-[10px] font-semibold text-slate-400">Documento</th>
                                    <th className="px-4 py-4 text-[10px] font-semibold text-slate-400">Competência</th>
                                    <th className="px-4 py-4 text-[10px] font-semibold text-slate-400">Vencimento</th>
                                    <th className="px-4 py-4 text-[10px] font-semibold text-slate-400">Valor</th>
                                    <th className="px-4 py-4 text-[10px] font-semibold text-slate-400">Status</th>
                                    <th className="px-4 py-4 text-[10px] font-semibold text-slate-400">Ações</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                  {tributosFiltradosH.map(t => {
                                    const stH = getStatusHistorico(t);
                                    return (
                                      <tr key={t.id} className="hover:bg-slate-50/60 transition-colors group">
                                        <td className="px-6 py-4">
                                          <p className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors">{t.titulo || '-'}</p>
                                        </td>
                                        <td className="px-4 py-4 text-xs font-medium text-slate-500">{formatCompetencia(t)}</td>
                                        <td className="px-4 py-4 text-xs font-medium text-slate-500">{formatDataBR(t.dataVencimento)}</td>
                                        <td className="px-4 py-4 text-xs font-bold text-slate-700">{formatMoeda(t.valorApurado)}</td>
                                        <td className="px-4 py-4">
                                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${stH === 'pago'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                                            : stH === 'vencido'
                                              ? 'bg-rose-50 text-rose-700 border-rose-100'
                                              : 'bg-blue-50 text-blue-700 border-blue-100'
                                            }`}>
                                            {stH === 'pago' ? <CheckCircle2 size={10} /> : stH === 'vencido' ? <AlertCircle size={10} /> : <Clock size={10} />}
                                            {stH === 'pago' ? 'Pago' : stH === 'vencido' ? 'Vencido' : 'Em Aberto'}
                                          </span>
                                        </td>
                                        <td className="px-4 py-4">
                                          <div className="flex items-center gap-2">
                                            {t.comprovanteUrl && (
                                              <a href={t.comprovanteUrl} target="_blank" rel="noreferrer"
                                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                                                title="Baixar Comprovante">
                                                <Download size={15} />
                                              </a>
                                            )}
                                            {t.linkDocumento && (
                                              <a href={t.linkDocumento} target="_blank" rel="noreferrer"
                                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                                                title="Ver Documento">
                                                <ExternalLink size={15} />
                                              </a>
                                            )}
                                            {!t.comprovanteUrl && !t.linkDocumento && (
                                              <span className="text-[10px] text-slate-300 font-medium">—</span>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </div>

                          {/* Cards Mobile */}
                          <div className="sm:hidden space-y-3">
                            {tributosFiltradosH.length === 0 ? (
                              <div className="bg-white border border-dashed border-slate-200 rounded-lg py-14 text-center">
                                <p className="text-xs font-semibold text-slate-400">Nenhuma obrigação encontrada</p>
                              </div>
                            ) : (
                              tributosFiltradosH.map(t => {
                                const stH = getStatusHistorico(t);
                                return (
                                  <div key={t.id} className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                      <p className="text-xs font-bold text-slate-800 flex-1">{t.titulo || '-'}</p>
                                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold shrink-0 ${stH === 'pago'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : stH === 'vencido'
                                          ? 'bg-rose-50 text-rose-700'
                                          : 'bg-blue-50 text-blue-700'
                                        }`}>
                                        {stH === 'pago' ? 'Pago' : stH === 'vencido' ? 'Vencido' : 'Em Aberto'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-4 text-[10px] font-semibold text-slate-400">
                                      <span>Comp: {formatCompetencia(t)}</span>
                                      <span>Venc: {formatDataBR(t.dataVencimento)}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span className="text-sm font-bold text-slate-800">{formatMoeda(t.valorApurado)}</span>
                                      <div className="flex items-center gap-2">
                                        {t.comprovanteUrl && (
                                          <a href={t.comprovanteUrl} target="_blank" rel="noreferrer"
                                            className="p-2 bg-slate-50 text-slate-500 hover:text-blue-600 rounded-lg transition-all">
                                            <Download size={14} />
                                          </a>
                                        )}
                                        {t.linkDocumento && (
                                          <a href={t.linkDocumento} target="_blank" rel="noreferrer"
                                            className="p-2 bg-slate-50 text-slate-500 hover:text-blue-600 rounded-lg transition-all">
                                            <ExternalLink size={14} />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>

                          {tributosFiltradosH.length > 0 && (
                            <p className="text-[10px] font-semibold text-slate-400 text-center">
                              {tributosFiltradosH.length} obrigaç{tributosFiltradosH.length === 1 ? 'ão' : 'ões'} encontrada{tributosFiltradosH.length === 1 ? '' : 's'}
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {activeTab === 'processos' && (
                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
                    <div className="px-8 py-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Acompanhamento de processos</h3>
                        <p className="text-[10px] text-slate-400 font-semibold mt-1">Evolução detalhada dos serviços contratados</p>
                      </div>

                      <div className="flex bg-slate-100 p-1 rounded-lg gap-1">
                        <button
                          onClick={() => setAbaProcessos('ativos')}
                          className={`px-4 py-1.5 rounded-md text-[10px] font-semibold transition-all ${abaProcessos === 'ativos' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          Em Andamento
                        </button>
                        <button
                          onClick={() => setAbaProcessos('concluidos')}
                          className={`px-4 py-1.5 rounded-md text-[10px] font-semibold transition-all ${abaProcessos === 'concluidos' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          Concluídos
                        </button>
                      </div>
                    </div>
                    <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                      {processos.filter(p => {
                        const prog = calcularProgresso(p);
                        return abaProcessos === 'ativos' ? prog < 100 : prog === 100;
                      }).length === 0 ? (
                        <div className="col-span-full py-20 text-center">
                          <p className="text-slate-400 text-sm font-medium italic">Nenhum processo {abaProcessos === 'ativos' ? 'em andamento' : 'concluído'} no momento.</p>
                        </div>
                      ) : (
                        processos.filter(p => {
                          const prog = calcularProgresso(p);
                          return abaProcessos === 'ativos' ? prog < 100 : prog === 100;
                        }).map(p => {
                          const progresso = calcularProgresso(p);
                          return (
                            <div key={p.id} className="p-6 border border-slate-100 rounded-lg hover:border-blue-200 transition-all bg-slate-50/20 group">
                              <div className="flex items-center justify-between mb-4">
                                <h4 className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors">{p.titulo}</h4>
                                <span className={`text-xs font-bold ${progresso === 100 ? 'text-emerald-500' : 'text-blue-600'}`}>{progresso}%</span>
                              </div>
                              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mb-5">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${progresso}%` }}
                                  className={`h-full ${progresso === 100 ? 'bg-emerald-500' : 'bg-blue-600'}`}
                                />
                              </div>
                              <div className="space-y-3">
                                {p.etapas?.map((e, idx) => (
                                  <div key={idx} className="flex items-center gap-3">
                                    <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${e.concluido ? 'bg-emerald-500 text-white shadow-sm' : 'bg-slate-100 text-slate-300'}`}>
                                      {e.concluido ? <CheckCircle2 size={10} /> : <div className="w-1.5 h-1.5 bg-current rounded-full" />}
                                    </div>
                                    <span className={`text-[10px] font-semibold ${e.concluido ? 'text-slate-600' : 'text-slate-400'}`}>{e.titulo}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'documentos' && (
                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
                    <div className="px-8 py-6 border-b border-slate-100 bg-white">
                      <h3 className="font-bold text-slate-900 text-sm">Pasta digital (GED)</h3>
                      <p className="text-[10px] text-slate-400 font-semibold mt-1">Documentos permanentes e arquivos compartilhados</p>
                    </div>
                    <div className="p-8">
                      {documentos.length === 0 ? (
                        <div className="text-center py-20">
                          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-200">
                            <FileText size={32} />
                          </div>
                          <p className="text-slate-500 font-medium italic">Nenhum documento centralizado ainda.</p>
                        </div>
                      ) : (
                        <div className="space-y-8">
                          {Array.from(new Set(documentos.map(d => d.category || d.categoria || 'Outros'))).map(cat => (
                            <div key={cat} className="space-y-3">
                              <div className="flex items-center gap-3 px-1">
                                <div className="h-[1px] flex-1 bg-slate-100" />
                                <h4 className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">{cat}</h4>
                                <div className="h-[1px] flex-1 bg-slate-100" />
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {documentos.filter(d => (d.category || d.categoria || 'Outros') === cat).map((doc: any) => {
                                  const vencInfo = getVencimentoInfo(doc.dataVencimento);
                                  return (
                                    <div key={doc.id} className="group flex items-center justify-between p-4 bg-white border border-slate-200 rounded-lg hover:border-blue-300 transition-all">
                                      <div className="flex items-center gap-4 min-w-0">
                                        <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400 group-hover:text-blue-600 transition-colors shrink-0">
                                          <FileText size={20} />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-2 mb-0.5">
                                            {vencInfo && (
                                              <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold border ${vencInfo.color}`}>
                                                {vencInfo.label}
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-xs font-bold text-slate-800 truncate group-hover:text-blue-600 transition-colors">{doc.nome}</p>
                                          <p className="text-[9px] text-slate-400 font-semibold">
                                            {doc.dataVencimento ? `Vence em: ${new Date(doc.dataVencimento + 'T00:00:00').toLocaleDateString('pt-BR')}` : 'Uso Permanente'}
                                          </p>
                                        </div>
                                      </div>
                                      <a
                                        href={doc.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="p-2 text-slate-400 hover:text-blue-600 transition-all"
                                      >
                                        <Download size={18} />
                                      </a>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'calculadoras' && (
                  <div className="space-y-8">
                    <CalculadorasPortal memorias={memoriasCalculo} />
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Suporte WhatsApp Minimalista */}
        <div className="fixed bottom-0 left-0 right-0 z-50 p-6 pointer-events-none">
          <div className="max-w-7xl mx-auto flex justify-center sm:justify-end pointer-events-auto">
            <motion.div
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="bg-white/90 border border-slate-200 rounded-xl shadow-2xl p-2 flex items-center backdrop-blur-md"
            >
              <button
                onClick={handleAbrirSuporte}
                className="flex items-center gap-2 bg-[#25D366] hover:bg-[#20bd5a] text-white px-6 py-3 rounded-lg font-bold text-xs transition-all shadow-xl shadow-green-500/20 active:scale-95 group"
              >
                <MessageCircle size={18} className="fill-white/10 group-hover:scale-110 transition-transform" />
                <span>WhatsApp</span>
              </button>
            </motion.div>
          </div>
        </div>
      </main>

      <footer className="pb-32 text-center">
        <p className="text-[9px] text-slate-300 font-semibold opacity-50">Operado por Calc Sistemas</p>
      </footer>

      {/* Modal de Detalhes da Obrigação (Master-Detail) */}
      <AnimatePresence>
        {selectedTributo && (
          <div className="fixed inset-0 flex items-center justify-center z-[200] p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setSelectedTributo(null)}
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg z-[210]"
            >
              <div className="bg-white rounded-xl shadow-2xl overflow-hidden border border-slate-200">
                <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between bg-white">
                  <div>
                    <p className="text-[10px] font-semibold text-slate-400 leading-none mb-1.5">Pasta de documentos</p>
                    <h3 className="font-bold text-slate-900 text-lg">Obrigação mensal</h3>
                  </div>
                  <button
                    onClick={() => setSelectedTributo(null)}
                    className="p-2 hover:bg-slate-50 rounded-xl transition-colors text-slate-400 hover:text-slate-900"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="p-6 bg-white">
                  <TributoCard tributo={selectedTributo} />
                </div>
                <div className="px-8 py-5 bg-slate-50 border-t border-slate-100 flex justify-center">
                  <button
                    onClick={() => setSelectedTributo(null)}
                    className="text-[10px] font-semibold text-slate-400 hover:text-blue-600 transition-colors"
                  >
                    Voltar para a Agenda
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* WhatsApp Fixed Mobile */}
      <a
        href={linkWhats}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-8 right-8 w-16 h-16 bg-blue-600 text-white rounded-xl shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40 lg:hidden shadow-blue-500/40"
      >
        <MessageCircle size={28} />
        <div className="absolute top-0 right-0 w-5 h-5 bg-emerald-500 rounded-full border-4 border-white shadow-sm" />
      </a>
    </div>
  );
}
