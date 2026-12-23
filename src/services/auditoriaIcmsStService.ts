import { loadPdfJsDocument } from '../utils/pdfToolsHelper';
import mvaCatalogData from '../data/icmsStMvaAlagoas.json';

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
  consumidorFinal: boolean;
  indicadorIeDestinatario: string;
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
  baseIcmsXml: number;
  aliquotaIcmsXml: number;
  reducaoBaseXml: number;
  baseStXml: number;
  mvaStXml: number;
  aliquotaStXml: number;
  icmsStXml: number;
  aliquotaFcpStXml: number;
  fcpStXml: number;
  baseUfDestinoXml: number;
  aliquotaInternaDestinoXml: number;
  aliquotaInterestadualXml: number;
  difalDestinoXml: number;
  fcpDestinoXml: number;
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
  modalidade: 'icms-st' | 'antecipado' | 'difal' | 'nao-identificada';
  componente: 'icms' | 'fecoep';
  descricao: string;
  valor: number;
  situacao: string;
}

export interface IcmsStAuditParameters {
  mvaOriginal: number;
  aliquotaInterestadual: number;
  aliquotaInterna: number;
  aliquotaFecoep: number;
  remetenteSimples: boolean;
  finalidadeEntrada?: 'auto' | 'revenda' | 'uso-consumo' | 'ativo-imobilizado' | 'industrializacao';
  reducaoBaseAntecipado?: number;
  diferimentoAtivoAtacadista?: boolean;
  segmentoEmpresa?: string;
  usarMva2?: boolean;
  mvaOverrides?: Record<string, number>;
}

export const ICMS_ST_BUSINESS_SEGMENTS = [
  { value: '', label: 'Não aplicar regra por segmento', cestPrefixes: [] },
  { value: 'outros', label: 'Outros / sem revenda de mercadorias sujeitas à ST', cestPrefixes: [] },
  { value: 'automotivo', label: 'Automotivo, autopeças e motocicletas', cestPrefixes: ['01', '15', '23', '24'] },
  { value: 'bebidas', label: 'Bebidas', cestPrefixes: ['02', '03'] },
  { value: 'tabacaria', label: 'Cigarros e produtos de tabacaria', cestPrefixes: ['04'] },
  { value: 'construcao', label: 'Construção, acabamento e cimento', cestPrefixes: ['05', '10'] },
  { value: 'combustiveis', label: 'Combustíveis e lubrificantes', cestPrefixes: ['06'] },
  { value: 'ferramentas-eletricos', label: 'Ferramentas, lâmpadas e materiais elétricos', cestPrefixes: ['08', '09', '12'] },
  { value: 'limpeza', label: 'Materiais de limpeza', cestPrefixes: ['11'] },
  { value: 'farmaceutico', label: 'Medicamentos e produtos farmacêuticos', cestPrefixes: ['13'] },
  { value: 'papelaria', label: 'Papel, plástico e papelaria', cestPrefixes: ['14', '18'] },
  { value: 'alimentos', label: 'Produtos alimentícios', cestPrefixes: ['16'] },
  { value: 'higiene-cosmeticos', label: 'Higiene pessoal e cosméticos', cestPrefixes: ['17'] },
  { value: 'eletroeletronicos', label: 'Eletrônicos e eletrodomésticos', cestPrefixes: ['19'] },
  { value: 'pet', label: 'Rações para animais', cestPrefixes: ['20'] },
  { value: 'sorvetes', label: 'Sorvetes e preparados', cestPrefixes: ['21'] },
  { value: 'tintas', label: 'Tintas e vernizes', cestPrefixes: ['22'] },
  { value: 'porta-a-porta', label: 'Venda porta a porta', cestPrefixes: ['25'] },
  { value: 'vidros', label: 'Vidros', cestPrefixes: ['26'] },
] as const;

export interface IcmsStAuditResultItem extends IcmsStAuditItem {
  baseOperacao: number;
  mvaAplicada: number;
  origemMva: 'xml' | 'catalogo' | 'manual' | 'ausente';
  regraMva: string;
  cestLegal: string;
  cestDivergente: boolean;
  aliquotaInterestadualAplicada: number;
  mvaXmlDivergente: boolean;
  classificacaoSt: 'aplicavel' | 'nao-aplicavel' | 'revisar';
  modalidade: 'icms-st' | 'antecipado' | 'difal-contribuinte' | 'difal-nao-contribuinte' | 'nao-incidente' | 'revisar';
  modalidadeLabel: string;
  legislacao: string;
  baseCalculoModalidade: number;
  icmsModalidadeCalculado: number;
  fecoepModalidadeCalculado: number;
  totalModalidadeCalculado: number;
  valorXmlModalidade: number;
  diferencaModalidadeXml: number;
  recomendacao: string;
  valorDiferido: number;
  foraSegmentoEmpresa: boolean;
  segmentoCest: string;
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
      const consumidorFinal = text(ide, 'indFinal') === '1';
      const indicadorIeDestinatario = text(dest, 'indIEDest');

      const itens = allByLocalName(infNFe, 'det').map((det, index): IcmsStAuditItem => {
        const prod = firstByLocalName(det, 'prod');
        const imposto = firstByLocalName(det, 'imposto');
        const icms = firstByLocalName(imposto, 'ICMS');
        const ipi = firstByLocalName(imposto, 'IPI');
        const icmsUfDest = firstByLocalName(imposto, 'ICMSUFDest');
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
          consumidorFinal,
          indicadorIeDestinatario,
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
          baseIcmsXml: number(icms, 'vBC'),
          aliquotaIcmsXml: number(icms, 'pICMS'),
          reducaoBaseXml: number(icms, 'pRedBC'),
          baseStXml: number(icms, 'vBCST'),
          mvaStXml: number(icms, 'pMVAST'),
          aliquotaStXml: number(icms, 'pICMSST'),
          icmsStXml: number(icms, 'vICMSST'),
          aliquotaFcpStXml: number(icms, 'pFCPST'),
          fcpStXml: number(icms, 'vFCPST'),
          baseUfDestinoXml: number(icmsUfDest, 'vBCUFDest'),
          aliquotaInternaDestinoXml: number(icmsUfDest, 'pICMSUFDest'),
          aliquotaInterestadualXml: number(icmsUfDest, 'pICMSInter'),
          difalDestinoXml: number(icmsUfDest, 'vICMSUFDest'),
          fcpDestinoXml: number(icmsUfDest, 'vFCPUFDest'),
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
    const isCalcAuditReport = /Auditoria\s+Tribut[aá]ria\s+de\s+Entradas/i.test(extracted)
      && /Sistema\s+Calc/i.test(extracted);
    if (isCalcAuditReport) {
      throw new Error(`${file.name}: este arquivo foi gerado pelo Sistema Calc. Carregue somente o relatório oficial de cobranças da SEFAZ/AL.`);
    }
    const isOfficialSefazReport = /Governo\s+do\s+Estado\s+de\s+Alagoas/i.test(extracted)
      && /Secretaria\s+de\s+Estado\s+da\s+Fazenda\s+de\s+Alagoas/i.test(extracted)
      && /Relat[oó]rio\s+de\s+Cobran[cç]as\s+de\s+Documentos\s+Fiscais\s+Eletr[oô]nicos/i.test(extracted);
    if (!isOfficialSefazReport) {
      throw new Error(`${file.name}: o arquivo não foi reconhecido como relatório oficial de cobranças da SEFAZ/AL.`);
    }
    const chargePattern = /(\d+)\s+(\d{2}\/\d{2}\/\d{4})\s+\$\s*([\d.,]+)\s+(Em\s+Aberto|Liquidado)\s+(.{3,160}?)\s+(\d{2}\/\d{2}\/\d{4})\s+([\d./-]+)/giu;
    const cobrancas: SefazStCharge[] = [...extracted.matchAll(chargePattern)].flatMap(match => {
      const descricao = match[5].replace(/\s+/g, ' ').trim();
      if (!/(ICMS|FECOEP)/i.test(descricao)) return [];
      const modalidade: SefazStCharge['modalidade'] = /DIFAL|DIFERENCIAL/i.test(descricao)
        ? 'difal'
        : /ANTECIP/i.test(descricao)
          ? 'antecipado'
          : /SUBSTITUI|ICMS\s*ST/i.test(descricao)
            ? 'icms-st'
            : 'nao-identificada';
      const componente: SefazStCharge['componente'] = /FECOEP|FCP/i.test(descricao) ? 'fecoep' : 'icms';
      return [{
        numeroNota: match[1],
        emissao: match[2],
        valor: parseCurrency(match[3]),
        situacao: match[4].replace(/\s+/g, ' '),
        tipo: componente === 'fecoep' ? 'fecoep' as const : 'icms-st' as const,
        modalidade,
        componente,
        descricao,
        vencimento: match[6],
        emitenteDocumento: match[7],
      }];
    });
    const currencies = [...extracted.matchAll(/\$\s*[\d.,]+/g)].map(match => parseCurrency(match[0]));
    if (currencies.length < 3) throw new Error('Não foi possível identificar os totais de ICMS-ST e FECOEP no relatório.');

    const chargedIcms = cobrancas.filter(charge => charge.componente === 'icms').reduce((total, charge) => total + charge.valor, 0);
    const chargedFecoep = cobrancas.filter(charge => charge.componente === 'fecoep').reduce((total, charge) => total + charge.valor, 0);
    const totalIcms = cobrancas.length ? chargedIcms : currencies.at(-3) || 0;
    const totalFecoep = cobrancas.length ? chargedFecoep : currencies.at(-2) || 0;
    const totalGeral = cobrancas.length ? chargedIcms + chargedFecoep : currencies.at(-1) || 0;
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

interface MvaCatalogEntry {
  status: string;
  anexo: string;
  segmento: string;
  cest: string;
  ncm: string;
  descricao: string;
  mva: number | null;
  mva2: number | null;
  condicaoMva2: string | null;
  cargaInterna: number | null;
  ajustada12: number | null;
  ajustada7: number | null;
  ajustada4: number | null;
  mva2Ajustada12: number | null;
  mva2Ajustada7: number | null;
  mva2Ajustada4: number | null;
  observacao: string | null;
  pagina: number | null;
}

const activeMvaCatalog = (mvaCatalogData.rules as MvaCatalogEntry[]).filter(rule => rule.status === 'Vigente no PDF');

const normalizeCest = (value: string) => value.replace(/\D/g, '').padStart(7, '0');
const normalizeNcm = (value: string) => value.replace(/\D/g, '');

const ncmMatches = (itemNcm: string, ruleNcm: string) => {
  const item = normalizeNcm(itemNcm);
  const rule = normalizeNcm(ruleNcm);
  return Boolean(item && rule && item.startsWith(rule));
};

const getMvaCatalogEntry = (item: IcmsStAuditItem): MvaCatalogEntry | null => {
  const cest = normalizeCest(item.cest);
  const hasCest = Boolean(item.cest && item.cest !== '-' && cest !== '0000000');
  let candidates = activeMvaCatalog.filter(rule => {
    const sameCest = hasCest && normalizeCest(rule.cest) === cest;
    if (hasCest && !sameCest) return false;
    return !rule.ncm || ncmMatches(item.ncm, rule.ncm);
  });
  if (!hasCest) {
    candidates = candidates.filter(rule => rule.ncm && ncmMatches(item.ncm, rule.ncm));
    const maxSpecificity = Math.max(0, ...candidates.map(rule => normalizeNcm(rule.ncm).length));
    candidates = candidates.filter(rule => normalizeNcm(rule.ncm).length === maxSpecificity);
    if (new Set(candidates.map(rule => `${rule.cest}|${rule.segmento}`)).size > 1) return null;
  }
  return candidates.sort((a, b) => normalizeNcm(b.ncm).length - normalizeNcm(a.ncm).length)[0] || null;
};

const getUniqueMvaCatalogEntryByNcm = (item: IcmsStAuditItem): MvaCatalogEntry | null => {
  let candidates = activeMvaCatalog.filter(rule => rule.ncm && ncmMatches(item.ncm, rule.ncm));
  const maxSpecificity = Math.max(0, ...candidates.map(rule => normalizeNcm(rule.ncm).length));
  candidates = candidates.filter(rule => normalizeNcm(rule.ncm).length === maxSpecificity);
  if (new Set(candidates.map(rule => `${normalizeCest(rule.cest)}|${rule.segmento}`)).size !== 1) return null;
  return candidates.sort((a, b) => normalizeNcm(b.ncm).length - normalizeNcm(a.ncm).length)[0] || null;
};

const isKnownCatalogCest = (value: string) => {
  const cest = normalizeCest(value);
  return activeMvaCatalog.some(rule => rule.cest && normalizeCest(rule.cest) === cest);
};

const hasCatalogNcmCandidate = (value: string) => activeMvaCatalog.some(rule => rule.ncm && ncmMatches(value, rule.ncm));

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
    const xmlCatalogEntry = getMvaCatalogEntry(item);
    const ncmCatalogEntry = getUniqueMvaCatalogEntryByNcm(item);
    const hasCest = Boolean(item.cest && item.cest !== '-' && normalizeCest(item.cest) !== '0000000');
    const correctedCatalogEntry = hasCest && !xmlCatalogEntry ? ncmCatalogEntry : null;
    const catalogEntry = xmlCatalogEntry || correctedCatalogEntry || (!hasCest ? ncmCatalogEntry : null);
    const useMva2 = Boolean(parameters.usarMva2 && catalogEntry?.mva2 != null);
    const catalogOriginal = useMva2 ? catalogEntry?.mva2 : catalogEntry?.mva;
    const catalogAdjusted = useMva2
      ? { 12: catalogEntry?.mva2Ajustada12, 7: catalogEntry?.mva2Ajustada7, 4: catalogEntry?.mva2Ajustada4 }
      : { 12: catalogEntry?.ajustada12, 7: catalogEntry?.ajustada7, 4: catalogEntry?.ajustada4 };
    const useCatalogAdjusted = catalogEntry?.cargaInterna != null && Math.abs(catalogEntry.cargaInterna - (parameters.aliquotaInterna + parameters.aliquotaFecoep)) <= 0.01;
    const catalogRule: MvaCatalogRule | null = catalogEntry && catalogOriginal != null ? {
      original: catalogOriginal,
      adjusted: useCatalogAdjusted ? Object.fromEntries(Object.entries(catalogAdjusted).filter((entry): entry is [string, number] => entry[1] != null).map(([rate, value]) => [Number(rate), value])) : {},
      description: `${catalogEntry.segmento} · CEST ${catalogEntry.cest || 'sem CEST'} · Anexo ${catalogEntry.anexo}${catalogEntry.pagina ? ` · pág. ${catalogEntry.pagina}` : ''}${useMva2 && catalogEntry.condicaoMva2 ? ` · MVA 2: ${catalogEntry.condicaoMva2}` : ''}`,
    } : null;
    const hasNcmCatalogCandidate = hasCatalogNcmCandidate(item.ncm);
    const knownCestWithInvalidNcm = hasCest && isKnownCatalogCest(item.cest) && !xmlCatalogEntry;
    const invalidCestWithoutNcmRule = knownCestWithInvalidNcm && !hasNcmCatalogCandidate;
    const cestLegal = catalogEntry?.cest || (invalidCestWithoutNcmRule ? '-' : hasCest ? item.cest : '-');
    const cestDivergente = Boolean(hasCest && catalogEntry?.cest && normalizeCest(item.cest) !== normalizeCest(catalogEntry.cest));
    const knownNcmWithoutCest = !hasCest && hasCatalogNcmCandidate(item.ncm);
    const taxCodeIndicatesSt = ['10', '30', '60', '70', '201', '202', '203', '500'].includes(item.cst)
      || ['5405', '6404', '6405'].includes(item.cfop);
    const segmentoSelecionado = ICMS_ST_BUSINESS_SEGMENTS.find(segment => segment.value === parameters.segmentoEmpresa);
    const segmentoCest = normalizeCest(hasCest ? item.cest : catalogEntry?.cest || '').slice(0, 2).replace(/^00$/, '');
    const foraSegmentoEmpresa = Boolean(segmentoSelecionado?.value && segmentoCest && !segmentoSelecionado.cestPrefixes.includes(segmentoCest as never));
    const hasXmlSt = item.baseStXml > 0 || item.icmsStXml > 0 || hasXmlMva;
    const classificacaoSt: IcmsStAuditResultItem['classificacaoSt'] = cestDivergente
      ? 'aplicavel'
      : invalidCestWithoutNcmRule
      ? 'nao-aplicavel'
      : knownCestWithInvalidNcm
      ? 'revisar'
      : hasXmlSt
        ? 'aplicavel'
      : hasCest && catalogRule
        ? 'aplicavel'
      : hasCest || taxCodeIndicatesSt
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
    if (cestDivergente) alertas.push(`CEST do XML ${item.cest} incompatível; o enquadramento pelo NCM indica ${cestLegal}`);
    else if (invalidCestWithoutNcmRule) alertas.push(`CEST ${item.cest} incompatível com o NCM ${item.ncm}; como o NCM não possui regra legal de ST no catálogo, o CEST foi ignorado`);
    else if (knownCestWithInvalidNcm) alertas.push('CEST informado no XML é incompatível com o NCM e não foi possível identificar uma regra legal única');
    else if (knownNcmWithoutCest) alertas.push('NCM consta no catálogo de ST, mas sem CEST ou indicação de ST no XML a entrada segue a regra normal da finalidade selecionada');
    else if (taxCodeIndicatesSt && !hasCest) alertas.push('CST/CSOSN ou CFOP indica operação com ST, mas o XML não informa CEST; revisar o documento fiscal');
    else if (classificacaoSt === 'nao-aplicavel') alertas.push('Sem CEST ou destaque de ST no XML; item fora do cálculo de ST');
    else if (!item.cest || item.cest === '-') alertas.push('CEST ausente no XML');
    if (catalogRule) alertas.push('MVA legal identificada por CEST e NCM');
    else if (hasXmlMva) alertas.push('MVA do XML usada como fallback; regra legal não cadastrada');
    else if (classificacaoSt === 'revisar') alertas.push(catalogEntry?.observacao || 'CEST/NCM localizado, mas sem MVA única; revisar a regra legal');
    else if (classificacaoSt === 'aplicavel') alertas.push(hasManualMva ? 'MVA informada manualmente' : 'MVA não informada');
    if (mvaXmlDivergente) alertas.push(`MVA do XML (${item.mvaStXml.toFixed(2)}%) diverge da MVA legal (${mvaAplicada.toFixed(2)}%)`);
    if (!item.icmsProprioXml) alertas.push('XML sem destaque do ICMS próprio');
    if (!item.aliquotaStXml) alertas.push('Alíquota interna informada nos parâmetros');
    if (!item.icmsStXml) alertas.push('XML sem ICMS-ST destacado');

    const interstate = Boolean(item.emitenteUf && item.destinatarioUf && item.emitenteUf !== item.destinatarioUf && item.destinatarioUf === 'AL');
    const recipientIsContributor = item.indicadorIeDestinatario === '1' || Boolean(item.destinatarioIe);
    const purpose = parameters.finalidadeEntrada || 'auto';
    const automaticContributorDifal = purpose === 'auto' && item.consumidorFinal && recipientIsContributor;
    const useOrAsset = purpose === 'uso-consumo' || purpose === 'ativo-imobilizado' || foraSegmentoEmpresa || automaticContributorDifal;
    const automaticNonContributorDifal = item.consumidorFinal && !recipientIsContributor;
    let modalidade: IcmsStAuditResultItem['modalidade'];
    if (!interstate) modalidade = 'nao-incidente';
    else if (automaticNonContributorDifal) modalidade = 'difal-nao-contribuinte';
    else if (knownCestWithInvalidNcm && !invalidCestWithoutNcmRule && !cestDivergente) modalidade = 'revisar';
    else if (useOrAsset) modalidade = 'difal-contribuinte';
    else if (classificacaoSt === 'aplicavel') modalidade = 'icms-st';
    else if (classificacaoSt === 'revisar') modalidade = 'revisar';
    else if (purpose === 'industrializacao') modalidade = 'revisar';
    else modalidade = 'antecipado';

    const totalInternalRate = parameters.aliquotaInterna + parameters.aliquotaFecoep;
    const sourceTax = item.icmsProprioXml || roundCurrency(baseOperacao * (aliquotaInterestadualAplicada / 100));
    let baseCalculoModalidade = 0;
    let icmsModalidadeCalculado = 0;
    let fecoepModalidadeCalculado = 0;
    let valorXmlModalidade = 0;
    let legislacao = '';
    let recomendacao = '';
    let modalidadeLabel = '';
    let valorDiferido = 0;

    if (modalidade === 'icms-st') {
      modalidadeLabel = 'ICMS-ST';
      baseCalculoModalidade = baseStCalculada;
      icmsModalidadeCalculado = icmsStCalculado;
      fecoepModalidadeCalculado = fecoepCalculado;
      valorXmlModalidade = item.icmsStXml + item.fcpStXml;
      legislacao = 'Decreto AL nº 90.309/2023; Convênio ICMS nº 142/2018; LC nº 87/1996, arts. 6º a 10.';
    } else if (modalidade === 'antecipado') {
      modalidadeLabel = 'ICMS Antecipado';
      const reducaoXmlCompativel = Math.abs(item.reducaoBaseXml - 29.41) <= 0.02 ? item.reducaoBaseXml : 0;
      const reducao = reducaoXmlCompativel || parameters.reducaoBaseAntecipado || 0;
      const basePorDentro = totalInternalRate < 100 ? baseOperacao / (1 - totalInternalRate / 100) : 0;
      baseCalculoModalidade = roundCurrency(basePorDentro * (1 - reducao / 100));
      icmsModalidadeCalculado = roundCurrency(Math.max(0, baseCalculoModalidade * ((parameters.aliquotaInterna - aliquotaInterestadualAplicada) / 100)));
      fecoepModalidadeCalculado = roundCurrency(baseCalculoModalidade * (parameters.aliquotaFecoep / 100));
      legislacao = 'Lei AL nº 6.474/2004; RICMS/AL, arts. 591-A a 591-G e 591-D; Comunicado SURE nº 3/2026; Lei AL nº 6.558/2004.';
      if (reducao) alertas.push(`Redução de base de ${reducao.toFixed(2)}% aplicada ao Antecipado`);
      if (purpose === 'auto') alertas.push('Finalidade presumida como revenda; confirme se a entrada foi para uso/consumo ou ativo imobilizado');
    } else if (modalidade === 'difal-contribuinte') {
      modalidadeLabel = 'DIFAL — contribuinte';
      baseCalculoModalidade = totalInternalRate < 100 ? roundCurrency((baseOperacao - sourceTax) / (1 - totalInternalRate / 100)) : 0;
      icmsModalidadeCalculado = roundCurrency(Math.max(0, baseCalculoModalidade * (parameters.aliquotaInterna / 100) - sourceTax));
      fecoepModalidadeCalculado = roundCurrency(baseCalculoModalidade * (parameters.aliquotaFecoep / 100));
      valorXmlModalidade = foraSegmentoEmpresa ? item.icmsStXml + item.fcpStXml : 0;
      legislacao = 'Lei AL nº 5.900/1996, arts. 2º, V, e 6º, VI; Decreto AL nº 35.245/1991 (RICMS/AL).';
      if (automaticContributorDifal) alertas.push('NF-e marcada pelo emitente como operação com consumidor final contribuinte; entrada tratada automaticamente como uso/consumo para o cálculo do DIFAL');
      if (foraSegmentoEmpresa) alertas.push(`CEST ${segmentoCest} fora do segmento selecionado; entrada tratada como uso e consumo`);
      if (purpose === 'ativo-imobilizado' && parameters.diferimentoAtivoAtacadista) {
        valorDiferido = roundCurrency(icmsModalidadeCalculado + fecoepModalidadeCalculado);
        icmsModalidadeCalculado = 0;
        fecoepModalidadeCalculado = 0;
        legislacao = 'Decreto AL nº 106.261/2026, art. 16-A do Decreto nº 20.747/2012: diferimento para atacadista especificamente credenciado.';
        alertas.push('Diferimento condicionado a credenciamento específico, faturamento mínimo e incremento de ICMS');
      }
    } else if (modalidade === 'difal-nao-contribuinte') {
      modalidadeLabel = 'DIFAL — não contribuinte';
      baseCalculoModalidade = item.baseUfDestinoXml || baseOperacao;
      icmsModalidadeCalculado = roundCurrency(Math.max(0, baseCalculoModalidade * ((parameters.aliquotaInterna - aliquotaInterestadualAplicada) / 100)));
      fecoepModalidadeCalculado = roundCurrency(baseCalculoModalidade * (parameters.aliquotaFecoep / 100));
      valorXmlModalidade = item.difalDestinoXml + item.fcpDestinoXml;
      legislacao = 'LC nº 190/2022; Lei AL nº 7.734/2015; Decreto AL nº 46.723/2016; Convênio ICMS nº 236/2021.';
    } else if (modalidade === 'revisar') {
      modalidadeLabel = 'Revisar enquadramento';
      legislacao = 'Validar NCM/CEST, finalidade da entrada, benefício fiscal e regras específicas antes do cálculo.';
    } else {
      modalidadeLabel = 'Fora do escopo interestadual';
      legislacao = 'Operação não identificada como entrada interestadual destinada a Alagoas.';
    }

    const totalModalidadeCalculado = roundCurrency(icmsModalidadeCalculado + fecoepModalidadeCalculado);
    const diferencaModalidadeXml = roundCurrency(totalModalidadeCalculado - valorXmlModalidade);
    if (valorDiferido > 0) recomendacao = `DIFAL diferido em ${valorDiferido.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}; manter controle até desincorporação ou mudança de destinação do bem.`;
    else if (modalidade === 'revisar') recomendacao = 'Confirmar o enquadramento tributário antes de solicitar ajuste.';
    else if (modalidade === 'nao-incidente') recomendacao = 'Nenhuma correção estadual interestadual identificada.';
    else if (Math.abs(diferencaModalidadeXml) <= 0.05 && valorXmlModalidade > 0) recomendacao = 'Valor destacado no XML está conferente.';
    else if (valorXmlModalidade <= 0 && totalModalidadeCalculado > 0) recomendacao = `Solicitar inclusão/recolhimento de ${modalidadeLabel}: ${totalModalidadeCalculado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`;
    else if (diferencaModalidadeXml < -0.05) recomendacao = `Possível recolhimento a maior de ${Math.abs(diferencaModalidadeXml).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}; solicitar retificação/restituição após conferência.`;
    else recomendacao = `Possível diferença a recolher de ${diferencaModalidadeXml.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}; solicitar correção após conferência.`;

    return {
      ...item,
      baseOperacao,
      mvaAplicada,
      origemMva,
      regraMva,
      cestLegal,
      cestDivergente,
      aliquotaInterestadualAplicada,
      mvaXmlDivergente,
      classificacaoSt,
      modalidade,
      modalidadeLabel,
      legislacao,
      baseCalculoModalidade,
      icmsModalidadeCalculado,
      fecoepModalidadeCalculado,
      totalModalidadeCalculado,
      valorXmlModalidade,
      diferencaModalidadeXml,
      recomendacao,
      valorDiferido,
      foraSegmentoEmpresa,
      segmentoCest,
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
