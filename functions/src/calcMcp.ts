import * as admin from 'firebase-admin';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { authenticateMcpRequest, McpAuthContext } from './mcp/auth';
import { createCalcMcpHandlers, McpRuntimeDeps } from './mcp/handlers';

const calcMcpTokensSecret = defineSecret('CALC_MCP_TOKENS');

const DATE_ISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD');
const COMPETENCIA_ISO = z.string().regex(/^\d{4}-\d{2}$/, 'Use o formato YYYY-MM');

function okResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : 'Erro interno ao executar ferramenta MCP.';
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify({ error: message }, null, 2) }],
  };
}

function wrapHandler<T>(fn: (args: T) => Promise<unknown>) {
  return async (args: T) => {
    try {
      const data = await fn(args);
      return okResult(data);
    } catch (error) {
      return errorResult(error);
    }
  };
}

export function createCalcMcpServer(auth: McpAuthContext, deps: McpRuntimeDeps): McpServer {
  const handlers = createCalcMcpHandlers(deps);
  const server = new McpServer({
    name: 'calc-sistemas-mcp',
    version: '1.0.0',
  });

  // ── 1. Painel & Visão Geral ──────────────────────────────────────────────────

  server.registerTool(
    'resumo_operacional',
    {
      title: 'Resumo Operacional do Escritório',
      description:
        'Retorna o panorama geral em tempo real do escritório: clientes ativos, obrigações atrasadas e próximas, processos em andamento/parados, tarefas abertas, solicitações de documentos e ranking de pendências por cliente e responsável.',
      inputSchema: {
        dias: z.number().int().min(1).max(30).optional().describe('Janela em dias para próximos vencimentos (padrão: 7).'),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.resumoOperacional(auth, args)),
  );

  // ── 2. Clientes & Equipe ─────────────────────────────────────────────────────

  server.registerTool(
    'buscar_clientes',
    {
      title: 'Buscar Clientes',
      description: 'Lista e filtra clientes cadastrados no escritório por nome, CNPJ, CPF, código, status ou regime tributário.',
      inputSchema: {
        termo: z.string().max(120).optional().describe('Termo de busca (nome, CNPJ, CPF, código ou e-mail).'),
        status: z.enum(['ativo', 'inativo']).optional().describe('Filtrar por status do cliente.'),
        regimeTributario: z.string().max(60).optional().describe('Ex.: Simples Nacional, Lucro Presumido, Lucro Real, MEI.'),
        limite: z.number().int().min(1).max(100).optional().describe('Máximo de resultados (padrão: 30).'),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.buscarClientes(auth, args)),
  );

  server.registerTool(
    'obter_cliente',
    {
      title: 'Detalhes do Cliente',
      description: 'Obtém dados completos de um cliente pelo ID e um resumo de suas obrigações, processos, documentos GED e solicitações.',
      inputSchema: {
        clienteId: z.string().min(1).describe('ID do documento do cliente no Calc Sistemas.'),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.obterCliente(auth, args)),
  );

  server.registerTool(
    'criar_cliente',
    {
      title: 'Cadastrar Cliente',
      description:
        'Cadastra um novo cliente no escritório. Chame primeiro com confirmado=false para pré-visualizar e confirmar com o usuário; só envie confirmado=true após confirmação.',
      inputSchema: {
        nome_empresa: z.string().min(2).max(180).describe('Razão social ou nome completo do cliente.'),
        tipoPessoa: z.enum(['juridica', 'fisica']).optional().describe('Pessoa jurídica ou física.'),
        cnpj: z.string().max(24).optional().describe('CNPJ do cliente.'),
        cpf: z.string().max(20).optional().describe('CPF do cliente.'),
        regime_tributario: z.string().max(60).optional().describe('Regime tributário (ex.: Simples Nacional).'),
        atividade: z.string().max(60).optional().describe('Atividade principal (ex.: Serviço, Comércio).'),
        estado: z.string().max(2).optional().describe('UF com 2 letras (ex.: AL, SP).'),
        contato: z.string().max(120).optional().describe('Nome do contato principal.'),
        email: z.string().max(160).optional().describe('E-mail do cliente.'),
        telefone: z.string().max(30).optional().describe('Telefone/WhatsApp.'),
        codigo: z.string().max(40).optional().describe('Código interno do cliente no escritório.'),
        observacoes: z.string().max(2000).optional().describe('Observações internas.'),
        confirmado: z.boolean().optional().describe('Defina true somente após confirmação explícita do usuário.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.criarCliente(auth, args)),
  );

  server.registerTool(
    'listar_responsaveis',
    {
      title: 'Listar Equipe e Departamentos',
      description: 'Lista os funcionários/responsáveis e departamentos cadastrados no escritório.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    wrapHandler(() => handlers.listarResponsaveis(auth)),
  );

  // ── 3. Obrigações & Guias ────────────────────────────────────────────────────

  server.registerTool(
    'resumo_obrigacoes',
    {
      title: 'Resumo de Obrigações',
      description: 'Mostra totais e listas prioritárias de obrigações atrasadas, vencendo hoje, vencendo nos próximos N dias e aguardando cliente.',
      inputSchema: {
        dias: z.number().int().min(1).max(90).optional().describe('Horizonte em dias para próximos vencimentos (padrão: 7).'),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.resumoObrigacoes(auth, args)),
  );

  server.registerTool(
    'listar_obrigacoes',
    {
      title: 'Listar Obrigações',
      description: 'Lista obrigações do escritório com filtros por cliente, status, competência, período de vencimento, prioridade, responsável, departamento ou atraso.',
      inputSchema: {
        clienteId: z.string().optional().describe('ID do cliente.'),
        status: z.enum(['pendente', 'em_andamento', 'aguardando_cliente', 'concluido']).optional(),
        competencia: COMPETENCIA_ISO.optional().describe('Competência no formato YYYY-MM.'),
        de: DATE_ISO.optional().describe('Vencimento inicial YYYY-MM-DD.'),
        ate: DATE_ISO.optional().describe('Vencimento final YYYY-MM-DD.'),
        prioridade: z.enum(['baixa', 'media', 'alta', 'critico']).optional(),
        responsavelId: z.string().optional().describe('ID do responsável.'),
        departamento: z.string().optional().describe('Departamento principal (ex.: Fiscal, DP, Contábil).'),
        somenteAtrasadas: z.boolean().optional().describe('Se true, retorna apenas obrigações em aberto vencidas.'),
        limite: z.number().int().min(1).max(100).optional().describe('Máximo de resultados (padrão: 50).'),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.listarObrigacoes(auth, args)),
  );

  server.registerTool(
    'listar_guias_obrigacoes',
    {
      title: 'Listar Guias de Obrigações',
      description: 'Lista guias/documentos anexados às obrigações, podendo filtrar apenas obrigações ainda sem guia vinculada.',
      inputSchema: {
        clienteId: z.string().optional(),
        competencia: COMPETENCIA_ISO.optional(),
        status: z.enum(['pendente', 'em_andamento', 'aguardando_cliente', 'concluido']).optional(),
        somenteSemDocumento: z.boolean().optional().describe('Se true, mostra apenas obrigações sem arquivo/guia.'),
        limite: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.listarGuiasObrigacoes(auth, args)),
  );

  server.registerTool(
    'atualizar_obrigacao',
    {
      title: 'Atualizar Obrigação',
      description:
        'Altera status (exceto conclusão), data de vencimento, prioridade ou responsável de uma obrigação. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        obrigacaoId: z.string().min(1).describe('ID da obrigação.'),
        status: z.enum(['pendente', 'em_andamento', 'aguardando_cliente']).optional(),
        dataVencimento: DATE_ISO.optional().describe('Nova data de vencimento YYYY-MM-DD.'),
        prioridade: z.enum(['baixa', 'media', 'alta', 'critico']).optional(),
        responsavelId: z.string().nullable().optional().describe('ID do novo responsável ou null para remover.'),
        confirmado: z.boolean().optional().describe('Defina true somente após confirmação explícita do usuário.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.atualizarObrigacao(auth, args)),
  );

  server.registerTool(
    'concluir_obrigacao',
    {
      title: 'Concluir Obrigação',
      description:
        'Marca uma obrigação como concluída e grava trilha de auditoria. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        obrigacaoId: z.string().min(1).describe('ID da obrigação a concluir.'),
        confirmado: z.boolean().optional().describe('Defina true somente após confirmação explícita do usuário.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.concluirObrigacao(auth, args)),
  );

  server.registerTool(
    'protocolar_obrigacao',
    {
      title: 'Protocolar Obrigação',
      description:
        'Gera número de protocolo (PROT-MCP-...), conclui a obrigação e opcionalmente publica no Portal do Cliente. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        obrigacaoId: z.string().min(1).describe('ID da obrigação.'),
        enviarAoPortal: z.boolean().describe('Se true, publica o documento no Portal do Cliente (requer arquivo vinculado).'),
        confirmado: z.boolean().optional().describe('Defina true somente após confirmação explícita do usuário.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.protocolarObrigacao(auth, args)),
  );

  // ── 4. Processos (Workflows) ─────────────────────────────────────────────────

  server.registerTool(
    'listar_processos',
    {
      title: 'Listar Processos',
      description: 'Lista processos/workflows do escritório (aberturas, alterações, baixas, legalização) com progresso e etapas.',
      inputSchema: {
        status: z.enum(['pendente', 'em_andamento', 'concluido', 'suspenso']).optional(),
        clienteId: z.string().optional(),
        responsavelId: z.string().optional(),
        categoria: z.string().optional(),
        limite: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.listarProcessos(auth, args)),
  );

  server.registerTool(
    'criar_processo',
    {
      title: 'Criar Processo',
      description:
        'Cria um novo processo com etapas para um cliente ativo. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        clienteId: z.string().min(1).describe('ID do cliente ativo.'),
        titulo: z.string().min(2).max(180).describe('Título do processo (ex.: Alteração Contratual).'),
        categoria: z.string().max(100).optional().describe('Categoria (ex.: Legalização, Societário).'),
        responsavelId: z.string().optional().describe('ID do responsável.'),
        dataEntregaEstimada: DATE_ISO.optional().describe('Data estimada de entrega YYYY-MM-DD.'),
        exibirPortalCliente: z.boolean().optional().describe('Exibir andamento no Portal do Cliente.'),
        etapas: z
          .array(
            z.object({
              titulo: z.string().min(1).max(180),
              instrucoes: z.string().max(2000).optional(),
              diasEstimados: z.number().int().min(0).max(365).optional(),
            }),
          )
          .min(1)
          .max(30)
          .describe('Lista ordenada de etapas do processo.'),
        confirmado: z.boolean().optional().describe('Defina true somente após confirmação explícita do usuário.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.criarProcesso(auth, args)),
  );

  server.registerTool(
    'atualizar_processo',
    {
      title: 'Atualizar Processo',
      description:
        'Atualiza status, responsável, data estimada de entrega, parecer ou visibilidade no portal de um processo. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        processoId: z.string().min(1),
        status: z.enum(['em_andamento', 'concluido', 'suspenso']).optional(),
        responsavelId: z.string().optional(),
        dataEntregaEstimada: DATE_ISO.optional(),
        parecerRelatorio: z.string().max(4000).optional(),
        exibirPortalCliente: z.boolean().optional(),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.atualizarProcesso(auth, args)),
  );

  server.registerTool(
    'concluir_etapa_processo',
    {
      title: 'Concluir Etapa de Processo',
      description:
        'Conclui uma etapa específica (por ID ou título exato) de um processo. Se for a última etapa pendente, conclui o processo automaticamente. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        processoId: z.string().min(1).describe('ID do processo.'),
        etapa: z.string().min(1).describe('ID ou título exato da etapa.'),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.concluirEtapaProcesso(auth, args)),
  );

  // ── 5. GED (Documentos do Cliente) ───────────────────────────────────────────

  server.registerTool(
    'listar_documentos_cliente',
    {
      title: 'Listar Documentos GED do Cliente',
      description: 'Lista os documentos armazenados no GED de um cliente (contratos, CNPJ, alvarás, certidões, certificados digitais, etc.).',
      inputSchema: {
        clienteId: z.string().min(1).describe('ID do cliente.'),
        categoria: z.string().optional().describe('Filtrar por categoria do documento.'),
        limite: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.listarDocumentosCliente(auth, args)),
  );

  // ── 6. Financeiro ────────────────────────────────────────────────────────────

  server.registerTool(
    'resumo_financeiro',
    {
      title: 'Resumo Financeiro e DRE',
      description:
        'Retorna saldos atuais por conta bancária, saldo total, receitas/despesas do período (regime de competência ou caixa), contas vencidas, vencimentos próximos e DRE simplificado.',
      inputSchema: {
        de: DATE_ISO.optional().describe('Data inicial YYYY-MM-DD (padrão: primeiro dia do mês atual).'),
        ate: DATE_ISO.optional().describe('Data final YYYY-MM-DD (padrão: fim do mês atual).'),
        regime: z.enum(['competencia', 'caixa']).optional().describe('Regime de apuração (padrão: competencia).'),
        diasAlerta: z.number().int().min(1).max(90).optional().describe('Janela de vencimentos futuros (padrão: 7).'),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.resumoFinanceiro(auth, args)),
  );

  server.registerTool(
    'listar_movimentacoes_financeiras',
    {
      title: 'Listar Movimentações Financeiras',
      description: 'Lista receitas e despesas do escritório filtrando por tipo, status, conta, categoria, centro de custo, período ou vencidas.',
      inputSchema: {
        tipo: z.enum(['receita', 'despesa']).optional(),
        status: z.enum(['pendente', 'pago']).optional(),
        contaId: z.string().optional(),
        categoria: z.string().optional(),
        centroCusto: z.string().optional(),
        de: DATE_ISO.optional(),
        ate: DATE_ISO.optional(),
        somenteVencidas: z.boolean().optional(),
        limite: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.listarMovimentacoesFinanceiras(auth, args)),
  );

  server.registerTool(
    'criar_movimentacao_financeira',
    {
      title: 'Lançar Receita ou Despesa',
      description:
        'Cria uma nova movimentação financeira (receita ou despesa) no caixa do escritório. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        tipo: z.enum(['receita', 'despesa']),
        descricao: z.string().min(2).max(200),
        valor: z.number().positive().describe('Valor em reais (ex.: 1500.50).'),
        categoria: z.string().min(1).max(120).describe('Ex.: Honorários Contábeis, Aluguel, Softwares.'),
        dataVencimento: DATE_ISO.describe('Data de vencimento YYYY-MM-DD.'),
        status: z.enum(['pendente', 'pago']).optional().describe('Padrão: pendente.'),
        dataPagamento: DATE_ISO.optional().describe('Data do pagamento YYYY-MM-DD (usada se status=pago).'),
        contaId: z.string().optional().describe('ID da conta bancária.'),
        centroCusto: z.string().max(100).optional(),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.criarMovimentacaoFinanceira(auth, args)),
  );

  server.registerTool(
    'baixar_movimentacao_financeira',
    {
      title: 'Dar Baixa em Movimentação Financeira',
      description:
        'Marca uma receita ou despesa como paga/recebida (ou reabre como pendente). Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        movimentacaoId: z.string().min(1),
        status: z.enum(['pago', 'pendente']).optional().describe('Novo status (padrão: pago).'),
        dataPagamento: DATE_ISO.optional().describe('Data de pagamento YYYY-MM-DD (padrão: hoje).'),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.baixarMovimentacaoFinanceira(auth, args)),
  );

  // ── 7. Tarefas do Escritório ─────────────────────────────────────────────────

  server.registerTool(
    'listar_tarefas_escritorio',
    {
      title: 'Listar Tarefas do Escritório',
      description: 'Lista tarefas pontuais internas ou vinculadas a clientes, com filtros por status, prioridade, responsável, departamento ou cliente.',
      inputSchema: {
        status: z.enum(['pendente', 'em_andamento', 'concluido']).optional(),
        prioridade: z.enum(['baixa', 'media', 'alta', 'urgente']).optional(),
        responsavelId: z.string().optional(),
        departamentoId: z.string().optional(),
        clienteId: z.string().optional(),
        limite: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.listarTarefasEscritorio(auth, args)),
  );

  server.registerTool(
    'criar_tarefa_escritorio',
    {
      title: 'Criar Tarefa do Escritório',
      description:
        'Cria uma nova tarefa interna ou vinculada a um ou mais clientes. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        titulo: z.string().min(2).max(180),
        descricao: z.string().max(2000).optional(),
        prazo: DATE_ISO.optional(),
        prioridade: z.enum(['baixa', 'media', 'alta', 'urgente']).optional(),
        responsavelId: z.string().optional(),
        departamentoId: z.string().optional(),
        clienteIds: z.array(z.string().min(1)).max(50).optional().describe('IDs de clientes vinculados à tarefa.'),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.criarTarefaEscritorio(auth, args)),
  );

  server.registerTool(
    'atualizar_tarefa_escritorio',
    {
      title: 'Atualizar Tarefa do Escritório',
      description:
        'Atualiza status, prioridade, prazo, responsável ou status de um cliente específico dentro de uma tarefa. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        tarefaId: z.string().min(1),
        status: z.enum(['pendente', 'em_andamento', 'concluido']).optional(),
        prioridade: z.enum(['baixa', 'media', 'alta', 'urgente']).optional(),
        prazo: DATE_ISO.optional(),
        responsavelId: z.string().nullable().optional(),
        clienteId: z.string().optional().describe('ID do cliente dentro da tarefa (use junto com statusCliente).'),
        statusCliente: z.enum(['pendente', 'em_andamento', 'concluido', 'nao_aplica', 'bloqueado']).optional(),
        observacaoCliente: z.string().max(500).optional(),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.atualizarTarefaEscritorio(auth, args)),
  );

  // ── 8. Solicitações de Documentos (Portal do Cliente) ────────────────────────

  server.registerTool(
    'listar_solicitacoes_documentos',
    {
      title: 'Listar Solicitações de Documentos',
      description: 'Lista solicitações de documentos enviadas aos clientes pelo Portal do Cliente (pendentes, recebidas ou concluídas).',
      inputSchema: {
        clienteId: z.string().optional(),
        status: z.enum(['pendente', 'recebido', 'concluido']).optional(),
        categoria: z.string().optional(),
        competencia: COMPETENCIA_ISO.optional(),
        limite: z.number().int().min(1).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    wrapHandler(args => handlers.listarSolicitacoesDocumentos(auth, args)),
  );

  server.registerTool(
    'criar_solicitacao_documento',
    {
      title: 'Criar Solicitação de Documento',
      description:
        'Solicita um documento a um cliente pelo Portal do Cliente. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        clienteId: z.string().min(1),
        titulo: z.string().min(2).max(180).describe('Ex.: Extrato Bancário 12/2026.'),
        descricao: z.string().max(2000).optional(),
        categoria: z.string().max(80).optional().describe('Ex.: Contábil, Fiscal, Pessoal, Financeiro.'),
        competencia: COMPETENCIA_ISO.optional(),
        dataLimite: DATE_ISO.optional(),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.criarSolicitacaoDocumento(auth, args)),
  );

  server.registerTool(
    'concluir_solicitacao_documento',
    {
      title: 'Concluir Solicitação de Documento',
      description:
        'Marca uma solicitação de documento como concluída após conferência. Sem confirmado=true retorna apenas pré-visualização.',
      inputSchema: {
        solicitacaoId: z.string().min(1),
        confirmado: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    wrapHandler(args => handlers.concluirSolicitacaoDocumento(auth, args)),
  );

  return server;
}

function sendJsonError(res: ServerResponse, status: number, code: number, message: string) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code, message },
      id: null,
    }),
  );
}

function applyCors(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Key, Accept, Mcp-Session-Id, MCP-Protocol-Version');
}

export interface HandleCalcMcpOptions {
  rawTokensConfig: string;
  deps: McpRuntimeDeps;
}

export async function handleCalcMcpHttpRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  options: HandleCalcMcpOptions,
): Promise<void> {
  applyCors(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJsonError(res, 405, -32000, 'Método não permitido. Envie requisições MCP Streamable HTTP via POST.');
    return;
  }

  let auth: McpAuthContext | null = null;
  try {
    auth = await authenticateMcpRequest(
      (req.headers || {}) as Record<string, unknown>,
      options.rawTokensConfig,
      options.deps.db,
    );
  } catch (error) {
    console.error('Erro de configuração do servidor MCP:', error);
    sendJsonError(res, 500, -32603, 'Servidor MCP sem credenciais válidas configuradas.');
    return;
  }

  if (!auth) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="calc-sistemas-mcp"');
    sendJsonError(res, 401, -32001, 'Não autenticado. Informe Authorization: Bearer <token>.');
    return;
  }

  const server = createCalcMcpServer(auth, options.deps);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    void transport.close().catch(() => undefined);
    void server.close().catch(() => undefined);
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('Erro ao processar requisição MCP:', error);
    sendJsonError(res, 500, -32603, 'Erro interno ao processar requisição MCP.');
  }
}

export const calcMcp = onRequest(
  {
    region: 'us-central1',
    invoker: 'public',
    timeoutSeconds: 60,
    memory: '256MiB',
    secrets: [calcMcpTokensSecret],
  },
  async (req, res) => {
    await handleCalcMcpHttpRequest(req, res, {
      rawTokensConfig: calcMcpTokensSecret.value(),
      deps: { db: admin.firestore() },
    });
  },
);
