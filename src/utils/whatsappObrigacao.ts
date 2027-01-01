import type { AnexoObrigacao, Cliente } from '../types';

export interface DadosMensagemWhatsAppObrigacao {
  clienteNome: string;
  clienteTelefone?: string;
  tituloObrigacao: string;
  competencia?: string;
  dataVencimento?: string;
  valorTotal: number;
  valorPrincipal?: number;
  valorMulta?: number;
  valorJuros?: number;
  anexos?: Pick<AnexoObrigacao, 'rotulo' | 'nome'>[];
  infoAdicional?: string;
  nomeEscritorio?: string;
  portalUrl?: string;
  ehAtualizacao?: boolean;
}

const PORTAL_CLIENTE_URL_PADRAO = 'https://clientes.calcsistemas.com.br';

function formatarMoedaBrl(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarDataBrl(dataIso?: string): string {
  if (!dataIso) return '';
  const match = dataIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return dataIso;
}

function formatarCompetenciaBrl(comp?: string): string {
  if (!comp) return '';
  const match = comp.match(/^(\d{4})-(\d{2})/);
  if (match) return `${match[2]}/${match[1]}`;
  return comp;
}

function formatarListaPortugues(itens: string[]): string {
  const unicos = Array.from(new Set(itens.map(i => i.trim()).filter(Boolean)));
  if (unicos.length === 0) return '';
  if (unicos.length === 1) return unicos[0];
  if (unicos.length === 2) return `${unicos[0]} e ${unicos[1]}`;
  return `${unicos.slice(0, -1).join(', ')} e ${unicos[unicos.length - 1]}`;
}

/**
 * Define se a obrigação anexada ao portal possui valor a pagar e deve gerar o resumo de WhatsApp.
 */
export function obrigacaoTemValorAPagar(params: {
  exibirPortalCliente?: boolean;
  semMovimento?: boolean;
  valorTotal?: number | null;
  tipoDocumento?: string;
}): boolean {
  if (params.exibirPortalCliente === false) return false;
  if (params.semMovimento) return false;
  const valor = Number(params.valorTotal || 0);
  if (!Number.isFinite(valor) || valor <= 0) return false;
  const tipo = (params.tipoDocumento || '').toLowerCase();
  if (['declaracao', 'recibo', 'certidao'].includes(tipo)) return false;
  return true;
}

/**
 * Normaliza telefone brasileiro para formato aceito pelo link https://wa.me/
 */
export function formatarTelefoneWhatsApp(telefone?: string | null): string {
  if (!telefone) return '';
  let digits = telefone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length >= 10 && digits.length <= 11) {
    digits = `55${digits}`;
  }
  return digits.length >= 12 ? digits : '';
}

export function obterNomeCurtoCliente(cliente?: Pick<Cliente, 'nome_empresa'> | null, fallback = ''): string {
  const bruto = (cliente?.nome_empresa || fallback || '').trim();
  if (!bruto) return 'Cliente';
  return bruto.replace(/^\d+\s*[-–]\s*/, '').trim();
}

/**
 * Gera mensagem pronta, clara e profissional para envio ao cliente via WhatsApp
 * quando uma obrigação com valor a pagar é disponibilizada no Portal do Cliente.
 */
export function gerarMensagemWhatsAppObrigacao(dados: DadosMensagemWhatsAppObrigacao): string {
  const nomeCliente = dados.clienteNome.replace(/^\d+\s*[-–]\s*/, '').trim() || 'Cliente';
  const compFmt = formatarCompetenciaBrl(dados.competencia);
  const vencFmt = formatarDataBrl(dados.dataVencimento);
  const valorFmt = formatarMoedaBrl(dados.valorTotal);
  const temAcrescimo = (dados.valorMulta || 0) > 0 || (dados.valorJuros || 0) > 0;
  const rotulosAnexos = (dados.anexos || []).map(a => a.rotulo || a.nome).filter(Boolean);
  const resumoAnexos = formatarListaPortugues(rotulosAnexos);
  const portalUrl = dados.portalUrl || PORTAL_CLIENTE_URL_PADRAO;
  const escritorio = (dados.nomeEscritorio || '').trim();

  const linhas: string[] = [
    `Olá, *${nomeCliente}*!`,
    '',
    dados.ehAtualizacao
      ? `Informamos que a guia atualizada referente a *${dados.tituloObrigacao}* já está disponível no Portal do Cliente.`
      : `Informamos que a obrigação *${dados.tituloObrigacao}* já está disponível no Portal do Cliente.`,
    '',
  ];

  if (compFmt) linhas.push(`• *Competência:* ${compFmt}`);
  if (vencFmt) linhas.push(`• *Vencimento:* ${vencFmt}`);
  linhas.push(`• *Valor a pagar:* ${valorFmt}`);

  if (temAcrescimo) {
    const principal =
      dados.valorPrincipal ??
      Math.max(0, dados.valorTotal - (dados.valorMulta || 0) - (dados.valorJuros || 0));
    const partes: string[] = [`Principal ${formatarMoedaBrl(principal)}`];
    if ((dados.valorMulta || 0) > 0) partes.push(`Multa ${formatarMoedaBrl(dados.valorMulta || 0)}`);
    if ((dados.valorJuros || 0) > 0) partes.push(`Juros ${formatarMoedaBrl(dados.valorJuros || 0)}`);
    linhas.push(`  _(${partes.join(' · ')})_`);
  }

  if (resumoAnexos) {
    linhas.push(`• *Documentos disponíveis:* ${resumoAnexos}`);
  }

  if (dados.infoAdicional?.trim()) {
    linhas.push('');
    linhas.push(`*Observação:* ${dados.infoAdicional.trim()}`);
  }

  linhas.push('');
  linhas.push('Acesse o portal para visualizar e baixar os arquivos:');
  linhas.push(portalUrl);

  if (escritorio) {
    linhas.push('');
    linhas.push('Atenciosamente,');
    linhas.push(`*${escritorio}*`);
  }

  return linhas.join('\n');
}

export function gerarLinkWhatsApp(telefone: string | undefined | null, mensagem: string): string {
  const fone = formatarTelefoneWhatsApp(telefone);
  const texto = encodeURIComponent(mensagem);
  return fone ? `https://wa.me/${fone}?text=${texto}` : `https://wa.me/?text=${texto}`;
}
