const MESES_LONGOS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function formatTituloObrigacao(titulo?: string): string {
  if (!titulo) return '-';
  return titulo.replace(/\bDAS\b/gi, 'PGDAS-D');
}

export function formatCompetenciaBR(valor?: string): string {
  if (!valor) return '-';

  const anoMes = valor.match(/^(\d{4})-(\d{1,2})$/);
  if (anoMes) {
    const mes = Number(anoMes[2]);
    return mes >= 1 && mes <= 12 ? `${MESES_LONGOS[mes - 1]}/${anoMes[1]}` : valor;
  }

  const mesAno = valor.match(/^(\d{1,2})\/(\d{4})$/);
  if (mesAno) {
    const mes = Number(mesAno[1]);
    return mes >= 1 && mes <= 12 ? `${MESES_LONGOS[mes - 1]}/${mesAno[2]}` : valor;
  }

  return valor;
}

export function formatDataBR(valor?: string): string {
  if (!valor) return '-';
  const partes = valor.slice(0, 10).split('-');
  if (partes.length !== 3) return valor;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function formatCep(valor?: string): string | null {
  if (!valor) return null;
  const numeros = valor.replace(/\D/g, '');
  if (numeros.length !== 8) return null;
  return `${numeros.slice(0, 5)}-${numeros.slice(5)}`;
}
