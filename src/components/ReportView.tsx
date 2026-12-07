import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Globe, Printer } from 'lucide-react';
import { ReportData, Page, OfficeData } from '../types';
import { enviarMemoriaCalculoParaPortal } from '../services/memoriasCalculoPortalService';

interface ReportViewProps {
  onBack: () => void;
  onNavigate: (page: Page, data?: ReportData) => void;
  data: ReportData | null;
  officeLogo: string | null;
  officeData: OfficeData | null;
  officeId?: string;
}

export default function ReportView({ onBack, onNavigate, data, officeLogo, officeData, officeId }: ReportViewProps) {
  const [enviandoPortal, setEnviandoPortal] = useState(false);
  const [portalStatus, setPortalStatus] = useState<'idle' | 'ok' | 'erro'>('idle');
  const [portalErro, setPortalErro] = useState('');
  // Se não houver dados ou os dados não forem um objeto válido, não renderiza nada
  if (!data || typeof data !== 'object' || !data.company) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-6">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 flex flex-col items-center gap-4 max-w-md text-center">
          <div className="size-16 bg-amber-50 rounded-full flex items-center justify-center text-amber-500">
            <span className="material-symbols-outlined text-3xl">warning</span>
          </div>
          <h2 className="text-xl font-bold text-slate-800">Dados Indisponíveis</h2>
          <p className="text-slate-500">Não foi possível carregar os detalhes desta simulação. Os dados podem estar corrompidos ou incompletos.</p>
          <button 
            onClick={onBack}
            className="mt-2 px-6 py-2 bg-slate-900 text-white rounded-lg font-bold hover:bg-slate-800 transition-all"
          >
            Voltar
          </button>
        </div>
      </div>
    );
  }

  const safeOfficeData = officeData || { companyName: 'CALC', cnpj: '', logradouro: '', numero: '', bairro: '', cidade: '', uf: '' };

  // Forçar sempre modo light na visualização do relatório para garantir cores de impressão
  useEffect(() => {
    const htmlEl = document.documentElement;
    const wasDark = htmlEl.classList.contains('dark');
    if (wasDark) {
      htmlEl.classList.remove('dark');
    }
    return () => {
      if (wasDark) htmlEl.classList.add('dark');
    };
  }, []);

  const formatarValorBaseadoNoTipo = (valor: number | string | undefined, tipo?: 'moeda' | 'dias' | 'percentual' | 'indice' | 'numero'): string => {
    if (valor === undefined || valor === null || valor === '') return '-';

    let num: number;
    if (typeof valor === 'string') {
      const stripped = String(valor).replace(/^R\$\s*/i, '').trim();
      if (/[a-zA-Z%\/]/.test(stripped)) return String(valor);
      const normalized = stripped.replace(/\./g, '').replace(',', '.');
      num = parseFloat(normalized);
      if (isNaN(num)) return String(valor);
    } else {
      num = valor;
    }
    if (isNaN(num)) return String(valor);

    switch (tipo) {
      case 'dias':
        return `${num} Dias`;
      case 'percentual':
        return `${num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
      case 'indice':
        return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
      case 'numero':
        return num.toString();
      case 'moeda':
      default:
        return `R$ ${num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  };

  const rawSummaryCards = data.resumoCards ?? data.summaryCards;
  const summaryCards = Array.isArray(rawSummaryCards) ? rawSummaryCards : [
    { title: 'Proventos Totais', value: data.summary?.proventos ?? 0, formatType: 'moeda' as const, subtitle: 'Créditos', colorType: 'green' as const, icon: 'trending_up' },
    { title: 'Descontos Totais', value: data.summary?.descontos ?? 0, formatType: 'moeda' as const, subtitle: 'Débitos', colorType: 'red' as const, icon: 'trending_down' },
    { title: 'Saldo Líquido', value: data.summary?.saldo ?? 0, formatType: 'moeda' as const, subtitle: 'A Receber', colorType: 'blue' as const, icon: 'payments' },
  ];

  const cardStyles: Record<string, { bg: string; border: string; label: string; value: string; sub: string }> = {
    green: { bg: 'bg-emerald-50/60', border: 'border-emerald-100', label: 'text-emerald-600', value: 'text-emerald-700', sub: 'text-emerald-500' },
    red: { bg: 'bg-rose-50/60', border: 'border-rose-100', label: 'text-rose-600', value: 'text-rose-700', sub: 'text-rose-500' },
    orange: { bg: 'bg-orange-50/60', border: 'border-orange-100', label: 'text-orange-600', value: 'text-orange-700', sub: 'text-orange-500' },
    blue: { bg: 'bg-blue-50/60', border: 'border-blue-100', label: 'text-blue-600', value: 'text-blue-700', sub: 'text-blue-500' },
    neutral: { bg: 'bg-slate-50', border: 'border-slate-200', label: 'text-slate-500', value: 'text-slate-800', sub: 'text-slate-400' },
  };

  const tableTitle = data.tableTitle ?? 'MEMÓRIA DE CÁLCULO';
  let defaultHeaders = ['Código', 'Descrição da Verba', 'Proventos (R$)', 'Descontos (R$)'];
  if (data.module === 'gestao' || data.module === 'fiscal') {
    defaultHeaders = ['Código', 'Descrição / Parâmetro', 'Valor / Resultado'];
  }
  
  const tableHeaders = Array.isArray(data.tableHeaders) ? data.tableHeaders : defaultHeaders;

  const tableRows: (string | number | { valor: number | string, format: any })[][] = Array.isArray(data.tableRows) 
    ? data.tableRows 
    : (Array.isArray(data.items) ? data.items : []).map(item => {
        if (!item) return ['', '', ''];
        if (data.module === 'gestao' || data.module === 'fiscal') {
          const valorParaExibir = item.resultado ?? item.proventos ?? item.descontos ?? '';
          return [
            item.code || '',
            item.description || '',
            { valor: valorParaExibir, format: item.formatType }
          ];
        }
        return [
          item.code || '',
          item.description || '',
          { valor: item.proventos ?? '', format: item.formatType || 'moeda' },
          { valor: item.descontos ?? '', format: item.formatType || 'moeda' }
        ];
      });

  const isMonetaryCol = (header: string) => header.includes('R$') || header.toLowerCase().includes('valor');

  const handleEnviarPortal = async () => {
    if (!data || !officeId) return;
    setEnviandoPortal(true);
    setPortalErro('');
    setPortalStatus('idle');
    try {
      await enviarMemoriaCalculoParaPortal(data, officeId);
      setPortalStatus('ok');
      setTimeout(() => setPortalStatus('idle'), 3000);
    } catch (e: any) {
      setPortalErro(e?.message || 'Nao foi possivel enviar para o portal.');
      setPortalStatus('erro');
    } finally {
      setEnviandoPortal(false);
    }
  };

  const handlePrint = () => {
    const reportElement = document.querySelector('.report-print-page');
    if (!reportElement) {
      window.print();
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.print();
      return;
    }

    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((node) => node.outerHTML)
      .join('\n');

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <base href="${window.location.origin}/" />
          ${styles}
          <style>
            html,
            body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              color-scheme: light !important;
            }

            body {
              display: block !important;
            }

            .print-document {
              background: #ffffff !important;
              padding: 0 !important;
            }

            .report-print-page {
              margin: 0 auto !important;
              box-shadow: none !important;
            }
          </style>
        </head>
        <body>
          <div class="print-document">
            ${reportElement.outerHTML}
          </div>
          <script>
            window.onload = function () {
              setTimeout(function () {
                window.print();
              }, 250);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="report-print-root fixed inset-0 z-[9999] bg-slate-100 overflow-y-auto print:static print:z-auto print:bg-white print:overflow-visible print:p-0">
      <div className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center no-print shadow-sm">
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg hover:bg-slate-200 transition-all text-xs sm:text-sm"
          >
            <ArrowLeft size={18} />
            Voltar para Edição
          </button>
          <div className="h-6 w-px bg-slate-200 mx-2" />
          <h2 className="text-sm font-bold text-slate-900 hidden md:block">Visualização do Relatório</h2>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
          {portalStatus === 'erro' && (
            <span className="text-[11px] font-bold text-rose-600 max-w-[260px] truncate" title={portalErro}>
              {portalErro}
            </span>
          )}
          {!data.hidePortalButton && (
            <button
              onClick={handleEnviarPortal}
              disabled={enviandoPortal || !officeId}
              className="bg-emerald-600 text-white px-6 py-3 rounded-lg font-bold text-xs hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-200 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto"
            >
              {portalStatus === 'ok' ? <Check size={16} /> : <Globe size={16} />}
              {enviandoPortal ? 'Enviando...' : portalStatus === 'ok' ? 'Enviado' : 'Enviar ao Portal'}
            </button>
          )}
          <button
            onClick={handlePrint}
            className="bg-blue-600 text-white px-8 py-3 rounded-lg font-bold text-xs hover:bg-blue-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-200 w-full sm:w-auto"
          >
            <Printer size={16} />
            Imprimir Documento
          </button>
        </div>
      </div>

      <div className="report-print-page max-w-4xl mx-auto my-4 sm:my-8 bg-white p-4 sm:p-8 md:p-12 shadow-2xl rounded-sm print:m-0 print:p-0 print:shadow-none print:w-full print:max-w-none">
        <header className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-start mb-6">
          <div className="flex items-center gap-4">
            <div className={`bg-white rounded-lg transition-all duration-300 ${officeLogo ? 'size-20 border border-slate-100 overflow-hidden' : 'w-32 h-16'}`}>
              <img src={officeLogo || "/logo.svg?v=2"} alt="Logo" className="w-full h-full object-contain" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xl font-bold text-slate-900 leading-none">
                {safeOfficeData.companyName ? safeOfficeData.companyName.toUpperCase() : 'CALC'}
              </h1>
              {safeOfficeData.cnpj && (
                <p className="text-[10px] font-bold text-slate-500 mt-1">
                  CNPJ: {safeOfficeData.cnpj}
                </p>
              )}
              {(safeOfficeData.logradouro || safeOfficeData.cidade) && (
                <p className="text-[9px] font-bold text-slate-400 mt-0.5">
                  {[safeOfficeData.logradouro, safeOfficeData.numero, safeOfficeData.bairro, safeOfficeData.cidade && `${safeOfficeData.cidade}/${safeOfficeData.uf}`].filter(Boolean).join(', ')}
                </p>
              )}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <h2 className="text-lg font-bold text-slate-900 ">{data.title}</h2>
            <p className="text-[10px] font-bold text-slate-400 mt-1">Emissão: {data.date}</p>
            {data.reference && (
              <p className="text-[9px] font-bold text-slate-300 mt-0.5">Ref: {data.reference}</p>
            )}
          </div>
        </header>

        <div className={`grid gap-6 sm:gap-8 border-y border-slate-100 py-4 mb-6 ${(data.employee && data.invoice) ? 'grid-cols-1 md:grid-cols-3' : (data.employee || data.invoice) ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
          <div className="space-y-1">
            <p className="text-[10px] font-bold text-slate-400 ">Razão Social</p>
            <p className="text-[12px] font-bold text-slate-900">{data.company.name}</p>
            {data?.company?.cnpj && (
              <>
                <p className="text-[10px] font-bold text-slate-400 mt-1">CNPJ</p>
                <p className="text-[12px] font-bold text-slate-900">{data.company.cnpj}</p>
              </>
            )}
          </div>
          {data?.employee && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-slate-400 ">Funcionário</p>
              <p className="text-[12px] font-bold text-slate-900">{data.employee.name || 'Não Informado'}</p>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-12 mt-1">
                {data.employee.cpf && (
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 ">CPF</p>
                    <p className="text-[12px] font-bold text-slate-900">{data.employee.cpf}</p>
                  </div>
                )}
                {data.employee.role && (
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 ">Cargo</p>
                    <p className="text-[12px] font-bold text-slate-900">{data.employee.role}</p>
                  </div>
                )}
              </div>
            </div>
          )}
          {data?.invoice && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-slate-400 ">Documento Fiscal</p>
              <p className="text-[12px] font-bold text-slate-900">
                {data.invoice.number ? `NF-e Nº ${data.invoice.number}` : 'Nº Não Informado'}
              </p>
              {data.invoice.accessKey && (
                <>
                  <p className="text-[10px] font-bold text-slate-400 mt-1">Chave de Acesso</p>
                  <p className="text-[11px] font-bold text-slate-900 break-all">{data.invoice.accessKey}</p>
                </>
              )}
            </div>
          )}
        </div>

        <div className={`grid gap-4 mb-6`} style={{ gridTemplateColumns: `repeat(${summaryCards.length}, minmax(0, 1fr))` }}>
          {summaryCards.map((card, i) => {
            const s = cardStyles[card.colorType] || cardStyles.neutral;
            return (
              <div key={i} className={`${s.bg} p-4 rounded-xl border ${s.border}`}>
                <p className={`text-[10px] font-bold ${s.label} mb-1`}>{card.title}</p>
                <p className={`text-xl font-bold ${s.value}`}>
                  {formatarValorBaseadoNoTipo(card.value, card.formatType)}
                </p>
                {card.subtitle && (
                  <div className={`flex items-center gap-1 mt-1 text-[10px] font-bold ${s.sub} `}>
                    {card.icon && <span className="material-symbols-outlined text-[14px]">{card.icon}</span>}
                    {card.subtitle}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mb-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-6 bg-blue-600 rounded flex items-center justify-center text-white">
              <span className="material-symbols-outlined text-[14px]">list_alt</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 ">{tableTitle}</h3>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-slate-900">
                {tableHeaders.map((header, i) => (
                  <th
                    key={i}
                    className={`py-3 text-[10px] font-bold text-slate-400 ${i >= 2 || isMonetaryCol(header) ? 'text-right' : 'text-left'}`}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Array.isArray(tableRows) && tableRows.map((row, rowIdx) => (
                <tr key={rowIdx} className="group">
                  {Array.isArray(row) && row.map((cell, colIdx) => {
                    const isMonetary = colIdx >= 2 || isMonetaryCol(tableHeaders[colIdx] ?? '');
                    let isDeduction = false;
                    let isCredit = false;
                    if (data.module !== 'gestao' && data.module !== 'fiscal') {
                      isDeduction = tableHeaders[colIdx]?.toLowerCase().includes('desconto') || tableHeaders[colIdx]?.toLowerCase().includes('débito');
                      isCredit = tableHeaders[colIdx]?.toLowerCase().includes('provento') || tableHeaders[colIdx]?.toLowerCase().includes('crédito');
                    }
                    const colorClass = isDeduction ? 'text-rose-600' : isCredit ? 'text-emerald-600' : 'text-slate-700';
                    let cellValue: string | number | undefined = cell as string | number | undefined;
                    let cellFormat: any = undefined;

                    if (typeof cell === 'object' && cell !== null && 'valor' in cell) {
                      cellValue = (cell as any).valor;
                      cellFormat = (cell as any).format;
                    }

                    return (
                      <td
                        key={colIdx}
                        className={`py-4 text-[11px] font-bold ${isMonetary ? `text-right ${colorClass}` : colIdx === 0 ? 'text-slate-400' : 'text-slate-700'}`}
                      >
                        {formatarValorBaseadoNoTipo(cellValue, cellFormat)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data.customFooterCards && (
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="size-6 bg-slate-900 rounded flex items-center justify-center text-white">
                <span className="material-symbols-outlined text-[14px]">event_repeat</span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 ">Direitos e Previsões Pós-Rescisão</h3>
            </div>
            <div className={`grid gap-4`} style={{ gridTemplateColumns: `repeat(${data.customFooterCards.length}, minmax(0, 1fr))` }}>
              {Array.isArray(data.customFooterCards) && data.customFooterCards.map((card, i) => {
                const s = cardStyles[card.colorType] || cardStyles.neutral;
                return (
                  <div key={i} className={`${s.bg} p-4 rounded-xl border ${s.border}`}>
                    <p className={`text-[10px] font-bold ${s.label} mb-1`}>{card.title}</p>
                    <p className={`text-xl font-bold ${s.value}`}>
                      {typeof card.value === 'number' ? `R$ ${card.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : card.value}
                    </p>
                    {card.subtitle && (
                      <div className={`flex items-center gap-1 mt-1 text-[10px] font-bold ${s.sub} `}>
                        {card.icon && <span className="material-symbols-outlined text-[14px]">{card.icon}</span>}
                        {card.subtitle}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {data.notes && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
            <div className="flex items-center gap-2 mb-2">
              <span className="material-symbols-outlined text-amber-600 text-[18px]">info</span>
              <p className="text-[10px] font-bold text-amber-700 ">Observações Importantes</p>
            </div>
            <p className="text-[11px] font-medium text-amber-800 leading-relaxed">{data.notes}</p>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100">
          <p className="text-[10px] text-slate-400 text-center leading-relaxed">
            Este documento é um relatório gerencial e simulador de cálculos. Não substitui as declarações oficiais exigidas pelos órgãos governamentais (Receita Federal, SEFAZ, etc.). Os dados contidos baseiam-se nas informações fornecidas no momento da simulação.
          </p>
        </div>

        <footer className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center text-[8px] font-bold text-slate-300 tracking-[0.2em]">
          <p>Sistema Calc</p>
          <div className="flex gap-8">
            <p>Ref: {data.reference || `CALC-${new Date().getFullYear()}`}</p>
            <p>Página 01 de 01</p>
          </div>
        </footer>
      </div>

      <div className="no-print text-center pb-12 px-10">
        <p className="text-xs font-bold text-slate-400 leading-relaxed max-w-md mx-auto">
          Este é um relatório gerado automaticamente para fins de conferência.
          Utilize o botão <span className="text-blue-600">Imprimir Documento</span> no topo para salvar em PDF.
        </p>
      </div>
    </div>
  );
}
