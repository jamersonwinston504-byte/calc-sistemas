// ============================================================
// Página de Gestão de Equipe & Acessos — Unificada (RH Sistemas)
// ============================================================

import { useState, useEffect } from 'react';
import PageHelp from '../components/PageHelp';
import { motion, AnimatePresence } from 'motion/react';
import {
  UserPlus, Search, Trash2, Edit2, X, Check,
  AlertTriangle, Users, Shield, Key, UserX,
  Phone, Calendar, Clock, Building2, ChevronRight,
  Mail, Briefcase, ScrollText, LinkIcon,
} from 'lucide-react';
import {
  collection, query, where, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp, getDocs, setDoc
} from 'firebase/firestore';
import { db, auth } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Cliente, Funcionario, Departamento, Page, UserRole, UserProfile } from '../types';
import { maskCPF, maskPhone } from '../calculadoras/utils';
import { toast } from 'react-hot-toast';

// --- Constantes e Helpers ---

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  manager: 'Gestor',
  leader: 'Líder de Depto',
  staff: 'Operacional',
  viewer: 'Visualizador',
};

const ROLE_COLORS: Record<UserRole, string> = {
  admin: 'bg-rose-50 text-rose-600 ring-rose-100',
  manager: 'bg-amber-50 text-amber-600 ring-amber-100',
  leader: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
  staff: 'bg-blue-50 text-blue-600 ring-blue-100',
  viewer: 'bg-slate-100 text-slate-500 ring-slate-200',
};

const STATUS_BADGE: Record<string, string> = {
  ativo: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  pendente: 'bg-amber-50 text-amber-600 ring-amber-100',
  inativo: 'bg-slate-100 text-slate-400 ring-slate-200',
};

function getInitials(nome: string) {
  const parts = nome.trim().split(' ').filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const getPermissions = (role: UserRole) => {
  return [
    { label: 'Visualizar dashboard', allowed: true },
    { label: 'Gerenciar clientes', allowed: ['admin', 'manager', 'leader'].includes(role) },
    { label: 'Gerenciar tarefas', allowed: ['admin', 'manager', 'leader', 'staff'].includes(role) },
    { label: 'Gerenciar financeiro', allowed: ['admin', 'manager'].includes(role) },
    { label: 'Configurações de equipe', allowed: role === 'admin' },
  ];
};

interface EquipePageProps {
  onNavigate: (page: Page) => void;
  embedded?: boolean;
}

export default function EquipePage({ onNavigate, embedded = false }: EquipePageProps) {
  const { currentUser, userData } = useAuth();

  // States principais
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [usuariosSistema, setUsuariosSistema] = useState<UserProfile[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);

  // UI States
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtroDep, setFiltroDep] = useState('');

  // Modal States
  const [showMembroModal, setShowMembroModal] = useState(false);
  const [membroParaEditar, setMembroParaEditar] = useState<any | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<any | null>(null);

  useEffect(() => {
    if (!currentUser) return;

    setLoading(true);

    const effectiveId = userData?.officeId || currentUser.uid;

    // Listeners em tempo real
    const qF = query(collection(db, 'funcionarios'), where('userId', '==', effectiveId));
    const unsubF = onSnapshot(qF, snap => {
      setFuncionarios(snap.docs.map(d => ({ id: d.id, ...d.data() } as Funcionario)));
      setLoading(false);
    });

    const qU = query(collection(db, 'usuarios'), where('officeId', '==', effectiveId));
    const unsubU = onSnapshot(qU, snap => {
      setUsuariosSistema(snap.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
    });

    // Carga inicial de dados auxiliares
    getDocs(query(collection(db, 'departamentos'), where('userId', '==', effectiveId)))
      .then(snap => setDepartamentos(snap.docs.map(d => ({ id: d.id, ...d.data() } as Departamento))));

    getDocs(query(collection(db, 'clientes'), where('userId', '==', effectiveId)))
      .then(snap => setClientes(snap.docs.map(d => ({ id: d.id, ...d.data() } as Cliente))));

    return () => { unsubF(); unsubU(); };
  }, [currentUser?.uid, userData?.officeId]);

  // Handlers
  const handleNovoMembro = () => {
    setMembroParaEditar(null);
    setShowMembroModal(true);
  };

  const handleEditarMembro = (m: any) => {
    setMembroParaEditar(m);
    setShowMembroModal(true);
  };

  const handleDeletarFuncionario = async () => {
    if (!confirmDelete) return;
    try {
      const idParaDeletar = confirmDelete.funcionario?.id || confirmDelete.id;
      await deleteDoc(doc(db, 'funcionarios', idParaDeletar));
      toast.success('Registro removido com sucesso');
    } catch (e) {
      console.error(e);
      toast.error('Erro ao remover registro');
    } finally {
      setConfirmDelete(null);
    }
  };

  // Helpers de Renderização
  const nomeDep = (id?: string) => departamentos.find(d => d.id === id)?.nome;

  // Lista Unificada de Membros
  const membrosUnificados = (() => {
    const base = funcionarios.map(f => {
      const u = usuariosSistema.find(user => user.email.toLowerCase() === f.email?.toLowerCase());
      return {
        id: f.id,
        nome: f.nome,
        email: f.email,
        telefone: f.telefone,
        cargo: f.cargo,
        departamentoId: f.departamentoId,
        funcionario: f,
        usuario: u,
        temAcesso: !!u
      };
    });

    usuariosSistema.forEach(u => {
      const existe = base.some(b => b.email?.toLowerCase() === u.email.toLowerCase());
      if (!existe) {
        base.push({
          id: u.uid,
          nome: u.nome || 'Convidado',
          email: u.email,
          telefone: '',
          cargo: 'Acesso externo',
          departamentoId: u.departmentId,
          funcionario: undefined,
          usuario: u,
          temAcesso: true
        });
      }
    });

    return base.filter(m => m.email?.toLowerCase() !== currentUser?.email?.toLowerCase());
  })();

  const filtrados = membrosUnificados.filter(m => {
    const text = (m.nome + ' ' + (m.cargo || '') + ' ' + (m.email || '')).toLowerCase();
    const searchMatch = text.includes(busca.toLowerCase());
    const depMatch = !filtroDep || m.departamentoId === filtroDep;
    return searchMatch && depMatch;
  });

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      {embedded ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[var(--m3-on-surface-variant)] text-[13px]">
            Controle colaboradores, cargos e níveis de acesso ao sistema.
          </p>
          <button
            onClick={handleNovoMembro}
            className="m3-btn-filled h-9 px-4 text-xs self-start sm:self-auto"
          >
            <UserPlus size={16} />
            <span>Novo membro</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2"><h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Equipe</h1><PageHelp title="Equipe" description="Cadastre os colaboradores do escritório para distribuir responsabilidades e acompanhar a execução do trabalho." items={["Defina os dados e o departamento de cada pessoa.", "Os integrantes podem ser responsáveis por obrigações, processos e tarefas.", "A disponibilidade da equipe alimenta os filtros operacionais."]} /></div>
            <p className="text-[var(--m3-on-surface-variant)] text-[13px]">Controle colaboradores e níveis de acesso ao sistema.</p>
          </div>
          <button
            onClick={handleNovoMembro}
            className="m3-btn-filled h-9 px-4 text-xs"
          >
            <UserPlus size={16} />
            <span>Novo membro</span>
          </button>
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--m3-on-surface-variant)]" size={16} />
            <input
              type="text"
              placeholder="Buscar por nome, cargo ou e-mail..."
              className="m3-input-pill w-full pl-10 pr-4 text-xs"
              value={busca}
              onChange={e => setBusca(e.target.value)}
            />
          </div>
          <div className="w-full md:w-64">
            <select
              value={filtroDep}
              onChange={e => setFiltroDep(e.target.value)}
              className="m3-input-pill w-full px-4 text-xs"
            >
              <option value="">Todos departamentos</option>
              {departamentos.map(d => (
                <option key={d.id} value={d.id}>{d.nome}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {loading ? (
          <div key="skeleton" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 h-[180px] animate-pulse" />
            ))}
          </div>
        ) : filtrados.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-20 bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl"
          >
            <div className="w-16 h-16 bg-[#F0F4F9] rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Users size={30} className="text-[var(--m3-on-surface-variant)]" />
            </div>
            <p className="text-[var(--m3-on-surface)] font-semibold">Nenhum membro encontrado</p>
            <p className="text-[var(--m3-on-surface-variant)] text-xs mt-1">Tente ajustar sua busca ou filtros</p>
          </motion.div>
        ) : (
          <div key="grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Card do Proprietário (ADMIN) */}
            <motion.div
              layout
              className="bg-[var(--m3-primary)] rounded-2xl p-5 flex flex-col gap-4 relative overflow-hidden group shadow-[0_2px_8px_rgba(11,87,208,0.16)]"
            >
              <div className="flex items-start justify-between gap-3 relative z-10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 text-white font-semibold text-sm shrink-0">
                    {getInitials(userData?.nome || 'AD')}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate text-sm leading-tight">
                      {userData?.nome || 'Proprietário'}
                    </p>
                    <p className="text-[11px] text-white/80 font-medium mt-0.5">Administrador</p>
                  </div>
                </div>
                <Shield size={16} className="text-white/50" />
              </div>

              <div className="flex flex-wrap gap-1.5 relative z-10">
                <span className="px-2.5 py-0.5 text-[10px] font-semibold rounded-full bg-white/20 text-white">
                  Proprietário
                </span>
                <span className="px-2.5 py-0.5 text-[10px] font-semibold rounded-full bg-white/15 text-white">
                  Sistema
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-white/90 relative z-10">
                <div className="flex items-center gap-2">
                  <Mail size={12} className="text-white/60 shrink-0" />
                  <span className="truncate">{currentUser?.email}</span>
                </div>
              </div>

              <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full -mr-12 -mt-12 pointer-events-none" />
            </motion.div>

            {filtrados.map(m => (
              <motion.div
                key={m.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.07)] rounded-2xl p-5 flex flex-col gap-4 transition-all group relative"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center font-semibold text-sm shrink-0">
                      {getInitials(m.nome)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--m3-on-surface)] truncate text-sm leading-tight group-hover:text-[var(--m3-primary)] transition-colors">{m.nome}</p>
                      <p className="text-[11px] text-[var(--m3-on-surface-variant)] font-medium mt-0.5">
                        {m.cargo || 'Membro'} • {nomeDep(m.departamentoId) || 'Geral'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleEditarMembro(m)}
                      className="p-1.5 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 transition-colors"
                      title="Editar"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      onClick={() => setConfirmDelete(m)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                      title="Excluir"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Badges */}
                <div className="flex flex-wrap gap-1.5">
                  <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full border ${m.temAcesso ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-slate-50 text-slate-400 border-slate-100'}`}>
                    {m.temAcesso ? 'Acesso ativo' : 'Sem acesso'}
                  </span>
                  {m.usuario?.role && (
                    <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full border bg-blue-50 text-blue-700 border-blue-100`}>
                      {ROLE_LABELS[m.usuario.role as UserRole]}
                    </span>
                  )}
                </div>

                {/* Dados de contato */}
                <div className="space-y-1.5 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <Mail size={12} className="text-slate-400 shrink-0" />
                    <span className="truncate">{m.email}</span>
                  </div>
                  {m.telefone && (
                    <div className="flex items-center gap-2">
                      <Phone size={12} className="text-slate-400 shrink-0" />
                      <span>{m.telefone}</span>
                    </div>
                  )}
                </div>

                {!m.temAcesso && (
                  <button
                    onClick={() => handleEditarMembro(m)}
                    className="mt-2 text-[10px] font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 w-fit group/btn"
                  >
                    Gerenciar <ChevronRight size={10} className="group-hover/btn:translate-x-0.5 transition-transform" />
                  </button>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </AnimatePresence>

      {/* Modais Principal */}
      <AnimatePresence>
        {showMembroModal && (
          <MembroEquipeModal
            membro={membroParaEditar}
            departamentos={departamentos}
            clientes={clientes}
            officeId={userData?.officeId || currentUser?.uid || ''}
            onClose={() => { setShowMembroModal(false); setMembroParaEditar(null); }}
          />
        )}
        {confirmDelete && (
          <ConfirmDeleteModal
            nome={confirmDelete.nome}
            onConfirm={handleDeletarFuncionario}
            onCancel={() => setConfirmDelete(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function MembroEquipeModal({
  membro, departamentos, clientes, officeId, onClose
}: {
  membro: any | null;
  departamentos: Departamento[];
  clientes: Cliente[];
  officeId: string;
  onClose: () => void;
}) {
  const [tabModal, setTabModal] = useState<'perfil' | 'acesso'>('perfil');
  const [salvando, setSalvando] = useState(false);
  const [darAcesso, setDarAcesso] = useState(membro ? !!membro.usuario : true);
  const [showClientesList, setShowClientesList] = useState(false);

  // RH Data
  const [rh, setRh] = useState({
    nome: membro?.nome || '',
    email: membro?.email || '',
    whatsapp: membro?.telefone || '',
    cargo: membro?.cargo || '',
    departamentoId: membro?.departamentoId || '',
    cpf: membro?.funcionario?.cpf || '',
    dataAdmissao: membro?.funcionario?.dataAdmissao || '',
    dataAniversario: membro?.funcionario?.dataAniversario || '',
    observacoesInternas: membro?.funcionario?.observacoesInternas || '',
  });

  // Access Data
  const [access, setAccess] = useState({
    role: (membro?.usuario?.role || 'staff') as UserRole,
    clientesVinculados: membro?.usuario?.clientesVinculados || [] as string[],
  });

  const toggleCliente = (id: string) => {
    setAccess(a => ({
      ...a,
      clientesVinculados: a.clientesVinculados.includes(id)
        ? a.clientesVinculados.filter(c => c !== id)
        : [...a.clientesVinculados, id],
    }));
  };

  const handleSalvar = async () => {
    if (!rh.nome) { toast.error('Nome é obrigatório'); return; }
    setSalvando(true);
    try {
      const funcPayload: any = {
        nome: rh.nome,
        email: rh.email || '',
        telefone: rh.whatsapp || '',
        cargo: rh.cargo || '',
        departamentoId: rh.departamentoId || '',
        cpf: rh.cpf || '',
        dataAdmissao: rh.dataAdmissao || '',
        dataAniversario: rh.dataAniversario || '',
        observacoesInternas: rh.observacoesInternas || '',
        userId: officeId,
        updatedAt: serverTimestamp(),
      };

      let currentFuncId = membro?.funcionario?.id;

      if (currentFuncId) {
        await updateDoc(doc(db, 'funcionarios', currentFuncId), funcPayload);
      } else {
        const docRef = await addDoc(collection(db, 'funcionarios'), {
          ...funcPayload,
          createdAt: serverTimestamp()
        });
        currentFuncId = docRef.id;
      }

      if (darAcesso) {
        if (!rh.email) {
          toast.error('E-mail é necessário para conceder acesso');
          setSalvando(false);
          return;
        }

        const userPayload = {
          nome: rh.nome,
          email: rh.email.toLowerCase().trim(),
          role: access.role,
          departmentId: rh.departamentoId,
          clientesVinculados: access.clientesVinculados,
          officeId,
          updatedAt: serverTimestamp(),
        };

        if (membro?.usuario?.uid) {
          await updateDoc(doc(db, 'usuarios', membro.usuario.uid), userPayload);
        } else {
          const userRef = doc(collection(db, 'usuarios'));
          await setDoc(userRef, {
            ...userPayload,
            status: 'pendente',
            createdAt: serverTimestamp(),
            invitedBy: officeId,
          });
        }
      }

      toast.success(membro ? 'Membro atualizado com sucesso!' : 'Membro cadastrado com sucesso!');
      onClose();
    } catch (e: any) {
      console.error('Error saving member:', e);
      const errorMsg = e.code === 'permission-denied'
        ? 'Erro de permissão: Você não tem autorização para realizar esta alteração.'
        : `Erro ao salvar: ${e.message || 'Erro inesperado'}`;
      toast.error(errorMsg);
    } finally {
      setSalvando(false);
    }
  };

  const permissionsList = getPermissions(access.role);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[200] flex items-center justify-center p-4 overflow-hidden"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>

      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
        className="bg-white rounded-xl shadow-2xl w-full max-w-xl flex flex-col max-h-[90vh] overflow-hidden">

        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
              {membro ? <Edit2 size={15} className="text-blue-600" /> : <UserPlus size={15} className="text-blue-600" />}
            </div>
            <h2 className="text-base font-bold text-slate-900">
              {membro ? 'Editar membro da equipe' : 'Novo membro da equipe'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="flex border-b border-slate-100 px-6">
          <button
            onClick={() => setTabModal('perfil')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors -mb-px ${tabModal === 'perfil' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-700'}`}
          >
            Dados da Equipe
          </button>
          <button
            onClick={() => setTabModal('acesso')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors -mb-px ${tabModal === 'acesso' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-700'}`}
          >
            Acesso e Permissões
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
          {tabModal === 'perfil' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                    Nome completo <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={rh.nome}
                    onChange={e => setRh({ ...rh, nome: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                    placeholder="Ex: João Silva"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">WhatsApp / Celular</label>
                  <input
                    type="tel"
                    value={rh.whatsapp}
                    onChange={e => setRh({ ...rh, whatsapp: maskPhone(e.target.value) })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                    placeholder="(00) 00000-0000"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">CPF</label>
                  <input
                    type="text"
                    value={rh.cpf}
                    onChange={e => setRh({ ...rh, cpf: maskCPF(e.target.value) })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                    placeholder="000.000.000-00"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Cargo / Função</label>
                  <input
                    type="text"
                    value={rh.cargo}
                    onChange={e => setRh({ ...rh, cargo: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                    placeholder="Ex: Analista fiscal"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Departamento</label>
                  <select
                    value={rh.departamentoId}
                    onChange={e => setRh({ ...rh, departamentoId: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                  >
                    <option value="">Geral / Sem Departamento</option>
                    {departamentos.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Data de admissão</label>
                  <input
                    type="date"
                    value={rh.dataAdmissao}
                    onChange={e => setRh({ ...rh, dataAdmissao: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">Data de nascimento</label>
                  <input
                    type="date"
                    value={rh.dataAniversario}
                    onChange={e => setRh({ ...rh, dataAniversario: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Observações Internas
                </label>
                <textarea
                  value={rh.observacoesInternas}
                  onChange={e => setRh({ ...rh, observacoesInternas: e.target.value })}
                  rows={2}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none resize-none"
                  placeholder="Informações relevantes sobre o colaborador..."
                />
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center border border-blue-200">
                    <Shield size={16} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 leading-tight">Acesso ao sistema</p>
                    <p className="text-[10px] text-slate-400 font-bold mt-0.5">Ativar ou desativar login</p>
                  </div>
                </div>
                <button
                  onClick={() => setDarAcesso(!darAcesso)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-all duration-300 ${darAcesso ? 'bg-blue-600' : 'bg-slate-300'}`}
                >
                  <span className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform duration-300 ${darAcesso ? 'translate-x-5' : 'translate-x-1'}`} />
                </button>
              </div>

              {darAcesso && (
                <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                      E-mail para login <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        value={rh.email}
                        onChange={e => setRh({ ...rh, email: e.target.value })}
                        placeholder="email@trabalho.com"
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1.5">Nível de permissão</label>
                      <select
                        value={access.role}
                        onChange={e => setAccess({ ...access, role: e.target.value as UserRole })}
                        className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium transition-all outline-none"
                      >
                        <option value="admin">Administrador (total)</option>
                        <option value="manager">Gestor / Supervisor</option>
                        <option value="leader">Líder de equipe</option>
                        <option value="staff">Operacional / Colaborador</option>
                        <option value="viewer">Apenas leitura</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50/50 border border-slate-100 space-y-3">
                    <p className="text-[10px] font-bold text-slate-400">Escopo do acesso</p>
                    <div className="grid grid-cols-1 gap-2">
                      {permissionsList.map((p, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <div className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${p.allowed ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200 text-slate-400'}`}>
                            {p.allowed ? <Check size={10} strokeWidth={4} /> : <X size={9} strokeWidth={4} />}
                          </div>
                          <span className={`text-[11px] font-bold ${p.allowed ? 'text-slate-700' : 'text-slate-400'}`}>
                            {p.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-500">Restrição de carteira</label>
                    <button
                      type="button"
                      onClick={() => setShowClientesList(!showClientesList)}
                      className="flex items-center justify-between w-full px-4 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-semibold text-slate-600 hover:border-blue-300 transition-all shadow-sm group"
                    >
                      <div className="flex items-center gap-2">
                        <LinkIcon size={14} className="text-slate-400 group-hover:text-blue-500" />
                        <span>Carteira de clientes específica</span>
                        {access.clientesVinculados.length > 0 && (
                          <span className="px-2 py-0.5 bg-blue-600 text-white text-[10px] font-bold rounded-full">
                            {access.clientesVinculados.length}
                          </span>
                        )}
                      </div>
                      <ChevronRight size={14} className={`text-slate-400 transition-transform ${showClientesList ? 'rotate-90' : ''}`} />
                    </button>

                    <AnimatePresence>
                      {showClientesList && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-2 border border-slate-100 rounded-lg overflow-hidden bg-slate-50/30"
                        >
                          <div className="max-h-48 overflow-y-auto p-2 space-y-0.5 custom-scrollbar">
                            {clientes.length === 0 ? (
                              <p className="p-4 text-center text-xs text-slate-400 font-medium italic">Nenhum cliente cadastrado.</p>
                            ) : clientes.map(c => (
                              <label key={c.id} className="flex items-center gap-3 px-3 py-2 hover:bg-white cursor-pointer rounded-md transition-all group/label">
                                <input
                                  type="checkbox"
                                  checked={access.clientesVinculados.includes(c.id)}
                                  onChange={() => toggleCliente(c.id)}
                                  className="w-4 h-4 rounded accent-blue-600 cursor-pointer border-slate-300"
                                />
                                <div className="leading-tight">
                                  <p className="text-xs font-bold text-slate-700 group-hover/label:text-blue-600 ">{c.nome_empresa}</p>
                                  {c.regime_tributario && <p className="text-[10px] text-slate-400 font-medium">{c.regime_tributario}</p>}
                                </div>
                              </label>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {!showClientesList && access.clientesVinculados.length === 0 && (
                      <p className="text-[10px] text-slate-400 font-medium px-1">
                        * Se vazio, o membro verá todos os clientes do escritório.
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleSalvar}
            disabled={salvando || !rh.nome}
            className="flex-1 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {salvando ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Check size={15} />
                {membro ? 'Salvar' : 'Cadastrar'}
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ConfirmDeleteModal({ nome, onConfirm, onCancel }: { nome: string, onConfirm: () => void, onCancel: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[250] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onCancel(); }}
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
          <h3 className="font-bold text-slate-900">Excluir membro?</h3>
          <p className="text-sm text-slate-500 mt-1">
            <strong>{nome}</strong> será removido permanentemente.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition-colors"
          >
            Excluir
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
