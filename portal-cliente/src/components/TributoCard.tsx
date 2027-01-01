import { useState } from 'react';
import { doc, updateDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import {
  CheckCircle2, Clock, AlertCircle, Check,
  Download, Eye, ShieldCheck, RefreshCw, Calendar, Send, Paperclip,
} from 'lucide-react';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { AnexoObrigacaoPortal, TributoCalendario } from '../types';
import UploadComprovante from './UploadComprovante';
import { formatCompetenciaBR, formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';
import {
  getDataCienciaCliente,
  isObrigacaoSemPagamento,
  labelDocumentoSemPagamento,
} from '../utils/obrigacaoStatus';
import { registrarCienciaDocumento } from '../utils/cienciaPortal';

interface TributoCardProps {
  tributo: TributoCalendario;
  compact?: boolean;
}

type SolicitacaoAtualizacao = NonNullable<TributoCalendario['solicitacaoAtualizacaoGuia']>;

function getHojeIsoLocal(): string {
  const agora = new Date();
  const y = agora.getFullYear();
  const m = String(agora.getMonth() + 1).padStart(2, '0');
  const d = String(agora.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isGuiaVencida(dataVencimento?: string): boolean {
  if (!dataVencimento || !/^\d{4}-\d{2}-\d{2}/.test(dataVencimento)) return false;
  return dataVencimento.slice(0, 10) < getHojeIsoLocal();
}

function formatarCienciaLabel(iso?: string | null): string | null {
  if (!iso || iso === 'confirmado') return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return `${dt.toLocaleDateString('pt-BR')} às ${dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function getSolicitacaoAtualizacaoAtiva(t: TributoCalendario): SolicitacaoAtualizacao | null {
  if (t.solicitacaoAtualizacaoGuia?.status === 'pendente') {
    return t.solicitacaoAtualizacaoGuia;
  }
  if (t.solicitacaoAtualizacaoGuia?.status === 'atendida') {
    return null;
  }

  // Fallback via histórico (garante funcionamento mesmo se regras estiverem em transição)
  const historico = Array.isArray(t.historico) ? t.historico : [];
  for (let i = historico.length - 1; i >= 0; i -= 1) {
    const ev = historico[i];
    if (ev?.tipo === 'reemissao_guia' || (typeof ev?.texto === 'string' && ev.texto.includes('Reemissão com multa/juros'))) {
      return null;
    }
    if (ev?.tipo === 'solicitacao_atualizacao_guia') {
      return {
        status: 'pendente',
        solicitadoEm: String(ev.data || ''),
        solicitadoPor: ev.autor ? String(ev.autor) : undefined,
        novaDataPagamento: ev.novaDataPagamento ? String(ev.novaDataPagamento) : undefined,
        observacao: ev.observacao ? String(ev.observacao) : undefined,
      };
    }
  }
  return null;
}

function resolverStatusVisual(
  t: TributoCalendario,
  semValorGuia: boolean,
  dataCiencia: string | null,
  vencida: boolean,
  solicitacaoAtiva: SolicitacaoAtualizacao | null,
) {
  if (semValorGuia) {
    if (dataCiencia) {
      return {
        label: 'Visualizado',
        cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]',
        icon: CheckCircle2,
      };
    }
    if (t.status === 'concluido') {
      return {
        label: 'Disponível',
        cls: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]',
        icon: CheckCircle2,
      };
    }
    if (t.status === 'aguardando_cliente' || t.aguardandoCliente) {
      return {
        label: 'Pendente com você',
        cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]',
        icon: AlertCircle,
      };
    }
    return {
      label: 'Em processamento',
      cls: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]',
      icon: Clock,
    };
  }

  if (t.pagoPeloCliente || t.status === 'pago') {
    return {
      label: 'Pagamento informado',
      cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]',
      icon: ShieldCheck,
    };
  }

  if (solicitacaoAtiva) {
    return {
      label: 'Atualização solicitada',
      cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]',
      icon: RefreshCw,
    };
  }

  if (vencida) {
    return {
      label: 'Vencida',
      cls: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]',
      icon: AlertCircle,
    };
  }

  if (t.status === 'concluido') {
    return {
      label: 'Disponível',
      cls: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]',
      icon: CheckCircle2,
    };
  }

  if (t.status === 'aguardando_cliente' || t.aguardandoCliente) {
    return {
      label: 'Pendente com você',
      cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]',
      icon: AlertCircle,
    };
  }

  return {
    label: 'Em processamento',
    cls: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]',
    icon: Clock,
  };
}

export default function TributoCard({ tributo, compact = false }: TributoCardProps) {
  const { activeClienteData } = useAuth();
  const isConcluido = tributo.status === 'concluido' || tributo.status === 'pago';
  const isPago = Boolean(tributo.pagoPeloCliente || tributo.status === 'pago');
  const semValorGuia = isObrigacaoSemPagamento(tributo);
  const hojeIso = getHojeIsoLocal();

  const [marcando, setMarcando] = useState(false);
  const [pagoAgora, setPagoAgora] = useState(false);
  const [confirmandoPagamento, setConfirmandoPagamento] = useState(false);
  const [erroPagamento, setErroPagamento] = useState('');
  const [baixadoLocal, setBaixadoLocal] = useState(false);
  const [cienciaLocal, setCienciaLocal] = useState<string | null>(null);

  // Solicitação de atualização / recálculo da guia vencida
  const [abrindoAtualizacao, setAbrindoAtualizacao] = useState(false);
  const [novaDataPagamento, setNovaDataPagamento] = useState(hojeIso);
  const [obsAtualizacao, setObsAtualizacao] = useState('');
  const [enviandoAtualizacao, setEnviandoAtualizacao] = useState(false);
  const [erroAtualizacao, setErroAtualizacao] = useState('');
  const [solicitacaoLocal, setSolicitacaoLocal] = useState<SolicitacaoAtualizacao | null>(null);

  const dataCiencia = cienciaLocal || getDataCienciaCliente(tributo);
  const baixaRegistrada = isPago || baixadoLocal;
  const vencida = !semValorGuia && !baixaRegistrada && isGuiaVencida(tributo.dataVencimento);
  const solicitacaoAtiva = solicitacaoLocal || getSolicitacaoAtualizacaoAtiva(tributo);
  const podeSolicitarAtualizacao = !compact && !semValorGuia && !baixaRegistrada && !pagoAgora && vencida && (tributo.origemColecao || 'obrigacoes') === 'obrigacoes';

  const visual = resolverStatusVisual(tributo, semValorGuia, dataCiencia, vencida, solicitacaoAtiva);
  const cienciaFormatada = formatarCienciaLabel(dataCiencia);

  const anexosDisponiveis: AnexoObrigacaoPortal[] = (() => {
    const lista = Array.isArray(tributo.anexos)
      ? tributo.anexos.filter(a => Boolean(a?.url))
      : [];
    if (lista.length > 0) {
      if (tributo.linkDocumento && !lista.some(a => a.url === tributo.linkDocumento)) {
        return [
          {
            id: 'principal',
            nome: semValorGuia ? 'Documento.pdf' : 'Guia.pdf',
            rotulo: semValorGuia ? 'Documento principal' : 'Guia de pagamento',
            url: tributo.linkDocumento,
            principal: true,
          },
          ...lista,
        ];
      }
      return lista;
    }
    return [];
  })();

  const linkPrincipal = tributo.linkDocumento || anexosDisponiveis[0]?.url || null;

  const handleRegistrarCiencia = async () => {
    const registrada = await registrarCienciaDocumento(tributo, activeClienteData?.nomeEmpresa);
    if (registrada) setCienciaLocal(registrada);
  };

  const handleMarcarPago = async () => {
    setMarcando(true);
    setErroPagamento('');
    try {
      const agora = new Date();
      const agoraIso = agora.toISOString();
      const agoraBr = agora.toLocaleString('pt-BR');
      const colecao = tributo.origemColecao || 'obrigacoes';
      if (colecao === 'tributos_calendario') {
        await updateDoc(doc(db, colecao, tributo.id), {
          status: 'pago',
          marcadoPagoEm: serverTimestamp(),
          marcadoPagoPor: 'cliente',
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, colecao, tributo.id), {
          pagoPeloCliente: true,
          dataPagamentoCliente: agoraIso,
          updatedAt: serverTimestamp(),
          historico: arrayUnion({
            texto: `Pagamento confirmado pelo cliente em ${agoraBr}`,
            data: agoraIso,
            autor: 'Cliente (Portal)',
          }),
        });
      }
      if (!dataCiencia) {
        void handleRegistrarCiencia();
      }
      setBaixadoLocal(true);
      setPagoAgora(true);
      setConfirmandoPagamento(false);
      setAbrindoAtualizacao(false);
      setTimeout(() => setPagoAgora(false), 2000);
    } catch {
      setErroPagamento('Não foi possível registrar o pagamento. Tente novamente.');
    } finally {
      setMarcando(false);
    }
  };

  const handleSolicitarAtualizacao = async () => {
    if (!novaDataPagamento) {
      setErroAtualizacao('Escolha a data em que pretende pagar.');
      return;
    }
    setEnviandoAtualizacao(true);
    setErroAtualizacao('');
    const agora = new Date();
    const agoraIso = agora.toISOString();
    const dataBr = formatDataBR(novaDataPagamento);
    const obsLimpa = obsAtualizacao.trim().slice(0, 300);
    const solicitante = activeClienteData?.nomeEmpresa || activeClienteData?.email || 'Cliente (Portal)';

    const payloadSolicitacao: SolicitacaoAtualizacao = {
      status: 'pendente',
      solicitadoEm: agoraIso,
      solicitadoPor: solicitante,
      novaDataPagamento,
      ...(obsLimpa ? { observacao: obsLimpa } : {}),
    };

    const eventoHistorico = {
      tipo: 'solicitacao_atualizacao_guia',
      texto: `Cliente solicitou atualização da guia vencida para pagamento em ${dataBr}${obsLimpa ? ` · Obs.: ${obsLimpa}` : ''}`,
      data: agoraIso,
      novaDataPagamento,
      ...(obsLimpa ? { observacao: obsLimpa } : {}),
      autor: solicitante,
    };

    try {
      const refDoc = doc(db, 'obrigacoes', tributo.id);
      try {
        await updateDoc(refDoc, {
          solicitacaoAtualizacaoGuia: payloadSolicitacao,
          updatedAt: serverTimestamp(),
          historico: arrayUnion(eventoHistorico),
        });
      } catch (err: any) {
        if (err?.code === 'permission-denied') {
          await updateDoc(refDoc, {
            updatedAt: serverTimestamp(),
            historico: arrayUnion(eventoHistorico),
          });
        } else {
          throw err;
        }
      }

      setSolicitacaoLocal(payloadSolicitacao);
      setAbrindoAtualizacao(false);
      setObsAtualizacao('');
    } catch {
      setErroAtualizacao('Não foi possível enviar a solicitação agora. Tente novamente.');
    } finally {
      setEnviandoAtualizacao(false);
    }
  };

  return (
    <div className={`relative m3-card overflow-hidden transition-shadow hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] ${compact ? 'p-4' : 'p-5 sm:p-6'}`}>
      {/* Overlay de Sucesso */}
      {pagoAgora && (
        <div className="absolute inset-0 bg-[var(--m3-primary)] flex items-center justify-center z-10 animate-in fade-in duration-300">
          <div className="text-white text-center">
            <Check size={32} className="mx-auto mb-1" />
            <p className="font-semibold text-sm">Pagamento informado</p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3.5">
        {/* Topo: Título e Vencimento */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${visual.cls}`}>
                <visual.icon size={11} />
                {visual.label}
              </span>
              <span className="text-xs font-medium text-[#747775] tabular-nums">
                {formatCompetenciaBR(tributo.competencia || tributo.mesCompetencia)}
              </span>
              {anexosDisponiveis.length > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-primary-container)]/70 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                  <Paperclip size={10} />
                  {anexosDisponiveis.length} arquivos
                </span>
              )}
            </div>
            <h3 className="font-semibold text-[var(--m3-on-surface)] text-sm leading-snug">
              {formatTituloObrigacao(tributo.titulo)}
            </h3>
          </div>

          <div className="text-right shrink-0">
            <p className="text-[11px] font-medium text-[#747775]">Vencimento</p>
            <p className={`text-sm font-bold tabular-nums mt-0.5 ${(vencida || (tributo.status !== 'concluido' && !isPago)) ? 'text-[var(--m3-error)]' : 'text-[var(--m3-on-surface)]'}`}>
              {formatDataBR(tributo.dataVencimento)}
            </p>
          </div>
        </div>

        {/* Valor e Download Principal */}
        {(!semValorGuia || (isConcluido && linkPrincipal)) && (
          <div className="flex items-center justify-between gap-3 bg-[var(--m3-surface)] rounded-2xl px-4 py-3">
            {!semValorGuia ? (
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-medium text-[#747775]">Valor da guia</span>
                <span className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums mt-0.5">
                  {tributo.valorApurado
                    ? tributo.valorApurado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                    : 'Pendente'}
                </span>
                {((tributo.valorMulta || 0) > 0 || (tributo.valorJuros || 0) > 0) && (
                  <span className="text-[11px] text-[#5F6368] tabular-nums mt-0.5">
                    Principal{' '}
                    {(
                      tributo.valorPrincipal ??
                      Math.max(0, (tributo.valorApurado || 0) - (tributo.valorMulta || 0) - (tributo.valorJuros || 0))
                    ).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    {(tributo.valorMulta || 0) > 0
                      ? ` · Multa ${(tributo.valorMulta || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
                      : ''}
                    {(tributo.valorJuros || 0) > 0
                      ? ` · Juros ${(tributo.valorJuros || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
                      : ''}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#747775]">
                  {anexosDisponiveis.length > 1 ? 'Documentos' : 'Documento'}
                </span>
                <span className="text-sm font-semibold text-[var(--m3-on-surface)] mt-0.5">
                  {anexosDisponiveis.length > 1
                    ? `${anexosDisponiveis.length} arquivos disponíveis`
                    : labelDocumentoSemPagamento(tributo)}
                </span>
              </div>
            )}

            {isConcluido && linkPrincipal && (
              <a
                href={linkPrincipal}
                target="_blank"
                rel="noopener noreferrer"
                onClick={e => {
                  e.stopPropagation();
                  void handleRegistrarCiencia();
                }}
                className="m3-btn-filled h-9 px-4 text-xs shrink-0"
              >
                <Download size={14} />
                {!semValorGuia && anexosDisponiveis.length > 1 ? 'Baixar guia' : 'Baixar PDF'}
              </a>
            )}
          </div>
        )}

        {/* Pacote de Arquivos da Obrigação (ex: Guia + Declaração + Recibo, ou Recibos + Resumo + Extrato) */}
        {isConcluido && anexosDisponiveis.length > 1 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[#747775]">
              Arquivos da obrigação ({anexosDisponiveis.length})
            </p>
            <div className="divide-y divide-[#eef2f6] rounded-2xl bg-[var(--m3-surface)] px-3.5">
              {anexosDisponiveis.map((anexo, index) => (
                <div key={anexo.id || `${anexo.url}-${index}`} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex shrink-0 items-center rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                      {anexo.rotulo || 'Documento'}
                    </span>
                    <span className="truncate text-xs font-medium text-[var(--m3-on-surface)]" title={anexo.nome}>
                      {anexo.nome}
                    </span>
                  </div>
                  <a
                    href={anexo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => {
                      e.stopPropagation();
                      void handleRegistrarCiencia();
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 h-7 text-[11px] font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary)] hover:text-white transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  >
                    <Download size={12} />
                    Baixar
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Guias Complementares */}
        {isConcluido && Array.isArray(tributo.guiasComplementares) && tributo.guiasComplementares.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-[#747775]">Guias complementares</p>
            {tributo.guiasComplementares.map((guia, index) => (
              <div key={`${guia.url}-${index}`} className="flex items-center justify-between gap-3 bg-[var(--m3-primary-container)]/40 rounded-2xl px-4 py-3">
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-[var(--m3-on-primary-container)] tabular-nums">
                    Complementar {guia.vencimento ? `· venc. ${formatDataBR(guia.vencimento)}` : ''}
                  </span>
                  <span className="text-xs text-[var(--m3-on-surface-variant)] font-medium tabular-nums mt-0.5">
                    {guia.valor ? guia.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Valor não informado'}
                  </span>
                </div>
                <a
                  href={guia.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={e => {
                    e.stopPropagation();
                    void handleRegistrarCiencia();
                  }}
                  className="m3-btn-outlined h-8 px-3.5 text-xs"
                >
                  <Download size={13} />
                  Baixar
                </a>
              </div>
            ))}
          </div>
        )}

        {!isConcluido && !isPago && !semValorGuia && (
          <p className="text-xs text-[#747775] text-center border-t border-[#f1f5f9] pt-3">
            O valor final e a guia estarão disponíveis em breve.
          </p>
        )}

        {!isConcluido && semValorGuia && (
          <p className="text-xs text-[#747775] text-center border-t border-[#f1f5f9] pt-3">
            O documento estará disponível em breve.
          </p>
        )}

        {/* Rodapé de Ciência (para certidões/declarações) ou Baixa de Pagamento (para guias) */}
        {!compact && semValorGuia && isConcluido && (
          <div className="pt-1">
            {dataCiencia ? (
              <div className="flex items-center gap-3 bg-[var(--m3-success-container)] text-[var(--m3-success)] rounded-2xl px-4 py-3.5">
                <CheckCircle2 size={18} className="shrink-0" />
                <div>
                  <span className="text-xs font-semibold block">Visualização confirmada</span>
                  <p className="text-[11px] opacity-80 tabular-nums">
                    {cienciaFormatada
                      ? `Documento visualizado em ${cienciaFormatada}.`
                      : 'Ciência registrada no portal. Este documento não possui guia de pagamento.'}
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleRegistrarCiencia()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--m3-primary-container)] hover:brightness-95 text-[var(--m3-on-primary-container)] px-4 h-10 text-xs font-semibold transition-all"
              >
                <Eye size={15} />
                Confirmar visualização
              </button>
            )}
          </div>
        )}

        {!compact && !semValorGuia && (
          <div className="flex flex-col gap-2.5 pt-1">
            {!baixaRegistrada && !pagoAgora ? (
              confirmandoPagamento ? (
                <div className="rounded-2xl bg-[var(--m3-warning-container)] p-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle size={18} className="mt-0.5 shrink-0 text-[var(--m3-warning)]" />
                    <div>
                      <p className="text-sm font-semibold text-[#7A4100]">Confirmar baixa?</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#7A4100]/90">
                        Confirme somente depois que o pagamento tiver sido realizado. Em seguida, você poderá anexar o comprovante.
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setConfirmandoPagamento(false)}
                      disabled={marcando}
                      className="m3-btn-outlined h-9 px-4 text-xs disabled:opacity-60"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleMarcarPago}
                      disabled={marcando}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--m3-success)] hover:brightness-95 px-4 h-9 text-xs font-semibold text-white transition disabled:opacity-60"
                    >
                      {marcando ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Check size={14} />}
                      Sim, foi pago
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmandoPagamento(true);
                      setAbrindoAtualizacao(false);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--m3-success-container)] hover:brightness-95 text-[var(--m3-success)] px-4 h-10 text-xs font-semibold transition-all"
                  >
                    <Check size={15} />
                    Informar pagamento / dar baixa
                  </button>

                  {/* Solicitação de atualização / recálculo quando a guia está vencida */}
                  {podeSolicitarAtualizacao && (
                    solicitacaoAtiva ? (
                      <div className="rounded-2xl bg-[#FEF7E0] px-4 py-3.5 text-[#7A4100]">
                        <div className="flex items-start gap-2.5">
                          <RefreshCw size={16} className="mt-0.5 shrink-0 text-[#B06000]" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-semibold">Atualização da guia solicitada</p>
                            <p className="text-[11.5px] leading-relaxed text-[#7A4100]/90 tabular-nums">
                              {solicitacaoAtiva.novaDataPagamento
                                ? `Pedido enviado para pagamento em ${formatDataBR(solicitacaoAtiva.novaDataPagamento)}. `
                                : 'Pedido enviado ao escritório. '}
                              Assim que a guia recalculada for emitida, ela aparecerá aqui e você será avisado.
                            </p>
                            {solicitacaoAtiva.observacao && (
                              <p className="text-[11px] text-[#7A4100]/80">
                                Observação: {solicitacaoAtiva.observacao}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : abrindoAtualizacao ? (
                      <div className="rounded-2xl bg-[var(--m3-surface)] p-4 space-y-3 border border-[#e5eaf2]">
                        <div className="flex items-start gap-2.5">
                          <RefreshCw size={16} className="mt-0.5 shrink-0 text-[var(--m3-primary)]" />
                          <div>
                            <p className="text-xs font-semibold text-[var(--m3-on-surface)]">
                              Solicitar atualização da guia vencida
                            </p>
                            <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--m3-on-surface-variant)]">
                              Informe a data em que pretende efetuar o pagamento para o escritório recalcular com juros e multa.
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <div className="space-y-1">
                            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--m3-on-surface-variant)]">
                              <Calendar size={12} />
                              Nova data desejada para pagamento
                            </label>
                            <input
                              type="date"
                              min={hojeIso}
                              value={novaDataPagamento}
                              onChange={e => setNovaDataPagamento(e.target.value)}
                              className="w-full rounded-xl bg-white border border-[#dbe3ef] px-3 py-2 text-xs font-medium text-[var(--m3-on-surface)] tabular-nums outline-none focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)]"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-[var(--m3-on-surface-variant)]">
                              Observação para o escritório (opcional)
                            </label>
                            <input
                              type="text"
                              maxLength={300}
                              value={obsAtualizacao}
                              onChange={e => setObsAtualizacao(e.target.value)}
                              placeholder="Ex.: Esqueci de pagar no vencimento, pode atualizar?"
                              className="w-full rounded-xl bg-white border border-[#dbe3ef] px-3 py-2 text-xs text-[var(--m3-on-surface)] placeholder:text-slate-400 outline-none focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)]"
                            />
                          </div>
                        </div>

                        {erroAtualizacao && (
                          <p className="rounded-xl bg-[var(--m3-error-container)] px-3 py-2 text-[11.5px] font-medium text-[var(--m3-error)]">
                            {erroAtualizacao}
                          </p>
                        )}

                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-1">
                          <button
                            type="button"
                            disabled={enviandoAtualizacao}
                            onClick={() => {
                              setAbrindoAtualizacao(false);
                              setErroAtualizacao('');
                            }}
                            className="m3-btn-outlined h-9 px-4 text-xs disabled:opacity-60"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={enviandoAtualizacao}
                            onClick={() => void handleSolicitarAtualizacao()}
                            className="m3-btn-filled h-9 px-4 text-xs disabled:opacity-60"
                          >
                            {enviandoAtualizacao ? (
                              <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                            ) : (
                              <Send size={13} />
                            )}
                            Enviar solicitação
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setNovaDataPagamento(hojeIso);
                          setAbrindoAtualizacao(true);
                          setErroAtualizacao('');
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FEF7E0] hover:brightness-95 text-[#7A4100] px-4 h-10 text-xs font-semibold transition-all"
                      >
                        <RefreshCw size={14} />
                        Solicitar atualização da guia (em atraso)
                      </button>
                    )
                  )}
                </>
              )
            ) : (
              <div className="flex flex-col gap-3 bg-[var(--m3-success-container)] rounded-2xl px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 text-[var(--m3-success)] min-w-0">
                  <ShieldCheck size={18} className="shrink-0" />
                  <div>
                    <span className="text-xs font-semibold block">Pagamento informado</span>
                    <p className="text-[11px] opacity-80">
                      {tributo.comprovanteUrl ? 'Comprovante registrado.' : 'Anexe o comprovante para completar o registro.'}
                    </p>
                  </div>
                </div>
                <UploadComprovante
                  tributoId={tributo.id}
                  comprovanteUrl={tributo.comprovanteUrl}
                  collectionName={tributo.origemColecao || 'obrigacoes'}
                />
              </div>
            )}

            {erroPagamento && (
              <p className="rounded-xl bg-[var(--m3-error-container)] px-3.5 py-2 text-xs font-medium text-[var(--m3-error)]" role="alert">
                {erroPagamento}
              </p>
            )}
          </div>
        )}

        {/* Observação para o Cliente */}
        {tributo.observacaoCliente && !compact && (
          <div className="p-3.5 bg-[var(--m3-primary-container)]/40 rounded-2xl flex items-start gap-2.5">
            <AlertCircle size={15} className="text-[var(--m3-primary)] shrink-0 mt-0.5" />
            <p className="text-xs text-[var(--m3-on-surface)] leading-relaxed">
              {tributo.observacaoCliente}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
