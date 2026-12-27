import {
  AlertTriangle, ArrowUpRight, Briefcase, CalendarClock, CheckCircle2,
  Clock3, Download, FileText, MessageCircle, ShieldCheck,
} from 'lucide-react';
import type { Processo, TributoCalendario } from '../types';
import { formatCompetenciaBR, formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';
import { obrigacaoFoiFinalizada } from '../utils/obrigacaoStatus';

interface PortalOverviewProps {
  tributos: any[];
  documentos: any[];
  processos: Processo[];
  nomeEmpresa?: string;
  nomeEscritorio?: string;
  onOpenTributo: (tributo: TributoCalendario) => void;
  onOpenTab: (tab: 'obrigacoes' | 'processos' | 'documentos') => void;
  onOpenContador: () => void;
}

function diasParaVencer(data?: string): number | null {
  if (!data) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const vencimento = new Date(`${data}T00:00:00`);
  if (Number.isNaN(vencimento.getTime())) return null;
  return Math.round((vencimento.getTime() - hoje.getTime()) / 86400000);
}

function progressoProcesso(processo: Processo): number {
  if (!processo.etapas?.length) return 0;
  const concluidas = processo.etapas.filter(etapa => etapa.concluido).length;
  return Math.round((concluidas / processo.etapas.length) * 100);
}

export default function PortalOverview({
  tributos,
  documentos,
  processos,
  nomeEmpresa,
  nomeEscritorio,
  onOpenTributo,
  onOpenTab,
  onOpenContador,
}: PortalOverviewProps) {
  const naoPagos = tributos.filter(t => !obrigacaoFoiFinalizada(t));
  const vencidos = naoPagos.filter(t => {
    const dias = diasParaVencer(t.dataVencimento);
    return dias != null && dias < 0;
  });
  const proximos = naoPagos.filter(t => {
    const dias = diasParaVencer(t.dataVencimento);
    return dias != null && dias >= 0 && dias <= 7;
  });
  const aguardandoCliente = naoPagos.filter(t => t.status === 'aguardando_cliente' || t.aguardandoCliente);
  const documentosDisponiveis = documentos.length + tributos.filter(t => Boolean(t.linkDocumento)).length;
  const processosAtivos = processos.filter(p => p.status !== 'concluido' && progressoProcesso(p) < 100);

  const itensAtencao = Array.from(new Map(
    [...aguardandoCliente, ...vencidos, ...proximos]
      .sort((a, b) => (a.dataVencimento || '9999').localeCompare(b.dataVencimento || '9999'))
      .map(item => [item.id, item]),
  ).values()).slice(0, 5);

  const ultimosDocumentos = documentos.slice(0, 4);

  const kpis = [
    {
      label: 'Vencidas',
      value: vencidos.length,
      helper: 'Precisam de atenção',
      color: vencidos.length > 0 ? 'text-[var(--m3-error)]' : 'text-[var(--m3-on-surface)]',
      icon: AlertTriangle,
      iconTone: vencidos.length > 0 ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]' : 'bg-[var(--m3-surface-low)] text-[#747775]',
    },
    {
      label: 'Próximos 7 dias',
      value: proximos.length,
      helper: 'Vencimentos próximos',
      color: proximos.length > 0 ? 'text-[var(--m3-warning)]' : 'text-[var(--m3-on-surface)]',
      icon: CalendarClock,
      iconTone: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]',
    },
    {
      label: 'Documentos',
      value: documentosDisponiveis,
      helper: 'Disponíveis no portal',
      color: 'text-[var(--m3-primary)]',
      icon: FileText,
      iconTone: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]',
    },
    {
      label: 'Processos ativos',
      value: processosAtivos.length,
      helper: 'Em acompanhamento',
      color: 'text-[var(--m3-success)]',
      icon: Briefcase,
      iconTone: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Cabeçalho limpo */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">
            Olá, {nomeEmpresa || 'cliente'}
          </h2>
        </div>
        <button
          onClick={onOpenContador}
          className="m3-btn-outlined h-10 px-4 text-xs w-fit"
        >
          <MessageCircle size={15} className="text-[var(--m3-primary)]" />
          Falar com {nomeEscritorio || 'o contador'}
        </button>
      </div>

      {/* Faixa Unificada de KPIs M3 */}
      <section className="m3-kpi-strip">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
          {kpis.map(kpi => (
            <div key={kpi.label} className="p-5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#747775]">{kpi.label}</p>
                <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </p>
                <p className="mt-1 text-xs text-[#747775]">{kpi.helper}</p>
              </div>
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${kpi.iconTone}`}>
                <kpi.icon size={17} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Grid Principal: Pendências + Documentos Recentes */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.75fr)]">
        <section className="m3-card overflow-hidden">
          <div className="flex items-center justify-between gap-4 border-b border-[#eef2f6] px-5 py-4 sm:px-6">
            <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">O que precisa da sua atenção</h3>
            <button onClick={() => onOpenTab('obrigacoes')} className="text-xs font-semibold text-[var(--m3-primary)] hover:underline">
              Ver agenda
            </button>
          </div>

          {itensAtencao.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--m3-success-container)] text-[var(--m3-success)]">
                <ShieldCheck size={22} />
              </div>
              <p className="mt-3.5 text-sm font-semibold text-[var(--m3-on-surface)]">Tudo em dia por aqui</p>
              <p className="mt-1 text-xs text-[#747775]">Nenhuma pendência ou vencimento nos próximos sete dias.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#f1f5f9]">
              {itensAtencao.map(item => {
                const dias = diasParaVencer(item.dataVencimento);
                const pendenteCliente = item.status === 'aguardando_cliente' || item.aguardandoCliente;
                const vencido = dias != null && dias < 0;
                const status = pendenteCliente
                  ? 'Aguardando você'
                  : vencido
                    ? 'Vencida'
                    : dias === 0
                      ? 'Vence hoje'
                      : `Vence em ${dias} dia${dias === 1 ? '' : 's'}`;
                return (
                  <button
                    key={item.id}
                    onClick={() => onOpenTributo(item)}
                    className="flex w-full items-center gap-3.5 px-5 py-3.5 text-left transition-colors hover:bg-[var(--m3-surface)] sm:px-6 group"
                  >
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      vencido
                        ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]'
                        : pendenteCliente
                          ? 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]'
                          : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                    }`}>
                      {vencido ? <AlertTriangle size={17} /> : <Clock3 size={17} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--m3-on-surface)] group-hover:text-[var(--m3-primary)] transition-colors">
                        {formatTituloObrigacao(item.titulo)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#747775] tabular-nums">
                        {formatCompetenciaBR(item.competencia || item.mesCompetencia)} · venc. {formatDataBR(item.dataVencimento)}
                      </p>
                    </div>
                    <span className={`hidden rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap sm:inline-flex ${
                      vencido
                        ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]'
                        : pendenteCliente
                          ? 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]'
                          : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                    }`}>
                      {status}
                    </span>
                    <ArrowUpRight size={16} className="shrink-0 text-[#747775] group-hover:text-[var(--m3-primary)] transition-colors" />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="m3-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#eef2f6] px-5 py-4">
            <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Documentos recentes</h3>
            <button onClick={() => onOpenTab('documentos')} className="text-xs font-semibold text-[var(--m3-primary)] hover:underline">
              Ver todos
            </button>
          </div>
          {ultimosDocumentos.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[#747775]">
                <FileText size={22} />
              </div>
              <p className="mt-3 text-xs font-medium text-[#747775]">Nenhum documento compartilhado ainda.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#f1f5f9]">
              {ultimosDocumentos.map(documento => (
                <a
                  key={documento.id}
                  href={documento.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--m3-surface)] group"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] group-hover:bg-[var(--m3-primary-container)] group-hover:text-[var(--m3-on-primary-container)] transition-colors">
                    <FileText size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[var(--m3-on-surface)]">{documento.nome || 'Documento'}</p>
                    <p className="mt-0.5 truncate text-xs text-[#747775]">{documento.category || documento.categoria || 'Outros'}</p>
                  </div>
                  <Download size={16} className="text-[#747775] group-hover:text-[var(--m3-primary)] shrink-0 transition-colors" />
                </a>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Processos em andamento */}
      {processosAtivos.length > 0 && (
        <section className="m3-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Processos em andamento</h3>
            <button onClick={() => onOpenTab('processos')} className="text-xs font-semibold text-[var(--m3-primary)] hover:underline">
              Ver processos
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {processosAtivos.slice(0, 2).map(processo => {
              const progresso = progressoProcesso(processo);
              return (
                <button
                  key={processo.id}
                  onClick={() => onOpenTab('processos')}
                  className="rounded-2xl bg-[var(--m3-surface)] p-4 text-left transition-colors hover:bg-[var(--m3-surface-low)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate text-sm font-semibold text-[var(--m3-on-surface)]">{processo.titulo}</p>
                    <span className="rounded-full bg-[var(--m3-primary-container)] px-2.5 py-0.5 text-xs font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                      {progresso}%
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#e2e8f0]">
                    <div className="h-full rounded-full bg-[var(--m3-primary)] transition-all" style={{ width: `${progresso}%` }} />
                  </div>
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[#747775] tabular-nums">
                    <CheckCircle2 size={13} className="text-[var(--m3-primary)]" />
                    {processo.etapas?.filter(e => e.concluido).length || 0} de {processo.etapas?.length || 0} etapas concluídas
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
