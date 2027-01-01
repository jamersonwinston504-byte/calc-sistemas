import type { AnexoObrigacao, Obrigacao } from '../types';

export const ROTULOS_ANEXO_PADRAO = [
  'Guia de pagamento',
  'Declaração',
  'Recibo',
  'Recibos da folha',
  'Resumo',
  'Extrato',
  'Certidão',
  'Documento',
] as const;

function normalizar(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ClassificacaoAnexo {
  rotulo: string;
  tipoDocumento: 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
  prioridadePrincipal: number; // maior = prioridade para ser o arquivo principal (linkDocumento)
}

/**
 * Detecta automaticamente o papel de um anexo (Guia de pagamento, Declaração, Recibo, Resumo, Extrato, Certidão...)
 * a partir do nome do arquivo e (opcionalmente) do texto extraído do PDF.
 */
export function detectarRotuloAnexo(nomeArquivo: string, textoPdf = ''): ClassificacaoAnexo {
  const nome = normalizar(nomeArquivo);
  const texto = normalizar(textoPdf.slice(0, 2500));

  // 1) PGDAS-D / Simples Nacional (checar Declaração e Recibo antes de DAS, pois ambos citam "Documento de Arrecadação do Simples Nacional")
  if (
    /pgdas-?d[\s_-]*declaracao/i.test(nome) ||
    /programa\s+gerador\s+do\s+documento\s+de\s+arrecadacao.*declaratorio/i.test(texto)
  ) {
    return { rotulo: 'Declaração', tipoDocumento: 'declaracao', prioridadePrincipal: 40 };
  }
  if (
    /pgdas-?d[\s_-]*recibo/i.test(nome) ||
    /recibo\s+de\s+entrega\s+da\s+(apuracao|declaracao)\s+no\s+pgdas/i.test(texto)
  ) {
    return { rotulo: 'Recibo', tipoDocumento: 'recibo', prioridadePrincipal: 50 };
  }
  if (
    /pgdas-?d[\s_-]*das\b/i.test(nome) ||
    /documento\s+de\s+arrecadacao\s+do\s+simples\s+nacional/i.test(texto)
  ) {
    return { rotulo: 'Guia de pagamento', tipoDocumento: 'guia', prioridadePrincipal: 100 };
  }

  // 2) Folha de Pagamento (Resumo, Extrato, Recibos / Holerites)
  if (/resumo\s+da\s+folha/i.test(texto) || /\bresumo\b/i.test(nome)) {
    return { rotulo: 'Resumo', tipoDocumento: 'folha', prioridadePrincipal: 65 };
  }
  if (/extrato\s+mensal/i.test(texto) || /\bextrato\b/i.test(nome)) {
    return { rotulo: 'Extrato', tipoDocumento: 'folha', prioridadePrincipal: 55 };
  }
  if (
    /declaro\s+ter\s+recebido\s+a\s+importancia\s+liquida/i.test(texto) ||
    /recibo\s+de\s+pagamento\s+de\s+salario/i.test(texto) ||
    /holerite|contracheque|recibos?\b/i.test(nome)
  ) {
    const isFolha =
      /folha\s+mensal|salario\s+base|total\s+de\s+vencimentos|pro-?labore|fgts\s+do\s+mes/i.test(texto) ||
      /holerite|contracheque|folha|recibos/i.test(nome);
    return {
      rotulo: isFolha ? 'Recibos da folha' : 'Recibo',
      tipoDocumento: isFolha ? 'folha' : 'recibo',
      prioridadePrincipal: isFolha ? 75 : 50,
    };
  }

  // 3) Outras guias de pagamento (DARF, FGTS, ISS, ICMS, GNRE, DARE, Guia)
  if (
    /\b(das|darf|fgts|gfd|grf|gnre|dare|dam|guia|boleto)\b/i.test(nome) ||
    /documento\s+de\s+arrecadacao|guia\s+do\s+fgts|guia\s+de\s+recolhimento|valor\s+total\s+do\s+documento/i.test(texto)
  ) {
    return { rotulo: 'Guia de pagamento', tipoDocumento: 'guia', prioridadePrincipal: 100 };
  }

  // 4) Certidões
  if (/\b(certidao|cnd|crf)\b/i.test(nome) || /certidao\s+(negativa|positiva)|certificado\s+de\s+regularidade/i.test(texto)) {
    return { rotulo: 'Certidão', tipoDocumento: 'outros', prioridadePrincipal: 80 };
  }

  // 5) Declarações e Recibos genéricos
  if (/declaracao|dctf|defis|dasn/i.test(nome) || /declaracao\s+de\s+debitos|dctfweb|defis/i.test(texto)) {
    return { rotulo: 'Declaração', tipoDocumento: 'declaracao', prioridadePrincipal: 45 };
  }
  if (/recibo|protocolo/i.test(nome) || /recibo\s+de\s+entrega/i.test(texto)) {
    return { rotulo: 'Recibo', tipoDocumento: 'recibo', prioridadePrincipal: 50 };
  }
  if (/folha|pro-?labore|ferias|rescisao/i.test(nome) || /folha\s+de\s+pagamento|folha\s+mensal/i.test(texto)) {
    return { rotulo: 'Folha de pagamento', tipoDocumento: 'folha', prioridadePrincipal: 70 };
  }

  return { rotulo: 'Documento', tipoDocumento: 'outros', prioridadePrincipal: 30 };
}

/**
 * Garante compatibilidade retroativa: retorna a lista de anexos da obrigação
 * ou sintetiza o documento principal a partir de linkDocumento para registros antigos.
 */
export function obterAnexosObrigacao(
  obrigacao?: Pick<Obrigacao, 'linkDocumento' | 'anexos' | 'tipoDocumento' | 'concluidoEm' | 'concluidoPor'> | null,
): AnexoObrigacao[] {
  if (!obrigacao) return [];
  const lista = Array.isArray(obrigacao.anexos) ? obrigacao.anexos.filter(a => Boolean(a?.url)) : [];
  if (lista.length > 0) {
    // Se houver linkDocumento não presente na lista (ex: envio legado + anexo novo), coloca no topo
    if (obrigacao.linkDocumento && !lista.some(a => a.url === obrigacao.linkDocumento)) {
      const rotuloLegado =
        obrigacao.tipoDocumento === 'guia'
          ? 'Guia de pagamento'
          : obrigacao.tipoDocumento === 'folha'
            ? 'Folha de pagamento'
            : obrigacao.tipoDocumento === 'declaracao'
              ? 'Declaração'
              : obrigacao.tipoDocumento === 'recibo'
                ? 'Recibo'
                : 'Documento principal';
      return [
        {
          id: 'principal-legado',
          nome: `${rotuloLegado}.pdf`,
          rotulo: rotuloLegado,
          url: obrigacao.linkDocumento,
          tipoDocumento: obrigacao.tipoDocumento,
          principal: true,
          dataUpload: obrigacao.concluidoEm || new Date().toISOString(),
          autor: obrigacao.concluidoPor,
        },
        ...lista,
      ];
    }
    return lista;
  }

  if (obrigacao.linkDocumento) {
    const rotuloLegado =
      obrigacao.tipoDocumento === 'guia'
        ? 'Guia de pagamento'
        : obrigacao.tipoDocumento === 'folha'
          ? 'Folha de pagamento'
          : obrigacao.tipoDocumento === 'declaracao'
            ? 'Declaração'
            : obrigacao.tipoDocumento === 'recibo'
              ? 'Recibo'
              : 'Documento';
    return [
      {
        id: 'principal-legado',
        nome: `${rotuloLegado}.pdf`,
        rotulo: rotuloLegado,
        url: obrigacao.linkDocumento,
        tipoDocumento: obrigacao.tipoDocumento,
        principal: true,
        dataUpload: obrigacao.concluidoEm || new Date().toISOString(),
        autor: obrigacao.concluidoPor,
      },
    ];
  }

  return [];
}

/**
 * Ordena anexos garantindo que o arquivo principal fique primeiro e marcado como `principal: true`.
 */
export function normalizarListaAnexos(anexos: AnexoObrigacao[]): AnexoObrigacao[] {
  if (anexos.length === 0) return [];
  const indicePrincipal = anexos.findIndex(a => a.principal);
  const idx = indicePrincipal >= 0 ? indicePrincipal : 0;
  return anexos.map((anexo, i) => ({
    ...anexo,
    principal: i === idx,
  }));
}
