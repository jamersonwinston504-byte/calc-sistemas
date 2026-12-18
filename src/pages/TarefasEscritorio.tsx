import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc, collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where,
} from 'firebase/firestore';
import {
  AlertTriangle, Ban, BriefcaseBusiness, CalendarDays, Check, CheckCircle2,
  ChevronRight, Circle, Clock3, Filter, ListChecks, LockKeyhole, Plus, Search,
  Target, UserRound, UsersRound, X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import PageHelp from '../components/PageHelp';
import { db } from '../services/firebase';
import type {
  Cliente, Departamento, Funcionario, TarefaClienteStatus, TarefaEscritorio,
  TarefaEscritorioCliente, TarefaEscritorioStatus, TarefaPrioridade,
} from '../types';

const hojeIso = () => new Date().toLocaleDateString('en-CA');

const statusClienteConfig: Record<TarefaClienteStatus, { label: string; classe: string }> = {
  pendente: { label: 'Pendente', classe: 'bg-slate-100 text-slate-600 border-slate-200' },
  em_andamento: { label: 'Em andamento', classe: 'bg-blue-50 text-blue-700 border-blue-100' },
  concluido: { label: 'Concluído', classe: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
  nao_aplica: { label: 'Não se aplica', classe: 'bg-violet-50 text-violet-700 border-violet-100' },
  bloqueado: { label: 'Bloqueado', classe: 'bg-amber-50 text-amber-700 border-amber-100' },
};

const prioridadeConfig: Record<TarefaPrioridade, { label: string; classe: string; ordem: number }> = {
  urgente: { label: 'Urgente', classe: 'bg-rose-50 text-rose-700 border-rose-100', ordem: 0 },
  alta: { label: 'Alta', classe: 'bg-orange-50 text-orange-700 border-orange-100', ordem: 1 },
  media: { label: 'Média', classe: 'bg-blue-50 text-blue-700 border-blue-100', ordem: 2 },
  baixa: { label: 'Baixa', classe: 'bg-slate-50 text-slate-600 border-slate-200', ordem: 3 },
};

function formatarData(value?: string) {
  if (!value) return 'Sem prazo';
  const [ano, mes, dia] = value.split('-');
  return `${dia}/${mes}/${ano}`;
}

function progressoTarefa(tarefa: TarefaEscritorio) {
  if (tarefa.escopo === 'escritorio') return tarefa.status === 'concluido' ? 100 : tarefa.status === 'em_andamento' ? 50 : 0;
  if (!tarefa.clientes.length) return 0;
  const finalizados = tarefa.clientes.filter(item => item.status === 'concluido' || item.status === 'nao_aplica').length;
  return Math.round((finalizados / tarefa.clientes.length) * 100);
}

function tarefaAtrasada(tarefa: TarefaEscritorio) {
  return tarefa.status !== 'concluido' && Boolean(tarefa.prazo && tarefa.prazo < hojeIso());
}

function derivarStatus(itens: TarefaEscritorioCliente[]): TarefaEscritorioStatus {
  if (itens.length > 0 && itens.every(item => item.status === 'concluido' || item.status === 'nao_aplica')) return 'concluido';
  if (itens.some(item => item.status !== 'pendente')) return 'em_andamento';
  return 'pendente';
}

export default function TarefasEscritorio({ initialTaskId }: { initialTaskId?: string }) {
  const { currentUser, userData } = useAuth();
  const officeId = userData?.officeId || currentUser?.uid || '';
  const [tarefas, setTarefas] = useState<TarefaEscritorio[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'todas' | TarefaEscritorioStatus | 'atrasadas'>('todas');
  const [modalNova, setModalNova] = useState(false);
  const [tarefaSelecionadaId, setTarefaSelecionadaId] = useState<string | null>(null);
  const initialTaskConsumed = useRef(false);

  useEffect(() => {
    if (!officeId) return;
    const unsubTarefas = onSnapshot(
      query(collection(db, 'tarefas_escritorio'), where('userId', '==', officeId)),
      snap => {
        setTarefas(snap.docs.map(item => ({ id: item.id, ...item.data() } as TarefaEscritorio)));
        setLoading(false);
      },
      () => setLoading(false),
    );
    const unsubClientes = onSnapshot(query(collection(db, 'clientes'), where('userId', '==', officeId)), snap => {
      setClientes(snap.docs.map(item => ({ id: item.id, ...item.data() } as Cliente)));
    });
    const unsubFuncionarios = onSnapshot(query(collection(db, 'funcionarios'), where('userId', '==', officeId)), snap => {
      setFuncionarios(snap.docs.map(item => ({ id: item.id, ...item.data() } as Funcionario)));
    });
    const unsubDepartamentos = onSnapshot(query(collection(db, 'departamentos'), where('userId', '==', officeId)), snap => {
      setDepartamentos(snap.docs.map(item => ({ id: item.id, ...item.data() } as Departamento)));
    });
    return () => {
      unsubTarefas();
      unsubClientes();
      unsubFuncionarios();
      unsubDepartamentos();
    };
  }, [officeId]);

  const responsaveis = useMemo(() => {
    const principal = currentUser ? [{ id: currentUser.uid, nome: userData?.nome || currentUser.displayName || 'Responsável do escritório' }] : [];
    const equipe = funcionarios.map(item => ({ id: item.id, nome: item.nome }));
    return [...principal, ...equipe].filter((item, index, lista) => lista.findIndex(outro => outro.id === item.id) === index);
  }, [currentUser, funcionarios, userData?.nome]);

  const tarefaSelecionada = tarefas.find(item => item.id === tarefaSelecionadaId) || null;

  useEffect(() => {
    if (!initialTaskConsumed.current && initialTaskId && tarefas.some(item => item.id === initialTaskId)) {
      initialTaskConsumed.current = true;
      setTarefaSelecionadaId(initialTaskId);
    }
  }, [initialTaskId, tarefas]);

  const totais = useMemo(() => ({
    pendentes: tarefas.filter(item => item.status === 'pendente' && !tarefaAtrasada(item)).length,
    andamento: tarefas.filter(item => item.status === 'em_andamento' && !tarefaAtrasada(item)).length,
    atrasadas: tarefas.filter(tarefaAtrasada).length,
    concluidas: tarefas.filter(item => item.status === 'concluido').length,
  }), [tarefas]);

  const tarefasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return tarefas
      .filter(item => {
        if (filtro === 'atrasadas' && !tarefaAtrasada(item)) return false;
        if (filtro !== 'todas' && filtro !== 'atrasadas' && item.status !== filtro) return false;
        if (termo && !`${item.titulo} ${item.descricao || ''} ${item.departamentoNome || ''} ${item.responsavelNome || ''}`.toLowerCase().includes(termo)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'concluido' && b.status !== 'concluido') return 1;
        if (a.status !== 'concluido' && b.status === 'concluido') return -1;
        const prioridade = prioridadeConfig[a.prioridade].ordem - prioridadeConfig[b.prioridade].ordem;
        if (prioridade !== 0) return prioridade;
        return String(a.prazo || '9999-12-31').localeCompare(String(b.prazo || '9999-12-31'));
      });
  }, [busca, filtro, tarefas]);

  const atualizarStatusTarefa = async (tarefa: TarefaEscritorio, status: TarefaEscritorioStatus) => {
    await updateDoc(doc(db, 'tarefas_escritorio', tarefa.id), {
      status,
      updatedAt: serverTimestamp(),
      concluidoEm: status === 'concluido' ? serverTimestamp() : null,
    });
    toast.success('Status da tarefa atualizado.');
  };

  const atualizarCliente = async (tarefa: TarefaEscritorio, clienteId: string, alteracoes: Partial<TarefaEscritorioCliente>) => {
    const agora = new Date().toISOString();
    const itens = tarefa.clientes.map(item => item.clienteId === clienteId ? {
      ...item,
      ...alteracoes,
      atualizadoEm: agora,
      concluidoEm: alteracoes.status === 'concluido' ? agora : alteracoes.status ? null : item.concluidoEm,
    } : item);
    const status = derivarStatus(itens);
    await updateDoc(doc(db, 'tarefas_escritorio', tarefa.id), {
      clientes: itens,
      status,
      updatedAt: serverTimestamp(),
      concluidoEm: status === 'concluido' ? serverTimestamp() : null,
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-slate-800">Tarefas do Escritório</h2>
              <PageHelp title="Tarefas do Escritório" description="Use para ações internas e pontuais que precisam ser executadas uma vez, estejam ou não ligadas a clientes." items={["Pode ser uma tarefa geral do escritório.", "Também pode acompanhar a execução cliente por cliente.", "Não cria recorrência automática nem substitui obrigações legais."]} />
            </div>
            <p className="mt-0.5 text-[10px] font-medium text-slate-500">Ações pontuais da equipe, com ou sem acompanhamento por cliente.</p>
          </div>
          <button onClick={() => setModalNova(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 active:scale-95">
            <Plus size={16} /> Nova tarefa
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Pendentes', value: totais.pendentes, icon: Circle, cor: 'text-slate-600', bg: 'bg-slate-100' },
            { label: 'Em andamento', value: totais.andamento, icon: Clock3, cor: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Atrasadas', value: totais.atrasadas, icon: AlertTriangle, cor: 'text-rose-600', bg: 'bg-rose-50' },
            { label: 'Concluídas', value: totais.concluidas, icon: CheckCircle2, cor: 'text-emerald-600', bg: 'bg-emerald-50' },
          ].map(card => (
            <div key={card.label} className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 transition-all hover:border-slate-300">
              <div className="flex items-center justify-between">
                <div>
                  <p className="mb-2 text-[9px] font-semibold text-slate-400">{card.label}</p>
                  <p className="text-xl font-bold tracking-tight text-slate-900">{card.value}</p>
                </div>
                <div className={`rounded-xl border border-slate-100 p-2 ${card.bg} ${card.cor}`}><card.icon size={18} /></div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={busca} onChange={event => setBusca(event.target.value)} placeholder="Buscar tarefa, responsável ou departamento..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-blue-400 focus:bg-white" />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
              <Filter size={15} className="mx-2 shrink-0 text-slate-400" />
              {[
                ['todas', 'Todas'], ['pendente', 'Pendentes'], ['em_andamento', 'Em andamento'], ['atrasadas', 'Atrasadas'], ['concluido', 'Concluídas'],
              ].map(([id, label]) => (
                <button key={id} onClick={() => setFiltro(id as typeof filtro)} className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-bold transition ${filtro === id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{label}</button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" /></div>
        ) : tarefasFiltradas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white py-20 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><ListChecks size={26} /></div>
            <h2 className="mt-4 text-base font-bold text-slate-800">Nenhuma tarefa encontrada</h2>
            <p className="mt-1 text-sm text-slate-500">Crie uma tarefa pontual para organizar uma ação do escritório.</p>
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {tarefasFiltradas.map(tarefa => {
              const progresso = progressoTarefa(tarefa);
              const atrasada = tarefaAtrasada(tarefa);
              return (
                <button key={tarefa.id} onClick={() => setTarefaSelecionadaId(tarefa.id)} className="group rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${prioridadeConfig[tarefa.prioridade].classe}`}>{prioridadeConfig[tarefa.prioridade].label}</span>
                        {atrasada && <span className="rounded-full border border-rose-100 bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700">Atrasada</span>}
                        {tarefa.status === 'concluido' && <span className="rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">Concluída</span>}
                      </div>
                      <h3 className="mt-3 truncate text-base font-bold text-slate-900 group-hover:text-blue-700">{tarefa.titulo}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-slate-500">{tarefa.descricao || 'Sem descrição adicional.'}</p>
                    </div>
                    <ChevronRight className="mt-1 shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-blue-500" size={20} />
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3 text-xs text-slate-500 sm:grid-cols-4">
                    <span className="flex items-center gap-1.5"><CalendarDays size={14} /> {formatarData(tarefa.prazo)}</span>
                    <span className="flex items-center gap-1.5 truncate"><UserRound size={14} /> {tarefa.responsavelNome || 'Sem responsável'}</span>
                    <span className="flex items-center gap-1.5 truncate"><BriefcaseBusiness size={14} /> {tarefa.departamentoNome || 'Geral'}</span>
                    <span className="flex items-center gap-1.5"><UsersRound size={14} /> {tarefa.escopo === 'clientes' ? `${tarefa.clientes.length} clientes` : 'Escritório'}</span>
                  </div>
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between text-xs"><span className="font-semibold text-slate-500">Progresso</span><span className="font-bold text-slate-800">{progresso}%</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full transition-all ${progresso === 100 ? 'bg-emerald-500' : 'bg-blue-600'}`} style={{ width: `${progresso}%` }} /></div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      <AnimatePresence>
        {modalNova && (
          <NovaTarefaModal
            clientes={clientes}
            departamentos={departamentos}
            responsaveis={responsaveis}
            officeId={officeId}
            autorId={currentUser?.uid || ''}
            autorNome={userData?.nome || currentUser?.displayName || 'Usuário'}
            onClose={() => setModalNova(false)}
          />
        )}
        {tarefaSelecionada && (
          <DetalheTarefaModal
            tarefa={tarefaSelecionada}
            onClose={() => setTarefaSelecionadaId(null)}
            onStatusChange={status => atualizarStatusTarefa(tarefaSelecionada, status)}
            onClienteChange={(clienteId, alteracoes) => atualizarCliente(tarefaSelecionada, clienteId, alteracoes)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function NovaTarefaModal({ clientes, departamentos, responsaveis, officeId, autorId, autorNome, onClose }: {
  clientes: Cliente[];
  departamentos: Departamento[];
  responsaveis: { id: string; nome: string }[];
  officeId: string;
  autorId: string;
  autorNome: string;
  onClose: () => void;
}) {
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [prazo, setPrazo] = useState('');
  const [prioridade, setPrioridade] = useState<TarefaPrioridade>('media');
  const [departamentoId, setDepartamentoId] = useState('');
  const [responsavelId, setResponsavelId] = useState(responsaveis[0]?.id || '');
  const [escopo, setEscopo] = useState<'escritorio' | 'clientes'>('escritorio');
  const [clienteIds, setClienteIds] = useState<string[]>([]);
  const [buscaCliente, setBuscaCliente] = useState('');
  const [salvando, setSalvando] = useState(false);

  const clientesAtivos = clientes.filter(cliente => cliente.status !== 'inativo');
  const clientesFiltrados = clientesAtivos.filter(cliente => `${cliente.nome_empresa} ${cliente.cnpj || cliente.cpf || ''}`.toLowerCase().includes(buscaCliente.toLowerCase()));

  const salvar = async () => {
    if (!titulo.trim()) return toast.error('Informe o título da tarefa.');
    if (escopo === 'clientes' && clienteIds.length === 0) return toast.error('Selecione pelo menos um cliente.');
    setSalvando(true);
    try {
      const departamento = departamentos.find(item => item.id === departamentoId);
      const responsavel = responsaveis.find(item => item.id === responsavelId);
      const itens: TarefaEscritorioCliente[] = escopo === 'clientes' ? clienteIds.map(clienteId => ({
        clienteId,
        nomeCliente: clientes.find(cliente => cliente.id === clienteId)?.nome_empresa || 'Cliente',
        status: 'pendente',
        observacao: '',
      })) : [];
      await addDoc(collection(db, 'tarefas_escritorio'), {
        userId: officeId,
        titulo: titulo.trim(),
        descricao: descricao.trim(),
        prazo: prazo || null,
        prioridade,
        status: 'pendente',
        escopo,
        departamentoId: departamentoId || null,
        departamentoNome: departamento?.nome || null,
        responsavelId: responsavelId || null,
        responsavelNome: responsavel?.nome || null,
        clientes: itens,
        createdBy: autorId,
        createdByNome: autorNome,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Tarefa criada com sucesso.');
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Não foi possível criar a tarefa.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ModalBase onClose={onClose} largura="max-w-3xl">
      <div className="border-b border-slate-100 px-6 py-5 sm:px-8">
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">Nova ação pontual</p><h2 className="mt-1 text-xl font-bold text-slate-900">Criar tarefa do escritório</h2></div><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={20} /></button></div>
      </div>
      <div className="max-h-[72vh] space-y-5 overflow-y-auto px-6 py-6 sm:px-8">
        <div><label className="mb-1.5 block text-xs font-bold text-slate-600">Título *</label><input value={titulo} onChange={event => setTitulo(event.target.value)} placeholder="Ex.: Ajustar salário mínimo para R$ 1.743,00" className="w-full rounded-lg border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-blue-400" /></div>
        <div><label className="mb-1.5 block text-xs font-bold text-slate-600">Descrição e instruções</label><textarea value={descricao} onChange={event => setDescricao(event.target.value)} rows={3} placeholder="Explique o que deve ser feito e os pontos de conferência." className="w-full resize-none rounded-lg border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-blue-400" /></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CampoSelect label="Prioridade" value={prioridade} onChange={setPrioridade} options={Object.entries(prioridadeConfig).map(([value, item]) => ({ value, label: item.label }))} />
          <div><label className="mb-1.5 block text-xs font-bold text-slate-600">Prazo</label><input type="date" value={prazo} onChange={event => setPrazo(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400" /></div>
          <CampoSelect label="Departamento" value={departamentoId} onChange={setDepartamentoId} options={[{ value: '', label: 'Geral' }, ...departamentos.map(item => ({ value: item.id, label: item.nome }))]} />
          <CampoSelect label="Responsável" value={responsavelId} onChange={setResponsavelId} options={[{ value: '', label: 'Sem responsável' }, ...responsaveis.map(item => ({ value: item.id, label: item.nome }))]} />
        </div>
        <div><label className="mb-2 block text-xs font-bold text-slate-600">Onde a tarefa será executada?</label><div className="grid gap-3 sm:grid-cols-2">
          <button onClick={() => setEscopo('escritorio')} className={`rounded-xl border p-4 text-left transition ${escopo === 'escritorio' ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300'}`}><div className="flex items-center gap-3"><BriefcaseBusiness className={escopo === 'escritorio' ? 'text-blue-600' : 'text-slate-400'} size={22} /><div><p className="text-sm font-bold text-slate-800">Somente escritório</p><p className="text-xs text-slate-500">Sem controle individual por cliente.</p></div></div></button>
          <button onClick={() => setEscopo('clientes')} className={`rounded-xl border p-4 text-left transition ${escopo === 'clientes' ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300'}`}><div className="flex items-center gap-3"><UsersRound className={escopo === 'clientes' ? 'text-blue-600' : 'text-slate-400'} size={22} /><div><p className="text-sm font-bold text-slate-800">Carteira de clientes</p><p className="text-xs text-slate-500">Acompanhe a execução empresa por empresa.</p></div></div></button>
        </div></div>
        {escopo === 'clientes' && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-bold text-slate-800">Clientes afetados</p><p className="text-xs text-slate-500">Selecione, por exemplo, somente as empresas que possuem funcionários.</p></div><button onClick={() => setClienteIds(clienteIds.length === clientesAtivos.length ? [] : clientesAtivos.map(item => item.id))} className="text-xs font-bold text-blue-600 hover:text-blue-700">{clienteIds.length === clientesAtivos.length ? 'Limpar seleção' : 'Selecionar todos os ativos'}</button></div>
          <div className="relative mt-3"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={buscaCliente} onChange={event => setBuscaCliente(event.target.value)} placeholder="Buscar empresa ou CNPJ..." className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-400" /></div>
          <div className="mt-3 max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">{clientesFiltrados.map(cliente => { const selecionado = clienteIds.includes(cliente.id); return <button key={cliente.id} onClick={() => setClienteIds(selecionado ? clienteIds.filter(id => id !== cliente.id) : [...clienteIds, cliente.id])} className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition ${selecionado ? 'bg-blue-50' : 'hover:bg-slate-50'}`}><span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${selecionado ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'}`}>{selecionado && <Check size={13} />}</span><span className="min-w-0"><span className="block truncate text-xs font-bold text-slate-800">{cliente.nome_empresa}</span><span className="block text-[10px] text-slate-400">{cliente.cnpj || cliente.cpf || 'Sem documento'}</span></span></button>; })}</div>
          <p className="mt-2 text-right text-xs font-bold text-blue-700">{clienteIds.length} cliente(s) selecionado(s)</p>
        </div>}
      </div>
      <div className="flex gap-3 border-t border-slate-100 px-6 py-4 sm:justify-end sm:px-8"><button onClick={onClose} className="flex-1 rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-bold text-slate-600 sm:flex-none">Cancelar</button><button onClick={salvar} disabled={salvando} className="flex-[2] rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:flex-none">{salvando ? 'Criando...' : 'Criar tarefa'}</button></div>
    </ModalBase>
  );
}

function DetalheTarefaModal({ tarefa, onClose, onStatusChange, onClienteChange }: {
  tarefa: TarefaEscritorio;
  onClose: () => void;
  onStatusChange: (status: TarefaEscritorioStatus) => Promise<void>;
  onClienteChange: (clienteId: string, alteracoes: Partial<TarefaEscritorioCliente>) => Promise<void>;
}) {
  const progresso = progressoTarefa(tarefa);
  return <ModalBase onClose={onClose} largura="max-w-4xl">
    <div className="border-b border-slate-100 px-6 py-5 sm:px-8"><div className="flex items-start justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${prioridadeConfig[tarefa.prioridade].classe}`}>{prioridadeConfig[tarefa.prioridade].label}</span>{tarefaAtrasada(tarefa) && <span className="rounded-full border border-rose-100 bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700">Atrasada</span>}</div><h2 className="mt-3 text-xl font-bold text-slate-900">{tarefa.titulo}</h2><p className="mt-1 text-sm text-slate-500">{tarefa.descricao || 'Sem descrição adicional.'}</p></div><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={20} /></button></div></div>
    <div className="max-h-[72vh] overflow-y-auto px-6 py-6 sm:px-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[
        ['Prazo', formatarData(tarefa.prazo), CalendarDays], ['Responsável', tarefa.responsavelNome || 'Não definido', UserRound], ['Departamento', tarefa.departamentoNome || 'Geral', BriefcaseBusiness], ['Abrangência', tarefa.escopo === 'clientes' ? `${tarefa.clientes.length} clientes` : 'Escritório', UsersRound],
      ].map(([label, value, Icon]: any) => <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><Icon size={16} className="text-blue-600" /><p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 truncate text-xs font-bold text-slate-800">{value}</p></div>)}</div>
      <div className="mt-6"><div className="mb-2 flex justify-between text-xs"><span className="font-bold text-slate-600">Progresso geral</span><span className="font-bold text-slate-900">{progresso}%</span></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${progresso === 100 ? 'bg-emerald-500' : 'bg-blue-600'}`} style={{ width: `${progresso}%` }} /></div></div>
      {tarefa.escopo === 'escritorio' ? <div className="mt-7"><p className="mb-3 text-sm font-bold text-slate-800">Status da tarefa</p><div className="grid gap-2 sm:grid-cols-3">{([['pendente', 'Pendente', Circle], ['em_andamento', 'Em andamento', Clock3], ['concluido', 'Concluída', CheckCircle2]] as const).map(([status, label, Icon]) => <button key={status} onClick={() => onStatusChange(status)} className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-bold transition ${tarefa.status === status ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}><Icon size={16} />{label}</button>)}</div></div> : <div className="mt-7"><div className="mb-3 flex items-end justify-between"><div><p className="text-sm font-bold text-slate-800">Acompanhamento por cliente</p><p className="text-xs text-slate-500">Atualize o andamento de cada empresa.</p></div><span className="text-xs font-bold text-blue-700">{tarefa.clientes.filter(item => item.status === 'concluido' || item.status === 'nao_aplica').length}/{tarefa.clientes.length} finalizados</span></div><div className="space-y-2">{tarefa.clientes.map(item => <ClienteTarefaRow key={item.clienteId} item={item} onChange={alteracoes => onClienteChange(item.clienteId, alteracoes)} />)}</div></div>}
    </div>
  </ModalBase>;
}

function ClienteTarefaRow({ item, onChange }: { item: TarefaEscritorioCliente; onChange: (alteracoes: Partial<TarefaEscritorioCliente>) => Promise<void> }) {
  const [observacao, setObservacao] = useState(item.observacao || '');
  useEffect(() => setObservacao(item.observacao || ''), [item.observacao]);
  return <div className="rounded-xl border border-slate-200 bg-white p-3.5"><div className="flex flex-col gap-3 sm:flex-row sm:items-center"><div className="flex min-w-0 flex-1 items-center gap-3"><div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${statusClienteConfig[item.status].classe}`}>{item.status === 'concluido' ? <CheckCircle2 size={17} /> : item.status === 'bloqueado' ? <LockKeyhole size={17} /> : item.status === 'nao_aplica' ? <Ban size={17} /> : item.status === 'em_andamento' ? <Clock3 size={17} /> : <Circle size={17} />}</div><div className="min-w-0"><p className="truncate text-xs font-bold text-slate-900">{item.nomeCliente}</p><p className="text-[10px] text-slate-400">{statusClienteConfig[item.status].label}</p></div></div><select value={item.status} onChange={event => onChange({ status: event.target.value as TarefaClienteStatus })} className={`rounded-lg border px-3 py-2 text-xs font-bold outline-none ${statusClienteConfig[item.status].classe}`}>{Object.entries(statusClienteConfig).map(([value, config]) => <option key={value} value={value}>{config.label}</option>)}</select></div><div className="mt-3 flex gap-2"><input value={observacao} onChange={event => setObservacao(event.target.value)} onBlur={() => { if (observacao !== (item.observacao || '')) onChange({ observacao: observacao.trim() }); }} placeholder="Observação opcional: ajuste realizado, aguardando informação..." className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-blue-400 focus:bg-white" /><Target size={16} className="mt-2 text-slate-300" /></div></div>;
}

function CampoSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: any) => void; options: { value: string; label: string }[] }) {
  return <div><label className="mb-1.5 block text-xs font-bold text-slate-600">{label}</label><select value={value} onChange={event => onChange(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400">{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>;
}

function ModalBase({ children, onClose, largura }: { children: React.ReactNode; onClose: () => void; largura: string }) {
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><motion.div initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 12, scale: 0.98 }} className={`w-full ${largura} overflow-hidden rounded-2xl bg-white shadow-2xl`}>{children}</motion.div></motion.div>;
}
