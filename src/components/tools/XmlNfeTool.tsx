import React, { useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Trash2,
  AlertTriangle,
  FileCode2,
} from 'lucide-react';
import {
  buildNfeGroupSummaryCsvBlob,
  buildNfeItemsCsvBlob,
  buildNfeSummaryCsvBlob,
  formatChaveAcesso,
  formatNcm,
  parseNfeXmlFiles,
  summarizeNfeByCfop,
  summarizeNfeByNcm,
  type NfeFiscalGroupSummary,
  type NfeParseFailure,
  type ParsedNfeDocument,
} from '../../utils/officeToolsHelper';
import { downloadBlobFile } from '../../utils/pdfToolsHelper';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

type XmlViewTab = 'notas' | 'cfop' | 'ncm';

function FiscalGroupSummaryTable({
  rows,
  mode,
}: {
  rows: NfeFiscalGroupSummary[];
  mode: 'cfop' | 'ncm';
}) {
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
              <th className="py-3 px-4">{mode === 'cfop' ? 'CFOP' : 'NCM'}</th>
              <th className="py-3 px-4">{mode === 'cfop' ? 'CST / CSOSN' : 'CFOPs Vinculados'}</th>
              <th className="py-3 px-4 text-right">Notas</th>
              <th className="py-3 px-4 text-right">Itens</th>
              <th className="py-3 px-4 text-right">Qtd. Total</th>
              <th className="py-3 px-4 text-right">ICMS</th>
              <th className="py-3 px-4 text-right">IPI</th>
              <th className="py-3 px-4 text-right">Valor Produtos</th>
              <th className="py-3 px-4 text-right">% Part.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.map((row) => (
              <tr key={row.key} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                  {mode === 'ncm' ? formatNcm(row.key) : row.key}
                </td>
                <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                  {row.relatedCodes.length > 0 ? row.relatedCodes.join(', ') : '-'}
                </td>
                <td className="py-3 px-4 text-right text-slate-600">{row.notasCount}</td>
                <td className="py-3 px-4 text-right text-slate-600">{row.itensCount}</td>
                <td className="py-3 px-4 text-right text-slate-600">
                  {row.quantidadeTotal.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}
                </td>
                <td className="py-3 px-4 text-right text-slate-600 whitespace-nowrap">
                  {currencyFormatter.format(row.valorIcms)}
                </td>
                <td className="py-3 px-4 text-right text-slate-600 whitespace-nowrap">
                  {currencyFormatter.format(row.valorIpi)}
                </td>
                <td className="py-3 px-4 text-right font-bold text-slate-800 whitespace-nowrap">
                  {currencyFormatter.format(row.valorTotal)}
                </td>
                <td className="py-3 px-4 text-right text-slate-600 whitespace-nowrap">
                  {row.percentual.toFixed(1).replace('.', ',')}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function XmlNfeTool() {
  const [docs, setDocs] = useState<ParsedNfeDocument[]>([]);
  const [failures, setFailures] = useState<NfeParseFailure[]>([]);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<XmlViewTab>('notas');
  const [isParsing, setIsParsing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFilesAdded = async (incoming: File[]) => {
    const xmlFiles = incoming.filter(
      (f) => f.type === 'text/xml' || f.type === 'application/xml' || /\.xml$/i.test(f.name)
    );
    const ignoredCount = incoming.length - xmlFiles.length;
    const ignoredFailures: NfeParseFailure[] =
      ignoredCount > 0
        ? [{ fileName: `${ignoredCount} arquivo(s)`, reason: 'Formato não suportado. Envie apenas arquivos .XML.' }]
        : [];

    if (xmlFiles.length === 0) {
      setFailures(ignoredFailures);
      return;
    }

    setIsParsing(true);
    try {
      const { parsed, failures: parseFailures } = await parseNfeXmlFiles(xmlFiles);
      setDocs((prev) => [...prev, ...parsed]);
      setFailures([...ignoredFailures, ...parseFailures]);
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    void handleFilesAdded(Array.from(e.dataTransfer.files));
  };

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void handleFilesAdded(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const removeDoc = (id: string) => {
    setDocs((prev) => prev.filter((d) => d.id !== id));
    if (expandedDocId === id) setExpandedDocId(null);
  };

  const clearAll = () => {
    setDocs([]);
    setFailures([]);
    setExpandedDocId(null);
    setActiveTab('notas');
  };

  const totals = useMemo(
    () =>
      docs.reduce(
        (acc, doc) => ({
          totalNotas: acc.totalNotas + doc.valorTotal,
          totalProdutos: acc.totalProdutos + doc.valorProdutos,
          totalIcms: acc.totalIcms + doc.valorIcms,
          totalItens: acc.totalItens + doc.itens.length,
        }),
        { totalNotas: 0, totalProdutos: 0, totalIcms: 0, totalItens: 0 }
      ),
    [docs]
  );

  const cfopSummary = useMemo(() => summarizeNfeByCfop(docs), [docs]);
  const ncmSummary = useMemo(() => summarizeNfeByNcm(docs), [docs]);

  return (
    <div className="space-y-6">
      {/* Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className="w-full h-44 border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/50 transition-colors rounded-xl flex flex-col items-center justify-center cursor-pointer"
      >
        <UploadCloud size={40} className="text-slate-400 mb-3" />
        <p className="text-sm font-bold text-slate-700">
          {isParsing ? 'Lendo arquivos XML...' : 'Clique ou arraste um ou mais XMLs de NF-e / NFC-e'}
        </p>
        <p className="text-xs text-slate-400 font-medium mt-2">
          Extração local de notas, resumo por CFOP/NCM, impostos e itens para Excel (CSV)
        </p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".xml,text/xml,application/xml"
          className="hidden"
          onChange={handleSelect}
        />
      </div>

      {failures.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
            <AlertTriangle size={15} /> Alguns arquivos não puderam ser processados:
          </div>
          {failures.map((f, idx) => (
            <p key={idx} className="text-xs text-amber-700 pl-6">
              • <span className="font-semibold">{f.fileName}:</span> {f.reason}
            </p>
          ))}
        </div>
      )}

      {docs.length > 0 && (
        <>
          {/* Cards de Resumo */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">XMLs Carregados</p>
              <p className="text-xl font-bold text-slate-800 mt-1">{docs.length}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{totals.totalItens} itens no total</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Total Produtos</p>
              <p className="text-xl font-bold text-slate-800 mt-1">
                {currencyFormatter.format(totals.totalProdutos)}
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Total ICMS</p>
              <p className="text-xl font-bold text-slate-800 mt-1">
                {currencyFormatter.format(totals.totalIcms)}
              </p>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-blue-700 uppercase">Valor Total das NFs</p>
              <p className="text-xl font-bold text-blue-800 mt-1">
                {currencyFormatter.format(totals.totalNotas)}
              </p>
            </div>
          </div>

          {/* Barra de Exportação */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadBlobFile(buildNfeSummaryCsvBlob(docs), 'nfe_resumo.csv')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow-sm"
              >
                <FileSpreadsheet size={15} /> Resumo Notas (CSV)
              </button>
              <button
                type="button"
                onClick={() => downloadBlobFile(buildNfeItemsCsvBlob(docs), 'nfe_itens_detalhados.csv')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-blue-400 text-slate-700 text-xs font-bold transition-colors"
              >
                <FileSpreadsheet size={15} /> Itens Detalhados (CSV)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlobFile(buildNfeGroupSummaryCsvBlob(cfopSummary, 'cfop'), 'nfe_resumo_cfop.csv')
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-blue-400 text-slate-700 text-xs font-bold transition-colors"
              >
                <FileSpreadsheet size={15} /> Resumo CFOP (CSV)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlobFile(buildNfeGroupSummaryCsvBlob(ncmSummary, 'ncm'), 'nfe_resumo_ncm.csv')
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-blue-400 text-slate-700 text-xs font-bold transition-colors"
              >
                <FileSpreadsheet size={15} /> Resumo NCM (CSV)
              </button>
            </div>

            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 transition-colors"
            >
              <Trash2 size={14} /> Limpar Lista
            </button>
          </div>

          {/* Abas de Visualização */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'notas' as XmlViewTab, label: `Notas Fiscais (${docs.length})` },
              { id: 'cfop' as XmlViewTab, label: `Resumo por CFOP (${cfopSummary.length})` },
              { id: 'ncm' as XmlViewTab, label: `Resumo por NCM (${ncmSummary.length})` },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-600'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Conteúdo da Aba Selecionada */}
          {activeTab === 'cfop' && <FiscalGroupSummaryTable rows={cfopSummary} mode="cfop" />}
          {activeTab === 'ncm' && <FiscalGroupSummaryTable rows={ncmSummary} mode="ncm" />}

          {activeTab === 'notas' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                      <th className="py-3 px-4">NF / Série</th>
                      <th className="py-3 px-4">Emissão</th>
                      <th className="py-3 px-4">Emitente</th>
                      <th className="py-3 px-4">Destinatário</th>
                      <th className="py-3 px-4 text-right">ICMS</th>
                      <th className="py-3 px-4 text-right">Valor NF</th>
                      <th className="py-3 px-4 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {docs.map((doc) => {
                      const isExpanded = expandedDocId === doc.id;
                      return (
                        <React.Fragment key={doc.id}>
                          <tr className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <FileCode2 size={14} className="text-blue-600 shrink-0" />
                                <div>
                                  <p className="font-bold text-slate-800">
                                    Nº {doc.numero}{' '}
                                    <span className="text-slate-400 font-normal">Série {doc.serie}</span>
                                  </p>
                                  <p className="text-[10px] text-slate-400">Mod. {doc.modelo}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{doc.dataEmissao}</td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-800 max-w-[200px] truncate">{doc.emitenteNome}</p>
                              <p className="text-[11px] text-slate-400">{doc.emitenteDocumento}</p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-800 max-w-[200px] truncate">
                                {doc.destinatarioNome}
                              </p>
                              <p className="text-[11px] text-slate-400">{doc.destinatarioDocumento}</p>
                            </td>
                            <td className="py-3 px-4 text-right text-slate-600 whitespace-nowrap">
                              {currencyFormatter.format(doc.valorIcms)}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-slate-800 whitespace-nowrap">
                              {currencyFormatter.format(doc.valorTotal)}
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-semibold transition-colors"
                                >
                                  {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                  Itens ({doc.itens.length})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeDoc(doc.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Remover XML"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/80">
                              <td colSpan={7} className="p-4">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                                  <span>
                                    <strong>Natureza:</strong> {doc.naturezaOperacao}
                                  </span>
                                  <span className="font-mono">
                                    <strong>Chave:</strong> {formatChaveAcesso(doc.chaveAcesso) || '-'}
                                  </span>
                                </div>
                                <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                                  <table className="w-full text-left border-collapse text-[11px]">
                                    <thead>
                                      <tr className="bg-slate-100 text-slate-600 font-bold">
                                        <th className="py-2 px-3">#</th>
                                        <th className="py-2 px-3">Código</th>
                                        <th className="py-2 px-3">Descrição</th>
                                        <th className="py-2 px-3">NCM</th>
                                        <th className="py-2 px-3">CFOP</th>
                                        <th className="py-2 px-3">CST/CSOSN</th>
                                        <th className="py-2 px-3 text-right">Qtd.</th>
                                        <th className="py-2 px-3 text-right">Unit.</th>
                                        <th className="py-2 px-3 text-right">Total</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {doc.itens.map((item) => (
                                        <tr key={`${doc.id}-${item.numeroItem}`}>
                                          <td className="py-2 px-3 text-slate-400">{item.numeroItem}</td>
                                          <td className="py-2 px-3 font-mono text-slate-600">{item.codigo}</td>
                                          <td className="py-2 px-3 text-slate-800 font-medium">{item.descricao}</td>
                                          <td className="py-2 px-3 font-mono">{item.ncm}</td>
                                          <td className="py-2 px-3 font-mono">{item.cfop}</td>
                                          <td className="py-2 px-3 font-mono">{item.cst}</td>
                                          <td className="py-2 px-3 text-right">
                                            {item.quantidade.toLocaleString('pt-BR')} {item.unidade}
                                          </td>
                                          <td className="py-2 px-3 text-right">
                                            {currencyFormatter.format(item.valorUnitario)}
                                          </td>
                                          <td className="py-2 px-3 text-right font-bold text-slate-800">
                                            {currencyFormatter.format(item.valorTotal)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
