import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, XCircle, Copy, FileSpreadsheet, Upload, Trash2 } from 'lucide-react';
import { buildCsvBlob, validateDocumentBatch } from '../../utils/officeToolsHelper';
import { downloadBlobFile } from '../../utils/pdfToolsHelper';

const KIND_LABELS = {
  CPF: 'CPF',
  CNPJ: 'CNPJ',
  CNPJ_ALFA: 'CNPJ Alfanumérico',
  CHAVE_NFE: 'Chave NF-e',
  DESCONHECIDO: 'Inválido',
} as const;

export function BatchValidatorTool() {
  const [rawInput, setRawInput] = useState('');
  const [copiedMessage, setCopiedMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => validateDocumentBatch(rawInput), [rawInput]);

  const summary = useMemo(() => {
    const valid = entries.filter((e) => e.isValid).length;
    const invalid = entries.filter((e) => !e.isValid).length;
    const duplicates = entries.filter((e) => e.isDuplicate).length;
    return { total: entries.length, valid, invalid, duplicates };
  }, [entries]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawInput(text);
    e.target.value = '';
  };

  const handleCopyValid = async () => {
    const validFormatted = entries.filter((e) => e.isValid && !e.isDuplicate).map((e) => e.formatted);
    if (validFormatted.length === 0) return;
    await navigator.clipboard.writeText(validFormatted.join('\n'));
    setCopiedMessage(`${validFormatted.length} registro(s) válido(s) copiado(s)!`);
    setTimeout(() => setCopiedMessage(null), 2500);
  };

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const headers = ['#', 'Informado', 'Tipo', 'Formatado', 'Status', 'Duplicado', 'Observacao'];
    const rows = entries.map((entry) => [
      entry.index,
      entry.raw,
      KIND_LABELS[entry.kind],
      entry.formatted,
      entry.isValid ? 'Valido' : 'Invalido',
      entry.isDuplicate ? 'Sim' : 'Nao',
      entry.reason,
    ]);
    downloadBlobFile(buildCsvBlob(headers, rows, ';'), 'validacao_documentos.csv');
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-700">
            Cole uma lista de CPFs, CNPJs (numérico ou alfanumérico) ou Chaves de NF-e
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-xs font-semibold text-slate-700 transition-colors"
            >
              <Upload size={13} /> Importar TXT/CSV
            </button>
            {rawInput && (
              <button
                type="button"
                onClick={() => setRawInput('')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
              >
                <Trash2 size={13} /> Limpar
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.csv,text/plain,text/csv"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>

        <textarea
          rows={6}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder={'Exemplo:\n11.222.333/0001-81\n12.ABC.345/01DE-35\n52998224725\n35240511222333000181550010000001231000001234'}
          className="w-full bg-white border border-slate-200 rounded-xl p-4 text-xs font-mono text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
        />
      </div>

      {entries.length > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Analisados</p>
              <p className="text-xl font-bold text-slate-800 mt-1">{summary.total}</p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-emerald-700 uppercase">Válidos</p>
              <p className="text-xl font-bold text-emerald-800 mt-1">{summary.valid}</p>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-red-700 uppercase">Inválidos</p>
              <p className="text-xl font-bold text-red-800 mt-1">{summary.invalid}</p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <p className="text-[11px] font-bold text-amber-700 uppercase">Duplicados</p>
              <p className="text-xl font-bold text-amber-800 mt-1">{summary.duplicates}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyValid()}
                disabled={summary.valid === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white text-xs font-bold transition-colors"
              >
                <Copy size={14} /> Copiar Válidos (Únicos)
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-blue-400 text-slate-700 text-xs font-bold transition-colors"
              >
                <FileSpreadsheet size={14} /> Exportar Relatório (CSV)
              </button>
            </div>

            {copiedMessage && (
              <span className="text-xs font-bold text-emerald-700">{copiedMessage}</span>
            )}
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Tipo</th>
                    <th className="py-3 px-4">Documento Formatado</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Observação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.map((entry) => (
                    <tr key={`${entry.index}-${entry.raw}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-slate-400">{entry.index}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                          {KIND_LABELS[entry.kind]}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-800">{entry.formatted}</td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-1.5">
                          {entry.isValid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 size={14} /> Válido
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-600 font-bold">
                              <XCircle size={14} /> Inválido
                            </span>
                          )}
                          {entry.isDuplicate && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Duplicado
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{entry.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
