import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { AlertCircle, Check, CheckCircle2, Clock, ExternalLink, FileText, MessageSquareText, Plus, Send, Trash2, X } from 'lucide-react';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';

type StatusSolicitacao = 'pendente' | 'recebido' | 'concluido';

interface SolicitacaoDocumento {
  id: string;
  clienteId: string;
  contadorUserId: string;
  userId: string;
  titulo: string;
  descricao?: string;
  categoria?: string;
  dataLimite?: string | null;
  status: StatusSolicitacao;
  arquivoNome?: string | null;
  arquivoUrl?: string | null;
  tipoResposta?: 'arquivo' | 'sem_movimento' | null;
  mensagemCliente?: string | null;
  respondidoEm?: any;
  createdAt?: any;
}

interface Props {
  clienteId: string;
  contadorUserId: string;
}

const CATEGORIAS = ['Fiscal', 'Contábil', 'Pessoal', 'Societário', 'Financeiro', 'Outros'];

function formatarData(data?: string | null) {
  if (!data) return '';
  return new Date(`${data}T00:00:00`).toLocaleDateString('pt-BR');
}

function statusInfo(status: StatusSolicitacao) {
  if (status === 'concluido') return { label: 'Concluído', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 };
  if (status === 'recebido') return { label: 'Recebido', cls: 'bg-blue-50 text-blue-700 border-blue-200', icon: CheckCircle2 };
  return { label: 'Aguardando cliente', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock };
}

export default function SolicitacoesDocumentosEscritorio({ clienteId, contadorUserId }: Props) {
  const { currentUser, userData } = useAuth();
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoDocumento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState('Fiscal');
  const [dataLimite, setDataLimite] = useState('');

  const officeId = userData?.officeId || currentUser?.uid || '';

  useEffect(() => {
    if (!clienteId || !officeId) return;
    const q = query(
      collection(db, 'solicitacoes_documentos'),
      where('clienteId', '==', clienteId),
      where('userId', '==', officeId),
    );
    return onSnapshot(q, snapshot => {
      const items = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as SolicitacaoDocumento));
      items.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setSolicitacoes(items);
      setCarregando(false);
      setErro('');
    }, error => {
      console.error('Erro ao carregar solicitações:', error);
      setErro('Não foi possível carregar as solicitações.');
      setCarregando(false);
    });
  }, [clienteId, officeId]);

  const pendentes = useMemo(() => solicitacoes.filter(item => item.status === 'pendente').length, [solicitacoes]);
  const recebidos = useMemo(() => solicitacoes.filter(item => item.status === 'recebido').length, [solicitacoes]);

  const limparForm = () => {
    setTitulo('');
    setDescricao('');
    setCategoria('Fiscal');
    setDataLimite('');
    setErro('');
    setShowForm(false);
  };

  const criarSolicitacao = async () => {
    if (!currentUser || !officeId || !titulo.trim()) {
      setErro('Informe o documento que deve ser solicitado.');
      return;
    }
    setSalvando(true);
    setErro('');
    try {
      await addDoc(collection(db, 'solicitacoes_documentos'), {
        clienteId,
        contadorUserId,
        userId: officeId,
        criadoPor: currentUser.uid,
        titulo: titulo.trim(),
        descricao: descricao.trim() || null,
        categoria,
        dataLimite: dataLimite || null,
        status: 'pendente',
        arquivoNome: null,
        arquivoUrl: null,
        arquivoPath: null,
        tipoResposta: null,
        mensagemCliente: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      limparForm();
    } catch (error) {
      console.error('Erro ao criar solicitação:', error);
      setErro('Não foi possível criar a solicitação.');
    } finally {
      setSalvando(false);
    }
  };

  const concluir = async (id: string) => {
    try {
      await updateDoc(doc(db, 'solicitacoes_documentos', id), {
        status: 'concluido',
        concluidoEm: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Erro ao concluir solicitação:', error);
      setErro('Não foi possível concluir a solicitação.');
    }
  };

  const remover = async (item: SolicitacaoDocumento) => {
    if (!window.confirm(`Excluir a solicitação “${item.titulo}”?`)) return;
    try {
      await deleteDoc(doc(db, 'solicitacoes_documentos', item.id));
    } catch (error) {
      console.error('Erro ao excluir solicitação:', error);
      setErro('Não foi possível excluir a solicitação.');
    }
  };

  if (carregando) {
    return <div className="flex items-center justify-center py-12 text-xs font-semibold text-slate-400"><div className="mr-2 size-4 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />Carregando solicitações...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2.5">
          <p className="text-[10px] font-bold text-amber-600">Aguardando cliente</p>
          <p className="mt-0.5 text-xl font-bold text-amber-800">{pendentes}</p>
        </div>
        <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2.5">
          <p className="text-[10px] font-bold text-blue-600">Recebidos</p>
          <p className="mt-0.5 text-xl font-bold text-blue-800">{recebidos}</p>
        </div>
      </div>

      {!showForm ? (
        <button onClick={() => setShowForm(true)} className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-blue-200 bg-blue-50/50 py-3 text-xs font-bold text-blue-600 transition hover:bg-blue-50">
          <Plus size={15} /> Nova solicitação de documento
        </button>
      ) : (
        <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-800">Nova solicitação</p>
            <button onClick={limparForm} disabled={salvando} className="text-slate-400 hover:text-slate-600"><X size={15} /></button>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold text-slate-500">Documento solicitado *</label>
            <input value={titulo} onChange={event => setTitulo(event.target.value)} maxLength={120} placeholder="Ex.: Extrato bancário de dezembro" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-400" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Categoria</label>
              <select value={categoria} onChange={event => setCategoria(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-400">
                {CATEGORIAS.map(item => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Prazo</label>
              <input type="date" value={dataLimite} onChange={event => setDataLimite(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-400" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold text-slate-500">Orientações</label>
            <textarea value={descricao} onChange={event => setDescricao(event.target.value)} maxLength={500} rows={3} placeholder="Informe competência, período ou detalhes necessários." className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-400" />
          </div>
          {erro && <p className="flex items-center gap-1 text-[11px] font-semibold text-rose-600"><AlertCircle size={13} /> {erro}</p>}
          <button onClick={criarSolicitacao} disabled={salvando} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            <Send size={14} /> {salvando ? 'Enviando...' : 'Enviar solicitação ao cliente'}
          </button>
        </div>
      )}

      {erro && !showForm && <p className="flex items-center gap-1 text-[11px] font-semibold text-rose-600"><AlertCircle size={13} /> {erro}</p>}

      {solicitacoes.length === 0 ? (
        <div className="py-8 text-center">
          <FileText className="mx-auto text-slate-200" size={30} />
          <p className="mt-2 text-xs font-semibold text-slate-500">Nenhuma solicitação criada</p>
        </div>
      ) : (
        <div className="space-y-2">
          {solicitacoes.map(item => {
            const status = statusInfo(item.status);
            const StatusIcon = status.icon;
            return (
              <div key={item.id} className="rounded-lg border border-slate-100 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-800">{item.titulo}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{item.categoria}{item.dataLimite ? ` · até ${formatarData(item.dataLimite)}` : ''}</p>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold ${status.cls}`}><StatusIcon size={10} /> {status.label}</span>
                </div>
                {item.tipoResposta === 'sem_movimento' && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-bold text-violet-700">
                    <MessageSquareText size={11} /> Cliente informou ausência de movimento
                  </div>
                )}
                {item.mensagemCliente && <p className="mt-2 rounded-md bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">“{item.mensagemCliente}”</p>}
                <div className="mt-2 flex items-center justify-end gap-1">
                  {item.arquivoUrl && <a href={item.arquivoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold text-blue-600 hover:bg-blue-50"><ExternalLink size={12} /> Abrir arquivo</a>}
                  {item.status === 'recebido' && <button onClick={() => concluir(item.id)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold text-emerald-600 hover:bg-emerald-50"><Check size={12} /> Concluir</button>}
                  <button onClick={() => remover(item)} className="rounded-md p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500" title="Excluir solicitação"><Trash2 size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
