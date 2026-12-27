import { doc, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';
import type { Cliente } from '../types';

const API_BASE_URL = (import.meta.env.VITE_MONITOR_FISCAL_API_URL || '').replace(/\/$/, '');

export type SituacaoFiscalApi = 'regular' | 'atencao' | 'critico' | 'nao_monitorado';

export interface AlertaMonitorFiscal {
  titulo: string;
  descricao: string;
  severidade: 'critico' | 'atencao' | 'info';
  detectadoEm: string;
}

export interface DadosMonitorFiscalPersistidos {
  status: SituacaoFiscalApi;
  statusFiscal: string;
  situacaoCadastral: string;
  optanteSimples: boolean | null;
  optanteMei: boolean | null;
  dataInclusao: string | null;
  dataExclusao: string | null;
  porte: string | null;
  cnaePrincipal: string | null;
  fonte: 'BrasilAPI' | 'CNPJ.ws';
  pendencias: number;
  alertas: AlertaMonitorFiscal[];
  ultimaConsulta: string;
  fontesConsultadas: number;
}

export interface ConsultaPublicaCnpj {
  fonte: 'BrasilAPI' | 'CNPJ.ws';
  situacaoCadastral: string;
  optanteSimples: boolean | null;
  dataOpcaoSimples: string | null;
  dataExclusaoSimples: string | null;
  optanteMei: boolean | null;
  dataOpcaoMei: string | null;
  dataExclusaoMei: string | null;
  porte: string | null;
  cnaePrincipal: string | null;
}

export interface ProgressoMonitoramentoNativo {
  status: 'processando' | 'concluida' | 'cancelada' | 'falhou';
  progresso: number;
  processados: number;
  total: number;
  atualizados: number;
  alertas: number;
  erros: number;
  ignoradosSemCnpj: number;
  clienteAtual?: string;
  mensagemErro?: string | null;
}

// Tipos legados mantidos caso VITE_MONITOR_FISCAL_API_URL seja configurada no futuro
export interface ClienteMonitorFiscalApi {
  id: string;
  nome: string;
  cnpj: string | null;
  regime_tributario: string | null;
  situacao: SituacaoFiscalApi;
  status_fiscal: string | null;
  pendencias: number;
  ultima_atualizacao: string | null;
  data_inclusao: string | null;
  data_exclusao: string | null;
}

export interface CarteiraMonitorFiscalApi {
  resumo: {
    total: number;
    regular: number;
    atencao: number;
    critico: number;
    nao_monitorado: number;
  };
  clientes: ClienteMonitorFiscalApi[];
}

export interface ExecucaoMonitorFiscalApi {
  id: number;
  status: 'pendente' | 'processando' | 'concluida' | 'falhou';
  progresso: number;
  processados: number;
  total: number;
  atualizados: number;
  alertas: number;
  erros: number;
  mensagem_erro: string | null;
  criada_em: string;
  finalizada_em: string | null;
}

/**
 * Monitor Fiscal agora funciona nativamente via APIs públicas (BrasilAPI / CNPJ.ws)
 * sem necessidade de backend externo.
 */
export function monitorFiscalConfigurado(): boolean {
  return true;
}

export function monitorFiscalApiExternaConfigurada(): boolean {
  return Boolean(API_BASE_URL);
}

function limparCnpj(valor?: string | null): string {
  return (valor || '').replace(/\D/g, '');
}

function normalizarDataIso(valor?: string | null): string | null {
  if (!valor) return null;
  const limpo = String(valor).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(limpo) ? limpo : null;
}

export function formatarDataIsoBr(valor?: string | null): string {
  const iso = normalizarDataIso(valor);
  if (!iso) return 'Não informado';
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

function aguardar(ms: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

async function fetchComTimeout(url: string, timeoutMs = 12000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

async function consultarViaBrasilApi(cnpj: string): Promise<ConsultaPublicaCnpj> {
  const resp = await fetchComTimeout(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
  if (!resp.ok) {
    throw new Error(`BrasilAPI retornou HTTP ${resp.status}`);
  }
  const data = await resp.json();
  return {
    fonte: 'BrasilAPI',
    situacaoCadastral: String(data?.descricao_situacao_cadastral || 'NÃO INFORMADA').toUpperCase(),
    optanteSimples: typeof data?.opcao_pelo_simples === 'boolean' ? data.opcao_pelo_simples : null,
    dataOpcaoSimples: normalizarDataIso(data?.data_opcao_pelo_simples),
    dataExclusaoSimples: normalizarDataIso(data?.data_exclusao_do_simples),
    optanteMei: typeof data?.opcao_pelo_mei === 'boolean' ? data.opcao_pelo_mei : null,
    dataOpcaoMei: normalizarDataIso(data?.data_opcao_pelo_mei),
    dataExclusaoMei: normalizarDataIso(data?.data_exclusao_do_mei),
    porte: data?.porte ? String(data.porte) : null,
    cnaePrincipal: data?.cnae_fiscal_descricao ? String(data.cnae_fiscal_descricao) : null,
  };
}

async function consultarViaCnpjWs(cnpj: string): Promise<ConsultaPublicaCnpj> {
  const resp = await fetchComTimeout(`https://publica.cnpj.ws/cnpj/${cnpj}`);
  if (!resp.ok) {
    throw new Error(`CNPJ.ws retornou HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const simples = data?.simples || {};
  const est = data?.estabelecimento || {};

  const optanteSimples = simples?.simples === 'Sim'
    ? true
    : simples?.simples === 'Não'
      ? false
      : null;

  const optanteMei = simples?.mei === 'Sim'
    ? true
    : simples?.mei === 'Não'
      ? false
      : null;

  return {
    fonte: 'CNPJ.ws',
    situacaoCadastral: String(est?.situacao_cadastral || 'NÃO INFORMADA').toUpperCase(),
    optanteSimples,
    dataOpcaoSimples: normalizarDataIso(simples?.data_opcao_simples),
    dataExclusaoSimples: normalizarDataIso(simples?.data_exclusao_simples),
    optanteMei,
    dataOpcaoMei: normalizarDataIso(simples?.data_opcao_mei),
    dataExclusaoMei: normalizarDataIso(simples?.data_exclusao_mei),
    porte: data?.porte?.descricao ? String(data.porte.descricao) : null,
    cnaePrincipal: est?.atividade_principal?.descricao ? String(est.atividade_principal.descricao) : null,
  };
}

/**
 * Consulta o CNPJ em fontes públicas oficiais (BrasilAPI com fallback automático para CNPJ.ws).
 */
export async function consultarCnpjPublico(cnpjBruto: string): Promise<ConsultaPublicaCnpj> {
  const cnpj = limparCnpj(cnpjBruto);
  if (cnpj.length !== 14) {
    throw new Error('CNPJ inválido ou incompleto (necessário 14 dígitos).');
  }

  let resultadoBrasilApi: ConsultaPublicaCnpj | null = null;
  try {
    resultadoBrasilApi = await consultarViaBrasilApi(cnpj);
    // Se trouxe informação de Simples/MEI definida, já retorna imediatamente
    if (resultadoBrasilApi.optanteSimples !== null || resultadoBrasilApi.optanteMei !== null) {
      return resultadoBrasilApi;
    }
  } catch {
    // Segue para o fallback CNPJ.ws
  }

  try {
    return await consultarViaCnpjWs(cnpj);
  } catch (errCnpjWs) {
    if (resultadoBrasilApi) {
      return resultadoBrasilApi;
    }
    const msg = errCnpjWs instanceof Error ? errCnpjWs.message : 'Falha na consulta pública do CNPJ.';
    throw new Error(`Não foi possível consultar o CNPJ agora (${msg}).`);
  }
}

export function classificarSituacaoFiscal(
  cliente: Pick<Cliente, 'regime_tributario'>,
  consulta: ConsultaPublicaCnpj,
  anterior?: Partial<DadosMonitorFiscalPersistidos> | null,
): DadosMonitorFiscalPersistidos {
  const agoraIso = new Date().toISOString();
  const regimeUpper = (cliente.regime_tributario || '').toUpperCase();
  const situacaoUpper = (consulta.situacaoCadastral || '').toUpperCase();
  const cnpjAtivo = situacaoUpper === 'ATIVA';

  const alertas: AlertaMonitorFiscal[] = [];
  let status: SituacaoFiscalApi = 'regular';
  let statusFiscal = 'Regular na Receita Federal';
  let dataInclusao: string | null = consulta.dataOpcaoSimples;
  let dataExclusao: string | null = consulta.dataExclusaoSimples;

  const ehMei = regimeUpper.includes('MEI') || regimeUpper.includes('SIMEI');
  const ehSimples = !ehMei && regimeUpper.includes('SIMPLES');
  const ehPresumidoOuReal = regimeUpper.includes('PRESUMIDO') || regimeUpper.includes('REAL');

  if (ehMei) {
    dataInclusao = consulta.dataOpcaoMei;
    dataExclusao = consulta.dataExclusaoMei;
  }

  // 1. Verificação cadastral crítica (CNPJ Baixado, Inapto, Suspenso, Nulo)
  if (!cnpjAtivo && situacaoUpper && situacaoUpper !== 'NÃO INFORMADA') {
    status = 'critico';
    statusFiscal = `CNPJ ${situacaoUpper}`;
    alertas.push({
      titulo: 'Situação cadastral irregular',
      descricao: `O CNPJ consta como ${situacaoUpper} na base pública da Receita Federal.`,
      severidade: 'critico',
      detectadoEm: agoraIso,
    });
  } else if (ehMei) {
    // 2. Verificação de enquadramento MEI (mesma regra do monitor-fiscal-calc)
    const regularMei = consulta.optanteMei === true && !consulta.dataExclusaoMei;
    if (regularMei) {
      status = 'regular';
      statusFiscal = 'MEI ativo';
    } else {
      status = 'critico';
      statusFiscal = consulta.dataExclusaoMei ? 'Excluído do MEI' : 'Não consta como MEI';
      alertas.push({
        titulo: 'Desenquadramento ou divergência no MEI',
        descricao: consulta.dataExclusaoMei
          ? `Consta exclusão do MEI em ${formatarDataIsoBr(consulta.dataExclusaoMei)}.`
          : 'O cliente está cadastrado como MEI no Calc, mas não consta como optante ativo na Receita.',
        severidade: 'critico',
        detectadoEm: agoraIso,
      });
    }
  } else if (ehSimples) {
    // 3. Verificação de enquadramento Simples Nacional (mesma regra do monitor-fiscal-calc)
    const regularSimples = consulta.optanteSimples === true && !consulta.dataExclusaoSimples;
    if (regularSimples) {
      status = 'regular';
      statusFiscal = 'Optante pelo Simples Nacional';
    } else {
      status = 'critico';
      statusFiscal = consulta.dataExclusaoSimples ? 'Excluído do Simples Nacional' : 'Não optante pelo Simples';
      alertas.push({
        titulo: 'Exclusão ou divergência no Simples Nacional',
        descricao: consulta.dataExclusaoSimples
          ? `Consta exclusão do Simples Nacional em ${formatarDataIsoBr(consulta.dataExclusaoSimples)}.`
          : 'O cliente está cadastrado como Simples Nacional no Calc, mas não consta como optante ativo na Receita.',
        severidade: 'critico',
        detectadoEm: agoraIso,
      });
    }
  } else if (ehPresumidoOuReal) {
    // 4. Lucro Presumido / Lucro Real — verifica se ainda consta optante do Simples
    if (consulta.optanteSimples === true && !consulta.dataExclusaoSimples) {
      status = 'atencao';
      statusFiscal = 'Consta como Simples na Receita';
      alertas.push({
        titulo: 'Divergência de regime tributário',
        descricao: `Cadastrado como ${cliente.regime_tributario} no Calc, mas consta como optante do Simples Nacional na Receita.`,
        severidade: 'atencao',
        detectadoEm: agoraIso,
      });
    } else {
      status = 'regular';
      statusFiscal = `CNPJ ativo (${cliente.regime_tributario})`;
    }
  } else {
    // 5. Regime não informado no Calc
    if (consulta.optanteMei === true && !consulta.dataExclusaoMei) {
      status = 'atencao';
      statusFiscal = 'MEI na Receita (informe regime no Calc)';
      dataInclusao = consulta.dataOpcaoMei;
      dataExclusao = consulta.dataExclusaoMei;
      alertas.push({
        titulo: 'Regime tributário não informado no cadastro',
        descricao: 'A Receita indica enquadramento como MEI. Atualize o cadastro do cliente no Calc.',
        severidade: 'atencao',
        detectadoEm: agoraIso,
      });
    } else if (consulta.optanteSimples === true && !consulta.dataExclusaoSimples) {
      status = 'atencao';
      statusFiscal = 'Simples na Receita (informe regime no Calc)';
      alertas.push({
        titulo: 'Regime tributário não informado no cadastro',
        descricao: 'A Receita indica opção pelo Simples Nacional. Atualize o cadastro do cliente no Calc.',
        severidade: 'atencao',
        detectadoEm: agoraIso,
      });
    } else {
      status = 'regular';
      statusFiscal = 'CNPJ ativo na Receita Federal';
    }
  }

  // 6. Detecção de mudanças em relação à consulta anterior (regra do monitoramento.py)
  const tinhaConsultaAnterior = Boolean(anterior?.ultimaConsulta);
  if (tinhaConsultaAnterior) {
    if (anterior?.statusFiscal && anterior.statusFiscal !== statusFiscal) {
      alertas.push({
        titulo: 'Situação fiscal alterada',
        descricao: `Situação mudou de "${anterior.statusFiscal}" para "${statusFiscal}".`,
        severidade: status === 'critico' ? 'critico' : 'atencao',
        detectadoEm: agoraIso,
      });
      if (status === 'regular') status = 'atencao';
    }

    if ((anterior?.dataExclusao || null) !== (dataExclusao || null)) {
      alertas.push({
        titulo: 'Data de exclusão alterada',
        descricao: `Data de exclusão mudou de ${formatarDataIsoBr(anterior?.dataExclusao)} para ${formatarDataIsoBr(dataExclusao)}.`,
        severidade: dataExclusao ? 'critico' : 'atencao',
        detectadoEm: agoraIso,
      });
    }

    if ((anterior?.dataInclusao || null) !== (dataInclusao || null)) {
      alertas.push({
        titulo: 'Data de opção alterada',
        descricao: `Data de opção mudou de ${formatarDataIsoBr(anterior?.dataInclusao)} para ${formatarDataIsoBr(dataInclusao)}.`,
        severidade: 'info',
        detectadoEm: agoraIso,
      });
    }
  }

  return {
    status,
    statusFiscal,
    situacaoCadastral: consulta.situacaoCadastral,
    optanteSimples: consulta.optanteSimples,
    optanteMei: consulta.optanteMei,
    dataInclusao,
    dataExclusao,
    porte: consulta.porte,
    cnaePrincipal: consulta.cnaePrincipal,
    fonte: consulta.fonte,
    pendencias: alertas.length,
    alertas,
    ultimaConsulta: agoraIso,
    fontesConsultadas: 1,
  };
}

/**
 * Consulta um cliente específico na fonte pública e grava o resultado no Firestore.
 */
export async function consultarESalvarClienteMonitorFiscal(
  cliente: Cliente & { monitorFiscal?: Partial<DadosMonitorFiscalPersistidos>; monitor_fiscal?: Partial<DadosMonitorFiscalPersistidos> },
): Promise<DadosMonitorFiscalPersistidos> {
  const cnpj = limparCnpj(cliente.cnpj);
  if (cnpj.length !== 14) {
    throw new Error(`O cliente "${cliente.nome_empresa}" não possui um CNPJ válido (14 dígitos).`);
  }

  const consulta = await consultarCnpjPublico(cnpj);
  const anterior = cliente.monitorFiscal || cliente.monitor_fiscal || null;
  const resultado = classificarSituacaoFiscal(cliente, consulta, anterior);

  await updateDoc(doc(db, 'clientes', cliente.id), {
    monitorFiscal: resultado,
  });

  return resultado;
}

/**
 * Executa a consulta pública em lote para toda a carteira elegível (clientes com CNPJ de 14 dígitos),
 * respeitando intervalo entre requisições e salvando cada cliente em tempo real no Firestore.
 */
export async function consultarCarteiraMonitorFiscal(
  clientes: Array<Cliente & { monitorFiscal?: Partial<DadosMonitorFiscalPersistidos>; monitor_fiscal?: Partial<DadosMonitorFiscalPersistidos> }>,
  onProgress: (progresso: ProgressoMonitoramentoNativo) => void,
  shouldAbort?: () => boolean,
): Promise<ProgressoMonitoramentoNativo> {
  const elegiveis = clientes.filter(c => limparCnpj(c.cnpj).length === 14);
  const ignoradosSemCnpj = clientes.length - elegiveis.length;

  const estado: ProgressoMonitoramentoNativo = {
    status: 'processando',
    progresso: 0,
    processados: 0,
    total: elegiveis.length,
    atualizados: 0,
    alertas: 0,
    erros: 0,
    ignoradosSemCnpj,
    mensagemErro: null,
  };

  if (elegiveis.length === 0) {
    const vazio: ProgressoMonitoramentoNativo = {
      ...estado,
      status: 'concluida',
      progresso: 100,
      mensagemErro: 'Nenhum cliente ativo com CNPJ válido (14 dígitos) encontrado para consultar.',
    };
    onProgress(vazio);
    return vazio;
  }

  onProgress({ ...estado });

  for (let i = 0; i < elegiveis.length; i += 1) {
    if (shouldAbort?.()) {
      estado.status = 'cancelada';
      estado.clienteAtual = undefined;
      onProgress({ ...estado });
      return estado;
    }

    const cliente = elegiveis[i];
    estado.clienteAtual = cliente.nome_empresa;
    onProgress({ ...estado });

    try {
      const resultado = await consultarESalvarClienteMonitorFiscal(cliente);
      estado.atualizados += 1;
      estado.alertas += resultado.pendencias;
    } catch (err) {
      console.warn(`Erro ao consultar CNPJ de ${cliente.nome_empresa}:`, err);
      estado.erros += 1;
    }

    estado.processados = i + 1;
    estado.progresso = Math.round((estado.processados / estado.total) * 100);
    onProgress({ ...estado });

    // Espaçamento gentil para não estourar limite das APIs públicas
    if (i < elegiveis.length - 1 && !shouldAbort?.()) {
      await aguardar(650);
    }
  }

  estado.status = 'concluida';
  estado.clienteAtual = undefined;
  if (estado.erros > 0 && estado.atualizados === 0) {
    estado.status = 'falhou';
    estado.mensagemErro = 'As APIs públicas de CNPJ não responderam no momento. Tente novamente em alguns instantes.';
  }
  onProgress({ ...estado });
  return estado;
}

// ── Compatibilidade com API Django externa (opcional, se VITE_MONITOR_FISCAL_API_URL estiver definida) ──

async function requisicaoExterna<T>(
  user: User,
  caminho: string,
  init: RequestInit = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('API externa não configurada.');
  }

  const token = await user.getIdToken();
  const resposta = await fetch(`${API_BASE_URL}${caminho}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  const payload = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const mensagem = typeof payload?.error === 'string'
      ? payload.error
      : 'Não foi possível comunicar com o Monitor Fiscal.';
    throw new Error(mensagem);
  }

  return payload as T;
}

export async function sincronizarClientesMonitorFiscal(
  user: User,
  clientes: Cliente[],
): Promise<void> {
  if (!API_BASE_URL) return;
  await requisicaoExterna(user, '/api/v1/monitor/clientes/sincronizar/', {
    method: 'POST',
    body: JSON.stringify({
      clientes: clientes.map(cliente => ({
        id: cliente.id,
        nome_empresa: cliente.nome_empresa,
        cnpj: cliente.cnpj || null,
        regime_tributario: cliente.regime_tributario || null,
        email: cliente.email || null,
        status: cliente.status || 'ativo',
      })),
    }),
  });
}

export function obterCarteiraMonitorFiscal(user: User): Promise<CarteiraMonitorFiscalApi> {
  return requisicaoExterna(user, '/api/v1/monitor/carteira/');
}

export function iniciarMonitoramentoFiscal(user: User): Promise<ExecucaoMonitorFiscalApi> {
  return requisicaoExterna(user, '/api/v1/monitor/execucoes/', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function obterExecucaoMonitorFiscal(
  user: User,
  execucaoId: number,
): Promise<ExecucaoMonitorFiscalApi> {
  return requisicaoExterna(user, `/api/v1/monitor/execucoes/${execucaoId}/`);
}
