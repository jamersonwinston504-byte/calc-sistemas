// Funções puras de cálculo tributário atualizadas para 2026

export const formatCurrency = (value: number) =>
 new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

export const formatPct = (value: number, decimals = 2) =>
 new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: decimals }).format(value);

export const round2 = (num: number) => Math.round(num * 100) / 100;
export const parseCurrency = (str: string) => {
 if (!str) return 0;
 const numRegex = /[\d,.-]/g;
 const chars = str.match(numRegex);
 if (!chars) return 0;
 const cleanStr = chars.join('');
 const parts = cleanStr.split(',');
 if (parts.length > 1) {
 const intPart = parts[0].replace(/\./g, '').replace(/-/g, '');
 const decPart = parts[1];
 return parseFloat(`${cleanStr.startsWith('-') ? '-' : ''}${intPart}.${decPart}`);
 }
 return parseFloat(cleanStr.replace(/\./g, ''));
};

const TABELAS_SIMPLES_2026 = {
 anexo1: { 
 faixas: [
 { limite: 180000, aliquota: 0.0400, deducao: 0 },
 { limite: 360000, aliquota: 0.0730, deducao: 5940 },
 { limite: 720000, aliquota: 0.0950, deducao: 13860 },
 { limite: 1800000, aliquota: 0.1070, deducao: 22500 },
 { limite: 3600000, aliquota: 0.1430, deducao: 87300 },
 { limite: 4800000, aliquota: 0.1900, deducao: 378000 }
 ]
 },
 anexo2: { 
 faixas: [
 { limite: 180000, aliquota: 0.0450, deducao: 0 },
 { limite: 360000, aliquota: 0.0780, deducao: 5940 },
 { limite: 720000, aliquota: 0.1000, deducao: 13860 },
 { limite: 1800000, aliquota: 0.1120, deducao: 22500 },
 { limite: 3600000, aliquota: 0.1470, deducao: 85500 },
 { limite: 4800000, aliquota: 0.3000, deducao: 720000 }
 ]
 },
 anexo3: { 
 faixas: [
 { limite: 180000, aliquota: 0.0600, deducao: 0 },
 { limite: 360000, aliquota: 0.1120, deducao: 9360 },
 { limite: 720000, aliquota: 0.1350, deducao: 17640 },
 { limite: 1800000, aliquota: 0.1600, deducao: 35640 },
 { limite: 3600000, aliquota: 0.2100, deducao: 125640 },
 { limite: 4800000, aliquota: 0.3300, deducao: 648000 }
 ]
 },
 anexo4: { 
 faixas: [
 { limite: 180000, aliquota: 0.0450, deducao: 0 },
 { limite: 360000, aliquota: 0.0900, deducao: 8100 },
 { limite: 720000, aliquota: 0.1020, deducao: 12420 },
 { limite: 1800000, aliquota: 0.1400, deducao: 39780 },
 { limite: 3600000, aliquota: 0.2200, deducao: 183780 },
 { limite: 4800000, aliquota: 0.3300, deducao: 828000 }
 ]
 },
 anexo5: { 
 faixas: [
 { limite: 180000, aliquota: 0.1550, deducao: 0 },
 { limite: 360000, aliquota: 0.1800, deducao: 4500 },
 { limite: 720000, aliquota: 0.1950, deducao: 9900 },
 { limite: 1800000, aliquota: 0.2050, deducao: 17100 },
 { limite: 3600000, aliquota: 0.2300, deducao: 62100 },
 { limite: 4800000, aliquota: 0.3050, deducao: 540000 }
 ]
 }
};

export function calcularDAS(receitaRBT12: number, anexo: string, folhaAnual = 0) {
 if (receitaRBT12 > 4800000) return { elegivel: false, dasAnual: 0, anexo, faixaNumero: 0, aliquotaNominal: 0, aliquotaEfetiva: 0, deducao: 0 };
 
 const tabela = TABELAS_SIMPLES_2026[anexo as keyof typeof TABELAS_SIMPLES_2026]?.faixas;
 const faixa = tabela?.find(f => receitaRBT12 <= f.limite) || tabela?.[5];
 
 if (!faixa) return { elegivel: false, dasAnual: 0, anexo, faixaNumero: 0, aliquotaNominal: 0, aliquotaEfetiva: 0, deducao: 0 };

 const aliquotaEfetiva = (receitaRBT12 * faixa.aliquota - faixa.deducao) / receitaRBT12;
 const aliquotaEfetivaSanitized = Math.max(0, aliquotaEfetiva);
 const dasAnual = round2(receitaRBT12 * aliquotaEfetivaSanitized);

 return {
 elegivel: true,
 anexo: anexo === 'anexo1' ? 'Anexo I' : anexo === 'anexo2' ? 'Anexo II' : anexo === 'anexo3' ? 'Anexo III' : anexo === 'anexo4' ? 'Anexo IV' : 'Anexo V',
 faixaNumero: tabela?.findIndex(f => f.limite === faixa.limite)! + 1,
 aliquotaNominal: faixa.aliquota,
 aliquotaEfetiva: aliquotaEfetivaSanitized,
 deducao: faixa.deducao,
 dasAnual
 };
}

export function calcularIRPJ_CSLL_Presumido(faturamentoAnual: number, atividade: string) {
 let presuncaoIRPJ = 0.32;
 let presuncaoCSLL = 0.32;

 if (atividade === 'comercio' || atividade === 'industria') {
 presuncaoIRPJ = 0.08;
 presuncaoCSLL = 0.12;
 } else if (atividade === 'servicosTransporte') {
 presuncaoIRPJ = 0.16;
 presuncaoCSLL = 0.16;
 } else if (atividade === 'servicosEspecificos' || atividade === 'servicos' || atividade === 'intermediacao') {
 presuncaoIRPJ = 0.32;
 presuncaoCSLL = 0.32;
 }

 const baseIRPJ = faturamentoAnual * presuncaoIRPJ;
 const baseCSLL = faturamentoAnual * presuncaoCSLL;

 const irpjBase = round2(baseIRPJ * 0.15);
 const irpjAdicional = round2(Math.max(0, baseIRPJ - 240000) * 0.10); // Adicional 10% sobre lucro presumido acima de 240k
 const csll = round2(baseCSLL * 0.09);

 return {
 percentualPresuncao: presuncaoIRPJ,
 basePresuncao: round2(baseIRPJ),
 irpjBase,
 irpjAdicional,
 csll,
 totalIRPJ_CSLL: round2(irpjBase + irpjAdicional + csll)
 };
}

export function calcularPIS_COFINS_Presumido(faturamentoAnual: number) {
 // Regime Cumulativo PIS (0.65%) + COFINS (3%)
 const pis = round2(faturamentoAnual * 0.0065);
 const cofins = round2(faturamentoAnual * 0.03);
 return { pis, cofins, total: round2(pis + cofins) };
}

export function calcularPIS_COFINS_Real(faturamentoAnual: number, despesasDedutiveis: number) {
 // Regime Não Cumulativo PIS (1.65%) + COFINS (7.60%)
 const pisBruto = round2(faturamentoAnual * 0.0165);
 const cofinsBruto = round2(faturamentoAnual * 0.0760);
 const creditosPIS = round2(despesasDedutiveis * 0.0165);
 const creditosCOFINS = round2(despesasDedutiveis * 0.0760);
 
 const pisLiq = Math.max(0, pisBruto - creditosPIS);
 const cofinsLiq = Math.max(0, cofinsBruto - creditosCOFINS);

 return {
 pisBruto, cofinsBruto,
 creditosPIS, creditosCOFINS,
 totalBruto: round2(pisBruto + cofinsBruto),
 totalCreditos: round2(creditosPIS + creditosCOFINS),
 totalLiquido: round2(pisLiq + cofinsLiq)
 };
}

export function calcularICMS_ISS(faturamentoAnual: number, taxaAplicada: number) {
 return round2(faturamentoAnual * taxaAplicada);
}

export function calcularINSSPatronal(folhaAnual: number, atividadeOrAnexo: string, ratAjustado = 0.02) {
 if (!folhaAnual) return { inssPatronal: 0, rat: 0, sistemaS: 0, total: 0, percentualTotal: '0', ratPct: ratAjustado };

 const INSS_INCLUSO_DAS = ['Anexo I', 'Anexo II', 'Anexo III', 'Anexo V', 'anexo1', 'anexo2', 'anexo3', 'anexo5'];
 if (INSS_INCLUSO_DAS.includes(atividadeOrAnexo)) {
 return { inssPatronal: 0, rat: 0, sistemaS: 0, total: 0, percentualTotal: '0', ratPct: ratAjustado }; // Incluso no DAS
 }

 // Para Lucro Presumido, Lucro Real ou Anexo IV
 const inssPatronal = folhaAnual * 0.20;
 const rat = folhaAnual * ratAjustado; // RAT × FAP (ajustado pelo usuário)
 const sistemaS = folhaAnual * 0.058;
 const total = inssPatronal + rat + sistemaS;
 const pctTotal = (0.20 + ratAjustado + 0.058) * 100;

 return {
 inssPatronal: round2(inssPatronal),
 rat: round2(rat),
 sistemaS: round2(sistemaS),
 total: round2(total),
 percentualTotal: pctTotal.toFixed(1),
 ratPct: ratAjustado
 };
}

export function calcularFatorR(folhaAnual: number, faturamentoAnual: number) {
 if (faturamentoAnual === 0) return null;
 const fatorR = folhaAnual / faturamentoAnual;
 const anexo = fatorR >= 0.28 ? 'III' : 'V';
 return {
 fatorR: (fatorR * 100).toFixed(2),
 anexo,
 label: `Fator R: ${(fatorR * 100).toFixed(1)}% → Anexo ${anexo}`,
 vantajoso: fatorR >= 0.28,
 dica: fatorR < 0.28
 ? `Aumentar folha para ${formatCurrency(faturamentoAnual * 0.28)} pode reduzir sua alíquota (Anexo III é mais vantajoso)`
 : 'Fator R adequado — você está no Anexo III (mais vantajoso)'
 };
}

export function gerarAlertasSimples(faturamentoAnual: number) {
 const limite = 4800000;
 const sublimite = 3600000;
 const percentual = (faturamentoAnual / limite) * 100;
 const restante = limite - faturamentoAnual;
 const sublimiteAtingido = faturamentoAnual > sublimite;

 if (faturamentoAnual > limite) {
 return {
 tipo: 'erro' as const, pct: percentual, restante, sublimiteAtingido: true,
 mensagem: '❌ Faturamento acima do limite do Simples Nacional',
 acao: 'Calcular apenas Lucro Presumido e Lucro Real'
 };
 }

 if (sublimiteAtingido) {
 return {
 tipo: 'critico' as const, pct: percentual, restante, sublimiteAtingido: true,
 mensagem: `🔴 Sublimite de R$ 3,6M atingido. ICMS/ISS devem ser recolhidos em guia separada.`,
 acao: 'Planeje migração ou ajuste o fluxo de caixa para guias separadas.'
 };
 }

 if (percentual >= 80) {
 return {
 tipo: 'critico' as const, pct: percentual, restante, sublimiteAtingido: false,
 mensagem: `🔴 Atenção: você usou ${percentual.toFixed(0)}% do limite do Simples. Restam ${formatCurrency(restante)}/ano`,
 acao: 'Planeje migração para Lucro Presumido'
 };
 }

 if (percentual >= 60) {
 return {
 tipo: 'atencao' as const, pct: percentual, restante, sublimiteAtingido: false,
 mensagem: `🟡 Faturamento em ${percentual.toFixed(0)}% do limite Simples`,
 acao: 'Monitore mensalmente'
 };
 }

 return { 
 tipo: 'ok' as const, pct: percentual, restante, sublimiteAtingido: false,
 mensagem: '✅ Dentro do limite do Simples Nacional', acao: '' 
 };
}
