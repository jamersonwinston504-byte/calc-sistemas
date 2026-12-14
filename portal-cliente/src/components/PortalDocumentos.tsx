import { useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowUpDown, Building2, CalendarClock, Download, ExternalLink,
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
  if (days < 0) return { days, label: 'Vencido', cls: 'border-rose-200 bg-rose-50 text-rose-700' };
  if (days === 0) return { days, label: 'Vence hoje', cls: 'border-amber-200 bg-amber-50 text-amber-700' };
  if (days <= 30) return { days, label: `${days} dia${days === 1 ? '' : 's'}`, cls: 'border-amber-200 bg-amber-50 text-amber-700' };
  return { days, label: new Date(`${date}T00:00:00`).toLocaleDateString('pt-BR'), cls: 'border-slate-200 bg-slate-50 text-slate-600' };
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
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div>
          <p className="text-xs font-bold text-blue-600">PASTA DIGITAL</p>
          <h3 className="mt-1 text-xl font-bold text-slate-900">Documentos da empresa</h3>
          <p className="mt-1 text-sm text-slate-500">Encontre arquivos compartilhados pelo escritório e acompanhe documentos enviados por você.</p>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 sm:p-4">
            <p className="text-[10px] font-bold text-blue-600 sm:text-xs">Disponíveis</p>
            <p className="mt-1 text-xl font-bold text-blue-900 sm:text-2xl">{officeItems.length}</p>
          </div>
          <div className={`rounded-lg border p-3 sm:p-4 ${expiring ? 'border-amber-100 bg-amber-50' : 'border-emerald-100 bg-emerald-50'}`}>
            <p className={`text-[10px] font-bold sm:text-xs ${expiring ? 'text-amber-600' : 'text-emerald-600'}`}>Validade</p>
            <p className={`mt-1 text-xl font-bold sm:text-2xl ${expiring ? 'text-amber-900' : 'text-emerald-900'}`}>{expiring}</p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 sm:p-4">
            <p className="text-[10px] font-bold text-slate-500 sm:text-xs">Categorias</p>
            <p className="mt-1 text-xl font-bold text-slate-800 sm:text-2xl">{totalCategories}</p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-4 sm:px-6">
          <div className="flex w-full overflow-x-auto rounded-lg bg-slate-100 p-1 sm:w-fit">
            <button onClick={() => changeOrigin('escritorio')} className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2.5 text-xs font-bold transition sm:flex-none ${origem === 'escritorio' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}>
              <Building2 size={14} /> Escritório ({officeItems.length})
            </button>
            <button onClick={() => changeOrigin('cliente')} className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2.5 text-xs font-bold transition sm:flex-none ${origem === 'cliente' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}>
              <Upload size={14} /> Enviados por mim ({clientItems.length})
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-[1fr_190px_170px]">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={busca} onChange={event => setBusca(event.target.value)} placeholder="Buscar por nome, categoria ou solicitação..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-blue-400 focus:bg-white" />
            </div>
            <select value={categoria} onChange={event => setCategoria(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 outline-none focus:border-blue-400">
              <option value="todas">Todas as categorias</option>
              {categories.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            <div className="relative">
              <ArrowUpDown size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select value={ordenacao} onChange={event => setOrdenacao(event.target.value as Ordenacao)} className="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs font-semibold text-slate-600 outline-none focus:border-blue-400">
                <option value="recentes">Mais recentes</option>
                <option value="nome">Nome A–Z</option>
                {origem === 'escritorio' && <option value="vencimento">Próximos do vencimento</option>}
              </select>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-50 text-slate-300"><FolderOpen size={28} /></div>
            <p className="mt-4 font-bold text-slate-800">{busca || categoria !== 'todas' ? 'Nenhum documento encontrado' : origem === 'escritorio' ? 'Nenhum documento compartilhado' : 'Nenhum documento enviado'}</p>
            <p className="mt-1 text-sm text-slate-500">{busca || categoria !== 'todas' ? 'Altere os filtros ou tente outro termo.' : origem === 'escritorio' ? 'Os arquivos liberados pelo escritório aparecerão aqui.' : 'Os documentos respondidos nas solicitações aparecerão aqui.'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 p-4 sm:p-6 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(item => {
              const expiration = expirationInfo(item.dataVencimento);
              const size = formatSize(item.tamanho);
              const created = dateLabel(item.criadoEm);
              return (
                <article key={item.id} className="group flex min-h-44 flex-col rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-200 hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.origem === 'cliente' ? 'bg-violet-50 text-violet-600' : 'bg-blue-50 text-blue-600'}`}>
                      {item.origem === 'cliente' ? <FileCheck2 size={20} /> : <FileText size={20} />}
                    </div>
                    {expiration ? (
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] font-bold ${expiration.cls}`}><CalendarClock size={11} /> {expiration.label}</span>
                    ) : (
                      <span className="rounded-full border border-slate-100 bg-slate-50 px-2 py-1 text-[9px] font-bold text-slate-400">Uso permanente</span>
                    )}
                  </div>
                  <div className="mt-3 min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-bold leading-snug text-slate-800 group-hover:text-blue-700" title={item.nome}>{item.nome}</p>
                    <p className="mt-1 text-[10px] font-bold text-slate-400">{item.categoria}</p>
                    {item.contexto && <p className="mt-2 line-clamp-2 text-[11px] text-slate-500">Resposta para: {item.contexto}</p>}
                    <div className="mt-2 flex flex-wrap gap-x-3 text-[10px] font-medium text-slate-400">
                      {created && <span>Adicionado em {created}</span>}
                      {size && <span>{size}</span>}
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-[10px] font-bold text-white transition hover:bg-blue-700"><ExternalLink size={13} /> Abrir</a>
                    <a href={item.url} download={item.nome} className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600" title="Baixar documento"><Download size={14} /></a>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {expiring > 0 && origem === 'escritorio' && (
          <div className="flex items-start gap-2 border-t border-amber-100 bg-amber-50 px-5 py-3 text-xs text-amber-800">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {expiring} documento{expiring === 1 ? '' : 's'} vencido{expiring === 1 ? '' : 's'} ou com vencimento nos próximos 30 dias. Fale com o escritório caso precise de renovação.
          </div>
        )}
      </div>
    </div>
  );
}
