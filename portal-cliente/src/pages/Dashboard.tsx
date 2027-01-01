import { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import {
  collection, query, where, onSnapshot,
} from 'firebase/firestore';
import {
  CalendarDays, LogOut, History, ChevronLeft, ChevronRight, X,
  ExternalLink, Building2, Briefcase,
  Search, AlertCircle, Clock, CheckCircle2,
  FileText, Download, Users, LayoutDashboard, FileUp, Landmark, Calculator, Menu, Eye, BarChart3,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { TributoCalendario, PageName, Processo, MemoriaCalculoPortal, SolicitacaoDocumento } from '../types';
import TributoCard from '../components/TributoCard';
import CalendarioMes from '../components/CalendarioMes';
import PortalOverview from '../components/PortalOverview';
import PortalNotificationCenter from '../components/PortalNotificationCenter';
import WhatsAppIcon from '../components/WhatsAppIcon';
import { formatCompetenciaBR, formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';
import { statusHistoricoObrigacao, type StatusHistoricoObrigacao } from '../utils/obrigacaoStatus';
import { registrarCienciaDocumento } from '../utils/cienciaPortal';

const CalculadorasPortal = lazy(() => import('../components/CalculadorasPortal'));
const SolicitacoesDocumentosPortal = lazy(() => import('../components/SolicitacoesDocumentosPortal'));
const PortalProcessos = lazy(() => import('../components/PortalProcessos'));
const PortalDocumentos = lazy(() => import('../components/PortalDocumentos'));
const DadosEmpresaPortal = lazy(() => import('../components/DadosEmpresaPortal'));
const PortalIndicadores = lazy(() => import('../components/PortalIndicadores'));

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

function TabLoading() {
  return (
    <div className="min-h-64 flex items-center justify-center" role="status" aria-label="Carregando conteúdo">
      <div className="w-7 h-7 border-2 border-[var(--m3-primary)] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function resolverStatusPortal(t: any): 'disponivel' | 'processamento' | 'aguardando' {
  if (t.status === 'concluido') return 'disponivel';
  if (t.status === 'aguardando_cliente') return 'aguardando';
  return 'processamento';
}

function formatMoeda(v?: number): string {
  return v != null ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '-';
}

function formatCompetencia(t: any): string {
  return formatCompetenciaBR(t.competencia || t.mesCompetencia || (t.dataVencimento ? t.dataVencimento.slice(0, 7) : undefined));
}

interface DashboardProps {
  onNavigate: (page: PageName) => void;
}

type PortalActiveTab = 'inicio' | 'indicadores' | 'empresa' | 'obrigacoes' | 'processos' | 'solicitacoes' | 'calculadoras';

export default function Dashboard({ onNavigate }: DashboardProps) {
  const { currentUser, activeClienteData, empresasDisponiveis, setActiveClienteId, officeData } = useAuth();
  const [obrigacoes, setObrigacoes] = useState<any[]>([]);
  const [taxes, setTaxes] = useState<any[]>([]);
  const [processos, setProcessos] = useState<Processo[]>([]);
  const [activeTab, setActiveTab] = useState<PortalActiveTab>('inicio');
  const [abaEmpresa, setAbaEmpresa] = useState<'dados' | 'documentos'>('dados');
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [abaObrigacoes, setAbaObrigacoes] = useState<'agenda' | 'historico'>('agenda');
  const [documentos, setDocumentos] = useState<any[]>([]);
  const [memoriasCalculo, setMemoriasCalculo] = useState<MemoriaCalculoPortal[]>([]);
  const [solicitacoesDocumentos, setSolicitacoesDocumentos] = useState<SolicitacaoDocumento[]>([]);
  // Histórico filters
  const [buscaH, setBuscaH] = useState('');
  const [filtroAnoH, setFiltroAnoH] = useState('');
  const [filtroMesH, setFiltroMesH] = useState('');
  const [filtroStatusH, setFiltroStatusH] = useState<'todos' | StatusHistoricoObrigacao>('todos');

  const [selectedTributo, setSelectedTributo] = useState<TributoCalendario | null>(null);

  const hoje = new Date();
  const [mesSelecionado, setMesSelecionado] = useState(hoje.getMonth() + 1);
  const [anoSelecionado, setAnoSelecionado] = useState(hoje.getFullYear());
  const [diaFiltro, setDiaFiltro] = useState<number | null>(null);

  useEffect(() => {
    if (!currentUser || !activeClienteData) return;

    const qT = query(
      collection(db, 'obrigacoes'),
      where('clienteId', '==', activeClienteData.clienteId),
      where('exibirPortalCliente', '==', true)
    );
    const unsubT = onSnapshot(qT, snap => {
      setObrigacoes(snap.docs.map(d => ({ id: d.id, origemColecao: 'obrigacoes', ...d.data() })));
    });

    const qTrib = query(
      collection(db, 'tributos_calendario'),
      where('clienteId', '==', activeClienteData.clienteId)
    );
    const unsubTrib = onSnapshot(qTrib, snap => {
      setTaxes(snap.docs.map(d => ({ id: d.id, origemColecao: 'tributos_calendario', ...d.data() })));
    });

    const qProc = query(
      collection(db, 'processos'),
      where('clienteId', '==', activeClienteData.clienteId),
      where('exibirPortalCliente', '==', true)
    );
    const unsubProc = onSnapshot(qProc, snap => {
      setProcessos(snap.docs.map(d => ({ id: d.id, ...d.data() } as any)));
    });

    const qDocs = query(
      collection(db, 'clientes', activeClienteData.clienteId, 'documentos')
    );
    const unsubDocs = onSnapshot(qDocs, snap => {
      const docsList = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      docsList.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setDocumentos(docsList);
    });

    const qSolicitacoes = query(
      collection(db, 'solicitacoes_documentos'),
      where('clienteId', '==', activeClienteData.clienteId)
    );
    const unsubSolicitacoes = onSnapshot(qSolicitacoes, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as SolicitacaoDocumento));
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setSolicitacoesDocumentos(list);
    }, err => {
      console.error('Erro ao carregar solicitações de documentos:', err);
      setSolicitacoesDocumentos([]);
    });

    return () => {
      unsubT();
      unsubTrib();
      unsubProc();
      unsubDocs();
      unsubSolicitacoes();
    };
  }, [currentUser, activeClienteData]);

  useEffect(() => {
    if (!selectedTributo) return;
    const atualizado = [...obrigacoes, ...taxes].find(item =>
      item.id === selectedTributo.id
      && (item.origemColecao || 'obrigacoes') === (selectedTributo.origemColecao || 'obrigacoes')
    );
    if (atualizado) setSelectedTributo(atualizado as TributoCalendario);
  }, [obrigacoes, taxes]);

  useEffect(() => {
    if (!currentUser || !activeClienteData || activeTab !== 'calculadoras') return;

    const qMemorias = query(
      collection(db, 'memorias_calculo_portal'),
      where('clienteId', '==', activeClienteData.clienteId),
      where('contadorUserId', '==', activeClienteData.contadorUserId)
    );

    return onSnapshot(qMemorias, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as MemoriaCalculoPortal));
      list.sort((a, b) => (b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0));
      setMemoriasCalculo(list);
    }, err => {
      console.error('Erro ao carregar memórias de cálculo:', err);
      setMemoriasCalculo([]);
    });
  }, [currentUser, activeClienteData, activeTab]);

  const tributos = [...obrigacoes, ...taxes];

  const tributosMes = tributos.filter(t => {
    if (!t.dataVencimento) return false;
    const [y, m] = t.dataVencimento.split('-').map(Number);
    return y === anoSelecionado && m === mesSelecionado;
  });

  const tributosFiltrados = tributosMes.filter(t => {
    if (diaFiltro) {
      const d = Number(t.dataVencimento.split('-')[2]);
      return d === diaFiltro;
    }
    return true;
  });

  const anosDisponiveis = useMemo(() => {
    const set = new Set(tributos.map(t => t.dataVencimento?.split('-')[0]).filter(Boolean) as string[]);
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [tributos]);

  const qtdVencidos = useMemo(() =>
    tributos.filter(t => statusHistoricoObrigacao(t) === 'vencido').length,
    [tributos]);

  const tributosFiltradosH = useMemo(() => {
    return tributos.filter(t => {
      const statusH = statusHistoricoObrigacao(t);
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

  const navegarMes = (delta: number) => {
    let m = mesSelecionado + delta;
    let a = anoSelecionado;
    if (m > 12) { m = 1; a++; }
    if (m < 1) { m = 12; a--; }
    setMesSelecionado(m);
    setAnoSelecionado(a);
    setDiaFiltro(null);
  };

  const rawWhatsapp = officeData?.whatsapp || '';
  let cleaned = rawWhatsapp.replace(/\D/g, '');
  if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
  if (cleaned.length > 0 && cleaned.length <= 11) cleaned = '55' + cleaned;
  const linkWhats = cleaned ? `https://wa.me/${cleaned}` : '';

  const handleAbrirSuporte = () => {
    if (!linkWhats) {
      alert('WhatsApp não configurado pelo escritório.');
      return;
    }
    window.open(linkWhats, '_blank');
  };

  const gruposNavegacao: {
    titulo: string;
    itens: { id: PortalActiveTab; label: string; icon: typeof LayoutDashboard }[];
  }[] = [
    {
      titulo: 'Rotina',
      itens: [
        { id: 'inicio', label: 'Início', icon: LayoutDashboard },
        { id: 'obrigacoes', label: 'Obrigações', icon: CalendarDays },
        { id: 'processos', label: 'Processos', icon: Briefcase },
        { id: 'solicitacoes', label: 'Solicitações', icon: FileUp },
      ],
    },
    {
      titulo: 'Empresa',
      itens: [
        { id: 'indicadores', label: 'Indicadores', icon: BarChart3 },
        { id: 'empresa', label: 'Minha empresa', icon: Landmark },
        { id: 'calculadoras', label: 'Cálculos', icon: Calculator },
      ],
    },
  ];

  const todosItens = gruposNavegacao.flatMap(g => g.itens);
  const pendentesSolicitacoes = solicitacoesDocumentos.filter(s => s.status === 'pendente').length;

  const selecionarAba = (aba: PortalActiveTab) => {
    setActiveTab(aba);
    setMenuMobileAberto(false);
  };

  const abrirDestinoPortal = (destino: 'obrigacoes' | 'processos' | 'solicitacoes' | 'documentos') => {
    if (destino === 'documentos') {
      setAbaEmpresa('documentos');
      setActiveTab('empresa');
      return;
    }
    setActiveTab(destino);
  };

  const renderNavegacao = () => (
    <nav className="space-y-5" aria-label="Navegação principal">
      {gruposNavegacao.map(grupo => (
        <div key={grupo.titulo}>
          <p className="px-3.5 mb-1.5 text-[11px] font-semibold text-[#747775]">
            {grupo.titulo}
          </p>
          <div className="space-y-0.5">
            {grupo.itens.map(item => {
              const ativo = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selecionarAba(item.id)}
                  className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left text-[13px] transition-colors ${
                    ativo
                      ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                      : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)] font-medium'
                  }`}
                >
                  <item.icon size={17} className="shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.id === 'solicitacoes' && pendentesSolicitacoes > 0 && (
                    <span className={`ml-auto min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums ${
                      ativo
                        ? 'bg-white/75 text-[var(--m3-on-primary-container)]'
                        : 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]'
                    }`}>
                      {pendentesSolicitacoes}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div>
        <p className="px-3.5 mb-1.5 text-[11px] font-semibold text-[#747775]">
          Atendimento
        </p>
        <button
          type="button"
          onClick={() => { setMenuMobileAberto(false); onNavigate('meu-contador'); }}
          className="flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left text-[13px] font-medium text-[var(--m3-on-surface-variant)] transition-colors hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)]"
        >
          <Users size={17} className="shrink-0" />
          <span>Meu Contador</span>
        </button>
      </div>
    </nav>
  );

  const nomeEscritorioCurto = (officeData?.companyName || 'Calc Contabilidade').replace(/\s+LTDA\.?$/i, '').trim();

  return (
    <div className="min-h-screen bg-[var(--m3-surface)] font-sans text-[var(--m3-on-surface)] pb-20">
      {/* Cabeçalho Google M3 */}
      <header className="sticky top-0 z-50 h-16 border-b border-[#eef2f6] bg-white/90 backdrop-blur-md lg:ml-60">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuMobileAberto(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)] lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu size={18} />
            </button>

            <div className="flex items-center gap-2.5 min-w-0 lg:hidden">
              {officeData?.logoUrl ? (
                <img src={officeData.logoUrl} alt="Logo" className="h-8 w-auto object-contain shrink-0" />
              ) : (
                <div className="w-8 h-8 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-full flex items-center justify-center shrink-0">
                  <Building2 size={16} />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-sm font-semibold text-[var(--m3-on-surface)] truncate leading-tight">
                  {nomeEscritorioCurto}
                </h1>
                <p className="text-[11px] font-medium text-[var(--m3-primary)] leading-tight">
                  Portal do Cliente
                </p>
              </div>
            </div>

            <div className="hidden min-w-0 items-center gap-3 lg:flex">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--m3-on-surface)]">
                  {todosItens.find(item => item.id === activeTab)?.label || 'Início'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PortalNotificationCenter
              clienteId={activeClienteData?.clienteId}
              contadorUserId={activeClienteData?.contadorUserId}
              clienteIds={empresasDisponiveis.map(empresa => empresa.clienteId)}
              tributos={tributos}
              documentos={documentos}
              processos={processos}
              solicitacoes={solicitacoesDocumentos}
              onOpenTributo={tributo => setSelectedTributo(tributo)}
              onOpenTab={abrirDestinoPortal}
            />
            <button
              onClick={() => onNavigate('historico')}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-primary)] transition-colors"
              title="Histórico de pagamentos"
            >
              <History size={18} />
            </button>

            <div className="hidden sm:block h-6 w-px bg-[#eef2f6] mx-1" />

            <div className="flex items-center gap-2.5">
              <div className="hidden sm:block text-right">
                {empresasDisponiveis.length > 1 ? (
                  <select
                    value={activeClienteData?.clienteId || ''}
                    onChange={e => setActiveClienteId(e.target.value)}
                    className="m3-select-pill !h-9 !min-h-9 max-w-[260px] truncate"
                  >
                    {empresasDisponiveis.map(empresa => (
                      <option key={empresa.clienteId} value={empresa.clienteId}>{empresa.nomeEmpresa}</option>
                    ))}
                  </select>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-[var(--m3-on-surface)] leading-tight truncate max-w-[260px]">
                      {activeClienteData?.nomeEmpresa || 'Minha Empresa'}
                    </p>
                    <p className="text-[11px] font-medium text-[#747775] leading-tight tabular-nums mt-0.5">
                      {activeClienteData?.cnpj || 'Portal do Cliente'}
                    </p>
                  </>
                )}
              </div>
              <div className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-[var(--m3-primary-container)] text-xs font-bold text-[var(--m3-on-primary-container)] lg:flex">
                {(activeClienteData?.nomeEmpresa || 'E').trim().charAt(0).toUpperCase()}
              </div>
              <button
                onClick={() => signOut(auth)}
                title="Sair"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-error-container)] hover:text-[var(--m3-error)] transition-colors lg:hidden"
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Sidebar Desktop Google M3 */}
      <aside className="fixed bottom-0 left-0 top-0 z-[60] hidden w-60 flex-col border-r border-[#eef2f6] bg-[var(--m3-surface)] lg:flex">
        <div className="flex h-16 items-center gap-3 px-4 border-b border-[#eef2f6]">
          {officeData?.logoUrl ? (
            <img src={officeData.logoUrl} alt="Logo do escritório" className="h-9 w-9 shrink-0 rounded-xl bg-white p-1 object-contain shadow-[0_1px_2px_rgba(15,23,42,0.06)]" />
          ) : (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
              <Building2 size={18} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p title={officeData?.companyName || 'Calc Contabilidade'} className="truncate text-[13px] font-bold text-[var(--m3-on-surface)] leading-tight">
              {nomeEscritorioCurto}
            </p>
            <p className="text-[11px] font-medium text-[var(--m3-primary)] leading-tight mt-0.5">
              Portal do Cliente
            </p>
          </div>
        </div>

        <div className="px-3 py-3 border-b border-[#eef2f6]">
          <div className="rounded-2xl bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-[10px] font-semibold text-[#747775]">Empresa ativa</p>
            <p title={activeClienteData?.nomeEmpresa} className="mt-0.5 truncate text-xs font-semibold text-[var(--m3-on-surface)]">
              {activeClienteData?.nomeEmpresa || 'Minha empresa'}
            </p>
            <p className="mt-0.5 text-[11px] text-[#747775] tabular-nums truncate">
              {activeClienteData?.cnpj || 'CNPJ não informado'}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 custom-scrollbar">
          {renderNavegacao()}
        </div>

        <div className="border-t border-[#eef2f6] p-3">
          <button
            onClick={() => signOut(auth)}
            className="flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13px] font-medium text-[var(--m3-on-surface-variant)] transition-colors hover:bg-[var(--m3-error-container)] hover:text-[var(--m3-error)]"
          >
            <LogOut size={16} /> Sair
          </button>
        </div>
      </aside>

      {/* Drawer Mobile */}
      {menuMobileAberto && (
        <>
          <button type="button" aria-label="Fechar menu" onClick={() => setMenuMobileAberto(false)} className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm lg:hidden" />
          <aside className="fixed bottom-0 left-0 top-0 z-[70] flex w-[min(82vw,290px)] flex-col bg-[var(--m3-surface)] shadow-2xl lg:hidden">
            <div className="flex items-start justify-between border-b border-[#eef2f6] p-4 bg-white">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--m3-primary)]">Portal do Cliente</p>
                <p className="mt-1 truncate text-sm font-bold text-[var(--m3-on-surface)]">{activeClienteData?.nomeEmpresa || 'Minha empresa'}</p>
                <p className="mt-0.5 text-[11px] text-[#747775] tabular-nums">{activeClienteData?.cnpj || 'CNPJ não informado'}</p>
              </div>
              <button type="button" onClick={() => setMenuMobileAberto(false)} className="rounded-full p-2 text-[#747775] hover:bg-[var(--m3-surface-low)]">
                <X size={18} />
              </button>
            </div>
            {empresasDisponiveis.length > 1 && (
              <div className="px-4 py-3 border-b border-[#eef2f6]">
                <select
                  value={activeClienteData?.clienteId || ''}
                  onChange={e => setActiveClienteId(e.target.value)}
                  className="m3-select-pill w-full"
                >
                  {empresasDisponiveis.map(empresa => (
                    <option key={empresa.clienteId} value={empresa.clienteId}>{empresa.nomeEmpresa}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex-1 overflow-y-auto px-3 py-4">{renderNavegacao()}</div>
            <div className="border-t border-[#eef2f6] p-3">
              <button onClick={() => signOut(auth)} className="flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-[13px] font-medium text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-error-container)] hover:text-[var(--m3-error)]">
                <LogOut size={16} /> Sair
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Conteúdo Principal */}
      <main className="pb-24 lg:pl-60">
        <div className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6 lg:px-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === 'inicio' && (
                <PortalOverview
                  tributos={tributos}
                  documentos={documentos}
                  processos={processos}
                  nomeEmpresa={activeClienteData?.nomeEmpresa}
                  nomeEscritorio={officeData?.companyName}
                  onOpenTributo={tributo => setSelectedTributo(tributo)}
                  onOpenTab={abrirDestinoPortal}
                  onOpenContador={() => onNavigate('meu-contador')}
                />
              )}

              {activeTab === 'empresa' && activeClienteData && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Minha empresa</h2>
                    <div
                      role="tablist"
                      className="inline-flex items-center gap-1 rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)] self-start sm:self-auto"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={abaEmpresa === 'dados'}
                        onClick={() => setAbaEmpresa('dados')}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs transition-all whitespace-nowrap ${
                          abaEmpresa === 'dados'
                            ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                            : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
                        }`}
                      >
                        <Landmark size={14} /> Dados cadastrais
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={abaEmpresa === 'documentos'}
                        onClick={() => setAbaEmpresa('documentos')}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs transition-all whitespace-nowrap ${
                          abaEmpresa === 'documentos'
                            ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                            : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
                        }`}
                      >
                        <FileText size={14} /> Pasta digital
                      </button>
                    </div>
                  </div>
                  <Suspense fallback={<TabLoading />}>
                    {abaEmpresa === 'dados' ? (
                      <DadosEmpresaPortal clienteId={activeClienteData.clienteId} />
                    ) : (
                      <PortalDocumentos documentos={documentos} solicitacoes={solicitacoesDocumentos} />
                    )}
                  </Suspense>
                </div>
              )}

              {activeTab === 'obrigacoes' && (
                <div className="space-y-5">
                  {/* Cabeçalho + Sub-abas em pílula */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Obrigações</h2>
                    <div
                      role="tablist"
                      className="inline-flex items-center gap-1 rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)] self-start sm:self-auto"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={abaObrigacoes === 'agenda'}
                        onClick={() => setAbaObrigacoes('agenda')}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs transition-all whitespace-nowrap ${
                          abaObrigacoes === 'agenda'
                            ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                            : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
                        }`}
                      >
                        <CalendarDays size={14} /> Agenda
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={abaObrigacoes === 'historico'}
                        onClick={() => setAbaObrigacoes('historico')}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs transition-all whitespace-nowrap ${
                          abaObrigacoes === 'historico'
                            ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                            : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
                        }`}
                      >
                        <History size={14} /> Histórico
                        {qtdVencidos > 0 && (
                          <span className="min-w-[18px] h-[18px] bg-[var(--m3-error)] text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 tabular-nums">
                            {qtdVencidos}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    {abaObrigacoes === 'agenda' ? (
                      <motion.div
                        key="agenda"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-5"
                      >
                        {/* Barra de Período M3 */}
                        <div className="m3-card p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
                              <CalendarDays size={18} />
                            </div>
                            <div>
                              <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                                {MESES[mesSelecionado - 1]} de {anoSelecionado}
                              </h3>
                              <p className="text-xs text-[#747775] tabular-nums">
                                {tributosMes.length} obrigaç{tributosMes.length === 1 ? 'ão' : 'ões'} no mês
                                {diaFiltro ? ` · Filtrando dia ${String(diaFiltro).padStart(2, '0')}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {diaFiltro && (
                              <button
                                type="button"
                                onClick={() => setDiaFiltro(null)}
                                className="m3-pill text-xs"
                              >
                                <X size={13} /> Limpar dia
                              </button>
                            )}
                            <div className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-surface-low)] p-1">
                              <button
                                type="button"
                                onClick={() => navegarMes(-1)}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-white hover:text-[var(--m3-primary)] transition-colors"
                                aria-label="Mês anterior"
                              >
                                <ChevronLeft size={17} />
                              </button>
                              <span className="px-3 text-xs font-semibold text-[var(--m3-on-surface)] min-w-[110px] text-center">
                                {MESES[mesSelecionado - 1]}
                              </span>
                              <button
                                type="button"
                                onClick={() => navegarMes(1)}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-white hover:text-[var(--m3-primary)] transition-colors"
                                aria-label="Próximo mês"
                              >
                                <ChevronRight size={17} />
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5 items-start">
                          <div className="m3-card p-5">
                            <CalendarioMes
                              ano={anoSelecionado}
                              mes={mesSelecionado}
                              tributos={tributosMes}
                              onDiaClick={(d) => setDiaFiltro(diaFiltro === d ? null : d)}
                              diaSelecionado={diaFiltro}
                            />
                          </div>

                          <div className="space-y-3 min-w-0">
                            <div className="flex items-center justify-between px-1">
                              <h3 className="text-xs font-semibold text-[#747775]">
                                {diaFiltro
                                  ? `Vencimentos em ${String(diaFiltro).padStart(2, '0')}/${String(mesSelecionado).padStart(2, '0')}/${anoSelecionado}`
                                  : 'Próximos vencimentos'}
                              </h3>
                              <span className="text-xs font-medium text-[#747775] tabular-nums">
                                {tributosFiltrados.length} ite{tributosFiltrados.length === 1 ? 'm' : 'ns'}
                              </span>
                            </div>

                            {tributosFiltrados.length === 0 ? (
                              <div className="m3-card py-16 text-center px-6">
                                <div className="w-12 h-12 bg-[var(--m3-surface-low)] rounded-full flex items-center justify-center mx-auto mb-3 text-[#747775]">
                                  <CalendarDays size={22} />
                                </div>
                                <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nada para este período</p>
                                <p className="text-xs text-[#747775] mt-1">Selecione outro mês ou clique em outra data do calendário.</p>
                              </div>
                            ) : (
                              <div className="space-y-3">
                                {tributosFiltrados.map(t => (
                                  <div key={`${t.origemColecao || 'obrigacoes'}-${t.id}`} onClick={() => setSelectedTributo(t)} className="cursor-pointer">
                                    <TributoCard tributo={t} compact />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="historico"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4"
                      >
                        {/* Filtros padronizados em Pílula 40px */}
                        <div className="m3-card p-4 space-y-3">
                          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                            <div className="relative flex-1 min-w-0">
                              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
                              <input
                                type="text"
                                placeholder="Buscar obrigação ou competência..."
                                value={buscaH}
                                onChange={e => setBuscaH(e.target.value)}
                                className="m3-input-pill w-full pl-10 pr-4"
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={filtroAnoH}
                                onChange={e => setFiltroAnoH(e.target.value)}
                                className="m3-select-pill"
                              >
                                <option value="">Todos os anos</option>
                                {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
                              </select>
                              <select
                                value={filtroMesH}
                                onChange={e => setFiltroMesH(e.target.value)}
                                className="m3-select-pill"
                              >
                                <option value="">Todos os meses</option>
                                {MESES.map((m, i) => (
                                  <option key={i + 1} value={String(i + 1).padStart(2, '0')}>{m}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#eef2f6]">
                            {(['todos', 'pago', 'concluido', 'vencido', 'em_aberto'] as const).map(s => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setFiltroStatusH(s)}
                                className={`m3-pill ${filtroStatusH === s ? 'm3-pill-active' : ''}`}
                              >
                                {s === 'todos' ? 'Todos' : s === 'pago' ? 'Pago' : s === 'concluido' ? 'Concluída' : s === 'vencido' ? 'Vencido' : 'Em aberto'}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Tabela Desktop Responsiva */}
                        <div className="hidden sm:block m3-card overflow-hidden">
                          {tributosFiltradosH.length === 0 ? (
                            <div className="py-16 text-center">
                              <div className="w-12 h-12 bg-[var(--m3-surface-low)] rounded-full flex items-center justify-center mx-auto mb-3 text-[#747775]">
                                <FileText size={22} />
                              </div>
                              <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhuma obrigação encontrada</p>
                            </div>
                          ) : (
                            <table className="w-full table-fixed text-left border-collapse">
                              <thead>
                                <tr className="border-b border-[#eef2f6] bg-[var(--m3-surface)]">
                                  <th className="w-[34%] pl-5 pr-3 py-3.5 text-xs font-medium text-[#747775]">Documento</th>
                                  <th className="w-[14%] px-2.5 py-3.5 text-xs font-medium text-[#747775]">Competência</th>
                                  <th className="w-[13%] px-2.5 py-3.5 text-xs font-medium text-[#747775]">Vencimento</th>
                                  <th className="w-[13%] px-2.5 py-3.5 text-xs font-medium text-[#747775]">Valor</th>
                                  <th className="w-[13%] px-2.5 py-3.5 text-xs font-medium text-[#747775]">Status</th>
                                  <th className="w-[13%] pl-2 pr-5 py-3.5 text-xs font-medium text-[#747775] text-right">Ações</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#f1f5f9]">
                                {tributosFiltradosH.map(t => {
                                  const stH = statusHistoricoObrigacao(t);
                                  const tituloFmt = formatTituloObrigacao(t.titulo);
                                  return (
                                    <tr
                                      key={`${t.origemColecao || 'obrigacoes'}-${t.id}`}
                                      onClick={() => setSelectedTributo(t)}
                                      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setSelectedTributo(t); }}
                                      tabIndex={0}
                                      className="cursor-pointer transition-colors hover:bg-[var(--m3-surface)] focus:bg-[var(--m3-surface)] focus:outline-none group"
                                    >
                                      <td className="pl-5 pr-3 py-3.5">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <p title={tituloFmt} className="truncate text-[13px] font-semibold text-[var(--m3-on-surface)] group-hover:text-[var(--m3-primary)] transition-colors">
                                            {tituloFmt}
                                          </p>
                                          {Array.isArray(t.anexos) && t.anexos.length > 1 && (
                                            <span className="shrink-0 inline-flex items-center rounded-full bg-[var(--m3-primary-container)]/70 px-2 py-0.5 text-[10px] font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                                              {t.anexos.length} arquivos
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="px-2.5 py-3.5 text-xs text-[var(--m3-on-surface-variant)] tabular-nums truncate">{formatCompetencia(t)}</td>
                                      <td className="px-2.5 py-3.5 text-xs text-[var(--m3-on-surface-variant)] tabular-nums">{formatDataBR(t.dataVencimento)}</td>
                                      <td className="px-2.5 py-3.5 text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums truncate">{formatMoeda(t.valorApurado)}</td>
                                      <td className="px-2.5 py-3.5">
                                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap ${
                                          stH === 'pago' || stH === 'concluido'
                                            ? 'bg-[var(--m3-success-container)] text-[var(--m3-success)]'
                                            : stH === 'vencido'
                                              ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]'
                                              : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                                        }`}>
                                          {stH === 'pago' || stH === 'concluido' ? <CheckCircle2 size={11} /> : stH === 'vencido' ? <AlertCircle size={11} /> : <Clock size={11} />}
                                          {stH === 'pago' ? 'Pago' : stH === 'concluido' ? 'Concluída' : stH === 'vencido' ? 'Vencido' : 'Em aberto'}
                                        </span>
                                      </td>
                                      <td className="pl-2 pr-5 py-3.5 text-right">
                                        <div className="inline-flex items-center justify-end gap-1">
                                          {t.comprovanteUrl && (
                                            <a
                                              href={t.comprovanteUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                              onClick={event => event.stopPropagation()}
                                              className="p-1.5 text-[#747775] hover:text-[var(--m3-primary)] hover:bg-[var(--m3-surface-low)] rounded-full transition-colors"
                                              title="Baixar comprovante"
                                            >
                                              <Download size={14} />
                                            </a>
                                          )}
                                          {t.linkDocumento && (
                                            <a
                                              href={t.linkDocumento}
                                              target="_blank"
                                              rel="noreferrer"
                                              onClick={event => {
                                                event.stopPropagation();
                                                void registrarCienciaDocumento(t, activeClienteData?.nomeEmpresa);
                                              }}
                                              className="p-1.5 text-[#747775] hover:text-[var(--m3-primary)] hover:bg-[var(--m3-surface-low)] rounded-full transition-colors"
                                              title="Ver documento principal"
                                            >
                                              <ExternalLink size={14} />
                                            </a>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setSelectedTributo(t)}
                                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/60 transition-colors"
                                          >
                                            <Eye size={13} /> Abrir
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

                        {/* Cards Mobile */}
                        <div className="sm:hidden space-y-3">
                          {tributosFiltradosH.length === 0 ? (
                            <div className="m3-card py-14 text-center">
                              <p className="text-xs font-semibold text-[#747775]">Nenhuma obrigação encontrada</p>
                            </div>
                          ) : (
                            tributosFiltradosH.map(t => {
                              const stH = statusHistoricoObrigacao(t);
                              return (
                                <div
                                  key={`${t.origemColecao || 'obrigacoes'}-${t.id}`}
                                  onClick={() => setSelectedTributo(t)}
                                  className="cursor-pointer m3-card p-4 space-y-3 transition-shadow hover:shadow-md"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <p className="text-sm font-semibold text-[var(--m3-on-surface)] leading-snug">{formatTituloObrigacao(t.titulo)}</p>
                                      {Array.isArray(t.anexos) && t.anexos.length > 1 && (
                                        <span className="inline-flex items-center rounded-full bg-[var(--m3-primary-container)]/70 px-2 py-0.5 text-[10px] font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                                          {t.anexos.length} arquivos disponíveis
                                        </span>
                                      )}
                                    </div>
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                                      stH === 'pago' || stH === 'concluido'
                                        ? 'bg-[var(--m3-success-container)] text-[var(--m3-success)]'
                                        : stH === 'vencido'
                                          ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]'
                                          : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                                    }`}>
                                      {stH === 'pago' ? 'Pago' : stH === 'concluido' ? 'Concluída' : stH === 'vencido' ? 'Vencido' : 'Em aberto'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-4 text-xs text-[#747775] tabular-nums">
                                    <span>Comp.: {formatCompetencia(t)}</span>
                                    <span>Venc.: {formatDataBR(t.dataVencimento)}</span>
                                  </div>
                                  <div className="flex items-center justify-between pt-2 border-t border-[#f1f5f9]">
                                    <span className="text-sm font-bold text-[var(--m3-on-surface)] tabular-nums">{formatMoeda(t.valorApurado)}</span>
                                    <div className="flex items-center gap-1.5">
                                      {t.comprovanteUrl && (
                                        <a href={t.comprovanteUrl} target="_blank" rel="noreferrer" onClick={event => event.stopPropagation()} className="p-2 bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] rounded-full">
                                          <Download size={14} />
                                        </a>
                                      )}
                                      {t.linkDocumento && (
                                        <a
                                          href={t.linkDocumento}
                                          target="_blank"
                                          rel="noreferrer"
                                          onClick={event => {
                                            event.stopPropagation();
                                            void registrarCienciaDocumento(t, activeClienteData?.nomeEmpresa);
                                          }}
                                          className="p-2 bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] rounded-full"
                                        >
                                          <ExternalLink size={14} />
                                        </a>
                                      )}
                                      <button type="button" onClick={() => setSelectedTributo(t)} className="m3-btn-tonal !py-1.5 !px-3.5 !text-xs">
                                        <Eye size={13} /> Resumo
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>

                        {tributosFiltradosH.length > 0 && (
                          <p className="text-xs font-medium text-[#747775] text-center tabular-nums">
                            {tributosFiltradosH.length} obrigaç{tributosFiltradosH.length === 1 ? 'ão' : 'ões'} encontrada{tributosFiltradosH.length === 1 ? '' : 's'}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <Suspense fallback={<TabLoading />}>
                {activeTab === 'indicadores' && activeClienteData && (
                  <PortalIndicadores
                    clienteId={activeClienteData.clienteId}
                    nomeEmpresa={activeClienteData.nomeEmpresa}
                    cnpj={activeClienteData.cnpj}
                  />
                )}

                {activeTab === 'processos' && (
                  <PortalProcessos
                    processos={processos}
                    onContact={() => onNavigate('meu-contador')}
                  />
                )}

                {activeTab === 'solicitacoes' && currentUser && (
                  <SolicitacoesDocumentosPortal
                    solicitacoes={solicitacoesDocumentos}
                    clienteAuthUid={currentUser.uid}
                  />
                )}

                {activeTab === 'calculadoras' && (
                  <CalculadorasPortal memorias={memoriasCalculo} />
                )}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Botão flutuante WhatsApp — estilo M3 refinado */}
        {linkWhats && (
          <div className="fixed bottom-5 right-5 z-40">
            <motion.button
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              onClick={handleAbrirSuporte}
              title="Falar com o escritório no WhatsApp"
              aria-label="Falar com o escritório no WhatsApp"
              className="group inline-flex items-center gap-2.5 rounded-full bg-white hover:bg-[#F0FDF4] text-[#1F1F1F] p-1.5 sm:pl-2 sm:pr-4 shadow-[0_6px_24px_rgba(15,23,42,0.12)] ring-1 ring-black/[0.06] transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(37,211,102,0.22)] active:scale-95"
            >
              <span className="relative flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_2px_8px_rgba(37,211,102,0.38)] transition-transform group-hover:scale-105">
                <WhatsAppIcon size={17} />
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#25D366]" />
              </span>
              <span className="hidden sm:inline text-xs font-semibold tracking-tight text-[#1F1F1F]">
                WhatsApp
              </span>
            </motion.button>
          </div>
        )}
      </main>

      <footer className="pb-10 lg:pl-60 text-center">
        <p className="text-[11px] text-[#747775]/70 font-medium">Operado por Calc Sistemas</p>
      </footer>

      {/* Modal de Detalhes da Obrigação */}
      <AnimatePresence>
        {selectedTributo && (
          <div className="fixed inset-0 flex items-center justify-center z-[200] p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
              onClick={() => setSelectedTributo(null)}
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 12 }}
              className="relative w-full max-w-lg z-[210]"
            >
              <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border-0">
                <div className="px-6 py-5 border-b border-[#eef2f6] flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#747775]">Resumo da obrigação</p>
                    <h3 className="font-bold text-[var(--m3-on-surface)] text-base truncate mt-0.5">
                      {formatTituloObrigacao(selectedTributo.titulo)}
                    </h3>
                  </div>
                  <button
                    onClick={() => setSelectedTributo(null)}
                    className="w-9 h-9 flex items-center justify-center rounded-full text-[#747775] hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)] transition-colors shrink-0"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="p-5 bg-[var(--m3-surface)] max-h-[75vh] overflow-y-auto custom-scrollbar">
                  <TributoCard tributo={selectedTributo} />
                </div>
                <div className="px-6 py-4 bg-white border-t border-[#eef2f6] flex justify-end">
                  <button
                    onClick={() => setSelectedTributo(null)}
                    className="m3-btn-outlined h-9 px-5 text-xs"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
