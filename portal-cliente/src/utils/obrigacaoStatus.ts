export type StatusHistoricoObrigacao = 'pago' | 'concluido' | 'vencido' | 'em_aberto';

export function isObrigacaoSemPagamento(obrigacao: any): boolean {
  const tipoDocumento = (obrigacao?.tipoDocumento || '').toLowerCase();
  const tipoObrigacao = (obrigacao?.tipoObrigacao || '').toLowerCase();
  const titulo = (obrigacao?.titulo || '').toLowerCase();

  return (
    ['declaracao', 'recibo', 'folha', 'certidao'].includes(tipoDocumento) ||
    tipoObrigacao === 'entrega' ||
    tipoObrigacao === 'certidão' ||
    tipoObrigacao === 'certidao' ||
    obrigacao?.geraGuiaPagamento === false ||
    titulo.includes('declara') ||
    titulo.includes('certidao') ||
    titulo.includes('certidão') ||
    titulo.includes('recibo') ||
    /\bcnd\b|\bcrf\b/.test(titulo)
  );
}

export function labelDocumentoSemPagamento(obrigacao: any): string {
  const tipoDocumento = (obrigacao?.tipoDocumento || '').toLowerCase();
  const titulo = (obrigacao?.titulo || '').toLowerCase();

  if (
    tipoDocumento === 'certidao' ||
    titulo.includes('certidao') ||
    titulo.includes('certidão') ||
    /\bcnd\b|\bcrf\b/.test(titulo)
  ) {
    return 'Certidão disponível';
  }
  if (tipoDocumento === 'recibo' || titulo.includes('recibo')) {
    return 'Recibo disponível';
  }
  if (tipoDocumento === 'declaracao' || titulo.includes('declara')) {
    return 'Declaração disponível';
  }
  return 'Documento disponível';
}

export function getDataCienciaCliente(obrigacao: any): string | null {
  if (obrigacao?.lidoEm) return String(obrigacao.lidoEm);

  if (Array.isArray(obrigacao?.historico)) {
    const evento = [...obrigacao.historico]
      .reverse()
      .find((item: any) =>
        item?.tipo === 'ciencia_portal' ||
        (typeof item?.texto === 'string' && item.texto.toLowerCase().includes('visualizado pelo cliente'))
      );
    if (evento?.data) return String(evento.data);
  }

  if (isObrigacaoSemPagamento(obrigacao) && obrigacao?.pagoPeloCliente) {
    return obrigacao?.dataPagamentoCliente ? String(obrigacao.dataPagamentoCliente) : 'confirmado';
  }

  return null;
}

export function obrigacaoFoiFinalizada(obrigacao: any) {
  return Boolean(
    obrigacao?.pagoPeloCliente ||
    obrigacao?.status === 'pago' ||
    obrigacao?.status === 'concluido'
  );
}

export function statusHistoricoObrigacao(obrigacao: any): StatusHistoricoObrigacao {
  const semPagamento = isObrigacaoSemPagamento(obrigacao);
  if (semPagamento) {
    if (obrigacao?.status === 'concluido' || obrigacao?.pagoPeloCliente || getDataCienciaCliente(obrigacao)) {
      return 'concluido';
    }
  } else {
    if (obrigacao?.pagoPeloCliente || obrigacao?.status === 'pago') return 'pago';
    if (obrigacao?.status === 'concluido') return 'concluido';
  }

  if (!obrigacao?.dataVencimento) return 'em_aberto';

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const vencimento = new Date(`${obrigacao.dataVencimento}T00:00:00`);
  return vencimento < hoje ? 'vencido' : 'em_aberto';
}
