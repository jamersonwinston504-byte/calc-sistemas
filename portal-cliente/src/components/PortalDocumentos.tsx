import { useMemo, useState } from 'react';
import {
  AlertTriangle, Building2, CalendarClock, Download, ExternalLink,
  FileCheck2, FileText, FolderOpen, Search, Upload,
} from 'lucide-react';
import type { SolicitacaoDocumento } from '../types';

interface DocumentoPortal {
  id: string;
  nome?: string;
  url?: string;
  category?: string;
  categoria?: string;
  dataVencimento?: string | null;
  tamanho?: number;
  tipo?: string;
  createdAt?: any;
  updatedAt?: any;
}

interface Props {
  documentos: DocumentoPortal[];
  solicitacoes: SolicitacaoDocumento[];
}

type Origem = 'escritorio' | 'cliente';
type Ordenacao = 'recentes' | 'nome' | 'vencimento';

interface ItemDocumento {
  id: string;
  nome: string;
  url: string;
  categoria: string;
  dataVencimento?: string | null;
  tamanho?: number;
  tipo?: string;
  criadoEm: number;
  origem: Origem;
  contexto?: string;
}

function timestampFrom(value: any): number {
  if (!value) return 0;
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatSize(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function dateLabel(timestamp: number): string | null {
  if (!timestamp) return null;
  return new Date(timestamp).toLocaleDateString('pt-BR');
}

function expirationInfo(date?: string | null) {
  if (!date) return null;
  const expiration = new Date(`${date}T00:00:00`);
  if (Number.isNaN(expiration.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((expiration.getTime() - today.getTime()) / 86400000);
  const formattedDate = expiration.toLocaleDateString('pt-BR');
  if (days < 0) return { days, formattedDate, label: 'Vencido', detail: `Venceu em ${formattedDate}`, cls: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]', textCls: 'text-[var(--m3-error)] font-semibold' };
  if (days === 0) return { days, formattedDate, label: 'Vence hoje', detail: `Vence em ${formattedDate}`, cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]', textCls: 'text-[var(--m3-warning)] font-semibold' };
  if (days <= 30) return { days, formattedDate, label: `Vence em ${days} dia${days === 1 ? '' : 's'}`, detail: `Vencimento: ${formattedDate}`, cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]', textCls: 'text-[var(--m3-warning)] font-semibold' };
  return { days, formattedDate, label: `Válido até ${formattedDate}`, detail: `Vencimento: ${formattedDate}`, cls: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]', textCls: 'text-[var(--m3-on-surface-variant)] font-medium' };
}

export default function PortalDocumentos({ documentos, solicitacoes }: Props) {
  const [origem, setOrigem] = useState<Origem>('escritorio');
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('todas');
  const [ordenacao, setOrdenacao] = useState<Ordenacao>('recentes');

  const items = useMemo<ItemDocumento[]>(() => {
    const officeItems = documentos
      .filter(item => Boolean(item.url))
      .map(item => ({
        id: `ged-${item.id}`,
        nome: item.nome || 'Documento',
        url: item.url || '',
        categoria: item.category || item.categoria || 'Outros',
        dataVencimento: item.dataVencimento,
        tamanho: item.tamanho,
        tipo: item.tipo,
        criadoEm: timestampFrom(item.createdAt || item.updatedAt),
        origem: 'escritorio' as const,
      }));

    const clientItems = solicitacoes
      .filter(item => Boolean(item.arquivoUrl && item.arquivoNome))
      .map(item => ({
        id: `solicitacao-${item.id}`,
        nome: item.arquivoNome || 'Documento enviado',
        url: item.arquivoUrl || '',
        categoria: item.categoria || 'Solicitações',
        tamanho: undefined,
        tipo: undefined,
        criadoEm: timestampFrom(item.respondidoEm || item.updatedAt),
        origem: 'cliente' as const,
        contexto: item.titulo,
      }));
    return [...officeItems, ...clientItems];
  }, [documentos, solicitacoes]);

  const officeItems = items.filter(item => item.origem === 'escritorio');
  const clientItems = items.filter(item => item.origem === 'cliente');
  const expiring = officeItems.filter(item => {
    const info = expirationInfo(item.dataVencimento);
    return info && info.days <= 30;
  }).length;
  const totalCategories = new Set(officeItems.map(item => item.categoria)).size;

  const sourceItems = origem === 'escritorio' ? officeItems : clientItems;
  const categories = Array.from(new Set(sourceItems.map(item => item.categoria))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const filtered = useMemo(() => {
    const term = busca.trim().toLocaleLowerCase('pt-BR');
    return sourceItems
      .filter(item => categoria === 'todas' || item.categoria === categoria)
      .filter(item => !term || `${item.nome} ${item.categoria} ${item.contexto || ''}`.toLocaleLowerCase('pt-BR').includes(term))
      .sort((a, b) => {
        if (ordenacao === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
        if (ordenacao === 'vencimento') return String(a.dataVencimento || '9999-12-31').localeCompare(String(b.dataVencimento || '9999-12-31'));
        return b.criadoEm - a.criadoEm;
      });
  }, [sourceItems, busca, categoria, ordenacao]);

  const changeOrigin = (next: Origem) => {
    setOrigem(next);
    setCategoria('todas');
    setBusca('');
  };

  return (
    <div className="space-y-5">
      {/* Faixa Unificada de KPIs M3 */}
      <div className="m3-kpi-strip">
        <div className="grid grid-cols-3 divide-x divide-[#eef2f6]">
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-[#747775]">Disponíveis</p>
            <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[var(--m3-primary)] tabular-nums">{officeItems.length}</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-[#747775]">A vencer / vencidos</p>
            <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${expiring ? 'text-[var(--m3-warning)]' : 'text-[var(--m3-success)]'}`}>
              {expiring}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-[#747775]">Categorias</p>
            <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">{totalCategories}</p>
          </div>
        </div>
      </div>

      {/* Filtros e Grade */}
      <div className="m3-card overflow-hidden">
        <div className="border-b border-[#eef2f6] p-4 sm:px-5 space-y-3.5">
          <div className="inline-flex w-full overflow-x-auto rounded-full bg-[var(--m3-surface-low)] p-1 sm:w-fit">
            <button
              type="button"
              onClick={() => changeOrigin('escritorio')}
              className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-xs transition-all tabular-nums sm:flex-none ${
                origem === 'escritorio'
                  ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-[var(--m3-on-surface-variant)] font-medium'
              }`}
            >
              <Building2 size={14} /> Escritório ({officeItems.length})
            </button>
            <button
              type="button"
              onClick={() => changeOrigin('cliente')}
              className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-xs transition-all tabular-nums sm:flex-none ${
                origem === 'cliente'
                  ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-[var(--m3-on-surface-variant)] font-medium'
              }`}
            >
              <Upload size={14} /> Enviados por mim ({clientItems.length})
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[minmax(0,1fr)_auto_auto]">
            <div className="relative min-w-0">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775] pointer-events-none" />
              <input
                value={busca}
                onChange={event => setBusca(event.target.value)}
                placeholder="Buscar por nome, categoria ou solicitação..."
                className="m3-input-pill w-full pl-10 pr-4"
              />
            </div>
            <select value={categoria} onChange={event => setCategoria(event.target.value)} className="m3-select-pill">
              <option value="todas">Todas as categorias</option>
              {categories.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            <select value={ordenacao} onChange={event => setOrdenacao(event.target.value as Ordenacao)} className="m3-select-pill">
              <option value="recentes">Mais recentes</option>
              <option value="nome">Nome A–Z</option>
              {origem === 'escritorio' && <option value="vencimento">Próximos do vencimento</option>}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[#747775]">
              <FolderOpen size={24} />
            </div>
            <p className="mt-3.5 text-sm font-semibold text-[var(--m3-on-surface)]">
              {busca || categoria !== 'todas' ? 'Nenhum documento encontrado' : origem === 'escritorio' ? 'Nenhum documento compartilhado' : 'Nenhum documento enviado'}
            </p>
            <p className="mt-1 text-xs text-[#747775]">
              {busca || categoria !== 'todas' ? 'Altere os filtros ou tente outro termo.' : origem === 'escritorio' ? 'Os arquivos liberados pelo escritório aparecerão aqui.' : 'Os documentos respondidos nas solicitações aparecerão aqui.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 p-4 sm:p-5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(item => {
              const expiration = expirationInfo(item.dataVencimento);
              const size = formatSize(item.tamanho);
              const created = dateLabel(item.criadoEm);
              return (
                <article key={item.id} className="group flex min-h-44 flex-col rounded-2xl bg-[var(--m3-surface)] p-4 transition-all hover:bg-[var(--m3-surface-low)]/80">
                  <div className="flex items-start justify-between gap-3">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      item.origem === 'cliente'
                        ? 'bg-violet-100 text-violet-700'
                        : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                    }`}>
                      {item.origem === 'cliente' ? <FileCheck2 size={18} /> : <FileText size={18} />}
                    </div>
                    {expiration ? (
                      <span
                        title={expiration.detail}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${expiration.cls}`}
                      >
                        <CalendarClock size={11} /> {expiration.label}
                      </span>
                    ) : (
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#747775]">
                        Uso permanente
                      </span>
                    )}
                  </div>
                  <div className="mt-3 min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--m3-on-surface)] group-hover:text-[var(--m3-primary)] transition-colors" title={item.nome}>
                      {item.nome}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#747775]">{item.categoria}</p>
                    {expiration && (
                      <p className={`mt-1.5 text-xs tabular-nums ${expiration.textCls}`}>
                        {expiration.detail}
                      </p>
                    )}
                    {item.contexto && <p className="mt-1.5 line-clamp-2 text-xs text-[var(--m3-on-surface-variant)]">Resposta para: {item.contexto}</p>}
                    <div className="mt-2 flex flex-wrap gap-x-3 text-[11px] text-[#747775] tabular-nums">
                      {created && <span>Adicionado em {created}</span>}
                      {size && <span>{size}</span>}
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-[#e5eaf2] pt-3">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="m3-btn-filled flex-1 h-9 text-xs"
                    >
                      <ExternalLink size={13} /> Abrir
                    </a>
                    <a
                      href={item.url}
                      download={item.nome}
                      className="m3-btn-outlined h-9 w-9 !p-0 shrink-0"
                      title="Baixar documento"
                    >
                      <Download size={14} />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {expiring > 0 && origem === 'escritorio' && (
          <div className="flex items-start gap-2.5 bg-[var(--m3-warning-container)] px-5 py-3 text-xs text-[#7A4100]">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span>
              {expiring} documento{expiring === 1 ? '' : 's'} vencido{expiring === 1 ? '' : 's'} ou com vencimento nos próximos 30 dias. Fale com o escritório caso precise de renovação.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
