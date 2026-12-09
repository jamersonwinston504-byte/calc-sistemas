import type { User } from 'firebase/auth';
import type { Cliente } from '../types';

const API_BASE_URL = (import.meta.env.VITE_MONITOR_FISCAL_API_URL || '').replace(/\/$/, '');

export type SituacaoFiscalApi = 'regular' | 'atencao' | 'critico' | 'nao_monitorado';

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
  origem?: 'manual' | 'automatica' | 'individual';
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

export interface HistoricoMonitorFiscalApi {
  id: number;
  sucesso: boolean;
  fonte: string;
  status_fiscal: string | null;
  regime_fiscal: string | null;
  data_inclusao: string | null;
  data_exclusao: string | null;
  mensagem_erro: string | null;
  data_consulta: string;
}

export function monitorFiscalConfigurado(): boolean {
  return Boolean(API_BASE_URL);
}

async function requisicao<T>(
  user: User,
  caminho: string,
  init: RequestInit = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('Configure VITE_MONITOR_FISCAL_API_URL para conectar o Monitor Fiscal.');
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
  await requisicao(user, '/api/v1/monitor/clientes/sincronizar/', {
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
  return requisicao(user, '/api/v1/monitor/carteira/');
}

export function iniciarMonitoramentoFiscal(user: User): Promise<ExecucaoMonitorFiscalApi> {
  return requisicao(user, '/api/v1/monitor/execucoes/', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function consultarClienteMonitorFiscal(
  user: User,
  clienteId: string,
): Promise<ExecucaoMonitorFiscalApi> {
  return requisicao(user, `/api/v1/monitor/clientes/${encodeURIComponent(clienteId)}/consultar/`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function obterHistoricoMonitorFiscal(
  user: User,
  clienteId: string,
): Promise<HistoricoMonitorFiscalApi[]> {
  const resposta = await requisicao<{ historico: HistoricoMonitorFiscalApi[] }>(
    user,
    `/api/v1/monitor/clientes/${encodeURIComponent(clienteId)}/historico/`,
  );
  return resposta.historico;
}

export function obterExecucaoMonitorFiscal(
  user: User,
  execucaoId: number,
): Promise<ExecucaoMonitorFiscalApi> {
  return requisicao(user, `/api/v1/monitor/execucoes/${execucaoId}/`);
}
