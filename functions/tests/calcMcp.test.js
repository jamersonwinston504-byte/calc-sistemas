const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const {
  authenticateMcpRequest,
  parseMcpTokensConfig,
} = require('../lib/mcp/auth');
const { createCalcMcpHandlers } = require('../lib/mcp/handlers');
const { handleCalcMcpHttpRequest } = require('../lib/calcMcp');

const DELETE_SENTINEL = Symbol('DELETE_FIELD');
const TIMESTAMP_SENTINEL = '2026-12-25T12:00:00.000Z';

function createMockFirestore(initialData = {}) {
  // Armazena coleções planas por caminho (ex.: "clientes", "clientes/c1/documentos")
  const store = new Map();
  let autoIdCounter = 1;

  for (const [colPath, docs] of Object.entries(initialData)) {
    const map = new Map();
    for (const [id, value] of Object.entries(docs)) {
      map.set(id, structuredClone(value));
    }
    store.set(colPath, map);
  }

  function getCollectionMap(colPath) {
    if (!store.has(colPath)) store.set(colPath, new Map());
    return store.get(colPath);
  }

  function makeSnap(id, data) {
    const exists = data !== undefined;
    return {
      id,
      exists,
      get(field) {
        return exists ? data[field] : undefined;
      },
      data() {
        return exists ? structuredClone(data) : undefined;
      },
    };
  }

  function makeCollectionRef(colPath, filters = []) {
    return {
      doc(id) {
        return {
          id,
          async get() {
            const map = getCollectionMap(colPath);
            return makeSnap(id, map.get(id));
          },
          async set(data, opts) {
            const map = getCollectionMap(colPath);
            const current = opts?.merge && map.has(id) ? map.get(id) : {};
            const next = { ...current, ...structuredClone(data) };
            for (const [k, v] of Object.entries(next)) {
              if (v === DELETE_SENTINEL) delete next[k];
            }
            map.set(id, next);
          },
          async update(patch) {
            const map = getCollectionMap(colPath);
            if (!map.has(id)) throw new Error(`Document ${colPath}/${id} not found`);
            const next = { ...map.get(id) };
            for (const [k, v] of Object.entries(patch)) {
              if (v === DELETE_SENTINEL) delete next[k];
              else next[k] = structuredClone(v);
            }
            map.set(id, next);
          },
          collection(subName) {
            return makeCollectionRef(`${colPath}/${id}/${subName}`);
          },
        };
      },
      async add(data) {
        const id = `auto_${autoIdCounter++}`;
        const map = getCollectionMap(colPath);
        map.set(id, structuredClone(data));
        return { id };
      },
      where(field, op, value) {
        return makeCollectionRef(colPath, [...filters, { field, op, value }]);
      },
      async get() {
        const map = getCollectionMap(colPath);
        const docs = [];
        for (const [id, data] of map.entries()) {
          const matches = filters.every(f => {
            if (f.op === '==') return data[f.field] === f.value;
            return false;
          });
          if (matches) docs.push(makeSnap(id, data));
        }
        return { docs, size: docs.length };
      },
    };
  }

  return {
    store,
    collection(name) {
      return makeCollectionRef(name);
    },
  };
}

function createFixtureDb() {
  return createMockFirestore({
    usuarios: {
      'user-jamerson': { officeId: 'office-unic', nome: 'Jamerson Winston' },
    },
    clientes: {
      'cli-1': {
        userId: 'office-unic',
        nome_empresa: 'Arquitetura com Carol',
        cnpj: '12.345.678/0001-90',
        regime_tributario: 'Simples Nacional',
        status: 'ativo',
      },
      'cli-outro': {
        userId: 'office-outro',
        nome_empresa: 'Empresa Secreta Outro Escritório',
        cnpj: '99.999.999/0001-99',
        status: 'ativo',
      },
    },
    'clientes/cli-1/documentos': {
      'ged-1': {
        userId: 'office-unic',
        nome: 'Contrato Social.pdf',
        categoria: 'Contrato Social',
        url: 'https://example.com/contrato.pdf',
      },
    },
    documentos: {
      'ged-1': {
        userId: 'office-unic',
        clienteId: 'cli-1',
        nome: 'Contrato Social.pdf',
      },
      'ged-2': {
        userId: 'office-unic',
        clienteId: 'cli-1',
        nome: 'Cartao CNPJ.pdf',
        categoria: 'Cartão CNPJ',
      },
    },
    funcionarios: {
      'func-1': { userId: 'office-unic', nome: 'Ana Contadora', cargo: 'Analista Fiscal', departamentoId: 'dept-1' },
    },
    departamentos: {
      'dept-1': { userId: 'office-unic', nome: 'Fiscal' },
    },
    obrigacoes: {
      'obr-1': {
        userId: 'office-unic',
        clienteId: 'cli-1',
        titulo: 'Certidão Federal',
        mesCompetencia: '2026-12',
        dataVencimento: '2026-12-20',
        status: 'pendente',
        prioridade: 'media',
        linkDocumento: 'https://example.com/guia.pdf',
      },
      'obr-2': {
        userId: 'office-unic',
        clienteId: 'cli-1',
        titulo: 'DAS Simples Nacional',
        mesCompetencia: '2026-12',
        dataVencimento: '2026-12-28',
        status: 'pendente',
        prioridade: 'alta',
      },
      'obr-outro': {
        userId: 'office-outro',
        clienteId: 'cli-outro',
        titulo: 'Obrigação Outro Escritório',
        dataVencimento: '2026-12-10',
        status: 'pendente',
      },
    },
    processos: {
      'proc-1': {
        userId: 'office-unic',
        clienteId: 'cli-1',
        titulo: 'Alteração Contratual',
        status: 'em_andamento',
        etapas: [
          { id: 'et-1', titulo: 'Viabilidade', concluido: true, ordem: 1 },
          { id: 'et-2', titulo: 'Registro Junta Comercial', concluido: false, ordem: 2 },
        ],
      },
    },
    contas: {
      'conta-1': { userId: 'office-unic', nome: 'Banco Inter', tipo: 'corrente', saldoInicial: 1000 },
    },
    movimentacoes: {
      'mov-1': {
        userId: 'office-unic',
        contaId: 'conta-1',
        tipo: 'receita',
        descricao: 'Honorários Arquitetura com Carol',
        valor: 2500,
        categoria: 'Honorários Contábeis',
        dataVencimento: '2026-12-10',
        dataPagamento: '2026-12-10',
        status: 'pago',
      },
      'mov-2': {
        userId: 'office-unic',
        contaId: 'conta-1',
        tipo: 'despesa',
        descricao: 'DAS Escritório',
        valor: 300,
        categoria: 'DAS - Simples Nacional',
        dataVencimento: '2026-12-20',
        dataPagamento: '2026-12-20',
        status: 'pago',
      },
      'mov-3': {
        userId: 'office-unic',
        contaId: 'conta-1',
        tipo: 'receita',
        descricao: 'Honorário Atrasado',
        valor: 800,
        categoria: 'Honorários Contábeis',
        dataVencimento: '2026-12-15',
        status: 'pendente',
      },
    },
    tarefas_escritorio: {
      'tar-1': {
        userId: 'office-unic',
        titulo: 'Conferir certificados digitais',
        status: 'pendente',
        prioridade: 'alta',
        escopo: 'clientes',
        clientes: [
          { clienteId: 'cli-1', nomeCliente: 'Arquitetura com Carol', status: 'pendente' },
        ],
      },
    },
    solicitacoes_documentos: {
      'sol-1': {
        userId: 'office-unic',
        contadorUserId: 'office-unic',
        clienteId: 'cli-1',
        titulo: 'Extrato Bancário 12/2026',
        status: 'recebido',
        dataLimite: '2026-12-26',
        arquivoNome: 'extrato.pdf',
      },
    },
  });
}

test('parseMcpTokensConfig aceita formatos array, objeto unico e mapa', () => {
  const fromArray = parseMcpTokensConfig(JSON.stringify([
    { token: 'tok-1', officeId: 'off-1', operatorUid: 'uid-1', scopes: ['read'] },
  ]));
  assert.equal(fromArray.length, 1);
  assert.deepEqual(fromArray[0].scopes, ['read']);

  const fromSingle = parseMcpTokensConfig(JSON.stringify({
    token: 'tok-2',
    officeId: 'off-2',
    operatorUid: 'uid-2',
  }));
  assert.equal(fromSingle.length, 1);
  assert.deepEqual(fromSingle[0].scopes, ['read', 'write']);

  const fromMap = parseMcpTokensConfig(JSON.stringify({
    'tok-3': { officeId: 'off-3', operatorUid: 'uid-3' },
  }));
  assert.equal(fromMap.length, 1);
  assert.equal(fromMap[0].token, 'tok-3');
});

test('authenticateMcpRequest valida Bearer token e resolve officeId do perfil', async () => {
  const db = createFixtureDb();
  const cfg = JSON.stringify([
    { token: 'secret-token-123', officeId: 'fallback-office', operatorUid: 'user-jamerson', operatorName: 'Jamerson' },
  ]);

  const auth = await authenticateMcpRequest({ authorization: 'Bearer secret-token-123' }, cfg, db);
  assert.ok(auth);
  assert.equal(auth.officeId, 'office-unic');
  assert.equal(auth.operatorUid, 'user-jamerson');

  const invalid = await authenticateMcpRequest({ authorization: 'Bearer wrong-token' }, cfg, db);
  assert.equal(invalid, null);
});

test('isolamento multi-tenant, GED subcolecao, DRE financeiro e fluxo preview/confirmacao', async () => {
  const db = createFixtureDb();
  const handlers = createCalcMcpHandlers({
    db,
    serverTimestamp: () => TIMESTAMP_SENTINEL,
    deleteField: () => DELETE_SENTINEL,
    todayIso: () => '2026-12-25',
  });
  const auth = {
    officeId: 'office-unic',
    operatorUid: 'user-jamerson',
    operatorName: 'Jamerson MCP',
    scopes: ['read', 'write'],
  };

  // Multi-tenant: não retorna clientes de outro escritório
  const busca = await handlers.buscarClientes(auth, {});
  assert.equal(busca.totalEncontrado, 1);
  assert.equal(busca.clientes[0].id, 'cli-1');

  // GED: mescla subcoleção e coleção raiz sem duplicar ged-1
  const ged = await handlers.listarDocumentosCliente(auth, { clienteId: 'cli-1' });
  assert.equal(ged.totalEncontrado, 2);

  // Financeiro: saldo atual = 1000 + 2500 - 300 = 3200; DRE competência: receita 3300, impostos 300, líquido 3000
  const fin = await handlers.resumoFinanceiro(auth, { de: '2026-12-01', ate: '2026-12-31', regime: 'competencia' });
  assert.equal(fin.saldoTotalContas, 3200);
  assert.equal(fin.inadimplenciaEPendencias.totalAReceberVencido, 800);
  assert.equal(fin.dreSimplificado.receitaBruta, 3300);
  assert.equal(fin.dreSimplificado.impostosSobreReceita, 300);
  assert.equal(fin.dreSimplificado.resultadoLiquido, 3000);

  // Obrigação: preview não altera Firestore; confirmado=true conclui e registra auditoria
  const preview = await handlers.concluirObrigacao(auth, { obrigacaoId: 'obr-1', confirmado: false });
  assert.equal(preview.preview, true);
  assert.equal(db.store.get('obrigacoes').get('obr-1').status, 'pendente');

  const done = await handlers.concluirObrigacao(auth, { obrigacaoId: 'obr-1', confirmado: true });
  assert.equal(done.alterado, true);
  assert.equal(db.store.get('obrigacoes').get('obr-1').status, 'concluido');
  assert.equal(db.store.get('auditoria_mcp').size, 1);

  // Tarefa: concluir único cliente vinculado conclui a tarefa automaticamente
  const tarDone = await handlers.atualizarTarefaEscritorio(auth, {
    tarefaId: 'tar-1',
    clienteId: 'cli-1',
    statusCliente: 'concluido',
    confirmado: true,
  });
  assert.equal(tarDone.atualizado, true);
  assert.equal(db.store.get('tarefas_escritorio').get('tar-1').status, 'concluido');

  // Processo: concluir etapa final conclui o processo automaticamente
  const etapaDone = await handlers.concluirEtapaProcesso(auth, {
    processoId: 'proc-1',
    etapa: 'Registro Junta Comercial',
    confirmado: true,
  });
  assert.equal(etapaDone.processoConcluido, true);
  assert.equal(db.store.get('processos').get('proc-1').status, 'concluido');

  // Solicitação de documento: concluir solicitação recebida
  const solDone = await handlers.concluirSolicitacaoDocumento(auth, {
    solicitacaoId: 'sol-1',
    confirmado: true,
  });
  assert.equal(solDone.alterado, true);
  assert.equal(db.store.get('solicitacoes_documentos').get('sol-1').status, 'concluido');
});

test('endpoint Streamable HTTP MCP responde initialize, tools/list, tools/call e aplica escopo read-only', async () => {
  const db = createFixtureDb();
  const rawTokensConfig = JSON.stringify([
    { token: 'tok-rw', officeId: 'office-unic', operatorUid: 'user-jamerson', scopes: ['read', 'write'] },
    { token: 'tok-ro', officeId: 'office-unic', operatorUid: 'user-jamerson', scopes: ['read'] },
  ]);

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      if (chunks.length) {
        try {
          req.body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          req.body = undefined;
        }
      }
      void handleCalcMcpHttpRequest(req, res, {
        rawTokensConfig,
        deps: {
          db,
          serverTimestamp: () => TIMESTAMP_SENTINEL,
          deleteField: () => DELETE_SENTINEL,
          todayIso: () => '2026-12-25',
        },
      });
    });
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/mcp`;

  async function rpc(method, params, token) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const body = await response.json();
    return { status: response.status, body };
  }

  try {
    // 1) GET não permitido em modo stateless
    const getResp = await fetch(url, { method: 'GET' });
    assert.equal(getResp.status, 405);

    // 2) Sem token -> 401
    const unauth = await rpc('tools/list', {}, undefined);
    assert.equal(unauth.status, 401);

    // 3) Initialize MCP
    const init = await rpc(
      'initialize',
      {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0.0' },
      },
      'tok-rw',
    );
    assert.equal(init.status, 200);
    assert.equal(init.body.result.serverInfo.name, 'calc-sistemas-mcp');

    // 4) tools/list retorna todas as 26 ferramentas
    const list = await rpc('tools/list', {}, 'tok-rw');
    assert.equal(list.status, 200);
    assert.equal(list.body.result.tools.length, 26);

    // 5) tools/call resumo_operacional
    const callOk = await rpc('tools/call', { name: 'resumo_operacional', arguments: { dias: 7 } }, 'tok-rw');
    assert.equal(callOk.status, 200);
    assert.equal(callOk.body.result.isError, undefined);
    const resumo = JSON.parse(callOk.body.result.content[0].text);
    assert.equal(resumo.totais.clientesAtivos, 1);
    assert.equal(resumo.totais.obrigacoesAtrasadas, 1);
    assert.equal(resumo.totais.tarefasAbertas, 1);

    // 6) Token read-only não pode executar ferramentas de escrita
    const callForbidden = await rpc(
      'tools/call',
      { name: 'concluir_obrigacao', arguments: { obrigacaoId: 'obr-1', confirmado: true } },
      'tok-ro',
    );
    assert.equal(callForbidden.status, 200);
    assert.equal(callForbidden.body.result.isError, true);
    assert.match(callForbidden.body.result.content[0].text, /somente leitura/i);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
