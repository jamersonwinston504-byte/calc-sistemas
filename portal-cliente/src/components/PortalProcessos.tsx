import { useMemo, useState } from 'react';
import {
  AlertTriangle, Briefcase, CalendarDays, Check, CheckCircle2, ChevronDown,
  ChevronUp, Clock3, MessageCircle, PauseCircle, Search,
} from 'lucide-react';
import type { Etapa, Processo } from '../types';

interface Props {
  processos: Processo[];
  onContact: () => void;
}

type Filtro = 'ativos' | 'concluidos';

function timestampToDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (typeof value.seconds === 'number') return new Date(value.seconds * 1000);
  const date = new Date(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value: any): string {
  const date = timestampToDate(value);
  return date ? date.toLocaleDateString('pt-BR') : 'Não informado';
}

function progress(processo: Processo): number {
  if (processo.status === 'concluido') return 100;
  const total = processo.etapas?.length || 0;
  if (!total) return 0;
  return Math.round((processo.etapas.filter(etapa => etapa.concluido).length / total) * 100);
}

function orderedSteps(processo: Processo): Etapa[] {
  return [...(processo.etapas || [])].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
}

function deadlineState(processo: Processo) {
  if (processo.status === 'concluido' || progress(processo) === 100) return { label: 'Entregue', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  if (processo.status === 'suspenso') return { label: 'Pausado', cls: 'text-amber-700 bg-amber-50 border-amber-200' };
  const deadline = timestampToDate(processo.dataEntregaEstimada);
  if (!deadline) return null;
  deadline.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((deadline.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { label: `Previsão vencida há ${Math.abs(days)} dia${Math.abs(days) === 1 ? '' : 's'}`, cls: 'text-rose-700 bg-rose-50 border-rose-200' };
  if (days === 0) return { label: 'Previsão para hoje', cls: 'text-amber-700 bg-amber-50 border-amber-200' };
  if (days <= 7) return { label: `Previsão em ${days} dia${days === 1 ? '' : 's'}`, cls: 'text-blue-700 bg-blue-50 border-blue-200' };
  return { label: `Previsão: ${formatDate(processo.dataEntregaEstimada)}`, cls: 'text-slate-600 bg-slate-50 border-slate-200' };
}

export default function PortalProcessos({ processos, onContact }: Props) {
  const [filtro, setFiltro] = useState<Filtro>('ativos');
  const [busca, setBusca] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const ativos = processos.filter(item => item.status !== 'concluido' && progress(item) < 100);
  const concluidos = processos.filter(item => item.status === 'concluido' || progress(item) === 100);
  const precisamAtencao = ativos.filter(item => item.status === 'suspenso' || deadlineState(item)?.cls.includes('rose')).length;

  const filtered = useMemo(() => {
    const base = filtro === 'ativos' ? ativos : concluidos;
    const term = busca.trim().toLocaleLowerCase('pt-BR');
    return base
      .filter(item => !term || `${item.titulo} ${item.categoria || ''}`.toLocaleLowerCase('pt-BR').includes(term))
      .sort((a, b) => {
        const aDate = timestampToDate(a.dataEntregaEstimada)?.getTime() || Number.MAX_SAFE_INTEGER;
        const bDate = timestampToDate(b.dataEntregaEstimada)?.getTime() || Number.MAX_SAFE_INTEGER;
        return aDate - bDate;
      });
  }, [ativos, concluidos, filtro, busca]);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-bold text-blue-600">ACOMPANHAMENTO</p>
            <h3 className="mt-1 text-xl font-bold text-slate-900">Seus processos</h3>
            <p className="mt-1 text-sm text-slate-500">Veja em qual etapa cada serviço está e a previsão informada pelo escritório.</p>
          </div>
          <button onClick={onContact} className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700">
            <MessageCircle size={15} /> Falar com o contador
          </button>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 sm:p-4">
            <p className="text-[10px] font-bold text-blue-600 sm:text-xs">Em andamento</p>
            <p className="mt-1 text-xl font-bold text-blue-900 sm:text-2xl">{ativos.length}</p>
          </div>
          <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3 sm:p-4">
            <p className="text-[10px] font-bold text-emerald-600 sm:text-xs">Concluídos</p>
            <p className="mt-1 text-xl font-bold text-emerald-900 sm:text-2xl">{concluidos.length}</p>
          </div>
          <div className={`rounded-lg border p-3 sm:p-4 ${precisamAtencao ? 'border-amber-100 bg-amber-50' : 'border-slate-100 bg-slate-50'}`}>
            <p className={`text-[10px] font-bold sm:text-xs ${precisamAtencao ? 'text-amber-600' : 'text-slate-500'}`}>Atenção</p>
            <p className={`mt-1 text-xl font-bold sm:text-2xl ${precisamAtencao ? 'text-amber-900' : 'text-slate-700'}`}>{precisamAtencao}</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex rounded-lg bg-slate-100 p-1">
            <button onClick={() => setFiltro('ativos')} className={`rounded-md px-4 py-2 text-xs font-bold transition ${filtro === 'ativos' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}>Em andamento ({ativos.length})</button>
            <button onClick={() => setFiltro('concluidos')} className={`rounded-md px-4 py-2 text-xs font-bold transition ${filtro === 'concluidos' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}>Concluídos ({concluidos.length})</button>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={busca} onChange={event => setBusca(event.target.value)} placeholder="Buscar processo..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-blue-400 focus:bg-white" />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-500"><Briefcase size={25} /></div>
            <p className="mt-4 font-bold text-slate-800">{busca ? 'Nenhum processo encontrado' : filtro === 'ativos' ? 'Nenhum processo em andamento' : 'Nenhum processo concluído'}</p>
            <p className="mt-1 text-sm text-slate-500">{busca ? 'Tente buscar por outro nome ou categoria.' : 'Quando houver novidades, elas aparecerão aqui.'}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map(processo => {
              const steps = orderedSteps(processo);
              const percentage = progress(processo);
              const currentIndex = steps.findIndex(step => !step.concluido);
              const currentStep = currentIndex >= 0 ? steps[currentIndex] : steps[steps.length - 1];
              const deadline = deadlineState(processo);
              const expanded = expandedId === processo.id;
              const suspended = processo.status === 'suspenso';
              return (
                <div key={processo.id} className="p-5 sm:p-6">
                  <button onClick={() => setExpandedId(expanded ? null : processo.id)} className="w-full text-left">
                    <div className="flex items-start gap-4">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${percentage === 100 ? 'bg-emerald-50 text-emerald-600' : suspended ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'}`}>
                        {percentage === 100 ? <CheckCircle2 size={22} /> : suspended ? <PauseCircle size={22} /> : <Briefcase size={21} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-bold text-slate-900">{processo.titulo}</h4>
                              {processo.categoria && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">{processo.categoria}</span>}
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-500">
                              {percentage === 100 ? 'Todas as etapas foram concluídas' : currentStep ? `Etapa atual: ${currentStep.titulo}` : 'Aguardando definição das etapas'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {deadline && <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${deadline.cls}`}>{deadline.label}</span>}
                            {expanded ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                          </div>
                        </div>
                        <div className="mt-4 flex items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full transition-all ${percentage === 100 ? 'bg-emerald-500' : suspended ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${percentage}%` }} /></div>
                          <span className="w-10 text-right text-xs font-bold text-slate-600">{percentage}%</span>
                        </div>
                      </div>
                    </div>
                  </button>

                  {expanded && (
                    <div className="ml-0 mt-6 border-t border-slate-100 pt-5 sm:ml-15">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-lg bg-slate-50 p-3"><p className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400"><CalendarDays size={13} /> INÍCIO</p><p className="mt-1 text-xs font-bold text-slate-700">{formatDate(processo.dataInicio || processo.createdAt)}</p></div>
                        <div className="rounded-lg bg-slate-50 p-3"><p className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400"><Clock3 size={13} /> PREVISÃO</p><p className="mt-1 text-xs font-bold text-slate-700">{formatDate(processo.dataEntregaEstimada)}</p></div>
                        <div className="rounded-lg bg-slate-50 p-3"><p className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400"><Check size={13} /> ETAPAS</p><p className="mt-1 text-xs font-bold text-slate-700">{steps.filter(step => step.concluido).length} de {steps.length} concluídas</p></div>
                      </div>

                      <div className="mt-6">
                        <p className="mb-4 text-xs font-bold text-slate-700">Linha do tempo</p>
                        {steps.length === 0 ? (
                          <p className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-500">O escritório ainda está organizando as etapas deste processo.</p>
                        ) : (
                          <div className="space-y-0">
                            {steps.map((step, index) => {
                              const isCurrent = !step.concluido && index === currentIndex;
                              return (
                                <div key={step.id || `${processo.id}-${index}`} className="relative flex gap-3 pb-5 last:pb-0">
                                  {index < steps.length - 1 && <div className={`absolute left-[11px] top-6 h-[calc(100%-8px)] w-0.5 ${step.concluido ? 'bg-emerald-200' : 'bg-slate-100'}`} />}
                                  <div className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${step.concluido ? 'border-emerald-500 bg-emerald-500 text-white' : isCurrent ? 'border-blue-600 bg-white text-blue-600' : 'border-slate-200 bg-white text-slate-300'}`}>
                                    {step.concluido ? <Check size={12} /> : isCurrent ? <div className="h-2 w-2 rounded-full bg-blue-600" /> : <div className="h-1.5 w-1.5 rounded-full bg-slate-300" />}
                                  </div>
                                  <div className="min-w-0 pt-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className={`text-xs font-bold ${step.concluido ? 'text-slate-700' : isCurrent ? 'text-blue-700' : 'text-slate-400'}`}>{step.titulo}</p>
                                      {isCurrent && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[9px] font-bold text-blue-600">Em andamento</span>}
                                    </div>
                                    <p className="mt-1 text-[10px] font-medium text-slate-400">
                                      {step.concluido ? `Concluída${step.concluidoEm ? ` em ${formatDate(step.concluidoEm)}` : ''}` : step.dataLimite || step.dataPrevista ? `Previsão: ${formatDate(step.dataLimite || step.dataPrevista)}` : 'Aguardando etapa anterior'}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {processo.parecerRelatorio && percentage === 100 && (
                        <div className="mt-5 rounded-lg border border-emerald-100 bg-emerald-50 p-4">
                          <p className="text-[10px] font-bold text-emerald-700">RELATÓRIO DE CONCLUSÃO</p>
                          <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-emerald-900">{processo.parecerRelatorio}</p>
                        </div>
                      )}

                      {suspended && (
                        <div className="mt-5 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                          <AlertTriangle size={16} className="shrink-0" /> Este processo está temporariamente pausado. Fale com o contador para mais informações.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
