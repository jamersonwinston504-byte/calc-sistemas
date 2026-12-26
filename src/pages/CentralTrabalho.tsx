import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertTriangle, ArrowRight, BriefcaseBusiness, CalendarClock, CalendarDays,
  CheckCircle2, ChevronDown, Circle, Clock3, Filter, Layers3,
  ListChecks, Search, UserRound, UsersRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import PageHelp from '../components/PageHelp';
import StandardMonthCalendar from '../components/StandardMonthCalendar';
import { db } from '../services/firebase';
import type { Cliente, Obrigacao, Page, Processo, TarefaEscritorio } from '../types';

type TipoItem = 'obrigacao' | 'processo' | 'tarefa';
type StatusUnificado = 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'bloqueado' | 'concluido' | 'atrasado';

interface ItemCentral {
  id: string;
  origemId: string;
  tipo: TipoItem;
  titulo: string;
  subtitulo?: string;
  data?: string;
  status: StatusUnificado;
  clienteId?: string;
  clienteNome?: string;
  responsavelId?: string;
  responsavelNome?: string;
  departamentoId?: string;
  departamentoNome?: string;
  prioridade?: string;
  source: any;
}

const tipoConfig: Record<TipoItem, { label: string; cor: string; fundo: string; borda: string; ponto: string }> = {
  obrigacao: { label: 'Obrigação', cor: 'text-amber-700', fundo: 'bg-amber-50', borda: 'border-amber-100', ponto: 'bg-amber-500' },
  processo: { label: 'Processo', cor: 'text-violet-700', fundo: 'bg-violet-50', borda: 'border-violet-100', ponto: 'bg-violet-500' },
  tarefa: { label: 'Tarefa', cor: 'text-blue-700', fundo: 'bg-blue-50', borda: 'border-blue-100', ponto: 'bg-blue-500' },
};

const statusConfig: Record<StatusUnificado, { label: string; classe: string }> = {
  pendente: { label: 'Pendente', classe: 'bg-slate-100 text-slate-600' },
  em_andamento: { label: 'Em andamento', classe: 'bg-blue-50 text-blue-700' },
  aguardando_cliente: { label: 'Aguardando cliente', classe: 'bg-amber-50 text-amber-700' },
  bloqueado: { label: 'Bloqueado', classe: 'bg-violet-50 text-violet-700' },
  concluido: { label: 'Concluído', classe: 'bg-emerald-50 text-emerald-700' },
  atrasado: { label: 'Atrasado', classe: 'bg-rose-50 text-rose-700' },
};

const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const hojeIso = () => new Date().toLocaleDateString('en-CA');

function dataIso(value: any): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleDateString('en-CA');
}

function formatarData(value?: string) {
  if (!value) return 'Sem prazo';
  const [ano, mes, dia] = value.split('-');
  return `${dia}/${mes}/${ano}`;
}

function nomeCliente(clientes: Map<string, Cliente>, clienteId?: string) {
  return clienteId ? clientes.get(clienteId)?.nome_empresa : undefined;
}

function statusComPrazo(status: StatusUnificado, data?: string): StatusUnificado {
  if (status !== 'concluido' && data && data < hojeIso()) return 'atrasado';
  return status;
}

function proximaEtapa(processo: Processo) {
  return [...(processo.etapas || [])]
    .filter(etapa => !etapa.concluido)
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))[0];
}

export default function CentralTrabalho({
  onNavigate,
  embedded = false,
}: {
  onNavigate: (page: Page, data?: any) => void;
  embedded?: boolean;
}) {
  const { currentUser, userData } = useAuth();
  const officeId = userData?.officeId || currentUser?.uid || '';
  const agora = new Date();
  const [mes, setMes] = useState(agora.getMonth());
  const [ano, setAno] = useState(agora.getFullYear());
  const [diaSelecionado, setDiaSelecionado] = useState<number | null>(agora.getDate());
  const [obrigacoes, setObrigacoes] = useState<Obrigacao[]>([]);
  const [processos, setProcessos] = useState<Processo[]>([]);
  const [tarefas, setTarefas] = useState<TarefaEscritorio[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [tipo, setTipo] = useState<'todos' | TipoItem>('todos');
  const [busca, setBusca] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [responsavelId, setResponsavelId] = useState('');
  const [minhaFila, setMinhaFila] = useState(false);
  const [mostrarConcluidos, setMostrarConcluidos] = useState(false);

  useEffect(() => {
    if (!officeId) return;
    const unsubs = [
      onSnapshot(query(collection(db, 'obrigacoes'), where('userId', '==', officeId)), snap => {
        setObrigacoes(snap.docs.map(item => ({ id: item.id, ...item.data() } as Obrigacao)));
        setLoading(false);
      }, () => setLoading(false)),
      onSnapshot(query(collection(db, 'processos'), where('userId', '==', officeId)), snap => setProcessos(snap.docs.map(item => ({ id: item.id, ...item.data() } as Processo)))),
      onSnapshot(query(collection(db, 'tarefas_escritorio'), where('userId', '==', officeId)), snap => setTarefas(snap.docs.map(item => ({ id: item.id, ...item.data() } as TarefaEscritorio)))),
      onSnapshot(query(collection(db, 'clientes'), where('userId', '==', officeId)), snap => setClientes(snap.docs.map(item => ({ id: item.id, ...item.data() } as Cliente)))),
    ];
    return () => unsubs.forEach(unsub => unsub());
  }, [officeId]);

  const clientesMap = useMemo(() => new Map(clientes.map(item => [item.id, item])), [clientes]);

  const itens = useMemo<ItemCentral[]>(() => {
    const itemsObrigacoes = obrigacoes.map(item => {
      const data = dataIso(item.dataVencimento);
      let status: StatusUnificado = item.status === 'concluido' ? 'concluido' : item.status === 'aguardando_cliente' ? 'aguardando_cliente' : item.status === 'em_andamento' ? 'em_andamento' : 'pendente';
      status = statusComPrazo(status, data);
      return {
        id: `obrigacao-${item.id}`,
        origemId: item.id,
        tipo: 'obrigacao' as const,
        titulo: item.titulo,
        subtitulo: item.mesCompetencia || item.competencia || undefined,
        data,
        status,
        clienteId: item.clienteId,
        clienteNome: nomeCliente(clientesMap, item.clienteId),
        responsavelId: item.responsavelId,
        responsavelNome: (item as any).responsavelNome,
        departamentoId: (item as any).departamentoId,
        departamentoNome: (item as any).departamentoNome,
        prioridade: item.prioridade,
        source: item,
      };
    });

    const itemsProcessos = processos.map(item => {
      const etapa = proximaEtapa(item);
      const data = dataIso(etapa?.dataLimite || etapa?.dataPrevista || item.dataEntregaEstimada);
      const concluido = item.status === 'concluido' || !etapa;
      let status: StatusUnificado = concluido ? 'concluido' : item.status === 'suspenso' ? 'bloqueado' : 'em_andamento';
      status = statusComPrazo(status, data);
      return {
        id: `processo-${item.id}`,
        origemId: item.id,
        tipo: 'processo' as const,
        titulo: item.titulo,
        subtitulo: etapa ? `Próxima etapa: ${etapa.titulo}` : 'Processo concluído',
        data,
        status,
        clienteId: item.clienteId,
        clienteNome: nomeCliente(clientesMap, item.clienteId),
        responsavelId: etapa?.responsavelId || item.responsavelId,
        responsavelNome: etapa?.responsavelNome || (item as any).responsavelNome,
        departamentoId: (item as any).departamentoId,
        departamentoNome: item.categoria,
        source: item,
      };
    });

    const itemsTarefas = tarefas.map(item => {
      const data = dataIso(item.prazo);
      let status: StatusUnificado = item.status;
      status = statusComPrazo(status, data);
      return {
        id: `tarefa-${item.id}`,
        origemId: item.id,
        tipo: 'tarefa' as const,
        titulo: item.titulo,
        subtitulo: item.escopo === 'clientes' ? `${item.clientes.filter(cliente => cliente.status === 'concluido' || cliente.status === 'nao_aplica').length} de ${item.clientes.length} clientes finalizados` : 'Tarefa interna do escritório',
        data,
        status,
        responsavelId: item.responsavelId,
        responsavelNome: item.responsavelNome,
        departamentoId: item.departamentoId,
        departamentoNome: item.departamentoNome,
        prioridade: item.prioridade,
        source: item,
      };
    });
    return [...itemsObrigacoes, ...itemsProcessos, ...itemsTarefas];
  }, [clientesMap, obrigacoes, processos, tarefas]);

  const responsaveis = useMemo(() => {
    const mapa = new Map<string, string>();
    itens.forEach(item => { if (item.responsavelId) mapa.set(item.responsavelId, item.responsavelNome || 'Responsável'); });
    return [...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [itens]);

  const itensFiltrados = useMemo(() => itens.filter(item => {
    if (!mostrarConcluidos && item.status === 'concluido') return false;
    if (tipo !== 'todos' && item.tipo !== tipo) return false;
    if (clienteId && item.clienteId !== clienteId) return false;
    if (responsavelId && item.responsavelId !== responsavelId) return false;
    if (minhaFila && item.responsavelId !== currentUser?.uid) return false;
    const termo = busca.trim().toLowerCase();
    if (termo && !`${item.titulo} ${item.subtitulo || ''} ${item.clienteNome || ''} ${item.responsavelNome || ''}`.toLowerCase().includes(termo)) return false;
    return true;
  }), [busca, clienteId, currentUser?.uid, itens, minhaFila, mostrarConcluidos, responsavelId, tipo]);

  const itensMes = itensFiltrados.filter(item => item.data?.startsWith(`${ano}-${String(mes + 1).padStart(2, '0')}`));
  const porDia = new Map<number, ItemCentral[]>();
  itensMes.forEach(item => {
    const dia = Number(item.data?.slice(8, 10));
    porDia.set(dia, [...(porDia.get(dia) || []), item]);
  });
  const dataSelecionada = diaSelecionado ? `${ano}-${String(mes + 1).padStart(2, '0')}-${String(diaSelecionado).padStart(2, '0')}` : '';
  const itensDia = itensFiltrados.filter(item => item.data === dataSelecionada).sort((a, b) => a.tipo.localeCompare(b.tipo));
  const semPrazo = itensFiltrados.filter(item => !item.data);

  const resumo = useMemo(() => {
    const hoje = hojeIso();
    const limite = new Date(`${hoje}T12:00:00`);
    limite.setDate(limite.getDate() + 7);
    const ate = limite.toLocaleDateString('en-CA');
    return {
      hoje: itensFiltrados.filter(item => item.data === hoje).length,
      atrasados: itensFiltrados.filter(item => item.status === 'atrasado').length,
      proximos: itensFiltrados.filter(item => item.data && item.data > hoje && item.data <= ate).length,
      semPrazo: semPrazo.length,
    };
  }, [itensFiltrados, semPrazo.length]);

  const abrirItem = (item: ItemCentral) => {
    if (item.tipo === 'obrigacao') onNavigate('obrigacoes', { selectedObrigacao: item.source });
    if (item.tipo === 'processo') onNavigate('processos');
    if (item.tipo === 'tarefa') onNavigate('tarefas-escritorio', { tarefaId: item.origemId });
  };

  return <div className="space-y-5">
      {!embedded && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Central de Trabalho</h2>
              <PageHelp title="Central de Trabalho" description="Reúne em uma única agenda tudo o que exige atenção do escritório, sem substituir os módulos de origem." items={["Obrigações aparecem pela data de vencimento.", "Processos aparecem pela próxima etapa pendente.", "Tarefas pontuais aparecem pelo prazo definido pela equipe."]} />
            </div>
            <p className="mt-0.5 text-[13px] text-slate-500">Obrigações, próximas etapas de processos e tarefas em uma única agenda.</p>
          </div>
          <button onClick={() => onNavigate('tarefas-escritorio')} className="m3-btn-filled"><ListChecks size={15} /> Nova tarefa</button>
        </div>
      )}

      {/* Faixa Unificada de KPIs M3 */}
      <div className="m3-kpi-strip">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
          {[
            { label: 'Para hoje', value: resumo.hoje, sub: 'Vencem hoje', cor: 'text-[var(--m3-primary)]' },
            { label: 'Atrasados', value: resumo.atrasados, sub: 'Prioridade imediata', cor: resumo.atrasados > 0 ? 'text-[var(--m3-error)]' : 'text-[var(--m3-on-surface)]' },
            { label: 'Próximos 7 dias', value: resumo.proximos, sub: 'Planejamento semanal', cor: 'text-[var(--m3-warning)]' },
            { label: 'Sem prazo', value: resumo.semPrazo, sub: 'Aguardando data', cor: 'text-[var(--m3-on-surface)]' },
          ].map(card => (
            <div key={card.label} className="p-5">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${card.cor}`}>{card.value}</p>
              <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Filtros em Pílula M3 */}
      <div className="m3-card p-4">
        <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center">
          <div className="relative min-w-0">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--m3-on-surface-variant)]" />
            <input value={busca} onChange={event => setBusca(event.target.value)} placeholder="Buscar por atividade, cliente ou responsável..." className="m3-input-pill w-full py-2 pl-10 pr-4 text-[13px]" />
          </div>
          <div className="relative">
            <select
              value={clienteId}
              onChange={event => setClienteId(event.target.value)}
              className="w-full lg:w-auto max-w-[230px] appearance-none rounded-full border border-transparent bg-[#F0F4F9] hover:bg-[var(--m3-surface-container)] pl-4 pr-9 py-2 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)] transition-colors cursor-pointer truncate"
            >
              <option value="">Todos os clientes</option>
              {clientes.filter(item => item.status !== 'inativo').sort((a, b) => a.nome_empresa.localeCompare(b.nome_empresa)).map(item => <option key={item.id} value={item.id}>{item.nome_empresa}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--m3-on-surface-variant)]" />
          </div>
          <div className="relative">
            <select
              value={responsavelId}
              onChange={event => setResponsavelId(event.target.value)}
              className="w-full lg:w-auto max-w-[220px] appearance-none rounded-full border border-transparent bg-[#F0F4F9] hover:bg-[var(--m3-surface-container)] pl-4 pr-9 py-2 text-xs font-medium text-[var(--m3-on-surface)] outline-none focus:bg-white focus:border-[var(--m3-primary)] transition-colors cursor-pointer truncate"
            >
              <option value="">Todos os responsáveis</option>
              {responsaveis.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--m3-on-surface-variant)]" />
          </div>
          <button onClick={() => setMinhaFila(value => !value)} className={`m3-pill h-9 px-4 whitespace-nowrap ${minhaFila ? 'm3-pill-active' : ''}`}>
            <UserRound size={14} /> Minha fila
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#eef2f6] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--m3-on-surface-variant)] mr-1">
              <Filter size={13} />
              Tipo:
            </span>
            {(['todos', 'obrigacao', 'processo', 'tarefa'] as const).map(value => (
              <button key={value} onClick={() => setTipo(value)} className={`m3-pill ${tipo === value ? 'm3-pill-active' : ''}`}>
                {value === 'todos' ? 'Todos' : tipoConfig[value].label}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] transition-colors select-none">
            <input type="checkbox" checked={mostrarConcluidos} onChange={event => setMostrarConcluidos(event.target.checked)} className="h-3.5 w-3.5 rounded accent-[var(--m3-primary)] cursor-pointer" />
            Mostrar concluídos
          </label>
        </div>
      </div>

      {loading ? <div className="flex min-h-72 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--m3-primary)] border-t-transparent" /></div> : <div className="grid gap-5 xl:grid-cols-[minmax(540px,1fr)_minmax(340px,0.75fr)]">
        <StandardMonthCalendar
          year={ano}
          month={mes}
          onMonthChange={(nextYear, nextMonth) => { setAno(nextYear); setMes(nextMonth); setDiaSelecionado(null); }}
          onDayClick={date => setDiaSelecionado(Number(date.slice(-2)))}
          selectedDate={dataSelecionada || null}
          subtitle="Clique em um dia para ver a fila"
          getIndicators={date => {
            const items = porDia.get(Number(date.slice(-2))) || [];
            return (['obrigacao', 'processo', 'tarefa'] as TipoItem[]).map(type => {
              const count = items.filter(item => item.tipo === type).length;
              return { id: type, label: `${count} ${tipoConfig[type].label.toLowerCase()}(s)`, color: tipoConfig[type].ponto, count };
            }).filter(item => item.count > 0);
          }}
          legend={(Object.entries(tipoConfig) as [TipoItem, typeof tipoConfig[TipoItem]][]).map(([id, config]) => ({ id, label: config.label, color: config.ponto }))}
        />

        <div className="m3-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Agenda do dia</p>
              <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">{diaSelecionado ? `${String(diaSelecionado).padStart(2, '0')} de ${meses[mes]}` : 'Selecione uma data'}</h3>
            </div>
            <span className="rounded-full bg-[var(--m3-surface-low)] px-3 py-1 text-xs font-semibold text-slate-600 tabular-nums">{itensDia.length} itens</span>
          </div>
          <div className="max-h-[580px] space-y-2.5 overflow-y-auto pr-1 custom-scrollbar">
            {itensDia.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--m3-outline-variant)] bg-[var(--m3-surface)] py-14 text-center">
                <CalendarDays size={22} className="mx-auto text-slate-300" />
                <p className="mt-2.5 text-xs font-semibold text-slate-600">Nenhum item nesta data</p>
                <p className="mt-1 text-xs text-slate-400">Use os filtros ou escolha outro dia.</p>
              </div>
            ) : itensDia.map(item => <ItemCard key={item.id} item={item} onOpen={() => abrirItem(item)} />)}
          </div>
        </div>
      </div>}

      {!loading && semPrazo.length > 0 && (
        <div className="m3-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Sem prazo definido</h3>
              <p className="text-xs text-slate-500">Itens que precisam receber uma data para entrar no calendário.</p>
            </div>
            <span className="rounded-full bg-[var(--m3-surface-low)] px-3 py-1 text-xs font-semibold text-slate-600 tabular-nums">{semPrazo.length}</span>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">{semPrazo.slice(0, 8).map(item => <ItemCard key={item.id} item={item} onOpen={() => abrirItem(item)} />)}</div>
          {semPrazo.length > 8 && <p className="mt-3 text-center text-xs font-medium text-slate-400">Exibindo 8 de {semPrazo.length} itens sem prazo.</p>}
        </div>
      )}
  </div>;
}

function ItemCard({ item, onOpen }: { item: ItemCentral; onOpen: () => void }) {
  const tipo = tipoConfig[item.tipo];
  const status = statusConfig[item.status];
  const Icon = item.tipo === 'obrigacao' ? CalendarClock : item.tipo === 'processo' ? Layers3 : ListChecks;
  return (
    <button onClick={onOpen} className="group w-full rounded-2xl border border-[var(--m3-outline-variant)] bg-white p-3.5 text-left transition-colors hover:bg-[var(--m3-surface-low)]/70">
      <div className="flex items-start gap-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tipo.fundo} ${tipo.cor}`}><Icon size={17} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tipo.fundo} ${tipo.cor}`}>{tipo.label}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${status.classe}`}>{status.label}</span>
          </div>
          <p className="mt-1.5 truncate text-[13.5px] font-semibold text-[var(--m3-on-surface)] group-hover:text-[var(--m3-primary)]">{item.titulo}</p>
          {item.subtitulo && <p className="mt-0.5 truncate text-xs text-slate-500">{item.subtitulo}</p>}
          <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] text-slate-500 tabular-nums">
            {item.clienteNome && <span className="flex items-center gap-1"><UsersRound size={12} />{item.clienteNome}</span>}
            <span className="flex items-center gap-1"><CalendarDays size={12} />{formatarData(item.data)}</span>
            {item.responsavelNome && <span className="flex items-center gap-1"><UserRound size={12} />{item.responsavelNome}</span>}
          </div>
        </div>
        <ArrowRight size={15} className="mt-1 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[var(--m3-primary)]" />
      </div>
    </button>
  );
}
