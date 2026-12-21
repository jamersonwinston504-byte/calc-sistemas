import { loadPdfJsDocument } from '../utils/pdfToolsHelper';

export interface IcmsStAuditItem {
  id: string;
  arquivo: string;
  chave: string;
  numeroNota: string;
  dataEmissao: string;
  emitente: string;
  emitenteUf: string;
  destinatario: string;
  destinatarioUf: string;
  numeroItem: string;
  codigo: string;
  descricao: string;
  ncm: string;
  cest: string;
  cfop: string;
  cst: string;
  valorProduto: number;
  frete: number;
  seguro: number;
  desconto: number;
  outrasDespesas: number;
  ipi: number;
  icmsProprioXml: number;
  baseStXml: number;
  mvaStXml: number;
  aliquotaStXml: number;
  icmsStXml: number;
  aliquotaFcpStXml: number;
  fcpStXml: number;
}

export interface IcmsStAuditDocument {
  id: string;
  arquivo: string;
  chave: string;
  numero: string;
  emitente: string;
  destinatario: string;
  itens: IcmsStAuditItem[];
}

export interface SefazStReport {
  arquivo: string;
  responsavel: string;
  documento: string;
  competencia: string;
  totalIcms: number;
  totalFecoep: number;
  totalGeral: number;
  totalCobrancas?: number;
  textoExtraido: string;
}

export interface IcmsStAuditParameters {
  mvaOriginal: number;
  aliquotaInterestadual: number;
  aliquotaInterna: number;
  aliquotaFecoep: number;
  remetenteSimples: boolean;
  mvaOverrides?: Record<string, number>;
}

export interface IcmsStAuditResultItem extends IcmsStAuditItem {
  baseOperacao: number;
  mvaAplicada: number;
  origemMva: 'xml' | 'manual' | 'ausente';
  baseStCalculada: number;
  icmsProprioConsiderado: number;
  icmsStCalculado: number;
  fecoepCalculado: number;
  divergenciaXml: number;
  calculavel: boolean;
  alertas: string[];
}

const firstByLocalName = (parent: Document | Element | null, localName: string): Element | null => {
  if (!parent) return null;
  const elements = parent.getElementsByTagName('*');
  for (let index = 0; index < elements.length; index++) {
    if (elements[index].localName === localName) return elements[index];
  }
  return null;
};

const allByLocalName = (parent: Document | Element | null, localName: string): Element[] => {
  if (!parent) return [];
  const elements = parent.getElementsByTagName('*');
  const result: Element[] = [];
  for (let index = 0; index < elements.length; index++) {
    if (elements[index].localName === localName) result.push(elements[index]);
  }
  return result;
};

const text = (parent: Document | Element | null, localName: string) => firstByLocalName(parent, localName)?.textContent?.trim() || '';
const number = (parent: Document | Element | null, localName: string) => {
  const parsed = Number.parseFloat(text(parent, localName));
  return Number.isFinite(parsed) ? parsed : 0;
};

export async function parseIcmsStXmlFiles(files: File[]): Promise<{ documents: IcmsStAuditDocument[]; errors: string[] }> {
  const parser = new DOMParser();
  const documents: IcmsStAuditDocument[] = [];
  const errors: string[] = [];

  for (const file of files) {
    try {
      const xml = parser.parseFromString(await file.text(), 'application/xml');
      if (xml.getElementsByTagName('parsererror').length) {
        errors.push(`${file.name}: XML inválido.`);
        continue;
      }
      const infNFe = firstByLocalName(xml, 'infNFe');
      if (!infNFe) {
        errors.push(`${file.name}: a tag infNFe não foi encontrada.`);
        continue;
      }

      const ide = firstByLocalName(infNFe, 'ide');
      const emit = firstByLocalName(infNFe, 'emit');
      const dest = firstByLocalName(infNFe, 'dest');
      const chave = (text(firstByLocalName(xml, 'infProt'), 'chNFe') || infNFe.getAttribute('Id')?.replace(/^NFe/i, '') || '').replace(/\D/g, '');
      const numero = text(ide, 'nNF') || '-';
      const dataEmissao = (text(ide, 'dhEmi') || text(ide, 'dEmi')).slice(0, 10);
      const emitente = text(emit, 'xNome') || text(emit, 'xFant') || 'Emitente não informado';
      const destinatario = text(dest, 'xNome') || 'Destinatário não informado';
      const emitenteUf = text(firstByLocalName(emit, 'enderEmit'), 'UF');
      const destinatarioUf = text(firstByLocalName(dest, 'enderDest'), 'UF');

      const itens = allByLocalName(infNFe, 'det').map((det, index): IcmsStAuditItem => {
        const prod = firstByLocalName(det, 'prod');
        const imposto = firstByLocalName(det, 'imposto');
        const icms = firstByLocalName(imposto, 'ICMS');
        const ipi = firstByLocalName(imposto, 'IPI');
        const numeroItem = det.getAttribute('nItem') || String(index + 1);
        return {
          id: `${chave || file.name}-${numeroItem}`,
          arquivo: file.name,
          chave,
          numeroNota: numero,
          dataEmissao,
          emitente,
          emitenteUf,
          destinatario,
          destinatarioUf,
          numeroItem,
          codigo: text(prod, 'cProd') || '-',
          descricao: text(prod, 'xProd') || '-',
          ncm: text(prod, 'NCM') || '-',
          cest: text(prod, 'CEST') || '-',
          cfop: text(prod, 'CFOP') || '-',
          cst: text(icms, 'CST') || text(icms, 'CSOSN') || '-',
          valorProduto: number(prod, 'vProd'),
          frete: number(prod, 'vFrete'),
          seguro: number(prod, 'vSeg'),
          desconto: number(prod, 'vDesc'),
          outrasDespesas: number(prod, 'vOutro'),
          ipi: number(ipi, 'vIPI'),
          icmsProprioXml: number(icms, 'vICMS'),
          baseStXml: number(icms, 'vBCST'),
          mvaStXml: number(icms, 'pMVAST'),
          aliquotaStXml: number(icms, 'pICMSST'),
          icmsStXml: number(icms, 'vICMSST'),
          aliquotaFcpStXml: number(icms, 'pFCPST'),
          fcpStXml: number(icms, 'vFCPST'),
        };
      });

      documents.push({ id: chave || file.name, arquivo: file.name, chave, numero, emitente, destinatario, itens });
    } catch {
      errors.push(`${file.name}: não foi possível processar o arquivo.`);
    }
  }
  return { documents, errors };
}

const parseCurrency = (raw: string): number => {
  const cleaned = raw.replace(/[^\d,.-]/g, '');
  if (!cleaned) return 0;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    return cleaned.lastIndexOf('.') > cleaned.lastIndexOf(',')
      ? Number(cleaned.replace(/,/g, ''))
      : Number(cleaned.replace(/\./g, '').replace(',', '.'));
  }
  if (cleaned.includes(',')) return Number(cleaned.replace(/\./g, '').replace(',', '.'));
  return Number(cleaned);
};

export async function parseSefazStReport(file: File): Promise<SefazStReport> {
  const { pdfDoc, dispose } = await loadPdfJsDocument(file);
  try {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
      const page = await pdfDoc.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => ('str' in item ? item.str : '')).join(' '));
    }
    const extracted = pages.join('\n');
    const currencies = [...extracted.matchAll(/\$\s*[\d.,]+/g)].map(match => parseCurrency(match[0]));
    if (currencies.length < 3) throw new Error('Não foi possível identificar os totais de ICMS-ST e FECOEP no relatório.');

    const totalGeral = currencies.at(-1) || 0;
    const totalFecoep = currencies.at(-2) || 0;
    const totalIcms = currencies.at(-3) || 0;
    const responsibleMatch = extracted.match(/Respons[aá]vel\s+Tribut[aá]rio:\s*([\d./-]+)\s*-\s*(.+?)(?=Compet[eê]ncia:)/i);
    const competenceMatch = extracted.match(/Compet[eê]ncia:\s*([\d/]+\s*-\s*[\d/]+)/i);
    const countMatch = extracted.match(/TOTAL\s+DE\s+OBRIGA(?:Ç|C)(?:Õ|O)ES:\s*(\d+)/i);

    return {
      arquivo: file.name,
      documento: responsibleMatch?.[1]?.trim() || '',
      responsavel: responsibleMatch?.[2]?.trim() || 'Não identificado',
      competencia: competenceMatch?.[1]?.trim() || 'Não identificada',
      totalIcms,
      totalFecoep,
      totalGeral,
      totalCobrancas: countMatch ? Number(countMatch[1]) : undefined,
      textoExtraido: extracted,
    };
  } finally {
    await dispose();
  }
}

export function calculateAdjustedMva(mvaOriginal: number, aliquotaInterestadual: number, aliquotaInterna: number, remetenteSimples = false): number {
  if (remetenteSimples || !mvaOriginal || aliquotaInterna <= aliquotaInterestadual) return mvaOriginal;
  return (((1 + mvaOriginal / 100) * (1 - aliquotaInterestadual / 100) / (1 - aliquotaInterna / 100)) - 1) * 100;
}

export function calculateIcmsStAudit(items: IcmsStAuditItem[], parameters: IcmsStAuditParameters): IcmsStAuditResultItem[] {
  return items.map(item => {
    const override = parameters.mvaOverrides?.[item.id];
    const hasXmlMva = item.mvaStXml > 0;
    const hasManualMva = Number.isFinite(override) || parameters.mvaOriginal > 0;
    const originalMva = Number.isFinite(override) ? Number(override) : parameters.mvaOriginal;
    const mvaAplicada = hasXmlMva
      ? item.mvaStXml
      : hasManualMva
        ? calculateAdjustedMva(originalMva, parameters.aliquotaInterestadual, parameters.aliquotaInterna + parameters.aliquotaFecoep, parameters.remetenteSimples)
        : 0;
    const origemMva: IcmsStAuditResultItem['origemMva'] = hasXmlMva ? 'xml' : hasManualMva ? 'manual' : 'ausente';
    const baseOperacao = item.valorProduto + item.frete + item.seguro + item.outrasDespesas + item.ipi - item.desconto;
    const baseStCalculada = mvaAplicada > 0 ? baseOperacao * (1 + mvaAplicada / 100) : 0;
    const aliquotaInterna = item.aliquotaStXml || parameters.aliquotaInterna;
    const icmsProprioConsiderado = item.icmsProprioXml > 0
      ? item.icmsProprioXml
      : (item.valorProduto + item.frete + item.seguro + item.outrasDespesas - item.desconto) * (parameters.aliquotaInterestadual / 100);
    const icmsStCalculado = baseStCalculada > 0 && aliquotaInterna > 0
      ? Math.max(0, baseStCalculada * (aliquotaInterna / 100) - icmsProprioConsiderado)
      : 0;
    const aliquotaFecoep = item.aliquotaFcpStXml || parameters.aliquotaFecoep;
    const fecoepCalculado = baseStCalculada > 0 ? baseStCalculada * (aliquotaFecoep / 100) : 0;
    const calculavel = mvaAplicada > 0 && aliquotaInterna > 0;
    const alertas: string[] = [];
    if (!item.cest || item.cest === '-') alertas.push('CEST ausente no XML');
    if (!hasXmlMva) alertas.push(hasManualMva ? 'MVA informada manualmente' : 'MVA não informada');
    if (!item.icmsProprioXml) alertas.push('ICMS próprio estimado pela alíquota interestadual');
    if (!item.aliquotaStXml) alertas.push('Alíquota interna informada nos parâmetros');
    if (!item.icmsStXml) alertas.push('XML sem ICMS-ST destacado');

    return {
      ...item,
      baseOperacao,
      mvaAplicada,
      origemMva,
      baseStCalculada,
      icmsProprioConsiderado,
      icmsStCalculado,
      fecoepCalculado,
      divergenciaXml: icmsStCalculado - item.icmsStXml,
      calculavel,
      alertas,
    };
  });
}
