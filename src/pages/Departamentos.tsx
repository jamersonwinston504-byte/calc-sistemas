// ============================================================
// Página de Gestão de Departamentos — Inteligência & Organização
// ============================================================

import { useState, useEffect, useRef } from 'react';
import PageHelp from '../components/PageHelp';
import { motion, AnimatePresence } from 'motion/react';
import {
  FolderPlus, Search, Trash2, Edit2, X, Check,
  Building, AlertTriangle, Layers, Shield, Palette, Users,
  CheckCircle2, UserCheck, Briefcase
} from 'lucide-react';
import {
  collection, query, where, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp, writeBatch, getDocs
} from 'firebase/firestore';
import { db, auth } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { Departamento, Page, UserProfile, Funcionario, ModeloObrigacao } from '../types';

const CORES_PRESET = [
  { label: 'Azul', value: '#2563eb' },
  { label: 'Laranja', value: '#f97316' },
  { label: 'Verde', value: '#16a34a' },
  { label: 'Roxo', value: '#7c3aed' },
  { label: 'Rosa', value: '#db2777' },
  { label: 'Ardósia', value: '#475569' },
];

const DEPARTAMENTOS_PADRAO = [
  { nome: 'Fiscal',              cor: '#2563eb', desc: 'Apuração de tributos e obrigações acessórias.' },
  { nome: 'Pessoal (DP)',        cor: '#f97316', desc: 'Gestão de folha, admissões e eSocial.' },
  { nome: 'Contábil',           cor: '#16a34a', desc: 'Classificação e elaboração de balancetes.' },
  { nome: 'Societário / Legal', cor: '#7c3aed', desc: 'Abertura e alteração de empresas.' },
];

const departamentoVazio = (): Omit<Departamento, 'id' | 'userId' | 'createdAt' | 'updatedAt'> => ({
  nome: '',
  descricao: '',
  observacoes: '',
  cor: '#2563eb',
  liderId: '',
});

interface DepartamentosPageProps {
  onNavigate: (page: Page) => void;
  embedded?: boolean;
}

export default function DepartamentosPage({ onNavigate, embedded = false }: DepartamentosPageProps) {
  const { currentUser, userData } = useAuth();
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [usuarios, setUsuarios] = useState<UserProfile[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [modelos, setModelos] = useState<ModeloObrigacao[]>([]);

  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editando, setEditando] = useState<Departamento | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Departamento | null>(null);
  const [alertaOcupado, setAlertaOcupado] = useState<{ tipo: 'membros' | 'obrigacoes'; d: Departamento } | null>(null);
  const seedingRef = useRef(false); // Garante seed automático apenas uma vez

  useEffect(() => {
    if (!currentUser) return;
    const effectiveId = userData?.officeId || currentUser.uid;

    setLoading(true);
    const q = query(collection(db, 'departamentos'), where('userId', '==', effectiveId));
    const unsub = onSnapshot(q, async snap => {
      const lista = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as Departamento))
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

      setDepartamentos(lista);
      setLoading(false);

      if (snap.empty && !seedingRef.current) {
        seedingRef.current = true;
        try {
          const batch = writeBatch(db);
          DEPARTAMENTOS_PADRAO.forEach(item => {
            const ref = doc(collection(db, 'departamentos'));
            batch.set(ref, {
              nome: item.nome,
              cor: item.cor,
              descricao: item.desc,
              userId: effectiveId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
          toast.success('Estrutura inicial gerada com sucesso!');
        } catch (e: any) {
          console.error('[Departamentos] Seed automático falhou:', e);
          seedingRef.current = false; // Permite tentar novamente se falhar
          toast.error('Erro ao gerar estrutura inicial.');
        }
      }
    });

    const unsubU = onSnapshot(query(collection(db, 'usuarios'), where('officeId', '==', effectiveId)), snap => {
      setUsuarios(snap.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
    });

    const unsubF = onSnapshot(query(collection(db, 'funcionarios'), where('userId', '==', effectiveId)), snap => {
      setFuncionarios(snap.docs.map(d => ({ id: d.id, ...d.data() } as Funcionario)));
    });

    const unsubM = onSnapshot(query(collection(db, 'modelos_obrigacoes'), where('userId', '==', effectiveId)), snap => {
      setModelos(snap.docs.map(d => ({ id: d.id, ...d.data() } as ModeloObrigacao)));
    });

    return () => {
      unsub();
      unsubU();
      unsubF();
      unsubM();
    };
  }, [currentUser?.uid, userData?.officeId]);

  const filtrados = departamentos.filter(d =>
    (d.nome || '').toLowerCase().includes(busca.toLowerCase()) ||
    (d.descricao || '').toLowerCase().includes(busca.toLowerCase())
  );

  const getMembrosCount = (id: string) => {
    const emailsRh = new Set(
      funcionarios
        .filter(f => f.departamentoId === id)
        .map(f => (f.email || '').toLowerCase())
        .filter(Boolean)
    );
    const fCount = funcionarios.filter(f => f.departamentoId === id).length;
    const uCount = usuarios.filter(u => u.departmentId === id && !emailsRh.has((u.email || '').toLowerCase())).length;
    return fCount + uCount;
  };

  const getObrigacoesCount = (nome: string) => {
    const normalizar = (v?: string) => (v || '').trim().toLowerCase();
    return modelos.filter(m => normalizar(m.departamentoPrincipal) === normalizar(nome)).length;
  };

  const handleEditar = (d: Departamento) => {
    setEditando(d);
    setShowModal(true);
  };

  const handleNovo = () => {
    setEditando(null);
    setShowModal(true);
  };

  const handleTentativaDeletar = (d: Departamento) => {
    const mCount = getMembrosCount(d.id);
    const oCount = getObrigacoesCount(d.nome);

    if (mCount > 0) {
      setAlertaOcupado({ tipo: 'membros', d });
    } else if (oCount > 0) {
      setAlertaOcupado({ tipo: 'obrigacoes', d });
    } else {
      setConfirmDelete(d);
    }
  };

  const handleDeletar = async () => {
    if (!confirmDelete) return;
    await deleteDoc(doc(db, 'departamentos', confirmDelete.id));
    setConfirmDelete(null);
  };



  return (
    <div className={embedded ? 'space-y-5' : 'max-w-7xl mx-auto space-y-5 pb-12'}>
      {/* Cabeçalho */}
      {embedded ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[var(--m3-on-surface-variant)] text-[13px] tabular-nums">
            {departamentos.length} departamento{departamentos.length !== 1 ? 's' : ''} para organização da equipe
          </p>
          <button
            onClick={handleNovo}
            className="m3-btn-filled h-9 px-4 text-xs self-start sm:self-auto"
          >
            <FolderPlus size={15} />
            Novo departamento
          </button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Departamentos</h2>
              <PageHelp title="Departamentos" description="Organize a estrutura do escritório para classificar atividades e facilitar a distribuição por área responsável." items={["Use departamentos como Fiscal, Contábil, Pessoal ou Societário.", "Eles aparecem em cadastros, filtros e relatórios.", "A organização por área melhora a visão da carga de trabalho."]} />
            </div>
            <p className="text-[var(--m3-on-surface-variant)] text-[13px] mt-0.5 tabular-nums">
              {departamentos.length} departamento{departamentos.length !== 1 ? 's' : ''} para organização da equipe
            </p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={handleNovo}
              className="m3-btn-filled h-9 px-4 text-xs w-full sm:w-auto"
            >
              <FolderPlus size={15} />
              Novo departamento
            </button>
          </div>
        </div>
      )}

      {/* Filtro e Buscador */}
      <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-4">
        <div className="relative flex-1 group">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--m3-on-surface-variant)]" />
          <input
            type="text"
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Pesquisar departamento..."
            className="m3-input-pill w-full pl-9 pr-4 text-xs"
          />
        </div>
      </div>

      {/* Conteúdo */}
      {loading ? (
        <div className="flex justify-center items-center py-24">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--m3-primary)]" />
        </div>
      ) : filtrados.length === 0 ? (
        <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-16 flex flex-col items-center justify-center text-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-[#F0F4F9] flex items-center justify-center">
            <Layers size={28} className="text-[var(--m3-on-surface-variant)]" />
          </div>
          <div className="max-w-xs">
            <p className="font-semibold text-[var(--m3-on-surface)] text-base">
              {busca ? 'Nenhum resultado' : 'Estrutura vazia'}
            </p>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1.5">
              {busca ? 'Ajuste sua busca ou limpe o filtro para ver os departamentos.' : 'Crie a estrutura do seu escritório para gerenciar equipe e obrigações.'}
            </p>
          </div>
          {!busca && (
            <p className="text-xs text-[var(--m3-on-surface-variant)] flex items-center gap-2">
              <span className="inline-block size-3 border-2 border-[var(--m3-outline-variant)] border-t-[var(--m3-primary)] rounded-full animate-spin" />
              Configurando estrutura...
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <AnimatePresence>
            {filtrados.map(d => {
              const mCount = getMembrosCount(d.id);
              const oCount = getObrigacoesCount(d.nome);
              const lider = usuarios.find(u => u.uid === d.liderId);

              return (
                <motion.div
                  key={d.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.07)] rounded-2xl p-5 flex flex-col gap-4 transition-all group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold shrink-0"
                        style={{ backgroundColor: d.cor || 'var(--m3-primary)', color: 'white' }}>
                        {(d.nome || '??').slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-[var(--m3-on-surface)] truncate text-sm leading-tight">
                          {d.nome}
                        </h4>
                        {lider ? (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] font-medium text-[var(--m3-primary)]">Líder: {lider.nome}</span>
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--m3-on-surface-variant)] mt-0.5 italic">Sem líder definido</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleEditar(d)}
                        className="p-1.5 rounded-full hover:bg-[var(--m3-primary-container)] text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-primary)] transition-colors"
                        title="Editar"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        onClick={() => handleTentativaDeletar(d)}
                        className="p-1.5 rounded-full hover:bg-[var(--m3-error-container)] text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-error)] transition-colors"
                        title="Excluir"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs text-slate-500 line-clamp-2 min-h-[32px] leading-relaxed">
                      {d.descricao || 'Nenhuma descrição detalhada informada.'}
                    </p>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 pt-4 border-t border-slate-50">
                      <div className="flex flex-col">
                        <span className="text-[9px] font-semibold text-slate-400 leading-none">EQUIPE</span>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <Users size={12} className="text-slate-400" />
                          <span className="text-xs font-bold text-slate-700">{mCount} Vinculado{mCount !== 1 ? 's' : ''}</span>
                        </div>
                      </div>
                      <div className="w-px h-6 bg-slate-100 mt-2" />
                      <div className="flex flex-col">
                        <span className="text-[9px] font-semibold text-slate-400 leading-none">OBRIGAÇÕES</span>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <Briefcase size={12} className="text-slate-400" />
                          <span className="text-xs font-bold text-slate-700">{oCount} Ativa{oCount !== 1 ? 's' : ''}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {d.observacoes && (
                    <div className="bg-slate-50 border border-slate-100 p-2 rounded-md flex items-start gap-2">
                      <Shield size={10} className="text-slate-400 mt-0.5 shrink-0" />
                      <p className="text-[10px] italic text-slate-500 truncate">{d.observacoes}</p>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Modais */}
      <AnimatePresence>
        {showModal && (
          <DepartamentoFormModal
            departamento={editando}
            usuarios={usuarios}
            onClose={() => { setShowModal(false); setEditando(null); }}
          />
        )}

        {confirmDelete && (
          <ConfirmDeleteModal
            depto={confirmDelete}
            onConfirm={handleDeletar}
            onCancel={() => setConfirmDelete(null)}
          />
        )}

        {alertaOcupado && (
          <AlertaOcupadoModal
            tipo={alertaOcupado.tipo}
            depto={alertaOcupado.d}
            onClose={() => setAlertaOcupado(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Modais Auxiliares ────────────────────────────────────────

function AlertaOcupadoModal({ tipo, depto, onClose }: { tipo: 'membros' | 'obrigacoes', depto: Departamento, onClose: () => void }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
        className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4">
        <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center mx-auto">
          <AlertTriangle size={22} className="text-amber-600" />
        </div>
        <div>
          <h3 className="font-bold text-slate-900">Departamento ocupado</h3>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed">
            O setor <strong className="">{depto.nome}</strong> possui {tipo === 'membros' ? 'membros da equipe' : 'obrigações'} vinculados.
          </p>
          <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-100 text-[11px] text-slate-600 italic">
            {tipo === 'membros'
              ? 'Mova os funcionários para outro setor em "Equipe" antes de excluir.'
              : 'Remova ou altere o departamento nas configurações de obrigações.'}
          </div>
        </div>
        <button
          onClick={onClose}
          className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-sm transition-all shadow-lg"
        >
          Entendido
        </button>
      </motion.div>
    </motion.div>
  );
}

function ConfirmDeleteModal({ depto, onConfirm, onCancel }: { depto: Departamento; onConfirm: () => void; onCancel: () => void }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[250] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onCancel(); }}>
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
        className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4">
        <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mx-auto">
          <Trash2 size={22} className="text-rose-600" />
        </div>
        <div>
          <h3 className="font-bold text-slate-900">Excluir setor?</h3>
          <p className="text-sm text-slate-500 mt-2">
            O departamento <strong className="">{depto.nome}</strong> será removido permanentemente.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-lg shadow-rose-200"
          >
            Excluir
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface DepartamentoFormModalProps {
  departamento: Departamento | null;
  usuarios: UserProfile[];
  onClose: () => void;
}

function DepartamentoFormModal({ departamento, usuarios, onClose }: DepartamentoFormModalProps) {
  const isEditing = !!departamento;
  const [form, setForm] = useState(
    departamento
      ? {
        nome: departamento.nome,
        descricao: departamento.descricao ?? '',
        observacoes: departamento.observacoes ?? '',
        cor: departamento.cor ?? '#2563eb',
        liderId: departamento.liderId ?? '',
      }
      : departamentoVazio()
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const { userData } = useAuth();

  const set = (field: string, value: string) =>
    setForm(f => ({ ...f, [field]: value }));

  const handleSalvar = async () => {
    if (!form.nome.trim()) { setErro('Informe o nome do departamento.'); return; }
    setSalvando(true);
    setErro('');
    const user = auth.currentUser;
    if (!user) { setErro('Usuário não autenticado.'); setSalvando(false); return; }

    try {
      const payload = {
        nome: form.nome.trim(),
        descricao: form.descricao || null,
        observacoes: form.observacoes || null,
        cor: form.cor,
        liderId: form.liderId || null,
        updatedAt: serverTimestamp(),
      };

      if (isEditing && departamento) {
        await updateDoc(doc(db, 'departamentos', departamento.id), payload);
        toast.success('Departamento atualizado!');
      } else {
        const effectiveId = userData?.officeId || user.uid;
        await addDoc(collection(db, 'departamentos'), {
          ...payload,
          userId: effectiveId,
          createdAt: serverTimestamp(),
        });
        toast.success('Departamento cadastrado!');
      }
      onClose();
    } catch {
      setErro('Erro ao salvar. Verifique suas permissões.');
      toast.error('Ocorreu um erro ao salvar o departamento.');
      setSalvando(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
        className="bg-white rounded-lg shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center shadow-sm" style={{ backgroundColor: `${form.cor}20`, color: form.cor }}>
              {isEditing ? <Edit2 size={16} /> : <FolderPlus size={16} />}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">{isEditing ? 'Editar Departamento' : 'Novo Departamento'}</h2>
              <p className="text-[10px] font-bold text-slate-400 leading-none mt-0.5">Organização estrutural</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition-colors"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Nome do Departamento *</label>
              <input
                autoFocus
                type="text"
                value={form.nome}
                onChange={e => set('nome', e.target.value)}
                placeholder="Ex: Fiscal, DP, Contábil..."
                className="form-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Identidade visual</label>
              <div className="flex flex-wrap gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                {CORES_PRESET.map(c => (
                  <button key={c.value} type="button" onClick={() => set('cor', c.value)}
                    className={`w-6 h-6 rounded-md transition-all ring-offset-1 flex items-center justify-center ${form.cor === c.value ? 'ring-2 ring-slate-400 scale-110' : 'hover:scale-110'}`}
                    style={{ backgroundColor: c.value }}>
                    {form.cor === c.value && <Check size={12} className="text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Líder do setor</label>
              <select
                value={form.liderId}
                onChange={e => set('liderId', e.target.value)}
                className="form-input bg-white"
              >
                <option value="">Geral / Sem líder</option>
                {usuarios.map(u => <option key={u.uid} value={u.uid}>{u.nome}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Descrição das atividades</label>
            <input
              type="text"
              value={form.descricao}
              onChange={e => set('descricao', e.target.value)}
              placeholder="Ex: Apuração de tributos e obrigações..."
              className="form-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Observações internas</label>
            <textarea
              value={form.observacoes}
              onChange={e => set('observacoes', e.target.value)}
              rows={3}
              placeholder="Instruções específicas para o departamento..."
              className="form-input resize-none"
            />
          </div>

          {erro && <p className="text-xs text-rose-500 font-bold bg-rose-50 px-4 py-3 rounded-lg border border-rose-100">{erro}</p>}
        </div>

        <div className="flex gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-md border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-white transition-all">
            Cancelar
          </button>
          <button type="button" onClick={handleSalvar} disabled={salvando}
            className="flex-1 py-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-lg shadow-blue-200 transition-all disabled:opacity-60 flex items-center justify-center gap-2">
            {salvando ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Check size={16} />
                {isEditing ? 'Salvar' : 'Cadastrar'}
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
