import type { Obrigacao } from '../types';

export type ModoFiltroPeriodoObrigacao = 'vencimento' | 'competencia';

const STORAGE_KEY = 'calc_obrigacoes_modo_periodo';

export function lerModoFiltroPeriodoObrigacao(): ModoFiltroPeriodoObrigacao {
  try {
    const salvo = window.localStorage.getItem(STORAGE_KEY);
    return salvo === 'competencia' ? 'competencia' : 'vencimento';
  } catch {
    return 'vencimento';
  }
}

export function salvarModoFiltroPeriodoObrigacao(modo: ModoFiltroPeriodoObrigacao): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, modo);
  } catch {
    // Ignora caso localStorage esteja indisponível.
  }
}

/**
 * Normaliza a competência de uma obrigação para o formato YYYY-MM.
 * Aceita mesCompetencia ("2026-12"), competencia ("12/2026" ou "2026-12") e
 * usa o mês de dataVencimento apenas como fallback quando não há competência preenchida.
 */
export function obterCompetenciaIsoObrigacao(
  obrigacao: Pick<Obrigacao, 'mesCompetencia' | 'competencia' | 'dataVencimento'>,
): string {
  const bruto = (obrigacao.mesCompetencia || obrigacao.competencia || '').trim();
  if (bruto) {
    const isoMatch = bruto.match(/^(\d{4})-(\d{2})/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;

    const brMatch = bruto.match(/^(\d{2})\/(\d{4})$/);
    if (brMatch) return `${brMatch[2]}-${brMatch[1]}`;
  }

  return (obrigacao.dataVencimento || '').slice(0, 7);
}

export function obterMesReferenciaObrigacao(
  obrigacao: Pick<Obrigacao, 'mesCompetencia' | 'competencia' | 'dataVencimento'>,
  modo: ModoFiltroPeriodoObrigacao,
): string {
  if (modo === 'competencia') {
    return obterCompetenciaIsoObrigacao(obrigacao);
  }
  return (obrigacao.dataVencimento || '').slice(0, 7);
}

export function obrigacaoPertenceAoMes(
  obrigacao: Pick<Obrigacao, 'mesCompetencia' | 'competencia' | 'dataVencimento'>,
  mesIso: string,
  modo: ModoFiltroPeriodoObrigacao,
): boolean {
  if (!mesIso) return true;
  return obterMesReferenciaObrigacao(obrigacao, modo) === mesIso;
}

export function obrigacaoPertenceAoAno(
  obrigacao: Pick<Obrigacao, 'mesCompetencia' | 'competencia' | 'dataVencimento'>,
  ano: number,
  modo: ModoFiltroPeriodoObrigacao,
): boolean {
  const prefixo = `${ano}-`;
  return obterMesReferenciaObrigacao(obrigacao, modo).startsWith(prefixo);
}
