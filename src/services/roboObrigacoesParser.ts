import type { Cliente, Obrigacao } from '../types';
import { obterCompetenciaIsoObrigacao } from '../utils/obrigacaoPeriodo';
import { detectarRotuloAnexo } from '../utils/anexosObrigacao';

export type TipoDocumentoRobo = 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
export type StatusConfiancaRobo = 'pronto' | 'revisar' | 'pendente';

export interface DocumentoExtraidoRobo {
  cnpj: string | null;
  cpf: string | null;
  competencia: string | null; // YYYY-MM
  dataVencimento: string | null; // YYYY-MM-DD
  valor: number | null;
  tipoDocumento: TipoDocumentoRobo;
  categoriaDetectada: string | null;
  rotuloAnexo: string;
  prioridadePrincipal: number;
  palavrasChave: string[];
  pdfSemTexto: boolean;
  origemLeitura: 'local' | 'ia';
  trechoDebug?: string;
}

export interface ResultadoVinculoRobo {
  clienteId: string;
  obrigacaoId: string;
  confianca: StatusConfiancaRobo;
  motivo: string;
  obrigacaoJaEnviada: boolean;
  candidatasObrigacao: Array<{ id: string; titulo: string; score: number }>;
}

export function obrigacaoJaFoiEnviada(
  obrigacao: Pick<Obrigacao, 'status' | 'linkDocumento' | 'anexos' | 'idProtocolo' | 'historicoGuias' | 'guiasComplementares'>,
): boolean {
  return Boolean(
    obrigacao.status === 'concluido' ||
    obrigacao.linkDocumento ||
    (Array.isArray(obrigacao.anexos) && obrigacao.anexos.length > 0) ||
    obrigacao.idProtocolo ||
    (Array.isArray(obrigacao.historicoGuias) && obrigacao.historicoGuias.length > 0) ||
    (Array.isArray(obrigacao.guiasComplementares) && obrigacao.guiasComplementares.length > 0),
  );
}

const MESES_PT: Record<string, string> = {
  janeiro: '01',
  jan: '01',
  fevereiro: '02',
  fev: '02',
  marco: '03',
  mar: '03',
  abril: '04',
  abr: '04',
  maio: '05',
  mai: '05',
  junho: '06',
  jun: '06',
  julho: '07',
  jul: '07',
  agosto: '08',
  ago: '08',
  setembro: '09',
  set: '09',
  outubro: '10',
  out: '10',
  novembro: '11',
  nov: '11',
  dezembro: '12',
  dez: '12',
};

interface RegraClassificacao {
  categoria: string;
  tipoDocumento: TipoDocumentoRobo;
  padroesTexto: RegExp[];
  padroesNomeArquivo: RegExp[];
  palavrasMatch: string[];
}

const REGRAS_DOCUMENTOS: RegraClassificacao[] = [
  {
    categoria: 'Certidão Federal',
    tipoDocumento: 'outros',
    padroesTexto: [
      /certidao\s+(negativa|positiva\s+com\s+efeitos\s+de\s+negativa)\s+de\s+debitos\s+relativos\s+aos\s+tributos\s+federais/i,
      /procuradoria-geral\s+da\s+fazenda\s+nacional.*tributos\s+federais/i,
      /cnd\s+federal/i,
    ],
    padroesNomeArquivo: [/certidao[\s_-]*federal/i, /cnd[\s_-]*federal/i, /cnd[\s_-]*rfb/i],
    palavrasMatch: ['certidao federal', 'cnd federal', 'federal', 'pgfn'],
  },
  {
    categoria: 'Certidão FGTS',
    tipoDocumento: 'outros',
    padroesTexto: [
      /certificado\s+de\s+regularidade\s+do\s+fgts/i,
      /crf\s*-\s*fgts/i,
      /consulta\s+regularidade\s+do\s+empregador/i,
    ],
    padroesNomeArquivo: [/certidao[\s_-]*fgts/i, /crf[\s_-]*fgts/i, /\bcrf\b/i],
    palavrasMatch: ['certidao fgts', 'crf', 'regularidade fgts', 'fgts'],
  },
  {
    categoria: 'Certidão Estadual',
    tipoDocumento: 'outros',
    padroesTexto: [
      /certidao\s+(negativa|positiva\s+com\s+efeito).*debitos.*estadu/i,
      /secretaria\s+de\s+estado\s+da\s+fazenda.*certidao/i,
      /sefaz.*certidao/i,
    ],
    padroesNomeArquivo: [/certidao[\s_-]*estadual/i, /cnd[\s_-]*estadual/i, /cnd[\s_-]*sefaz/i],
    palavrasMatch: ['certidao estadual', 'cnd estadual', 'sefaz', 'estadual'],
  },
  {
    categoria: 'Certidão Municipal',
    tipoDocumento: 'outros',
    padroesTexto: [
      /certidao\s+(negativa|positiva\s+com\s+efeito).*tributos\s+municipais/i,
      /certidao\s+(negativa|positiva).*mobiliari/i,
      /prefeitura\s+municipal.*certidao\s+negativa/i,
    ],
    padroesNomeArquivo: [/certidao[\s_-]*municipal/i, /cnd[\s_-]*municipal/i],
    palavrasMatch: ['certidao municipal', 'cnd municipal', 'municipal'],
  },
  {
    categoria: 'Simples Nacional (PGDAS-D)',
    tipoDocumento: 'declaracao',
    padroesTexto: [
      /programa\s+gerador\s+do\s+documento\s+de\s+arrecadacao.*(extrato|declaracao|recibo|declaratorio)/i,
      /recibo\s+de\s+entrega\s+da\s+(declaracao|apuracao).*pgdas/i,
      /declaracao\s+(mensal|original|retificadora).*pgdas/i,
      /\bpgdas-?d\b.*(recibo|extrato|declaracao)/i,
      /extrato\s+do\s+simples\s+nacional/i,
    ],
    padroesNomeArquivo: [/pgdas-?d[\s_-]*(declaracao|recibo|extrato)/i, /extrato[\s_-]*simples/i],
    palavrasMatch: ['simples nacional', 'das', 'pgdas-d', 'pgdas'],
  },
  {
    categoria: 'Simples Nacional (DAS)',
    tipoDocumento: 'guia',
    padroesTexto: [
      /documento\s+de\s+arrecadacao\s+do\s+simples\s+nacional/i,
      /simples\s+nacional.*valor\s+total\s+do\s+documento/i,
      /\bdas\b.*simples\s+nacional/i,
    ],
    padroesNomeArquivo: [/pgdas-?d[\s_-]*das\b/i, /\bdas\b/i, /guia[\s_-]*das/i, /simples[\s_-]*nacional/i],
    palavrasMatch: ['simples nacional', 'das', 'pgdas-d', 'pgdas'],
  },
  {
    categoria: 'FGTS Digital',
    tipoDocumento: 'guia',
    padroesTexto: [
      /guia\s+do\s+fgts\s+digital/i,
      /\bfgts\s+digital\b/i,
      /guia\s+de\s+recolhimento\s+do\s+fgts/i,
      /\bgrf\b.*fgts/i,
    ],
    padroesNomeArquivo: [/fgts/i, /\bgfd\b/i, /\bgrf\b/i],
    palavrasMatch: ['fgts', 'fgts digital', 'gfd', 'grf'],
  },
  {
    categoria: 'DCTFWeb',
    tipoDocumento: 'declaracao',
    padroesTexto: [
      /\bdctfweb\b.*(recibo|declaracao|confissao)/i,
      /declaracao\s+de\s+debitos\s+e\s+creditos\s+tributarios\s+federais\s+previdenciarios/i,
    ],
    padroesNomeArquivo: [/dctfweb/i, /dctf/i],
    palavrasMatch: ['dctfweb', 'dctf', 'previdenciario'],
  },
  {
    categoria: 'DARF',
    tipoDocumento: 'guia',
    padroesTexto: [
      /documento\s+de\s+arrecadacao\s+de\s+receitas\s+federais/i,
      /darf\s+numerado/i,
      /\bdarf\b.*(codigo\s+da\s+receita|receita\s+federal)/i,
    ],
    padroesNomeArquivo: [/\bdarf\b/i, /inss/i, /irrf/i, /pis/i, /cofins/i, /irpj/i, /csll/i],
    palavrasMatch: ['darf', 'inss', 'irrf', 'pis', 'cofins', 'irpj', 'csll', 'dctfweb'],
  },
  {
    categoria: 'ISS',
    tipoDocumento: 'guia',
    padroesTexto: [
      /imposto\s+sobre\s+servicos/i,
      /\bissqn\b/i,
      /documento\s+de\s+arrecadacao\s+municipal/i,
    ],
    padroesNomeArquivo: [/\biss\b/i, /issqn/i, /\bdam\b/i],
    palavrasMatch: ['iss', 'issqn', 'dam', 'municipal'],
  },
  {
    categoria: 'ICMS / DIFAL',
    tipoDocumento: 'guia',
    padroesTexto: [
      /documento\s+de\s+arrecadacao\s+estadual/i,
      /\bdare\b.*icms/i,
      /\bgnre\b/i,
      /icms\s+(normal|st|difal|antecipado)/i,
    ],
    padroesNomeArquivo: [/icms/i, /difal/i, /\bdare\b/i, /\bgnre\b/i, /\bdar\b/i],
    palavrasMatch: ['icms', 'difal', 'icms-st', 'dare', 'gnre'],
  },
  {
    categoria: 'DEFIS / Declaração Anual',
    tipoDocumento: 'recibo',
    padroesTexto: [
      /declaracao\s+de\s+informacoes\s+socioeconomicas\s+e\s+fiscais/i,
      /\bdefis\b/i,
      /\bdasn-simei\b/i,
    ],
    padroesNomeArquivo: [/defis/i, /dasn/i],
    palavrasMatch: ['defis', 'dasn', 'simples nacional'],
  },
  {
    categoria: 'SPED / EFD / REINF',
    tipoDocumento: 'recibo',
    padroesTexto: [
      /recibo\s+de\s+entrega.*escrituracao/i,
      /\befd-reinf\b/i,
      /\befd\s+icms/i,
      /\befd\s+contribuicoes\b/i,
      /sistema\s+publico\s+de\s+escrituracao\s+digital/i,
    ],
    padroesNomeArquivo: [/sped/i, /efd/i, /reinf/i, /ecd/i, /ecf/i],
    palavrasMatch: ['sped', 'efd', 'reinf', 'ecd', 'ecf'],
  },
  {
    categoria: 'Folha de Pagamento',
    tipoDocumento: 'folha',
    padroesTexto: [
      /folha\s+de\s+pagamento/i,
      /resumo\s+da\s+folha/i,
      /extrato\s+mensal.*folha\s+mensal|folha\s+mensal.*extrato\s+mensal/i,
      /calculo\s*:\s*folha\s+mensal/i,
      /folha\s+mensal/i,
      /recibo\s+de\s+pagamento\s+de\s+salario/i,
      /declaro\s+ter\s+recebido\s+a\s+importancia\s+liquida/i,
      /salario\s+base.*total\s+de\s+vencimentos/i,
      /demonstrativo\s+de\s+pagamento/i,
      /pro-?labore/i,
      /termo\s+de\s+rescisao/i,
    ],
    padroesNomeArquivo: [/folha/i, /holerite/i, /contracheque/i, /prolabore/i, /pro-labore/i, /ferias/i, /rescisao/i, /\bresumo\b/i, /\bextrato\b/i, /\brecibos\b/i],
    palavrasMatch: ['folha de pagamento', 'folha', 'pro-labore', 'salario', 'ferias', 'rescisao', 'esocial'],
  },
];

export function normalizarTextoComparacao(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function validarCnpj(cnpjLimpo: string): boolean {
  if (cnpjLimpo.length !== 14 || /^(\d)\1{13}$/.test(cnpjLimpo)) return false;
  const calcDigito = (base: string, pesos: number[]) => {
    const soma = base
      .split('')
      .reduce((acc, digito, idx) => acc + Number(digito) * pesos[idx], 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = calcDigito(cnpjLimpo.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calcDigito(cnpjLimpo.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === Number(cnpjLimpo[12]) && d2 === Number(cnpjLimpo[13]);
}

export function validarCpf(cpfLimpo: string): boolean {
  if (cpfLimpo.length !== 11 || /^(\d)\1{10}$/.test(cpfLimpo)) return false;
  const calc = (base: string, fatorInicial: number) => {
    const soma = base
      .split('')
      .reduce((acc, digito, idx) => acc + Number(digito) * (fatorInicial - idx), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return calc(cpfLimpo.slice(0, 9), 10) === Number(cpfLimpo[9]) &&
    calc(cpfLimpo.slice(0, 10), 11) === Number(cpfLimpo[10]);
}

function formatarCnpj(digitos: string): string {
  return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12, 14)}`;
}

function formatarCpf(digitos: string): string {
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
}

function extrairCnpj(texto: string, nomeArquivo: string): string | null {
  // 1) Formato pontuado 00.000.000/0001-00 no texto ou nome do arquivo
  const combinacao = `${texto}\n${nomeArquivo}`;
  const formatados = combinacao.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g) || [];
  for (const candidato of formatados) {
    const digitos = somenteDigitos(candidato);
    if (validarCnpj(digitos)) return formatarCnpj(digitos);
  }

  // 2) Sequência de 14 dígitos após rótulo CNPJ ou no nome do arquivo
  const comRotulo = texto.match(/cnpj[^\d]{0,16}(\d{14})\b/gi) || [];
  for (const trecho of comRotulo) {
    const digitos = somenteDigitos(trecho).slice(-14);
    if (validarCnpj(digitos)) return formatarCnpj(digitos);
  }

  const noArquivo = nomeArquivo.match(/\d{14}/g) || [];
  for (const candidato of noArquivo) {
    if (validarCnpj(candidato)) return formatarCnpj(candidato);
  }

  return null;
}

function extrairCpf(texto: string, nomeArquivo: string): string | null {
  const combinacao = `${texto}\n${nomeArquivo}`;
  const formatados = combinacao.match(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g) || [];
  for (const candidato of formatados) {
    const digitos = somenteDigitos(candidato);
    if (validarCpf(digitos)) return formatarCpf(digitos);
  }
  return null;
}

function dataBrParaIso(dataBr: string): string | null {
  const match = dataBr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const dia = Number(match[1]);
  const mes = Number(match[2]);
  const ano = Number(match[3]);
  if (ano < 2000 || ano > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function extrairCompetencia(texto: string, nomeArquivo: string): string | null {
  const norm = normalizarTextoComparacao(texto);

  // 1) Rótulos explícitos com MM/YYYY ou YYYY-MM
  const padroesRotulo = [
    /(?:periodo\s+de\s+apuracao|competencia|mes\s*\/?\s*ano|referencia|ref\.?|apuracao|\bpa\b)[^\d\na-z]{0,16}(\d{2})\/(20\d{2})/i,
    /(?:periodo\s+de\s+apuracao|competencia|referencia|ref\.?|\bpa\b)[^\d\na-z]{0,16}(20\d{2})-(\d{2})/i,
  ];

  const m1 = norm.match(padroesRotulo[0]);
  if (m1) {
    const mes = Number(m1[1]);
    if (mes >= 1 && mes <= 12) return `${m1[2]}-${m1[1]}`;
  }
  const m2 = norm.match(padroesRotulo[1]);
  if (m2) {
    const mes = Number(m2[2]);
    if (mes >= 1 && mes <= 12) return `${m2[1]}-${m2[2]}`;
  }

  // 1b) Período de apuração com faixa completa (ex: "Período de Apuração: 01/11/2026 a 30/11/2026")
  const mRange = norm.match(
    /(?:periodo\s+de\s+apuracao|competencia|referencia|apuracao)[^\d\na-z]{0,20}\d{2}\/(0[1-9]|1[0-2])\/(20\d{2})/i,
  );
  if (mRange) {
    return `${mRange[2]}-${mRange[1]}`;
  }

  // 1c) Layout tabular de folha (ex: "EXTRATO MENSAL 11/2026 Empresa: Competência:")
  const mExtrato = norm.match(
    /(?:extrato\s+mensal|resumo\s+da\s+folha|folha\s+mensal)[^\d]{0,24}(0[1-9]|1[0-2])\/(20\d{2})/i,
  );
  if (mExtrato) {
    return `${mExtrato[2]}-${mExtrato[1]}`;
  }

  // 2) Rótulo com nome do mês em português (ex: "Período de Apuração: Novembro/2026" ou "Folha Mensal Novembro de 2026")
  const mesNomeRegex = /(?:periodo\s+de\s+apuracao|competencia|referencia|ref\.?|folha\s+mensal)[^a-z0-9\n]{0,20}([a-z]{3,10})\s*(?:\/|de\s+)?(20\d{2})/i;
  const m3 = norm.match(mesNomeRegex);
  if (m3) {
    const mesNum = MESES_PT[m3[1].toLowerCase()];
    if (mesNum) return `${m3[2]}-${mesNum}`;
  }

  // 2b) Mês por extenso seguido de ano no corpo do documento (ex: "novembro/2026", "Novembro de 2026")
  const mesSoltoRegex = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s*(?:de\s+|\/)\s*(20\d{2})\b/i;
  const mSolto = norm.match(mesSoltoRegex);
  if (mSolto) {
    const mesNum = MESES_PT[mSolto[1].toLowerCase()];
    if (mesNum) return `${mSolto[2]}-${mesNum}`;
  }

  // 2c) MM/YYYY isolado (não parte de DD/MM/YYYY como data de abertura) próximo à palavra "apuracao" ou "competencia"
  if (/apuracao|competencia/i.test(norm)) {
    const mmYyyy = norm.match(/(?:^|[^/\d])(0[1-9]|1[0-2])\/(20\d{2})(?:$|[^/\d])/);
    if (mmYyyy) {
      return `${mmYyyy[2]}-${mmYyyy[1]}`;
    }
  }

  // 3) Nome do arquivo (ex: DAS_11-2026.pdf ou 2026-12_Certidao.pdf)
  const fileIso = nomeArquivo.match(/(20\d{2})[-_](\d{2})/);
  if (fileIso && Number(fileIso[2]) >= 1 && Number(fileIso[2]) <= 12) {
    return `${fileIso[1]}-${fileIso[2]}`;
  }
  const fileBr = nomeArquivo.match(/(?:^|[^\d])(\d{2})[-_.](20\d{2})(?:[^\d]|$)/);
  if (fileBr && Number(fileBr[1]) >= 1 && Number(fileBr[1]) <= 12) {
    return `${fileBr[2]}-${fileBr[1]}`;
  }

  // 4) Padrão oficial PGDASD-DECLARACAO-<8digitosCNPJ><YYYYMM><seq>.pdf
  const pgdasFile = nomeArquivo.match(/pgdas-?d[^\d]{1,20}\d{8}(20\d{2})(0[1-9]|1[0-2])/i);
  if (pgdasFile) {
    return `${pgdasFile[1]}-${pgdasFile[2]}`;
  }

  return null;
}

function extrairDataVencimento(texto: string): string | null {
  const norm = normalizarTextoComparacao(texto);
  const padroes = [
    /(?:data\s+de\s+vencimento|pagar\s+(?:este\s+documento\s+)?ate|vencimento|valido\s+ate|validade)[^\d\n]{0,24}(\d{2}\/\d{2}\/20\d{2})/i,
    /\bvenc\.?[^\d\n]{0,12}(\d{2}\/\d{2}\/20\d{2})/i,
  ];
  for (const regex of padroes) {
    const match = norm.match(regex);
    if (match?.[1]) {
      const iso = dataBrParaIso(match[1]);
      if (iso) return iso;
    }
  }
  return null;
}

function parseValorBrl(bruto: string): number | null {
  const limpo = bruto.replace(/\./g, '').replace(',', '.');
  const num = Number(limpo);
  if (!Number.isFinite(num) || num <= 0 || num > 100_000_000) return null;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function extrairValor(texto: string): number | null {
  const norm = normalizarTextoComparacao(texto);
  const padroes = [
    /(?:valor\s+total\s+do\s+documento|valor\s+a\s+pagar|total\s+a\s+recolher|valor\s+do\s+documento|valor\s+total|total\s+geral|valor\s+liquido)[^\d\n]{0,28}(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i,
    /\bvalor\b[^\d\n]{0,16}(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i,
  ];
  for (const regex of padroes) {
    const match = norm.match(regex);
    if (match?.[1]) {
      const parsed = parseValorBrl(match[1]);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

function classificarDocumento(texto: string, nomeArquivo: string): {
  categoria: string | null;
  tipoDocumento: TipoDocumentoRobo;
  palavrasChave: string[];
} {
  const textoNorm = normalizarTextoComparacao(texto);
  const arquivoNorm = normalizarTextoComparacao(nomeArquivo);

  // Arquivos explicitamente nomeados como PGDASD Declaração/Recibo/Extrato não devem cair como guia DAS
  if (/pgdas-?d[\s_-]*(declaracao|recibo|extrato)/i.test(arquivoNorm)) {
    const isRecibo = /recibo/i.test(arquivoNorm);
    return {
      categoria: 'Simples Nacional (PGDAS-D)',
      tipoDocumento: isRecibo ? 'recibo' : 'declaracao',
      palavrasChave: ['simples nacional', 'das', 'pgdas-d', 'pgdas'],
    };
  }

  for (const regra of REGRAS_DOCUMENTOS) {
    if (regra.padroesTexto.some(rx => rx.test(textoNorm))) {
      return {
        categoria: regra.categoria,
        tipoDocumento: regra.tipoDocumento,
        palavrasChave: regra.palavrasMatch,
      };
    }
  }

  for (const regra of REGRAS_DOCUMENTOS) {
    if (regra.padroesNomeArquivo.some(rx => rx.test(arquivoNorm))) {
      return {
        categoria: regra.categoria,
        tipoDocumento: regra.tipoDocumento,
        palavrasChave: regra.palavrasMatch,
      };
    }
  }

  if (/recibo/i.test(textoNorm) || /recibo/i.test(arquivoNorm)) {
    return { categoria: 'Recibo', tipoDocumento: 'recibo', palavrasChave: ['recibo'] };
  }
  if (/guia|boleto/i.test(textoNorm) || /guia/i.test(arquivoNorm)) {
    return { categoria: 'Guia de Pagamento', tipoDocumento: 'guia', palavrasChave: ['guia'] };
  }
  if (/declaracao/i.test(textoNorm) || /declaracao/i.test(arquivoNorm)) {
    return { categoria: 'Declaração', tipoDocumento: 'declaracao', palavrasChave: ['declaracao'] };
  }

  return { categoria: null, tipoDocumento: 'outros', palavrasChave: [] };
}

/**
 * Analisa texto extraído de um PDF ou imagem (camada pura, testável e pronta para conviver com fallback de IA).
 */
export function analisarTextoDocumentoContabil(
  texto: string,
  nomeArquivo: string,
): DocumentoExtraidoRobo {
  const textoLimpo = (texto || '').trim();
  const pdfSemTexto = textoLimpo.replace(/\s+/g, '').length < 20;
  const classificacao = classificarDocumento(textoLimpo, nomeArquivo);
  const anexoInfo = detectarRotuloAnexo(nomeArquivo, textoLimpo);
  const cnpj = extrairCnpj(textoLimpo, nomeArquivo);
  const cpf = cnpj ? null : extrairCpf(textoLimpo, nomeArquivo);
  const competencia = extrairCompetencia(textoLimpo, nomeArquivo);
  const dataVencimento = extrairDataVencimento(textoLimpo);
  const valor = classificacao.tipoDocumento === 'guia'
    ? extrairValor(textoLimpo)
    : null;

  return {
    cnpj,
    cpf,
    competencia,
    dataVencimento,
    valor,
    tipoDocumento: classificacao.tipoDocumento,
    categoriaDetectada: classificacao.categoria,
    rotuloAnexo: anexoInfo.rotulo,
    prioridadePrincipal: anexoInfo.prioridadePrincipal,
    palavrasChave: classificacao.palavrasChave,
    pdfSemTexto,
    origemLeitura: 'local',
    trechoDebug: textoLimpo.slice(0, 300),
  };
}

function tokensSignificativos(valor: string): string[] {
  const stopWords = new Set(['ltda', 'eireli', 'me', 'epp', 's/a', 'sa', 'de', 'da', 'do', 'dos', 'das', 'e', 'com']);
  return normalizarTextoComparacao(valor)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(' ')
    .filter(token => token.length >= 3 && !stopWords.has(token));
}

function encontrarCliente(
  extracao: DocumentoExtraidoRobo,
  textoBruto: string,
  nomeArquivo: string,
  clientes: Cliente[],
): { cliente: Cliente | null; porDocumento: boolean } {
  const cnpjAlvo = extracao.cnpj ? somenteDigitos(extracao.cnpj) : '';
  const cpfAlvo = extracao.cpf ? somenteDigitos(extracao.cpf) : '';

  if (cnpjAlvo) {
    const match = clientes.find(c => somenteDigitos(c.cnpj || '') === cnpjAlvo);
    if (match) return { cliente: match, porDocumento: true };
  }
  if (cpfAlvo) {
    const match = clientes.find(c => somenteDigitos(c.cpf || '') === cpfAlvo);
    if (match) return { cliente: match, porDocumento: true };
  }

  // Fallback por nome da empresa no texto do PDF ou nome do arquivo
  const buscaNorm = normalizarTextoComparacao(`${nomeArquivo} ${textoBruto.slice(0, 1500)}`);
  let melhorCliente: Cliente | null = null;
  let melhorScore = 0;

  for (const cliente of clientes) {
    const nomeSemCodigo = cliente.nome_empresa.replace(/^\d+\s*[-–]\s*/, '');
    const tokens = tokensSignificativos(nomeSemCodigo);
    if (tokens.length === 0) continue;

    const acertos = tokens.filter(token => buscaNorm.includes(token)).length;
    const proporcao = acertos / tokens.length;
    if (acertos >= 2 && proporcao >= 0.6 && proporcao > melhorScore) {
      melhorScore = proporcao;
      melhorCliente = cliente;
    }
  }

  return { cliente: melhorCliente, porDocumento: false };
}

/**
 * Cruza os dados extraídos do documento com clientes e obrigações do escritório.
 * Também detecta se a obrigação correspondente já foi enviada anteriormente para
 * exigir decisão entre substituição ou complemento.
 */
export function vincularDocumentoNaCarteira(
  extracao: DocumentoExtraidoRobo,
  textoBruto: string,
  nomeArquivo: string,
  clientes: Cliente[],
  obrigacoes: Obrigacao[],
): ResultadoVinculoRobo {
  const { cliente, porDocumento } = encontrarCliente(extracao, textoBruto, nomeArquivo, clientes);

  if (!cliente) {
    return {
      clienteId: '',
      obrigacaoId: '',
      confianca: 'pendente',
      obrigacaoJaEnviada: false,
      motivo: extracao.pdfSemTexto
        ? 'PDF sem texto selecionável (escaneado/imagem). Selecione a empresa e a obrigação.'
        : extracao.cnpj
          ? `CNPJ ${extracao.cnpj} não encontrado na base de clientes. Selecione manualmente.`
          : 'Empresa não identificada automaticamente. Selecione a empresa e a obrigação.',
      candidatasObrigacao: [],
    };
  }

  const obrigacoesCliente = obrigacoes.filter(o => o.clienteId === cliente.id);

  if (obrigacoesCliente.length === 0) {
    return {
      clienteId: cliente.id,
      obrigacaoId: '',
      confianca: 'revisar',
      obrigacaoJaEnviada: false,
      motivo: 'Empresa identificada, mas não há obrigações cadastradas para ela.',
      candidatasObrigacao: [],
    };
  }

  const arquivoNorm = normalizarTextoComparacao(nomeArquivo);
  const pontuadas = obrigacoesCliente.map(obrigacao => {
    const tituloNorm = normalizarTextoComparacao(`${obrigacao.titulo || ''} ${obrigacao.apelido || ''}`);
    const jaEnviada = obrigacaoJaFoiEnviada(obrigacao);
    let score = 0;

    // 1) Correspondência pelo tipo/categoria detectada (prioriza palavras-chave mais específicas no início da lista)
    for (let idx = 0; idx < extracao.palavrasChave.length; idx += 1) {
      const kwNorm = normalizarTextoComparacao(extracao.palavrasChave[idx]);
      if (!kwNorm) continue;
      const escaped = kwNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const kwRegex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`);
      if (kwRegex.test(tituloNorm)) {
        score += idx === 0 ? 55 : idx === 1 ? 45 : 30;
        break;
      }
    }

    // 2) Correspondência direta de palavras do título da obrigação no nome do arquivo
    const tokensTitulo = tokensSignificativos(obrigacao.titulo || '');
    const acertosTituloArquivo = tokensTitulo.filter(token => arquivoNorm.includes(token)).length;
    if (tokensTitulo.length > 0 && acertosTituloArquivo > 0) {
      score += Math.round((acertosTituloArquivo / tokensTitulo.length) * 35);
    }

    // 3) Competência exata
    const compObrigacao = obterCompetenciaIsoObrigacao(obrigacao);
    if (extracao.competencia && compObrigacao === extracao.competencia) {
      score += 40;
    } else if (extracao.competencia && compObrigacao && compObrigacao !== extracao.competencia) {
      score -= 20;
    }

    // 4) Data de vencimento
    if (extracao.dataVencimento && obrigacao.dataVencimento) {
      if (obrigacao.dataVencimento === extracao.dataVencimento) {
        score += 30;
      } else if (obrigacao.dataVencimento.slice(0, 7) === extracao.dataVencimento.slice(0, 7)) {
        score += 12;
      }
    }

    // 5) Desempate leve favorecendo obrigações ainda em aberto quando não há competência exata
    if (!jaEnviada) {
      score += 8;
    }

    return { obrigacao, score, jaEnviada };
  }).sort((a, b) => b.score - a.score);

  const candidatas = pontuadas
    .filter(item => item.score > 0)
    .slice(0, 3)
    .map(item => ({ id: item.obrigacao.id, titulo: item.obrigacao.titulo, score: item.score }));

  const melhor = pontuadas[0];
  const segundo = pontuadas[1];

  if (!melhor || melhor.score < 35) {
    return {
      clienteId: cliente.id,
      obrigacaoId: '',
      confianca: 'revisar',
      obrigacaoJaEnviada: false,
      motivo: `Empresa identificada (${porDocumento ? 'CNPJ/CPF' : 'nome'}). Selecione qual obrigação corresponde a este arquivo.`,
      candidatasObrigacao: candidatas,
    };
  }

  // Se a obrigação correspondente já foi enviada antes, trava em 'revisar' para o usuário decidir
  // se o novo arquivo é substituição ou complemento.
  if (melhor.jaEnviada) {
    return {
      clienteId: cliente.id,
      obrigacaoId: melhor.obrigacao.id,
      confianca: 'revisar',
      obrigacaoJaEnviada: true,
      motivo: 'Esta obrigação já possui envio anterior no sistema. Escolha abaixo se este arquivo é uma substituição ou um complemento.',
      candidatasObrigacao: candidatas,
    };
  }

  const empate = Boolean(segundo && !segundo.jaEnviada && melhor.score - segundo.score < 15);
  const guiaSemValor = extracao.tipoDocumento === 'guia' && extracao.valor === null;

  if (empate || melhor.score < 55 || guiaSemValor) {
    return {
      clienteId: cliente.id,
      obrigacaoId: melhor.obrigacao.id,
      confianca: 'revisar',
      obrigacaoJaEnviada: false,
      motivo: empate
        ? 'Mais de uma obrigação aberta parecida. Confira se a obrigação sugerida está correta.'
        : guiaSemValor
          ? 'Guia identificada, mas o valor não foi lido automaticamente. Confira/preencha o valor.'
          : 'Sugestão automática com confiança média. Confira antes de enviar.',
      candidatasObrigacao: candidatas,
    };
  }

  return {
    clienteId: cliente.id,
    obrigacaoId: melhor.obrigacao.id,
    confianca: 'pronto',
    obrigacaoJaEnviada: false,
    motivo: `Identificado automaticamente (${porDocumento ? 'CNPJ/CPF' : 'nome'} + ${extracao.categoriaDetectada || 'título'}${extracao.competencia ? ` · ${extracao.competencia}` : ''}).`,
    candidatasObrigacao: candidatas,
  };
}

/**
 * Extrai texto de um arquivo PDF no navegador via pdfjs-dist (até maxPaginas páginas).
 */
export async function extrairTextoPdfLocal(file: File, maxPaginas = 5): Promise<string> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return '';
  }
  const { loadPdfJsDocument } = await import('../utils/pdfToolsHelper');
  const { pdfDoc, dispose } = await loadPdfJsDocument(file);
  try {
    const limite = Math.min(pdfDoc.numPages, maxPaginas);
    const partes: string[] = [];
    for (let pagina = 1; pagina <= limite; pagina += 1) {
      const page = await pdfDoc.getPage(pagina);
      const textContent = await page.getTextContent();
      const linhas = textContent.items
        .map(item => ('str' in item ? item.str : ''))
        .filter(Boolean)
        .join(' ');
      partes.push(linhas);
    }
    return partes.join('\n');
  } finally {
    await dispose();
  }
}
