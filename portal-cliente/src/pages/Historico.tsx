import { useState, useEffect } from 'react';
import {
  collection, query, where, orderBy, onSnapshot
} from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, ExternalLink, Receipt, History as HistoryIcon } from 'lucide-react';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { PageName } from '../types';

interface HistoricoProps {
  onNavigate: (page: PageName) => void;
}

function formatarData(iso: string): string {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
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

  // Agrupa por competência (extraída do dataVencimento)
  const porCompetencia: Record<string, any[]> = {};
  tributos.forEach(t => {
    if (!t.dataVencimento) return;
    const comp = t.dataVencimento.substring(0, 7); // YYYY-MM
    if (!porCompetencia[comp]) porCompetencia[comp] = [];
    porCompetencia[comp].push(t);
  });

  const competencias = Object.keys(porCompetencia).sort((a, b) => b.localeCompare(a));

  const formatarCompetencia = (comp: string) => {
    const [ano, mes] = comp.split('-');
    const meses = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    return `${meses[Number(mes) - 1]} ${ano}`;
  };

  const totalPago = tributos.reduce((acc, t) => acc + (t.valorApurado || 0), 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-20 shadow-sm">
        <div className="max-w-2xl mx-auto px-5 py-4 flex items-center gap-4">
          <button
            onClick={() => onNavigate('dashboard')}
            className="p-2.5 rounded-lg hover:bg-slate-50 text-slate-400 hover:text-slate-900 transition-all border border-transparent hover:border-slate-100"
          >
            <ArrowLeft size={19} />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600">
               <HistoryIcon size={18} />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 text-[14px] leading-tight flex items-center gap-1.5">
                Histórico
              </h1>
              <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Tributos liquidados</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-6 space-y-8 pb-20">
        {/* Card de Acumulado */}
        {tributos.length > 0 && (
          <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-xl shadow-slate-200/20 relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-bl-[100px] -mr-8 -mt-8" />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold text-emerald-600 flex items-center gap-2 mb-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Total Acumulado
                </p>
                <p className="text-3xl font-bold text-slate-900 leading-none">
                  {totalPago.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </p>
                <p className="text-[10px] text-slate-400 font-bold mt-2 italic">* Considera apenas tributos concluídos no sistema</p>
              </div>
              <div className="w-16 h-16 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-500 rotate-6 group-hover:rotate-0 transition-transform">
                <Receipt size={32} />
              </div>
            </div>
          </div>
        )}

        {tributos.length === 0 ? (
          <div className="text-center py-24 space-y-4">
            <div className="w-20 h-20 bg-white rounded-xl flex items-center justify-center mx-auto border border-dashed border-slate-200">
               <HistoryIcon size={32} className="text-slate-200" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Ainda não há registros</p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-[220px] mx-auto italic">
                As guias liquidadas e pagas aparecerão aqui para sua conferência.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-10">
            {competencias.map(comp => (
              <div key={comp} className="space-y-4">
                <div className="flex items-center gap-3 px-2">
                  <div className="h-4 w-1 bg-slate-300 rounded-full" />
                  <h3 className="text-[11px] font-semibold text-slate-500">
                    {formatarCompetencia(comp)}
                  </h3>
                </div>
                
                <div className="space-y-3">
                  {porCompetencia[comp].map(t => (
                    <div key={t.id} className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow group">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500 shrink-0">
                             <CheckCircle2 size={20} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-800 truncate">{t.titulo}</p>
                            <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                              Venceu em {formatarData(t.dataVencimento)}
                              {t.dataPagamentoCliente && ` · Pago em ${formatarData(t.dataPagamentoCliente)}`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-slate-900">
                             {(t.valorApurado || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          </p>
                          {t.comprovanteUrl && (
                            <a
                              href={t.comprovanteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 mt-1 text-[10px] font-semibold text-blue-600 hover:underline"
                            >
                              Comprovante <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end px-4">
                    <p className="text-[10px] font-semibold text-slate-400 flex items-center gap-2">
                     Subtotal Liquidação <span className="text-sm text-slate-900">
                       {porCompetencia[comp]
                        .reduce((acc, t) => acc + (t.valorApurado || 0), 0)
                        .toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                     </span>
                   </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
