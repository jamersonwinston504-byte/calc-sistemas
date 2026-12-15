import { useState } from 'react';
import { doc, updateDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { 
  CheckCircle2, Clock, AlertCircle, Check, 
  FileDown, Download, ExternalLink, Paperclip,
  ShieldCheck, ArrowRight
} from 'lucide-react';
import { db } from '../services/firebase';
import type { TributoCalendario } from '../types';
import UploadComprovante from './UploadComprovante';
import { formatCompetenciaBR, formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';

interface TributoCardProps {
  tributo: TributoCalendario;
  compact?: boolean;
}

function resolverStatusVisual(t: any) {
  if (t.pagoPeloCliente || t.status === 'pago') {
    return {
      label: 'Pagamento informado',
      color: 'text-emerald-700',
      bg: 'bg-emerald-50',
      border: 'border-emerald-100',
      icon: ShieldCheck,
    };
  }

  if (t.status === 'concluido') {
    return {
      label: 'Disponível',
      color: 'text-blue-700',
      bg: 'bg-blue-50',
      border: 'border-blue-100',
      icon: CheckCircle2,
    };
  }
  
  if (t.status === 'aguardando_cliente' || t.aguardandoCliente) {
    return {
      label: 'Pendente com Você',
      color: 'text-slate-700',
      bg: 'bg-slate-100',
      border: 'border-slate-200',
      icon: AlertCircle,
    };
  }

  return {
    label: 'Em Processamento',
    color: 'text-slate-600',
    bg: 'bg-slate-50',
    border: 'border-slate-100',
    icon: Clock,
  };
}

function isDocumentoSemValorGuia(t: TributoCalendario): boolean {
  const tipoDocumento = (t.tipoDocumento || '').toLowerCase();
  const tipoObrigacao = (t.tipoObrigacao || '').toLowerCase();
  const titulo = (t.titulo || '').toLowerCase();

  return (
    ['declaracao', 'recibo', 'folha'].includes(tipoDocumento) ||
    tipoObrigacao === 'entrega' ||
    t.geraGuiaPagamento === false ||
    titulo.includes('declara') ||
    titulo.includes('certidao') ||
    titulo.includes('certidão')
  );
}

export default function TributoCard({ tributo, compact = false }: TributoCardProps) {
  const visual = resolverStatusVisual(tributo);
  const isConcluido = tributo.status === 'concluido' || tributo.status === 'pago';
  const isPago = Boolean(tributo.pagoPeloCliente || tributo.status === 'pago');
  const semValorGuia = isDocumentoSemValorGuia(tributo);
  
  const [marcando, setMarcando] = useState(false);
  const [pagoAgora, setPagoAgora] = useState(false);
  const [confirmandoPagamento, setConfirmandoPagamento] = useState(false);
  const [erroPagamento, setErroPagamento] = useState('');
  const [baixadoLocal, setBaixadoLocal] = useState(false);
  const baixaRegistrada = isPago || baixadoLocal;

  const handleMarcarPago = async () => {
    setMarcando(true);
    setErroPagamento('');
    try {
      const agora = new Date().toLocaleString('pt-BR');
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
          dataPagamentoCliente: new Date().toISOString(),
          updatedAt: serverTimestamp(),
          historico: arrayUnion({
            texto: `${semValorGuia ? 'Obrigação concluída' : 'Pagamento confirmado'} pelo cliente em ${agora}`,
            data: new Date().toISOString(),
            autor: 'Cliente (Portal)'
          })
        });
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
    <div className={`relative bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm transition-all hover:border-blue-200 ${compact ? 'p-4' : 'p-6'}`}>
      
      {/* Overlay de Sucesso */}
      {pagoAgora && (
        <div className="absolute inset-0 bg-blue-600 flex items-center justify-center z-10 animate-in fade-in duration-300">
          <div className="text-white text-center">
            <Check size={32} className="mx-auto mb-1 animate-bounce" />
            <p className="font-bold text-sm">{semValorGuia ? 'Obrigação concluída' : 'Pagamento informado'}</p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4">
        {/* Topo: Título e Status */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-2">
               <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${visual.bg} ${visual.color} ${visual.border} flex items-center gap-1.5`}>
                  <visual.icon size={11} />
                  {visual.label}
               </span>
               <span className="text-[10px] font-semibold text-slate-400">
                 {formatCompetenciaBR(tributo.competencia || tributo.mesCompetencia)}
               </span>
            </div>
            <h3 className="font-bold text-slate-900 text-sm leading-tight">
              {formatTituloObrigacao(tributo.titulo)}
            </h3>
          </div>
          
          <div className="text-right shrink-0">
            <p className="text-[9px] font-semibold text-slate-400 leading-none mb-1.5">Vencimento</p>
            <p className={`text-sm font-bold ${tributo.status !== 'concluido' ? 'text-rose-600' : 'text-slate-900'}`}>
              {formatDataBR(tributo.dataVencimento)}
            </p>
          </div>
        </div>

        {/* Detalhes Médios: Valor e Info Adicional */}
        {(!semValorGuia || (isConcluido && tributo.linkDocumento)) && (
        <div className="flex items-center justify-between bg-slate-50/80 rounded-lg px-4 py-3 border border-slate-100">
          {!semValorGuia ? (
          <div className="flex flex-col">
            <span className="text-[9px] font-semibold text-slate-400 leading-none">Valor da guia</span>
            <span className="text-base font-bold text-slate-900 mt-1">
              {tributo.valorApurado 
                ? tributo.valorApurado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                : 'Pendente'}
            </span>
          </div>
          ) : (
          <div className="flex flex-col">
            <span className="text-[9px] font-semibold text-slate-400 leading-none">Documento</span>
            <span className="text-sm font-bold text-slate-900 mt-1">Declaração disponível</span>
          </div>
          )}
          
          {isConcluido && tributo.linkDocumento && (
            <a 
              href={tributo.linkDocumento} 
              target="_blank" 
              rel="noopener noreferrer"
              className="group flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-[11px] font-bold transition-all shadow-lg shadow-blue-500/20 active:scale-95"
            >
              <Download size={14} className="group-hover:animate-bounce" />
              Baixar PDF
            </a>
          )}
        </div>
        )}

        {isConcluido && Array.isArray(tributo.guiasComplementares) && tributo.guiasComplementares.length > 0 && (
          <div className="space-y-2">
            <p className="text-[9px] font-semibold text-slate-400 leading-none">Guias complementares</p>
            {tributo.guiasComplementares.map((guia, index) => (
              <div key={`${guia.url}-${index}`} className="flex items-center justify-between bg-blue-50/70 rounded-lg px-4 py-3 border border-blue-100">
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-blue-700">Complementar {guia.vencimento ? `- venc. ${formatDataBR(guia.vencimento)}` : ''}</span>
                  <span className="text-[9px] text-blue-600/70 font-semibold">
                    {guia.valor ? guia.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Valor não informado'}
                  </span>
                </div>
                <a
                  href={guia.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-2 bg-white border border-blue-200 hover:bg-blue-600 hover:text-white text-blue-700 px-4 py-2 rounded-lg text-[10px] font-bold transition-all"
                >
                  <Download size={13} />
                  Baixar
                </a>
              </div>
            ))}
          </div>
        )}

        {/* Footer: Confirmação e Comprovante */}
        {!isConcluido && !isPago && !semValorGuia && (
           <p className="text-[10px] text-slate-400 font-medium italic pb-2 text-center border-t border-slate-50 pt-3">
              O valor final e a guia estarão disponíveis em breve.
           </p>
        )}

        {!isConcluido && semValorGuia && (
           <p className="text-[10px] text-slate-400 font-medium italic pb-2 text-center border-t border-slate-50 pt-3">
              O documento estará disponível em breve.
           </p>
        )}

        {!compact && (
          <div className="flex flex-col gap-3 pt-1">
            {!baixaRegistrada && !pagoAgora ? (
              confirmandoPagamento ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-700" />
                    <div>
                      <p className="text-sm font-bold text-amber-900">{semValorGuia ? 'Confirmar conclusão?' : 'Confirmar baixa?'}</p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-800">{semValorGuia ? 'Confirme somente depois que esta obrigação tiver sido atendida.' : 'Confirme somente depois que o pagamento tiver sido realizado. Em seguida, você poderá anexar o comprovante.'}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                      onClick={() => setConfirmandoPagamento(false)}
                      disabled={marcando}
                      className="rounded-lg px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-white disabled:opacity-60"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleMarcarPago}
                      disabled={marcando}
                      className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {marcando ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Check size={15} />}
                      {semValorGuia ? 'Sim, a obrigação foi concluída' : 'Sim, o pagamento foi realizado'}
                    </button>
                  </div>
                </div>
              ) : (
              <button
                onClick={() => setConfirmandoPagamento(true)}
                className="w-full flex items-center justify-center gap-2 bg-white border-2 border-emerald-600 text-emerald-600 hover:bg-emerald-50 px-4 py-3 rounded-lg text-xs font-bold transition-all active:scale-95"
              >
                <Check size={16} />
                {semValorGuia ? 'Dar baixa na obrigação' : 'Informar pagamento / dar baixa'}
              </button>
              )
            ) : (
              <div className="flex flex-col gap-4 bg-emerald-50 border border-emerald-100 rounded-lg px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 text-emerald-700 min-w-0">
                  <ShieldCheck size={18} />
                  <div>
                     <span className="text-sm font-bold block">{semValorGuia ? 'Obrigação concluída' : 'Pagamento informado'}</span>
                     <p className="text-xs text-emerald-700/75 font-medium">{semValorGuia ? 'Baixa registrada pelo portal.' : tributo.comprovanteUrl ? 'Comprovante registrado.' : 'Anexe o comprovante para completar o registro.'}</p>
                  </div>
                </div>
                {!semValorGuia && (
                  <UploadComprovante
                    tributoId={tributo.id}
                    comprovanteUrl={tributo.comprovanteUrl}
                    collectionName={tributo.origemColecao || 'obrigacoes'}
                  />
                )}
              </div>
            )}
            {erroPagamento && (
              <p className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700" role="alert">{erroPagamento}</p>
            )}
          </div>
        )}

        {/* Observação para o Cliente */}
        {tributo.observacaoCliente && !compact && (
          <div className="mt-1 p-3 bg-blue-50/50 border border-blue-100 rounded-lg flex items-start gap-2">
            <AlertCircle size={14} className="text-blue-500 shrink-0 mt-0.5" />
            <p className="text-[11px] text-blue-800 leading-relaxed font-medium italic">
              {tributo.observacaoCliente}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
