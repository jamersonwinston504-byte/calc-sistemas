import { useMemo, useState } from 'react';
import { deleteDoc, doc } from 'firebase/firestore';
import {
  AlertCircle, CalendarDays, Download, ExternalLink, FileText, Search, Trash2, X,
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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Memórias de cálculo</h2>
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou competência..."
            className="m3-input-pill w-full pl-10 pr-4 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          />
        </div>
      </div>

      {confirmandoExcluir && (
        <div className="fixed inset-0 z-[300] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border-0 shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[var(--m3-on-surface)]">Excluir memória</h3>
                <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1.5 leading-relaxed">
                  Esta memória deixará de aparecer no seu portal. O contador poderá reenviar o cálculo depois, se necessário.
                </p>
              </div>
              <button
                onClick={() => setConfirmandoExcluir(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#747775] hover:bg-[var(--m3-surface-low)] transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="bg-[var(--m3-surface)] rounded-2xl px-4 py-3">
              <p className="text-xs font-semibold text-[var(--m3-on-surface)] truncate">{confirmandoExcluir.titulo}</p>
              <p className="text-[11px] text-[#747775] tabular-nums mt-0.5">
                {formatarCompetencia(confirmandoExcluir)}
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                onClick={() => setConfirmandoExcluir(null)}
                className="m3-btn-outlined flex-1 h-10 text-xs"
              >
                Cancelar
              </button>
              <button
                onClick={handleExcluir}
                disabled={excluindoId === confirmandoExcluir.id}
                className="flex-1 h-10 bg-[var(--m3-error)] hover:brightness-95 text-white rounded-full text-xs font-semibold transition-all disabled:opacity-60"
              >
                {excluindoId === confirmandoExcluir.id ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="m3-card overflow-hidden">
        {memoriasFiltradas.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="w-12 h-12 bg-[var(--m3-surface-low)] rounded-full flex items-center justify-center mx-auto mb-3 text-[#747775]">
              <FileText size={22} />
            </div>
            <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhuma memória de cálculo disponível</p>
            <p className="text-xs text-[#747775] mt-1 max-w-sm mx-auto">
              Quando o contador liberar um PDF de memória de cálculo para a sua empresa, ele aparecerá aqui.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#f1f5f9]">
            {memoriasFiltradas.map((item) => (
              <div key={`${item.id}-${item.pdfUrl}`} className="px-5 sm:px-6 py-4 hover:bg-[var(--m3-surface)] transition-colors">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 bg-[var(--m3-primary-container)] rounded-full flex items-center justify-center text-[var(--m3-on-primary-container)] shrink-0">
                      <FileText size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[var(--m3-primary-container)]/60 text-[var(--m3-on-primary-container)] rounded-full text-[11px] font-medium tabular-nums">
                          <CalendarDays size={11} />
                          {formatarCompetencia(item)}
                        </span>
                        {item.dataCalculo && (
                          <span className="text-xs text-[#747775] tabular-nums">
                            Gerado em {formatarData(item.dataCalculo)}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-[var(--m3-on-surface)] truncate">
                        {item.titulo || 'Memória de cálculo'}
                      </h4>
                      {item.observacaoCliente && (
                        <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1 leading-relaxed">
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
                      className="m3-btn-filled h-9 px-4 text-xs"
                    >
                      <Download size={14} />
                      Baixar PDF
                      <ExternalLink size={12} className="opacity-70" />
                    </a>
                    <button
                      onClick={() => setConfirmandoExcluir(item)}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--m3-error-container)] text-[var(--m3-error)] hover:brightness-95 transition-all"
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

      <div className="flex items-start gap-2.5 px-1 text-[#747775]">
        <AlertCircle size={14} className="shrink-0 mt-0.5" />
        <p className="text-xs leading-relaxed">
          Esta área exibe somente documentos já disponibilizados pelo contador.
        </p>
      </div>
    </div>
  );
}
