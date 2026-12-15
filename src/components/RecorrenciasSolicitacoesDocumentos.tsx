import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { AlertCircle, CalendarClock, CheckCircle2, Clock3, FileStack, Pause, Play, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { db, functions } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';

type Frequencia = 'mensal' | 'trimestral' | 'semestral' | 'anual';

interface RecorrenciaDocumento {
  id: string;
  userId: string;
  contadorUserId: string;
  clienteId: string;
  clienteNome?: string;
  titulo: string;
  descricao?: string | null;
  categoria: string;
  frequencia: Frequencia;
  competenciaInicial: string;
  mesGeracaoOffset: number;
  diaGeracao: number;
  diaLimite: number;
  ativo: boolean;
  ultimaCompetenciaProcessada?: string | null;
  ultimaExecucaoEm?: any;
  createdAt?: any;
}

interface Props {
  clienteId: string;
  clienteNome: string;
  contadorUserId: string;
}

const CATEGORIAS = ['Fiscal', 'Contábil', 'Pessoal', 'Societário', 'Financeiro', 'Outros'];
const MODELOS_RAPIDOS = [
  { titulo: 'Extratos bancários', categoria: 'Contábil', descricao: 'Enviar os extratos completos de todas as contas bancárias da empresa.' },
  { titulo: 'Notas fiscais de entrada', categoria: 'Fiscal', descricao: 'Enviar as notas fiscais de compras e entradas referentes à competência.' },
  { titulo: 'Notas fiscais de saída', categoria: 'Fiscal', descricao: 'Enviar as notas fiscais de vendas e saídas referentes à competência.' },
  { titulo: 'Notas fiscais de serviços prestados', categoria: 'Fiscal', descricao: 'Enviar as notas de serviços emitidas na competência.' },
  { titulo: 'Notas fiscais de serviços tomados', categoria: 'Fiscal', descricao: 'Enviar as notas de serviços recebidas na competência.' },
  { titulo: 'Movimentação de caixa', categoria: 'Financeiro', descricao: 'Enviar o relatório de caixa e comprovantes da competência.' },
];

const FREQUENCIAS: { id: Frequencia; label: string }[] = [
  { id: 'mensal', label: 'Mensal' },
  { id: 'trimestral', label: 'Trimestral' },
  { id: 'semestral', label: 'Semestral' },
  { id: 'anual', label: 'Anual' },
];

function competenciaAtual() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
}

function formatarCompetencia(valor?: string | null) {
  if (!valor) return 'Ainda não processada';
  const [ano, mes] = valor.split('-');
  return `${mes}/${ano}`;
}

export default function RecorrenciasSolicitacoesDocumentos({ clienteId, clienteNome, contadorUserId }: Props) {
  const { currentUser, userData } = useAuth();
  const officeId = userData?.officeId || currentUser?.uid || '';
  const [recorrencias, setRecorrencias] = useState<RecorrenciaDocumento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState('Contábil');
  const [frequencia, setFrequencia] = useState<Frequencia>('mensal');
  const [competenciaInicial, setCompetenciaInicial] = useState(competenciaAtual());
  const [mesGeracaoOffset, setMesGeracaoOffset] = useState(1);
  const [diaGeracao, setDiaGeracao] = useState(1);
  const [diaLimite, setDiaLimite] = useState(5);

  useEffect(() => {
    if (!officeId) return;
    const q = query(collection(db, 'recorrencias_solicitacoes_documentos'), where('userId', '==', officeId));
    return onSnapshot(q, snapshot => {
      const lista = snapshot.docs
        .map(item => ({ id: item.id, ...item.data() } as RecorrenciaDocumento))
        .filter(item => item.clienteId === clienteId)
        .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
      setRecorrencias(lista);
      setCarregando(false);
      setErro('');
    }, error => {
      console.error('Erro ao carregar recorrências:', error);
      setErro('Não foi possível carregar as recorrências.');
      setCarregando(false);
    });
  }, [clienteId, officeId]);

  const ativas = useMemo(() => recorrencias.filter(item => item.ativo).length, [recorrencias]);

  const limpar = () => {
    setTitulo('');
    setDescricao('');
    setCategoria('Contábil');
    setFrequencia('mensal');
    setCompetenciaInicial(competenciaAtual());
    setMesGeracaoOffset(1);
    setDiaGeracao(1);
    setDiaLimite(5);
    setErro('');
    setShowForm(false);
  };

  const aplicarModelo = (modelo: typeof MODELOS_RAPIDOS[number]) => {
    setTitulo(modelo.titulo);
    setCategoria(modelo.categoria);
    setDescricao(modelo.descricao);
  };

  const criar = async () => {
    if (!currentUser || !officeId || !titulo.trim()) {
      setErro('Informe o documento que será solicitado.');
      return;
    }
    if (!competenciaInicial) {
      setErro('Informe a competência inicial.');
      return;
    }
    if (diaLimite < diaGeracao) {
      setErro('O prazo do cliente não pode ser anterior ao dia de abertura.');
      return;
    }

    setSalvando(true);
    setErro('');
    try {
      const referencia = await addDoc(collection(db, 'recorrencias_solicitacoes_documentos'), {
        userId: officeId,
        contadorUserId,
        clienteId,
        clienteNome,
        criadoPor: currentUser.uid,
        titulo: titulo.trim(),
        descricao: descricao.trim() || null,
        categoria,
        frequencia,
        competenciaInicial,
        mesGeracaoOffset,
        diaGeracao,
        diaLimite,
        ativo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const gerar = httpsCallable(functions, 'gerarSolicitacoesRecorrentes');
      await gerar({ recorrenciaId: referencia.id });
      toast.success('Recorrência criada. Solicitações vencidas foram processadas.');
      limpar();
    } catch (error) {
      console.error('Erro ao criar recorrência:', error);
      setErro('Não foi possível criar a recorrência.');
    } finally {
      setSalvando(false);
    }
  };

  const alternar = async (item: RecorrenciaDocumento) => {
    try {
      await updateDoc(doc(db, 'recorrencias_solicitacoes_documentos', item.id), {
        ativo: !item.ativo,
        updatedAt: serverTimestamp(),
      });
      toast.success(item.ativo ? 'Recorrência pausada.' : 'Recorrência reativada.');
    } catch (error) {
      console.error('Erro ao alterar recorrência:', error);
      setErro('Não foi possível alterar a recorrência.');
    }
  };

  const gerarAgora = async (item: RecorrenciaDocumento) => {
    setProcessandoId(item.id);
    setErro('');
    try {
      const gerar = httpsCallable(functions, 'gerarSolicitacoesRecorrentes');
      const resposta = await gerar({ recorrenciaId: item.id });
      const resultado = resposta.data as { geradas?: number; ignoradas?: number };
      if (resultado.geradas) toast.success(`${resultado.geradas} solicitação(ões) gerada(s).`);
      else toast('Nenhuma nova solicitação pendente de geração.');
    } catch (error) {
      console.error('Erro ao processar recorrência:', error);
      setErro('Não foi possível processar a recorrência.');
    } finally {
      setProcessandoId(null);
    }
  };

  const remover = async (item: RecorrenciaDocumento) => {
    if (!window.confirm(`Excluir a recorrência “${item.titulo}”? As solicitações já geradas serão preservadas.`)) return;
    try {
      await deleteDoc(doc(db, 'recorrencias_solicitacoes_documentos', item.id));
      toast.success('Recorrência excluída.');
    } catch (error) {
      console.error('Erro ao excluir recorrência:', error);
      setErro('Não foi possível excluir a recorrência.');
    }
  };

  if (carregando) {
    return <div className="flex items-center justify-center py-12 text-xs font-semibold text-slate-400"><div className="mr-2 size-4 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />Carregando recorrências...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-blue-600">Recorrências ativas</p>
          <p className="mt-1 text-2xl font-bold text-blue-900">{ativas}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:col-span-2">
          <p className="text-xs font-bold text-slate-700">Automação diária às 06:00</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">O sistema cria uma única solicitação por competência e cliente. Recorrências pausadas não geram novos pedidos.</p>
        </div>
      </div>

      {!showForm ? (
        <button onClick={() => setShowForm(true)} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/40 py-3.5 text-xs font-bold text-blue-600 transition hover:bg-blue-50">
          <Plus size={15} /> Nova solicitação recorrente
        </button>
      ) : (
        <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/30 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-slate-900">Nova recorrência</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Cliente: {clienteNome}</p>
            </div>
            <button onClick={limpar} disabled={salvando} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-600"><X size={16} /></button>
          </div>

          <div>
            <label className="mb-2 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Modelos rápidos</label>
            <div className="flex flex-wrap gap-2">
              {MODELOS_RAPIDOS.map(modelo => (
                <button key={modelo.titulo} type="button" onClick={() => aplicarModelo(modelo)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-600 hover:border-blue-300 hover:text-blue-600">
                  {modelo.titulo}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Documento solicitado *</label>
              <input value={titulo} onChange={event => setTitulo(event.target.value)} maxLength={120} placeholder="Ex.: Extratos bancários" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Categoria</label>
              <select value={categoria} onChange={event => setCategoria(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400">
                {CATEGORIAS.map(item => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Frequência</label>
              <select value={frequencia} onChange={event => setFrequencia(event.target.value as Frequencia)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400">
                {FREQUENCIAS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Competência inicial</label>
              <input type="month" value={competenciaInicial} onChange={event => setCompetenciaInicial(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Quando solicitar</label>
              <select value={mesGeracaoOffset} onChange={event => setMesGeracaoOffset(Number(event.target.value))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400">
                <option value={0}>No mesmo mês da competência</option>
                <option value={1}>No mês seguinte à competência</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Dia de abertura</label>
              <input type="number" min={1} max={28} value={diaGeracao} onChange={event => setDiaGeracao(Math.min(28, Math.max(1, Number(event.target.value))))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Prazo do cliente — dia</label>
              <input type="number" min={1} max={28} value={diaLimite} onChange={event => setDiaLimite(Math.min(28, Math.max(1, Number(event.target.value))))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400" />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-[10px] font-bold text-slate-500">Orientações para o cliente</label>
              <textarea value={descricao} onChange={event => setDescricao(event.target.value)} maxLength={500} rows={3} className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-400" placeholder="Descreva os arquivos e informações necessários." />
            </div>
          </div>

          <div className="rounded-lg border border-blue-100 bg-white px-3 py-2.5 text-[11px] text-slate-600">
            Exemplo: a competência <strong>{formatarCompetencia(competenciaInicial)}</strong> será solicitada no dia <strong>{diaGeracao}</strong> {mesGeracaoOffset === 1 ? 'do mês seguinte' : 'do mesmo mês'}, com prazo até o dia <strong>{diaLimite}</strong>.
          </div>

          {erro && <p className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600"><AlertCircle size={13} /> {erro}</p>}
          <button onClick={criar} disabled={salvando} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            <CalendarClock size={15} /> {salvando ? 'Criando recorrência...' : 'Criar recorrência'}
          </button>
        </div>
      )}

      {erro && !showForm && <p className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600"><AlertCircle size={13} /> {erro}</p>}

      {recorrencias.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center">
          <FileStack className="mx-auto text-slate-200" size={34} />
          <p className="mt-3 text-sm font-bold text-slate-700">Nenhuma recorrência para este cliente</p>
          <p className="mt-1 text-xs text-slate-400">Crie modelos para extratos, notas fiscais e outros documentos periódicos.</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {recorrencias.map(item => (
            <article key={item.id} className={`rounded-xl border p-4 ${item.ativo ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-75'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-3">
                  <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${item.ativo ? 'bg-blue-50 text-blue-600' : 'bg-slate-200 text-slate-500'}`}><FileStack size={19} /></div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{item.titulo}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-slate-400">{item.categoria} · {FREQUENCIAS.find(freq => freq.id === item.frequencia)?.label}</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] font-bold ${item.ativo ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-500'}`}>
                  {item.ativo ? <CheckCircle2 size={10} /> : <Pause size={10} />} {item.ativo ? 'Ativa' : 'Pausada'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-[10px]">
                <div className="rounded-lg bg-slate-50 px-3 py-2"><p className="font-semibold text-slate-400">Início</p><p className="mt-0.5 font-bold text-slate-700">{formatarCompetencia(item.competenciaInicial)}</p></div>
                <div className="rounded-lg bg-slate-50 px-3 py-2"><p className="font-semibold text-slate-400">Última processada</p><p className="mt-0.5 font-bold text-slate-700">{formatarCompetencia(item.ultimaCompetenciaProcessada)}</p></div>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-[10px] font-semibold text-slate-500"><Clock3 size={12} /> Dia {item.diaGeracao}, prazo dia {item.diaLimite} {item.mesGeracaoOffset === 1 ? 'do mês seguinte' : 'do mesmo mês'}</p>

              <div className="mt-4 flex flex-wrap justify-end gap-1 border-t border-slate-100 pt-3">
                <button onClick={() => gerarAgora(item)} disabled={processandoId === item.id} className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[10px] font-bold text-blue-600 hover:bg-blue-50 disabled:opacity-50">
                  <RefreshCw size={12} className={processandoId === item.id ? 'animate-spin' : ''} /> Gerar agora
                </button>
                <button onClick={() => alternar(item)} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[10px] font-bold ${item.ativo ? 'text-amber-600 hover:bg-amber-50' : 'text-emerald-600 hover:bg-emerald-50'}`}>
                  {item.ativo ? <Pause size={12} /> : <Play size={12} />} {item.ativo ? 'Pausar' : 'Reativar'}
                </button>
                <button onClick={() => remover(item)} className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[10px] font-bold text-rose-500 hover:bg-rose-50"><Trash2 size={12} /> Excluir</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
