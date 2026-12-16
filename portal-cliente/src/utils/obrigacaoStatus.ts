export type StatusHistoricoObrigacao = 'pago' | 'concluido' | 'vencido' | 'em_aberto';

export function obrigacaoFoiFinalizada(obrigacao: any) {
  return Boolean(
    obrigacao?.pagoPeloCliente ||
    obrigacao?.status === 'pago' ||
    obrigacao?.status === 'concluido'
  );
}

export function statusHistoricoObrigacao(obrigacao: any): StatusHistoricoObrigacao {
  if (obrigacao?.pagoPeloCliente || obrigacao?.status === 'pago') return 'pago';
  if (obrigacao?.status === 'concluido') return 'concluido';
  if (!obrigacao?.dataVencimento) return 'em_aberto';

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const vencimento = new Date(`${obrigacao.dataVencimento}T00:00:00`);
  return vencimento < hoje ? 'vencido' : 'em_aberto';
}
