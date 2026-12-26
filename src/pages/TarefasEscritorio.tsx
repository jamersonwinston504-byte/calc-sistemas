import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc, collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where,
} from 'firebase/firestore';
import {
  AlertTriangle, Ban, BriefcaseBusiness, CalendarDays, Check, CheckCircle2,
  ChevronDown, ChevronRight, Circle, Clock3, Filter, ListChecks, LockKeyhole, Plus, Search,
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
    <div className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Tarefas do Escritório</h2>
              <PageHelp title="Tarefas do Escritório" description="Use para ações internas e pontuais que precisam ser executadas uma vez, estejam ou não ligadas a clientes." items={["Pode ser uma tarefa geral do escritório.", "Também pode acompanhar a execução cliente por cliente.", "Não cria recorrência automática nem substitui obrigações legais."]} />
            </div>
            <p className="mt-0.5 text-[13px] text-slate-500">Ações pontuais da equipe, com ou sem acompanhamento por cliente.</p>
          </div>
          <button onClick={() => setModalNova(true)} className="m3-btn-filled">
            <Plus size={15} /> Nova tarefa
          </button>
        </div>

        {/* Faixa Unificada de KPIs M3 */}
        <div className="m3-kpi-strip">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
            {[
              { id: 'pendente', label: 'Pendentes', sub: 'Aguardando execução', value: totais.pendentes, cor: 'text-[var(--m3-on-surface)]' },
              { id: 'em_andamento', label: 'Em andamento', sub: 'Em execução pela equipe', value: totais.andamento, cor: 'text-[var(--m3-primary)]' },
              { id: 'atrasadas', label: 'Atrasadas', sub: 'Fora do prazo previsto', value: totais.atrasadas, cor: 'text-[var(--m3-error)]' },
              { id: 'concluido', label: 'Concluídas', sub: 'Finalizadas', value: totais.concluidas, cor: 'text-[var(--m3-success)]' },
            ].map(card => (
              <button
                key={card.label}
                type="button"
                onClick={() => setFiltro(filtro === card.id ? 'todas' : (card.id as typeof filtro))}
                className={`p-5 text-left transition-colors ${
                  filtro === card.id ? 'bg-[var(--m3-primary-container)]/40' : 'hover:bg-[var(--m3-surface-low)]/60'
                }`}
              >
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${card.cor}`}>{card.value}</p>
                <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Cartão Principal M3: Busca + Chips + Tabela Limpa */}
        <div className="m3-card overflow-hidden">
          <div className="p-4 sm:px-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-[var(--m3-surface-low)]">
            <div className="relative flex-1 max-w-md">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={busca} onChange={event => setBusca(event.target.value)} placeholder="Buscar tarefa, responsável ou departamento..." className="m3-input-pill w-full py-2 pl-10 pr-4 text-[13px]" />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                ['todas', 'Todas'], ['pendente', 'Pendentes'], ['em_andamento', 'Em andamento'], ['atrasadas', 'Atrasadas'], ['concluido', 'Concluídas'],
              ].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setFiltro(id as typeof filtro)} className={`m3-pill ${filtro === id ? 'm3-pill-active' : ''}`}>{label}</button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--m3-primary)] border-t-transparent" /></div>
          ) : tarefasFiltradas.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-slate-500"><ListChecks size={22} /></div>
              <h3 className="mt-3.5 text-[15px] font-semibold text-[var(--m3-on-surface)]">Nenhuma tarefa encontrada</h3>
              <p className="mt-1 text-xs text-slate-500">Crie uma tarefa pontual para organizar uma ação do escritório.</p>
              <button type="button" onClick={() => setModalNova(true)} className="m3-btn-tonal mt-4">
                <Plus size={14} /> Nova tarefa
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--m3-surface-low)] text-[11.5px] font-medium text-slate-500">
                    <th className="py-3 px-5 font-medium">Tarefa</th>
                    <th className="py-3 px-3 font-medium">Prioridade</th>
                    <th className="py-3 px-3 font-medium hidden md:table-cell">Responsável</th>
                    <th className="py-3 px-3 font-medium hidden lg:table-cell">Departamento</th>
                    <th className="py-3 px-3 font-medium">Prazo</th>
                    <th className="py-3 px-3 font-medium">Progresso</th>
                    <th className="py-3 px-5 font-medium text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--m3-surface-low)] text-[13px]">
                  {tarefasFiltradas.map(tarefa => {
                    const progresso = progressoTarefa(tarefa);
                    const atrasada = tarefaAtrasada(tarefa);
                    const isConcluida = tarefa.status === 'concluido';
                    return (
                      <tr
                        key={tarefa.id}
                        onClick={() => setTarefaSelecionadaId(tarefa.id)}
                        className="cursor-pointer hover:bg-[var(--m3-surface-low)]/60 transition-colors"
                      >
                        <td className="py-3.5 px-5 max-w-[300px]">
                          <div className="flex items-start gap-3">
                            <span className={`mt-1 size-4 rounded-full border shrink-0 flex items-center justify-center ${isConcluida ? 'border-[var(--m3-success)] bg-[var(--m3-success)] text-white' : 'border-slate-300'}`}>
                              {isConcluida && <CheckCircle2 size={11} />}
                            </span>
                            <div className="min-w-0">
                              <p className={`font-semibold truncate ${isConcluida ? 'line-through text-slate-400' : 'text-[var(--m3-on-surface)]'}`}>{tarefa.titulo}</p>
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {tarefa.descricao ? `${tarefa.descricao} · ` : ''}{tarefa.escopo === 'clientes' ? `${tarefa.clientes.length} clientes` : 'Escritório'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${prioridadeConfig[tarefa.prioridade].classe}`}>
                            {prioridadeConfig[tarefa.prioridade].label}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-slate-600 hidden md:table-cell whitespace-nowrap">
                          {tarefa.responsavelNome || 'Sem responsável'}
                        </td>
                        <td className="py-3.5 px-3 text-slate-500 hidden lg:table-cell whitespace-nowrap">
                          {tarefa.departamentoNome || 'Geral'}
                        </td>
                        <td className={`py-3.5 px-3 tabular-nums font-medium whitespace-nowrap ${atrasada ? 'text-[var(--m3-error)]' : isConcluida ? 'text-[var(--m3-success)]' : 'text-[var(--m3-warning)]'}`}>
                          {formatarData(tarefa.prazo)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2.5 min-w-[110px]">
                            <div className="h-1.5 flex-1 rounded-full bg-[var(--m3-surface-container)] overflow-hidden">
                              <div className={`h-full rounded-full ${progresso === 100 ? 'bg-[var(--m3-success)]' : 'bg-[var(--m3-primary)]'}`} style={{ width: `${progresso}%` }} />
                            </div>
                            <span className="text-xs font-medium text-slate-500 tabular-nums">{progresso}%</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <span className="text-xs font-semibold text-[var(--m3-primary)] hover:underline">Abrir</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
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
      <div className="flex gap-2.5 border-t border-[#eef2f6] px-6 py-4 sm:justify-end sm:px-8">
        <button type="button" onClick={onClose} className="m3-btn-outlined px-5 py-2.5 text-xs">Cancelar</button>
        <button type="button" onClick={salvar} disabled={salvando} className="m3-btn-filled px-6 py-2.5 text-xs disabled:opacity-50">{salvando ? 'Criando...' : 'Criar tarefa'}</button>
      </div>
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
  const finalizadosCount = tarefa.clientes.filter(item => item.status === 'concluido' || item.status === 'nao_aplica').length;
  return (
    <ModalBase onClose={onClose} largura="max-w-4xl">
      <div className="border-b border-[#eef2f6] px-6 py-5 sm:px-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${prioridadeConfig[tarefa.prioridade].classe}`}>
                {prioridadeConfig[tarefa.prioridade].label}
              </span>
              {tarefaAtrasada(tarefa) && (
                <span className="rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#B3261E]">
                  Atrasada
                </span>
              )}
            </div>
            <h2 className="mt-2.5 text-xl font-bold tracking-tight text-[var(--m3-on-surface)]">{tarefa.titulo}</h2>
            <p className="mt-1 text-xs text-[var(--m3-on-surface-variant)]">{tarefa.descricao || 'Sem descrição adicional.'}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] transition-colors">
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="max-h-[72vh] overflow-y-auto px-6 py-6 sm:px-8 custom-scrollbar">
        {/* Faixa única de metadados sem caixotes — apenas divisórias verticais ultrafinas #eef2f6 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6] border-y border-[#eef2f6] py-3 bg-white">
          {[
            ['Prazo', formatarData(tarefa.prazo), CalendarDays],
            ['Responsável', tarefa.responsavelNome || 'Não definido', UserRound],
            ['Departamento', tarefa.departamentoNome || 'Geral', BriefcaseBusiness],
            ['Abrangência', tarefa.escopo === 'clientes' ? `${tarefa.clientes.length} clientes` : 'Escritório', UsersRound],
          ].map(([label, value, Icon]: any) => (
            <div key={label} className="px-4 py-1.5 first:pl-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--m3-on-surface-variant)]">
                <Icon size={13} className="text-[var(--m3-primary)] shrink-0" />
                <span>{label}</span>
              </div>
              <p className="mt-1 truncate text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums" title={value}>
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* Progresso Geral */}
        <div className="mt-5">
          <div className="mb-2 flex justify-between text-xs">
            <span className="font-medium text-[var(--m3-on-surface-variant)]">Progresso geral</span>
            <span className="font-bold text-[var(--m3-on-surface)] tabular-nums">{progresso}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#F0F4F9]">
            <div
              className={`h-full rounded-full transition-all ${progresso === 100 ? 'bg-emerald-500' : 'bg-[var(--m3-primary)]'}`}
              style={{ width: `${progresso}%` }}
            />
          </div>
        </div>

        {tarefa.escopo === 'escritorio' ? (
          <div className="mt-6">
            <p className="mb-3 text-sm font-semibold text-[var(--m3-on-surface)]">Status da tarefa</p>
            <div className="flex flex-wrap gap-2">
              {([['pendente', 'Pendente', Circle], ['em_andamento', 'Em andamento', Clock3], ['concluido', 'Concluída', CheckCircle2]] as const).map(([status, label, Icon]) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => onStatusChange(status)}
                  className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                    tarefa.status === status
                      ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                      : 'bg-[#F0F4F9] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)]'
                  }`}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Acompanhamento por cliente</p>
                <p className="text-xs text-[var(--m3-on-surface-variant)]">Atualize o andamento de cada empresa.</p>
              </div>
              <span className="rounded-full bg-[var(--m3-primary-container)]/70 px-3 py-1 text-xs font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                {finalizadosCount}/{tarefa.clientes.length} finalizados
              </span>
            </div>
            {/* Lista contínua sem bordas externas nos cards — apenas linhas horizontais sutis */}
            <div className="divide-y divide-[#f1f5f9] border-t border-[#f1f5f9]">
              {tarefa.clientes.map(item => (
                <ClienteTarefaRow
                  key={item.clienteId}
                  item={item}
                  onChange={alteracoes => onClienteChange(item.clienteId, alteracoes)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalBase>
  );
}

function ClienteTarefaRow({ item, onChange }: { item: TarefaEscritorioCliente; onChange: (alteracoes: Partial<TarefaEscritorioCliente>) => Promise<void> }) {
  const [observacao, setObservacao] = useState(item.observacao || '');
  useEffect(() => setObservacao(item.observacao || ''), [item.observacao]);
  return (
    <div className="py-3.5 transition-colors hover:bg-[#F8FAFD]/60 px-1">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${statusClienteConfig[item.status].classe}`}>
            {item.status === 'concluido' ? <CheckCircle2 size={16} /> : item.status === 'bloqueado' ? <LockKeyhole size={16} /> : item.status === 'nao_aplica' ? <Ban size={16} /> : item.status === 'em_andamento' ? <Clock3 size={16} /> : <Circle size={16} />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-[var(--m3-on-surface)]" title={item.nomeCliente}>
              {item.nomeCliente}
            </p>
            <p className="text-[11px] text-[var(--m3-on-surface-variant)]">
              {statusClienteConfig[item.status].label}
            </p>
          </div>
        </div>
        <div className="relative shrink-0 self-start sm:self-center">
          <select
            value={item.status}
            onChange={event => onChange({ status: event.target.value as TarefaClienteStatus })}
            className={`appearance-none rounded-full border pl-3.5 pr-8 py-1.5 text-xs font-semibold outline-none cursor-pointer transition-colors ${statusClienteConfig[item.status].classe}`}
          >
            {Object.entries(statusClienteConfig).map(([value, config]) => (
              <option key={value} value={value}>{config.label}</option>
            ))}
          </select>
          <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70" />
        </div>
      </div>

      <div className="mt-2.5 pl-0 sm:pl-12">
        <input
          value={observacao}
          onChange={event => setObservacao(event.target.value)}
          onBlur={() => {
            if (observacao !== (item.observacao || '')) onChange({ observacao: observacao.trim() });
          }}
          placeholder="Observação opcional: ajuste realizado, aguardando informação..."
          className="w-full rounded-xl border-0 bg-[#F0F4F9] px-3.5 py-2 text-xs text-[var(--m3-on-surface)] placeholder:text-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-[var(--m3-primary-container)] transition-all"
        />
      </div>
    </div>
  );
}

function CampoSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: any) => void; options: { value: string; label: string }[] }) {
  return <div><label className="mb-1.5 block text-xs font-semibold text-[var(--m3-on-surface-variant)]">{label}</label><select value={value} onChange={event => onChange(event.target.value)} className="w-full rounded-xl border border-[#e5eaf2] bg-[#F8FAFD] px-3 py-2.5 text-sm outline-none focus:bg-white focus:border-[var(--m3-primary)]">{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>;
}

function ModalBase({ children, onClose, largura }: { children: React.ReactNode; onClose: () => void; largura: string }) {
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><motion.div initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 12, scale: 0.98 }} className={`w-full ${largura} overflow-hidden rounded-2xl bg-white shadow-2xl`}>{children}</motion.div></motion.div>;
}
