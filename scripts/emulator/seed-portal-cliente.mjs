const projectId = 'demo-calc-local';
const authBase = 'http://127.0.0.1:9099';
const firestoreBase = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;

const credentials = {
  email: 'cliente@demo.calc',
  password: 'PortalDemo123!',
};

function firestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'object') {
    return { mapValue: { fields: encodeFields(value) } };
  }
  return { stringValue: String(value) };
}

function encodeFields(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, firestoreValue(value)]));
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.error?.message || body?.error?.status || `${response.status} ${response.statusText}`;
    throw new Error(message);
  }
  return body;
}

async function ensureAuthUser() {
  try {
    const created = await requestJson(`${authBase}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...credentials, returnSecureToken: true }),
    });
    return { uid: created.localId, idToken: created.idToken };
  } catch (error) {
    if (!String(error.message).includes('EMAIL_EXISTS')) throw error;
    const existing = await requestJson(`${authBase}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...credentials, returnSecureToken: true }),
    });
    return { uid: existing.localId, idToken: existing.idToken };
  }
}

async function putDocument(path, data) {
  await requestJson(`${firestoreBase}/${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner',
    },
    body: JSON.stringify({ fields: encodeFields(data) }),
  });
}

function isoDate(offsetDays) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function competencia(offsetDays = 0) {
  return isoDate(offsetDays).slice(0, 7);
}

async function main() {
  const { uid, idToken } = await ensureAuthUser();
  const now = new Date();
  const clienteA = 'cliente-demo-001';
  const clienteB = 'cliente-demo-002';
  const officeId = 'office-demo';

  const writes = [
    ['usuarios/office-demo', {
      role: 'owner',
      nomeEscritorio: 'Contabilidade Demonstração',
      email: 'contador@demo.calc',
      officeData: {
        companyName: 'Contabilidade Demonstração',
        cnpj: '14.582.598/0001-58',
        email: 'contador@demo.calc',
        whatsapp: '(82) 99999-0000',
        logradouro: 'Rua do Ambiente Local', numero: '100', bairro: 'Centro',
        cidade: 'Arapiraca', estado: 'AL', cep: '57300-000',
      },
    }],
    [`clientes_portal/${uid}`, {
      clienteId: clienteA,
      clienteIds: [clienteA, clienteB],
      contadorUserId: officeId,
      email: credentials.email,
      nomeEmpresa: 'Empresa Demonstração LTDA',
      cnpj: '12.345.678/0001-90',
      primeiroAcesso: false,
      empresas: [
        { clienteId: clienteA, contadorUserId: officeId, nomeEmpresa: 'Empresa Demonstração LTDA', cnpj: '12.345.678/0001-90' },
        { clienteId: clienteB, contadorUserId: officeId, nomeEmpresa: 'Joana Profissional Autônoma', cnpj: '123.456.789-00' },
      ],
      createdAt: now,
    }],
    [`clientes/${clienteA}`, { userId: officeId, nome_empresa: 'Empresa Demonstração LTDA', cnpj: '12.345.678/0001-90', tipoPessoa: 'juridica' }],
    [`clientes/${clienteB}`, { userId: officeId, nome_empresa: 'Joana Profissional Autônoma', cpf: '123.456.789-00', tipoPessoa: 'fisica' }],
    [`clientes/${clienteA}/documentos/alvara-demo`, {
      userId: officeId, nome: 'Alvará de Funcionamento 2026.pdf', category: 'Alvará de Funcionamento',
      url: 'https://example.invalid/alvara-demo.pdf', dataVencimento: isoDate(30), tamanho: 482304, tipo: 'application/pdf', createdAt: now,
    }],
    [`clientes/${clienteA}/documentos/contrato-demo`, {
      userId: officeId, nome: 'Contrato Social Consolidado.pdf', category: 'Societário',
      url: 'https://example.invalid/contrato-demo.pdf', tamanho: 1258291, tipo: 'application/pdf', createdAt: new Date(now.getTime() - 86400000),
    }],
    [`clientes/${clienteA}/documentos/certidao-vencida-demo`, {
      userId: officeId, nome: 'Certidão Negativa Municipal.pdf', category: 'Certidões',
      url: 'https://example.invalid/certidao-vencida-demo.pdf', dataVencimento: isoDate(-4), tamanho: 215040, tipo: 'application/pdf', createdAt: new Date(now.getTime() - 172800000),
    }],
    [`clientes/${clienteB}/documentos/cadastro-pf-demo`, {
      userId: officeId, nome: 'Cadastro da Pessoa Física.pdf', category: 'Cadastro',
      url: 'https://example.invalid/cadastro-pf-demo.pdf', createdAt: now,
    }],
    ['obrigacoes/pgdas-demo', {
      userId: officeId, clienteId: clienteA, titulo: 'PGDAS-D', competencia: competencia(-2),
      dataVencimento: isoDate(-2), valorApurado: 1840.75, status: 'concluido',
      exibirPortalCliente: true, geraGuiaPagamento: true, linkDocumento: 'https://example.invalid/pgdas-demo.pdf',
      createdAt: now, updatedAt: now,
    }],
    ['obrigacoes/inss-demo', {
      userId: officeId, clienteId: clienteA, titulo: 'DARF INSS', competencia: competencia(3),
      dataVencimento: isoDate(3), valorApurado: 932.48, status: 'concluido',
      exibirPortalCliente: true, geraGuiaPagamento: true, linkDocumento: 'https://example.invalid/inss-demo.pdf',
      createdAt: now, updatedAt: now,
    }],
    ['obrigacoes/documento-pendente-demo', {
      userId: officeId, clienteId: clienteA, titulo: 'Certidão Municipal', competencia: competencia(10),
      dataVencimento: isoDate(10), status: 'aguardando_cliente', aguardandoCliente: true,
      observacaoCliente: 'Envie o comprovante de endereço atualizado.',
      exibirPortalCliente: true, geraGuiaPagamento: false, tipoDocumento: 'declaracao',
      createdAt: now, updatedAt: now,
    }],
    ['obrigacoes/carne-pf-demo', {
      userId: officeId, clienteId: clienteB, titulo: 'Carnê-Leão', competencia: competencia(5),
      dataVencimento: isoDate(5), valorApurado: 415.2, status: 'concluido',
      exibirPortalCliente: true, geraGuiaPagamento: true, linkDocumento: 'https://example.invalid/carne-leao-demo.pdf',
      createdAt: now, updatedAt: now,
    }],
    ['processos/alteracao-demo', {
      userId: officeId, clienteId: clienteA, titulo: 'Alteração contratual', status: 'em_andamento', exibirPortalCliente: true,
      categoria: 'Societário', dataInicio: isoDate(-12), dataEntregaEstimada: isoDate(12), createdAt: now, updatedAt: now,
      etapas: [
        { id: '1', titulo: 'Recebimento dos documentos', concluido: true, concluidoEm: isoDate(-10), ordem: 1 },
        { id: '2', titulo: 'Protocolo na Junta Comercial', concluido: true, concluidoEm: isoDate(-5), ordem: 2 },
        { id: '3', titulo: 'Análise do órgão', concluido: false, dataPrevista: isoDate(6), ordem: 3 },
        { id: '4', titulo: 'Entrega do processo', concluido: false, dataPrevista: isoDate(12), ordem: 4 },
      ],
    }],
    ['processos/certidao-concluida-demo', {
      userId: officeId, clienteId: clienteA, titulo: 'Regularização de certidão municipal', status: 'concluido', exibirPortalCliente: true,
      categoria: 'Fiscal', dataInicio: isoDate(-30), dataEntregaEstimada: isoDate(-8), createdAt: now, updatedAt: now,
      parecerRelatorio: 'Regularização concluída e certidão municipal emitida sem pendências.',
      etapas: [
        { id: '1', titulo: 'Levantamento da pendência', concluido: true, concluidoEm: isoDate(-25), ordem: 1 },
        { id: '2', titulo: 'Protocolo no município', concluido: true, concluidoEm: isoDate(-15), ordem: 2 },
        { id: '3', titulo: 'Emissão da certidão', concluido: true, concluidoEm: isoDate(-8), ordem: 3 },
      ],
    }],
    ['tributos_calendario/iss-demo', {
      contadorUserId: officeId, clienteAuthUid: uid, clienteId: clienteA, titulo: 'ISS',
      competencia: competencia(6), dataVencimento: isoDate(6), valorApurado: 320,
      status: 'pendente', comprovanteUrl: null, comprovantePath: null, createdAt: now, updatedAt: now,
    }],
    ['memorias_calculo_portal/memoria-demo', {
      contadorUserId: officeId, clienteId: clienteA, titulo: 'Memória de cálculo da folha',
      competencia: competencia(), dataCalculo: isoDate(0), modulo: 'Folha de pagamento',
      pdfUrl: 'https://example.invalid/memoria-demo.pdf', observacaoCliente: 'Arquivo demonstrativo do ambiente local.',
      createdAt: now, updatedAt: now,
    }],
    ['solicitacoes_documentos/extrato-demo', {
      userId: officeId, contadorUserId: officeId, criadoPor: officeId, clienteId: clienteA,
      titulo: 'Extrato bancário de dezembro', categoria: 'Contábil',
      descricao: 'Envie o extrato completo da conta empresarial em formato PDF.',
      dataLimite: isoDate(5), status: 'pendente', arquivoNome: null, arquivoUrl: null,
      arquivoPath: null, mensagemCliente: null, createdAt: now, updatedAt: now,
    }],
    ['solicitacoes_documentos/folha-ponto-recebida-demo', {
      userId: officeId, contadorUserId: officeId, criadoPor: officeId, clienteId: clienteA,
      titulo: 'Folha de ponto de dezembro', categoria: 'Pessoal',
      descricao: 'Envie a folha de ponto assinada.', dataLimite: isoDate(3), status: 'recebido',
      arquivoNome: 'folha-ponto-dezembro.pdf', arquivoUrl: 'https://example.invalid/folha-ponto-dezembro.pdf',
      arquivoPath: `solicitacoes-documentos/${uid}/folha-ponto-recebida-demo/folha-ponto-dezembro.pdf`,
      mensagemCliente: 'Documento assinado e conferido.', respondidoEm: now, createdAt: new Date(now.getTime() - 86400000), updatedAt: now,
    }],
    ['funcionarios/contador-demo', {
      userId: officeId, nome: 'Jamerson Winston', cargo: 'Contador responsável', departamento: 'Fiscal',
      email: 'contador@demo.calc', whatsapp: '(82) 99999-0000', clientesVinculados: [clienteA, clienteB],
    }],
  ];

  for (const [path, data] of writes) await putDocument(path, data);

  // Valida as regras persistentes com a identidade real do cliente local.
  await requestJson(`${firestoreBase}/clientes_portal/${uid}/notificacoes/${clienteA}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fields: encodeFields({
        clienteId: clienteA,
        idsLidos: ['notificacao-demo'],
        updatedAt: now,
      }),
    }),
  });

  console.log('Ambiente local preparado com sucesso.');
  console.log(`Login: ${credentials.email}`);
  console.log(`Senha: ${credentials.password}`);
  console.log(`UID local: ${uid}`);
  console.log('Empresas fictícias: 2');
  console.log('Persistência de notificações: validada');
}

main().catch(error => {
  console.error(`Falha ao preparar o ambiente local: ${error.message}`);
  process.exitCode = 1;
});
