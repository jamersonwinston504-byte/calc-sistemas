import { useState, useEffect, useMemo } from 'react';
import PageHelp from '../components/PageHelp';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import {
  TrendingUp, TrendingDown, Plus, X, Check,
  CheckCircle2, Trash2, Pencil, BarChart3,
  AlertTriangle, Clock, Landmark, RefreshCw,
  PiggyBank, Briefcase, LineChart, Wallet, FileBarChart2, Settings2,
  Calendar, FileText, Square, CheckSquare, Lock
} from 'lucide-react';
import {
  collection, addDoc, getDocs, updateDoc, deleteDoc,
  doc, serverTimestamp, query, where, orderBy, setDoc, getDoc
} from 'firebase/firestore';
import { db, auth } from '../services/firebase';
import { sendNotification } from '../services/notificationService';
import { gerarDREPDF, gerarRelatorioMovimentacoesPDF } from '../services/pdfProtocoloService';
import {
  MovimentacaoFinanceira, ContaBancaria, CategoriaFinanceira,
  PLANO_DE_CONTAS_RECEITA, PLANO_DE_CONTAS_DESPESA,
  Page, ReportData, FinanceiroConfig, CategoriaConfig,
  CONFIG_PADRAO_CONTABILIDADE
} from '../types';
import { DREFinanceiro, LinhasDRE } from '../components/DREFinanceiro';
import { FinanceiroSettings } from '../components/FinanceiroSettings';

// ─── Helpers ────────────────────────────────────────────────────────────────
const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const todayISO = () => new Date().toISOString().split('T')[0];
const parseCurrency = (s: string) => parseFloat(s.replace(/\D/g, '')) / 100 || 0;
const toCurrencyStr = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });



const CORES_CONTA = [
  '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b',
  '#10b981', '#06b6d4', '#f97316', '#6366f1',
];

const TIPO_CONTA_LABEL: Record<string, string> = {
  corrente: 'Conta Corrente',
  poupanca: 'Poupança',
  caixa: 'Caixa Interno',
  investimento: 'Investimento',
};

function IconeConta({ tipo, cor, size = 16 }: { tipo: ContaBancaria['tipo']; cor: string; size?: number }) {
  const props = { size, color: cor };
  if (tipo === 'corrente') return <Landmark {...props} />;
  if (tipo === 'poupanca') return <PiggyBank {...props} />;
  if (tipo === 'caixa') return <Wallet {...props} />;
  return <Briefcase {...props} />;
}

// ─── Gráfico de Linha: Previsão de Saldo ────────────────────────────────────
function FluxoCaixaChart({ movs, saldoBase }: { movs: MovimentacaoFinanceira[]; saldoBase: number }) {
  const W = 580, H = 180;
  const PAD = { top: 16, right: 16, bottom: 28, left: 68 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  const pendentes = movs.filter(m => m.status === 'pendente');
  const days = Array.from({ length: 31 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d.toISOString().split('T')[0];
  });

  let balance = saldoBase;
  const points = days.map(day => {
    pendentes.forEach(m => {
      if (m.dataVencimento === day) balance += m.tipo === 'receita' ? m.valor : -m.valor;
    });
    return { day, balance };
  });

  const values = points.map(p => p.balance);
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values, 0);
  const range = maxVal - minVal || 1;

  const toX = (i: number) => PAD.left + (i / (points.length - 1)) * cW;
  const toY = (v: number) => PAD.top + (1 - (v - minVal) / range) * cH;

  const polyline = points.map((p, i) => `${toX(i)},${toY(p.balance)}`).join(' ');
  const zeroY = toY(0);
  const showZero = zeroY >= PAD.top && zeroY <= PAD.top + cH;
  const yTicks = [minVal, minVal + range / 2, maxVal];
  const xTicks = points.filter((_, i) => i % 5 === 0);
  const labelV = (v: number) => {
    if (Math.abs(v) >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
    if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(0)}k`;
    return v.toFixed(0);
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 180 }}>
      <defs>
        <linearGradient id="fluxoGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
        </linearGradient>
      </defs>
      {yTicks.map((v, i) => (
        <g key={i}>
          <line x1={PAD.left} y1={toY(v)} x2={W - PAD.right} y2={toY(v)} stroke="#f1f5f9" strokeWidth="1" />
          <text x={PAD.left - 5} y={toY(v) + 4} textAnchor="end" fontSize="9" fill="#94a3b8">{labelV(v)}</text>
        </g>
      ))}
      {showZero && <line x1={PAD.left} y1={zeroY} x2={W - PAD.right} y2={zeroY} stroke="#ef4444" strokeWidth="1" strokeDasharray="4,3" opacity="0.6" />}
      {xTicks.map(p => {
        const idx = points.indexOf(p);
        const d = new Date(p.day + 'T00:00:00');
        return <text key={p.day} x={toX(idx)} y={H - 4} textAnchor="middle" fontSize="9" fill="#94a3b8">{`${d.getDate()}/${d.getMonth() + 1}`}</text>;
      })}
      <polygon points={`${PAD.left},${PAD.top + cH} ${polyline} ${W - PAD.right},${PAD.top + cH}`} fill="url(#fluxoGrad)" />
      <polyline points={polyline} fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={toX(0)} cy={toY(points[0].balance)} r="4" fill="#3b82f6" />
    </svg>
  );
}

// ─── Gráfico de Barras: Receitas vs Despesas 12 meses ───────────────────────
function ReceitasDespesasChart({ movs }: { movs: MovimentacaoFinanceira[] }) {
  const W = 580, H = 180;
  const PAD = { top: 20, right: 16, bottom: 28, left: 68 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (11 - i));
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
      receita: 0, despesa: 0,
    };
  });

  movs.forEach(m => {
    const dataRef = m.dataPagamento || m.dataVencimento;
    const mk = dataRef.slice(0, 7);
    const idx = months.findIndex(mo => mo.key === mk);
    if (idx === -1) return;

    // Se regime de caixa, só conta se estiver pago
    // (A variável 'regime' precisaria ser passada aqui, ou filtramos movs antes)
    if (m.tipo === 'receita') months[idx].receita += m.valor;
    else months[idx].despesa += m.valor;
  });

  const maxVal = Math.max(...months.flatMap(m => [m.receita, m.despesa]), 1);
  const groupW = cW / 12;
  const barW = groupW * 0.33;
  const gap = groupW * 0.06;
  const labelV = (v: number) => {
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
    if (v >= 1000) return `${(v / 1000).toFixed(0)}k`;
    return v.toFixed(0);
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 180 }}>
      {[0, 0.5, 1].map((pct, i) => {
        const y = PAD.top + (1 - pct) * cH;
        return (
          <g key={i}>
            <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="#f1f5f9" strokeWidth="1" />
            <text x={PAD.left - 5} y={y + 4} textAnchor="end" fontSize="9" fill="#94a3b8">{labelV(maxVal * pct)}</text>
          </g>
        );
      })}
      {months.map((m, i) => {
        const x = PAD.left + i * groupW;
        const recH = (m.receita / maxVal) * cH;
        const despH = (m.despesa / maxVal) * cH;
        return (
          <g key={m.key}>
            <rect x={x + gap} y={PAD.top + cH - recH} width={barW} height={recH} fill="#22c55e" rx="2" opacity="0.85" />
            <rect x={x + gap + barW + gap} y={PAD.top + cH - despH} width={barW} height={despH} fill="#ef4444" rx="2" opacity="0.85" />
            <text x={x + groupW / 2} y={H - 4} textAnchor="middle" fontSize="9" fill="#94a3b8">{m.label}</text>
          </g>
        );
      })}
      <rect x={PAD.left} y={2} width={8} height={8} fill="#22c55e" rx="1" />
      <text x={PAD.left + 11} y={9} fontSize="9" fill="#64748b">Receitas</text>
      <rect x={PAD.left + 68} y={2} width={8} height={8} fill="#ef4444" rx="1" />
      <text x={PAD.left + 80} y={9} fontSize="9" fill="#64748b">Despesas</text>
    </svg>
  );
}

// ─── Modal Conta Bancária ─────────────────────────────────────────────────────
function ModalConta({
  conta, onSalvar, onFechar,
}: {
  conta?: ContaBancaria;
  onSalvar: (data: Omit<ContaBancaria, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  onFechar: () => void;
}) {
  const [nome, setNome] = useState(conta?.nome ?? '');
  const [tipo, setTipo] = useState<ContaBancaria['tipo']>(conta?.tipo ?? 'corrente');
  const [saldoStr, setSaldoStr] = useState(toCurrencyStr(conta?.saldoInicial ?? 0));
  const [cor, setCor] = useState(conta?.cor ?? CORES_CONTA[0]);
  const [salvando, setSalvando] = useState(false);

  const handleSalvar = async () => {
    if (!nome.trim()) return;
    setSalvando(true);
    try {
      const saldo = parseCurrency(saldoStr);
      await onSalvar({ nome: nome.trim(), tipo, saldoInicial: saldo, cor });
    } catch (error: any) {
      console.error('Erro detalhado ao salvar conta:', error);
      alert(`Erro ao salvar conta: ${error.message || 'Verifique sua conexão e tente novamente.'}`);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/40 z-40" onClick={onFechar} />
      <motion.div initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm pointer-events-auto">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Landmark size={17} className="text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">{conta ? 'Editar conta' : 'Nova conta'}</h2>
            </div>
            <button onClick={onFechar} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <label className="text-[10px] font-bold text-slate-500 block mb-1">Nome da conta</label>
              <input type="text" value={nome} onChange={e => setNome(e.target.value)}
                placeholder="Ex: Banco Inter, Caixa Escritório"
                className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">Tipo</label>
                <select value={tipo} onChange={e => setTipo(e.target.value as ContaBancaria['tipo'])}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white">
                  <option value="corrente">Conta corrente</option>
                  <option value="poupanca">Poupança</option>
                  <option value="caixa">Caixa interno</option>
                  <option value="investimento">Investimento</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">Saldo inicial</label>
                <input type="text" value={saldoStr} onChange={e => setSaldoStr(toCurrencyStr(parseCurrency(e.target.value)))}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
              </div>
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-500 block mb-2">Cor</label>
              <div className="flex gap-2 flex-wrap">
                {CORES_CONTA.map(c => (
                  <button key={c} onClick={() => setCor(c)}
                    className={`size-7 rounded-full transition-transform ${cor === c ? 'ring-2 ring-offset-2 ring-blue-400 scale-110' : 'hover:scale-105'}`}
                    style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
          </div>
          <div className="flex gap-2 justify-end px-6 pb-5">
            <button onClick={onFechar} className="text-xs font-bold text-slate-500 hover:text-slate-700 px-4 py-2 rounded-xl">Cancelar</button>
            <button onClick={handleSalvar} disabled={salvando || !nome.trim()}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold px-5 py-2 rounded-xl">
              {salvando ? <div className="size-3 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : <Check size={13} />}
              Salvar
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
}

// ─── Página Principal ─────────────────────────────────────────────────────────
interface FinanceiroProps {
  onNavigate?: (page: Page, data?: ReportData) => void;
}

function removeUndefinedFields<T extends Record<string, any>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined)
  ) as Partial<T>;
}

export default function Financeiro({ onNavigate }: FinanceiroProps) {
  const { currentUser: user, isModuloBloqueado, userData } = useAuth();
  const dreBloqueado = isModuloBloqueado('financeiroAvancado');
  const effectiveUserId = userData?.officeId || user?.uid || '';

  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [movs, setMovs] = useState<MovimentacaoFinanceira[]>([]);
  const [carregando, setCarregando] = useState(true);

  const [showFormMov, setShowFormMov] = useState(false);
  const [showFormConta, setShowFormConta] = useState(false);
  const [editandoConta, setEditandoConta] = useState<ContaBancaria | undefined>();
  const [tipoForm, setTipoForm] = useState<'receita' | 'despesa'>('receita');
  const [editandoMov, setEditandoMov] = useState<MovimentacaoFinanceira | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [excluindoConta, setExcluindoConta] = useState<string | null>(null);
  const [config, setConfig] = useState<FinanceiroConfig>({ userId: effectiveUserId || '', categorias: [], centrosCusto: [] });

  const [filtroContaId, setFiltroContaId] = useState<string>('todas');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'pendente' | 'pago'>('todos');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [filtroInicio, setFiltroInicio] = useState<string>(() => {
    try { return localStorage.getItem('fin_filtro_inicio') || ''; } catch { return ''; }
  });
  const [filtroFim, setFiltroFim] = useState<string>(() => {
    try { return localStorage.getItem('fin_filtro_fim') || ''; } catch { return ''; }
  });
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [abaGrafico, setAbaGrafico] = useState<'fluxo' | 'bar'>('fluxo');
  const [abaPrincipal, setAbaPrincipal] = useState<'dashboard' | 'dre' | 'settings'>('dashboard');

  // Regime derivado do officeData (centralizado) ou config legado
  const regimeRelatorio = userData?.officeData?.regimeContabil ?? config.regime ?? 'competencia';

  const [fDescricao, setFDescricao] = useState('');
  const [fValor, setFValor] = useState('R$ 0,00');
  const [fCategoria, setFCategoria] = useState<string>('Honorários Contábeis');
  const [fDataVencimento, setFDataVencimento] = useState(todayISO());
  const [fDataPagamento, setFDataPagamento] = useState(todayISO());
  const [fCentroCusto, setFCentroCusto] = useState('');
  const [fStatus, setFStatus] = useState<'pendente' | 'pago'>('pendente');
  const [fContaId, setFContaId] = useState<string>('');
  const [fRecorrente, setFRecorrente] = useState(false);
  const [fNumParcelas, setFNumParcelas] = useState(12);

  useEffect(() => {
    if (!user || !effectiveUserId) return;
    const uid = effectiveUserId;

    // Fetch Config
    const fetchConfig = async () => {
      const docRef = doc(db, 'financeiro_config', uid);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as FinanceiroConfig;
        if (!data.categorias || data.categorias.length === 0) {
          const updated = { ...data, categorias: CONFIG_PADRAO_CONTABILIDADE };
          updateDoc(docRef, { categorias: CONFIG_PADRAO_CONTABILIDADE });
          setConfig({ id: snap.id, ...updated } as any);
        } else {
          setConfig({ id: snap.id, ...data } as any);
        }
      } else {
        const defaultConfig: FinanceiroConfig = {
          userId: uid,
          categorias: CONFIG_PADRAO_CONTABILIDADE,
          centrosCusto: []
        };
        // Salva o padrão no Firestore para o usuário
        setDoc(docRef, defaultConfig);
        setConfig(defaultConfig);
      }
    };

    fetchConfig();

    setCarregando(true);
    const safetyTimer = setTimeout(() => setCarregando(false), 5000);

    Promise.all([
      getDocs(query(collection(db, 'contas'), where('userId', '==', effectiveUserId))),
      getDocs(query(collection(db, 'movimentacoes'), where('userId', '==', effectiveUserId))),
    ]).then(([contasSnap, movsSnap]) => {
      clearTimeout(safetyTimer);
      const contasData = contasSnap.docs.map(d => ({ id: d.id, ...d.data() } as ContaBancaria));
      const movsData = movsSnap.docs.map(d => ({ id: d.id, ...d.data() } as MovimentacaoFinanceira));

      // Ordenação em memória para evitar necessidade de índices compostos
      setContas(contasData.sort((a, b) => a.nome.localeCompare(b.nome)));
      setMovs(movsData.sort((a, b) => b.dataVencimento.localeCompare(a.dataVencimento)));
    }).catch(err => {
      clearTimeout(safetyTimer);
      console.error('Erro ao carregar dados:', err);
    }).finally(() => {
      clearTimeout(safetyTimer);
      setCarregando(false);
    });
  }, [user, effectiveUserId]);

  // Persistência do filtro de período
  useEffect(() => {
    try {
      localStorage.setItem('fin_filtro_inicio', filtroInicio);
      localStorage.setItem('fin_filtro_fim', filtroFim);
    } catch { }
  }, [filtroInicio, filtroFim]);

  const setPreset = (preset: '7d' | '15d' | 'mes-ant') => {
    const hoje = new Date();
    const toISO = (d: Date) => d.toISOString().split('T')[0];
    if (preset === '7d') {
      const ini = new Date(hoje); ini.setDate(hoje.getDate() - 7);
      setFiltroInicio(toISO(ini)); setFiltroFim(toISO(hoje));
    } else if (preset === '15d') {
      const ini = new Date(hoje); ini.setDate(hoje.getDate() - 14);
      setFiltroInicio(toISO(ini)); setFiltroFim(toISO(hoje));
    } else {
      const ini = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
      const fim = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
      setFiltroInicio(toISO(ini)); setFiltroFim(toISO(fim));
    }
  };

  // Saldos por conta
  const saldoPorConta = useMemo(() => {
    const map: Record<string, number> = {};
    contas.forEach(c => {
      const pago = movs.filter(m => m.contaId === c.id && m.status === 'pago');
      const rec = pago.filter(m => m.tipo === 'receita').reduce((s, m) => s + m.valor, 0);
      const desp = pago.filter(m => m.tipo === 'despesa').reduce((s, m) => s + m.valor, 0);
      map[c.id] = c.saldoInicial + rec - desp;
    });
    return map;
  }, [contas, movs]);

  const saldoTotal = useMemo(() =>
    contas.reduce((s, c) => s + (saldoPorConta[c.id] ?? c.saldoInicial), 0),
    [contas, saldoPorConta]);

  const movsParaGrafico = useMemo(() =>
    filtroContaId === 'todas' ? movs : movs.filter(m => m.contaId === filtroContaId),
    [movs, filtroContaId]);

  const saldoBase = filtroContaId === 'todas'
    ? saldoTotal
    : (saldoPorConta[filtroContaId] ?? 0);

  const hoje = todayISO();
  const trintaDias = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  }, []);

  const aReceber = useMemo(() =>
    movsParaGrafico.filter(m => m.tipo === 'receita' && m.status === 'pendente' && m.dataVencimento <= hoje)
      .reduce((s, m) => s + m.valor, 0),
    [movsParaGrafico, hoje]
  );

  const aPagar = useMemo(() =>
    movsParaGrafico.filter(m => m.tipo === 'despesa' && m.status === 'pendente' && m.dataVencimento <= hoje)
      .reduce((s, m) => s + m.valor, 0),
    [movsParaGrafico, hoje]
  );

  const saldoProjetado = saldoBase + aReceber - aPagar;

  const vencidos = useMemo(() => movsParaGrafico.filter(m => m.status === 'pendente' && m.dataVencimento < hoje), [movsParaGrafico, hoje]);
  const venceHoje = useMemo(() => movsParaGrafico.filter(m => m.status === 'pendente' && m.dataVencimento === hoje), [movsParaGrafico, hoje]);

  const filtradas = useMemo(() => movs.filter(m => {
    if (filtroContaId !== 'todas' && m.contaId !== filtroContaId) return false;
    if (filtroStatus !== 'todos' && m.status !== filtroStatus) return false;
    if (filtroCategoria !== 'todas' && m.categoria !== filtroCategoria) return false;

    // Filtro por Regime no Dashboard
    if (regimeRelatorio === 'caixa' && (m.status !== 'pago' || !m.dataPagamento)) return false;
    const dataRef = regimeRelatorio === 'caixa' ? m.dataPagamento! : m.dataVencimento;

    if (filtroInicio && dataRef < filtroInicio) return false;
    if (filtroFim && dataRef > filtroFim) return false;
    return true;
  }), [movs, filtroContaId, filtroStatus, filtroCategoria, filtroInicio, filtroFim, regimeRelatorio]);

  const todasCategorias = useMemo(() => Array.from(new Set(movs.map(m => m.categoria))).sort(), [movs]);

  // Totais do período filtrado (para os cards quando há range ativo)
  const totalReceitasFiltradas = useMemo(() =>
    filtradas.filter(m => m.tipo === 'receita').reduce((s, m) => s + m.valor, 0), [filtradas]);
  const totalDespesasFiltradas = useMemo(() =>
    filtradas.filter(m => m.tipo === 'despesa').reduce((s, m) => s + m.valor, 0), [filtradas]);
  const resultadoFiltrado = totalReceitasFiltradas - totalDespesasFiltradas;

  const periodoAtivo = !!(filtroInicio || filtroFim);

  // CRUD Contas
  const handleSalvarConta = async (data: Omit<ContaBancaria, 'id' | 'userId' | 'createdAt'>) => {
    try {
      if (!user || !effectiveUserId) throw new Error('Dados de autenticação incompletos.');
      const safeData = removeUndefinedFields(data);
      if (editandoConta) {
        await updateDoc(doc(db, 'contas', editandoConta.id), safeData);
        setContas(prev => prev.map(c => c.id === editandoConta.id ? { ...c, ...safeData } : c));
      } else {
        const ref = await addDoc(collection(db, 'contas'), { ...safeData, userId: effectiveUserId, createdAt: serverTimestamp() });
        setContas(prev => [...prev, { id: ref.id, userId: effectiveUserId, createdAt: null, ...safeData } as ContaBancaria]);
      }
      setShowFormConta(false);
      setEditandoConta(undefined);
    } catch (err: any) {
      console.error('Erro no handleSalvarConta:', err);
      throw err;
    }
  };

  const handleExcluirConta = async (id: string) => {
    if (!confirm('Excluir esta conta? As movimentações vinculadas não serão excluídas.')) return;
    setExcluindoConta(id);
    await deleteDoc(doc(db, 'contas', id));
    setContas(prev => prev.filter(c => c.id !== id));
    if (filtroContaId === id) setFiltroContaId('todas');
    setExcluindoConta(null);
  };

  const handleSalvarConfig = async (newConfig: Partial<FinanceiroConfig>) => {
    if (!user) return;
    const updated = { ...config, ...newConfig };
    await setDoc(doc(db, 'financeiro_config', effectiveUserId), updated);
    setConfig(updated);
  };

  // CRUD Movimentações
  const abrirFormMov = (tipo: 'receita' | 'despesa', mov?: MovimentacaoFinanceira) => {
    setTipoForm(tipo);
    if (mov) {
      setEditandoMov(mov);
      setFDescricao(mov.descricao);
      setFValor(toCurrencyStr(mov.valor));
      setFCategoria(mov.categoria);
      setFDataVencimento(mov.dataVencimento);
      setFDataPagamento(mov.dataPagamento || mov.dataVencimento);
      setFCentroCusto(mov.centroCusto || '');
      setFStatus(mov.status);
      setFContaId(mov.contaId ?? '');
    } else {
      setEditandoMov(null);
      setFDescricao('');
      setFValor('R$ 0,00');
      setFCategoria(tipo === 'receita' ? 'Honorários Contábeis' : 'Aluguel');
      setFDataVencimento(todayISO());
      setFDataPagamento(todayISO());
      setFCentroCusto('');
      setFStatus('pendente');
      setFContaId(filtroContaId !== 'todas' ? filtroContaId : contas[0]?.id ?? '');
      setFRecorrente(false);
      setFNumParcelas(12);
    }
    setShowFormMov(true);
  };

  const handleSalvarMov = async () => {
    if (!user || !fDescricao.trim()) return;
    if (!effectiveUserId) {
      alert('Identificador da empresa não encontrado. Tente atualizar a página.');
      return;
    }
    const valor = parseCurrency(fValor);
    if (!valor) return;
    setSalvando(true);
    try {
      const data: any = {
        userId: effectiveUserId,
        tipo: tipoForm,
        descricao: fDescricao.trim(),
        valor: valor,
        categoria: fCategoria,
        dataVencimento: fDataVencimento,
        status: fStatus,
      };

      // Evita enviar campos como undefined para o Firestore (causa erro)
      if (fContaId) data.contaId = fContaId;
      if (fStatus === 'pago') {
        data.dataPagamento = fDataPagamento;
      } else {
        data.dataPagamento = null;
      }
      if (fCentroCusto) data.centroCusto = fCentroCusto;
      const safeData = removeUndefinedFields(data);

      if (editandoMov) {
        await updateDoc(doc(db, 'movimentacoes', editandoMov.id), safeData);
        setMovs(prev => prev.map(m => m.id === editandoMov.id ? { ...m, ...data } : m));
      } else if (fRecorrente) {
        const batchId = crypto.randomUUID();
        const novasMovs: MovimentacaoFinanceira[] = [];
        
        // Data base para cálculo
        const dataBase = new Date(fDataVencimento + 'T12:00:00');
        
        if (isNaN(dataBase.getTime())) {
          toast.error('Data de vencimento inválida.');
          return;
        }

        for (let i = 0; i < fNumParcelas; i++) {
          const dataVenc = new Date(dataBase);
          dataVenc.setMonth(dataBase.getMonth() + i);
          
          // Ajuste fino: se o mês resultante for diferente do esperado (ex: 31 de Abril virando 1 de Maio),
          // retrocedemos para o último dia do mês correto.
          const mesAlvo = (dataBase.getMonth() + i) % 12;
          if (dataVenc.getMonth() !== mesAlvo) {
            dataVenc.setDate(0); 
          }

          const dataVencISO = dataVenc.toISOString().split('T')[0];

          const itemData = removeUndefinedFields({
            ...safeData,
            dataVencimento: dataVencISO,
            dataPagamento: (i === 0 && fStatus === 'pago') ? fDataPagamento : undefined,
            status: (i === 0) ? fStatus : 'pendente',
            isRecorrente: true,
            recorrenciaId: batchId,
            parcela: i + 1,
            totalParcelas: fNumParcelas,
            createdAt: serverTimestamp()
          });

          const ref = await addDoc(collection(db, 'movimentacoes'), itemData);
          novasMovs.push({ id: ref.id, ...itemData, createdAt: null } as MovimentacaoFinanceira);
        }
        setMovs(prev => [...novasMovs, ...prev]);
      } else {
        const ref = await addDoc(collection(db, 'movimentacoes'), { ...safeData, createdAt: serverTimestamp() });
        setMovs(prev => [{ id: ref.id, ...data } as MovimentacaoFinanceira, ...prev]);
      }

      sendNotification(
        user.uid,
        editandoMov ? 'Movimentação atualizada' : (fRecorrente ? 'Recorrência criada' : 'Nova movimentação'),
        `${tipoForm === 'receita' ? 'Receita' : 'Despesa'} de ${toCurrencyStr(valor)} (${fDescricao}) ${editandoMov ? 'atualizada' : 'registrada'} com sucesso.`,
        tipoForm === 'receita' ? 'success' : 'finance'
      );

      setShowFormMov(false);
      setEditandoMov(null);
    } catch (error) {
      console.error('Erro ao salvar movimentação:', error);
      alert('Erro ao salvar movimentação. Verifique os dados e tente novamente.');
    } finally {
      setSalvando(false);
    }
  };

  const handleTogglePago = async (mov: MovimentacaoFinanceira) => {
    const novoStatus = mov.status === 'pago' ? 'pendente' : 'pago';
    const updateData: any = { status: novoStatus };
    if (novoStatus === 'pago') {
      updateData.dataPagamento = todayISO();
    } else {
      updateData.dataPagamento = null;
    }
    await updateDoc(doc(db, 'movimentacoes', mov.id), updateData);
    setMovs(prev => prev.map(m => m.id === mov.id ? { ...m, ...updateData } : m));

    const acao = mov.tipo === 'receita'
      ? (novoStatus === 'pago' ? 'Recebimento confirmado' : 'Recebimento estornado')
      : (novoStatus === 'pago' ? 'Pagamento confirmado' : 'Pagamento estornado');
    const statusTexto = mov.tipo === 'receita'
      ? (novoStatus === 'pago' ? 'recebida' : 'pendente')
      : (novoStatus === 'pago' ? 'paga' : 'pendente');

    sendNotification(
      user.uid,
      acao,
      `${mov.tipo === 'receita' ? 'Receita' : 'Despesa'} "${mov.descricao}" marcada como ${statusTexto}.`,
      novoStatus === 'pago' ? 'success' : 'warning'
    );
  };

  const handleExcluirMov = async (id: string) => {
    if (!confirm('Excluir esta movimentação?')) return;
    setExcluindo(id);
    await deleteDoc(doc(db, 'movimentacoes', id));
    setMovs(prev => prev.filter(m => m.id !== id));
    setExcluindo(null);
  };

  const gerarPDF = async () => {
    const periodoLabel = filtroInicio && filtroFim
      ? `${new Date(filtroInicio + 'T00:00:00').toLocaleDateString('pt-BR')} a ${new Date(filtroFim + 'T00:00:00').toLocaleDateString('pt-BR')}`
      : filtroInicio
        ? `A partir de ${new Date(filtroInicio + 'T00:00:00').toLocaleDateString('pt-BR')}`
        : 'Todos os períodos';

    await gerarRelatorioMovimentacoesPDF(filtradas, periodoLabel);
  };


  const handleBaixarSelecionados = async () => {
    if (!selecionados.length) return;
    const dataHoje = todayISO();
    await Promise.all(selecionados.map(id =>
      updateDoc(doc(db, 'movimentacoes', id), { status: 'pago', dataPagamento: dataHoje })
    ));
    setMovs(prev => prev.map(m =>
      selecionados.includes(m.id) ? { ...m, status: 'pago' as const, dataPagamento: dataHoje } : m
    ));
    setSelecionados([]);
  };

  if (carregando) return (
    <div className="flex items-center justify-center py-20 text-slate-400 text-sm">
      <div className="size-5 rounded-full border-2 border-slate-200 border-t-blue-600 animate-spin mr-2" />
      Carregando financeiro...
    </div>
  );

  const handleDREPrint = async (_titulo: string, dre: LinhasDRE, periodoLabel: string) => {
    const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

    // Generate PDF with premium design
    const data: any = {
      companyName: od?.nomeEscritorio || 'Escritório',
      cnpj: od?.cnpj || '',
      title: 'DRE — Demonstração do Resultado',
      date: new Date().toLocaleDateString('pt-BR'),
      company: { name: od?.nomeEscritorio || 'Escritório', cnpj: od?.cnpj || '' },
      summary: { proventos: dre.totalReceitaBruta, descontos: 0, saldo: dre.resultadoOperacional },
      dre: {
        totalReceitaBruta: dre.totalReceitaBruta,
        receitaBruta: dre.receitaBruta,
        totalImpostos: dre.totalImpostos,
        impostosReceita: dre.impostosReceita,
        receitaLiquida: dre.receitaLiquida,
        totalPessoal: dre.totalPessoal,
        despesasPessoal: dre.despesasPessoal,
        totalOper: dre.totalOper,
        despesasOper: dre.despesasOper,
        totalOutros: dre.totalOutros,
        outros: dre.outros,
        resultadoOperacional: dre.resultadoOperacional,
        margemBruta: dre.margemBruta,
        margemLiquida: dre.margemLiquida,
      },
      summaryCards: [
        { title: 'Receita bruta', value: dre.totalReceitaBruta, formatType: 'moeda', colorType: 'green' },
        { title: 'Receita líquida', value: dre.receitaLiquida, formatType: 'moeda', colorType: 'blue' },
        { title: dre.resultadoOperacional >= 0 ? 'Lucro operacional' : 'Prejuízo operacional', value: dre.resultadoOperacional, formatType: 'moeda', colorType: dre.resultadoOperacional >= 0 ? 'green' : 'red' },
        { title: 'Margem líquida', value: `${dre.margemLiquida.toFixed(1)}%`, colorType: dre.margemLiquida >= 0 ? 'blue' : 'red' },
      ],
      tableTitle: `DRE Gerencial — ${periodoLabel}`,
      tableHeaders: ['Conta / Grupo', 'Valor (R$)', '% Rec. Bruta'],
      tableRows: [
        ['(+) Receita bruta', dre.totalReceitaBruta, `${dre.totalReceitaBruta > 0 ? '100,0' : '—'}%`],
        ...Object.entries(dre.receitaBruta).map(([k, v]) => [` ${k}`, v, `${dre.totalReceitaBruta > 0 ? ((v / dre.totalReceitaBruta) * 100).toFixed(1) : '—'}%`]),
        ['(-) Impostos sobre receita', -dre.totalImpostos, `${dre.totalReceitaBruta > 0 ? ((dre.totalImpostos / dre.totalReceitaBruta) * 100).toFixed(1) : '—'}%`],
        ...Object.entries(dre.impostosReceita || {}).map(([k, v]) => [`   ${k}`, -v, '']),
        ['(=) Receita líquida', dre.receitaLiquida, `${dre.totalReceitaBruta > 0 ? ((dre.receitaLiquida / dre.totalReceitaBruta) * 100).toFixed(1) : '—'}%`],
        ['(-) Despesas com pessoal', -dre.totalPessoal, `${dre.totalReceitaBruta > 0 ? ((dre.totalPessoal / dre.totalReceitaBruta) * 100).toFixed(1) : '—'}%`],
        ...Object.entries(dre.despesasPessoal).map(([k, v]) => [` ${k}`, -v, '']),
        ['(-) Despesas operacionais', -dre.totalOper, `${dre.totalReceitaBruta > 0 ? ((dre.totalOper / dre.totalReceitaBruta) * 100).toFixed(1) : '—'}%`],
        ...Object.entries(dre.despesasOper).map(([k, v]) => [` ${k}`, -v, '']),
        ...Object.entries(dre.outros || {}).map(([k, v]) => [` ${k}`, -v, '']),
        [`(=) ${dre.resultadoOperacional >= 0 ? 'Lucro operacional' : 'Prejuízo operacional'}`, dre.resultadoOperacional, `${dre.totalReceitaBruta > 0 ? ((dre.resultadoOperacional / dre.totalReceitaBruta) * 100).toFixed(1) : '—'}%`],
      ],
      hideFinalResultCard: false,
      hidePortalButton: true,
    };

    await gerarDREPDF('DRE — Demonstração do Resultado', periodoLabel, data);
    if (onNavigate) {
      onNavigate('report', data);
    }

  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho — Google Material 3 */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[22px] font-bold text-[var(--m3-on-surface)] tracking-tight">Financeiro</h2>
            <PageHelp title="Financeiro" description="Controle as receitas, despesas, contas e movimentações financeiras do escritório." items={["Acompanhe saldos e resultados por período.", "Cadastre contas e classifique cada movimentação.", "Use os gráficos e filtros para analisar o fluxo financeiro."]} />
          </div>
          <p className="text-[13px] text-slate-500 mt-0.5">Controle de caixa e fluxo financeiro</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          {abaPrincipal === 'dashboard' && (
            <>
              <button type="button" onClick={gerarPDF} className="m3-btn-outlined">
                <FileText size={14} /> Exportar PDF
              </button>
              <button type="button" onClick={() => abrirFormMov('despesa')}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--m3-error-container)] hover:brightness-95 text-[var(--m3-error)] font-semibold text-xs px-4 py-2 transition-all">
                <TrendingDown size={14} /> Nova despesa
              </button>
              <button type="button" onClick={() => abrirFormMov('receita')}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--m3-success)] hover:brightness-95 text-white font-semibold text-xs px-4 py-2 transition-all">
                <TrendingUp size={14} /> Nova receita
              </button>
            </>
          )}
        </div>
      </div>

      {/* Abas principais M3 */}
      <div className="w-full sm:w-auto overflow-x-auto">
      <div className="inline-flex min-w-max gap-1 bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)] rounded-full p-1">
        <button type="button" onClick={() => setAbaPrincipal('dashboard')}
          className={`flex items-center gap-1.5 text-xs font-semibold px-4 py-1.5 rounded-full transition-colors ${abaPrincipal === 'dashboard' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-slate-500 hover:text-[var(--m3-on-surface)]'}`}>
          <BarChart3 size={13} /> Dashboard
        </button>
        <button
          type="button"
          onClick={() => dreBloqueado ? null : setAbaPrincipal('dre')}
          title={dreBloqueado ? 'DRE Gerencial disponível exclusivamente no Plano Escritório' : undefined}
          className={`flex items-center gap-1.5 text-xs font-semibold px-4 py-1.5 rounded-full transition-colors ${abaPrincipal === 'dre' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-slate-500 hover:text-[var(--m3-on-surface)]'} ${dreBloqueado ? 'opacity-50 cursor-not-allowed' : ''}`}>
          <FileBarChart2 size={13} /> DRE / Resultado
          {dreBloqueado && <Lock size={10} className="text-slate-400 shrink-0" />}
        </button>
        <button type="button" onClick={() => setAbaPrincipal('settings')}
          className={`flex items-center gap-1.5 text-xs font-semibold px-4 py-1.5 rounded-full transition-colors ${abaPrincipal === 'settings' ? 'bg-white text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-slate-500 hover:text-[var(--m3-on-surface)]'}`}>
          <Settings2 size={13} /> Configurações
        </button>
      </div>
      </div>


      {/* Aba DRE */}
      {abaPrincipal === 'dre' && (
        <DREFinanceiro movimentacoes={movs} config={config} regime={regimeRelatorio} onPrint={handleDREPrint} />
      )}

      {/* Aba Configurações */}
      {abaPrincipal === 'settings' && (
        <FinanceiroSettings
          contas={contas}
          config={config}
          onSaveConfig={handleSalvarConfig}
          onSaveConta={handleSalvarConta}
          onDeleteConta={handleExcluirConta}
          onEditConta={(c) => { setEditandoConta(Object.keys(c).length ? c : undefined); setShowFormConta(true); }}
        />
      )}

      {abaPrincipal === 'dashboard' && (<>

        {/* Contas Bancárias */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-xs font-semibold text-[var(--m3-on-surface-variant)]">Contas e caixas</p>
            <button
              type="button"
              onClick={() => { setEditandoConta(undefined); setShowFormConta(true); }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--m3-primary)] hover:underline"
            >
              <Plus size={13} /> Nova conta
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1.5">
            <button
              type="button"
              onClick={() => setFiltroContaId('todas')}
              className={`shrink-0 rounded-2xl px-4 py-3.5 transition-all text-left min-w-[155px] ${
                filtroContaId === 'todas'
                  ? 'bg-[var(--m3-on-surface)] text-white shadow-[0_2px_8px_rgba(15,23,42,0.12)]'
                  : 'bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_10px_rgba(15,23,42,0.06)] text-[var(--m3-on-surface)]'
              }`}
            >
              <p className={`text-[11px] font-medium mb-1 ${filtroContaId === 'todas' ? 'text-slate-300' : 'text-[var(--m3-on-surface-variant)]'}`}>Todas</p>
              <p className="text-base font-bold tabular-nums">{fmt(saldoTotal)}</p>
            </button>

            {contas.map(conta => (
              <div
                key={conta.id}
                className={`shrink-0 rounded-2xl border-0 transition-all min-w-[175px] relative group ${
                  filtroContaId === conta.id
                    ? 'shadow-[0_2px_8px_rgba(15,23,42,0.08)] ring-2'
                    : 'bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_10px_rgba(15,23,42,0.06)]'
                }`}
                style={filtroContaId === conta.id ? { ['--tw-ring-color' as any]: conta.cor, backgroundColor: `${conta.cor}12` } : {}}
              >
                <button type="button" onClick={() => setFiltroContaId(conta.id)} className="w-full text-left px-4 py-3.5">
                  <div className="flex items-center gap-1.5 mb-1">
                    <IconeConta tipo={conta.tipo} cor={filtroContaId === conta.id ? conta.cor : '#94a3b8'} size={12} />
                    <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] truncate">{conta.nome}</p>
                  </div>
                  <p className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums">{fmt(saldoPorConta[conta.id] ?? conta.saldoInicial)}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{TIPO_CONTA_LABEL[conta.tipo]}</p>
                </button>
                <div className="absolute top-2.5 right-2.5 hidden group-hover:flex gap-0.5">
                  <button type="button" onClick={() => { setEditandoConta(conta); setShowFormConta(true); }}
                    className="p-1.5 rounded-full hover:bg-[var(--m3-surface-low)] text-slate-400 hover:text-slate-600 transition-colors">
                    <Pencil size={11} />
                  </button>
                  <button type="button" onClick={() => handleExcluirConta(conta.id)} disabled={excluindoConta === conta.id}
                    className="p-1.5 rounded-full hover:bg-red-50 text-slate-400 hover:text-red-500 disabled:opacity-50 transition-colors">
                    {excluindoConta === conta.id
                      ? <div className="size-3 rounded-full border border-red-300 border-t-red-500 animate-spin" />
                      : <Trash2 size={11} />}
                  </button>
                </div>
              </div>
            ))}

            {contas.length === 0 && (
              <button
                type="button"
                onClick={() => { setEditandoConta(undefined); setShowFormConta(true); }}
                className="shrink-0 rounded-2xl border border-dashed border-[#C4C7C5] bg-white hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/30 transition-all px-6 py-3.5 flex items-center gap-2 text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-primary)] min-w-[170px]"
              >
                <Plus size={14} />
                <span className="text-xs font-semibold">Adicionar conta</span>
              </button>
            )}
          </div>
        </div>

        {/* Alertas */}
        {(vencidos.length > 0 || venceHoje.length > 0) && (
          <div className="flex gap-2 flex-wrap">
            {vencidos.length > 0 && (
              <div className="flex items-center gap-2 bg-[#FCE8E6] rounded-full px-4 py-1.5 text-xs text-[#B3261E] font-semibold tabular-nums">
                <AlertTriangle size={13} />
                {vencidos.length} lançamento{vencidos.length > 1 ? 's' : ''} vencido{vencidos.length > 1 ? 's' : ''}
              </div>
            )}
            {venceHoje.length > 0 && (
              <div className="flex items-center gap-2 bg-[#FEF7E0] rounded-full px-4 py-1.5 text-xs text-[#7A4100] font-semibold tabular-nums">
                <Clock size={13} />
                {venceHoje.length} lançamento{venceHoje.length > 1 ? 's' : ''} vencem hoje
              </div>
            )}
          </div>
        )}

        {/* Faixa Unificada de KPIs (superfície branca única com divisórias verticais sutis #eef2f6) */}
        <div className="rounded-2xl bg-white p-6 border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          {periodoAtivo ? (
            <div className="flex flex-col md:flex-row md:items-stretch gap-5 md:gap-0">
              <div className="flex-1 md:pr-6">
                <p className="text-xs font-medium text-[var(--m3-on-surface-variant)]">Receitas</p>
                <p className="mt-1.5 text-[24px] font-bold tracking-tight text-emerald-600 tabular-nums">{fmt(totalReceitasFiltradas)}</p>
                <p className="mt-1 text-xs text-slate-400">no período selecionado</p>
              </div>
              <div className="h-px w-full md:h-auto md:w-px md:my-2 bg-[#eef2f6] shrink-0" />
              <div className="flex-1 md:px-6">
                <p className="text-xs font-medium text-[var(--m3-on-surface-variant)]">Despesas</p>
                <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[#B3261E] tabular-nums">{fmt(totalDespesasFiltradas)}</p>
                <p className="mt-1 text-xs text-slate-400">no período selecionado</p>
              </div>
              <div className="h-px w-full md:h-auto md:w-px md:my-2 bg-[#eef2f6] shrink-0" />
              <div className="flex-1 md:pl-6">
                <p className="text-xs font-medium text-[var(--m3-on-surface-variant)]">Resultado líquido</p>
                <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${resultadoFiltrado >= 0 ? 'text-[var(--m3-primary)]' : 'text-orange-600'}`}>{fmt(resultadoFiltrado)}</p>
                <p className="mt-1 text-xs text-slate-400">{resultadoFiltrado >= 0 ? 'superávit' : 'déficit'} do período</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col md:flex-row md:items-stretch gap-5 md:gap-0">
              <div className="flex-1 md:pr-6">
                <p className="text-xs font-medium text-[var(--m3-on-surface-variant)]">A Receber</p>
                <p className="mt-1.5 text-[24px] font-bold tracking-tight text-emerald-600 tabular-nums">{fmt(aReceber)}</p>
                <p className="mt-1 text-xs text-slate-400">Vencimento até hoje</p>
              </div>
              <div className="h-px w-full md:h-auto md:w-px md:my-2 bg-[#eef2f6] shrink-0" />
              <div className="flex-1 md:px-6">
                <p className="text-xs font-medium text-[var(--m3-on-surface-variant)]">A Pagar</p>
                <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[#B3261E] tabular-nums">{fmt(aPagar)}</p>
                <p className="mt-1 text-xs text-slate-400">Vencimento até hoje</p>
              </div>
              <div className="h-px w-full md:h-auto md:w-px md:my-2 bg-[#eef2f6] shrink-0" />
              <div className="flex-1 md:pl-6">
                <p className="text-xs font-medium text-[var(--m3-on-surface-variant)]">Saldo Atual (+ Pend.)</p>
                <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${saldoProjetado >= 0 ? 'text-[var(--m3-primary)]' : 'text-orange-600'}`}>{fmt(saldoProjetado)}</p>
                <p className="mt-1 text-xs text-slate-400">Disponível se tudo fosse liquidado hoje</p>
              </div>
            </div>
          )}
        </div>

        {/* Gráficos */}
        <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Visão Gráfica</h2>
            <div className="flex gap-1 bg-[#F0F4F9] rounded-full p-1">
              <button
                type="button"
                onClick={() => setAbaGrafico('fluxo')}
                className={`flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-full transition-colors ${abaGrafico === 'fluxo' ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)]'}`}
              >
                <LineChart size={13} /> Previsão de Saldo
              </button>
              <button
                type="button"
                onClick={() => setAbaGrafico('bar')}
                className={`flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-full transition-colors ${abaGrafico === 'bar' ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)]'}`}
              >
                <BarChart3 size={13} /> Receitas vs Despesas
              </button>
            </div>
          </div>
          {abaGrafico === 'fluxo' ? (
            <div className="tabular-nums">
              <p className="text-xs text-[var(--m3-on-surface-variant)] mb-3">
                Projeção dos próximos 30 dias (base: vencimento){filtroContaId !== 'todas' ? ` · ${contas.find(c => c.id === filtroContaId)?.nome}` : ''}
              </p>
              <FluxoCaixaChart movs={movsParaGrafico} saldoBase={saldoBase} />
            </div>
          ) : (
            <div className="tabular-nums">
              <p className="text-xs text-[var(--m3-on-surface-variant)] mb-3">Receitas e despesas dos últimos 12 meses (base: {regimeRelatorio === 'caixa' ? 'pagamento' : 'vencimento'})</p>
              <ReceitasDespesasChart movs={regimeRelatorio === 'caixa' ? movsParaGrafico.filter(m => m.status === 'pago' && m.dataPagamento) : movsParaGrafico} />
            </div>
          )}
        </div>

        {/* Lista */}
        <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-5 md:p-6">
          <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
            <h2 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Movimentações</h2>
            <div className="flex gap-2 items-center flex-wrap">
              <select value={filtroStatus} onChange={e => setFiltroStatus(e.target.value as any)}
                className="text-xs border-0 bg-[#F0F4F9] rounded-full px-3.5 py-2 outline-none text-[var(--m3-on-surface)] font-medium cursor-pointer">
                <option value="todos">Todos</option>
                <option value="pendente">Pendentes</option>
                <option value="pago">Recebidos/Pagos</option>
              </select>
              <select value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)}
                className="text-xs border-0 bg-[#F0F4F9] rounded-full px-3.5 py-2 outline-none text-[var(--m3-on-surface)] font-medium cursor-pointer">
                <option value="todas">Todas categorias</option>
                {todasCategorias.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              {/* Date range picker */}
              <div className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors tabular-nums ${periodoAtivo ? 'bg-[var(--m3-primary-container)]/60' : 'bg-[#F0F4F9]'}`}>
                <Calendar size={12} className={periodoAtivo ? 'text-[var(--m3-primary)]' : 'text-[var(--m3-on-surface-variant)]'} />
                <input type="date" value={filtroInicio} onChange={e => setFiltroInicio(e.target.value)}
                  className="text-xs outline-none bg-transparent text-[var(--m3-on-surface)] w-[108px] tabular-nums" />
                <span className="text-[10px] text-slate-400 font-bold">→</span>
                <input type="date" value={filtroFim} onChange={e => setFiltroFim(e.target.value)}
                  className="text-xs outline-none bg-transparent text-[var(--m3-on-surface)] w-[108px] tabular-nums" />
                {periodoAtivo && (
                  <button type="button" onClick={() => { setFiltroInicio(''); setFiltroFim(''); }}
                    className="text-slate-500 hover:text-slate-700 ml-0.5">
                    <X size={12} />
                  </button>
                )}
              </div>
              {/* Atalhos rápidos */}
              {(['7d', '15d', 'mes-ant'] as const).map(p => (
                <button key={p} type="button" onClick={() => setPreset(p)}
                  className="m3-pill text-[11px] px-3 py-1.5 whitespace-nowrap">
                  {p === '7d' ? '7D' : p === '15d' ? '15D' : 'Mês Ant.'}
                </button>
              ))}
            </div>
          </div>

          {filtradas.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
              <Wallet size={30} strokeWidth={1.5} className="mb-2.5" />
              <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhuma movimentação encontrada</p>
              <p className="text-xs mt-1 text-[var(--m3-on-surface-variant)]">Adicione receitas ou despesas para começar</p>
            </div>
          ) : (
            <div className="divide-y divide-[#f1f5f9]">
              {filtradas.map(m => {
                const vencido = m.status === 'pendente' && m.dataVencimento < hoje;
                const ehHoje = m.dataVencimento === hoje;
                const dataFmt = new Date(m.dataVencimento + 'T00:00:00').toLocaleDateString('pt-BR');
                const contaDaMov = contas.find(c => c.id === m.contaId);
                return (
                  <div key={m.id}
                    className={`relative flex items-center gap-3 px-3 py-3 transition-colors rounded-xl ${selecionados.includes(m.id) ? 'bg-[var(--m3-primary-container)]/35' : m.status === 'pago' ? 'hover:bg-[#F8FAFD]' : vencido ? 'bg-[#FCE8E6]/35 hover:bg-[#FCE8E6]/55' : ehHoje ? 'bg-[#FEF7E0]/45 hover:bg-[#FEF7E0]/70' : 'hover:bg-[#F8FAFD]'}`}>
                    <button type="button" onClick={() => setSelecionados(prev => prev.includes(m.id) ? prev.filter(id => id !== m.id) : [...prev, m.id])}
                      className="shrink-0 text-slate-300 hover:text-[var(--m3-primary)] transition-colors">
                      {selecionados.includes(m.id)
                        ? <CheckSquare size={15} className="text-[var(--m3-primary)]" />
                        : <Square size={15} />}
                    </button>
                    <div className={`size-8 rounded-full flex items-center justify-center shrink-0 ${m.tipo === 'receita' ? 'bg-emerald-50' : 'bg-[#FCE8E6]'}`}>
                      {m.tipo === 'receita' ? <TrendingUp size={14} className="text-emerald-600" /> : <TrendingDown size={14} className="text-[#B3261E]" />}
                    </div>
                    {m.isRecorrente && (
                      <div className="absolute top-1.5 left-1 bg-[var(--m3-primary)] text-white rounded-full p-0.5 border border-white" title={`Recorrência: Parcela ${m.parcela}/${m.totalParcelas}`}>
                        <RefreshCw size={8} />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={`text-[13.5px] font-semibold truncate ${m.status === 'pago' ? 'text-slate-400 line-through' : 'text-[var(--m3-on-surface)]'}`}>{m.descricao}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[11px] text-[var(--m3-on-surface-variant)]">{m.categoria}</span>
                        {contaDaMov && (
                          <>
                            <span className="text-[11px] text-slate-300">·</span>
                            <span className="flex items-center gap-0.5 text-[11px] font-medium" style={{ color: contaDaMov.cor }}>
                              <IconeConta tipo={contaDaMov.tipo} cor={contaDaMov.cor} size={10} />
                              {contaDaMov.nome}
                            </span>
                          </>
                        )}
                        <span className="text-[11px] text-slate-300">·</span>
                        <span className={`text-[11px] font-medium tabular-nums ${vencido && m.status === 'pendente' ? 'text-[#B3261E]' : ehHoje && m.status === 'pendente' ? 'text-[#B06000]' : 'text-[var(--m3-on-surface-variant)]'}`}>
                          {m.status === 'pago' ? `${m.tipo === 'receita' ? 'Recebido' : 'Pago'} em ${new Date(m.dataPagamento + 'T00:00:00').toLocaleDateString('pt-BR')}` : `Vence em ${dataFmt}`}{vencido && m.status === 'pendente' && ' · Vencido'}{ehHoje && m.status === 'pendente' && ' · Hoje'}
                        </span>
                        {m.centroCusto && (
                          <>
                            <span className="text-[11px] text-slate-300">·</span>
                            <span className="text-[10px] font-semibold text-slate-500 bg-[#F0F4F9] px-2 py-0.5 rounded-full">{m.centroCusto}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <p className={`text-sm font-bold shrink-0 tabular-nums ${m.status === 'pago' ? 'text-slate-400' : m.tipo === 'receita' ? 'text-emerald-600' : 'text-[#B3261E]'}`}>
                      {m.tipo === 'receita' ? '+' : '-'}{fmt(m.valor)}
                    </p>
                    <span className={`text-[10px] font-semibold rounded-full px-2.5 py-0.5 shrink-0 ${m.status === 'pago' ? 'text-[var(--m3-success)] bg-[var(--m3-success-container)]' : vencido ? 'text-[#B3261E] bg-[#FCE8E6]' : 'text-[#7A4100] bg-[#FEF7E0]'}`}>
                      {m.status === 'pago' ? (m.tipo === 'receita' ? 'Recebido' : 'Pago') : vencido ? 'Vencido' : 'Pendente'}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button type="button" onClick={() => handleTogglePago(m)} title={m.status === 'pago' ? 'Marcar pendente' : m.tipo === 'receita' ? 'Marcar recebido' : 'Marcar pago'}
                        className="p-1.5 rounded-full hover:bg-[var(--m3-surface-low)] text-slate-400 hover:text-emerald-600 transition-colors">
                        <CheckCircle2 size={14} />
                      </button>
                      <button type="button" onClick={() => abrirFormMov(m.tipo, m)}
                        className="p-1.5 rounded-full hover:bg-[var(--m3-surface-low)] text-slate-400 hover:text-slate-700 transition-colors">
                        <Pencil size={14} />
                      </button>
                      <button type="button" onClick={() => handleExcluirMov(m.id)} disabled={excluindo === m.id}
                        className="p-1.5 rounded-full hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50">
                        {excluindo === m.id
                          ? <div className="size-3.5 rounded-full border-2 border-red-200 border-t-red-500 animate-spin" />
                          : <Trash2 size={14} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {selecionados.length > 0 && (
            <div className="flex items-center gap-3 mt-4 bg-[var(--m3-primary-container)]/60 rounded-2xl px-4 py-2.5">
              <span className="text-xs font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                {selecionados.length} selecionado{selecionados.length > 1 ? 's' : ''}
              </span>
              <button type="button" onClick={handleBaixarSelecionados}
                className="m3-btn-filled h-8 px-4 text-xs">
                <CheckCircle2 size={13} /> Baixar selecionados
              </button>
              <button onClick={() => setSelecionados([])}
                className="text-xs text-blue-500 hover:text-blue-700 font-medium">
                Cancelar
              </button>
            </div>
          )}

          {filtradas.length > 0 && selecionados.length === 0 && (
            <div className="flex gap-4 mt-3">
              <button onClick={() => abrirFormMov('receita')}
                className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700">
                <Plus size={13} /> Nova Receita
              </button>
              <button onClick={() => abrirFormMov('despesa')}
                className="flex items-center gap-1.5 text-xs font-bold text-red-500 hover:text-red-600">
                <Plus size={13} /> Nova Despesa
              </button>
            </div>
          )}
        </div>

      </>)}

      {/* Modal Conta */}
      <AnimatePresence>
        {showFormConta && (
          <ModalConta
            conta={editandoConta}
            onSalvar={handleSalvarConta}
            onFechar={() => { setShowFormConta(false); setEditandoConta(undefined); }}
          />
        )}
      </AnimatePresence>

      {/* Modal Movimentação */}
      <AnimatePresence>
        {showFormMov && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 z-40" onClick={() => setShowFormMov(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
              <div className="bg-white rounded-xl shadow-2xl w-full max-w-md pointer-events-auto">
                <div className={`flex items-center justify-between px-6 py-4 rounded-t-xl ${tipoForm === 'receita' ? 'bg-emerald-50' : 'bg-red-50'}`}>
                  <div className="flex items-center gap-2">
                    {tipoForm === 'receita' ? <TrendingUp size={17} className="text-emerald-600" /> : <TrendingDown size={17} className="text-red-600" />}
                    <h2 className={`font-bold text-sm ${tipoForm === 'receita' ? 'text-emerald-800' : 'text-red-800'}`}>
                      {editandoMov ? 'Editar' : 'Nova'} {tipoForm === 'receita' ? 'Receita' : 'Despesa'}
                    </h2>
                  </div>
                  <button onClick={() => setShowFormMov(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                </div>

                <div className="p-6 space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block mb-1">Descrição</label>
                    <input type="text" value={fDescricao} onChange={e => setFDescricao(e.target.value)}
                      placeholder={tipoForm === 'receita' ? 'Ex: Honorários de Janeiro' : 'Ex: Aluguel do escritório'}
                      className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" autoFocus />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block mb-1">Valor</label>
                      <input type="text" value={fValor} onChange={e => setFValor(toCurrencyStr(parseCurrency(e.target.value)))}
                        className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block mb-1">Vencimento</label>
                      <input type="date" value={fDataVencimento} onChange={e => setFDataVencimento(e.target.value)}
                        className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block mb-1">Categoria</label>
                      <select value={fCategoria} onChange={e => setFCategoria(e.target.value)}
                        className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white">
                        <optgroup label="Canais do Sistema">
                          {(tipoForm === 'receita' ? PLANO_DE_CONTAS_RECEITA : PLANO_DE_CONTAS_DESPESA).map(grupo => (
                            <optgroup key={grupo.grupo} label={` ${grupo.grupo}`}>
                              {grupo.itens.map(c => <option key={c} value={c}>{c}</option>)}
                            </optgroup>
                          ))}
                        </optgroup>
                        {(config.categorias || []).filter(c => c.tipo === tipoForm).length > 0 && (
                          <optgroup label="Personalizadas">
                            {config.categorias.filter(c => c.tipo === tipoForm).map(c => (
                              <option key={c.id} value={c.nome}>{c.nome}</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block mb-1">Status</label>
                      <select value={fStatus} onChange={e => {
                        setFStatus(e.target.value as any);
                        if (e.target.value === 'pago' && !editandoMov) setFDataPagamento(todayISO());
                      }}
                        className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white">
                        <option value="pendente">Pendente</option>
                        <option value="pago">{tipoForm === 'receita' ? 'Recebido' : 'Pago'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block mb-1">Conta</label>
                      <select value={fContaId} onChange={e => setFContaId(e.target.value)}
                        className="w-full text-sm border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 bg-white">
                        <option value="">Sem conta específica</option>
                        {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                      </select>
                    </div>
                  </div>

                  {!editandoMov && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <label className="flex items-center gap-2 cursor-pointer group">
                        <div className={`size-4 rounded border transition-all flex items-center justify-center ${fRecorrente ? 'bg-blue-600 border-blue-600' : 'bg-white border-slate-300 group-hover:border-blue-400'}`}>
                          {fRecorrente && <Check size={10} className="text-white" />}
                          <input type="checkbox" checked={fRecorrente} onChange={e => setFRecorrente(e.target.checked)} className="hidden" />
                        </div>
                        <span className="text-xs font-bold text-slate-700">Repetir mensalmente</span>
                      </label>
                      {fRecorrente && (
                        <div className="mt-3 flex items-center gap-2 animate-in slide-in-from-top-2 duration-200">
                          <span className="text-[10px] font-bold text-slate-500 ">Por quantos meses?</span>
                          <input type="number" min="2" max="60" value={fNumParcelas} onChange={e => setFNumParcelas(parseInt(e.target.value) || 2)}
                            className="w-16 text-xs border border-slate-200 rounded-lg px-2 py-1 outline-none focus:border-blue-400" />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 justify-end px-6 pb-5">
                  <button onClick={() => setShowFormMov(false)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-700 px-4 py-2 rounded-xl">Cancelar</button>
                  <button onClick={handleSalvarMov} disabled={salvando || !fDescricao.trim()}
                    className={`flex items-center gap-1.5 text-white text-xs font-bold px-5 py-2 rounded-xl transition-all disabled:opacity-60 ${tipoForm === 'receita' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-red-500 hover:bg-red-600'}`}>
                    {salvando ? <div className="size-3 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : <Check size={13} />}
                    {salvando ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
