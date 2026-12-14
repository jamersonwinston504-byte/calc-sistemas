import {
  AlertTriangle, ArrowUpRight, Briefcase, CalendarClock, CheckCircle2,
  Clock3, Download, FileText, MessageCircle, ShieldCheck,
} from 'lucide-react';
import type { Processo, TributoCalendario } from '../types';
import { formatCompetenciaBR, formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';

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
  const naoPagos = tributos.filter(t => !t.pagoPeloCliente && t.status !== 'pago');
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

  const cards = [
    {
      label: 'Vencidas', value: vencidos.length, helper: 'Precisam de atenção',
      icon: AlertTriangle, color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100',
    },
    {
      label: 'Próximos 7 dias', value: proximos.length, helper: 'Vencimentos próximos',
      icon: CalendarClock, color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-100',
    },
    {
      label: 'Documentos', value: documentosDisponiveis, helper: 'Disponíveis no portal',
      icon: FileText, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100',
    },
    {
      label: 'Processos ativos', value: processosAtivos.length, helper: 'Em acompanhamento',
      icon: Briefcase, color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-100',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-900/10">
        <div className="grid gap-6 px-6 py-7 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <p className="text-sm font-semibold text-blue-100">Visão geral</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Olá, {nomeEmpresa || 'bem-vindo ao seu portal'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Acompanhe o que vence, encontre seus documentos e veja o andamento dos serviços em um só lugar.
            </p>
          </div>
          <button
            onClick={onOpenContador}
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20"
          >
            <MessageCircle size={18} /> Falar com {nomeEscritorio || 'o contador'}
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(card => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-500">{card.label}</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{card.value}</p>
                <p className="mt-1 text-xs font-medium text-slate-400">{card.helper}</p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl border ${card.bg} ${card.border} ${card.color}`}>
                <card.icon size={21} />
              </div>
            </div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.25fr_.75fr]">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
            <div>
              <h3 className="text-base font-bold text-slate-900">O que precisa da sua atenção</h3>
              <p className="mt-1 text-sm text-slate-500">Pendências e vencimentos mais próximos</p>
            </div>
            <button onClick={() => onOpenTab('obrigacoes')} className="text-sm font-bold text-blue-600 hover:text-blue-700">
              Ver agenda
            </button>
          </div>

          {itensAtencao.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <ShieldCheck size={24} />
              </div>
              <p className="mt-4 text-base font-bold text-slate-800">Tudo em dia por aqui</p>
              <p className="mt-1 text-sm text-slate-500">Nenhuma pendência ou vencimento nos próximos sete dias.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {itensAtencao.map(item => {
                const dias = diasParaVencer(item.dataVencimento);
                const pendenteCliente = item.status === 'aguardando_cliente' || item.aguardandoCliente;
                const vencido = dias != null && dias < 0;
                const status = pendenteCliente ? 'Aguardando você' : vencido ? 'Vencida' : dias === 0 ? 'Vence hoje' : `Vence em ${dias} dias`;
                return (
                  <button
                    key={item.id}
                    onClick={() => onOpenTributo(item)}
                    className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-slate-50 sm:px-6"
                  >
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${vencido ? 'bg-rose-50 text-rose-600' : pendenteCliente ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-600'}`}>
                      {vencido ? <AlertTriangle size={19} /> : <Clock3 size={19} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">{formatTituloObrigacao(item.titulo)}</p>
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {formatCompetenciaBR(item.competencia || item.mesCompetencia)} · venc. {formatDataBR(item.dataVencimento)}
                      </p>
                    </div>
                    <span className={`hidden rounded-full px-2.5 py-1 text-xs font-bold sm:inline-flex ${vencido ? 'bg-rose-50 text-rose-700' : pendenteCliente ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>
                      {status}
                    </span>
                    <ArrowUpRight size={17} className="shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5">
            <div>
              <h3 className="text-base font-bold text-slate-900">Documentos recentes</h3>
              <p className="mt-1 text-sm text-slate-500">Arquivos compartilhados</p>
            </div>
            <button onClick={() => onOpenTab('documentos')} className="text-sm font-bold text-blue-600 hover:text-blue-700">
              Ver todos
            </button>
          </div>
          {ultimosDocumentos.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <FileText size={30} className="mx-auto text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-500">Nenhum documento compartilhado ainda.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ultimosDocumentos.map(documento => (
                <a
                  key={documento.id}
                  href={documento.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 px-5 py-4 transition hover:bg-slate-50"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-800">{documento.nome || 'Documento'}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{documento.category || documento.categoria || 'Outros'}</p>
                  </div>
                  <Download size={17} className="text-slate-400" />
                </a>
              ))}
            </div>
          )}
        </section>
      </div>

      {processosAtivos.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Processos em andamento</h3>
              <p className="mt-1 text-sm text-slate-500">Acompanhe a evolução dos serviços contratados</p>
            </div>
            <button onClick={() => onOpenTab('processos')} className="text-sm font-bold text-blue-600 hover:text-blue-700">Ver processos</button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {processosAtivos.slice(0, 2).map(processo => {
              const progresso = progressoProcesso(processo);
              return (
                <button key={processo.id} onClick={() => onOpenTab('processos')} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-200 hover:bg-blue-50/30">
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate text-sm font-bold text-slate-800">{processo.titulo}</p>
                    <span className="text-sm font-bold text-blue-600">{progresso}%</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${progresso}%` }} />
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <CheckCircle2 size={14} /> {processo.etapas?.filter(e => e.concluido).length || 0} de {processo.etapas?.length || 0} etapas concluídas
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
