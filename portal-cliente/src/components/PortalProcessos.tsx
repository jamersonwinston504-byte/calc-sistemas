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
  if (processo.status === 'concluido' || progress(processo) === 100) {
    return { label: 'Entregue', cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]', urgent: false };
  }
  if (processo.status === 'suspenso') {
    return { label: 'Pausado', cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]', urgent: true };
  }
  const deadline = timestampToDate(processo.dataEntregaEstimada);
  if (!deadline) return null;
  deadline.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((deadline.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { label: `Previsão vencida há ${Math.abs(days)} dia${Math.abs(days) === 1 ? '' : 's'}`, cls: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]', urgent: true };
  if (days === 0) return { label: 'Previsão para hoje', cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]', urgent: false };
  if (days <= 7) return { label: `Previsão em ${days} dia${days === 1 ? '' : 's'}`, cls: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]', urgent: false };
  return { label: `Previsão: ${formatDate(processo.dataEntregaEstimada)}`, cls: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]', urgent: false };
}

export default function PortalProcessos({ processos, onContact }: Props) {
  const [filtro, setFiltro] = useState<Filtro>('ativos');
  const [busca, setBusca] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const ativos = processos.filter(item => item.status !== 'concluido' && progress(item) < 100);
  const concluidos = processos.filter(item => item.status === 'concluido' || progress(item) === 100);
  const precisamAtencao = ativos.filter(item => item.status === 'suspenso' || deadlineState(item)?.urgent).length;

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
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Processos</h2>
        <button onClick={onContact} className="m3-btn-outlined h-10 px-4 text-xs w-fit">
          <MessageCircle size={15} className="text-[var(--m3-primary)]" /> Falar com o contador
        </button>
      </div>

      {/* Faixa Unificada de KPIs M3 */}
      <div className="m3-kpi-strip">
        <div className="grid grid-cols-3 divide-x divide-[#eef2f6]">
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-[#747775]">Em andamento</p>
            <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[var(--m3-primary)] tabular-nums">{ativos.length}</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-[#747775]">Concluídos</p>
            <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[var(--m3-success)] tabular-nums">{concluidos.length}</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-[#747775]">Atenção</p>
            <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${precisamAtencao ? 'text-[var(--m3-warning)]' : 'text-[var(--m3-on-surface)]'}`}>
              {precisamAtencao}
            </p>
          </div>
        </div>
      </div>

      {/* Lista e Filtros */}
      <div className="m3-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#eef2f6] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-surface-low)] p-1 self-start">
            <button
              type="button"
              onClick={() => setFiltro('ativos')}
              className={`rounded-full px-4 py-1.5 text-xs transition-all tabular-nums ${
                filtro === 'ativos'
                  ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-[var(--m3-on-surface-variant)] font-medium hover:text-[var(--m3-on-surface)]'
              }`}
            >
              Em andamento ({ativos.length})
            </button>
            <button
              type="button"
              onClick={() => setFiltro('concluidos')}
              className={`rounded-full px-4 py-1.5 text-xs transition-all tabular-nums ${
                filtro === 'concluidos'
                  ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-[var(--m3-on-surface-variant)] font-medium hover:text-[var(--m3-on-surface)]'
              }`}
            >
              Concluídos ({concluidos.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
            <input
              value={busca}
              onChange={event => setBusca(event.target.value)}
              placeholder="Buscar processo..."
              className="m3-input-pill w-full pl-10 pr-4"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
              <Briefcase size={22} />
            </div>
            <p className="mt-3.5 text-sm font-semibold text-[var(--m3-on-surface)]">
              {busca ? 'Nenhum processo encontrado' : filtro === 'ativos' ? 'Nenhum processo em andamento' : 'Nenhum processo concluído'}
            </p>
            <p className="mt-1 text-xs text-[#747775]">
              {busca ? 'Tente buscar por outro nome ou categoria.' : 'Quando houver novidades, elas aparecerão aqui.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#f1f5f9]">
            {filtered.map(processo => {
              const steps = orderedSteps(processo);
              const percentage = progress(processo);
              const currentIndex = steps.findIndex(step => !step.concluido);
              const currentStep = currentIndex >= 0 ? steps[currentIndex] : steps[steps.length - 1];
              const deadline = deadlineState(processo);
              const expanded = expandedId === processo.id;
              const suspended = processo.status === 'suspenso';
              return (
                <div key={processo.id} className="p-5 sm:px-6">
                  <button type="button" onClick={() => setExpandedId(expanded ? null : processo.id)} className="w-full text-left">
                    <div className="flex items-start gap-3.5">
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        percentage === 100
                          ? 'bg-[var(--m3-success-container)] text-[var(--m3-success)]'
                          : suspended
                            ? 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]'
                            : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                      }`}>
                        {percentage === 100 ? <CheckCircle2 size={20} /> : suspended ? <PauseCircle size={20} /> : <Briefcase size={19} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">{processo.titulo}</h4>
                              {processo.categoria && (
                                <span className="rounded-full bg-[var(--m3-surface-low)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--m3-on-surface-variant)]">
                                  {processo.categoria}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#747775]">
                              {percentage === 100
                                ? 'Todas as etapas foram concluídas'
                                : currentStep
                                  ? `Etapa atual: ${currentStep.titulo}`
                                  : 'Aguardando definição das etapas'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {deadline && (
                              <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums ${deadline.cls}`}>
                                {deadline.label}
                              </span>
                            )}
                            {expanded ? <ChevronUp size={17} className="text-[#747775]" /> : <ChevronDown size={17} className="text-[#747775]" />}
                          </div>
                        </div>
                        <div className="mt-3.5 flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--m3-surface-low)]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                percentage === 100 ? 'bg-[var(--m3-success)]' : suspended ? 'bg-[#E37400]' : 'bg-[var(--m3-primary)]'
                              }`}
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <span className="w-10 text-right text-xs font-semibold text-[var(--m3-on-surface-variant)] tabular-nums">
                            {percentage}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>

                  {expanded && (
                    <div className="ml-0 mt-5 border-t border-[#eef2f6] pt-5 sm:ml-14">
                      {/* Faixa de metadados limpa sem caixotes */}
                      <div className="rounded-2xl bg-[var(--m3-surface)] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
                        <div className="px-4 py-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#747775]"><CalendarDays size={13} /> Início</p>
                          <p className="mt-1 text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums">{formatDate(processo.dataInicio || processo.createdAt)}</p>
                        </div>
                        <div className="px-4 py-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#747775]"><Clock3 size={13} /> Previsão</p>
                          <p className="mt-1 text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums">{formatDate(processo.dataEntregaEstimada)}</p>
                        </div>
                        <div className="px-4 py-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#747775]"><Check size={13} /> Etapas</p>
                          <p className="mt-1 text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums">{steps.filter(step => step.concluido).length} de {steps.length} concluídas</p>
                        </div>
                      </div>

                      <div className="mt-5">
                        <p className="mb-3.5 text-xs font-semibold text-[var(--m3-on-surface)]">Linha do tempo</p>
                        {steps.length === 0 ? (
                          <p className="rounded-2xl bg-[var(--m3-surface)] px-4 py-3 text-xs text-[#747775]">
                            O escritório ainda está organizando as etapas deste processo.
                          </p>
                        ) : (
                          <div className="space-y-0">
                            {steps.map((step, index) => {
                              const isCurrent = !step.concluido && index === currentIndex;
                              return (
                                <div key={step.id || `${processo.id}-${index}`} className="relative flex gap-3 pb-4 last:pb-0">
                                  {index < steps.length - 1 && (
                                    <div className={`absolute left-[11px] top-6 h-[calc(100%-8px)] w-0.5 ${step.concluido ? 'bg-[var(--m3-success-container)]' : 'bg-[#eef2f6]'}`} />
                                  )}
                                  <div className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                                    step.concluido
                                      ? 'border-[var(--m3-success)] bg-[var(--m3-success)] text-white'
                                      : isCurrent
                                        ? 'border-[var(--m3-primary)] bg-white text-[var(--m3-primary)]'
                                        : 'border-[#dfe5ee] bg-white text-[#9aa0a6]'
                                  }`}>
                                    {step.concluido ? <Check size={12} /> : isCurrent ? <div className="h-2 w-2 rounded-full bg-[var(--m3-primary)]" /> : <div className="h-1.5 w-1.5 rounded-full bg-[#c4c7c5]" />}
                                  </div>
                                  <div className="min-w-0 pt-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className={`text-xs font-semibold ${step.concluido ? 'text-[var(--m3-on-surface)]' : isCurrent ? 'text-[var(--m3-primary)]' : 'text-[#747775]'}`}>
                                        {step.titulo}
                                      </p>
                                      {isCurrent && (
                                        <span className="rounded-full bg-[var(--m3-primary-container)] px-2 py-0.5 text-[10px] font-semibold text-[var(--m3-on-primary-container)]">
                                          Em andamento
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-[#747775] tabular-nums">
                                      {step.concluido
                                        ? `Concluída${step.concluidoEm ? ` em ${formatDate(step.concluidoEm)}` : ''}`
                                        : step.dataLimite || step.dataPrevista
                                          ? `Previsão: ${formatDate(step.dataLimite || step.dataPrevista)}`
                                          : 'Aguardando etapa anterior'}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {processo.parecerRelatorio && percentage === 100 && (
                        <div className="mt-5 rounded-2xl bg-[var(--m3-success-container)] p-4">
                          <p className="text-xs font-semibold text-[var(--m3-success)]">Relatório de conclusão</p>
                          <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[var(--m3-on-surface)]">{processo.parecerRelatorio}</p>
                        </div>
                      )}

                      {suspended && (
                        <div className="mt-5 flex gap-2.5 rounded-2xl bg-[var(--m3-warning-container)] p-3.5 text-xs text-[#7A4100]">
                          <AlertTriangle size={16} className="shrink-0" />
                          <span>Este processo está temporariamente pausado. Fale com o contador para mais informações.</span>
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
