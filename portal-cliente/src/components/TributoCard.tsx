import { useState } from 'react';
import { doc, updateDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import {
  CheckCircle2, Clock, AlertCircle, Check,
  Download, Eye, ShieldCheck,
} from 'lucide-react';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { TributoCalendario } from '../types';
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

function formatarCienciaLabel(iso?: string | null): string | null {
  if (!iso || iso === 'confirmado') return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return `${dt.toLocaleDateString('pt-BR')} às ${dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function resolverStatusVisual(t: TributoCalendario, semValorGuia: boolean, dataCiencia: string | null) {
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

  const [marcando, setMarcando] = useState(false);
  const [pagoAgora, setPagoAgora] = useState(false);
  const [confirmandoPagamento, setConfirmandoPagamento] = useState(false);
  const [erroPagamento, setErroPagamento] = useState('');
  const [baixadoLocal, setBaixadoLocal] = useState(false);
  const [cienciaLocal, setCienciaLocal] = useState<string | null>(null);

  const dataCiencia = cienciaLocal || getDataCienciaCliente(tributo);
  const visual = resolverStatusVisual(tributo, semValorGuia, dataCiencia);
  const baixaRegistrada = isPago || baixadoLocal;
  const cienciaFormatada = formatarCienciaLabel(dataCiencia);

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
      setTimeout(() => setPagoAgora(false), 2000);
    } catch {
      setErroPagamento('Não foi possível registrar o pagamento. Tente novamente.');
    } finally {
      setMarcando(false);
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
            </div>
            <h3 className="font-semibold text-[var(--m3-on-surface)] text-sm leading-snug">
              {formatTituloObrigacao(tributo.titulo)}
            </h3>
          </div>

          <div className="text-right shrink-0">
            <p className="text-[11px] font-medium text-[#747775]">Vencimento</p>
            <p className={`text-sm font-bold tabular-nums mt-0.5 ${tributo.status !== 'concluido' && !isPago ? 'text-[var(--m3-error)]' : 'text-[var(--m3-on-surface)]'}`}>
              {formatDataBR(tributo.dataVencimento)}
            </p>
          </div>
        </div>

        {/* Valor e Download */}
        {(!semValorGuia || (isConcluido && tributo.linkDocumento)) && (
          <div className="flex items-center justify-between gap-3 bg-[var(--m3-surface)] rounded-2xl px-4 py-3">
            {!semValorGuia ? (
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#747775]">Valor da guia</span>
                <span className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums mt-0.5">
                  {tributo.valorApurado
                    ? tributo.valorApurado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                    : 'Pendente'}
                </span>
              </div>
            ) : (
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#747775]">Documento</span>
                <span className="text-sm font-semibold text-[var(--m3-on-surface)] mt-0.5">
                  {labelDocumentoSemPagamento(tributo)}
                </span>
              </div>
            )}

            {isConcluido && tributo.linkDocumento && (
              <a
                href={tributo.linkDocumento}
                target="_blank"
                rel="noopener noreferrer"
                onClick={e => {
                  e.stopPropagation();
                  void handleRegistrarCiencia();
                }}
                className="m3-btn-filled h-9 px-4 text-xs"
              >
                <Download size={14} />
                Baixar PDF
              </a>
            )}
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
          <div className="flex flex-col gap-3 pt-1">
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
                      onClick={() => setConfirmandoPagamento(false)}
                      disabled={marcando}
                      className="m3-btn-outlined h-9 px-4 text-xs disabled:opacity-60"
                    >
                      Cancelar
                    </button>
                    <button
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
                <button
                  onClick={() => setConfirmandoPagamento(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--m3-success-container)] hover:brightness-95 text-[var(--m3-success)] px-4 h-10 text-xs font-semibold transition-all"
                >
                  <Check size={15} />
                  Informar pagamento / dar baixa
                </button>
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
