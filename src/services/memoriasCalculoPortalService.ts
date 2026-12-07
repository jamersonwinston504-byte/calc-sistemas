import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addDoc, collection, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from './firebase';
import type { ReportData, SummaryCard } from '../types';

type OfficeProfile = {
  companyName?: string;
  cnpj?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  cep?: string;
  logo?: string;
};

function onlyDigits(value?: string) {
  return String(value || '').replace(/\D/g, '');
}

function parseStoredJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function getStoredOfficeProfile(): { officeData: OfficeProfile; officeLogo: string | null } {
  const uid = auth.currentUser?.uid;
  const officeData = parseStoredJson<OfficeProfile>(
    (uid && localStorage.getItem(`officeData_${uid}`)) || localStorage.getItem('officeData'),
    {}
  );
  const officeLogo =
    (uid && localStorage.getItem(`officeLogo_${uid}`)) ||
    localStorage.getItem('officeLogo') ||
    officeData.logo ||
    null;

  return { officeData, officeLogo };
}

function buildOfficeAddress(officeData: OfficeProfile) {
  return [
    officeData.logradouro,
    officeData.numero,
    officeData.bairro,
    officeData.cidade && officeData.uf ? `${officeData.cidade}/${officeData.uf}` : officeData.cidade,
    officeData.cep,
  ].filter(Boolean).join(', ');
}

async function resolveImageDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;

  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  return dataUrl.toLowerCase().includes('image/jpeg') || dataUrl.toLowerCase().includes('image/jpg') ? 'JPEG' : 'PNG';
}

function asText(value: any): string {
  if (value == null) return '';
  if (typeof value === 'object' && 'valor' in value) return asText(value.valor);
  return String(value);
}

function normalizeRows(data: ReportData): string[][] {
  const rows = Array.isArray(data.tableRows)
    ? data.tableRows
    : Array.isArray(data.items)
      ? data.items.map((item: any) => [item.code || '', item.description || '', item.proventos ?? item.resultado ?? item.descontos ?? ''])
      : [];

  return rows.map((row: any) => Array.isArray(row) ? row.map(asText) : [asText(row)]);
}

function formatValue(value: unknown): string {
  if (typeof value === 'number') {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  return asText(value) || '-';
}

function drawSummaryCards(docPdf: jsPDF, cards: SummaryCard[], startY: number) {
  const pageWidth = docPdf.internal.pageSize.getWidth();
  const gap = 4;
  const cardWidth = (pageWidth - 28 - gap * (cards.length - 1)) / cards.length;
  const palette: Record<string, { bg: [number, number, number]; border: [number, number, number]; text: [number, number, number] }> = {
    green: { bg: [236, 253, 245], border: [167, 243, 208], text: [4, 120, 87] },
    red: { bg: [255, 241, 242], border: [254, 205, 211], text: [190, 18, 60] },
    orange: { bg: [255, 251, 235], border: [253, 230, 138], text: [180, 83, 9] },
    blue: { bg: [239, 246, 255], border: [191, 219, 254], text: [37, 99, 235] },
    neutral: { bg: [248, 250, 252], border: [226, 232, 240], text: [30, 41, 59] },
  };

  cards.forEach((card, index) => {
    const x = 14 + index * (cardWidth + gap);
    const colors = palette[card.colorType] || palette.neutral;
    docPdf.setFillColor(...colors.bg);
    docPdf.setDrawColor(...colors.border);
    docPdf.roundedRect(x, startY, cardWidth, 18, 2, 2, 'FD');
    docPdf.setTextColor(...colors.text);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(6.5);
    docPdf.text(card.title, x + 3, startY + 5);
    docPdf.setFontSize(11);
    docPdf.text(formatValue(card.value), x + 3, startY + 12);
    if (card.subtitle) {
      docPdf.setFontSize(6);
      docPdf.text(String(card.subtitle), x + 3, startY + 16);
    }
  });
}

async function gerarMemoriaPdf(data: ReportData): Promise<Blob> {
  const docPdf = new jsPDF('p', 'mm', 'a4');
  const pageWidth = docPdf.internal.pageSize.getWidth();
  const pageHeight = docPdf.internal.pageSize.getHeight();
  const { officeData, officeLogo } = getStoredOfficeProfile();
  const officeName = officeData.companyName || 'CALC';
  const officeAddress = buildOfficeAddress(officeData);
  const logoDataUrl = officeLogo ? await resolveImageDataUrl(officeLogo) : null;

  docPdf.setFillColor(241, 245, 249);
  docPdf.rect(0, 0, pageWidth, pageHeight, 'F');
  docPdf.setFillColor(255, 255, 255);
  docPdf.roundedRect(10, 8, pageWidth - 20, pageHeight - 16, 2, 2, 'F');

  let y = 22;
  if (logoDataUrl) {
    docPdf.setDrawColor(226, 232, 240);
    docPdf.roundedRect(18, 18, 18, 18, 2, 2, 'S');
    docPdf.addImage(logoDataUrl, getImageFormat(logoDataUrl), 20, 20, 14, 14, undefined, 'FAST');
  } else {
    docPdf.setFillColor(239, 246, 255);
    docPdf.roundedRect(18, 18, 18, 18, 2, 2, 'F');
    docPdf.setTextColor(37, 99, 235);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(8);
    docPdf.text('CALC', 27, 29, { align: 'center' });
  }

  docPdf.setTextColor(15, 23, 42);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text(officeName.toUpperCase(), 40, y);

  docPdf.setFont('helvetica', 'normal');
  docPdf.setTextColor(100, 116, 139);
  docPdf.setFontSize(6.5);
  if (officeData.cnpj) docPdf.text(`CNPJ: ${officeData.cnpj}`, 40, y + 5);
  if (officeAddress) docPdf.text(docPdf.splitTextToSize(officeAddress, 60), 40, y + 9);

  docPdf.setTextColor(15, 23, 42);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.text(data.title || 'Memoria de Calculo', pageWidth - 22, y, { align: 'right' });
  docPdf.setFont('helvetica', 'normal');
  docPdf.setTextColor(148, 163, 184);
  docPdf.setFontSize(6.5);
  docPdf.text(`Emissao: ${data.date || new Date().toLocaleDateString('pt-BR')}`, pageWidth - 22, y + 5, { align: 'right' });
  if (data.reference) docPdf.text(`Ref: ${data.reference}`, pageWidth - 22, y + 9, { align: 'right' });

  docPdf.setDrawColor(226, 232, 240);
  docPdf.line(18, 46, pageWidth - 18, 46);

  y = 57;
  docPdf.setFont('helvetica', 'bold');
  docPdf.setTextColor(148, 163, 184);
  docPdf.setFontSize(6.5);
  docPdf.text('Razao Social', 18, y);
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFont('helvetica', 'bold');
  docPdf.setTextColor(15, 23, 42);
  docPdf.setFontSize(8);
  docPdf.text(data.company?.name || 'Nao informado', 18, y + 6);
  if (data.company?.cnpj) {
    docPdf.setTextColor(148, 163, 184);
    docPdf.setFontSize(6.5);
    docPdf.text('CNPJ', 18, y + 13);
    docPdf.setTextColor(15, 23, 42);
    docPdf.setFontSize(8);
    docPdf.text(data.company.cnpj, 18, y + 19);
  }

  if (data.employee?.name) {
    const midX = pageWidth / 2;
    docPdf.setTextColor(148, 163, 184);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(6.5);
    docPdf.text('Funcionario', midX, y);
    docPdf.setTextColor(15, 23, 42);
    docPdf.setFontSize(8);
    docPdf.text(data.employee.name || 'Nao informado', midX, y + 6);
    if (data.employee.cpf) {
      docPdf.setTextColor(148, 163, 184);
      docPdf.setFontSize(6.5);
      docPdf.text('CPF', midX, y + 13);
      docPdf.setTextColor(15, 23, 42);
      docPdf.setFontSize(8);
      docPdf.text(data.employee.cpf, midX, y + 19);
    }
  }

  docPdf.setDrawColor(226, 232, 240);
  docPdf.line(18, 84, pageWidth - 18, 84);

  const fallbackCards: SummaryCard[] = [
    { title: 'Proventos Totais', value: data.summary?.proventos ?? 0, colorType: 'green' },
    { title: 'Descontos Totais', value: data.summary?.descontos ?? 0, colorType: 'red' },
    { title: 'Saldo Liquido', value: data.summary?.saldo ?? 0, colorType: 'blue' },
  ];
  const summaryCards = Array.isArray(data.summaryCards || data.resumoCards)
    ? ((data.summaryCards || data.resumoCards) as SummaryCard[])
    : fallbackCards;

  drawSummaryCards(docPdf, summaryCards, 90);

  docPdf.setTextColor(15, 23, 42);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(9);
  docPdf.text(data.tableTitle || 'Memoria de Calculo', 18, 120);

  autoTable(docPdf, {
    startY: 128,
    head: [data.tableHeaders || ['Descricao', 'Referencia', 'Valor']],
    body: normalizeRows(data),
    theme: 'plain',
    margin: { left: 18, right: 18 },
    styles: {
      fontSize: 7,
      cellPadding: { top: 2.6, right: 2, bottom: 2.6, left: 2 },
      textColor: [30, 41, 59],
      lineColor: [241, 245, 249],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [15, 23, 42] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  if (data.notes) {
    const noteY = Math.min(((docPdf as any).lastAutoTable?.finalY || 260) + 8, 275);
    docPdf.setFontSize(8);
    docPdf.setTextColor(100, 116, 139);
    docPdf.text(docPdf.splitTextToSize(data.notes, pageWidth - 36), 18, noteY);
  }

  return docPdf.output('blob');
}

export async function enviarMemoriaCalculoParaPortal(data: ReportData, officeId: string) {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuario nao autenticado.');

  const cnpjLimpo = onlyDigits(data.company?.cnpj);
  if (!cnpjLimpo) throw new Error('Informe o CNPJ do cliente para localizar o portal.');

  const clientesSnap = await getDocs(query(collection(db, 'clientes'), where('userId', '==', officeId)));
  const clienteDoc = clientesSnap.docs.find((d) => onlyDigits(d.data().cnpj) === cnpjLimpo);
  if (!clienteDoc) throw new Error('Cliente nao encontrado pelo CNPJ informado no relatorio.');

  const portalSnap = await getDocs(query(
    collection(db, 'clientes_portal'),
    where('clienteId', '==', clienteDoc.id),
    where('contadorUserId', '==', officeId)
  ));
  if (portalSnap.empty) throw new Error('Este cliente ainda nao tem acesso ao portal.');

  const pdf = await gerarMemoriaPdf(data);
  const safeTitle = (data.title || 'memoria-calculo').replace(/[^\w.-]+/g, '_');
  const path = `documentos/${user.uid}/memorias-calculo/${clienteDoc.id}/${Date.now()}_${safeTitle}.pdf`;
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, pdf, { contentType: 'application/pdf' });
  const pdfUrl = await getDownloadURL(fileRef);

  await addDoc(collection(db, 'memorias_calculo_portal'), {
    userId: officeId,
    contadorUserId: officeId,
    clienteId: clienteDoc.id,
    clienteAuthUid: portalSnap.docs[0].id,
    titulo: data.title || 'Memoria de Calculo',
    calculatorId: (data as any).calculatorId || null,
    modulo: data.module || null,
    competencia: (data as any).competencia || null,
    dataCalculo: new Date().toISOString().slice(0, 10),
    pdfUrl,
    storagePath: path,
    observacaoCliente: data.notes || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
