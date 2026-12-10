export interface NfeItem {
  numeroItem: string;
  codigo: string;
  descricao: string;
  ncm: string;
  cfop: string;
  cst: string;
  unidade: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
}

export interface ParsedNfeDocument {
  id: string;
  fileName: string;
  modelo: string;
  numero: string;
  serie: string;
  chaveAcesso: string;
  dataEmissao: string;
  naturezaOperacao: string;
  emitenteNome: string;
  emitenteDocumento: string;
  destinatarioNome: string;
  destinatarioDocumento: string;
  valorProdutos: number;
  valorDesconto: number;
  valorFrete: number;
  valorIcms: number;
  valorIpi: number;
  valorPis: number;
  valorCofins: number;
  valorTotal: number;
  itens: NfeItem[];
}

export interface NfeParseFailure {
  fileName: string;
  reason: string;
}

/**
 * Formats a numeric string as Brazilian CPF (11 digits) or CNPJ (14 digits).
 */
export function formatCpfCnpj(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  }
  if (digits.length === 14) {
    return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  }
  return raw;
}

/**
 * Formats a 44-digit NF-e access key in groups of 4 digits for readability.
 */
export function formatChaveAcesso(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 44) return raw;
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function getFirstElementByLocalName(parent: Document | Element | null, localName: string): Element | null {
  if (!parent) return null;
  const elements = parent.getElementsByTagName('*');
  for (let i = 0; i < elements.length; i++) {
    if (elements[i].localName === localName) {
      return elements[i];
    }
  }
  return null;
}

function getElementsByLocalName(parent: Document | Element | null, localName: string): Element[] {
  if (!parent) return [];
  const elements = parent.getElementsByTagName('*');
  const matched: Element[] = [];
  for (let i = 0; i < elements.length; i++) {
    if (elements[i].localName === localName) {
      matched.push(elements[i]);
    }
  }
  return matched;
}

function getText(parent: Element | null, localName: string): string {
  return getFirstElementByLocalName(parent, localName)?.textContent?.trim() ?? '';
}

function getNumber(parent: Element | null, localName: string): number {
  const raw = getText(parent, localName);
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatIsoDateBr(isoDate: string): string {
  if (!isoDate) return '-';
  const datePart = isoDate.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Parses one or more NF-e / NFC-e XML files locally using the browser DOMParser.
 */
export async function parseNfeXmlFiles(
  files: File[]
): Promise<{ parsed: ParsedNfeDocument[]; failures: NfeParseFailure[] }> {
  const parser = new DOMParser();
  const parsed: ParsedNfeDocument[] = [];
  const failures: NfeParseFailure[] = [];

  for (const file of files) {
    try {
      const text = await file.text();
      const xmlDoc = parser.parseFromString(text, 'application/xml');
      if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
        failures.push({ fileName: file.name, reason: 'XML malformado ou inválido.' });
        continue;
      }

      const infNFe = getFirstElementByLocalName(xmlDoc, 'infNFe');
      if (!infNFe) {
        failures.push({ fileName: file.name, reason: 'Tag <infNFe> não encontrada (não parece ser NF-e/NFC-e).' });
        continue;
      }

      const ide = getFirstElementByLocalName(infNFe, 'ide');
      const emit = getFirstElementByLocalName(infNFe, 'emit');
      const dest = getFirstElementByLocalName(infNFe, 'dest');
      const icmsTot = getFirstElementByLocalName(infNFe, 'ICMSTot');

      const rawIdAttr = infNFe.getAttribute('Id') ?? '';
      const protChave = getText(getFirstElementByLocalName(xmlDoc, 'infProt'), 'chNFe');
      const chaveAcesso = (protChave || rawIdAttr.replace(/^NFe/i, '')).replace(/\D/g, '');

      const emitDoc = getText(emit, 'CNPJ') || getText(emit, 'CPF');
      const destDoc = getText(dest, 'CNPJ') || getText(dest, 'CPF') || getText(dest, 'idEstrangeiro');

      const detNodes = getElementsByLocalName(infNFe, 'det');
      const itens: NfeItem[] = detNodes.map((det, idx) => {
        const prod = getFirstElementByLocalName(det, 'prod');
        const imposto = getFirstElementByLocalName(det, 'imposto');
        const icmsGroup = getFirstElementByLocalName(imposto, 'ICMS');
        const cst = getText(icmsGroup, 'CST') || getText(icmsGroup, 'CSOSN') || '-';

        return {
          numeroItem: det.getAttribute('nItem') || String(idx + 1),
          codigo: getText(prod, 'cProd') || '-',
          descricao: getText(prod, 'xProd') || '-',
          ncm: getText(prod, 'NCM') || '-',
          cfop: getText(prod, 'CFOP') || '-',
          cst,
          unidade: getText(prod, 'uCom') || '-',
          quantidade: getNumber(prod, 'qCom'),
          valorUnitario: getNumber(prod, 'vUnCom'),
          valorTotal: getNumber(prod, 'vProd'),
        };
      });

      parsed.push({
        id: `${file.name}-${chaveAcesso || Math.random().toString(36).slice(2, 8)}`,
        fileName: file.name,
        modelo: getText(ide, 'mod') || '-',
        numero: getText(ide, 'nNF') || '-',
        serie: getText(ide, 'serie') || '-',
        chaveAcesso,
        dataEmissao: formatIsoDateBr(getText(ide, 'dhEmi') || getText(ide, 'dEmi')),
        naturezaOperacao: getText(ide, 'natOp') || '-',
        emitenteNome: getText(emit, 'xNome') || getText(emit, 'xFant') || '-',
        emitenteDocumento: emitDoc ? formatCpfCnpj(emitDoc) : '-',
        destinatarioNome: getText(dest, 'xNome') || 'Consumidor Final / Não informado',
        destinatarioDocumento: destDoc ? formatCpfCnpj(destDoc) : '-',
        valorProdutos: getNumber(icmsTot, 'vProd'),
        valorDesconto: getNumber(icmsTot, 'vDesc'),
        valorFrete: getNumber(icmsTot, 'vFrete'),
        valorIcms: getNumber(icmsTot, 'vICMS'),
        valorIpi: getNumber(icmsTot, 'vIPI'),
        valorPis: getNumber(icmsTot, 'vPIS'),
        valorCofins: getNumber(icmsTot, 'vCOFINS'),
        valorTotal: getNumber(icmsTot, 'vNF'),
        itens,
      });
    } catch {
      failures.push({ fileName: file.name, reason: 'Erro inesperado ao ler o arquivo XML.' });
    }
  }

  return { parsed, failures };
}

function escapeCsvCell(value: string | number, delimiter: string): string {
  const text = String(value ?? '');
  if (text.includes(delimiter) || text.includes('"') || text.includes('\n') || text.includes('\r')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatPtBrNumber(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace('.', ',');
}

/**
 * Generates an Excel-ready UTF-8 BOM CSV blob from structured rows.
 */
export function buildCsvBlob(headers: string[], rows: Array<Array<string | number>>, delimiter = ';'): Blob {
  const lines = [
    headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter)),
  ];
  return new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
}

export function buildNfeSummaryCsvBlob(docs: ParsedNfeDocument[]): Blob {
  const headers = [
    'Arquivo',
    'Modelo',
    'Numero',
    'Serie',
    'Data Emissao',
    'Chave Acesso',
    'Natureza Operacao',
    'Emitente',
    'Doc Emitente',
    'Destinatario',
    'Doc Destinatario',
    'Valor Produtos',
    'Desconto',
    'Frete',
    'ICMS',
    'IPI',
    'PIS',
    'COFINS',
    'Valor Total NF',
  ];

  const rows = docs.map((doc) => [
    doc.fileName,
    doc.modelo,
    doc.numero,
    doc.serie,
    doc.dataEmissao,
    doc.chaveAcesso,
    doc.naturezaOperacao,
    doc.emitenteNome,
    doc.emitenteDocumento,
    doc.destinatarioNome,
    doc.destinatarioDocumento,
    formatPtBrNumber(doc.valorProdutos),
    formatPtBrNumber(doc.valorDesconto),
    formatPtBrNumber(doc.valorFrete),
    formatPtBrNumber(doc.valorIcms),
    formatPtBrNumber(doc.valorIpi),
    formatPtBrNumber(doc.valorPis),
    formatPtBrNumber(doc.valorCofins),
    formatPtBrNumber(doc.valorTotal),
  ]);

  return buildCsvBlob(headers, rows, ';');
}

export function buildNfeItemsCsvBlob(docs: ParsedNfeDocument[]): Blob {
  const headers = [
    'Numero NF',
    'Serie',
    'Data Emissao',
    'Emitente',
    'Chave Acesso',
    'Item',
    'Codigo',
    'Descricao',
    'NCM',
    'CFOP',
    'CST/CSOSN',
    'Unidade',
    'Quantidade',
    'Valor Unitario',
    'Valor Total Item',
  ];

  const rows: Array<Array<string | number>> = [];
  docs.forEach((doc) => {
    doc.itens.forEach((item) => {
      rows.push([
        doc.numero,
        doc.serie,
        doc.dataEmissao,
        doc.emitenteNome,
        doc.chaveAcesso,
        item.numeroItem,
        item.codigo,
        item.descricao,
        item.ncm,
        item.cfop,
        item.cst,
        item.unidade,
        formatPtBrNumber(item.quantidade, 4),
        formatPtBrNumber(item.valorUnitario, 4),
        formatPtBrNumber(item.valorTotal),
      ]);
    });
  });

  return buildCsvBlob(headers, rows, ';');
}

export type CsvEncodingOption = 'auto' | 'utf-8' | 'windows-1252';
export type CsvDelimiterOption = 'auto' | ';' | ',' | '\t' | '|';

export interface ParsedCsvResult {
  detectedEncoding: 'utf-8' | 'windows-1252';
  detectedDelimiter: ';' | ',' | '\t' | '|';
  rows: string[][];
  maxColumns: number;
}

function decodeTextWithEncoding(buffer: ArrayBuffer, encoding: CsvEncodingOption): {
  text: string;
  detectedEncoding: 'utf-8' | 'windows-1252';
} {
  const bytes = new Uint8Array(buffer);
  if (encoding === 'utf-8') {
    return { text: new TextDecoder('utf-8').decode(bytes), detectedEncoding: 'utf-8' };
  }
  if (encoding === 'windows-1252') {
    return { text: new TextDecoder('windows-1252').decode(bytes), detectedEncoding: 'windows-1252' };
  }

  // Auto-detect: try strict UTF-8 first, falling back to Windows-1252 when invalid byte sequences exist
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, detectedEncoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), detectedEncoding: 'windows-1252' };
  }
}

function detectDelimiter(sampleText: string): ';' | ',' | '\t' | '|' {
  const candidates: Array<';' | ',' | '\t' | '|'> = [';', ',', '\t', '|'];
  const firstLines = sampleText.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 5);
  let best: ';' | ',' | '\t' | '|' = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = firstLines.map((line) => line.split(delim).length - 1);
    const total = counts.reduce((acc, n) => acc + n, 0);
    if (total > bestScore) {
      bestScore = total;
      best = delim;
    }
  }

  return best;
}

/**
 * Parses RFC-4180-style delimited text supporting quoted fields and escaped quotes.
 */
export function parseCsvBuffer(
  buffer: ArrayBuffer,
  options: {
    encoding: CsvEncodingOption;
    delimiter: CsvDelimiterOption;
    trimCells: boolean;
    skipEmptyLines: boolean;
  }
): ParsedCsvResult {
  const { text: rawDecoded, detectedEncoding } = decodeTextWithEncoding(buffer, options.encoding);
  const text = rawDecoded.replace(/^\uFEFF/, '');
  const detectedDelimiter = options.delimiter === 'auto' ? detectDelimiter(text) : options.delimiter;

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === detectedDelimiter) {
      currentRow.push(options.trimCells ? currentCell.trim() : currentCell);
      currentCell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(options.trimCells ? currentCell.trim() : currentCell);
      const isRowEmpty = currentRow.every((cell) => cell.trim() === '');
      if (!options.skipEmptyLines || !isRowEmpty) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(options.trimCells ? currentCell.trim() : currentCell);
    const isRowEmpty = currentRow.every((cell) => cell.trim() === '');
    if (!options.skipEmptyLines || !isRowEmpty) {
      rows.push(currentRow);
    }
  }

  const maxColumns = rows.reduce((max, row) => Math.max(max, row.length), 0);

  return {
    detectedEncoding,
    detectedDelimiter,
    rows,
    maxColumns,
  };
}

export type DocumentKind = 'CPF' | 'CNPJ' | 'CHAVE_NFE' | 'DESCONHECIDO';

export interface ValidatedDocumentEntry {
  index: number;
  raw: string;
  digits: string;
  formatted: string;
  kind: DocumentKind;
  isValid: boolean;
  isDuplicate: boolean;
  reason: string;
}

export function isValidCpf(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(digits[10]);
}

export function isValidCnpj(digits: string): boolean {
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;

  const calcDigit = (base: string, weights: number[]): number => {
    const sum = weights.reduce((acc, weight, idx) => acc + Number(base[idx]) * weight, 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(digits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(digits[12])) return false;

  const d2 = calcDigit(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(digits[13]);
}

export function isValidChaveNfe(digits: string): boolean {
  if (digits.length !== 44 || /^(\d)\1{43}$/.test(digits)) return false;

  let weight = 2;
  let sum = 0;
  for (let i = 42; i >= 0; i--) {
    sum += Number(digits[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const mod = sum % 11;
  const expected = mod === 0 || mod === 1 ? 0 : 11 - mod;
  return expected === Number(digits[43]);
}

/**
 * Splits raw pasted text into tokens and validates CPF, CNPJ, and 44-digit NF-e access keys.
 */
export function validateDocumentBatch(rawText: string): ValidatedDocumentEntry[] {
  const tokens = rawText
    .split(/[\r\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const seen = new Set<string>();

  return tokens.map((raw, idx) => {
    const digits = raw.replace(/\D/g, '');
    let kind: DocumentKind = 'DESCONHECIDO';
    let isValid = false;
    let formatted = raw;
    let reason = '';

    if (digits.length === 11) {
      kind = 'CPF';
      formatted = formatCpfCnpj(digits);
      isValid = isValidCpf(digits);
      reason = isValid ? 'CPF válido' : 'Dígito verificador ou sequência inválida';
    } else if (digits.length === 14) {
      kind = 'CNPJ';
      formatted = formatCpfCnpj(digits);
      isValid = isValidCnpj(digits);
      reason = isValid ? 'CNPJ válido' : 'Dígito verificador ou sequência inválida';
    } else if (digits.length === 44) {
      kind = 'CHAVE_NFE';
      formatted = formatChaveAcesso(digits);
      isValid = isValidChaveNfe(digits);
      reason = isValid ? 'Chave NF-e válida' : 'Dígito verificador da chave inválido';
    } else {
      reason = `Quantidade de dígitos (${digits.length}) não corresponde a CPF (11), CNPJ (14) ou Chave NF-e (44)`;
    }

    const dedupeKey = digits || raw;
    const isDuplicate = seen.has(dedupeKey);
    seen.add(dedupeKey);

    return {
      index: idx + 1,
      raw,
      digits,
      formatted,
      kind,
      isValid,
      isDuplicate,
      reason,
    };
  });
}
