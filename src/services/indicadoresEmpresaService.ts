import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type {
  IndicadorEmpresaMensal,
  LancamentoDreItem,
  SerieMensalIndicador,
  TributoReceitaItem,
} from '../types';
import {
  calcularTotaisLancamentosDre,
  extrairIndicadoresDeArquivos,
  type ExtracaoIndicadorParcial,
} from './indicadoresEmpresaParser';

export function gerarDocIdIndicador(clienteId: string, competencia: string): string {
  return `${clienteId}_${competencia}`;
}

function mesclarHistoricoMensal(
  atual: SerieMensalIndicador[] | undefined,
  novo: SerieMensalIndicador[] | undefined,
): SerieMensalIndicador[] | undefined {
  if (!atual?.length && !novo?.length) return undefined;
  const mapa = new Map<string, SerieMensalIndicador>();

  for (const item of atual || []) {
    mapa.set(item.competencia, { ...item });
  }
  for (const item of novo || []) {
    const existente = mapa.get(item.competencia);
    mapa.set(item.competencia, {
      competencia: item.competencia,
      faturamento: item.faturamento ?? existente?.faturamento ?? 0,
      ...(item.folha !== undefined
        ? { folha: item.folha }
        : existente?.folha !== undefined
          ? { folha: existente.folha }
          : {}),
    });
  }

  return Array.from(mapa.values())
    .sort((a, b) => a.competencia.localeCompare(b.competencia))
    .slice(-18);
}

function mesclarTributoAvulso(
  atuais: TributoReceitaItem[] | undefined,
  avulso: TributoReceitaItem,
): { itens: TributoReceitaItem[]; total: number } {
  const lista = [...(atuais || [])];
  const idx = lista.findIndex(item => item.nome.toLowerCase() === avulso.nome.toLowerCase());
  if (idx >= 0) {
    lista[idx] = { nome: lista[idx].nome, valor: avulso.valor };
  } else {
    lista.push(avulso);
  }
  lista.sort((a, b) => b.valor - a.valor);
  const total = Math.round(lista.reduce((acc, item) => acc + item.valor, 0) * 100) / 100;
  return { itens: lista, total };
}

function mesclarLancamentosDre(
  atuais: LancamentoDreItem[] | undefined,
  novos: LancamentoDreItem[] | undefined,
): LancamentoDreItem[] {
  const lista = [...(atuais || [])];
  for (const novo of novos || []) {
    const idx = lista.findIndex(
      item =>
        (novo.chaveNota && item.chaveNota && item.chaveNota === novo.chaveNota) ||
        item.id === novo.id,
    );
    if (idx >= 0) {
      // Preserva reclassificação ou ajuste manual feito pelo contador
      if (lista[idx].editadoManualmente) continue;
      lista[idx] = { ...lista[idx], ...novo };
    } else {
      lista.push(novo);
    }
  }
  return lista.sort((a, b) => b.valor - a.valor);
}

function limparUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const limpo: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      limpo[k] = v;
    }
  }
  return limpo;
}

function limparLancamento(item: LancamentoDreItem): LancamentoDreItem {
  return limparUndefined(item as unknown as Record<string, unknown>) as unknown as LancamentoDreItem;
}

export async function aplicarExtracoesIndicadores(params: {
  userId: string;
  clienteId: string;
  extracoes: ExtracaoIndicadorParcial[];
  regimeTributario?: string;
}): Promise<{ competenciasAtualizadas: string[]; fontes: string[] }> {
  const { userId, clienteId, extracoes, regimeTributario } = params;
  if (!userId || !clienteId || extracoes.length === 0) {
    return { competenciasAtualizadas: [], fontes: [] };
  }

  const porCompetencia = new Map<string, ExtracaoIndicadorParcial[]>();
  for (const ext of extracoes) {
    if (!ext.competencia) continue;
    const lista = porCompetencia.get(ext.competencia) || [];
    lista.push(ext);
    porCompetencia.set(ext.competencia, lista);
  }

  const competenciasAtualizadas: string[] = [];
  const fontesSet = new Set<string>();

  for (const [competencia, lista] of porCompetencia.entries()) {
    const docId = gerarDocIdIndicador(clienteId, competencia);
    const ref = doc(db, 'indicadores_empresa', docId);
    const snap = await getDoc(ref);
    const existente = snap.exists() ? (snap.data() as Partial<IndicadorEmpresaMensal>) : {};

    const merged: Partial<IndicadorEmpresaMensal> = {
      ...existente,
      userId,
      clienteId,
      competencia,
    };

    if (!merged.regimeTributario && regimeTributario) {
      merged.regimeTributario = regimeTributario;
    }

    const fontes = new Set<string>(Array.isArray(existente.fontesAtualizacao) ? existente.fontesAtualizacao : []);
    let lancamentosAtualizados = false;

    for (const ext of lista) {
      fontes.add(ext.fonte);
      fontesSet.add(ext.fonte);

      if (ext.regimeTributario) merged.regimeTributario = ext.regimeTributario;
      if (ext.faturamentoBruto !== undefined) merged.faturamentoBruto = ext.faturamentoBruto;
      if (ext.rba !== undefined) merged.rba = ext.rba;
      if (ext.rbaa !== undefined) merged.rbaa = ext.rbaa;
      if (ext.rbt12 !== undefined) merged.rbt12 = ext.rbt12;
      if (ext.limiteSimples !== undefined) merged.limiteSimples = ext.limiteSimples;
      if (ext.sublimiteSimples !== undefined) merged.sublimiteSimples = ext.sublimiteSimples;
      if (ext.fatorR !== undefined) merged.fatorR = ext.fatorR;
      if (ext.anexoSimples !== undefined) merged.anexoSimples = ext.anexoSimples;
      if (ext.folha12m !== undefined) merged.folha12m = ext.folha12m;

      if (ext.impostosReceitaItens && ext.impostosReceitaItens.length > 0) {
        merged.impostosReceitaItens = ext.impostosReceitaItens;
      }
      if (ext.impostosReceitaTotal !== undefined) {
        merged.impostosReceitaTotal = ext.impostosReceitaTotal;
      }
      if (ext.tributoReceitaAvulso) {
        const { itens, total } = mesclarTributoAvulso(merged.impostosReceitaItens, ext.tributoReceitaAvulso);
        merged.impostosReceitaItens = itens;
        merged.impostosReceitaTotal = total;
      }

      if (ext.folhaBruta !== undefined) merged.folhaBruta = ext.folhaBruta;
      if (ext.folhaLiquida !== undefined) merged.folhaLiquida = ext.folhaLiquida;
      if (ext.proLabore !== undefined) merged.proLabore = ext.proLabore;
      if (ext.salarios !== undefined) merged.salarios = ext.salarios;
      if (ext.inssFolha !== undefined) merged.inssFolha = ext.inssFolha;
      if (ext.fgtsFolha !== undefined) merged.fgtsFolha = ext.fgtsFolha;
      if (ext.irrfFolha !== undefined) merged.irrfFolha = ext.irrfFolha;
      if (ext.qtdEmpregados !== undefined) merged.qtdEmpregados = ext.qtdEmpregados;
      if (ext.qtdSocios !== undefined) merged.qtdSocios = ext.qtdSocios;

      if (ext.nfseQuantidade !== undefined) merged.nfseQuantidade = ext.nfseQuantidade;
      if (ext.nfseValor !== undefined) merged.nfseValor = ext.nfseValor;
      if (ext.nfeQuantidade !== undefined) merged.nfeQuantidade = ext.nfeQuantidade;
      if (ext.nfeValor !== undefined) merged.nfeValor = ext.nfeValor;

      if (ext.nfeEntradaQuantidade !== undefined) merged.nfeEntradaQuantidade = ext.nfeEntradaQuantidade;
      if (ext.nfeEntradaValor !== undefined) merged.nfeEntradaValor = ext.nfeEntradaValor;
      if (ext.nfseEntradaQuantidade !== undefined) merged.nfseEntradaQuantidade = ext.nfseEntradaQuantidade;
      if (ext.nfseEntradaValor !== undefined) merged.nfseEntradaValor = ext.nfseEntradaValor;

      if (ext.lancamentosDre && ext.lancamentosDre.length > 0) {
        merged.lancamentosDre = mesclarLancamentosDre(merged.lancamentosDre, ext.lancamentosDre).map(limparLancamento);
        lancamentosAtualizados = true;
      }

      if (ext.historicoMensal && ext.historicoMensal.length > 0) {
        merged.historicoMensal = mesclarHistoricoMensal(merged.historicoMensal, ext.historicoMensal);
      }
    }

    if (lancamentosAtualizados && merged.lancamentosDre) {
      const totaisDre = calcularTotaisLancamentosDre(merged.lancamentosDre);
      merged.custosDiretosTotal = totaisDre.custosDiretosTotal;
      merged.despesasOperacionaisTotal = totaisDre.despesasOperacionaisTotal;
      merged.outrasReceitasTotal = totaisDre.outrasReceitasTotal;
      merged.outrasDeducoesTotal = totaisDre.outrasDeducoesTotal;
    }

    if (merged.faturamentoBruto === undefined) {
      const somaNotas = (merged.nfseValor || 0) + (merged.nfeValor || 0);
      if (somaNotas > 0) {
        merged.faturamentoBruto = Math.round(somaNotas * 100) / 100;
      }
    }

    if (merged.faturamentoBruto !== undefined || merged.folhaBruta !== undefined) {
      const pontoAtual: SerieMensalIndicador = {
        competencia,
        faturamento: merged.faturamentoBruto ?? 0,
        ...(merged.folhaBruta !== undefined ? { folha: merged.folhaBruta } : {}),
      };
      merged.historicoMensal = mesclarHistoricoMensal(merged.historicoMensal, [pontoAtual]);
    }

    merged.fontesAtualizacao = Array.from(fontes);

    const payload = limparUndefined({
      ...merged,
      updatedAt: serverTimestamp(),
      ...(snap.exists() ? {} : { createdAt: serverTimestamp() }),
    });

    await setDoc(ref, payload, { merge: true });
    competenciasAtualizadas.push(competencia);
  }

  return {
    competenciasAtualizadas,
    fontes: Array.from(fontesSet),
  };
}

export async function processarArquivosParaIndicadores(params: {
  userId: string;
  clienteId: string;
  files: File[];
  competenciaFallback?: string;
  regimeTributario?: string;
  cnpjEmpresa?: string | null;
  lancarErro?: boolean;
}): Promise<{ competenciasAtualizadas: string[]; fontes: string[] }> {
  try {
    const extracoes = await extrairIndicadoresDeArquivos(params.files, {
      competenciaFallback: params.competenciaFallback,
      cnpjEmpresa: params.cnpjEmpresa,
    });
    if (extracoes.length === 0) {
      return { competenciasAtualizadas: [], fontes: [] };
    }
    return await aplicarExtracoesIndicadores({
      userId: params.userId,
      clienteId: params.clienteId,
      extracoes,
      regimeTributario: params.regimeTributario,
    });
  } catch (err) {
    console.warn('[indicadores] Não foi possível atualizar indicadores automaticamente:', err);
    if (params.lancarErro) throw err;
    return { competenciasAtualizadas: [], fontes: [] };
  }
}

export async function salvarIndicadorManual(params: {
  userId: string;
  clienteId: string;
  competencia: string;
  dados: Partial<Omit<IndicadorEmpresaMensal, 'id' | 'userId' | 'clienteId' | 'competencia'>>;
}): Promise<void> {
  const { userId, clienteId, competencia, dados } = params;
  const docId = gerarDocIdIndicador(clienteId, competencia);
  const ref = doc(db, 'indicadores_empresa', docId);
  const snap = await getDoc(ref);
  const existente = snap.exists() ? (snap.data() as Partial<IndicadorEmpresaMensal>) : {};

  const fontes = new Set<string>(Array.isArray(existente.fontesAtualizacao) ? existente.fontesAtualizacao : []);
  fontes.add('Ajuste manual');

  const payload = limparUndefined({
    ...dados,
    userId,
    clienteId,
    competencia,
    fontesAtualizacao: Array.from(fontes),
    updatedAt: serverTimestamp(),
    ...(snap.exists() ? {} : { createdAt: serverTimestamp() }),
  });

  await setDoc(ref, payload, { merge: true });
}

/**
 * Salva a lista conciliada de lançamentos da Mini DRE e recalcula os totais de Custos, Despesas, Outras Receitas e Deduções.
 */
export async function salvarLancamentosDre(params: {
  userId: string;
  clienteId: string;
  competencia: string;
  lancamentos: LancamentoDreItem[];
  regimeTributario?: string;
}): Promise<void> {
  const { userId, clienteId, competencia, lancamentos, regimeTributario } = params;
  const docId = gerarDocIdIndicador(clienteId, competencia);
  const ref = doc(db, 'indicadores_empresa', docId);
  const snap = await getDoc(ref);
  const existente = snap.exists() ? (snap.data() as Partial<IndicadorEmpresaMensal>) : {};

  const limpos = lancamentos.map(limparLancamento).sort((a, b) => b.valor - a.valor);
  const totais = calcularTotaisLancamentosDre(limpos);
  const fontes = new Set<string>(Array.isArray(existente.fontesAtualizacao) ? existente.fontesAtualizacao : []);
  fontes.add('Conciliação Mini DRE');

  const payload = limparUndefined({
    userId,
    clienteId,
    competencia,
    ...(existente.regimeTributario || regimeTributario
      ? { regimeTributario: existente.regimeTributario || regimeTributario }
      : {}),
    lancamentosDre: limpos,
    custosDiretosTotal: totais.custosDiretosTotal,
    despesasOperacionaisTotal: totais.despesasOperacionaisTotal,
    outrasReceitasTotal: totais.outrasReceitasTotal,
    outrasDeducoesTotal: totais.outrasDeducoesTotal,
    fontesAtualizacao: Array.from(fontes),
    updatedAt: serverTimestamp(),
    ...(snap.exists() ? {} : { createdAt: serverTimestamp() }),
  });

  await setDoc(ref, payload, { merge: true });
}
