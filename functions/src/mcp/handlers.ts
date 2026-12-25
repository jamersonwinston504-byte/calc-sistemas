import * as admin from 'firebase-admin';
import { randomUUID } from 'crypto';
import { assertWriteScope, McpAuthContext } from './auth';

export interface McpRuntimeDeps {
  db: FirebaseFirestore.Firestore;
  serverTimestamp?: () => unknown;
  deleteField?: () => unknown;
  todayIso?: () => string;
}

const DEFAULT_DRE_CATEGORY_GROUPS: Record<string, string> = {
  'honorários contábeis': 'receita_bruta',
  'consultoria financeira/tributária': 'receita_bruta',
  'consultoria': 'receita_bruta',
  'assessoria fiscal': 'receita_bruta',
  'serviços avulsos (abertura/alteração)': 'receita_bruta',
  'bpo financeiro': 'receita_bruta',
  'certificado digital (comissão)': 'receita_bruta',
  'outros serviços': 'receita_bruta',
  'das - simples nacional': 'impostos_receita',
  'das (simples nacional)': 'impostos_receita',
  'issqn': 'impostos_receita',
  'iss': 'impostos_receita',
  'icms': 'impostos_receita',
  'irpj / csll': 'impostos_receita',
  'inss': 'impostos_receita',
  'pis/cofins': 'impostos_receita',
  'salários e ordenados': 'despesas_pessoal',
  'salários': 'despesas_pessoal',
  'pró-labore sócios': 'despesas_pessoal',
  'pró-labore': 'despesas_pessoal',
  'estagiários': 'despesas_pessoal',
  'encargos (fgts/inss)': 'despesas_pessoal',
  'fgts / encargos': 'despesas_pessoal',
  'benefícios (va/vt/saúde)': 'despesas_pessoal',
  'cursos e treinamentos': 'despesas_pessoal',
  'aluguel e condomínio': 'despesas_operacionais',
  'aluguel': 'despesas_operacionais',
  'softwares de gestão (erp/contábil)': 'despesas_operacionais',
  'software / sistemas': 'despesas_operacionais',
  'internet e nuvem': 'despesas_operacionais',
  'internet / telefone': 'despesas_operacionais',
  'marketing e tráfego pago': 'despesas_operacionais',
  'energia, água e limpeza': 'despesas_operacionais',
  'energia / água': 'despesas_operacionais',
  'material de escritório/copa': 'despesas_operacionais',
  'material de escritório': 'despesas_operacionais',
  'taxas e licenças': 'despesas_operacionais',
};

export function hojeEmSaoPaulo(): string {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valores = Object.fromEntries(
    partes.filter(parte => parte.type !== 'literal').map(parte => [parte.type, parte.value]),
  );
  return `${valores.year}-${valores.month}-${valores.day}`;
}

export function somarDias(dataIso: string, dias: number): string {
  const resultado = new Date(`${dataIso}T12:00:00Z`);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

function dataDeTimestamp(valor: unknown): string | null {
  if (typeof valor === 'string') return valor.slice(0, 10) || null;
  if (valor && typeof (valor as { toDate?: unknown }).toDate === 'function') {
    return (valor as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  return null;
}

function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function createCalcMcpHandlers(deps: McpRuntimeDeps) {
  const { db } = deps;
  const serverTimestamp = deps.serverTimestamp ?? (() => admin.firestore.FieldValue.serverTimestamp());
  const deleteField = deps.deleteField ?? (() => admin.firestore.FieldValue.delete());
  const todayIso = deps.todayIso ?? hojeEmSaoPaulo;

  async function registerAudit(
    auth: McpAuthContext,
    action: string,
    detalhes: Record<string, unknown>,
  ): Promise<void> {
    await db.collection('auditoria_mcp').add({
      action,
      officeId: auth.officeId,
      operatorUid: auth.operatorUid,
      operatorName: auth.operatorName,
      ...detalhes,
      createdAt: serverTimestamp(),
    });
  }

  async function assertClient(clientId: string, officeId: string) {
    const snapshot = await db.collection('clientes').doc(clientId).get();
    if (!snapshot.exists || snapshot.get('userId') !== officeId) {
      throw new Error('Cliente não encontrado no escritório autorizado.');
    }
    return {
      id: snapshot.id,
      nome_empresa: String(snapshot.get('nome_empresa') || ''),
      cnpj: (snapshot.get('cnpj') as string | null) || null,
      cpf: (snapshot.get('cpf') as string | null) || null,
      status: String(snapshot.get('status') || 'ativo'),
      regime_tributario: (snapshot.get('regime_tributario') as string | null) || null,
    };
  }

  async function assertResponsavel(responsavelId: string, officeId: string) {
    const snapshot = await db.collection('funcionarios').doc(responsavelId).get();
    if (!snapshot.exists || snapshot.get('userId') !== officeId) {
      throw new Error('Responsável não encontrado no escritório autorizado.');
    }
    return {
      id: snapshot.id,
      nome: String(snapshot.get('nome') || ''),
      cargo: (snapshot.get('cargo') as string | null) || null,
      departamentoId: (snapshot.get('departamentoId') as string | null) || null,
    };
  }

  async function loadClientNames(officeId: string, clienteIds: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(clienteIds.filter(Boolean))];
    if (!unique.length) return new Map();
    const pairs = await Promise.all(
      unique.map(async id => {
        const snap = await db.collection('clientes').doc(id).get();
        const nome = snap.exists && snap.get('userId') === officeId
          ? String(snap.get('nome_empresa') || '')
          : '';
        return [id, nome] as const;
      }),
    );
    return new Map(pairs);
  }

  // ── 1. Painel & Resumo Operacional ──────────────────────────────────────────

  async function resumoOperacional(auth: McpAuthContext, input: { dias?: number }) {
    const dias = Math.min(30, Math.max(1, input.dias ?? 7));
    const hoje = todayIso();
    const ate = somarDias(hoje, dias);
    const haSeteDias = somarDias(hoje, -7);

    const [
      obrigacoesSnap,
      processosSnap,
      clientesSnap,
      funcionariosSnap,
      tarefasSnap,
      solicitacoesSnap,
    ] = await Promise.all([
      db.collection('obrigacoes').where('userId', '==', auth.officeId).get(),
      db.collection('processos').where('userId', '==', auth.officeId).get(),
      db.collection('clientes').where('userId', '==', auth.officeId).get(),
      db.collection('funcionarios').where('userId', '==', auth.officeId).get(),
      db.collection('tarefas_escritorio').where('userId', '==', auth.officeId).get(),
      db.collection('solicitacoes_documentos').where('userId', '==', auth.officeId).get(),
    ]);

    const nomesClientes = new Map(
      clientesSnap.docs.map(doc => [doc.id, String(doc.get('nome_empresa') || '')]),
    );
    const nomesResponsaveis = new Map(
      funcionariosSnap.docs.map(doc => [doc.id, String(doc.get('nome') || '')]),
    );

    const clientesAtivos = clientesSnap.docs.filter(
      doc => (doc.get('status') || 'ativo') === 'ativo',
    ).length;

    const obrigacoesAbertas = obrigacoesSnap.docs
      .map(doc => ({
        id: doc.id,
        titulo: String(doc.get('titulo') || ''),
        clienteId: (doc.get('clienteId') as string | null) || null,
        responsavelId: (doc.get('responsavelId') as string | null) || null,
        dataVencimento: (doc.get('dataVencimento') as string | null) || null,
        status: String(doc.get('status') || 'pendente'),
        prioridade: String(doc.get('prioridade') || 'media'),
        aguardandoCliente: doc.get('aguardandoCliente') === true,
      }))
      .filter(item => item.status !== 'concluido');

    const processosAbertos = processosSnap.docs
      .map(doc => ({
        id: doc.id,
        titulo: String(doc.get('titulo') || ''),
        clienteId: (doc.get('clienteId') as string | null) || null,
        responsavelId: (doc.get('responsavelId') as string | null) || null,
        status: String(doc.get('status') || 'em_andamento'),
        dataEntregaEstimada: (doc.get('dataEntregaEstimada') as string | null) || null,
        atualizadoEm: dataDeTimestamp(doc.get('updatedAt')) || dataDeTimestamp(doc.get('createdAt')),
      }))
      .filter(item => item.status !== 'concluido');

    const tarefasAbertas = tarefasSnap.docs
      .map(doc => ({
        id: doc.id,
        titulo: String(doc.get('titulo') || ''),
        status: String(doc.get('status') || 'pendente'),
        prioridade: String(doc.get('prioridade') || 'media'),
        prazo: (doc.get('prazo') as string | null) || null,
        responsavelNome: (doc.get('responsavelNome') as string | null) || null,
      }))
      .filter(item => item.status !== 'concluido');

    const solicitacoesPendentes = solicitacoesSnap.docs
      .map(doc => ({
        id: doc.id,
        titulo: String(doc.get('titulo') || ''),
        clienteId: (doc.get('clienteId') as string | null) || null,
        status: String(doc.get('status') || 'pendente'),
        dataLimite: (doc.get('dataLimite') as string | null) || null,
      }))
      .filter(item => item.status !== 'concluido');

    const comNomes = <T extends { clienteId: string | null; responsavelId: string | null }>(item: T) => ({
      ...item,
      cliente: item.clienteId ? nomesClientes.get(item.clienteId) || null : null,
      responsavel: item.responsavelId ? nomesResponsaveis.get(item.responsavelId) || null : null,
    });

    const atrasadas = obrigacoesAbertas
      .filter(item => item.dataVencimento && item.dataVencimento < hoje)
      .sort((a, b) => String(a.dataVencimento).localeCompare(String(b.dataVencimento)));
    const proximas = obrigacoesAbertas
      .filter(item => item.dataVencimento && item.dataVencimento >= hoje && item.dataVencimento <= ate)
      .sort((a, b) => String(a.dataVencimento).localeCompare(String(b.dataVencimento)));
    const processosParados = processosAbertos
      .filter(item => item.status === 'suspenso' || (item.atualizadoEm && item.atualizadoEm < haSeteDias))
      .map(item => ({
        ...item,
        motivo: item.status === 'suspenso' ? 'suspenso' : 'sem atualização há mais de 7 dias',
      }));

    const porCliente = new Map<string, { cliente: string; obrigacoes: number; processos: number }>();
    for (const item of [...obrigacoesAbertas, ...processosAbertos]) {
      const id = item.clienteId || 'sem-cliente';
      const atual = porCliente.get(id) || {
        cliente: item.clienteId
          ? nomesClientes.get(item.clienteId) || 'Cliente não identificado'
          : 'Sem cliente',
        obrigacoes: 0,
        processos: 0,
      };
      if ('dataVencimento' in item) atual.obrigacoes += 1;
      else atual.processos += 1;
      porCliente.set(id, atual);
    }

    const porResponsavel = new Map<string, { responsavel: string; obrigacoes: number; processos: number }>();
    for (const item of [...obrigacoesAbertas, ...processosAbertos]) {
      const id = item.responsavelId || 'sem-responsavel';
      const atual = porResponsavel.get(id) || {
        responsavel: item.responsavelId
          ? nomesResponsaveis.get(item.responsavelId) || 'Responsável não identificado'
          : 'Sem responsável',
        obrigacoes: 0,
        processos: 0,
      };
      if ('dataVencimento' in item) atual.obrigacoes += 1;
      else atual.processos += 1;
      porResponsavel.set(id, atual);
    }

    const ordenarPendencias = (
      a: { obrigacoes: number; processos: number },
      b: { obrigacoes: number; processos: number },
    ) => (b.obrigacoes + b.processos) - (a.obrigacoes + a.processos);

    return {
      dataReferencia: hoje,
      janelaDias: dias,
      totais: {
        clientesAtivos,
        clientesTotal: clientesSnap.size,
        obrigacoesAbertas: obrigacoesAbertas.length,
        obrigacoesAtrasadas: atrasadas.length,
        obrigacoesProximas: proximas.length,
        obrigacoesAguardandoCliente: obrigacoesAbertas.filter(
          item => item.status === 'aguardando_cliente' || item.aguardandoCliente,
        ).length,
        processosEmAndamento: processosAbertos.filter(item => item.status === 'em_andamento').length,
        processosSuspensos: processosAbertos.filter(item => item.status === 'suspenso').length,
        processosParados: processosParados.length,
        tarefasAbertas: tarefasAbertas.length,
        solicitacoesPendentes: solicitacoesPendentes.filter(item => item.status === 'pendente').length,
        solicitacoesRecebidasAguardandoConferencia: solicitacoesPendentes.filter(
          item => item.status === 'recebido',
        ).length,
      },
      obrigacoesAtrasadas: atrasadas.slice(0, 15).map(comNomes),
      proximosVencimentos: proximas.slice(0, 15).map(comNomes),
      processosParados: processosParados.slice(0, 15).map(comNomes),
      tarefasAbertas: tarefasAbertas.slice(0, 15),
      pendenciasPorCliente: [...porCliente.values()].sort(ordenarPendencias).slice(0, 15),
      pendenciasPorResponsavel: [...porResponsavel.values()].sort(ordenarPendencias).slice(0, 15),
    };
  }

  // ── 2. Clientes & Equipe ────────────────────────────────────────────────────

  async function buscarClientes(
    auth: McpAuthContext,
    input: { termo?: string; status?: 'ativo' | 'inativo'; regimeTributario?: string; limite?: number },
  ) {
    const termo = (input.termo || '').trim().toLowerCase();
    const termoDigits = onlyDigits(termo);
    const regime = (input.regimeTributario || '').trim().toLowerCase();
    const limite = Math.min(100, Math.max(1, input.limite ?? 30));

    const snapshot = await db.collection('clientes').where('userId', '==', auth.officeId).get();
    const clientes = snapshot.docs
      .map(doc => ({
        id: doc.id,
        codigo: (doc.get('codigo') as string | null) || null,
        nome_empresa: String(doc.get('nome_empresa') || ''),
        tipoPessoa: (doc.get('tipoPessoa') as string | null) || 'juridica',
        cnpj: (doc.get('cnpj') as string | null) || null,
        cpf: (doc.get('cpf') as string | null) || null,
        regime_tributario: (doc.get('regime_tributario') as string | null) || null,
        atividade: (doc.get('atividade') as string | null) || null,
        estado: (doc.get('estado') as string | null) || null,
        email: (doc.get('email') as string | null) || null,
        telefone: (doc.get('telefone') as string | null) || null,
        status: String(doc.get('status') || 'ativo'),
      }))
      .filter(cliente => {
        if (input.status && cliente.status !== input.status) return false;
        if (regime && String(cliente.regime_tributario || '').toLowerCase() !== regime) return false;
        if (termo) {
          const haystack = `${cliente.nome_empresa} ${cliente.cnpj || ''} ${cliente.cpf || ''} ${cliente.codigo || ''} ${cliente.email || ''}`.toLowerCase();
          const digitsMatch = termoDigits.length >= 3 && (
            onlyDigits(cliente.cnpj || '').includes(termoDigits) ||
            onlyDigits(cliente.cpf || '').includes(termoDigits)
          );
          if (!haystack.includes(termo) && !digitsMatch) return false;
        }
        return true;
      })
      .sort((a, b) => a.nome_empresa.localeCompare(b.nome_empresa));

    return {
      clientes: clientes.slice(0, limite),
      totalEncontrado: clientes.length,
      totalRetornado: Math.min(clientes.length, limite),
      limite,
    };
  }

  async function obterCliente(auth: McpAuthContext, input: { clienteId: string }) {
    const snap = await db.collection('clientes').doc(input.clienteId).get();
    if (!snap.exists || snap.get('userId') !== auth.officeId) {
      throw new Error('Cliente não encontrado no escritório autorizado.');
    }

    const [obrigacoesSnap, processosSnap, docsSubSnap, solicitacoesSnap] = await Promise.all([
      db.collection('obrigacoes').where('userId', '==', auth.officeId).get(),
      db.collection('processos').where('userId', '==', auth.officeId).get(),
      db.collection('clientes').doc(input.clienteId).collection('documentos').get(),
      db.collection('solicitacoes_documentos').where('userId', '==', auth.officeId).get(),
    ]);

    const hoje = todayIso();
    const obrigacoesCliente = obrigacoesSnap.docs.filter(doc => doc.get('clienteId') === input.clienteId);
    const obrigacoesAbertas = obrigacoesCliente.filter(doc => (doc.get('status') || 'pendente') !== 'concluido');
    const obrigacoesAtrasadas = obrigacoesAbertas.filter(
      doc => typeof doc.get('dataVencimento') === 'string' && String(doc.get('dataVencimento')) < hoje,
    );
    const processosAtivos = processosSnap.docs.filter(
      doc => doc.get('clienteId') === input.clienteId && doc.get('status') !== 'concluido',
    );
    const solicitacoesPendentes = solicitacoesSnap.docs.filter(
      doc => doc.get('clienteId') === input.clienteId && doc.get('status') !== 'concluido',
    );

    return {
      cliente: {
        id: snap.id,
        codigo: snap.get('codigo') || null,
        nome_empresa: String(snap.get('nome_empresa') || ''),
        tipoPessoa: snap.get('tipoPessoa') || 'juridica',
        cnpj: snap.get('cnpj') || null,
        cpf: snap.get('cpf') || null,
        inscricao_estadual: snap.get('inscricao_estadual') || null,
        inscricao_municipal: snap.get('inscricao_municipal') || null,
        regime_tributario: snap.get('regime_tributario') || null,
        atividade: snap.get('atividade') || null,
        estado: snap.get('estado') || null,
        contato: snap.get('contato') || null,
        email: snap.get('email') || null,
        telefone: snap.get('telefone') || null,
        observacoes: snap.get('observacoes') || null,
        status: snap.get('status') || 'ativo',
      },
      resumo: {
        obrigacoesTotal: obrigacoesCliente.length,
        obrigacoesAbertas: obrigacoesAbertas.length,
        obrigacoesAtrasadas: obrigacoesAtrasadas.length,
        processosAtivos: processosAtivos.length,
        documentosGed: docsSubSnap.size,
        solicitacoesAbertas: solicitacoesPendentes.length,
      },
    };
  }

  async function criarCliente(
    auth: McpAuthContext,
    input: {
      nome_empresa: string;
      tipoPessoa?: 'juridica' | 'fisica';
      cnpj?: string;
      cpf?: string;
      regime_tributario?: string;
      atividade?: string;
      estado?: string;
      contato?: string;
      email?: string;
      telefone?: string;
      codigo?: string;
      observacoes?: string;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const nome = input.nome_empresa.trim();
    if (!nome) throw new Error('nome_empresa é obrigatório.');

    const existing = await db.collection('clientes').where('userId', '==', auth.officeId).get();
    const docDigits = onlyDigits(input.cnpj || input.cpf || '');
    if (docDigits) {
      const duplicate = existing.docs.find(doc => {
        const cnpj = onlyDigits(String(doc.get('cnpj') || ''));
        const cpf = onlyDigits(String(doc.get('cpf') || ''));
        return (cnpj && cnpj === docDigits) || (cpf && cpf === docDigits);
      });
      if (duplicate) {
        throw new Error(
          `Já existe um cliente com este documento no escritório: "${duplicate.get('nome_empresa')}" (ID: ${duplicate.id}).`,
        );
      }
    }

    const payload: Record<string, unknown> = {
      userId: auth.officeId,
      nome_empresa: nome,
      tipoPessoa: input.tipoPessoa || (input.cpf && !input.cnpj ? 'fisica' : 'juridica'),
      status: 'ativo',
      ...(input.cnpj ? { cnpj: input.cnpj.trim() } : {}),
      ...(input.cpf ? { cpf: input.cpf.trim() } : {}),
      ...(input.regime_tributario ? { regime_tributario: input.regime_tributario.trim() } : {}),
      ...(input.atividade ? { atividade: input.atividade.trim() } : {}),
      ...(input.estado ? { estado: input.estado.trim().toUpperCase().slice(0, 2) } : {}),
      ...(input.contato ? { contato: input.contato.trim() } : {}),
      ...(input.email ? { email: input.email.trim().toLowerCase() } : {}),
      ...(input.telefone ? { telefone: input.telefone.trim() } : {}),
      ...(input.codigo ? { codigo: input.codigo.trim() } : {}),
      ...(input.observacoes ? { observacoes: input.observacoes.trim().slice(0, 2000) } : {}),
    };

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'criar_cliente',
        dados: payload,
        instrucao: 'Mostre os dados ao usuário e confirme antes de chamar criar_cliente novamente com confirmado=true.',
      };
    }

    const ref = await db.collection('clientes').add({
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'criar_cliente', { clienteId: ref.id, nome_empresa: nome });

    return {
      criado: true,
      id: ref.id,
      nome_empresa: nome,
      status: 'ativo',
    };
  }

  async function listarResponsaveis(auth: McpAuthContext) {
    const [funcSnap, deptSnap] = await Promise.all([
      db.collection('funcionarios').where('userId', '==', auth.officeId).get(),
      db.collection('departamentos').where('userId', '==', auth.officeId).get(),
    ]);

    const deptNames = new Map(deptSnap.docs.map(doc => [doc.id, String(doc.get('nome') || '')]));

    const responsaveis = funcSnap.docs
      .map(doc => {
        const departamentoId = (doc.get('departamentoId') as string | null) || null;
        return {
          id: doc.id,
          nome: String(doc.get('nome') || ''),
          cargo: (doc.get('cargo') as string | null) || null,
          email: (doc.get('email') as string | null) || null,
          departamentoId,
          departamento: departamentoId ? deptNames.get(departamentoId) || null : null,
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome));

    const departamentos = deptSnap.docs
      .map(doc => ({
        id: doc.id,
        nome: String(doc.get('nome') || ''),
        liderId: (doc.get('liderId') as string | null) || null,
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    return {
      responsaveis,
      departamentos,
      totalResponsaveis: responsaveis.length,
      totalDepartamentos: departamentos.length,
    };
  }

  // ── 3. Obrigações & Guias ───────────────────────────────────────────────────

  async function resumoObrigacoes(auth: McpAuthContext, input: { dias?: number }) {
    const dias = Math.min(90, Math.max(1, input.dias ?? 7));
    const hoje = todayIso();
    const ate = somarDias(hoje, dias);

    const snapshot = await db.collection('obrigacoes').where('userId', '==', auth.officeId).get();
    const emAberto = snapshot.docs
      .map(doc => ({
        id: doc.id,
        titulo: String(doc.get('titulo') || ''),
        clienteId: (doc.get('clienteId') as string | null) || null,
        competencia: (doc.get('mesCompetencia') || doc.get('competencia') || null) as string | null,
        dataVencimento: (doc.get('dataVencimento') as string | null) || null,
        dataMeta: (doc.get('dataMeta') as string | null) || null,
        status: String(doc.get('status') || 'pendente'),
        prioridade: String(doc.get('prioridade') || 'media'),
        aguardandoCliente: doc.get('aguardandoCliente') === true,
      }))
      .filter(item => item.status !== 'concluido');

    const nomesClientes = await loadClientNames(
      auth.officeId,
      emAberto.map(item => item.clienteId || ''),
    );
    const comCliente = (item: typeof emAberto[number]) => ({
      ...item,
      cliente: item.clienteId ? nomesClientes.get(item.clienteId) || null : null,
    });
    const porVencimento = (a: typeof emAberto[number], b: typeof emAberto[number]) =>
      String(a.dataVencimento || '9999-12-31').localeCompare(String(b.dataVencimento || '9999-12-31'));

    const atrasadas = emAberto.filter(item => item.dataVencimento && item.dataVencimento < hoje).sort(porVencimento);
    const vencendoHoje = emAberto.filter(item => item.dataVencimento === hoje).sort(porVencimento);
    const proximas = emAberto
      .filter(item => item.dataVencimento && item.dataVencimento >= hoje && item.dataVencimento <= ate)
      .sort(porVencimento);
    const aguardandoCliente = emAberto
      .filter(item => item.status === 'aguardando_cliente' || item.aguardandoCliente)
      .sort(porVencimento);

    return {
      dataReferencia: hoje,
      dias,
      totalEmAberto: emAberto.length,
      totalAtrasadas: atrasadas.length,
      totalVencendoHoje: vencendoHoje.length,
      totalProximas: proximas.length,
      totalAguardandoCliente: aguardandoCliente.length,
      atrasadas: atrasadas.slice(0, 20).map(comCliente),
      proximas: proximas.slice(0, 20).map(comCliente),
      aguardandoCliente: aguardandoCliente.slice(0, 20).map(comCliente),
    };
  }

  async function listarObrigacoes(
    auth: McpAuthContext,
    input: {
      clienteId?: string;
      status?: 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'concluido';
      competencia?: string;
      de?: string;
      ate?: string;
      prioridade?: 'baixa' | 'media' | 'alta' | 'critico';
      responsavelId?: string;
      departamento?: string;
      somenteAtrasadas?: boolean;
      limite?: number;
    },
  ) {
    if (input.clienteId) await assertClient(input.clienteId, auth.officeId);
    const hoje = todayIso();
    const limite = Math.min(100, Math.max(1, input.limite ?? 50));
    const deptFilter = (input.departamento || '').trim().toLowerCase();

    const snapshot = await db.collection('obrigacoes').where('userId', '==', auth.officeId).get();
    const todas = snapshot.docs
      .map(doc => ({
        id: doc.id,
        titulo: String(doc.get('titulo') || ''),
        clienteId: (doc.get('clienteId') as string | null) || null,
        responsavelId: (doc.get('responsavelId') as string | null) || null,
        mesCompetencia: (doc.get('mesCompetencia') || doc.get('competencia') || null) as string | null,
        dataVencimento: (doc.get('dataVencimento') as string | null) || null,
        dataMeta: (doc.get('dataMeta') as string | null) || null,
        status: String(doc.get('status') || 'pendente'),
        prioridade: String(doc.get('prioridade') || 'media'),
        departamentoPrincipal: (doc.get('departamentoPrincipal') as string | null) || null,
        aguardandoCliente: doc.get('aguardandoCliente') === true,
        idProtocolo: (doc.get('idProtocolo') as string | null) || null,
        exibirPortalCliente: doc.get('exibirPortalCliente') === true,
        pagoPeloCliente: doc.get('pagoPeloCliente') === true,
      }))
      .filter(item => {
        if (input.status && item.status !== input.status) return false;
        if (input.clienteId && item.clienteId !== input.clienteId) return false;
        if (input.competencia && item.mesCompetencia !== input.competencia) return false;
        if (input.de && (!item.dataVencimento || item.dataVencimento < input.de)) return false;
        if (input.ate && (!item.dataVencimento || item.dataVencimento > input.ate)) return false;
        if (input.prioridade && item.prioridade !== input.prioridade) return false;
        if (input.responsavelId && item.responsavelId !== input.responsavelId) return false;
        if (deptFilter && String(item.departamentoPrincipal || '').toLowerCase() !== deptFilter) return false;
        if (input.somenteAtrasadas && !(item.status !== 'concluido' && item.dataVencimento && item.dataVencimento < hoje)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => String(a.dataVencimento || '9999-12-31').localeCompare(String(b.dataVencimento || '9999-12-31')));

    const selecionadas = todas.slice(0, limite);
    const nomesClientes = await loadClientNames(
      auth.officeId,
      selecionadas.map(item => item.clienteId || ''),
    );

    return {
      obrigacoes: selecionadas.map(item => ({
        ...item,
        cliente: item.clienteId ? nomesClientes.get(item.clienteId) || null : null,
      })),
      totalEncontrado: todas.length,
      totalRetornado: selecionadas.length,
      limite,
    };
  }

  async function listarGuiasObrigacoes(
    auth: McpAuthContext,
    input: {
      clienteId?: string;
      competencia?: string;
      status?: 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'concluido';
      somenteSemDocumento?: boolean;
      limite?: number;
    },
  ) {
    if (input.clienteId) await assertClient(input.clienteId, auth.officeId);
    const limite = Math.min(100, Math.max(1, input.limite ?? 50));

    const snapshot = await db.collection('obrigacoes').where('userId', '==', auth.officeId).get();
    const todas = snapshot.docs
      .map(doc => {
        const linkDocumento = (doc.get('linkDocumento') as string | null) || null;
        const comprovanteUrl = (doc.get('comprovanteUrl') as string | null) || null;
        const anexos = Array.isArray(doc.get('anexos')) ? doc.get('anexos') : [];
        const historicoGuias = Array.isArray(doc.get('historicoGuias')) ? doc.get('historicoGuias') : [];
        const guiasComplementares = Array.isArray(doc.get('guiasComplementares')) ? doc.get('guiasComplementares') : [];
        return {
          id: doc.id,
          titulo: String(doc.get('titulo') || ''),
          clienteId: (doc.get('clienteId') as string | null) || null,
          competencia: (doc.get('mesCompetencia') || doc.get('competencia') || null) as string | null,
          dataVencimento: (doc.get('dataVencimento') as string | null) || null,
          status: String(doc.get('status') || 'pendente'),
          tipoDocumento: (doc.get('tipoDocumento') as string | null) || null,
          linkDocumento,
          comprovanteUrl,
          anexos: anexos.length,
          historicoGuias: historicoGuias.length,
          guiasComplementares: guiasComplementares.length,
          temDocumento: Boolean(
            linkDocumento || comprovanteUrl || anexos.length || historicoGuias.length || guiasComplementares.length,
          ),
        };
      })
      .filter(guia =>
        (!input.clienteId || guia.clienteId === input.clienteId) &&
        (!input.competencia || guia.competencia === input.competencia) &&
        (!input.status || guia.status === input.status) &&
        (!input.somenteSemDocumento || !guia.temDocumento),
      )
      .sort((a, b) => String(a.dataVencimento || '9999-12-31').localeCompare(String(b.dataVencimento || '9999-12-31')));

    const selecionadas = todas.slice(0, limite);
    const nomesClientes = await loadClientNames(
      auth.officeId,
      selecionadas.map(item => item.clienteId || ''),
    );

    return {
      guias: selecionadas.map(item => ({
        ...item,
        cliente: item.clienteId ? nomesClientes.get(item.clienteId) || null : null,
      })),
      totalEncontrado: todas.length,
      totalRetornado: selecionadas.length,
      limite,
    };
  }

  async function atualizarObrigacao(
    auth: McpAuthContext,
    input: {
      obrigacaoId: string;
      status?: 'pendente' | 'em_andamento' | 'aguardando_cliente';
      dataVencimento?: string;
      prioridade?: 'baixa' | 'media' | 'alta' | 'critico';
      responsavelId?: string | null;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('obrigacoes').doc(input.obrigacaoId);
    const atual = await ref.get();
    if (!atual.exists || atual.get('userId') !== auth.officeId) {
      throw new Error('Obrigação não encontrada no escritório autorizado.');
    }

    const alteracoes: Record<string, unknown> = {};
    if (input.status !== undefined) alteracoes.status = input.status;
    if (input.dataVencimento !== undefined) alteracoes.dataVencimento = input.dataVencimento;
    if (input.prioridade !== undefined) alteracoes.prioridade = input.prioridade;
    if (input.responsavelId !== undefined) {
      if (input.responsavelId) await assertResponsavel(input.responsavelId, auth.officeId);
      alteracoes.responsavelId = input.responsavelId;
    }

    if (!Object.keys(alteracoes).length) {
      throw new Error('Informe ao menos um campo para atualizar (status, dataVencimento, prioridade ou responsavelId).');
    }

    const clienteId = atual.get('clienteId');
    const cliente = clienteId ? await assertClient(String(clienteId), auth.officeId) : null;

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'atualizar_obrigacao',
        obrigacaoId: ref.id,
        titulo: String(atual.get('titulo') || ''),
        cliente: cliente?.nome_empresa || null,
        antes: {
          status: atual.get('status') || 'pendente',
          dataVencimento: atual.get('dataVencimento') || null,
          prioridade: atual.get('prioridade') || 'media',
          responsavelId: atual.get('responsavelId') || null,
        },
        depois: alteracoes,
        instrucao: 'Confirme as alterações com o usuário e chame atualizar_obrigacao com confirmado=true.',
      };
    }

    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.status !== undefined) updates.status = input.status;
    if (input.dataVencimento !== undefined) updates.dataVencimento = input.dataVencimento;
    if (input.prioridade !== undefined) updates.prioridade = input.prioridade;
    if (input.responsavelId !== undefined) {
      updates.responsavelId = input.responsavelId ? input.responsavelId : deleteField();
    }
    if (atual.get('status') === 'concluido' && input.status) {
      updates.concluidoEm = deleteField();
      updates.concluidoPor = deleteField();
    }

    await ref.update(updates);
    await registerAudit(auth, 'atualizar_obrigacao', {
      obrigacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      clienteId: clienteId || null,
      alteracoes,
    });

    return {
      atualizado: true,
      obrigacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      alteracoes,
    };
  }

  async function concluirObrigacao(
    auth: McpAuthContext,
    input: { obrigacaoId: string; confirmado?: boolean },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('obrigacoes').doc(input.obrigacaoId);
    const atual = await ref.get();
    if (!atual.exists || atual.get('userId') !== auth.officeId) {
      throw new Error('Obrigação não encontrada no escritório autorizado.');
    }

    const clienteId = atual.get('clienteId');
    const cliente = clienteId ? await assertClient(String(clienteId), auth.officeId) : null;

    if (atual.get('status') === 'concluido') {
      return {
        obrigacaoId: ref.id,
        titulo: String(atual.get('titulo') || ''),
        cliente: cliente?.nome_empresa || null,
        jaConcluida: true,
        alterado: false,
      };
    }

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'concluir_obrigacao',
        obrigacaoId: ref.id,
        titulo: String(atual.get('titulo') || ''),
        cliente: cliente?.nome_empresa || null,
        competencia: atual.get('mesCompetencia') || atual.get('competencia') || null,
        dataVencimento: atual.get('dataVencimento') || null,
        statusAtual: atual.get('status') || 'pendente',
        instrucao: 'Confirme com o usuário e chame concluir_obrigacao com confirmado=true.',
      };
    }

    const concluidoEm = new Date().toISOString();
    await ref.update({
      status: 'concluido',
      concluidoEm,
      concluidoPor: auth.operatorName,
      concluidoPorId: auth.operatorUid,
      concluidoVia: 'mcp-calc',
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'concluir_obrigacao', {
      obrigacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      clienteId: clienteId || null,
    });

    return {
      alterado: true,
      obrigacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      cliente: cliente?.nome_empresa || null,
      status: 'concluido',
      concluidoEm,
      concluidoPor: auth.operatorName,
    };
  }

  async function protocolarObrigacao(
    auth: McpAuthContext,
    input: { obrigacaoId: string; enviarAoPortal: boolean; confirmado?: boolean },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('obrigacoes').doc(input.obrigacaoId);
    const atual = await ref.get();
    if (!atual.exists || atual.get('userId') !== auth.officeId) {
      throw new Error('Obrigação não encontrada no escritório autorizado.');
    }
    if (atual.get('idProtocolo')) {
      throw new Error(`Esta obrigação já possui protocolo (${atual.get('idProtocolo')}).`);
    }
    if (input.enviarAoPortal && !atual.get('linkDocumento')) {
      throw new Error('Não há documento/guia vinculado para enviar ao Portal do Cliente.');
    }

    const clienteId = atual.get('clienteId');
    const cliente = clienteId ? await assertClient(String(clienteId), auth.officeId) : null;

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'protocolar_obrigacao',
        obrigacaoId: ref.id,
        titulo: String(atual.get('titulo') || ''),
        cliente: cliente?.nome_empresa || null,
        competencia: atual.get('mesCompetencia') || atual.get('competencia') || null,
        arquivoVinculado: Boolean(atual.get('linkDocumento')),
        enviarAoPortal: input.enviarAoPortal,
        instrucao: 'Confirme com o usuário se deseja gerar o protocolo e se deve publicar no Portal do Cliente, depois chame com confirmado=true.',
      };
    }

    const concluidoEm = new Date().toISOString();
    const idProtocolo = `PROT-MCP-${Date.now()}-${ref.id.slice(0, 4).toUpperCase()}`;
    await ref.update({
      status: 'concluido',
      concluidoEm,
      concluidoPor: auth.operatorName,
      concluidoPorId: auth.operatorUid,
      concluidoVia: 'mcp-calc',
      idProtocolo,
      protocoladoPor: auth.operatorName,
      protocoladoPorId: auth.operatorUid,
      exibirPortalCliente: input.enviarAoPortal,
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'protocolar_obrigacao', {
      obrigacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      clienteId: clienteId || null,
      enviarAoPortal: input.enviarAoPortal,
      idProtocolo,
    });

    return {
      protocolado: true,
      obrigacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      cliente: cliente?.nome_empresa || null,
      idProtocolo,
      concluidoEm,
      enviadoAoPortal: input.enviarAoPortal,
    };
  }

  // ── 4. Processos (Workflows) ────────────────────────────────────────────────

  async function listarProcessos(
    auth: McpAuthContext,
    input: {
      status?: 'pendente' | 'em_andamento' | 'concluido' | 'suspenso';
      clienteId?: string;
      responsavelId?: string;
      categoria?: string;
      limite?: number;
    },
  ) {
    if (input.clienteId) await assertClient(input.clienteId, auth.officeId);
    const limite = Math.min(100, Math.max(1, input.limite ?? 50));
    const catFilter = (input.categoria || '').trim().toLowerCase();

    const snapshot = await db.collection('processos').where('userId', '==', auth.officeId).get();
    const todos = snapshot.docs
      .map(doc => {
        const etapas = Array.isArray(doc.get('etapas')) ? doc.get('etapas') : [];
        const concluidas = etapas.filter((etapa: { concluido?: boolean }) => etapa?.concluido === true).length;
        return {
          id: doc.id,
          titulo: String(doc.get('titulo') || ''),
          categoria: (doc.get('categoria') as string | null) || null,
          clienteId: (doc.get('clienteId') as string | null) || null,
          status: String(doc.get('status') || 'em_andamento'),
          responsavelId: (doc.get('responsavelId') as string | null) || null,
          dataEntregaEstimada: (doc.get('dataEntregaEstimada') as string | null) || null,
          exibirPortalCliente: doc.get('exibirPortalCliente') === true,
          progresso: etapas.length ? `${concluidas}/${etapas.length}` : '0/0',
          etapas,
        };
      })
      .filter(processo =>
        (!input.status || processo.status === input.status) &&
        (!input.clienteId || processo.clienteId === input.clienteId) &&
        (!input.responsavelId || processo.responsavelId === input.responsavelId) &&
        (!catFilter || String(processo.categoria || '').toLowerCase().includes(catFilter)),
      );

    const selecionados = todos.slice(0, limite);
    const nomesClientes = await loadClientNames(
      auth.officeId,
      selecionados.map(item => item.clienteId || ''),
    );

    return {
      processos: selecionados.map(item => ({
        ...item,
        cliente: item.clienteId ? nomesClientes.get(item.clienteId) || null : null,
      })),
      totalEncontrado: todos.length,
      totalRetornado: selecionados.length,
      limite,
    };
  }

  async function criarProcesso(
    auth: McpAuthContext,
    input: {
      clienteId: string;
      titulo: string;
      categoria?: string;
      responsavelId?: string;
      dataEntregaEstimada?: string;
      exibirPortalCliente?: boolean;
      etapas: Array<{ titulo: string; instrucoes?: string; diasEstimados?: number }>;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const cliente = await assertClient(input.clienteId, auth.officeId);
    if (cliente.status === 'inativo') {
      throw new Error('Não é permitido criar processo para cliente inativo.');
    }
    if (input.responsavelId) {
      await assertResponsavel(input.responsavelId, auth.officeId);
    }

    const titulo = input.titulo.trim();
    const etapasNormalizadas = input.etapas.map((etapa, index) => ({
      id: randomUUID(),
      titulo: etapa.titulo.trim(),
      concluido: false,
      ordem: index + 1,
      checklist: [],
      ...(etapa.instrucoes?.trim() ? { instrucoes: etapa.instrucoes.trim().slice(0, 2000) } : {}),
      ...(etapa.diasEstimados !== undefined ? { diasEstimados: etapa.diasEstimados } : {}),
    }));

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'criar_processo',
        cliente: cliente.nome_empresa,
        titulo,
        categoria: input.categoria || null,
        responsavelId: input.responsavelId || null,
        dataEntregaEstimada: input.dataEntregaEstimada || null,
        exibirPortalCliente: input.exibirPortalCliente ?? false,
        etapas: etapasNormalizadas.map(etapa => ({ ordem: etapa.ordem, titulo: etapa.titulo, diasEstimados: etapa.diasEstimados })),
        instrucao: 'Confirme o processo com o usuário e chame criar_processo novamente com confirmado=true.',
      };
    }

    const ref = await db.collection('processos').add({
      titulo,
      clienteId: cliente.id,
      ...(input.categoria?.trim() ? { categoria: input.categoria.trim() } : {}),
      ...(input.responsavelId ? { responsavelId: input.responsavelId } : {}),
      ...(input.dataEntregaEstimada ? { dataEntregaEstimada: input.dataEntregaEstimada } : {}),
      exibirPortalCliente: input.exibirPortalCliente ?? false,
      etapas: etapasNormalizadas,
      status: 'em_andamento',
      userId: auth.officeId,
      createdBy: auth.operatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await registerAudit(auth, 'criar_processo', {
      processoId: ref.id,
      titulo,
      clienteId: cliente.id,
      clienteNome: cliente.nome_empresa,
    });

    return {
      criado: true,
      id: ref.id,
      titulo,
      cliente: cliente.nome_empresa,
      status: 'em_andamento',
      totalEtapas: etapasNormalizadas.length,
    };
  }

  async function atualizarProcesso(
    auth: McpAuthContext,
    input: {
      processoId: string;
      status?: 'em_andamento' | 'concluido' | 'suspenso';
      responsavelId?: string;
      dataEntregaEstimada?: string;
      parecerRelatorio?: string;
      exibirPortalCliente?: boolean;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('processos').doc(input.processoId);
    const current = await ref.get();
    if (!current.exists || current.get('userId') !== auth.officeId) {
      throw new Error('Processo não encontrado no escritório autorizado.');
    }

    const alteracoes: Record<string, unknown> = {};
    if (input.status !== undefined) alteracoes.status = input.status;
    if (input.responsavelId !== undefined) {
      await assertResponsavel(input.responsavelId, auth.officeId);
      alteracoes.responsavelId = input.responsavelId;
    }
    if (input.dataEntregaEstimada !== undefined) alteracoes.dataEntregaEstimada = input.dataEntregaEstimada;
    if (input.parecerRelatorio !== undefined) alteracoes.parecerRelatorio = input.parecerRelatorio.trim();
    if (input.exibirPortalCliente !== undefined) alteracoes.exibirPortalCliente = input.exibirPortalCliente;

    if (!Object.keys(alteracoes).length) {
      throw new Error('Informe ao menos um campo para atualizar no processo.');
    }

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'atualizar_processo',
        processoId: ref.id,
        titulo: String(current.get('titulo') || ''),
        statusAtual: current.get('status') || 'em_andamento',
        alteracoes,
        instrucao: 'Confirme as alterações com o usuário e chame atualizar_processo com confirmado=true.',
      };
    }

    await ref.update({
      ...alteracoes,
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'atualizar_processo', {
      processoId: ref.id,
      titulo: String(current.get('titulo') || ''),
      alteracoes,
    });

    return {
      atualizado: true,
      processoId: ref.id,
      titulo: String(current.get('titulo') || ''),
      alteracoes,
    };
  }

  async function concluirEtapaProcesso(
    auth: McpAuthContext,
    input: { processoId: string; etapa: string; confirmado?: boolean },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('processos').doc(input.processoId);
    const current = await ref.get();
    if (!current.exists || current.get('userId') !== auth.officeId) {
      throw new Error('Processo não encontrado no escritório autorizado.');
    }

    const needle = input.etapa.trim().toLowerCase();
    const etapas = Array.isArray(current.get('etapas')) ? [...current.get('etapas')] : [];
    const matches = etapas
      .map((etapa: { id?: string; titulo?: string; concluido?: boolean }, index: number) => ({ etapa, index }))
      .filter(
        ({ etapa }) =>
          String(etapa?.id || '').toLowerCase() === needle ||
          String(etapa?.titulo || '').trim().toLowerCase() === needle,
      );

    if (matches.length !== 1) {
      throw new Error(
        matches.length
          ? 'Mais de uma etapa corresponde ao texto informado; informe o ID exato da etapa.'
          : 'Etapa não encontrada neste processo.',
      );
    }

    const { etapa, index } = matches[0];
    if (etapa.concluido === true) {
      return {
        processoId: ref.id,
        etapa: etapa.titulo || etapa.id,
        jaConcluida: true,
        alterado: false,
      };
    }

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'concluir_etapa_processo',
        processoId: ref.id,
        processo: String(current.get('titulo') || ''),
        etapa: etapa.titulo || etapa.id,
        etapaId: etapa.id || null,
        instrucao: 'Confirme com o usuário e chame concluir_etapa_processo com confirmado=true.',
      };
    }

    etapas[index] = {
      ...etapa,
      concluido: true,
      concluidoEm: new Date().toISOString(),
      concluidoPor: auth.operatorUid,
    };
    const processoConcluido = etapas.length > 0 && etapas.every((item: { concluido?: boolean }) => item.concluido === true);

    await ref.update({
      etapas,
      status: processoConcluido ? 'concluido' : (current.get('status') || 'em_andamento'),
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'concluir_etapa_processo', {
      processoId: ref.id,
      etapa: etapa.titulo || etapa.id,
      processoConcluido,
    });

    return {
      alterado: true,
      processoId: ref.id,
      etapaConcluida: etapa.titulo || etapa.id,
      processoConcluido,
    };
  }

  // ── 5. GED (Documentos do Cliente) ──────────────────────────────────────────

  async function listarDocumentosCliente(
    auth: McpAuthContext,
    input: { clienteId: string; categoria?: string; limite?: number },
  ) {
    const cliente = await assertClient(input.clienteId, auth.officeId);
    const limite = Math.min(100, Math.max(1, input.limite ?? 50));
    const catFilter = (input.categoria || '').trim().toLowerCase();

    const [subSnap, rootSnap] = await Promise.all([
      db.collection('clientes').doc(input.clienteId).collection('documentos').get(),
      db.collection('documentos').where('userId', '==', auth.officeId).get(),
    ]);

    const byId = new Map<string, Record<string, unknown>>();
    for (const doc of subSnap.docs) {
      if (doc.get('userId') && doc.get('userId') !== auth.officeId) continue;
      byId.set(doc.id, {
        id: doc.id,
        nome: String(doc.get('nome') || 'Documento sem nome'),
        categoria: doc.get('categoria') || null,
        tipo: doc.get('tipo') || null,
        tamanho: doc.get('tamanho') || null,
        dataVencimento: doc.get('dataVencimento') || null,
        url: doc.get('url') || null,
      });
    }
    for (const doc of rootSnap.docs) {
      if (doc.get('clienteId') !== input.clienteId || byId.has(doc.id)) continue;
      byId.set(doc.id, {
        id: doc.id,
        nome: String(doc.get('nome') || 'Documento sem nome'),
        categoria: doc.get('categoria') || null,
        tipo: doc.get('tipo') || null,
        tamanho: doc.get('tamanho') || null,
        dataVencimento: doc.get('dataVencimento') || null,
        url: doc.get('url') || null,
      });
    }

    const documentos = [...byId.values()]
      .filter(doc => !catFilter || String(doc.categoria || '').toLowerCase().includes(catFilter))
      .sort((a, b) => String(a.nome).localeCompare(String(b.nome)));

    return {
      cliente: cliente.nome_empresa,
      clienteId: cliente.id,
      documentos: documentos.slice(0, limite),
      totalEncontrado: documentos.length,
      totalRetornado: Math.min(documentos.length, limite),
      limite,
    };
  }

  // ── 6. Financeiro (Contas, Movimentações e DRE) ─────────────────────────────

  async function resumoFinanceiro(
    auth: McpAuthContext,
    input: { de?: string; ate?: string; regime?: 'competencia' | 'caixa'; diasAlerta?: number },
  ) {
    const hoje = todayIso();
    const diasAlerta = Math.min(90, Math.max(1, input.diasAlerta ?? 7));
    const ateAlerta = somarDias(hoje, diasAlerta);
    const regime = input.regime || 'competencia';
    const inicioPadrao = `${hoje.slice(0, 7)}-01`;
    const de = input.de || inicioPadrao;
    const ate = input.ate || `${hoje.slice(0, 7)}-31`;

    const [contasSnap, movsSnap, configSnap] = await Promise.all([
      db.collection('contas').where('userId', '==', auth.officeId).get(),
      db.collection('movimentacoes').where('userId', '==', auth.officeId).get(),
      db.collection('financeiro_config').doc(auth.officeId).get(),
    ]);

    const movs = movsSnap.docs.map(doc => ({
      id: doc.id,
      contaId: (doc.get('contaId') as string | null) || null,
      tipo: (doc.get('tipo') === 'despesa' ? 'despesa' : 'receita') as 'receita' | 'despesa',
      descricao: String(doc.get('descricao') || ''),
      valor: Number(doc.get('valor') || 0),
      categoria: String(doc.get('categoria') || 'Outros'),
      centroCusto: (doc.get('centroCusto') as string | null) || null,
      dataVencimento: String(doc.get('dataVencimento') || ''),
      dataPagamento: (doc.get('dataPagamento') as string | null) || null,
      status: (doc.get('status') === 'pago' ? 'pago' : 'pendente') as 'pendente' | 'pago',
    }));

    const contas = contasSnap.docs
      .map(doc => {
        const saldoInicial = Number(doc.get('saldoInicial') || 0);
        const pagasNaConta = movs.filter(m => m.contaId === doc.id && m.status === 'pago');
        const delta = pagasNaConta.reduce(
          (acc, m) => acc + (m.tipo === 'receita' ? m.valor : -m.valor),
          0,
        );
        return {
          id: doc.id,
          nome: String(doc.get('nome') || ''),
          tipo: String(doc.get('tipo') || 'corrente'),
          saldoInicial: roundCurrency(saldoInicial),
          saldoAtual: roundCurrency(saldoInicial + delta),
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome));

    const saldoTotalContas = roundCurrency(contas.reduce((acc, conta) => acc + conta.saldoAtual, 0));

    const movsPeriodo = movs.filter(m => {
      if (regime === 'caixa') {
        if (m.status !== 'pago' || !m.dataPagamento) return false;
        return m.dataPagamento >= de && m.dataPagamento <= ate;
      }
      return m.dataVencimento >= de && m.dataVencimento <= ate;
    });

    const receitasPeriodo = roundCurrency(
      movsPeriodo.filter(m => m.tipo === 'receita').reduce((acc, m) => acc + m.valor, 0),
    );
    const despesasPeriodo = roundCurrency(
      movsPeriodo.filter(m => m.tipo === 'despesa').reduce((acc, m) => acc + m.valor, 0),
    );

    const pendentes = movs.filter(m => m.status === 'pendente');
    const aReceberVencidas = pendentes.filter(m => m.tipo === 'receita' && m.dataVencimento && m.dataVencimento < hoje);
    const aPagarVencidas = pendentes.filter(m => m.tipo === 'despesa' && m.dataVencimento && m.dataVencimento < hoje);
    const vencendoProximosDias = pendentes
      .filter(m => m.dataVencimento && m.dataVencimento >= hoje && m.dataVencimento <= ateAlerta)
      .sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));

    // DRE simplificado por grupo
    const categoryGroupMap = new Map<string, string>(Object.entries(DEFAULT_DRE_CATEGORY_GROUPS));
    const customCategories = configSnap.exists ? configSnap.get('categorias') : null;
    if (Array.isArray(customCategories)) {
      for (const cat of customCategories) {
        if (cat?.nome && cat?.grupoDRE) {
          categoryGroupMap.set(String(cat.nome).trim().toLowerCase(), String(cat.grupoDRE));
        }
      }
    }

    const dreGrupos: Record<string, number> = {
      receita_bruta: 0,
      impostos_receita: 0,
      despesas_pessoal: 0,
      despesas_operacionais: 0,
      outros_receitas: 0,
      outros_despesas: 0,
    };

    for (const m of movsPeriodo) {
      const grupo = categoryGroupMap.get(m.categoria.trim().toLowerCase());
      if (m.tipo === 'receita') {
        if (grupo === 'receita_bruta') dreGrupos.receita_bruta += m.valor;
        else dreGrupos.outros_receitas += m.valor;
      } else if (grupo && grupo in dreGrupos) {
        dreGrupos[grupo] += m.valor;
      } else {
        dreGrupos.outros_despesas += m.valor;
      }
    }

    const receitaLiquida = dreGrupos.receita_bruta - dreGrupos.impostos_receita;
    const resultadoOperacional = receitaLiquida - dreGrupos.despesas_pessoal - dreGrupos.despesas_operacionais;
    const resultadoLiquido = resultadoOperacional + dreGrupos.outros_receitas - dreGrupos.outros_despesas;

    return {
      dataReferencia: hoje,
      periodo: { de, ate, regime },
      contas,
      saldoTotalContas,
      periodoResumo: {
        receitas: receitasPeriodo,
        despesas: despesasPeriodo,
        resultado: roundCurrency(receitasPeriodo - despesasPeriodo),
        totalLancamentos: movsPeriodo.length,
      },
      inadimplenciaEPendencias: {
        totalAReceberVencido: roundCurrency(aReceberVencidas.reduce((acc, m) => acc + m.valor, 0)),
        quantidadeAReceberVencido: aReceberVencidas.length,
        totalAPagarVencido: roundCurrency(aPagarVencidas.reduce((acc, m) => acc + m.valor, 0)),
        quantidadeAPagarVencido: aPagarVencidas.length,
        vencendoProximosDias: vencendoProximosDias.slice(0, 15),
      },
      dreSimplificado: {
        receitaBruta: roundCurrency(dreGrupos.receita_bruta),
        impostosSobreReceita: roundCurrency(dreGrupos.impostos_receita),
        receitaLiquida: roundCurrency(receitaLiquida),
        despesasPessoal: roundCurrency(dreGrupos.despesas_pessoal),
        despesasOperacionais: roundCurrency(dreGrupos.despesas_operacionais),
        outrasReceitas: roundCurrency(dreGrupos.outros_receitas),
        outrasDespesas: roundCurrency(dreGrupos.outros_despesas),
        resultadoLiquido: roundCurrency(resultadoLiquido),
      },
    };
  }

  async function listarMovimentacoesFinanceiras(
    auth: McpAuthContext,
    input: {
      tipo?: 'receita' | 'despesa';
      status?: 'pendente' | 'pago';
      contaId?: string;
      categoria?: string;
      centroCusto?: string;
      de?: string;
      ate?: string;
      somenteVencidas?: boolean;
      limite?: number;
    },
  ) {
    const hoje = todayIso();
    const limite = Math.min(100, Math.max(1, input.limite ?? 50));
    const catFilter = (input.categoria || '').trim().toLowerCase();
    const ccFilter = (input.centroCusto || '').trim().toLowerCase();

    const [movsSnap, contasSnap] = await Promise.all([
      db.collection('movimentacoes').where('userId', '==', auth.officeId).get(),
      db.collection('contas').where('userId', '==', auth.officeId).get(),
    ]);

    const contasMap = new Map(contasSnap.docs.map(doc => [doc.id, String(doc.get('nome') || '')]));

    const filtradas = movsSnap.docs
      .map(doc => {
        const contaId = (doc.get('contaId') as string | null) || null;
        return {
          id: doc.id,
          tipo: (doc.get('tipo') === 'despesa' ? 'despesa' : 'receita') as 'receita' | 'despesa',
          descricao: String(doc.get('descricao') || ''),
          valor: roundCurrency(Number(doc.get('valor') || 0)),
          categoria: String(doc.get('categoria') || ''),
          centroCusto: (doc.get('centroCusto') as string | null) || null,
          contaId,
          conta: contaId ? contasMap.get(contaId) || null : null,
          dataVencimento: String(doc.get('dataVencimento') || ''),
          dataPagamento: (doc.get('dataPagamento') as string | null) || null,
          status: (doc.get('status') === 'pago' ? 'pago' : 'pendente') as 'pendente' | 'pago',
        };
      })
      .filter(m => {
        if (input.tipo && m.tipo !== input.tipo) return false;
        if (input.status && m.status !== input.status) return false;
        if (input.contaId && m.contaId !== input.contaId) return false;
        if (catFilter && !m.categoria.toLowerCase().includes(catFilter)) return false;
        if (ccFilter && !String(m.centroCusto || '').toLowerCase().includes(ccFilter)) return false;
        if (input.de && m.dataVencimento < input.de) return false;
        if (input.ate && m.dataVencimento > input.ate) return false;
        if (input.somenteVencidas && !(m.status === 'pendente' && m.dataVencimento < hoje)) return false;
        return true;
      })
      .sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));

    const totalValor = roundCurrency(
      filtradas.reduce((acc, m) => acc + (m.tipo === 'receita' ? m.valor : -m.valor), 0),
    );

    return {
      movimentacoes: filtradas.slice(0, limite),
      totalEncontrado: filtradas.length,
      totalRetornado: Math.min(filtradas.length, limite),
      saldoFiltrado: totalValor,
      limite,
    };
  }

  async function criarMovimentacaoFinanceira(
    auth: McpAuthContext,
    input: {
      tipo: 'receita' | 'despesa';
      descricao: string;
      valor: number;
      categoria: string;
      dataVencimento: string;
      status?: 'pendente' | 'pago';
      dataPagamento?: string;
      contaId?: string;
      centroCusto?: string;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    if (!Number.isFinite(input.valor) || input.valor <= 0) {
      throw new Error('O valor deve ser maior que zero.');
    }

    let contaNome: string | null = null;
    if (input.contaId) {
      const contaSnap = await db.collection('contas').doc(input.contaId).get();
      if (!contaSnap.exists || contaSnap.get('userId') !== auth.officeId) {
        throw new Error('Conta bancária não encontrada no escritório autorizado.');
      }
      contaNome = String(contaSnap.get('nome') || '');
    }

    const status = input.status || 'pendente';
    const dataPagamento = status === 'pago' ? (input.dataPagamento || todayIso()) : undefined;
    const payload: Record<string, unknown> = {
      userId: auth.officeId,
      tipo: input.tipo,
      descricao: input.descricao.trim(),
      valor: roundCurrency(input.valor),
      categoria: input.categoria.trim(),
      dataVencimento: input.dataVencimento,
      status,
      ...(dataPagamento ? { dataPagamento } : {}),
      ...(input.contaId ? { contaId: input.contaId } : {}),
      ...(input.centroCusto?.trim() ? { centroCusto: input.centroCusto.trim() } : {}),
    };

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'criar_movimentacao_financeira',
        dados: { ...payload, conta: contaNome },
        instrucao: 'Confirme o lançamento financeiro com o usuário e chame criar_movimentacao_financeira com confirmado=true.',
      };
    }

    const ref = await db.collection('movimentacoes').add({
      ...payload,
      createdAt: serverTimestamp(),
    });
    await registerAudit(auth, 'criar_movimentacao_financeira', {
      movimentacaoId: ref.id,
      tipo: input.tipo,
      descricao: payload.descricao,
      valor: payload.valor,
    });

    return {
      criado: true,
      id: ref.id,
      ...payload,
      conta: contaNome,
    };
  }

  async function baixarMovimentacaoFinanceira(
    auth: McpAuthContext,
    input: {
      movimentacaoId: string;
      status?: 'pago' | 'pendente';
      dataPagamento?: string;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('movimentacoes').doc(input.movimentacaoId);
    const atual = await ref.get();
    if (!atual.exists || atual.get('userId') !== auth.officeId) {
      throw new Error('Movimentação financeira não encontrada no escritório autorizado.');
    }

    const novoStatus = input.status || 'pago';
    const dataPagamento = novoStatus === 'pago' ? (input.dataPagamento || todayIso()) : null;

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'baixar_movimentacao_financeira',
        movimentacaoId: ref.id,
        tipo: atual.get('tipo'),
        descricao: atual.get('descricao'),
        valor: roundCurrency(Number(atual.get('valor') || 0)),
        statusAtual: atual.get('status') || 'pendente',
        novoStatus,
        dataPagamento,
        instrucao: 'Confirme a baixa financeira com o usuário e chame baixar_movimentacao_financeira com confirmado=true.',
      };
    }

    const updates: Record<string, unknown> = {
      status: novoStatus,
      dataPagamento: novoStatus === 'pago' ? dataPagamento : deleteField(),
      updatedAt: serverTimestamp(),
    };
    await ref.update(updates);
    await registerAudit(auth, 'baixar_movimentacao_financeira', {
      movimentacaoId: ref.id,
      descricao: atual.get('descricao'),
      novoStatus,
      dataPagamento,
    });

    return {
      atualizado: true,
      movimentacaoId: ref.id,
      descricao: atual.get('descricao'),
      status: novoStatus,
      dataPagamento,
    };
  }

  // ── 7. Tarefas do Escritório ────────────────────────────────────────────────

  async function listarTarefasEscritorio(
    auth: McpAuthContext,
    input: {
      status?: 'pendente' | 'em_andamento' | 'concluido';
      prioridade?: 'baixa' | 'media' | 'alta' | 'urgente';
      responsavelId?: string;
      departamentoId?: string;
      clienteId?: string;
      limite?: number;
    },
  ) {
    const limite = Math.min(100, Math.max(1, input.limite ?? 50));
    const snapshot = await db.collection('tarefas_escritorio').where('userId', '==', auth.officeId).get();

    const filtradas = snapshot.docs
      .map(doc => {
        const clientes = Array.isArray(doc.get('clientes')) ? doc.get('clientes') : [];
        return {
          id: doc.id,
          titulo: String(doc.get('titulo') || ''),
          descricao: (doc.get('descricao') as string | null) || null,
          prazo: (doc.get('prazo') as string | null) || null,
          prioridade: String(doc.get('prioridade') || 'media'),
          status: String(doc.get('status') || 'pendente'),
          escopo: String(doc.get('escopo') || 'escritorio'),
          departamentoId: (doc.get('departamentoId') as string | null) || null,
          departamentoNome: (doc.get('departamentoNome') as string | null) || null,
          responsavelId: (doc.get('responsavelId') as string | null) || null,
          responsavelNome: (doc.get('responsavelNome') as string | null) || null,
          clientes,
        };
      })
      .filter(tarefa => {
        if (input.status && tarefa.status !== input.status) return false;
        if (input.prioridade && tarefa.prioridade !== input.prioridade) return false;
        if (input.responsavelId && tarefa.responsavelId !== input.responsavelId) return false;
        if (input.departamentoId && tarefa.departamentoId !== input.departamentoId) return false;
        if (
          input.clienteId &&
          !tarefa.clientes.some((c: { clienteId?: string }) => c?.clienteId === input.clienteId)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => String(a.prazo || '9999-12-31').localeCompare(String(b.prazo || '9999-12-31')));

    return {
      tarefas: filtradas.slice(0, limite),
      totalEncontrado: filtradas.length,
      totalRetornado: Math.min(filtradas.length, limite),
      limite,
    };
  }

  async function criarTarefaEscritorio(
    auth: McpAuthContext,
    input: {
      titulo: string;
      descricao?: string;
      prazo?: string;
      prioridade?: 'baixa' | 'media' | 'alta' | 'urgente';
      responsavelId?: string;
      departamentoId?: string;
      clienteIds?: string[];
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const titulo = input.titulo.trim();
    if (!titulo) throw new Error('titulo é obrigatório.');

    let responsavelNome: string | undefined;
    if (input.responsavelId) {
      const resp = await assertResponsavel(input.responsavelId, auth.officeId);
      responsavelNome = resp.nome;
    }

    let departamentoNome: string | undefined;
    if (input.departamentoId) {
      const dept = await db.collection('departamentos').doc(input.departamentoId).get();
      if (!dept.exists || dept.get('userId') !== auth.officeId) {
        throw new Error('Departamento não encontrado no escritório autorizado.');
      }
      departamentoNome = String(dept.get('nome') || '');
    }

    const clienteIds = [...new Set((input.clienteIds || []).filter(Boolean))];
    const clientesVinculados = await Promise.all(
      clienteIds.map(async id => {
        const cli = await assertClient(id, auth.officeId);
        return {
          clienteId: cli.id,
          nomeCliente: cli.nome_empresa,
          status: 'pendente' as const,
        };
      }),
    );

    const payload: Record<string, unknown> = {
      userId: auth.officeId,
      titulo,
      ...(input.descricao?.trim() ? { descricao: input.descricao.trim() } : {}),
      ...(input.prazo ? { prazo: input.prazo } : {}),
      prioridade: input.prioridade || 'media',
      status: 'pendente',
      escopo: clientesVinculados.length ? 'clientes' : 'escritorio',
      ...(input.responsavelId ? { responsavelId: input.responsavelId, responsavelNome } : {}),
      ...(input.departamentoId ? { departamentoId: input.departamentoId, departamentoNome } : {}),
      clientes: clientesVinculados,
      createdBy: auth.operatorUid,
      createdByNome: auth.operatorName,
    };

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'criar_tarefa_escritorio',
        dados: payload,
        instrucao: 'Confirme a criação da tarefa com o usuário e chame criar_tarefa_escritorio com confirmado=true.',
      };
    }

    const ref = await db.collection('tarefas_escritorio').add({
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'criar_tarefa_escritorio', {
      tarefaId: ref.id,
      titulo,
      escopo: payload.escopo,
    });

    return {
      criado: true,
      id: ref.id,
      titulo,
      status: 'pendente',
      escopo: payload.escopo,
    };
  }

  async function atualizarTarefaEscritorio(
    auth: McpAuthContext,
    input: {
      tarefaId: string;
      status?: 'pendente' | 'em_andamento' | 'concluido';
      prioridade?: 'baixa' | 'media' | 'alta' | 'urgente';
      prazo?: string;
      responsavelId?: string | null;
      clienteId?: string;
      statusCliente?: 'pendente' | 'em_andamento' | 'concluido' | 'nao_aplica' | 'bloqueado';
      observacaoCliente?: string;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('tarefas_escritorio').doc(input.tarefaId);
    const atual = await ref.get();
    if (!atual.exists || atual.get('userId') !== auth.officeId) {
      throw new Error('Tarefa não encontrada no escritório autorizado.');
    }

    const alteracoes: Record<string, unknown> = {};
    if (input.status !== undefined) alteracoes.status = input.status;
    if (input.prioridade !== undefined) alteracoes.prioridade = input.prioridade;
    if (input.prazo !== undefined) alteracoes.prazo = input.prazo;

    if (input.responsavelId !== undefined) {
      if (input.responsavelId) {
        const resp = await assertResponsavel(input.responsavelId, auth.officeId);
        alteracoes.responsavelId = resp.id;
        alteracoes.responsavelNome = resp.nome;
      } else {
        alteracoes.responsavelId = null;
        alteracoes.responsavelNome = null;
      }
    }

    let novosClientes: Array<Record<string, unknown>> | undefined;
    if (input.clienteId && input.statusCliente) {
      const clientesAtuais = Array.isArray(atual.get('clientes')) ? [...atual.get('clientes')] : [];
      const idx = clientesAtuais.findIndex((c: { clienteId?: string }) => c?.clienteId === input.clienteId);
      if (idx === -1) {
        throw new Error('Cliente informado não está vinculado a esta tarefa.');
      }
      clientesAtuais[idx] = {
        ...clientesAtuais[idx],
        status: input.statusCliente,
        ...(input.observacaoCliente !== undefined ? { observacao: input.observacaoCliente } : {}),
        atualizadoEm: new Date().toISOString(),
        ...(input.statusCliente === 'concluido' ? { concluidoEm: new Date().toISOString() } : {}),
      };
      novosClientes = clientesAtuais;
      alteracoes.clienteAtualizado = {
        clienteId: input.clienteId,
        status: input.statusCliente,
      };
    }

    if (!Object.keys(alteracoes).length) {
      throw new Error('Informe ao menos um campo para atualizar na tarefa.');
    }

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'atualizar_tarefa_escritorio',
        tarefaId: ref.id,
        titulo: String(atual.get('titulo') || ''),
        statusAtual: atual.get('status') || 'pendente',
        alteracoes,
        instrucao: 'Confirme com o usuário e chame atualizar_tarefa_escritorio com confirmado=true.',
      };
    }

    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.status !== undefined) {
      updates.status = input.status;
      updates.concluidoEm = input.status === 'concluido' ? serverTimestamp() : deleteField();
    }
    if (input.prioridade !== undefined) updates.prioridade = input.prioridade;
    if (input.prazo !== undefined) updates.prazo = input.prazo;
    if (input.responsavelId !== undefined) {
      updates.responsavelId = input.responsavelId ? alteracoes.responsavelId : deleteField();
      updates.responsavelNome = input.responsavelId ? alteracoes.responsavelNome : deleteField();
    }
    if (novosClientes) {
      updates.clientes = novosClientes;
      if (
        input.status === undefined &&
        novosClientes.length > 0 &&
        novosClientes.every(c => c.status === 'concluido' || c.status === 'nao_aplica')
      ) {
        updates.status = 'concluido';
        updates.concluidoEm = serverTimestamp();
      }
    }

    await ref.update(updates);
    await registerAudit(auth, 'atualizar_tarefa_escritorio', {
      tarefaId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      alteracoes,
    });

    return {
      atualizado: true,
      tarefaId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      alteracoes,
    };
  }

  // ── 8. Solicitações de Documentos (Portal do Cliente) ───────────────────────

  async function listarSolicitacoesDocumentos(
    auth: McpAuthContext,
    input: {
      clienteId?: string;
      status?: 'pendente' | 'recebido' | 'concluido';
      categoria?: string;
      competencia?: string;
      limite?: number;
    },
  ) {
    if (input.clienteId) await assertClient(input.clienteId, auth.officeId);
    const limite = Math.min(100, Math.max(1, input.limite ?? 50));
    const catFilter = (input.categoria || '').trim().toLowerCase();

    const snapshot = await db.collection('solicitacoes_documentos').where('userId', '==', auth.officeId).get();
    const filtradas = snapshot.docs
      .map(doc => ({
        id: doc.id,
        clienteId: (doc.get('clienteId') as string | null) || null,
        titulo: String(doc.get('titulo') || ''),
        descricao: (doc.get('descricao') as string | null) || null,
        categoria: (doc.get('categoria') as string | null) || null,
        competencia: (doc.get('competencia') as string | null) || null,
        dataLimite: (doc.get('dataLimite') as string | null) || null,
        status: String(doc.get('status') || 'pendente'),
        arquivoNome: (doc.get('arquivoNome') as string | null) || null,
        arquivoUrl: (doc.get('arquivoUrl') as string | null) || null,
        mensagemCliente: (doc.get('mensagemCliente') as string | null) || null,
      }))
      .filter(item =>
        (!input.clienteId || item.clienteId === input.clienteId) &&
        (!input.status || item.status === input.status) &&
        (!input.competencia || item.competencia === input.competencia) &&
        (!catFilter || String(item.categoria || '').toLowerCase().includes(catFilter)),
      )
      .sort((a, b) => String(a.dataLimite || '9999-12-31').localeCompare(String(b.dataLimite || '9999-12-31')));

    const selecionadas = filtradas.slice(0, limite);
    const nomesClientes = await loadClientNames(
      auth.officeId,
      selecionadas.map(item => item.clienteId || ''),
    );

    return {
      solicitacoes: selecionadas.map(item => ({
        ...item,
        cliente: item.clienteId ? nomesClientes.get(item.clienteId) || null : null,
      })),
      totalEncontrado: filtradas.length,
      totalRetornado: selecionadas.length,
      limite,
    };
  }

  async function criarSolicitacaoDocumento(
    auth: McpAuthContext,
    input: {
      clienteId: string;
      titulo: string;
      descricao?: string;
      categoria?: string;
      competencia?: string;
      dataLimite?: string;
      confirmado?: boolean;
    },
  ) {
    assertWriteScope(auth);

    const cliente = await assertClient(input.clienteId, auth.officeId);
    const titulo = input.titulo.trim();
    if (!titulo) throw new Error('titulo é obrigatório.');

    const payload: Record<string, unknown> = {
      clienteId: cliente.id,
      contadorUserId: auth.officeId,
      userId: auth.officeId,
      criadoPor: auth.operatorUid,
      titulo,
      descricao: input.descricao?.trim() || null,
      categoria: input.categoria?.trim() || 'Contábil',
      ...(input.competencia ? { competencia: input.competencia } : {}),
      dataLimite: input.dataLimite || null,
      status: 'pendente',
      arquivoNome: null,
      arquivoUrl: null,
      arquivoPath: null,
      tipoResposta: null,
      mensagemCliente: null,
    };

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'criar_solicitacao_documento',
        cliente: cliente.nome_empresa,
        dados: payload,
        instrucao: 'Confirme com o usuário se deseja enviar esta solicitação ao Portal do Cliente e chame com confirmado=true.',
      };
    }

    const ref = await db.collection('solicitacoes_documentos').add({
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'criar_solicitacao_documento', {
      solicitacaoId: ref.id,
      clienteId: cliente.id,
      clienteNome: cliente.nome_empresa,
      titulo,
    });

    return {
      criado: true,
      id: ref.id,
      cliente: cliente.nome_empresa,
      titulo,
      status: 'pendente',
    };
  }

  async function concluirSolicitacaoDocumento(
    auth: McpAuthContext,
    input: { solicitacaoId: string; confirmado?: boolean },
  ) {
    assertWriteScope(auth);

    const ref = db.collection('solicitacoes_documentos').doc(input.solicitacaoId);
    const atual = await ref.get();
    if (!atual.exists || atual.get('userId') !== auth.officeId) {
      throw new Error('Solicitação de documento não encontrada no escritório autorizado.');
    }

    const clienteId = atual.get('clienteId');
    const cliente = clienteId ? await assertClient(String(clienteId), auth.officeId) : null;

    if (atual.get('status') === 'concluido') {
      return {
        solicitacaoId: ref.id,
        titulo: String(atual.get('titulo') || ''),
        cliente: cliente?.nome_empresa || null,
        jaConcluida: true,
        alterado: false,
      };
    }

    if (input.confirmado !== true) {
      return {
        preview: true,
        acao: 'concluir_solicitacao_documento',
        solicitacaoId: ref.id,
        titulo: String(atual.get('titulo') || ''),
        cliente: cliente?.nome_empresa || null,
        statusAtual: atual.get('status') || 'pendente',
        arquivoNome: atual.get('arquivoNome') || null,
        instrucao: 'Confirme com o usuário e chame concluir_solicitacao_documento com confirmado=true.',
      };
    }

    await ref.update({
      status: 'concluido',
      concluidoEm: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await registerAudit(auth, 'concluir_solicitacao_documento', {
      solicitacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      clienteId: clienteId || null,
    });

    return {
      alterado: true,
      solicitacaoId: ref.id,
      titulo: String(atual.get('titulo') || ''),
      cliente: cliente?.nome_empresa || null,
      status: 'concluido',
    };
  }

  return {
    resumoOperacional,
    buscarClientes,
    obterCliente,
    criarCliente,
    listarResponsaveis,
    resumoObrigacoes,
    listarObrigacoes,
    listarGuiasObrigacoes,
    atualizarObrigacao,
    concluirObrigacao,
    protocolarObrigacao,
    listarProcessos,
    criarProcesso,
    atualizarProcesso,
    concluirEtapaProcesso,
    listarDocumentosCliente,
    resumoFinanceiro,
    listarMovimentacoesFinanceiras,
    criarMovimentacaoFinanceira,
    baixarMovimentacaoFinanceira,
    listarTarefasEscritorio,
    criarTarefaEscritorio,
    atualizarTarefaEscritorio,
    listarSolicitacoesDocumentos,
    criarSolicitacaoDocumento,
    concluirSolicitacaoDocumento,
  };
}
