import JSZip from 'jszip';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { IcmsStAuditResultItem, SefazStReport } from './auditoriaIcmsStService';

export interface AuditNoteExport {
  numero: string;
  emissao: string;
  emitente: string;
  uf: string;
  base: number;
  calculatedIcms: number;
  calculatedFecoep: number;
  sefazIcms: number;
  sefazFecoep: number;
  matched: boolean;
  items: number;
  pending: number;
}

export interface IcmsStExportData {
  report: SefazStReport | null;
  notes: AuditNoteExport[];
  items: IcmsStAuditResultItem[];
  totals: { icms: number; fecoep: number; calculated: number; sefaz: number; difference: number };
}

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateStamp = () => new Date().toISOString().slice(0, 10);
const statusNote = (note: AuditNoteExport) => {
  if (!note.matched) return 'Sem cobrança vinculada';
  if (note.pending) return `${note.pending} item(ns) para revisar`;
  const difference = note.calculatedIcms + note.calculatedFecoep - note.sefazIcms - note.sefazFecoep;
  return Math.abs(difference) <= 0.05 ? 'Conferente' : 'Divergente';
};

export function exportIcmsStAuditPdf(data: IcmsStExportData) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const width = doc.internal.pageSize.getWidth();
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, width, 27, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('CALC | Auditoria de ICMS-ST - Alagoas', 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Emitido em ${new Date().toLocaleString('pt-BR')} | Processamento local`, 14, 19);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(data.report?.responsavel || 'Responsável tributário não identificado', 14, 36);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7);
  doc.text(`Documento: ${data.report?.documento || '-'}   Competência: ${data.report?.competencia || '-'}`, 14, 42);

  const cards = [
    ['ICMS-ST calculado', money(data.totals.icms)],
    ['FECOEP calculado', money(data.totals.fecoep)],
    ['Total calculado', money(data.totals.calculated)],
    ['Total SEFAZ', money(data.totals.sefaz)],
    ['Diferença', money(data.totals.difference)],
  ];
  const cardWidth = (width - 28 - 16) / 5;
  cards.forEach(([label, value], index) => {
    const x = 14 + index * (cardWidth + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 48, cardWidth, 18, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6.5);
    doc.text(label, x + 3, 54);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.text(value, x + 3, 62);
  });

  autoTable(doc, {
    startY: 73,
    head: [['NF-e', 'Emissão', 'Emitente', 'UF', 'Valor itens', 'SEFAZ ICMS', 'SEFAZ FECOEP', 'Calc. ICMS', 'Calc. FECOEP', 'Diferença', 'Situação']],
    body: data.notes.map(note => {
      const difference = note.calculatedIcms + note.calculatedFecoep - note.sefazIcms - note.sefazFecoep;
      return [note.numero, note.emissao, note.emitente, note.uf, money(note.base), money(note.sefazIcms), money(note.sefazFecoep), money(note.calculatedIcms), money(note.calculatedFecoep), note.matched ? money(difference) : '-', statusNote(note)];
    }),
    theme: 'grid',
    styles: { fontSize: 6.2, cellPadding: 1.8, lineColor: [226, 232, 240], lineWidth: 0.15, textColor: [30, 41, 59] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 2: { cellWidth: 42 }, 10: { cellWidth: 25 } },
  });

  doc.addPage('a4', 'landscape');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, width, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('CALC | Memória por item da NF-e', 14, 11);
  autoTable(doc, {
    startY: 24,
    head: [['NF-e/Item', 'Produto', 'NCM', 'CEST', 'CFOP/CST', 'Valor', 'MVA legal', 'Base ST', 'ICMS-ST', 'FECOEP', 'Classificação']],
    body: data.items.map(item => [
      `${item.numeroNota}/${item.numeroItem}`,
      item.descricao,
      item.ncm,
      item.cest,
      `${item.cfop}/${item.cstCompleto}`,
      money(item.baseOperacao),
      item.mvaAplicada ? `${item.mvaAplicada.toFixed(2)}%` : '-',
      item.calculavel ? money(item.baseStCalculada) : '-',
      item.calculavel ? money(item.icmsStCalculado) : '-',
      item.calculavel ? money(item.fecoepCalculado) : '-',
      item.classificacaoSt === 'aplicavel' ? (item.mvaXmlDivergente ? 'ST - MVA XML divergente' : 'ICMS-ST') : item.classificacaoSt === 'nao-aplicavel' ? 'Fora do ICMS-ST' : 'Revisar classificação',
    ]),
    theme: 'grid',
    styles: { fontSize: 5.8, cellPadding: 1.6, lineColor: [226, 232, 240], lineWidth: 0.15, textColor: [30, 41, 59] },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 1: { cellWidth: 48 }, 10: { cellWidth: 30 } },
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(`Calc Sistemas | Página ${page} de ${pages}`, width - 14, doc.internal.pageSize.getHeight() - 7, { align: 'right' });
  }
  doc.save(`Auditoria_ICMS-ST_AL_${dateStamp()}.pdf`);
}

const xmlEscape = (value: unknown) => String(value ?? '').replace(/[<>&"']/g, character => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[character] || character));
const columnName = (index: number) => {
  let result = '';
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) result = String.fromCharCode(65 + ((value - 1) % 26)) + result;
  return result;
};

const worksheetXml = (rows: (string | number)[][], widths: number[], currencyColumns: number[]) => {
  const cells = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((cell, columnIndex) => {
    const ref = `${columnName(columnIndex)}${rowIndex + 1}`;
    if (typeof cell === 'number') return `<c r="${ref}" s="${currencyColumns.includes(columnIndex) ? 2 : 3}" t="n"><v>${cell}</v></c>`;
    return `<c r="${ref}" s="${rowIndex === 0 ? 1 : 0}" t="inlineStr"><is><t>${xmlEscape(cell)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${cells}</sheetData><autoFilter ref="A1:${columnName(rows[0].length - 1)}${rows.length}"/></worksheet>`;
};

export async function exportIcmsStAuditExcel(data: IcmsStExportData) {
  const zip = new JSZip();
  const noteRows: (string | number)[][] = [[
    'NF-e', 'Emissão', 'Emitente', 'UF', 'Valor dos itens', 'SEFAZ ICMS', 'SEFAZ FECOEP', 'Calculado ICMS', 'Calculado FECOEP', 'Diferença', 'Situação',
  ], ...data.notes.map(note => [
    note.numero, note.emissao, note.emitente, note.uf, note.base, note.sefazIcms, note.sefazFecoep,
    note.calculatedIcms, note.calculatedFecoep,
    note.calculatedIcms + note.calculatedFecoep - note.sefazIcms - note.sefazFecoep,
    statusNote(note),
  ])];
  const itemRows: (string | number)[][] = [[
    'NF-e', 'Item', 'Produto', 'NCM', 'CEST', 'CFOP', 'CST', 'Valor', 'Alíquota interestadual', 'MVA aplicada', 'Origem da MVA', 'Base ST', 'ICMS-ST', 'FECOEP', 'ICMS-ST XML', 'Situação',
  ], ...data.items.map(item => [
    item.numeroNota, item.numeroItem, item.descricao, item.ncm, item.cest, item.cfop, item.cstCompleto,
    item.baseOperacao, item.aliquotaInterestadualAplicada, item.mvaAplicada, item.regraMva,
    item.baseStCalculada, item.icmsStCalculado, item.fecoepCalculado, item.icmsStXml,
    item.classificacaoSt === 'aplicavel' ? (item.mvaXmlDivergente ? 'MVA do XML divergente' : 'ICMS-ST') : item.classificacaoSt === 'nao-aplicavel' ? 'Fora do ICMS-ST' : 'Revisar classificação',
  ])];

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  zip.folder('_rels')?.file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.folder('xl')?.file('workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Confronto por NF-e" sheetId="1" r:id="rId1"/><sheet name="Itens dos XMLs" sheetId="2" r:id="rId2"/></sheets></workbook>`);
  zip.folder('xl')?.folder('_rels')?.file('workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.folder('xl')?.file('styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="R$ #,##0.00"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  zip.folder('xl')?.folder('worksheets')?.file('sheet1.xml', worksheetXml(noteRows, [14, 13, 38, 8, 16, 15, 15, 16, 16, 15, 24], [4, 5, 6, 7, 8, 9]));
  zip.folder('xl')?.folder('worksheets')?.file('sheet2.xml', worksheetXml(itemRows, [14, 8, 40, 14, 14, 10, 10, 14, 16, 14, 36, 14, 14, 14, 14, 26], [7, 11, 12, 13, 14]));

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Auditoria_ICMS-ST_AL_${dateStamp()}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
