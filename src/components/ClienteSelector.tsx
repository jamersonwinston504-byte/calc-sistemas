// ============================================================
// ClienteSelector — Busca/seleção + BotaoNovoCliente
// ============================================================

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, UserPlus, X, ChevronDown, Building2, Check, AlertTriangle } from 'lucide-react';
import {
 collection, query, where, limit, onSnapshot,
 addDoc, getDocs, serverTimestamp
} from 'firebase/firestore';
import { db, auth } from '../services/firebase';
import { Cliente } from '../types';
import { useAuth } from '../contexts/AuthContext';
import {
 isValidDocumentoFiscal,
 maskCNPJ,
 maskCPF,
 maskPhone,
 normalizeDocumentoFiscal,
 TipoDocumentoFiscal,
} from '../calculadoras/utils';

const ESTADOS_BR = [
 'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

const REGIMES = ['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'Pessoa Física'] as const;

// ── Verifica CPF/CNPJ duplicado no Firestore ────────────────
async function verificarDocumentoDuplicado(documento: string, tipo: TipoDocumentoFiscal, userId: string): Promise<string | null> {
 const normalizado = normalizeDocumentoFiscal(documento, tipo);
 if (!normalizado) return null;

 const snap = await getDocs(query(collection(db, 'clientes'), where('userId', '==', userId)));
 const existente = snap.docs.find(docSnapshot => {
  const data = docSnapshot.data();
  const valor = tipo === 'cpf' ? data.cpf : data.cnpj;
  return valor && normalizeDocumentoFiscal(String(valor), tipo) === normalizado;
 });
 return existente ? String(existente.data().nome_empresa || '') : null;
}

// ============================================================
// ClienteSelector — Dropdown com busca e criação rápida
// ============================================================
interface ClienteSelectorProps {
 onClienteSelect: (cliente: Cliente | null) => void;
 clienteSelecionado?: Cliente | null;
 label?: string;
 listaClientes?: Cliente[];
}

export function ClienteSelector({ onClienteSelect, clienteSelecionado, label = 'Cliente', listaClientes }: ClienteSelectorProps) {
 const { currentUser, userData } = useAuth();
 const [internalClientes, setInternalClientes] = useState<Cliente[]>([]);
 const [busca, setBusca] = useState('');
 const [aberto, setAberto] = useState(false);
 const [showModal, setShowModal] = useState(false);
 const wrapperRef = useRef<HTMLDivElement>(null);

 const displayClientes = (listaClientes && listaClientes.length > 0) ? listaClientes : internalClientes;

 useEffect(() => {
 if (listaClientes) return;
 const effectiveId = userData?.officeId || currentUser?.uid;
 if (!effectiveId) return;
 const q = query(collection(db, 'clientes'), where('userId', '==', effectiveId), limit(500));
 return onSnapshot(q, snap => {
 setInternalClientes(
 snap.docs
 .map(d => ({ id: d.id, ...d.data() } as Cliente))
 .sort((a, b) => (a.nome_empresa || '').localeCompare(b.nome_empresa || '', 'pt-BR'))
 );
 });
 }, [listaClientes, currentUser?.uid, userData?.officeId]);

 useEffect(() => {
 const handler = (e: MouseEvent) => {
 if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
 setAberto(false);
 setBusca('');
 }
 };
 document.addEventListener('mousedown', handler);
 return () => document.removeEventListener('mousedown', handler);
 }, []);

 const filtrados = displayClientes.filter(c =>
 (c.nome_empresa || '').toLowerCase().includes(busca.toLowerCase()) ||
 (c.cnpj && c.cnpj.includes(busca)) ||
 (c.cpf && c.cpf.includes(busca))
 );

 const handleSelect = (c: Cliente) => { onClienteSelect(c); setAberto(false); setBusca(''); };
 const handleLimpar = () => { onClienteSelect(null); setBusca(''); };

 return (
 <div ref={wrapperRef} className="relative w-full">
 <label className="block text-xs font-normal text-slate-500 mb-2 ml-1">{label}</label>

 <button
 id="step-selector"
 type="button"
 onClick={() => { setAberto(v => !v); setBusca(''); }}
 className="w-full flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-left transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none hover:border-blue-400"
 >
 <Building2 size={16} className="text-slate-400 shrink-0" />
 <span className={`flex-1 truncate font-medium ${clienteSelecionado ? 'text-slate-800' : 'text-slate-400'}`}>
 {clienteSelecionado ? (clienteSelecionado.nome_empresa || 'Sem Nome') : 'Selecionar cliente...'}
 </span>
 {clienteSelecionado ? (
 <span
 role="button"
 tabIndex={0}
 onClick={e => { e.stopPropagation(); handleLimpar(); }}
 onKeyDown={e => e.key === 'Enter' && handleLimpar()}
 className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
 >
 <X size={14} />
 </span>
 ) : (
 <ChevronDown size={14} className={`text-slate-400 transition-transform ${aberto ? 'rotate-180' : ''}`} />
 )}
 </button>

 {clienteSelecionado && (
 <div className="flex items-center gap-2 mt-2 flex-wrap">
 {clienteSelecionado.regime_tributario && (
 <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-[10px] font-bold rounded-full border border-blue-100">
 {clienteSelecionado.regime_tributario}
 </span>
 )}
 {clienteSelecionado.estado && (
 <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-full">
 {clienteSelecionado.estado}
 </span>
 )}
 {(clienteSelecionado.cpf || clienteSelecionado.cnpj) && (
 <span className="text-[10px] text-slate-400 tabular-nums">{clienteSelecionado.cpf || clienteSelecionado.cnpj}</span>
 )}
 </div>
 )}

 <AnimatePresence>
 {aberto && (
 <motion.div
 initial={{ opacity: 0, y: 6 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 6 }}
 transition={{ duration: 0.15 }}
 className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl z-50 overflow-hidden"
 >
 <div className="p-2 border-b border-slate-100">
 <div className="flex items-center gap-2 bg-slate-50 rounded-lg px-3 py-1.5">
 <Search size={14} className="text-slate-400 shrink-0" />
 <input
 autoFocus
 type="text"
 value={busca}
 onChange={e => setBusca(e.target.value)}
 placeholder="Buscar por nome, CPF ou CNPJ..."
 className="flex-1 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
 />
 </div>
 </div>

 <div className="max-h-56 overflow-y-auto">
 {filtrados.length === 0 ? (
 <div className="px-4 py-6 text-center text-xs text-slate-400">
 {busca ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'}
 </div>
 ) : (
 filtrados.map(c => (
 <button
 key={c.id}
 type="button"
 onClick={() => handleSelect(c)}
 className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50 transition-colors text-left group"
 >
 <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-[10px] font-bold shrink-0">
 {(c.nome_empresa || '??').slice(0, 2).toUpperCase()}
 </div>
 <div className="flex-1 min-w-0">
 <p className="text-sm font-semibold text-slate-800 truncate group-hover:text-blue-700 transition-colors">
 {c.nome_empresa}
 </p>
 <p className="text-[10px] text-slate-400 truncate">
 {[c.regime_tributario, c.cpf || c.cnpj, c.estado].filter(Boolean).join(' · ')}
 </p>
 </div>
 {clienteSelecionado?.id === c.id && (
 <Check size={14} className="text-blue-600 shrink-0" />
 )}
 </button>
 ))
 )}
 </div>

 <div className="p-2 border-t border-slate-100">
 <button
 type="button"
 onClick={() => { setAberto(false); setShowModal(true); }}
 className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors text-sm font-semibold"
 >
 <UserPlus size={15} />
 Cadastrar novo cliente
 </button>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 <AnimatePresence>
 {showModal && (
 <NovoClienteModal
 onClose={() => setShowModal(false)}
 onCriado={c => { setShowModal(false); onClienteSelect(c); }}
 />
 )}
 </AnimatePresence>
 </div>
 );
}

// ============================================================
// BotaoNovoCliente — Botão flutuante para o cabeçalho de
// cada calculadora. Abre o mesmo modal de cadastro rápido.
// ============================================================
export function BotaoNovoCliente() {
 const [showModal, setShowModal] = useState(false);

 return (
 <>
 <button
 type="button"
 onClick={() => setShowModal(true)}
 title="Cadastrar novo cliente"
 className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-500 hover:text-blue-600 transition-all text-xs font-semibold shadow-sm"
 >
 <UserPlus size={15} />
 <span className="hidden sm:inline">Novo Cliente</span>
 </button>

 <AnimatePresence>
 {showModal && (
 <NovoClienteModal
 onClose={() => setShowModal(false)}
 onCriado={() => setShowModal(false)}
 />
 )}
 </AnimatePresence>
 </>
 );
}

// ============================================================
// NovoClienteModal — Modal de criação rápida com validação
// de CNPJ duplicado
// ============================================================
interface NovoClienteModalProps {
 onClose: () => void;
 onCriado: (c: Cliente) => void;
}

export function NovoClienteModal({ onClose, onCriado }: NovoClienteModalProps) {
 const { userData } = useAuth();
 const [nome, setNome] = useState('');
 const [tipoPessoa, setTipoPessoa] = useState<'juridica' | 'fisica'>('juridica');
 const [documento, setDocumento] = useState('');
 const [regime, setRegime] = useState<Cliente['regime_tributario']>('Simples Nacional');
 const [estado, setEstado] = useState('');
 const [email, setEmail] = useState('');
 const [telefone, setTelefone] = useState('');
 const [inscricaoEstadual, setInscricaoEstadual] = useState('');
 const [inscricaoMunicipal, setInscricaoMunicipal] = useState('');
 const [obs, setObs] = useState('');
 const [salvando, setSalvando] = useState(false);
 const [erro, setErro] = useState('');
 const [sucesso, setSucesso] = useState(false);

 const handleSalvar = async () => {
 if (!nome.trim()) { setErro('Informe o nome da empresa.'); return; }
 setSalvando(true);
 setErro('');

 const user = auth.currentUser;
 if (!user) { setErro('Usuário não autenticado.'); setSalvando(false); return; }
 const tipoDocumento: TipoDocumentoFiscal = tipoPessoa === 'fisica' ? 'cpf' : 'cnpj';
 if (documento && !isValidDocumentoFiscal(documento, tipoDocumento)) {
  setErro(tipoPessoa === 'fisica' ? 'Informe um CPF válido.' : 'Informe um CNPJ válido, numérico ou alfanumérico.');
  setSalvando(false);
  return;
 }

 try {
 // ── Validação de documento duplicado ─────────────────────
 const effectiveId = userData?.officeId || user.uid;
 if (documento) {
 const nomeExistente = await verificarDocumentoDuplicado(documento, tipoDocumento, effectiveId);
 if (nomeExistente) {
 setErro(`${tipoPessoa === 'fisica' ? 'CPF' : 'CNPJ'} já cadastrado para: "${nomeExistente}". Verifique a aba Clientes.`);
 setSalvando(false);
 return;
 }
 }

 const payload = {
 userId: effectiveId,
 nome_empresa: nome.trim(),
 tipoPessoa,
 cnpj: tipoPessoa === 'juridica' ? documento || null : null,
 cpf: tipoPessoa === 'fisica' ? documento || null : null,
 inscricao_estadual: inscricaoEstadual || null,
 inscricao_municipal: inscricaoMunicipal || null,
 regime_tributario: regime || null,
 estado: estado || null,
 email: email || null,
 telefone: telefone || null,
 observacoes: obs || null,
 createdAt: serverTimestamp(),
 updatedAt: serverTimestamp(),
 };
 const ref = await addDoc(collection(db, 'clientes'), payload);
 setSucesso(true);
 setTimeout(() => {
 onCriado({ id: ref.id, ...payload } as Cliente);
 }, 800);
 } catch {
 setErro('Erro ao salvar. Tente novamente.');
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
 className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
 >
 {/* Header */}
 <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
 <div className="flex items-center gap-3">
 <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
 <UserPlus size={16} className="text-blue-600" />
 </div>
 <h2 className="text-base font-bold text-slate-900">Novo Cliente</h2>
 </div>
 <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors">
 <X size={18} />
 </button>
 </div>

 {/* Formulário */}
 <div className="p-6 space-y-4 max-h-[65vh] overflow-y-auto">
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">
 Nome da Empresa <span className="text-rose-500">*</span>
 </label>
 <input
 autoFocus
 type="text"
 value={nome}
 onChange={e => setNome(e.target.value)}
 placeholder="Ex.: Padaria Silva LTDA"
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 />
 </div>

 <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Tipo de pessoa</label>
 <select
 value={tipoPessoa}
 onChange={e => {
  const tipo = e.target.value as 'juridica' | 'fisica';
  setTipoPessoa(tipo);
  setDocumento('');
  setRegime(tipo === 'fisica' ? 'Pessoa Física' : 'Simples Nacional');
  setErro('');
 }}
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all bg-white"
 >
  <option value="juridica">Pessoa jurídica</option>
  <option value="fisica">Pessoa física</option>
 </select>
 </div>
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">{tipoPessoa === 'fisica' ? 'CPF' : 'CNPJ'}</label>
 <input
 type="text"
 value={documento}
 onChange={e => {
  setDocumento(tipoPessoa === 'fisica' ? maskCPF(e.target.value) : maskCNPJ(e.target.value));
  setErro('');
 }}
 placeholder={tipoPessoa === 'fisica' ? '000.000.000-00' : '00.000.000/0000-00'}
 autoCapitalize="characters"
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 />
 </div>
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Regime Tributário</label>
 <select
 value={regime}
 onChange={e => setRegime(e.target.value as Cliente['regime_tributario'])}
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all bg-white"
 >
 {REGIMES.map(r => <option key={r} value={r}>{r}</option>)}
 </select>
 </div>
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Inscrição Estadual</label>
 <input
 type="text"
 value={inscricaoEstadual}
 onChange={e => setInscricaoEstadual(e.target.value)}
 placeholder="000.000.000.000"
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 />
 </div>
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Inscrição Municipal</label>
 <input
 type="text"
 value={inscricaoMunicipal}
 onChange={e => setInscricaoMunicipal(e.target.value)}
 placeholder="000.000.000"
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 />
 </div>
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Estado (UF)</label>
 <select
 value={estado}
 onChange={e => setEstado(e.target.value)}
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all bg-white"
 >
 <option value="">Selecionar...</option>
 {ESTADOS_BR.map(uf => <option key={uf} value={uf}>{uf}</option>)}
 </select>
 </div>
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">E-mail</label>
 <input
 type="email"
 value={email}
 onChange={e => setEmail(e.target.value)}
 placeholder="contato@empresa.com"
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 />
 </div>
 </div>

 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Telefone</label>
 <input
 type="tel"
 value={telefone}
 onChange={e => setTelefone(maskPhone(e.target.value))}
 placeholder="(82) 99999-9999"
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 />
 </div>

 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Observações</label>
 <textarea
 value={obs}
 onChange={e => setObs(e.target.value)}
 rows={2}
 placeholder="Informações adicionais sobre o cliente..."
 className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400 resize-none"
 />
 </div>

 {/* Erro */}
 {erro && (
 <div className="flex items-start gap-2 bg-rose-50 border border-rose-100 px-3 py-2.5 rounded-xl">
 <AlertTriangle size={14} className="text-rose-500 shrink-0 mt-0.5" />
 <p className="text-xs text-rose-600 font-semibold leading-relaxed">{erro}</p>
 </div>
 )}

 {/* Sucesso */}
 {sucesso && (
 <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-100 px-3 py-2.5 rounded-xl">
 <Check size={14} className="text-emerald-600 shrink-0" />
 <p className="text-xs text-emerald-700 font-semibold">
 Cliente cadastrado! Disponível no menu suspenso.
 </p>
 </div>
 )}
 </div>

 {/* Footer */}
 <div className="flex gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
 <button
 type="button"
 onClick={onClose}
 className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
 >
 Cancelar
 </button>
 <button
 type="button"
 onClick={handleSalvar}
 disabled={salvando || sucesso}
 className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
 >
 {salvando && !sucesso && (
 <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
 )}
 {sucesso && <Check size={15} />}
 {sucesso ? 'Salvo!' : salvando ? 'Verificando...' : 'Salvar Cliente'}
 </button>
 </div>
 </motion.div>
 </motion.div>
 );
}
