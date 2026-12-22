import { loadPdfJsDocument } from '../utils/pdfToolsHelper';

export interface IcmsStAuditItem {
  id: string;
  arquivo: string;
  chave: string;
  numeroNota: string;
  dataEmissao: string;
  emitente: string;
  emitenteDocumento: string;
  emitenteIe: string;
  emitenteUf: string;
  destinatario: string;
  destinatarioDocumento: string;
  destinatarioIe: string;
  destinatarioUf: string;
  numeroItem: string;
  codigo: string;
  descricao: string;
  ncm: string;
  cest: string;
  cfop: string;
  cst: string;
  origemMercadoria: string;
  cstCompleto: string;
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
  cobrancas: SefazStCharge[];
  textoExtraido: string;
}

export interface SefazStCharge {
  numeroNota: string;
  emissao: string;
  vencimento: string;
  emitenteDocumento: string;
  tipo: 'icms-st' | 'fecoep';
  valor: number;
  situacao: string;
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
  origemMva: 'xml' | 'catalogo' | 'manual' | 'ausente';
  regraMva: string;
  aliquotaInterestadualAplicada: number;
  mvaXmlDivergente: boolean;
  classificacaoSt: 'aplicavel' | 'nao-aplicavel' | 'revisar';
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
      const emitenteDocumento = text(emit, 'CNPJ') || text(emit, 'CPF');
      const emitenteIe = text(emit, 'IE');
      const destinatario = text(dest, 'xNome') || 'Destinatário não informado';
      const destinatarioDocumento = text(dest, 'CNPJ') || text(dest, 'CPF');
      const destinatarioIe = text(dest, 'IE');
      const emitenteUf = text(firstByLocalName(emit, 'enderEmit'), 'UF');
      const destinatarioUf = text(firstByLocalName(dest, 'enderDest'), 'UF');

      const itens = allByLocalName(infNFe, 'det').map((det, index): IcmsStAuditItem => {
        const prod = firstByLocalName(det, 'prod');
        const imposto = firstByLocalName(det, 'imposto');
        const icms = firstByLocalName(imposto, 'ICMS');
        const ipi = firstByLocalName(imposto, 'IPI');
        const numeroItem = det.getAttribute('nItem') || String(index + 1);
        const origemMercadoria = text(icms, 'orig');
        const cst = text(icms, 'CST') || text(icms, 'CSOSN') || '-';
        return {
          id: `${chave || file.name}-${numeroItem}`,
          arquivo: file.name,
          chave,
          numeroNota: numero,
          dataEmissao,
          emitente,
          emitenteDocumento,
          emitenteIe,
          emitenteUf,
          destinatario,
          destinatarioDocumento,
          destinatarioIe,
          destinatarioUf,
          numeroItem,
          codigo: text(prod, 'cProd') || '-',
          descricao: text(prod, 'xProd') || '-',
          ncm: text(prod, 'NCM') || '-',
          cest: text(prod, 'CEST') || '-',
          cfop: text(prod, 'CFOP') || '-',
          cst,
          origemMercadoria,
          cstCompleto: origemMercadoria && cst !== '-' ? `${origemMercadoria}${cst}` : cst,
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
    const chargePattern = /(\d+)\s+(\d{2}\/\d{2}\/\d{4})\s+\$\s*([\d.,]+)\s+(Em\s+Aberto|Liquidado)\s*(ICMS\s+SUBSTITUI(?:Ç|C)(?:Ã|A)O\s+TRIBUT(?:Á|A)RIA\s*-\s*POR\s+OPERA(?:Ç|C)(?:Ã|A)O|FECOEP\s*-\s*ICMS\s+ST\s*-\s*OPERA(?:Ç|C)(?:Ã|A)O\s+INTERESTADUAL)\s*(\d{2}\/\d{2}\/\d{4})\s+([\d./-]+)/giu;
    const cobrancas: SefazStCharge[] = [...extracted.matchAll(chargePattern)].map(match => ({
      numeroNota: match[1],
      emissao: match[2],
      valor: parseCurrency(match[3]),
      situacao: match[4].replace(/\s+/g, ' '),
      tipo: /FECOEP/i.test(match[5]) ? 'fecoep' : 'icms-st',
      vencimento: match[6],
      emitenteDocumento: match[7],
    }));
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
      cobrancas,
      textoExtraido: extracted,
    };
  } finally {
    await dispose();
  }
}

interface MvaCatalogRule {
  original: number;
  adjusted: Record<number, number>;
  description: string;
}

const normalizeCest = (value: string) => value.replace(/\D/g, '').padStart(7, '0');

const getMvaCatalogRule = (item: IcmsStAuditItem): MvaCatalogRule | null => {
  const cest = normalizeCest(item.cest);
  if (cest === '1100700' && item.ncm.startsWith('3402')) {
    return { original: 30.26, adjusted: { 12: 46.02, 7: 54.32, 4: 59.30 }, description: 'CEST 11.007.00 — materiais de limpeza' };
  }
  if (cest === '0801900' && item.ncm.startsWith('8467')) {
    return { original: 71.93, adjusted: { 12: 92.74, 7: 103.69, 4: 110.26 }, description: 'CEST 08.019.00 — ferramentas com motor' };
  }
  if (cest.startsWith('01')) {
    return { original: 36.56, adjusted: { 12: 53.09, 7: 61.78, 4: 67 }, description: 'Anexo I — autopeças, índice de fidelidade' };
  }
  return null;
};

const isKnownCatalogCest = (value: string) => {
  const cest = normalizeCest(value);
  return cest === '1100700' || cest === '0801900' || cest.startsWith('01');
};

const roundCurrency = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const getInterstateRate = (item: IcmsStAuditItem, fallback: number): number => {
  if (['1', '2', '3', '8'].includes(item.origemMercadoria)) return 4;
  if (['MG', 'PR', 'RJ', 'RS', 'SC', 'SP'].includes(item.emitenteUf) && item.destinatarioUf !== item.emitenteUf) return 7;
  if (item.emitenteUf && item.destinatarioUf && item.emitenteUf !== item.destinatarioUf) return 12;
  return fallback;
};

export function calculateAdjustedMva(mvaOriginal: number, aliquotaInterestadual: number, aliquotaInterna: number, remetenteSimples = false): number {
  if (remetenteSimples || !mvaOriginal || aliquotaInterna <= aliquotaInterestadual) return mvaOriginal;
  return (((1 + mvaOriginal / 100) * (1 - aliquotaInterestadual / 100) / (1 - aliquotaInterna / 100)) - 1) * 100;
}

export function calculateIcmsStAudit(items: IcmsStAuditItem[], parameters: IcmsStAuditParameters): IcmsStAuditResultItem[] {
  return items.map(item => {
    const override = parameters.mvaOverrides?.[item.id];
    const hasXmlMva = item.mvaStXml > 0;
    const catalogRule = getMvaCatalogRule(item);
    const knownCestWithInvalidNcm = isKnownCatalogCest(item.cest) && !catalogRule;
    const hasCest = Boolean(item.cest && item.cest !== '-' && normalizeCest(item.cest) !== '0000000');
    const hasXmlSt = item.baseStXml > 0 || item.icmsStXml > 0 || hasXmlMva;
    const classificacaoSt: IcmsStAuditResultItem['classificacaoSt'] = catalogRule || (hasXmlSt && !knownCestWithInvalidNcm)
      ? 'aplicavel'
      : knownCestWithInvalidNcm
        ? 'nao-aplicavel'
      : hasCest
        ? 'revisar'
        : 'nao-aplicavel';
    const aliquotaInterestadualAplicada = getInterstateRate(item, parameters.aliquotaInterestadual);
    const hasItemOverride = Number.isFinite(override);
    const hasManualMva = hasItemOverride || parameters.mvaOriginal > 0;
    const mvaAplicada = hasItemOverride
        ? Number(override)
      : catalogRule
        ? (catalogRule.adjusted[aliquotaInterestadualAplicada] || calculateAdjustedMva(catalogRule.original, aliquotaInterestadualAplicada, parameters.aliquotaInterna + parameters.aliquotaFecoep, parameters.remetenteSimples))
      : hasXmlMva
        ? item.mvaStXml
      : hasManualMva
        ? calculateAdjustedMva(parameters.mvaOriginal, aliquotaInterestadualAplicada, parameters.aliquotaInterna + parameters.aliquotaFecoep, parameters.remetenteSimples)
        : 0;
    const origemMva: IcmsStAuditResultItem['origemMva'] = hasItemOverride ? 'manual' : catalogRule ? 'catalogo' : hasXmlMva ? 'xml' : hasManualMva ? 'manual' : 'ausente';
    const regraMva = hasItemOverride ? 'Ajuste manual do item' : catalogRule?.description || (hasXmlMva ? 'MVA do XML usada como fallback' : hasManualMva ? 'Parâmetro manual' : 'Sem regra automática');
    const mvaXmlDivergente = Boolean(catalogRule && hasXmlMva && Math.abs(item.mvaStXml - mvaAplicada) > 0.01);
    const baseOperacao = item.valorProduto + item.frete + item.seguro + item.outrasDespesas + item.ipi - item.desconto;
    const baseStCalculada = classificacaoSt === 'aplicavel' && mvaAplicada > 0 ? baseOperacao * (1 + mvaAplicada / 100) : 0;
    const aliquotaInterna = item.aliquotaStXml || parameters.aliquotaInterna;
    const icmsProprioConsiderado = (item.valorProduto + item.frete + item.seguro + item.outrasDespesas - item.desconto) * (aliquotaInterestadualAplicada / 100);
    const icmsStCalculado = baseStCalculada > 0 && aliquotaInterna > 0
      ? roundCurrency(Math.max(0, baseStCalculada * (aliquotaInterna / 100) - icmsProprioConsiderado))
      : 0;
    const aliquotaFecoep = item.aliquotaFcpStXml || parameters.aliquotaFecoep;
    const fecoepCalculado = baseStCalculada > 0 ? roundCurrency(baseStCalculada * (aliquotaFecoep / 100)) : 0;
    const calculavel = classificacaoSt === 'aplicavel' && mvaAplicada > 0 && aliquotaInterna > 0;
    const alertas: string[] = [];
    if (knownCestWithInvalidNcm) alertas.push('CEST informado no XML é incompatível com o NCM; item fora do cálculo de ST');
    else if (classificacaoSt === 'nao-aplicavel') alertas.push('Sem CEST ou destaque de ST no XML; item fora do cálculo de ST');
    else if (!item.cest || item.cest === '-') alertas.push('CEST ausente no XML');
    if (catalogRule) alertas.push('MVA legal identificada por CEST e NCM');
    else if (hasXmlMva) alertas.push('MVA do XML usada como fallback; regra legal não cadastrada');
    else if (classificacaoSt === 'revisar') alertas.push('CEST/NCM sem regra legal cadastrada; revisar classificação');
    else if (classificacaoSt === 'aplicavel') alertas.push(hasManualMva ? 'MVA informada manualmente' : 'MVA não informada');
    if (mvaXmlDivergente) alertas.push(`MVA do XML (${item.mvaStXml.toFixed(2)}%) diverge da MVA legal (${mvaAplicada.toFixed(2)}%)`);
    if (!item.icmsProprioXml) alertas.push('XML sem destaque do ICMS próprio');
    if (!item.aliquotaStXml) alertas.push('Alíquota interna informada nos parâmetros');
    if (!item.icmsStXml) alertas.push('XML sem ICMS-ST destacado');

    return {
      ...item,
      baseOperacao,
      mvaAplicada,
      origemMva,
      regraMva,
      aliquotaInterestadualAplicada,
      mvaXmlDivergente,
      classificacaoSt,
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
