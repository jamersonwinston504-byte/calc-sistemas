import React, { useMemo, useRef, useState } from 'react';
import { UploadCloud, FileSpreadsheet, X, CheckCircle2 } from 'lucide-react';
import {
  buildCsvBlob,
  parseCsvBuffer,
  type CsvDelimiterOption,
  type CsvEncodingOption,
} from '../../utils/officeToolsHelper';
import { downloadBlobFile, formatBytes, stripExtension } from '../../utils/pdfToolsHelper';

const DELIMITER_LABELS: Record<';' | ',' | '\t' | '|', string> = {
  ';': 'Ponto e vírgula (;)',
  ',': 'Vírgula (,)',
  '\t': 'Tabulação (TAB)',
  '|': 'Pipe (|)',
};

export function CsvCleanerTool() {
  const [fileInfo, setFileInfo] = useState<{ name: string; size: number; buffer: ArrayBuffer } | null>(null);
  const [encoding, setEncoding] = useState<CsvEncodingOption>('auto');
  const [inputDelimiter, setInputDelimiter] = useState<CsvDelimiterOption>('auto');
  const [outputDelimiter, setOutputDelimiter] = useState<';' | ','>(';');
  const [trimCells, setTrimCells] = useState(true);
  const [skipEmptyLines, setSkipEmptyLines] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileLoaded = async (file: File) => {
    setError(null);
    const valid =
      file.type.includes('csv') ||
      file.type.includes('text') ||
      /\.(csv|txt|tsv)$/i.test(file.name);
    if (!valid) {
      setError('Formato não suportado. Selecione um arquivo .CSV ou .TXT.');
      return;
    }

    const buffer = await file.arrayBuffer();
    setFileInfo({ name: file.name, size: file.size, buffer });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files)[0];
    if (dropped) void handleFileLoaded(dropped);
  };

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) void handleFileLoaded(selected);
    e.target.value = '';
  };

  const parsed = useMemo(() => {
    if (!fileInfo) return null;
    return parseCsvBuffer(fileInfo.buffer, {
      encoding,
      delimiter: inputDelimiter,
      trimCells,
      skipEmptyLines,
    });
  }, [fileInfo, encoding, inputDelimiter, trimCells, skipEmptyLines]);

  const handleExport = () => {
    if (!fileInfo || !parsed || parsed.rows.length === 0) return;
    const [headers, ...body] = parsed.rows;
    const blob = buildCsvBlob(headers, body, outputDelimiter);
    downloadBlobFile(blob, `${stripExtension(fileInfo.name)}_excel.csv`);
  };

  const previewRows = parsed ? parsed.rows.slice(0, 25) : [];

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className="w-full h-44 border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/50 transition-colors rounded-xl flex flex-col items-center justify-center cursor-pointer"
      >
        <UploadCloud size={40} className="text-slate-400 mb-3" />
        <p className="text-sm font-bold text-slate-700">
          Clique para selecionar ou arraste um arquivo CSV / TXT
        </p>
        <p className="text-xs text-slate-400 font-medium mt-2">
          Corrige acentuação (Windows-1252 / UTF-8), separadores e prepara para abrir direto no Excel
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.txt,.tsv,text/csv,text/plain"
          className="hidden"
          onChange={handleSelect}
        />
      </div>

      {error && <div className="p-3 bg-red-50 text-red-600 text-xs font-bold rounded-xl">{error}</div>}

      {fileInfo && parsed && (
        <>
          <div className="flex justify-between items-center p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                <FileSpreadsheet size={15} className="text-blue-600" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate text-slate-700">{fileInfo.name}</p>
                <p className="text-[11px] text-slate-400 font-medium">
                  {formatBytes(fileInfo.size)} • {parsed.rows.length} linha(s) • {parsed.maxColumns} coluna(s)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFileInfo(null)}
              className="p-1.5 text-slate-400 hover:bg-slate-200 hover:text-red-500 rounded-lg transition-colors"
              title="Remover arquivo"
            >
              <X size={16} />
            </button>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2 text-xs text-emerald-800">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>
              Detectado: codificação <strong>{parsed.detectedEncoding.toUpperCase()}</strong> e separador{' '}
              <strong>{DELIMITER_LABELS[parsed.detectedDelimiter]}</strong>. Confira a prévia abaixo antes de exportar.
            </span>
          </div>

          {/* Configurações */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Codificação de Entrada</label>
              <select
                value={encoding}
                onChange={(e) => setEncoding(e.target.value as CsvEncodingOption)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="auto">Detectar automaticamente</option>
                <option value="utf-8">UTF-8</option>
                <option value="windows-1252">Windows-1252 / ANSI (ISO-8859-1)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Separador de Entrada</label>
              <select
                value={inputDelimiter}
                onChange={(e) => setInputDelimiter(e.target.value as CsvDelimiterOption)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="auto">Detectar automaticamente</option>
                <option value=";">Ponto e vírgula (;)</option>
                <option value=",">Vírgula (,)</option>
                <option value={'\t'}>Tabulação (TAB)</option>
                <option value="|">Pipe (|)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Separador de Saída</label>
              <select
                value={outputDelimiter}
                onChange={(e) => setOutputDelimiter(e.target.value as ';' | ',')}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
              >
                <option value=";">Ponto e vírgula (;) — Padrão Excel BR</option>
                <option value=",">Vírgula (,) — Padrão Internacional</option>
              </select>
            </div>

            <div className="md:col-span-3 flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trimCells}
                  onChange={(e) => setTrimCells(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Remover espaços extras nas extremidades das células
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipEmptyLines}
                  onChange={(e) => setSkipEmptyLines(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Remover linhas em branco
              </label>
            </div>
          </div>

          {/* Prévia da Tabela */}
          {previewRows.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Pré-visualização ({Math.min(25, parsed.rows.length)} de {parsed.rows.length} linhas)
                </span>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left border-collapse text-xs">
                  <tbody>
                    {previewRows.map((row, rowIdx) => (
                      <tr
                        key={rowIdx}
                        className={rowIdx === 0 ? 'bg-slate-100 font-bold text-slate-700' : 'border-t border-slate-100'}
                      >
                        <td className="py-2 px-3 text-slate-400 font-mono text-[10px] border-r border-slate-100">
                          {rowIdx + 1}
                        </td>
                        {Array.from({ length: parsed.maxColumns }).map((_, colIdx) => (
                          <td key={colIdx} className="py-2 px-3 whitespace-nowrap max-w-[240px] truncate">
                            {row[colIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handleExport}
              disabled={parsed.rows.length === 0}
              className="px-8 py-3 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 transition-all shadow-md shadow-blue-500/20"
            >
              Exportar CSV para Excel (UTF-8 BOM)
            </button>
          </div>
        </>
      )}
    </div>
  );
}
