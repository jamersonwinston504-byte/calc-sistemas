import { useState, useEffect } from 'react';
import {
  collection, query, where, orderBy, onSnapshot,
} from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, ExternalLink, Receipt, History as HistoryIcon } from 'lucide-react';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { PageName } from '../types';
import { formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';

interface HistoricoProps {
  onNavigate: (page: PageName) => void;
}

export default function Historico({ onNavigate }: HistoricoProps) {
  const { currentUser, activeClienteData } = useAuth();
  const [tributos, setTributos] = useState<any[]>([]);

  useEffect(() => {
    if (!currentUser || !activeClienteData) return;
    const q = query(
      collection(db, 'obrigacoes'),
      where('clienteId', '==', activeClienteData.clienteId),
      where('exibirPortalCliente', '==', true),
      where('status', '==', 'concluido'),
      orderBy('dataVencimento', 'desc')
    );
    const unsub = onSnapshot(q, snap => {
      setTributos(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, [currentUser, activeClienteData]);

  const porCompetencia: Record<string, any[]> = {};
  tributos.forEach(t => {
    if (!t.dataVencimento) return;
    const comp = t.dataVencimento.substring(0, 7);
    if (!porCompetencia[comp]) porCompetencia[comp] = [];
    porCompetencia[comp].push(t);
  });

  const competencias = Object.keys(porCompetencia).sort((a, b) => b.localeCompare(a));

  const formatarCompetencia = (comp: string) => {
    const [ano, mes] = comp.split('-');
    const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    return `${meses[Number(mes) - 1]} de ${ano}`;
  };

  const totalPago = tributos.reduce((acc, t) => acc + (t.valorApurado || 0), 0);

  return (
    <div className="min-h-screen bg-[var(--m3-surface)] pb-20">
      <header className="bg-white/90 backdrop-blur-md border-b border-[#eef2f6] sticky top-0 z-20 h-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-full flex items-center gap-3">
          <button
            onClick={() => onNavigate('dashboard')}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-on-surface)] transition-colors"
            aria-label="Voltar"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="font-bold text-[var(--m3-on-surface)] text-base tracking-tight">
            Histórico de pagamentos
          </h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {tributos.length > 0 && (
          <div className="m3-kpi-strip p-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#747775]">Total acumulado liquidado</p>
              <p className="mt-1.5 text-[28px] font-bold text-[var(--m3-on-surface)] tracking-tight tabular-nums leading-none">
                {totalPago.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </p>
              <p className="text-xs text-[#747775] mt-2 tabular-nums">
                {tributos.length} tributo{tributos.length === 1 ? '' : 's'} concluído{tributos.length === 1 ? '' : 's'} no sistema
              </p>
            </div>
            <div className="w-12 h-12 rounded-full bg-[var(--m3-success-container)] text-[var(--m3-success)] flex items-center justify-center shrink-0">
              <Receipt size={22} />
            </div>
          </div>
        )}

        {tributos.length === 0 ? (
          <div className="m3-card py-16 px-6 text-center space-y-3">
            <div className="w-14 h-14 bg-[var(--m3-surface-low)] rounded-full flex items-center justify-center mx-auto text-[#747775]">
              <HistoryIcon size={24} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Ainda não há registros</p>
              <p className="text-xs text-[#747775] mt-1 max-w-xs mx-auto">
                As guias liquidadas e pagas aparecerão aqui para sua conferência.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {competencias.map(comp => {
              const subtotal = porCompetencia[comp].reduce((acc, t) => acc + (t.valorApurado || 0), 0);
              return (
                <section key={comp} className="m3-card overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#eef2f6] bg-[var(--m3-surface)] flex items-center justify-between gap-3">
                    <h2 className="text-xs font-semibold text-[var(--m3-on-surface)]">
                      {formatarCompetencia(comp)}
                    </h2>
                    <span className="text-xs font-bold text-[var(--m3-on-surface)] tabular-nums">
                      Subtotal: {subtotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                  </div>

                  <div className="divide-y divide-[#f1f5f9]">
                    {porCompetencia[comp].map(t => (
                      <div key={t.id} className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[var(--m3-surface)] transition-colors">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[var(--m3-success-container)] flex items-center justify-center text-[var(--m3-success)] shrink-0">
                            <CheckCircle2 size={17} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--m3-on-surface)] truncate">
                              {formatTituloObrigacao(t.titulo)}
                            </p>
                            <p className="text-xs text-[#747775] mt-0.5 tabular-nums">
                              Venc. {formatDataBR(t.dataVencimento)}
                              {t.dataPagamentoCliente && ` · Pago em ${formatDataBR(t.dataPagamentoCliente)}`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-[var(--m3-on-surface)] tabular-nums">
                            {(t.valorApurado || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          </p>
                          {t.comprovanteUrl && (
                            <a
                              href={t.comprovanteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 mt-0.5 text-xs font-semibold text-[var(--m3-primary)] hover:underline"
                            >
                              Comprovante <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
