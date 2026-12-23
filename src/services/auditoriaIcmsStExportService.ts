import JSZip from 'jszip';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { auth } from './firebase';
import type { IcmsStAuditResultItem, SefazStReport } from './auditoriaIcmsStService';

export interface AuditNoteExport {
  numero: string;
  chave: string;
  emissao: string;
  emitente: string;
  emitenteDocumento: string;
  emitenteIe: string;
  uf: string;
  destinatario: string;
  destinatarioDocumento: string;
  destinatarioIe: string;
  base: number;
  baseTotal: number;
  baseSt: number;
  aliquotaInterestadual: number;
  calculatedIcms: number;
  calculatedFecoep: number;
  sefazIcms: number;
  sefazFecoep: number;
  matched: boolean;
  items: number;
  stItems: number;
  outsideItems: number;
  pending: number;
}

export interface IcmsStExportData {
  report: SefazStReport | null;
  notes: AuditNoteExport[];
  items: IcmsStAuditResultItem[];
  totals: { icms: number; fecoep: number; calculated: number; sefaz: number; difference: number; deferred?: number };
  parameters: { aliquotaInterna: number; aliquotaFecoep: number; reducaoBaseAntecipado?: number; segmentoEmpresa?: string; diferimentoAtivoAtacadista?: boolean; usarMva2?: boolean };
}

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateStamp = () => new Date().toISOString().slice(0, 10);
const percent = (value: number) => `${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const formatDocument = (value: string) => {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 14) return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (digits.length === 11) return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return value || '-';
};
const statusNote = (note: AuditNoteExport) => {
  if (!note.matched) return 'Sem cobrança vinculada';
  if (note.pending) return `${note.pending} item(ns) para revisar`;
  const difference = note.calculatedIcms + note.calculatedFecoep - note.sefazIcms - note.sefazFecoep;
  return Math.abs(difference) <= 0.05 ? 'Conferente' : 'Divergente';
};

type OfficeProfile = { companyName?: string; cnpj?: string; logradouro?: string; numero?: string; bairro?: string; cidade?: string; uf?: string; cep?: string; logo?: string };

const parseStoredJson = <T,>(value: string | null, fallback: T): T => {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
};

const getOfficeProfile = () => {
  const uid = auth.currentUser?.uid;
  const officeData = parseStoredJson<OfficeProfile>((uid && localStorage.getItem(`officeData_${uid}`)) || localStorage.getItem('officeData'), {});
  const officeLogo = (uid && localStorage.getItem(`officeLogo_${uid}`)) || localStorage.getItem('officeLogo') || officeData.logo || '';
  const address = [officeData.logradouro, officeData.numero, officeData.bairro, officeData.cidade && officeData.uf ? `${officeData.cidade}/${officeData.uf}` : officeData.cidade, officeData.cep].filter(Boolean).join(', ');
  return { officeData, officeLogo, address };
};

const resolveImageDataUrl = async (src: string) => {
  if (!src) return '';
  if (src.startsWith('data:image/svg') || /\.svg(?:\?|$)/i.test(src)) return '';
  if (src.startsWith('data:image/')) return src;
  try {
    const response = await fetch(src);
    if (!response.ok) return '';
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch { return ''; }
};

export async function exportIcmsStAuditPdf(data: IcmsStExportData) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const { officeData, officeLogo, address } = getOfficeProfile();
  const logo = await resolveImageDataUrl(officeLogo);
  const officeName = officeData.companyName || 'CALC SISTEMAS';
  const reference = `AUDENT-${dateStamp().slice(0, 7)}-001`;
  const generatedAt = new Date().toLocaleString('pt-BR');
  const otherItems = data.items.filter(item => item.modalidade !== 'icms-st');
  const divergentNotes = data.notes.filter(note => statusNote(note) !== 'Conferente');

  const drawHeader = () => {
    if (logo) {
      const format = logo.toLowerCase().includes('jpeg') || logo.toLowerCase().includes('jpg') ? 'JPEG' : 'PNG';
      doc.addImage(logo, format, 14, 9, 27, 16, undefined, 'FAST');
    } else {
      doc.setFillColor(239, 246, 255);
      doc.roundedRect(14, 9, 27, 16, 2, 2, 'F');
      doc.setTextColor(37, 99, 235);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('CALC', 27.5, 19, { align: 'center' });
    }
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(officeName.toUpperCase(), 46, 14);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6.3);
    if (officeData.cnpj) doc.text(`CNPJ: ${officeData.cnpj}`, 46, 19);
    if (address) doc.text(doc.splitTextToSize(address, 105), 46, 23);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Auditoria Tributária de Entradas - Alagoas', width - 14, 14, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(6.3);
    doc.text(`Emissão: ${generatedAt}`, width - 14, 19, { align: 'right' });
    doc.text(`Ref: ${reference}`, width - 14, 23, { align: 'right' });
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 31, width - 14, 31);
  };

  const tableBase = {
    theme: 'plain' as const,
    margin: { left: 14, right: 14, top: 38, bottom: 16 },
    styles: { fontSize: 5.4, cellPadding: { top: 1.45, right: 1.2, bottom: 1.45, left: 1.2 }, lineColor: [226, 232, 240] as [number, number, number], lineWidth: 0.16, textColor: [30, 41, 59] as [number, number, number], overflow: 'linebreak' as const },
    headStyles: { fillColor: [15, 23, 42] as [number, number, number], textColor: [255, 255, 255] as [number, number, number], fontStyle: 'bold' as const },
    alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
    didDrawPage: drawHeader,
  };

  const sectionTitle = (title: string, subtitle: string, requestedY: number) => {
    let y = requestedY;
    if (y > height - 26) {
      doc.addPage('a4', 'landscape');
      drawHeader();
      y = 40;
    }
    doc.setFillColor(239, 246, 255);
    doc.roundedRect(14, y - 5, 8, 8, 1.5, 1.5, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('i', 18, y + 0.5, { align: 'center' });
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    doc.text(title, 26, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(6.2);
    doc.text(subtitle, 26, y + 4.5);
    return y + 9;
  };

  drawHeader();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('RAZÃO SOCIAL', 14, 39);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.text(data.report?.responsavel || data.notes[0]?.destinatario || 'Não identificado', 14, 44);
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(6.5);
  doc.text('CNPJ / CPF', 14, 50);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text(formatDocument(data.report?.documento || data.notes[0]?.destinatarioDocumento || '-'), 14, 55);
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(6.5);
  doc.text('INSCRIÇÃO ESTADUAL', 75, 50);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text(data.notes[0]?.destinatarioIe || '-', 75, 55);
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(6.5);
  doc.text('COMPETÊNCIA SEFAZ', 132, 50);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text(data.report?.competencia || '-', 132, 55);
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(6.5);
  doc.text('ARQUIVO SEFAZ', 218, 50);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text(data.report?.arquivo || 'Não carregado', 218, 55);
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 60, width - 14, 60);

  const cards: Array<{ label: string; value: string; bg: [number, number, number]; border: [number, number, number]; color: [number, number, number] }> = [
    { label: 'ICMS recalculado', value: money(data.totals.icms), bg: [248, 250, 252], border: [226, 232, 240], color: [30, 41, 59] },
    { label: 'FECOEP recalculado', value: money(data.totals.fecoep), bg: [245, 243, 255], border: [221, 214, 254], color: [109, 40, 217] },
    { label: 'Total calculado pelos XMLs', value: money(data.totals.calculated), bg: [239, 246, 255], border: [191, 219, 254], color: [37, 99, 235] },
    { label: 'Total cobrado pela SEFAZ', value: money(data.totals.sefaz), bg: [255, 251, 235], border: [253, 230, 138], color: [180, 83, 9] },
    { label: 'Diferença calculado - SEFAZ', value: money(data.totals.difference), bg: Math.abs(data.totals.difference) <= 0.05 ? [236, 253, 245] : [255, 241, 242], border: Math.abs(data.totals.difference) <= 0.05 ? [167, 243, 208] : [254, 205, 211], color: Math.abs(data.totals.difference) <= 0.05 ? [4, 120, 87] : [190, 18, 60] },
  ];
  const cardWidth = (width - 28 - 16) / 5;
  cards.forEach((card, index) => {
    const x = 14 + index * (cardWidth + 4);
    doc.setFillColor(...card.bg);
    doc.setDrawColor(...card.border);
    doc.roundedRect(x, 65, cardWidth, 18, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6.2);
    doc.text(card.label, x + 3, 71);
    doc.setTextColor(...card.color);
    doc.setFontSize(10.5);
    doc.text(card.value, x + 3, 79);
  });

  let startY = sectionTitle('CONFRONTO POR NF-e', `${data.notes.filter(note => statusNote(note) === 'Conferente').length} de ${data.notes.length} notas conferentes | ${divergentNotes.length} divergência(s) ou revisão(ões)`, 92);
  autoTable(doc, {
    ...tableBase,
    startY,
    head: [['NF-e / chave', 'Emissão', 'Emitente / CNPJ', 'UF', 'Alíq.', 'Base auditada', 'SEFAZ ICMS', 'SEFAZ FECOEP', 'Calc. ICMS', 'Calc. FECOEP', 'Dif.', 'Efet. calc.', 'Efet. SEFAZ', 'Situação']],
    body: data.notes.map(note => {
      const difference = note.calculatedIcms + note.calculatedFecoep - note.sefazIcms - note.sefazFecoep;
      const calcEffective = note.base ? (note.calculatedIcms + note.calculatedFecoep) / note.base * 100 : 0;
      const sefazEffective = note.base ? (note.sefazIcms + note.sefazFecoep) / note.base * 100 : 0;
      return [`${note.numero}\n${note.chave}`, note.emissao.split('-').reverse().join('/'), `${note.emitente}\n${formatDocument(note.emitenteDocumento)}`, note.uf, percent(note.aliquotaInterestadual), money(note.base), money(note.sefazIcms), money(note.sefazFecoep), money(note.calculatedIcms), money(note.calculatedFecoep), note.matched ? money(difference) : '-', percent(calcEffective), percent(sefazEffective), statusNote(note)];
    }),
    columnStyles: { 0: { cellWidth: 28 }, 2: { cellWidth: 35 }, 13: { cellWidth: 22 } },
  });

  let y = ((doc as any).lastAutoTable?.finalY || 110) + 12;
  if (divergentNotes.length) {
    y = sectionTitle('DIVERGÊNCIAS E PONTOS DE REVISÃO', 'Notas cobradas sem cálculo correspondente, diferenças acima da tolerância ou classificação pendente.', y);
    autoTable(doc, {
      ...tableBase,
      startY: y,
      head: [['NF-e', 'Cobrado SEFAZ', 'Calculado', 'Diferença', 'Itens ST', 'Outras modalidades', 'Pendentes', 'Motivo']],
      body: divergentNotes.map(note => {
        const sefaz = note.sefazIcms + note.sefazFecoep;
        const calculated = note.calculatedIcms + note.calculatedFecoep;
        return [note.numero, money(sefaz), money(calculated), money(calculated - sefaz), String(note.stItems), String(note.outsideItems), String(note.pending), statusNote(note)];
      }),
      columnStyles: { 7: { cellWidth: 55 } },
    });
    y = ((doc as any).lastAutoTable?.finalY || y) + 12;
  }

  y = sectionTitle('MEMÓRIA TRIBUTÁRIA POR ITEM', 'Classificação automática entre ICMS-ST, Antecipado e DIFAL, com base, legislação e recomendação.', y);
  autoTable(doc, {
    ...tableBase,
    startY: y,
    head: [['NF-e/item', 'Produto', 'UF', 'CFOP/CST', 'NCM/CEST', 'Modalidade', 'Base', 'ICMS', 'FECOEP', 'Diferido', 'Total', 'Legislação', 'Recomendação']],
    body: data.items.map(item => {
      const cest = item.cestDivergente ? `XML ${item.cest}\nLegal ${item.cestLegal}` : item.cest;
      return [`${item.numeroNota}/${item.numeroItem}`, item.descricao, item.emitenteUf, `${item.cfop}/${item.cstCompleto}`, `${item.ncm}\n${cest}`, item.modalidadeLabel, money(item.baseCalculoModalidade), money(item.icmsModalidadeCalculado), money(item.fecoepModalidadeCalculado), money(item.valorDiferido), money(item.totalModalidadeCalculado), item.legislacao, item.recomendacao];
    }),
    columnStyles: { 1: { cellWidth: 34 }, 11: { cellWidth: 48 }, 12: { cellWidth: 52 } },
  });

  y = ((doc as any).lastAutoTable?.finalY || y) + 12;
  if (otherItems.some(item => item.modalidade === 'revisar' || item.modalidade === 'nao-incidente')) {
    y = sectionTitle('PENDÊNCIAS DE ENQUADRAMENTO', 'Itens que dependem de finalidade, benefício, regime especial ou correção cadastral.', y);
    autoTable(doc, {
      ...tableBase,
      startY: y,
      head: [['NF-e/item', 'Produto', 'NCM', 'CEST XML', 'CFOP/CST', 'Valor', 'Classificação', 'Motivo']],
      body: otherItems.filter(item => item.modalidade === 'revisar' || item.modalidade === 'nao-incidente').map(item => [`${item.numeroNota}/${item.numeroItem}`, item.descricao, item.ncm, item.cestDivergente ? `${item.cest} (legal: ${item.cestLegal})` : item.cest, `${item.cfop}/${item.cstCompleto}`, money(item.baseOperacao), item.modalidadeLabel, item.recomendacao]),
      columnStyles: { 1: { cellWidth: 55 }, 7: { cellWidth: 78 } },
    });
    y = ((doc as any).lastAutoTable?.finalY || y) + 12;
  }

  if (y > height - 50) {
    doc.addPage('a4', 'landscape');
    drawHeader();
    y = 42;
  }
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(253, 230, 138);
  doc.roundedRect(14, y, width - 28, 34, 2, 2, 'FD');
  doc.setTextColor(180, 83, 9);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('OBSERVAÇÕES IMPORTANTES', 20, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  const observations = [
    `Parâmetros usados: alíquota interna de ${percent(data.parameters.aliquotaInterna)}, FECOEP de ${percent(data.parameters.aliquotaFecoep)}, redução do Antecipado de ${percent(data.parameters.reducaoBaseAntecipado || 0)} e segmento ${data.parameters.segmentoEmpresa || 'não definido'}.`,
    `Catálogo legal: 1.236 regras vigentes no PDF do Decreto nº 90.309/2023. MVA 2 ${data.parameters.usarMva2 ? 'habilitada, condicionada ao enquadramento especial da tabela' : 'não aplicada'}.`,
    'A MVA legal por CEST/NCM prevalece sobre a MVA destacada pelo fornecedor no XML. Itens sujeitos à ST não são calculados como Antecipado.',
    'Antecipado: Lei AL nº 6.474/2004, RICMS/AL e Comunicado SURE nº 3/2026. DIFAL: Lei AL nº 5.900/1996, LC nº 190/2022 e Decreto AL nº 46.723/2016.',
    data.parameters.diferimentoAtivoAtacadista ? `Diferimento de ativo habilitado nos termos do Decreto nº 106.261/2026; valor controlado: ${money(data.totals.deferred || 0)}.` : 'O diferimento do Decreto nº 106.261/2026 não foi aplicado.',
    'PMPF, pauta fiscal, redução de base, benefício, diferimento ou regime especial exigem conferência específica.',
  ];
  doc.text(observations, 20, y + 13, { maxWidth: width - 40, lineHeightFactor: 1.35 });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, height - 13, width - 14, height - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(148, 163, 184);
    doc.text('Este relatório é gerencial e não substitui as declarações e documentos oficiais exigidos pelos órgãos fiscais.', width / 2, height - 8, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text('Sistema Calc', 14, height - 4.5);
    doc.text(`Ref: ${reference}`, width - 45, height - 4.5, { align: 'right' });
    doc.text(`Página ${String(page).padStart(2, '0')} de ${String(pages).padStart(2, '0')}`, width - 14, height - 4.5, { align: 'right' });
  }
  doc.setProperties({ title: 'Auditoria Tributária de Entradas - Alagoas', subject: reference, author: officeName, creator: 'Sistema Calc' });
  doc.save(`Auditoria_Tributaria_Entradas_AL_${dateStamp()}.pdf`);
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
  const summaryRows: (string | number)[][] = [[
    'Indicador', 'Valor',
  ],
  ['Responsável tributário', data.report?.responsavel || data.notes[0]?.destinatario || 'Não identificado'],
  ['Documento', data.report?.documento || data.notes[0]?.destinatarioDocumento || '-'],
  ['Inscrição estadual', data.notes[0]?.destinatarioIe || '-'],
  ['Competência SEFAZ', data.report?.competencia || '-'],
  ['Arquivo SEFAZ', data.report?.arquivo || 'Não carregado'],
  ['Notas analisadas', String(data.notes.length)],
  ['Itens analisados', String(data.items.length)],
  ['Itens de ICMS-ST', String(data.items.filter(item => item.modalidade === 'icms-st').length)],
  ['Itens de ICMS Antecipado', String(data.items.filter(item => item.modalidade === 'antecipado').length)],
  ['Itens de DIFAL', String(data.items.filter(item => item.modalidade.startsWith('difal-')).length)],
  ['Itens para revisão', String(data.items.filter(item => item.modalidade === 'revisar').length)],
  ['ICMS recalculado', money(data.totals.icms)],
  ['FECOEP recalculado', money(data.totals.fecoep)],
  ['Total calculado', money(data.totals.calculated)],
  ['Total SEFAZ', money(data.totals.sefaz)],
  ['Diferença calculado - SEFAZ', money(data.totals.difference)],
  ['ICMS/DIFAL diferido', money(data.totals.deferred || 0)],
  ['Alíquota interna utilizada', percent(data.parameters.aliquotaInterna)],
  ['FECOEP geral utilizado', percent(data.parameters.aliquotaFecoep)],
  ['Redução do Antecipado', percent(data.parameters.reducaoBaseAntecipado || 0)],
  ['Segmento da empresa', data.parameters.segmentoEmpresa || 'Não definido'],
  ];
  const noteRows: (string | number)[][] = [[
    'NF-e', 'Chave de acesso', 'Emissão', 'Emitente', 'CNPJ/CPF emitente', 'IE emitente', 'UF', 'Alíquota interestadual', 'Valor total da nota', 'Valor considerado no ST', 'Itens ST', 'Itens fora do ST', 'Itens para revisão', 'SEFAZ ICMS', 'SEFAZ FECOEP', 'Calculado ICMS', 'Calculado FECOEP', 'Diferença', 'Alíquota efetiva calculada', 'Alíquota efetiva SEFAZ', 'Situação',
  ], ...data.notes.map(note => [
    note.numero, note.chave, note.emissao, note.emitente, note.emitenteDocumento, note.emitenteIe, note.uf, note.aliquotaInterestadual, note.baseTotal, note.base,
    note.stItems, note.outsideItems, note.pending, note.sefazIcms, note.sefazFecoep,
    note.calculatedIcms, note.calculatedFecoep,
    note.calculatedIcms + note.calculatedFecoep - note.sefazIcms - note.sefazFecoep,
    note.base ? (note.calculatedIcms + note.calculatedFecoep) / note.base * 100 : 0,
    note.base ? (note.sefazIcms + note.sefazFecoep) / note.base * 100 : 0,
    statusNote(note),
  ])];
  const itemRows: (string | number)[][] = [[
    'NF-e', 'Chave de acesso', 'Item', 'Código', 'Produto', 'Emitente', 'CNPJ/CPF emitente', 'UF', 'NCM', 'CEST', 'CFOP', 'CST', 'Origem da mercadoria', 'Valor', 'Frete', 'Seguro', 'Desconto', 'Outras despesas', 'IPI', 'Alíquota interestadual', 'Modalidade', 'Fora do segmento', 'Base calculada', 'ICMS calculado', 'FECOEP calculado', 'Valor diferido', 'Total calculado', 'Valor XML', 'Diferença', 'Legislação', 'Recomendação', 'MVA legal aplicada', 'MVA XML', 'Origem/regra da MVA', 'Alertas',
  ], ...data.items.map(item => [
    item.numeroNota, item.chave, item.numeroItem, item.codigo, item.descricao, item.emitente, item.emitenteDocumento, item.emitenteUf,
    item.ncm, item.cestDivergente ? `${item.cest} (legal: ${item.cestLegal})` : item.cest, item.cfop, item.cstCompleto, item.origemMercadoria, item.valorProduto, item.frete, item.seguro, item.desconto, item.outrasDespesas, item.ipi,
    item.aliquotaInterestadualAplicada, item.modalidadeLabel, item.foraSegmentoEmpresa ? 'Sim' : 'Não', item.baseCalculoModalidade, item.icmsModalidadeCalculado, item.fecoepModalidadeCalculado,
    item.valorDiferido, item.totalModalidadeCalculado, item.valorXmlModalidade, item.diferencaModalidadeXml, item.legislacao, item.recomendacao,
    item.mvaAplicada, item.mvaStXml, item.regraMva,
    item.alertas.join(' | '),
  ])];

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  zip.folder('_rels')?.file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.folder('xl')?.file('workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Resumo" sheetId="1" r:id="rId1"/><sheet name="Confronto por NF-e" sheetId="2" r:id="rId2"/><sheet name="Itens dos XMLs" sheetId="3" r:id="rId3"/></sheets></workbook>`);
  zip.folder('xl')?.folder('_rels')?.file('workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.folder('xl')?.file('styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="R$ #,##0.00"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  zip.folder('xl')?.folder('worksheets')?.file('sheet1.xml', worksheetXml(summaryRows, [34, 55], []));
  zip.folder('xl')?.folder('worksheets')?.file('sheet2.xml', worksheetXml(noteRows, [14, 48, 13, 36, 20, 15, 8, 15, 16, 18, 10, 12, 14, 15, 15, 16, 16, 15, 16, 16, 24], [8, 9, 13, 14, 15, 16, 17]));
  zip.folder('xl')?.folder('worksheets')?.file('sheet3.xml', worksheetXml(itemRows, [14, 48, 8, 14, 40, 36, 20, 8, 14, 14, 10, 10, 12, 14, 12, 12, 12, 14, 12, 16, 14, 14, 12, 16, 16, 16, 18, 16, 16, 55, 65, 14, 14, 24, 65], [13, 14, 15, 16, 17, 18, 22, 23, 24, 25, 26, 27, 28, 31, 32]));

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Auditoria_Tributaria_Entradas_AL_${dateStamp()}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
