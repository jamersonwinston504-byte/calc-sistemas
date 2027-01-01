// ============================================================
// Página de Gestão de Clientes — CRUD completo
// ============================================================

import { useState, useEffect, useMemo } from 'react';
import PageHelp from '../components/PageHelp';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';
import {
  UserPlus, Search, Building2, Trash2, Edit2, X, Check,
  ChevronDown, Phone, Mail, MapPin, FileText, Users, AlertTriangle,
  Globe, Plus, CheckCircle2, Clock, AlertCircle, BarChart3
} from 'lucide-react';
import {
  collection, query, where, limit, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, auth, functions } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Cliente, Page } from '../types';
import GedDocumentos from '../components/GedDocumentos';
import SolicitacoesDocumentosEscritorio from '../components/SolicitacoesDocumentosEscritorio';
import ClienteIndicadoresPanel from '../components/ClienteIndicadoresPanel';
import {
  isValidDocumentoFiscal,
  maskCNPJ,
  maskCPF,
  maskPhone,
} from '../calculadoras/utils';
import {
  getClientePortalByClienteId,
  listenTributosByCliente,
  deletarTributo,
  marcarTributoPagoContador,
  resolverStatusTributo,
  type TributoCalendario,
  type ClientePortal,
} from '../services/tributosPortalService';
import { pausarVinculosCliente, reativarVinculosCliente } from '../services/clienteStatus';

const ESTADOS_BR = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

const REGIMES = [
  'Simples Nacional',
  'Lucro Presumido',
  'Lucro Real',
  'MEI',
  'Pessoa Física',
  'Isento/Imune'
];

const ATIVIDADES = [
  'Comércio',
  'Serviço',
  'Indústria',
  'Misto',
  'Rural',
  'Transporte',
  'Profissão Regulamentada'
];

const REGIME_COLORS: Record<string, string> = {
  'simples nacional': 'bg-green-50 text-green-600 border-green-100',
  'lucro presumido': 'bg-blue-50 text-blue-600 border-blue-100',
  'lucro real': 'bg-purple-50 text-purple-600 border-purple-100',
  'mei': 'bg-orange-50 text-orange-600 border-orange-100',
  'pessoa física': 'bg-slate-50 text-slate-600 border-slate-100',
  'isento/imune': 'bg-rose-50 text-rose-600 border-rose-100'
};

const clienteVazio = (): Omit<Cliente, 'id' | 'userId' | 'createdAt' | 'updatedAt'> => ({
  nome_empresa: '',
  tipoPessoa: 'juridica',
  cnpj: '',
  cpf: '',
  inscricao_estadual: '',
  inscricao_municipal: '',
  regime_tributario: 'Simples Nacional',
  atividade: 'Serviço',
  estado: '',
  email: '',
  telefone: '',
  observacoes: '',
  status: 'ativo',
  statusVigenciaInicio: new Date().toISOString().slice(0, 7),
});

interface ClientesPageProps {
  onNavigate: (page: Page) => void;
  initialClienteId?: string;
  initialAction?: string;
  onClearInitial?: () => void;
}

export default function ClientesPage({ onNavigate, initialClienteId, initialAction, onClearInitial }: ClientesPageProps) {
  const { currentUser, userData, planLimiteClientes, planStatus } = useAuth();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtroRegime, setFiltroRegime] = useState('');
  const [abaStatus, setAbaStatus] = useState<'ativos' | 'inativos'>('ativos');
  const [showModal, setShowModal] = useState(false);
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [abaInicialModal, setAbaInicialModal] = useState<'dados' | 'indicadores' | 'documentos'>('dados');
  const [confirmDelete, setConfirmDelete] = useState<Cliente | null>(null);
  const [clientePortal, setClientePortal] = useState<Cliente | null>(null);

  // ── carrega clientes em tempo real ──
  useEffect(() => {
    if (!currentUser) {
      setLoading(false);
      return;
    }

    setLoading(true);

    // timer de segurança para não travar no loading infinitamente
    const safetyTimer = setTimeout(() => {
      setLoading(false);
    }, 5000);

    const effectiveId = userData?.officeId || currentUser?.uid;

    const q = query(
      collection(db, 'clientes'),
      where('userId', '==', effectiveId)
    );
    const unsub = onSnapshot(q, {
      next: (snap) => {
        clearTimeout(safetyTimer);
        // ordenamos e limitamos a 500 no js para evitar instabilidade do orderby/limit() no firebase
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Cliente));
        const sorted = docs
          .sort((a, b) => (a.nome_empresa || '').localeCompare(b.nome_empresa || ''))
          .slice(0, 500);

        setClientes(sorted);
        setLoading(false);
      },
      error: (err) => {
        clearTimeout(safetyTimer);
        console.error("erro ao carregar clientes:", err);
        setLoading(false);
      }
    });

    return () => {
      clearTimeout(safetyTimer);
      unsub();
    };
  }, [currentUser?.uid]);

  const clientesFiltrados = clientes.filter(c => {
    const statusCliente = c.status ?? 'ativo';
    const matchStatus = abaStatus === 'ativos' ? statusCliente !== 'inativo' : statusCliente === 'inativo';
    const matchBusca =
      (c.nome_empresa || '').toLowerCase().includes(busca.toLowerCase()) ||
      (c.cnpj && c.cnpj.includes(busca)) ||
      (c.cpf && c.cpf.includes(busca)) ||
      (c.email && (c.email || '').toLowerCase().includes(busca.toLowerCase()));
    const matchRegime = !filtroRegime || c.regime_tributario === filtroRegime;
    return matchStatus && matchBusca && matchRegime;
  });
  const totalAtivos = clientes.filter(c => (c.status ?? 'ativo') !== 'inativo').length;
  const totalInativos = clientes.filter(c => c.status === 'inativo').length;

  const handleEditar = (c: Cliente) => {
    setEditando(c);
    setAbaInicialModal('dados');
    setShowModal(true);
  };

  const handleAbrirIndicadores = (c: Cliente) => {
    setEditando(c);
    setAbaInicialModal('indicadores');
    setShowModal(true);
  };

  const handleNovoCliente = () => {
    setEditando(null);
    setAbaInicialModal('dados');
    setShowModal(true);
  };

  useEffect(() => {
    if (initialAction === 'new') {
      handleNovoCliente();
      onClearInitial?.();
    }
  }, [initialAction]);

  useEffect(() => {
    if (!initialClienteId || clientes.length === 0) return;
    const found = clientes.find(c => c.id === initialClienteId);
    if (found) {
      setAbaStatus((found.status ?? 'ativo') === 'inativo' ? 'inativos' : 'ativos');
      handleEditar(found);
      onClearInitial?.();
    }
  }, [initialClienteId, clientes]);

  const handleDeletar = async () => {
    if (!confirmDelete) return;
    const isOwner = confirmDelete.userId === currentUser?.uid || (userData?.officeId && confirmDelete.userId === userData.officeId);
    if (!currentUser || !isOwner) {
      toast.error('Você não tem permissão para excluir este cliente.');
      return;
    }
    
    try {
      await deleteDoc(doc(db, 'clientes', confirmDelete.id));
      toast.success('Cliente excluído com sucesso');
      setConfirmDelete(null);
    } catch (error: any) {
      console.error('erro ao excluir cliente:', error);
      if (error.code === 'permission-denied') {
        toast.error('Você não tem permissão para excluir este cliente.');
      } else {
        toast.error('Erro ao excluir cliente. Tente novamente.');
      }
    }
  };

  const renderRegimeBadge = (regime?: string) => (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${REGIME_COLORS[regime?.toLowerCase() || ''] || 'bg-slate-50 text-slate-600 border-slate-100'}`}>
      {(regime || 'Não informado')}
    </span>
  );

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Cabeçalho — Google Material 3 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Clientes</h2>
            <PageHelp title="Clientes" description="Centraliza o cadastro das empresas e pessoas atendidas pelo escritório e os acessos ao portal do cliente." items={["Mantenha identificação, contatos e enquadramento atualizados.", "Use o cadastro nos vínculos, processos, tarefas e solicitações.", "Gerencie o acesso individual ao portal do cliente."]} />
          </div>
          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
            <p className="text-slate-500 text-[13px] tabular-nums">
              {clientes.length} cliente{clientes.length !== 1 ? 's' : ''} cadastrado{clientes.length !== 1 ? 's' : ''}
            </p>
            {planLimiteClientes > 0 && (
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-24 bg-[var(--m3-surface-container)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${clientes.length >= planLimiteClientes
                        ? 'bg-[var(--m3-error)]'
                        : clientes.length >= planLimiteClientes * 0.8
                          ? 'bg-[var(--m3-warning)]'
                          : 'bg-[var(--m3-primary)]'
                      }`}
                    style={{ width: `${Math.min(100, (clientes.length / planLimiteClientes) * 100)}%` }}
                  />
                </div>
                <span className={`text-xs font-semibold tabular-nums ${clientes.length >= planLimiteClientes ? 'text-[var(--m3-error)]' : 'text-slate-500'}`}>
                  {clientes.length}/{planLimiteClientes}
                </span>
              </div>
            )}
          </div>
        </div>
        <button
          id="step-clients-add"
          type="button"
          onClick={handleNovoCliente}
          className="m3-btn-filled w-full sm:w-auto"
        >
          <UserPlus size={15} />
          Novo cliente
        </button>
      </div>

      {/* Barra de Abas e Filtros M3 */}
      <div className="m3-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5">
          {([
            { id: 'ativos', label: 'Ativos', total: totalAtivos },
            { id: 'inativos', label: 'Inativos', total: totalInativos },
          ] as const).map((aba) => (
            <button
              key={aba.id}
              type="button"
              onClick={() => setAbaStatus(aba.id)}
              className={`m3-pill ${abaStatus === aba.id ? 'm3-pill-active' : ''}`}
            >
              {aba.label}
              <span className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${abaStatus === aba.id ? 'bg-white/60 text-[var(--m3-on-primary-container)]' : 'bg-white text-slate-500'}`}>
                {aba.total}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-xl">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
            <input
              type="text"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por nome, CPF/CNPJ ou e-mail..."
              className="m3-input-pill w-full pl-10 pr-4"
            />
          </div>
          <select
            value={filtroRegime}
            onChange={e => setFiltroRegime(e.target.value)}
            className="m3-select-pill w-full sm:w-auto sm:min-w-[185px]"
          >
            <option value="">Todos os regimes</option>
            {REGIMES.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>

      {/* conteúdo */}
      {loading ? (
        <div className="flex justify-center items-center py-24">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--m3-primary)]" />
        </div>
      ) : clientesFiltrados.length === 0 ? (
        <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl flex flex-col items-center justify-center py-20 px-6 gap-4 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#F0F4F9] flex items-center justify-center">
            <Users size={28} className="text-[var(--m3-on-surface-variant)]" />
          </div>
          <div>
            <p className="font-semibold text-[var(--m3-on-surface)]">
              {busca || filtroRegime ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'}
            </p>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1">
              {busca || filtroRegime
                ? 'Tente outros termos de busca'
                : 'Cadastre seu primeiro cliente para começar'}
            </p>
          </div>
          {!busca && !filtroRegime && (
            <button
              type="button"
              onClick={handleNovoCliente}
              className="mt-2 m3-btn-tonal px-5 py-2.5 text-xs"
            >
              <UserPlus size={15} />
              Cadastrar primeiro cliente
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <AnimatePresence>
            {clientesFiltrados.map(c => (
              <motion.div
                key={c.id}
                layout
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.07)] rounded-2xl p-5 flex flex-col gap-3.5 transition-all group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      {(c.nome_empresa || '??').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        title={c.nome_empresa}
                        className="font-semibold text-[var(--m3-on-surface)] text-[13.5px] leading-snug line-clamp-2 break-words"
                      >
                        {c.nome_empresa}
                      </p>
                      {(c.cnpj || c.cpf) && (
                        <p className="text-[11px] text-[var(--m3-on-surface-variant)] mt-0.5 tabular-nums">{c.cpf || c.cnpj}</p>
                      )}
                    </div>
                  </div>
                  {/* ações */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAbrirIndicadores(c)}
                      className="p-1.5 rounded-full hover:bg-[var(--m3-primary-container)]/60 text-slate-400 hover:text-[var(--m3-primary)] transition-colors"
                      title="Indicadores da empresa"
                    >
                      <BarChart3 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setClientePortal(c)}
                      className="p-1.5 rounded-full hover:bg-[var(--m3-primary-container)]/60 text-slate-400 hover:text-[var(--m3-primary)] transition-colors"
                      title="Portal do cliente"
                    >
                      <Globe size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditar(c)}
                      className="p-1.5 rounded-full hover:bg-[var(--m3-primary-container)]/60 text-slate-400 hover:text-[var(--m3-primary)] transition-colors"
                      title="Editar"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(c)}
                      className="p-1.5 rounded-full hover:bg-[#FCE8E6] text-slate-400 hover:text-[#B3261E] transition-colors"
                      title="Excluir"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* badges */}
                <div className="flex flex-wrap gap-1.5">
                  {renderRegimeBadge(c.regime_tributario)}
                  {c.atividade && (
                    <span className="px-2.5 py-0.5 text-[10.5px] font-medium rounded-full bg-[var(--m3-primary-container)]/50 text-[var(--m3-on-primary-container)]">
                      {c.atividade}
                    </span>
                  )}
                  {c.estado && (
                    <span className="px-2.5 py-0.5 text-[10.5px] font-medium rounded-full bg-[#F0F4F9] text-[var(--m3-on-surface-variant)]">
                      {c.estado}
                    </span>
                  )}
                </div>

                {/* dados de contato */}
                <div className="space-y-1.5 text-xs text-[var(--m3-on-surface-variant)]">
                  {c.email && (
                    <div className="flex items-center gap-2">
                      <Mail size={12} className="text-slate-400 shrink-0" />
                      <span className="truncate" title={c.email}>{c.email}</span>
                    </div>
                  )}
                  {c.telefone && (
                    <div className="flex items-center gap-2">
                      <Phone size={12} className="text-slate-400 shrink-0" />
                      <span className="tabular-nums">{c.telefone}</span>
                    </div>
                  )}
                  {c.observacoes && (
                    <div className="flex items-start gap-2">
                      <FileText size={12} className="text-slate-400 shrink-0 mt-0.5" />
                      <span className="truncate text-slate-400 italic" title={c.observacoes}>{c.observacoes}</span>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* modal criar / editar */}
      <AnimatePresence>
        {showModal && (
          <ClienteFormModal
            cliente={editando}
            abaInicial={abaInicialModal}
            totalClientes={clientes.length}
            onClose={() => { setShowModal(false); setEditando(null); }}
          />
        )}
      </AnimatePresence>

      {/* modal confirmar exclusão */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
            onClick={e => { if (e.target === e.currentTarget) setConfirmDelete(null); }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4"
            >
              <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mx-auto">
                <AlertTriangle size={22} className="text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Excluir cliente?</h3>
                <p className="text-sm text-slate-500 mt-1">
                  <strong>{confirmDelete.nome_empresa}</strong> será removido permanentemente.
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeletar}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition-colors"
                >
                  Excluir
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* modal portal do cliente */}
      <AnimatePresence>
        {clientePortal && (
          <PortalClienteModal
            cliente={clientePortal}
            onClose={() => setClientePortal(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ── modal portal do cliente ──────────────────────────────────
interface PortalClienteModalProps {
  cliente: Cliente;
  onClose: () => void;
}

function PortalClienteModal({ cliente, onClose }: PortalClienteModalProps) {
  const { currentUser } = useAuth();
  const [portalData, setPortalData] = useState<ClientePortal | null | 'loading'>('loading');
  const [tributos, setTributos] = useState<TributoCalendario[]>([]);
  const [abaAtiva, setAbaAtiva] = useState<'tributos' | 'solicitacoes' | 'configurar'>('tributos');

  // formulário de criação de acesso
  const [email, setEmail] = useState(cliente.email || '');
  const [senha, setSenha] = useState('');
  const [criando, setCriando] = useState(false);
  const [erroCriacao, setErroCriacao] = useState('');
  const [sucesso, setSucesso] = useState('');

  // estados para filtro de período
  const [mesFiltro, setMesFiltro] = useState<number>(new Date().getMonth() + 1);
  const [anoFiltro, setAnoFiltro] = useState<number>(new Date().getFullYear());

  useEffect(() => {
    if (!currentUser) return;

    setPortalData('loading');
    const timer = setTimeout(() => {
      if (portalData === 'loading') {
        setPortalData(null);
      }
    }, 5000);

    getClientePortalByClienteId(cliente.id, currentUser.uid)
      .then(data => {
        clearTimeout(timer);
        setPortalData(data);
      })
      .catch(err => {
        clearTimeout(timer);
        console.error('erro ao buscar dados do portal:', err);
        setPortalData(null);
      });

    return () => clearTimeout(timer);
  }, [cliente.id, currentUser?.uid]);

  useEffect(() => {
    if (!currentUser || !portalData || portalData === 'loading') return;
    const unsub = listenTributosByCliente(currentUser.uid, cliente.id, setTributos);
    return unsub;
  }, [currentUser, portalData, cliente.id]);

  const handleCriarAcesso = async () => {
    if (!email.trim() || !senha.trim()) {
      setErroCriacao('Preencha o e-mail e a senha temporária.');
      return;
    }
    if (senha.length < 6) {
      setErroCriacao('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    setCriando(true);
    setErroCriacao('');
    try {
      const fn = httpsCallable(functions, 'criarAcessoPortal');
      await fn({ clienteId: cliente.id, email: email.trim(), senhaTemporaria: senha });
      setSucesso('Acesso criado! O cliente pode acessar clientes.calcsistemas.com.br com as credenciais informadas.');
      // recarrega o mapeamento
      const novo = await getClientePortalByClienteId(cliente.id, currentUser!.uid);
      setPortalData(novo);
      setAbaAtiva('tributos');
    } catch (error: any) {
      console.error('erro ao salvar cliente:', error);
      const errorMsg = error.code === 'permission-denied'
        ? 'Erro de permissão: limite de plano atingido ou falta de autorização.'
        : 'Erro ao salvar informações do cliente. Tente novamente.';
      toast.error(errorMsg);
    } finally {
      setCriando(false);
    }
  };

  const statusIcon = (t: TributoCalendario) => {
    const s = resolverStatusTributo(t);
    if (s === 'pago') return <CheckCircle2 size={14} className="text-blue-500" />;
    if (s === 'atrasado') return <AlertCircle size={14} className="text-rose-500" />;
    return <Clock size={14} className="text-amber-500" />;
  };

  const statusLabel = (t: TributoCalendario) => {
    const s = resolverStatusTributo(t);
    if (s === 'pago') return { text: 'Pago', cls: 'bg-blue-50 text-blue-700 border-blue-100' };
    if (s === 'atrasado') return { text: 'Atrasado', cls: 'bg-rose-50 text-rose-700 border-rose-100' };
    return { text: 'Pendente', cls: 'bg-amber-50 text-amber-700 border-amber-100' };
  };

  const tributosFiltrados = useMemo(() => {
    return tributos.filter(t => {
      const competencia = t.mesCompetencia || t.competencia || '';
      if (!competencia) return true;
      if (competencia.includes('-')) {
        const [a, m] = competencia.split('-').map(Number);
        return m === mesFiltro && a === anoFiltro;
      }
      const [m, a] = competencia.split('/').map(Number);
      return m === mesFiltro && a === anoFiltro;
    });
  }, [tributos, mesFiltro, anoFiltro]);

  const pagos = tributosFiltrados.filter(t => resolverStatusTributo(t) === 'pago').length;
  const total = tributosFiltrados.length;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        className="bg-white rounded-lg shadow-2xl w-full max-w-lg overflow-hidden"
      >
        {/* header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
              <Globe size={15} className="text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Portal do cliente</h2>
              <p className="text-xs text-slate-400">{cliente.nome_empresa}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition-colors">
            <X size={18} />
          </button>
        </div>

        {portalData === 'loading' ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {/* tabs */}
            <div className="flex border-b border-slate-100 px-6">
              {portalData && (
                <>
                  <button
                    onClick={() => setAbaAtiva('tributos')}
                    className={`py-3 px-3 text-xs font-bold border-b-2 transition-colors -mb-px ${abaAtiva === 'tributos' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-700'}`}
                  >
                    Tributos {total > 0 && `(${pagos}/${total})`}
                  </button>
                  <button
                    onClick={() => setAbaAtiva('solicitacoes')}
                    className={`py-3 px-3 text-xs font-bold border-b-2 transition-colors -mb-px ${abaAtiva === 'solicitacoes' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-700'}`}
                  >
                    Solicitações
                  </button>
                </>
              )}
              <button
                onClick={() => setAbaAtiva('configurar')}
                className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors -mb-px ${abaAtiva === 'configurar' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-700'}`}
              >
                {portalData ? 'Reconfigurar acesso' : 'Criar acesso'}
              </button>
            </div>

            {/* aba tributos */}
            {abaAtiva === 'tributos' && portalData && (
              <div className="p-6 space-y-3 max-h-[55vh] overflow-y-auto">
                {sucesso && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-700 font-semibold">
                    {sucesso}
                  </div>
                )}

                <div className="flex items-center gap-2 mb-4 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <div className="flex-1">
                    <select
                      value={mesFiltro}
                      onChange={e => setMesFiltro(Number(e.target.value))}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:border-blue-500"
                    >
                      {['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'].map((m, i) => (
                        <option key={m} value={i + 1}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <select
                      value={anoFiltro}
                      onChange={e => setAnoFiltro(Number(e.target.value))}
                      className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:border-blue-500"
                    >
                      {[2023, 2024, 2025, 2026].map(a => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {tributosFiltrados.length === 0 ? (
                  <div className="text-center py-8 space-y-2">
                    <p className="text-sm font-semibold text-slate-500">Nenhum tributo enviado ainda</p>
                    <p className="text-xs text-slate-400">Use o botão "Enviar para portal" nas calculadoras</p>
                  </div>
                ) : (
                  tributosFiltrados.map(t => {
                    const { text, cls } = statusLabel(t);
                    return (
                      <div key={t.id} className="flex items-center justify-between gap-3 p-3 border border-slate-100 rounded-lg hover:border-slate-200 transition-colors">
                        <div className="flex items-center gap-2 min-w-0">
                          {statusIcon(t)}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-800 truncate">{t.titulo}</p>
                            <p className="text-[11px] text-slate-400">{t.competencia} · Vence {t.dataVencimento}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${cls}`}>{text}</span>
                          <span className="text-xs font-bold text-slate-700">
                            {t.valorApurado.toLocaleString('pt-BR', { style: 'currency', currency: 'brl' })}
                          </span>
                          {t.status !== 'pago' && (
                            <button
                              onClick={() => marcarTributoPagoContador(t.id)}
                              className="p-1 rounded hover:bg-blue-50 text-slate-300 hover:text-blue-600 transition-colors"
                              title="Marcar como pago"
                            >
                              <Check size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => deletarTributo(t.id)}
                            className="p-1 rounded hover:bg-rose-50 text-slate-300 hover:text-rose-500 transition-colors"
                            title="Remover"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {abaAtiva === 'solicitacoes' && portalData && (
              <div className="p-6 max-h-[62vh] overflow-y-auto">
                <SolicitacoesDocumentosEscritorio
                  clienteId={cliente.id}
                  contadorUserId={portalData.contadorUserId}
                />
              </div>
            )}

            {/* aba configurar acesso */}
            {abaAtiva === 'configurar' && (
              <div className="p-6 space-y-4">
                {portalData ? (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-700">
                    <p className="font-bold">Acesso ativo</p>
                    <p className="mt-0.5">E-mail atual: <span className="font-semibold">{portalData.email}</span></p>
                    <p className="mt-1 text-blue-600">Preencha abaixo para atualizar o e-mail ou redefinir a senha.</p>
                  </div>
                ) : (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-xs text-blue-700">
                    <p className="font-bold">Este cliente ainda não tem acesso ao portal</p>
                    <p className="mt-0.5">Defina um e-mail e senha temporária. O cliente acessa em <span className="font-semibold">clientes.calcsistemas.com.br</span></p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">E-mail de acesso</label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="email@empresa.com"
                    className="w-full border border-slate-200 rounded-md px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Senha temporária</label>
                  <input
                    type="text"
                    value={senha}
                    onChange={e => setSenha(e.target.value)}
                    placeholder="mín. 6 caracteres"
                    className="w-full border border-slate-200 rounded-md px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all placeholder:text-slate-400"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">O cliente deverá criar uma nova senha no primeiro acesso.</p>
                  <p className="text-[10px] text-slate-400 font-semibold">
                    {cliente.atividade || 'Não informada'}
                  </p>
                </div>

                {erroCriacao && (
                  <p className="text-xs text-rose-500 font-semibold bg-rose-50 px-3 py-2 rounded-lg">{erroCriacao}</p>
                )}
                {sucesso && (
                  <p className="text-xs text-blue-700 font-semibold bg-blue-50 px-3 py-2 rounded-lg">{sucesso}</p>
                )}

                <button
                  onClick={handleCriarAcesso}
                  disabled={criando}
                  className="w-full py-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {criando ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Globe size={15} />
                  )}
                  {criando ? 'Criando...' : portalData ? 'Atualizar acesso' : 'Criar acesso ao portal'}
                </button>
              </div>
            )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

// ── modal de formulário (criar e editar) ─────────────────────
interface ClienteFormModalProps {
  cliente: Cliente | null; // null = criar novo
  abaInicial?: 'dados' | 'indicadores' | 'documentos';
  totalClientes: number;
  onClose: () => void;
}

function ClienteFormModal({ cliente, abaInicial = 'dados', totalClientes, onClose }: ClienteFormModalProps) {
  const isEditing = !!cliente;
  const { planLimiteClientes, planStatus, userData, currentUser } = useAuth();
  const [abaAtiva, setAbaAtiva] = useState<'dados' | 'indicadores' | 'documentos'>(isEditing ? abaInicial : 'dados');
  const [form, setForm] = useState<ReturnType<typeof clienteVazio>>(
    cliente
      ? {
        nome_empresa: cliente.nome_empresa,
        tipoPessoa: cliente.tipoPessoa || (cliente.cpf || cliente.regime_tributario === 'Pessoa Física' ? 'fisica' : 'juridica'),
        cnpj: maskCNPJ(cliente.cnpj ?? ''),
        cpf: maskCPF(cliente.cpf ?? ''),
        inscricao_estadual: cliente.inscricao_estadual ?? '',
        inscricao_municipal: cliente.inscricao_municipal ?? '',
        regime_tributario: cliente.regime_tributario ?? 'Simples Nacional',
        atividade: cliente.atividade ?? 'Serviço',
        estado: cliente.estado ?? '',
        email: cliente.email ?? '',
        telefone: maskPhone(cliente.telefone ?? ''),
        observacoes: cliente.observacoes ?? '',
        status: cliente.status ?? 'ativo',
        statusVigenciaInicio: cliente.statusVigenciaInicio ?? new Date().toISOString().slice(0, 7),
      }
      : clienteVazio()
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const set = (field: string, value: string) =>
    setForm(f => ({ ...f, [field]: value }));

  const handleSalvar = async () => {
    if (!form.nome_empresa.trim()) { setErro('Informe o nome da empresa.'); return; }
    const tipoDocumento = form.tipoPessoa === 'fisica' ? 'cpf' : 'cnpj';
    const documento = tipoDocumento === 'cpf' ? form.cpf : form.cnpj;
    if (documento && !isValidDocumentoFiscal(documento, tipoDocumento)) {
      setErro(tipoDocumento === 'cpf' ? 'Informe um CPF válido.' : 'Informe um CNPJ válido, numérico ou alfanumérico.');
      return;
    }
    setSalvando(true);
    setErro('');
    const user = auth.currentUser;
    if (!user) { setErro('Usuário não autenticado.'); setSalvando(false); return; }

    try {
      const payload = {
        nome_empresa: form.nome_empresa.trim(),
        tipoPessoa: form.tipoPessoa,
        cnpj: form.tipoPessoa === 'juridica' ? form.cnpj || null : null,
        cpf: form.tipoPessoa === 'fisica' ? form.cpf || null : null,
        inscricao_estadual: form.inscricao_estadual || null,
        inscricao_municipal: form.inscricao_municipal || null,
        regime_tributario: form.regime_tributario || null,
        atividade: (form as any).atividade || null,
        estado: form.estado || null,
        email: form.email || null,
        telefone: form.telefone || null,
        observacoes: form.observacoes || null,
        status: (form as any).status || 'ativo',
        statusVigenciaInicio: (form as any).statusVigenciaInicio || null,
        updatedAt: serverTimestamp(),
      };

      if (isEditing && cliente) {
        const statusAnterior = cliente.status ?? 'ativo';
        const statusAtual = ((form as any).status || 'ativo') as 'ativo' | 'inativo';
        const statusVigenciaInicio = (form as any).statusVigenciaInicio || new Date().toISOString().slice(0, 7);
        const effectiveId = userData?.officeId || user.uid;
        await updateDoc(doc(db, 'clientes', cliente.id), payload);
        if (statusAnterior === 'ativo' && statusAtual === 'inativo') {
          await pausarVinculosCliente(cliente.id, effectiveId, statusVigenciaInicio);
        } else if (statusAnterior === 'inativo' && statusAtual === 'ativo') {
          await reativarVinculosCliente(cliente.id, effectiveId, statusVigenciaInicio);
        }
      } else {
        // verifica limite de clientes do plano
        if (planLimiteClientes > 0 && totalClientes >= planLimiteClientes) {
          const nomesPlanoBloqueio: Record<string, string> = {
            essencial: 'essencial (15 clientes)',
            consultor: 'consultor (50 clientes)',
            teste: 'teste grátis (50 clientes)',
            escritorio: 'escritório (150 clientes)',
          };
          setErro(`Você atingiu o limite de ${planLimiteClientes} clientes do plano ${nomesPlanoBloqueio[planStatus] ?? planStatus}. Faça upgrade para adicionar mais.`);
          setSalvando(false);
          return;
        }
        await addDoc(collection(db, 'clientes'), {
          ...payload,
          userId: userData?.officeId || user.uid,
          createdAt: serverTimestamp(),
        });
        window.dispatchEvent(new CustomEvent('tourClientCreated'));
      }
      onClose();
    } catch (e: any) {
      console.error('error saving client:', e);
      const errorMsg = e.code === 'permission-denied'
        ? 'Erro de permissão: verifique seu plano ou autorização.'
        : `Erro ao salvar: ${e.message || 'erro inesperado'}`;
      setErro(errorMsg);
      setSalvando(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        className={`bg-white rounded-2xl shadow-2xl w-full overflow-hidden transition-all ${
          abaAtiva === 'indicadores' ? 'max-w-6xl' : 'max-w-xl'
        }`}
      >
        {/* header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-xl flex items-center justify-center shrink-0">
              {abaAtiva === 'indicadores'
                ? <BarChart3 size={15} />
                : isEditing
                  ? <Edit2 size={15} />
                  : <UserPlus size={15} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {cliente ? cliente.nome_empresa : 'Novo cliente'}
              </h2>
              {cliente && (cliente.cnpj || cliente.cpf) && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {cliente.cpf || cliente.cnpj}{cliente.regime_tributario ? ` · ${cliente.regime_tributario}` : ''}
                </p>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 transition-colors shrink-0">
            <X size={18} />
          </button>
        </div>

        {/* tabs — só aparece ao editar */}
        {isEditing && (
          <div className="flex border-b border-slate-100 px-6 gap-1">
            {(['dados', 'indicadores', 'documentos'] as const).map(aba => (
              <button
                key={aba}
                type="button"
                onClick={() => setAbaAtiva(aba)}
                className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors -mb-px ${abaAtiva === aba
                  ? 'border-[var(--m3-primary)] text-[var(--m3-primary)]'
                  : 'border-transparent text-slate-400 hover:text-slate-700'
                  }`}
              >
                {aba === 'dados' ? 'Dados gerais' : aba === 'indicadores' ? 'Indicadores' : 'Documentos / GED'}
              </button>
            ))}
          </div>
        )}

        {/* Conteúdo da aba Dados Gerais */}
        {abaAtiva === 'dados' && (
          <>
            <div className="p-6 space-y-4 max-h-[65vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Nome da empresa <span className="text-rose-500">*</span>
                </label>
                <input
                  autoFocus
                  type="text"
                  value={form.nome_empresa}
                  onChange={e => set('nome_empresa', e.target.value)}
                  placeholder="Ex.: Padaria Silva LTDA"
                  className="w-full border border-slate-200 rounded-md px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all placeholder:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Tipo de pessoa</label>
                  <select
                    value={form.tipoPessoa}
                    onChange={e => {
                      const tipoPessoa = e.target.value as 'juridica' | 'fisica';
                      setForm(current => ({
                        ...current,
                        tipoPessoa,
                        regime_tributario: tipoPessoa === 'fisica'
                          ? 'Pessoa Física'
                          : current.regime_tributario === 'Pessoa Física' ? 'Simples Nacional' : current.regime_tributario,
                      }));
                      setErro('');
                    }}
                    className="w-full border border-slate-200 rounded-md px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all bg-white"
                  >
                    <option value="juridica">Pessoa jurídica</option>
                    <option value="fisica">Pessoa física</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                    {form.tipoPessoa === 'fisica' ? 'CPF' : 'CNPJ'}
                  </label>
                  <input
                    type="text"
                    value={form.tipoPessoa === 'fisica' ? form.cpf : form.cnpj}
                    onChange={e => {
                      set(form.tipoPessoa === 'fisica' ? 'cpf' : 'cnpj', form.tipoPessoa === 'fisica' ? maskCPF(e.target.value) : maskCNPJ(e.target.value));
                      setErro('');
                    }}
                    placeholder={form.tipoPessoa === 'fisica' ? '000.000.000-00' : '00.000.000/0000-00'}
                    autoCapitalize="characters"
                    className="w-full border border-slate-200 rounded-md px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all placeholder:text-slate-400"
                  />
                  {form.tipoPessoa === 'juridica' && (
                    <p className="mt-1 text-[10px] leading-relaxed text-slate-400">Aceita o CNPJ tradicional e o alfanumérico de 14 posições.</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Regime tributário</label>
                  <select
                    value={form.regime_tributario}
                    onChange={e => set('regime_tributario', e.target.value)}
                    className="w-full border border-slate-200 rounded-md px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all bg-white"
                  >
                    {REGIMES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Atividade econômica</label>
                  <select
                    value={(form as any).atividade}
                    onChange={e => set('atividade', e.target.value)}
                    className="w-full border border-slate-200 rounded-md px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all bg-white"
                  >
                    {ATIVIDADES.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Inscrição estadual</label>
                  <input
                    type="text"
                    value={form.inscricao_estadual}
                    onChange={e => set('inscricao_estadual', e.target.value)}
                    placeholder="000.000.000.000"
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Inscrição municipal</label>
                  <input
                    type="text"
                    value={form.inscricao_municipal}
                    onChange={e => set('inscricao_municipal', e.target.value)}
                    placeholder="000.000.000"
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Estado (UF)</label>
                  <select
                    value={form.estado}
                    onChange={e => set('estado', e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all bg-white"
                  >
                    <option value="">Selecionar...</option>
                    {ESTADOS_BR.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">E-mail</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={e => set('email', e.target.value)}
                    placeholder="contato@empresa.com"
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Telefone</label>
                <input
                  type="tel"
                  value={form.telefone}
                  onChange={e => set('telefone', maskPhone(e.target.value))}
                  placeholder="(82) 99999-9999"
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">Observações</label>
                <textarea
                  value={form.observacoes}
                  onChange={e => set('observacoes', e.target.value)}
                  rows={2}
                  placeholder="Informações adicionais..."
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400 resize-none"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-700">Status do cliente</p>
                    <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                      Clientes inativos não geram novas obrigações automáticas
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => set('status', (form as any).status === 'ativo' ? 'inativo' : 'ativo')}
                      className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition-all ${
                        (form as any).status === 'ativo'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${(form as any).status === 'ativo' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      {(form as any).status === 'ativo' ? 'Ativo' : 'Inativo'}
                    </button>
                    <input
                      type="month"
                      value={(form as any).statusVigenciaInicio || ''}
                      onChange={e => set('statusVigenciaInicio', e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className={`mt-3 rounded-lg border px-3 py-2 ${(form as any).status === 'inativo' ? 'border-amber-100 bg-amber-50' : 'border-emerald-100 bg-emerald-50'}`}>
                  <p className={`text-[10px] font-bold ${(form as any).status === 'inativo' ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {(form as any).status === 'inativo'
                      ? 'Ao salvar, os vínculos ativos serão pausados a partir do período informado. Obrigações já geradas permanecem no histórico.'
                      : 'Ao salvar como ativo, vínculos pausados poderão voltar a gerar obrigações a partir do período informado.'}
                  </p>
                </div>
              </div>

              {erro && (
                <p className="text-xs text-rose-500 font-semibold bg-rose-50 px-3 py-2 rounded-lg">{erro}</p>
              )}
            </div>

            {/* Footer */}
            <div className="flex gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-md border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvar}
                disabled={salvando}
                className="flex-1 py-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-all disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {salvando ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Check size={15} />
                )}
                {salvando ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar cliente'}
              </button>
            </div>
          </>
        )}

        {/* Conteúdo da aba Indicadores */}
        {abaAtiva === 'indicadores' && cliente && (
          <div className="p-6 max-h-[80vh] overflow-y-auto bg-[var(--m3-surface)]">
            <ClienteIndicadoresPanel
              cliente={cliente}
              officeUserId={cliente.userId || userData?.officeId || currentUser?.uid || ''}
            />
          </div>
        )}

        {/* Conteúdo da aba Documentos */}
        {abaAtiva === 'documentos' && cliente && (
          <div className="p-6 max-h-[65vh] overflow-y-auto">
            <GedDocumentos clienteId={cliente.id} clienteNome={cliente.nome_empresa} />
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
