// ============================================================
// MÓDULO: UTILS - Funções Utilitárias Compartilhadas
// ============================================================

export const maskCNPJ = (value: string) => {
  const digits = value.replace(/\D/g, '');
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
    .slice(0, 18);
};

export const maskPhone = (value: string) => {
  const digits = value.replace(/\D/g, '');
  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2')
      .slice(0, 14);
  }
  return digits
    .replace(/^(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
    .slice(0, 15);
};

export const maskCEP = (value: string) => {
  const digits = value.replace(/\D/g, '');
  return digits
    .replace(/^(\d{5})(\d)/, '$1-$2')
    .slice(0, 9);
};

export const maskCPF = (value: string) => {
  const digits = value.replace(/\D/g, '');
  return digits
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2')
    .slice(0, 14);
};

export const parseCurrency = (value: string) => {
  return parseFloat(value.replace(/\D/g, '')) / 100 || 0;
};

export const formatCurrency = (value: number) => {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

export const formatNumber = (value: number) => {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const formatPct = (value: number | undefined | null) => {
  if (value === undefined || value === null || isNaN(value)) return '0,00%';
  return (value * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
};

export const handleCurrencyInputChange = (value: string, setter: (v: string) => void) => {
  const amount = parseCurrency(value);
  setter(formatCurrency(amount));
};

export const parseSignedCurrency = (value: string) => {
  const isNegative = value.includes('-');
  const amount = parseFloat(value.replace(/\D/g, '')) / 100 || 0;
  return isNegative ? -amount : amount;
};

export const formatSignedCurrency = (value: number) => {
  const formatted = Math.abs(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return value < 0 ? `- ${formatted}` : formatted;
};

export const handleSignedCurrencyInputChange = (value: string, setter: (v: string) => void) => {
  const isNegative = value.charAt(0) === '-';
  const amount = parseCurrency(value);
  if (amount === 0) {
    setter(isNegative ? '-' : '');
    return;
  }
  const finalAmount = isNegative ? -amount : amount;
  setter(formatSignedCurrency(finalAmount));
};

// Função unificada baseada no script oficial da RFB
export function calcularIRRF2026Mensal(baseCalculada: number, rendaBruta: number) {
  let impostoProgressivo = 0;

  // Tabela Auxiliar de Cálculo Mensal (Faixas Oficiais IRRF 2026 - Novo Limite R$ 2.428,80)
  if (baseCalculada <= 2428.80) {
    impostoProgressivo = 0;
  } else if (baseCalculada <= 2826.65) {
    impostoProgressivo = (baseCalculada * 0.075) - 182.16;
  } else if (baseCalculada <= 3751.05) {
    impostoProgressivo = (baseCalculada * 0.15) - 394.16;
  } else if (baseCalculada <= 4664.68) {
    impostoProgressivo = (baseCalculada * 0.225) - 675.49;
  } else {
    impostoProgressivo = (baseCalculada * 0.275) - 908.73;
  }

  if (impostoProgressivo < 0) impostoProgressivo = 0;

  // Aplicação da Transição / Redutor Lei 15.270/2026 Mensal
  let reducaoMensal = 0;
  if (rendaBruta <= 5000.00) {
    return 0; // Nova isenção de R$ 5 mil cravada
  } else if (rendaBruta <= 7350.00) {
    const fracaoTransicao = (7350 - rendaBruta) / 2350;
    reducaoMensal = 312.8981 * fracaoTransicao;
  }

  const impostoFinalDevido = impostoProgressivo - reducaoMensal;
  return Math.max(0, impostoFinalDevido);
};
