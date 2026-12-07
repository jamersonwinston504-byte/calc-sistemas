import { useMemo, useState } from 'react';
import { deleteDoc, doc } from 'firebase/firestore';
import {
  AlertCircle, CalendarDays, Download, ExternalLink, FileText, Search, Trash2, X
} from 'lucide-react';
import { db } from '../services/firebase';
import type { MemoriaCalculoPortal } from '../types';

interface CalculadorasPortalProps {
  memorias: MemoriaCalculoPortal[];
}

function formatarData(iso?: string): string {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function formatarCompetencia(item: MemoriaCalculoPortal): string {
  return item.competencia || (item.dataCalculo ? item.dataCalculo.slice(0, 7) : '-');
}

function getTimestamp(item: MemoriaCalculoPortal): number {
  return item.updatedAt?.seconds || item.createdAt?.seconds || 0;
}

export default function CalculadorasPortal({ memorias }: CalculadorasPortalProps) {
  const [busca, setBusca] = useState('');
  const [confirmandoExcluir, setConfirmandoExcluir] = useState<MemoriaCalculoPortal | null>(null);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);

  const memoriasFiltradas = useMemo(() => {
    const term = busca.trim().toLowerCase();

    return memorias
      .filter((item) => item?.pdfUrl)
      .filter((item) => {
        if (!term) return true;
        const texto = [
          item.titulo,
          item.calculatorId,
          item.modulo,
          formatarCompetencia(item),
          item.dataCalculo,
        ].filter(Boolean).join(' ').toLowerCase();
        return texto.includes(term);
      })
      .sort((a, b) => {
        const byDate = String(b.dataCalculo || '').localeCompare(String(a.dataCalculo || ''));
        if (byDate !== 0) return byDate;
        return getTimestamp(b) - getTimestamp(a);
      });
  }, [memorias, busca]);

  const handleExcluir = async () => {
    if (!confirmandoExcluir) return;
    setExcluindoId(confirmandoExcluir.id);
    try {
      await deleteDoc(doc(db, 'memorias_calculo_portal', confirmandoExcluir.id));
      setConfirmandoExcluir(null);
    } catch (e) {
      console.error('Erro ao excluir memoria de calculo:', e);
      alert('Não foi possível excluir esta memória. Tente novamente.');
    } finally {
      setExcluindoId(null);
    }
  };

  return (
    <div className="space-y-6">
      {confirmandoExcluir && (
        <div className="fixed inset-0 z-[300] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Excluir memória</h3>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  Esta memória deixará de aparecer no seu portal. O contador poderá reenviar o cálculo depois, se necessário.
                </p>
              </div>
              <button
                onClick={() => setConfirmandoExcluir(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
              <p className="text-xs font-bold text-slate-800 truncate">{confirmandoExcluir.titulo}</p>
              <p className="text-[10px] font-semibold text-slate-400 mt-1">
                {formatarCompetencia(confirmandoExcluir)}
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmandoExcluir(null)}
                className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleExcluir}
                disabled={excluindoId === confirmandoExcluir.id}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-bold transition-colors disabled:opacity-60"
              >
                {excluindoId === confirmandoExcluir.id ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
        <div className="px-8 py-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Memórias de cálculo</h3>
            <p className="text-[10px] text-slate-400 font-semibold mt-1">
              PDFs liberados pelo seu contador
            </p>
          </div>

          <div className="relative w-full md:w-[320px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome ou competência..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white transition-all"
            />
          </div>
        </div>

        {memoriasFiltradas.length === 0 ? (
          <div className="px-8 py-20 text-center">
            <div className="w-16 h-16 bg-slate-50 rounded-xl border border-dashed border-slate-200 flex items-center justify-center mx-auto mb-5">
              <FileText size={30} className="text-slate-300" />
            </div>
            <p className="text-sm font-bold text-slate-700">Nenhuma memória de cálculo disponível</p>
            <p className="text-xs text-slate-400 mt-2 max-w-sm mx-auto">
              Quando o contador liberar um PDF de memória de cálculo para a sua empresa, ele aparecerá aqui.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {memoriasFiltradas.map((item) => (
              <div key={`${item.id}-${item.pdfUrl}`} className="px-6 md:px-8 py-5 hover:bg-slate-50/60 transition-colors">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-11 h-11 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600 shrink-0">
                      <FileText size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-100 rounded text-[9px] font-semibold">
                          <CalendarDays size={10} />
                          {formatarCompetencia(item)}
                        </span>
                        {item.dataCalculo && (
                          <span className="text-[10px] font-semibold text-slate-400">
                            Gerado em {formatarData(item.dataCalculo)}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 truncate">
                        {item.titulo || 'Memória de cálculo'}
                      </h4>
                      {item.observacaoCliente && (
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          {item.observacaoCliente}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={item.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-[11px] font-semibold transition-all shadow-lg shadow-blue-500/20 active:scale-95"
                    >
                      <Download size={14} />
                      Baixar PDF
                      <ExternalLink size={12} className="opacity-60" />
                    </a>
                    <button
                      onClick={() => setConfirmandoExcluir(item)}
                      className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-rose-100 bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                      title="Excluir memória"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-start gap-3 px-1 text-slate-400">
        <AlertCircle size={14} className="shrink-0 mt-0.5" />
        <p className="text-[11px] font-medium leading-relaxed">
          Esta área exibe somente documentos já disponibilizados pelo contador. Nenhum cálculo pode ser criado pelo portal do cliente.
        </p>
      </div>
    </div>
  );
}
