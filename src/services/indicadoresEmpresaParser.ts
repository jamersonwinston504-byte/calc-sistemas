import type { SerieMensalIndicador, TributoReceitaItem } from '../types';

export interface ExtracaoIndicadorParcial {
  competencia: string; // YYYY-MM
  cnpj?: string | null;
  faturamentoBruto?: number;
  rba?: number;
  rbaa?: number;
  rbt12?: number;
  limiteSimples?: number;
  sublimiteSimples?: number;
  fatorR?: number;
  anexoSimples?: string;
  folha12m?: number;
  regimeTributario?: string;
  impostosReceitaTotal?: number;
  impostosReceitaItens?: TributoReceitaItem[];
  tributoReceitaAvulso?: TributoReceitaItem;
  folhaBruta?: number;
  folhaLiquida?: number;
  proLabore?: number;
  salarios?: number;
  inssFolha?: number;
  fgtsFolha?: number;
  irrfFolha?: number;
  qtdEmpregados?: number;
  qtdSocios?: number;
  nfseQuantidade?: number;
  nfseValor?: number;
  nfeQuantidade?: number;
  nfeValor?: number;
  historicoMensal?: SerieMensalIndicador[];
  fonte: string;
}

export interface NotaFiscalExtraida {
  tipo: 'nfe' | 'nfse';
  competencia: string; // YYYY-MM
  valor: number;
  chaveUnica: string;
  cnpjEmitente?: string | null;
}

const MESES_PT_NUM: Record<string, string> = {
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

function normText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function compactSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

export function parseValorBR(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/R\$/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned) return null;
  // Formato brasileiro: 1.234,56 ou 1234,56
  if (cleaned.includes(',')) {
    const num = Number(cleaned.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
  }
  // Formato decimal com ponto: 1234.56
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

export function normalizarCompetenciaIso(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const iso = trimmed.match(/\b(20\d{2})[-/](0[1-9]|1[0-2])\b/);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const br = trimmed.match(/(?:^|[^/\d])(0[1-9]|1[0-2])\/(20\d{2})(?:$|[^/\d])/);
  if (br) return `${br[2]}-${br[1]}`;
  const dmy = trimmed.match(/\b\d{2}\/(0[1-9]|1[0-2])\/(20\d{2})\b/);
  if (dmy) return `${dmy[2]}-${dmy[1]}`;
  const nomeMes = normText(trimmed).match(/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\s*[/-]\s*(20\d{2})\b/);
  if (nomeMes) {
    const m = MESES_PT_NUM[nomeMes[1]];
    if (m) return `${nomeMes[2]}-${m}`;
  }
  return null;
}

function extrairPrimeiroCnpj(texto: string): string | null {
  const m = texto.match(/\b(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})\b/);
  return m ? m[1].replace(/\D/g, '') : null;
}

function extrairParesMesValor(trecho: string): Map<string, number> {
  const mapa = new Map<string, number>();
  const regex = /\b(0[1-9]|1[0-2])\/(20\d{2})\s+(?:R\$\s*)?([\d.]+,\d{2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(trecho)) !== null) {
    const comp = `${m[2]}-${m[1]}`;
    const val = parseValorBR(m[3]);
    if (val !== null) {
      mapa.set(comp, val);
    }
  }
  return mapa;
}

function parsePgdasDeclaracao(texto: string, competenciaFallback?: string): ExtracaoIndicadorParcial | null {
  const flat = compactSpaces(texto);
  const norm = normText(flat);
  if (
    !norm.includes('programa gerador do documento de arrecadacao do simples nacional - declaratorio') &&
    !(norm.includes('discriminativo de receitas') && norm.includes('rbt12'))
  ) {
    return null;
  }

  // Competência via Período de Apuração: 01/11/2026 a 30/11/2026
  const paMatch = flat.match(/Per[ií]odo\s+de\s+Apura[cç][aã]o\s*:\s*\d{2}\/(0[1-9]|1[0-2])\/(20\d{2})/i);
  const competencia = paMatch
    ? `${paMatch[2]}-${paMatch[1]}`
    : (normalizarCompetenciaIso(flat) || competenciaFallback || '');
  if (!competencia) return null;

  const res: ExtracaoIndicadorParcial = {
    competencia,
    cnpj: extrairPrimeiroCnpj(flat),
    regimeTributario: 'Simples Nacional',
    fonte: 'PGDAS-D Declaração',
  };

  // 2.1 Discriminativo de Receitas
  const rpaMatch = flat.match(/Receita\s+Bruta\s+do\s+PA\s*\(RPA\)[^0-9]*([\d.]+,\d{2})(?:\s+([\d.]+,\d{2}))?(?:\s+([\d.]+,\d{2}))?/i);
  if (rpaMatch) {
    const val = parseValorBR(rpaMatch[3] || rpaMatch[1]);
    if (val !== null) res.faturamentoBruto = val;
  }

  const rbt12Match = flat.match(/\(RBT12\)\s+([\d.]+,\d{2})(?:\s+([\d.]+,\d{2}))?(?:\s+([\d.]+,\d{2}))?/i);
  if (rbt12Match) {
    const val = parseValorBR(rbt12Match[3] || rbt12Match[1]);
    if (val !== null) res.rbt12 = val;
  }

  const rbaMatch = flat.match(/\(RBA\)\s+([\d.]+,\d{2})(?:\s+([\d.]+,\d{2}))?(?:\s+([\d.]+,\d{2}))?/i);
  if (rbaMatch) {
    const val = parseValorBR(rbaMatch[3] || rbaMatch[1]);
    if (val !== null) res.rba = val;
  }

  const rbaaMatch = flat.match(/\(RBAA\)\s+([\d.]+,\d{2})(?:\s+([\d.]+,\d{2}))?(?:\s+([\d.]+,\d{2}))?/i);
  if (rbaaMatch) {
    const val = parseValorBR(rbaaMatch[3] || rbaaMatch[1]);
    if (val !== null) res.rbaa = val;
  }

  const limiteMatch = flat.match(/Limite\s+de\s+receita\s+bruta\s+proporcionalizado\s+([\d.]+,\d{2})/i);
  if (limiteMatch) {
    const val = parseValorBR(limiteMatch[1]);
    if (val !== null && val > 0) res.limiteSimples = val;
  }

  const sublimiteMatch = flat.match(/Sublimite\s+de\s+Receita\s+Anual\s*\(R\$\)\s*:\s*([\d.]+,\d{2})/i);
  if (sublimiteMatch) {
    const val = parseValorBR(sublimiteMatch[1]);
    if (val !== null && val > 0) res.sublimiteSimples = val;
  }

  // 2.2 Receitas Brutas Anteriores (Mercado Interno + Externo)
  const secInterno = flat.match(/2\.2\.1\)\s*Mercado\s+Interno([\s\S]*?)(?=2\.2\.2\)|2\.3\)|$)/i);
  const secExterno = flat.match(/2\.2\.2\)\s*Mercado\s+Externo([\s\S]*?)(?=2\.3\)|2\.4\)|$)/i);
  const secFolha = flat.match(/2\.3\)\s*Folha\s+de\s+Sal[aá]rios\s+Anteriores\s*\(R\$\)([\s\S]*?)(?=2\.3\.1\)|2\.4\)|$)/i);

  const receitasMap = new Map<string, number>();
  if (secInterno) {
    extrairParesMesValor(secInterno[1]).forEach((v, k) => receitasMap.set(k, v));
  }
  if (secExterno) {
    extrairParesMesValor(secExterno[1]).forEach((v, k) => {
      receitasMap.set(k, Math.round(((receitasMap.get(k) || 0) + v) * 100) / 100);
    });
  }
  if (res.faturamentoBruto !== undefined) {
    receitasMap.set(competencia, res.faturamentoBruto);
  }

  const folhasMap = secFolha ? extrairParesMesValor(secFolha[1]) : new Map<string, number>();

  const todasChaves = Array.from(new Set([...receitasMap.keys(), ...folhasMap.keys()])).sort();
  if (todasChaves.length > 0) {
    // Mantém os últimos 18 meses para garantir janela completa de 12 meses em qualquer competência
    const recentes = todasChaves.slice(-18);
    res.historicoMensal = recentes.map(comp => {
      const ponto: SerieMensalIndicador = {
        competencia: comp,
        faturamento: receitasMap.get(comp) ?? 0,
      };
      if (folhasMap.has(comp)) {
        ponto.folha = folhasMap.get(comp);
      }
      return ponto;
    });
  }

  // 2.3.1 Total de Folhas 12m
  const folha12mMatch = flat.match(/Total\s+de\s+Folhas\s+de\s+Sal[aá]rios\s+Anteriores\s*\(R\$\)\s*(?:R\$\s*)?([\d.]+,\d{2})/i);
  if (folha12mMatch) {
    const val = parseValorBR(folha12mMatch[1]);
    if (val !== null) res.folha12m = val;
  }

  // 2.4 Fator r = 0,31 - Anexo III
  const fatorRMatch = flat.match(/Fator\s*r\s*=\s*([\d.,]+)\s*(?:%)?\s*(?:-\s*(Anexo\s+[IVX]+))?/i);
  if (fatorRMatch) {
    const rawNum = parseValorBR(fatorRMatch[1]);
    if (rawNum !== null) {
      res.fatorR = rawNum <= 1.5 ? Math.round(rawNum * 10000) / 100 : Math.round(rawNum * 100) / 100;
    }
    if (fatorRMatch[2]) {
      res.anexoSimples = compactSpaces(fatorRMatch[2]);
    }
  }

  // 2.8 Total Geral da Empresa (IRPJ CSLL COFINS PIS/Pasep INSS/CPP ICMS IPI ISS Total)
  const tabelaRegex = /IRPJ\s+CSLL\s+COFINS\s+PIS\/Pasep\s+INSS\/CPP\s+ICMS\s+IPI\s+ISS\s+Total\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})/gi;
  const matchesTabela = Array.from(flat.matchAll(tabelaRegex));
  // Preferir o Total Geral (último match não-zerado, pois "Exigibilidade Suspensa" vem zerado)
  let melhorMatch: RegExpMatchArray | null = null;
  for (const m of matchesTabela) {
    const tot = parseValorBR(m[9]);
    if (tot !== null && tot > 0) {
      melhorMatch = m;
    }
  }
  if (!melhorMatch && matchesTabela.length > 0) {
    melhorMatch = matchesTabela[0];
  }

  if (melhorMatch) {
    const nomes = [
      'IRPJ',
      'CSLL',
      'COFINS',
      'PIS / Pasep',
      'INSS / CPP (Patronal)',
      'ICMS',
      'IPI',
      'ISS',
    ];
    const itens: TributoReceitaItem[] = [];
    for (let i = 0; i < nomes.length; i += 1) {
      const v = parseValorBR(melhorMatch[i + 1]);
      if (v !== null && v > 0) {
        itens.push({ nome: nomes[i], valor: v });
      }
    }
    itens.sort((a, b) => b.valor - a.valor);
    res.impostosReceitaItens = itens;
    const totalDas = parseValorBR(melhorMatch[9]);
    if (totalDas !== null) {
      res.impostosReceitaTotal = totalDas;
    }
  } else {
    // Fallback pelo Resumo da Declaração (2.6)
    const resumoMatch = flat.match(/Valor\s+Total\s+do\s+D[eé]bito\s+Declarado\s*\(R\$\)\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})/i);
    if (resumoMatch) {
      const fat = parseValorBR(resumoMatch[1]);
      const deb = parseValorBR(resumoMatch[2]);
      if (fat !== null && res.faturamentoBruto === undefined) res.faturamentoBruto = fat;
      if (deb !== null) res.impostosReceitaTotal = deb;
    }
  }

  return res;
}

function parsePgdasDas(texto: string, competenciaFallback?: string): ExtracaoIndicadorParcial | null {
  const flat = compactSpaces(texto);
  const norm = normText(flat);
  if (
    !norm.includes('documento de arrecadacao do simples nacional') ||
    norm.includes('declaratorio') ||
    norm.includes('recibo de entrega')
  ) {
    return null;
  }

  const competencia = normalizarCompetenciaIso(flat) || competenciaFallback || '';
  if (!competencia) return null;

  const res: ExtracaoIndicadorParcial = {
    competencia,
    cnpj: extrairPrimeiroCnpj(flat),
    regimeTributario: 'Simples Nacional',
    fonte: 'Guia DAS',
  };

  const totalMatch =
    flat.match(/Valor\s+Total\s+do\s+Documento\s+([\d.]+,\d{2})/i) ||
    flat.match(/Totais\s+([\d.]+,\d{2})/i) ||
    flat.match(/Valor\s*:\s*([\d.]+,\d{2})/i);
  if (totalMatch) {
    const val = parseValorBR(totalMatch[1]);
    if (val !== null) res.impostosReceitaTotal = val;
  }

  const codigos: Array<{ codigo: string; nome: string }> = [
    { codigo: '1001', nome: 'IRPJ' },
    { codigo: '1002', nome: 'CSLL' },
    { codigo: '1004', nome: 'COFINS' },
    { codigo: '1005', nome: 'PIS / Pasep' },
    { codigo: '1006', nome: 'INSS / CPP (Patronal)' },
    { codigo: '1007', nome: 'ICMS' },
    { codigo: '1008', nome: 'IPI' },
    { codigo: '1010', nome: 'ISS' },
  ];

  const itens: TributoReceitaItem[] = [];
  for (const { codigo, nome } of codigos) {
    const re = new RegExp(`\\b${codigo}\\s+[A-Z/\\s-]+?SIMPLES\\s+NACIONAL\\s+([\\d.]+,\\d{2})`, 'i');
    const m = flat.match(re);
    if (m) {
      const val = parseValorBR(m[1]);
      if (val !== null && val > 0) {
        itens.push({ nome, valor: val });
      }
    }
  }
  if (itens.length > 0) {
    itens.sort((a, b) => b.valor - a.valor);
    res.impostosReceitaItens = itens;
  }

  return res;
}

function parseResumoFolha(texto: string, competenciaFallback?: string): ExtracaoIndicadorParcial | null {
  const flat = compactSpaces(texto);
  const norm = normText(flat);
  if (
    !norm.includes('resumo da folha') &&
    !(norm.includes('folha mensal') && (norm.includes('proventos') || norm.includes('liquido geral') || norm.includes('liquido c.custo')))
  ) {
    return null;
  }

  const compMatch = flat.match(/Compet[eê]ncia\s*:\s*(0[1-9]|1[0-2])\/(20\d{2})/i);
  const competencia = compMatch
    ? `${compMatch[2]}-${compMatch[1]}`
    : (normalizarCompetenciaIso(flat) || competenciaFallback || '');
  if (!competencia) return null;

  const res: ExtracaoIndicadorParcial = {
    competencia,
    cnpj: extrairPrimeiroCnpj(flat),
    fonte: 'Resumo da Folha',
  };

  // Total de Proventos (Folha Bruta)
  const proventosSec = flat.match(/PROVENTOS([\s\S]*?)DESCONTOS/i);
  if (proventosSec) {
    const totalProv =
      proventosSec[1].match(/([\d.]+,\d{2})\s+Total\s*:/i) ||
      proventosSec[1].match(/Total\s*:\s*([\d.]+,\d{2})/i);
    if (totalProv) {
      const val = parseValorBR(totalProv[1]);
      if (val !== null) res.folhaBruta = val;
    }

    // Pró-labore: PRO-LABORE <cod> <qtd> <informado> <calculado>
    const proLaboreMatch = proventosSec[1].match(/PRO[-\s]?LABORE\s+\d+\s+(\d+)\s+[\d.]+,\d{2}\s+([\d.]+,\d{2})/i);
    if (proLaboreMatch) {
      const qtdSoc = Number(proLaboreMatch[1]);
      const valProLab = parseValorBR(proLaboreMatch[2]);
      if (Number.isFinite(qtdSoc) && qtdSoc > 0) res.qtdSocios = qtdSoc;
      if (valProLab !== null) res.proLabore = valProLab;
    }
  } else {
    const totalProvAlt = flat.match(/Total\s+(?:de\s+)?Proventos\s*:?\s*([\d.]+,\d{2})/i);
    if (totalProvAlt) {
      const val = parseValorBR(totalProvAlt[1]);
      if (val !== null) res.folhaBruta = val;
    }
  }

  if (res.folhaBruta !== undefined && res.proLabore !== undefined) {
    res.salarios = Math.max(0, Math.round((res.folhaBruta - res.proLabore) * 100) / 100);
  }

  // Líquido Geral ou Líquido C.Custo
  const liqMatch =
    flat.match(/L[ií]quido\s+Geral\s*:\s*([\d.]+,\d{2})/i) ||
    flat.match(/L[ií]quido\s+C\.?Custo\s*:\s*([\d.]+,\d{2})/i) ||
    flat.match(/([\d.]+,\d{2})\s+L[ií]quido\s+(?:Geral|C\.?Custo)\s*:/i) ||
    flat.match(/L[ií]quido\s+a\s+Pagar\s*:?\s*([\d.]+,\d{2})/i);
  if (liqMatch) {
    const val = parseValorBR(liqMatch[1]);
    if (val !== null) res.folhaLiquida = val;
  }

  // Total INSS (Domínio coloca o número antes do rótulo no PDF: "1.252,85 Total INSS:")
  const inssMatch =
    flat.match(/([\d.]+,\d{2})\s+Total\s+INSS\s*:/i) ||
    flat.match(/Total\s+INSS\s*:\s*([\d.]+,\d{2})/i);
  if (inssMatch) {
    const val = parseValorBR(inssMatch[1]);
    if (val !== null) res.inssFolha = val;
  }

  // Valor do FGTS (Domínio: "563,57 Valor do FGTS:" ou seção INFORMATIVA "... 563,57 Total:")
  const fgtsMatch =
    flat.match(/([\d.]+,\d{2})\s+Valor\s+do\s+FGTS\s*:/i) ||
    flat.match(/Valor\s+do\s+FGTS\s*:\s*([\d.]+,\d{2})/i);
  if (fgtsMatch) {
    const val = parseValorBR(fgtsMatch[1]);
    if (val !== null) res.fgtsFolha = val;
  } else {
    const infSec = flat.match(/INFORMATIVA([\s\S]*?)L[ií]quido/i);
    if (infSec) {
      const totInf = infSec[1].match(/([\d.]+,\d{2})\s+Total\s*:/i);
      if (totInf) {
        const val = parseValorBR(totInf[1]);
        if (val !== null) res.fgtsFolha = val;
      }
    }
  }

  // IRRF Folha
  const irrfMatch =
    flat.match(/Valor\s+Total\s+do\s+IRRF\s*:\s*(?:\d+\s+)?([\d.]+,\d{2})/i) ||
    flat.match(/([\d.]+,\d{2})\s+Valor\s+Total\s+do\s+IRRF\s*:/i);
  if (irrfMatch) {
    const val = parseValorBR(irrfMatch[1]);
    if (val !== null && val > 0) res.irrfFolha = val;
  }

  // Nº Empregados (suporta layout linear e layout em colunas do Domínio)
  const empInterleaved = flat.match(/No\.?\s*Empregados\s*:\s*[\d.]+,\d{2}\s+Base\s+do\s+IRRF\s+Mensal\s*:\s*(\d+)/i);
  const empDirect = flat.match(/(?:No\.?|N[º°]\.?|Qtd\.?)\s*Empregados\s*:\s*(\d+)(?!\s*[.,]\d{2})/i);
  if (empInterleaved) {
    res.qtdEmpregados = Number(empInterleaved[1]);
  } else if (empDirect) {
    res.qtdEmpregados = Number(empDirect[1]);
  }

  // Nº Contribuintes / Sócios
  if (res.qtdSocios === undefined) {
    const contribInterleaved = flat.match(/No\.?\s*contribuintes\s*:\s*[\d.]+,\d{2}\s+(\d+)/i);
    const contribDirect = flat.match(/(?:No\.?|N[º°]\.?)\s*contribuintes\s*:\s*(\d+)(?!\s*[.,]\d{2})/i);
    if (contribInterleaved) {
      res.qtdSocios = Number(contribInterleaved[1]);
    } else if (contribDirect) {
      res.qtdSocios = Number(contribDirect[1]);
    }
  }

  return res;
}

function parseRelatorioPdfNotas(texto: string, nomeArquivo: string, competenciaFallback?: string): ExtracaoIndicadorParcial | null {
  const flat = compactSpaces(texto);
  const norm = normText(`${nomeArquivo} ${flat}`);

  const pareceRelatorioNotas =
    norm.includes('nfs-e') ||
    norm.includes('nfse') ||
    norm.includes('notas fiscais') ||
    norm.includes('nota fiscal de servico') ||
    norm.includes('servicos prestados') ||
    norm.includes('registro de saidas') ||
    norm.includes('livro de saida') ||
    norm.includes('relatorio de notas') ||
    (norm.includes('nf-e') && (norm.includes('saida') || norm.includes('emitida') || norm.includes('total')));

  if (!pareceRelatorioNotas) return null;

  const competencia = normalizarCompetenciaIso(flat) || normalizarCompetenciaIso(nomeArquivo) || competenciaFallback || '';
  if (!competencia) return null;

  const ehServico =
    norm.includes('nfs-e') ||
    norm.includes('nfse') ||
    norm.includes('servico prestado') ||
    norm.includes('servicos prestados') ||
    norm.includes('issqn') ||
    norm.includes('nota fiscal de servico');

  const ehNfeSaida =
    !ehServico && (
      norm.includes('nf-e') ||
      norm.includes('nfe') ||
      norm.includes('registro de saidas') ||
      norm.includes('livro de saida') ||
      norm.includes('notas de saida') ||
      norm.includes('mercadoria')
    );

  const qtdMatch =
    flat.match(/(?:Total\s+de\s+Notas|Quantidade\s+de\s+Notas|Qtd\.?\s*(?:de\s+)?Notas|Notas\s+Emitidas|Total\s+de\s+Documentos|Total\s+de\s+Registros)\s*:?\s*(\d{1,6})/i) ||
    flat.match(/\b(\d{1,5})\s+notas?\s+(?:fiscais?\s+)?(?:emitidas?|autorizadas?|prestadas?)/i);

  const valorMatch =
    flat.match(/(?:Valor\s+Total\s+dos?\s+Servi[cç]os|Valor\s+Total\s+das?\s+Notas|Total\s+Cont[aá]bil|Total\s+Geral\s*(?:\(R\$\))?|Valor\s+Total\s+NF(?:-?e|S-?e)?|Total\s+L[ií]quido)\s*:?\s*(?:R\$\s*)?([\d.]+,\d{2})/i);

  const qtd = qtdMatch ? Number(qtdMatch[1]) : undefined;
  const valor = valorMatch ? (parseValorBR(valorMatch[1]) ?? undefined) : undefined;

  if (qtd === undefined && valor === undefined) return null;

  const res: ExtracaoIndicadorParcial = {
    competencia,
    cnpj: extrairPrimeiroCnpj(flat),
    fonte: ehServico ? 'Relatório NFS-e (PDF)' : 'Relatório NF-e (PDF)',
  };

  if (ehServico || !ehNfeSaida) {
    if (qtd !== undefined) res.nfseQuantidade = qtd;
    if (valor !== undefined) res.nfseValor = valor;
  } else {
    if (qtd !== undefined) res.nfeQuantidade = qtd;
    if (valor !== undefined) res.nfeValor = valor;
  }

  return res;
}

function parseGuiaAvulsaPdf(texto: string, nomeArquivo: string, competenciaFallback?: string): ExtracaoIndicadorParcial | null {
  const flat = compactSpaces(texto);
  const norm = normText(`${nomeArquivo} ${flat}`);
  const competencia = normalizarCompetenciaIso(flat) || normalizarCompetenciaIso(nomeArquivo) || competenciaFallback || '';
  if (!competencia) return null;

  const valorMatch =
    flat.match(/(?:Valor\s+Total\s+do\s+Documento|Valor\s+a\s+Recolher|Total\s+a\s+Recolher|Total\s+a\s+Pagar|Valor\s+Total)\s*:?\s*(?:R\$\s*)?([\d.]+,\d{2})/i);
  const valor = valorMatch ? parseValorBR(valorMatch[1]) : null;
  if (valor === null || valor <= 0) return null;

  // FGTS Digital / GRF
  if (norm.includes('fgts digital') || norm.includes('guia do fgts') || norm.includes('recolhimento do fgts')) {
    return {
      competencia,
      cnpj: extrairPrimeiroCnpj(flat),
      fgtsFolha: valor,
      fonte: 'Guia FGTS',
    };
  }

  // DARF Previdenciário / DCTFWeb / GPS
  if (norm.includes('dctfweb') || norm.includes('darf previdenciario') || norm.includes('guia da previdencia social') || norm.includes('contribuicao previdenciaria')) {
    return {
      competencia,
      cnpj: extrairPrimeiroCnpj(flat),
      inssFolha: valor,
      fonte: 'Guia INSS / DCTFWeb',
    };
  }

  // Guias avulsas de tributos sobre receita (Lucro Presumido / Real / ISS / ICMS)
  const mapaTributos: Array<{ termo: RegExp; nome: string }> = [
    { termo: /\b(issqn|imposto sobre servicos|dam\b|guia de iss)\b/i, nome: 'ISS' },
    { termo: /\b(icms|dare\b|gnre\b|dae\b)\b/i, nome: 'ICMS' },
    { termo: /\b(cofins)\b/i, nome: 'COFINS' },
    { termo: /\b(pis\/pasep|\bpis\b)\b/i, nome: 'PIS / Pasep' },
    { termo: /\b(irpj)\b/i, nome: 'IRPJ' },
    { termo: /\b(csll)\b/i, nome: 'CSLL' },
  ];

  for (const t of mapaTributos) {
    if (t.termo.test(norm)) {
      return {
        competencia,
        cnpj: extrairPrimeiroCnpj(flat),
        tributoReceitaAvulso: { nome: t.nome, valor },
        fonte: `Guia ${t.nome}`,
      };
    }
  }

  return null;
}

/**
 * Analisa texto extraído de um PDF contábil e devolve indicadores estruturados, se reconhecido.
 */
export function parsearIndicadoresDeTextoPdf(
  texto: string,
  nomeArquivo: string,
  competenciaFallback?: string,
): ExtracaoIndicadorParcial | null {
  if (!texto || texto.trim().length < 20) return null;

  return (
    parsePgdasDeclaracao(texto, competenciaFallback) ||
    parsePgdasDas(texto, competenciaFallback) ||
    parseResumoFolha(texto, competenciaFallback) ||
    parseRelatorioPdfNotas(texto, nomeArquivo, competenciaFallback) ||
    parseGuiaAvulsaPdf(texto, nomeArquivo, competenciaFallback)
  );
}

// ── Parser de XML (NF-e de saída & NFS-e de serviço prestado) ──

function getTagValue(xml: string, tagName: string): string | null {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[a-zA-Z0-9_-]+:)?${tagName}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : null;
}

function getSection(xml: string, tagName: string): string | null {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[a-zA-Z0-9_-]+:)?${tagName}>`, 'i');
  const m = xml.match(re);
  return m ? m[1] : null;
}

function competenciaDeDataXml(raw: string | null): string | null {
  if (!raw) return null;
  const iso = raw.match(/(20\d{2})-(0[1-9]|1[0-2])/);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const compact = raw.match(/^(20\d{2})(0[1-9]|1[0-2])$/);
  if (compact) return `${compact[1]}-${compact[2]}`;
  return normalizarCompetenciaIso(raw);
}

/**
 * Lê um único arquivo XML de NF-e (apenas saída tpNF=1) ou NFS-e (serviço prestado).
 * Ignora eventos de cancelamento e notas de entrada.
 */
export function parsearXmlNotaFiscal(xmlText: string, nomeArquivo = ''): NotaFiscalExtraida | null {
  if (!xmlText || !xmlText.includes('<')) return null;

  // Ignora eventos de cancelamento / carta de correção / inutilização
  if (/<(?:[a-zA-Z0-9_-]+:)?(?:procEventoNFe|evento|cancNFe|inutNFe|NfseCancelamento)\b/i.test(xmlText)) {
    return null;
  }

  // 1) NF-e / NFC-e (modelo 55 / 65)
  if (/<(?:[a-zA-Z0-9_-]+:)?infNFe\b/i.test(xmlText)) {
    const ide = getSection(xmlText, 'ide') || xmlText;
    const tpNF = getTagValue(ide, 'tpNF');
    // tpNF = 0 é Entrada; apenas 1 = Saída
    if (tpNF !== null && tpNF !== '1') return null;

    const cStat = getTagValue(xmlText, 'cStat');
    if (cStat && ['101', '110', '135', '151', '301', '302'].includes(cStat)) return null;

    const dhEmi = getTagValue(ide, 'dhEmi') || getTagValue(ide, 'dEmi');
    const competencia = competenciaDeDataXml(dhEmi);
    if (!competencia) return null;

    const icmsTot = getSection(xmlText, 'ICMSTot') || xmlText;
    const vNF = parseValorBR(getTagValue(icmsTot, 'vNF'));
    if (vNF === null) return null;

    const emit = getSection(xmlText, 'emit') || '';
    const cnpjEmitente = (getTagValue(emit, 'CNPJ') || '').replace(/\D/g, '') || null;

    const idAttr = xmlText.match(/infNFe[^>]*Id=["']([^"']+)["']/i);
    const nNF = getTagValue(ide, 'nNF') || '';
    const serie = getTagValue(ide, 'serie') || '';
    const chaveUnica = idAttr?.[1] || `nfe:${cnpjEmitente || ''}:${serie}:${nNF}:${nomeArquivo}`;

    return {
      tipo: 'nfe',
      competencia,
      valor: vNF,
      chaveUnica,
      cnpjEmitente,
    };
  }

  // 2) NFS-e (ABRASF, Padrão Nacional, Nota Carioca/Paulista, Betha, GINFES, IPM, WebISS)
  const ehNfse =
    /<(?:[a-zA-Z0-9_-]+:)?(?:InfNfse|infNFSe|CompNfse|Nfse|DeclaracaoPrestacaoServico|NFe)\b/i.test(xmlText) &&
    /<(?:[a-zA-Z0-9_-]+:)?(?:ValorServicos|vServ|ValorLiquidoNfse|vLiq|Servico|serv)\b/i.test(xmlText);

  if (ehNfse) {
    const cancelada = getTagValue(xmlText, 'Cancelada') || getTagValue(xmlText, 'StatusNFe') || getTagValue(xmlText, 'Status');
    if (cancelada && /^(s|sim|true|c|cancelada|2)$/i.test(cancelada)) return null;

    const dataRaw =
      getTagValue(xmlText, 'Competencia') ||
      getTagValue(xmlText, 'dCompet') ||
      getTagValue(xmlText, 'DataEmissao') ||
      getTagValue(xmlText, 'dhEmi') ||
      getTagValue(xmlText, 'DataEmissaoNFe') ||
      getTagValue(xmlText, 'dhProc');
    const competencia = competenciaDeDataXml(dataRaw);
    if (!competencia) return null;

    const valorRaw =
      getTagValue(xmlText, 'ValorServicos') ||
      getTagValue(xmlText, 'vServ') ||
      getTagValue(xmlText, 'ValorLiquidoNfse') ||
      getTagValue(xmlText, 'vLiq');
    const valor = parseValorBR(valorRaw);
    if (valor === null) return null;

    const prestador =
      getSection(xmlText, 'PrestadorServico') ||
      getSection(xmlText, 'Prestador') ||
      getSection(xmlText, 'emit') ||
      '';
    const cnpjEmitente = (getTagValue(prestador, 'Cnpj') || getTagValue(prestador, 'CNPJ') || '').replace(/\D/g, '') || null;

    const numNota =
      getTagValue(xmlText, 'Numero') ||
      getTagValue(xmlText, 'nNFSe') ||
      getTagValue(xmlText, 'NumeroNFe') ||
      '';
    const idAttr = xmlText.match(/infNFSe[^>]*Id=["']([^"']+)["']/i);
    const chaveUnica = idAttr?.[1] || `nfse:${cnpjEmitente || ''}:${numNota || nomeArquivo}:${competencia}:${valor}`;

    return {
      tipo: 'nfse',
      competencia,
      valor,
      chaveUnica,
      cnpjEmitente,
    };
  }

  return null;
}

/**
 * Permite arquivos XML em lote (múltiplas <CompNfse> ou <Nfse> dentro de um único XML exportado pela prefeitura).
 */
export function parsearXmlNotasLote(xmlText: string, nomeArquivo = ''): NotaFiscalExtraida[] {
  const blocosComp = xmlText.match(/<(?:[a-zA-Z0-9_-]+:)?CompNfse\b[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?CompNfse>/gi);
  if (blocosComp && blocosComp.length > 1) {
    return blocosComp
      .map((bloco, i) => parsearXmlNotaFiscal(bloco, `${nomeArquivo}#${i}`))
      .filter((n): n is NotaFiscalExtraida => Boolean(n));
  }

  const blocosNfeSp = xmlText.match(/<(?:[a-zA-Z0-9_-]+:)?NFe\b[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?NFe>/gi);
  if (blocosNfeSp && blocosNfeSp.length > 1) {
    return blocosNfeSp
      .map((bloco, i) => parsearXmlNotaFiscal(bloco, `${nomeArquivo}#${i}`))
      .filter((n): n is NotaFiscalExtraida => Boolean(n));
  }

  const unica = parsearXmlNotaFiscal(xmlText, nomeArquivo);
  return unica ? [unica] : [];
}

// ── Parser de Planilhas CSV / XLSX de Notas Fiscais ──

function parseCsvParaLinhas(csvText: string): string[][] {
  const linhasRaw = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim().length > 0);
  if (linhasRaw.length === 0) return [];

  // Detecta separador predominante (; ou , ou \t)
  const amostra = linhasRaw.slice(0, 5).join('\n');
  const countSemi = (amostra.match(/;/g) || []).length;
  const countComma = (amostra.match(/,/g) || []).length;
  const countTab = (amostra.match(/\t/g) || []).length;
  const sep = countSemi >= countComma && countSemi >= countTab
    ? ';'
    : countTab > countComma
      ? '\t'
      : ',';

  return linhasRaw.map(line => {
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());
    return cols;
  });
}

function colRefParaIndice(ref: string): number {
  const letras = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letras.length; i += 1) {
    idx = idx * 26 + (letras.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function excelSerialParaIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 30000 || serial > 70000) return null;
  const utcDays = Math.floor(serial - 25569);
  const d = new Date(utcDays * 86400 * 1000);
  if (Number.isNaN(d.getTime())) return null;
  const ano = d.getUTCFullYear();
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${ano}-${mes}`;
}

export async function lerLinhasXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(buffer);

  // Shared strings
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = await ssFile.async('string');
    const siBlocks = ssXml.match(/<si\b[\s\S]*?<\/si>/gi) || [];
    for (const si of siBlocks) {
      const ts = Array.from(si.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi)).map(m => decodeXmlEntities(m[1]));
      sharedStrings.push(ts.join(''));
    }
  }

  // Primeira planilha disponível
  const sheetNames = Object.keys(zip.files)
    .filter(k => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort();
  if (sheetNames.length === 0) return [];

  const sheetXml = await zip.file(sheetNames[0])!.async('string');
  const linhas: string[][] = [];
  const rowMatches = sheetXml.match(/<row\b[\s\S]*?<\/row>/gi) || [];

  for (const rowXml of rowMatches) {
    const row: string[] = [];
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/gi;
    let cm: RegExpExecArray | null;
    while ((cm = cellRegex.exec(rowXml)) !== null) {
      const attrs = cm[1];
      const body = cm[2];
      const rMatch = attrs.match(/r=["']([A-Z]+\d+)["']/i);
      const tMatch = attrs.match(/t=["']([^"']+)["']/i);
      const colIdx = rMatch ? colRefParaIndice(rMatch[1]) : row.length;
      const cellType = tMatch ? tMatch[1] : '';

      let val = '';
      if (cellType === 's') {
        const vMatch = body.match(/<v>([\s\S]*?)<\/v>/i);
        const ssIdx = vMatch ? Number(vMatch[1]) : -1;
        val = sharedStrings[ssIdx] ?? '';
      } else if (cellType === 'inlineStr') {
        const tVal = body.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/i);
        val = tVal ? decodeXmlEntities(tVal[1]) : '';
      } else {
        const vMatch = body.match(/<v>([\s\S]*?)<\/v>/i);
        val = vMatch ? decodeXmlEntities(vMatch[1]) : '';
      }

      while (row.length < colIdx) row.push('');
      row[colIdx] = val.trim();
    }
    if (row.some(c => c.length > 0)) {
      linhas.push(row);
    }
  }

  return linhas;
}

export function parsearPlanilhaNotas(
  linhas: string[][],
  nomeArquivo: string,
  competenciaFallback?: string,
): ExtracaoIndicadorParcial[] {
  if (linhas.length < 2) return [];

  // Encontra linha de cabeçalho nas primeiras 15 linhas
  let headerIdx = -1;
  let colData = -1;
  let colValor = -1;
  let colTipo = -1;
  let colStatus = -1;
  let colOperacao = -1;

  for (let i = 0; i < Math.min(15, linhas.length); i += 1) {
    const cols = linhas[i].map(c => normText(c));
    const idxVal = cols.findIndex(c =>
      c.includes('valor') || c.includes('total') || c.includes('v_nf') || c.includes('vserv') || c.includes('liquido'),
    );
    const idxDt = cols.findIndex(c =>
      c.includes('emissao') || c.includes('data') || c.includes('competencia') || c.includes('dhemi'),
    );
    if (idxVal !== -1 && (idxDt !== -1 || competenciaFallback)) {
      headerIdx = i;
      colValor = idxVal;
      colData = idxDt;
      colTipo = cols.findIndex(c => c.includes('tipo') || c.includes('modelo') || c.includes('especie') || c.includes('documento'));
      colStatus = cols.findIndex(c => c.includes('situacao') || c.includes('status'));
      colOperacao = cols.findIndex(c => c.includes('operacao') || c.includes('entrada') || c.includes('saida') || c.includes('natureza'));
      break;
    }
  }

  if (headerIdx === -1 || colValor === -1) return [];

  const nomeNorm = normText(nomeArquivo);
  const arquivoSugereServico = nomeNorm.includes('nfse') || nomeNorm.includes('nfs-e') || nomeNorm.includes('servico');
  const arquivoSugereNfe = nomeNorm.includes('nfe') || nomeNorm.includes('nf-e') || nomeNorm.includes('saida') || nomeNorm.includes('produto');

  const porComp = new Map<string, { nfseQtd: number; nfseVal: number; nfeQtd: number; nfeVal: number }>();

  for (let i = headerIdx + 1; i < linhas.length; i += 1) {
    const row = linhas[i];
    if (!row || row.length === 0) continue;

    // Ignora linha de totalização no rodapé
    const primeiraCelula = normText(row[0] || '');
    if (primeiraCelula.startsWith('total') || primeiraCelula.startsWith('subtotal') || primeiraCelula.startsWith('resumo')) {
      continue;
    }

    // Ignora notas canceladas/denegadas/inutilizadas
    if (colStatus !== -1) {
      const st = normText(row[colStatus] || '');
      if (st.includes('cancel') || st.includes('deneg') || st.includes('inutil') || st.includes('rejeit')) {
        continue;
      }
    }

    // Ignora notas de entrada (queremos apenas saídas e serviços prestados)
    if (colOperacao !== -1) {
      const op = normText(row[colOperacao] || '');
      if (op.includes('entrada') || op.includes('compra') || op === '0') {
        continue;
      }
    }

    const valor = parseValorBR(row[colValor]);
    if (valor === null || valor <= 0) continue;

    let comp: string | null = null;
    if (colData !== -1 && row[colData]) {
      const rawDate = row[colData].trim();
      comp = normalizarCompetenciaIso(rawDate) || competenciaDeDataXml(rawDate);
      if (!comp && /^\d{5}(?:\.\d+)?$/.test(rawDate)) {
        comp = excelSerialParaIso(Number(rawDate));
      }
    }
    comp = comp || competenciaFallback || null;
    if (!comp) continue;

    const tipoRaw = colTipo !== -1 ? normText(row[colTipo] || '') : '';
    let ehServico = false;
    if (tipoRaw) {
      ehServico = tipoRaw.includes('nfse') || tipoRaw.includes('nfs-e') || tipoRaw.includes('serv') || tipoRaw.includes('iss');
    } else if (arquivoSugereServico && !arquivoSugereNfe) {
      ehServico = true;
    } else if (arquivoSugereNfe) {
      ehServico = false;
    } else {
      ehServico = false;
    }

    const atual = porComp.get(comp) || { nfseQtd: 0, nfseVal: 0, nfeQtd: 0, nfeVal: 0 };
    if (ehServico) {
      atual.nfseQtd += 1;
      atual.nfseVal = Math.round((atual.nfseVal + valor) * 100) / 100;
    } else {
      atual.nfeQtd += 1;
      atual.nfeVal = Math.round((atual.nfeVal + valor) * 100) / 100;
    }
    porComp.set(comp, atual);
  }

  const resultados: ExtracaoIndicadorParcial[] = [];
  porComp.forEach((dados, competencia) => {
    const item: ExtracaoIndicadorParcial = {
      competencia,
      fonte: `Planilha de notas (${nomeArquivo})`,
    };
    if (dados.nfseQtd > 0) {
      item.nfseQuantidade = dados.nfseQtd;
      item.nfseValor = dados.nfseVal;
    }
    if (dados.nfeQtd > 0) {
      item.nfeQuantidade = dados.nfeQtd;
      item.nfeValor = dados.nfeVal;
    }
    resultados.push(item);
  });

  return resultados;
}

/**
 * Agrupa uma lista de notas fiscais (XMLs) em extrações por competência, deduplicando por chave.
 */
export function agruparNotasXmlPorCompetencia(
  notas: NotaFiscalExtraida[],
  fonteLabel = 'XML NF-e/NFS-e',
): ExtracaoIndicadorParcial[] {
  const vistas = new Set<string>();
  const porComp = new Map<string, { nfseQtd: number; nfseVal: number; nfeQtd: number; nfeVal: number; cnpj?: string | null }>();

  for (const nota of notas) {
    if (vistas.has(nota.chaveUnica)) continue;
    vistas.add(nota.chaveUnica);

    const atual = porComp.get(nota.competencia) || {
      nfseQtd: 0,
      nfseVal: 0,
      nfeQtd: 0,
      nfeVal: 0,
      cnpj: nota.cnpjEmitente,
    };

    if (nota.tipo === 'nfse') {
      atual.nfseQtd += 1;
      atual.nfseVal = Math.round((atual.nfseVal + nota.valor) * 100) / 100;
    } else {
      atual.nfeQtd += 1;
      atual.nfeVal = Math.round((atual.nfeVal + nota.valor) * 100) / 100;
    }
    porComp.set(nota.competencia, atual);
  }

  const resultados: ExtracaoIndicadorParcial[] = [];
  porComp.forEach((dados, competencia) => {
    const ext: ExtracaoIndicadorParcial = {
      competencia,
      cnpj: dados.cnpj,
      fonte: fonteLabel,
    };
    if (dados.nfseQtd > 0) {
      ext.nfseQuantidade = dados.nfseQtd;
      ext.nfseValor = dados.nfseVal;
    }
    if (dados.nfeQtd > 0) {
      ext.nfeQuantidade = dados.nfeQtd;
      ext.nfeValor = dados.nfeVal;
    }
    resultados.push(ext);
  });

  return resultados;
}

/**
 * Extrai indicadores a partir de arquivos reais do navegador:
 * PDF (PGDAS-D, DAS, Resumo da Folha, Guias, Relatórios de Notas),
 * XML (NF-e saída / NFS-e serviço), ZIP (lote de XMLs), CSV e XLSX.
 */
export async function extrairIndicadoresDeArquivos(
  files: File[],
  opcoes?: {
    competenciaFallback?: string;
    extrairTextoPdf?: (file: File, maxPaginas?: number) => Promise<string>;
  },
): Promise<ExtracaoIndicadorParcial[]> {
  const resultados: ExtracaoIndicadorParcial[] = [];
  const notasXmlColetadas: NotaFiscalExtraida[] = [];
  const compFallback = normalizarCompetenciaIso(opcoes?.competenciaFallback);

  const lerPdf = opcoes?.extrairTextoPdf ?? (async (f: File, maxPaginas = 6) => {
    const { extrairTextoPdfLocal } = await import('./roboObrigacoesParser');
    return extrairTextoPdfLocal(f, maxPaginas);
  });

  for (const file of files) {
    const lower = file.name.toLowerCase();

    try {
      if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        const texto = await lerPdf(file, 6);
        const parsed = parsearIndicadoresDeTextoPdf(texto, file.name, compFallback || undefined);
        if (parsed) resultados.push(parsed);
      } else if (lower.endsWith('.xml') || file.type.includes('xml')) {
        const xmlText = await file.text();
        notasXmlColetadas.push(...parsearXmlNotasLote(xmlText, file.name));
      } else if (lower.endsWith('.zip') || file.type.includes('zip')) {
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        for (const entryName of Object.keys(zip.files)) {
          const entry = zip.files[entryName];
          if (entry.dir) continue;
          const entryLower = entryName.toLowerCase();
          if (entryLower.endsWith('.xml')) {
            const xmlText = await entry.async('string');
            notasXmlColetadas.push(...parsearXmlNotasLote(xmlText, entryName));
          } else if (entryLower.endsWith('.csv')) {
            const csvText = await entry.async('string');
            resultados.push(...parsearPlanilhaNotas(parseCsvParaLinhas(csvText), entryName, compFallback || undefined));
          }
        }
      } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        const csvText = await file.text();
        resultados.push(...parsearPlanilhaNotas(parseCsvParaLinhas(csvText), file.name, compFallback || undefined));
      } else if (lower.endsWith('.xlsx')) {
        const linhas = await lerLinhasXlsx(await file.arrayBuffer());
        resultados.push(...parsearPlanilhaNotas(linhas, file.name, compFallback || undefined));
      }
    } catch (err) {
      console.warn(`[indicadores] Falha ao ler arquivo ${file.name}:`, err);
    }
  }

  if (notasXmlColetadas.length > 0) {
    resultados.push(...agruparNotasXmlPorCompetencia(notasXmlColetadas, 'XML NF-e / NFS-e'));
  }

  return resultados;
}
