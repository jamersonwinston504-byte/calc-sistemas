import * as admin from 'firebase-admin';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

const db = admin.firestore();
const dotMcpSecret = defineSecret('DOT_MCP_SHARED_SECRET');
const dotMcpAccessConfig = defineSecret('DOT_MCP_ACCESS_CONFIG');
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
const UPLOAD_TTL_MS = 15 * 60 * 1000;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

type AccessConfig = { siteUserIds?: string[]; siteUserEmails?: string[]; officeId: string; operatorUid: string };
type ProcessoDraft = {
  clientId: string;
  titulo: string;
  categoria?: string;
  responsavelId?: string;
  dataEntregaEstimada?: string;
  exibirPortalCliente?: boolean;
  etapas: Array<{ titulo: string; instrucoes?: string; diasEstimados?: number }>;
};
type ObrigacaoUpdateDraft = {
  obrigacaoId: string;
  atualizacao: {
    status?: 'pendente' | 'em_andamento' | 'aguardando_cliente';
    dataVencimento?: string;
    responsavelId?: string | null;
    prioridade?: 'baixa' | 'media' | 'alta' | 'critico';
  };
};
type UploadDraft = { uploadId: string; obrigacaoId: string; officeId: string; siteUserId: string; expiresAt: number; substituir: boolean; concluirAoAnexar: boolean };

function json(res: any, status: number, body: unknown) {
  res.status(status).set('Content-Type', 'application/json').send(JSON.stringify(body));
}

function stableJson(value: unknown): string {
  return JSON.stringify(value);
}

function sign(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('hex');
}

function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
function safeFileName(value: string): string { return value.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'arquivo'; }
function isAllowedUpload(name: string, type: string): boolean {
  const ext = name.toLowerCase().split('.').pop();
  return ['pdf','png','jpg','jpeg','doc','docx','xls','xlsx'].includes(ext || '') && (!type || /^(application\/pdf|image\/(png|jpeg)|application\/(msword|vnd\.(openxmlformats-officedocument|ms-excel)))/.test(type));
}

function readHeader(req: any, name: string): string {
  const value = req.get(name);
  return typeof value === 'string' ? value : '';
}

function hojeEmSaoPaulo(): string {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const valores = Object.fromEntries(partes.filter(parte => parte.type !== 'literal').map(parte => [parte.type, parte.value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

function somarDias(data: string, dias: number): string {
  const resultado = new Date(`${data}T12:00:00Z`);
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

function parseAccessConfig(): AccessConfig {
  const raw = dotMcpAccessConfig.value();
  const parsed = JSON.parse(raw) as Partial<AccessConfig>;
  const hasIds = Array.isArray(parsed.siteUserIds) && parsed.siteUserIds.every(v => typeof v === 'string');
  const hasEmails = Array.isArray(parsed.siteUserEmails) && parsed.siteUserEmails.every(v => typeof v === 'string');
  if ((!hasIds && !hasEmails) || typeof parsed.officeId !== 'string' || typeof parsed.operatorUid !== 'string') {
    throw new Error('DOT_MCP_ACCESS_CONFIG inválida.');
  }
  return parsed as AccessConfig;
}

function validateDraft(value: unknown): ProcessoDraft | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  const clientId = typeof data.clientId === 'string' ? data.clientId.trim() : '';
  const titulo = typeof data.titulo === 'string' ? data.titulo.trim() : '';
  if (!clientId || !titulo || titulo.length > 180) return null;
  const etapasInput = Array.isArray(data.etapas) ? data.etapas : [];
  if (etapasInput.length > 30) return null;
  const etapas = etapasInput.map((etapa) => {
    const item = etapa as Record<string, unknown>;
    return {
      titulo: typeof item?.titulo === 'string' ? item.titulo.trim() : '',
      ...(typeof item?.instrucoes === 'string' ? { instrucoes: item.instrucoes.trim().slice(0, 2000) } : {}),
      ...(typeof item?.diasEstimados === 'number' && Number.isFinite(item.diasEstimados) ? { diasEstimados: Math.max(0, Math.min(365, item.diasEstimados)) } : {}),
    };
  });
  if (etapas.some(etapa => !etapa.titulo || etapa.titulo.length > 180)) return null;
  return {
    clientId,
    titulo,
    ...(typeof data.categoria === 'string' && data.categoria.trim() ? { categoria: data.categoria.trim().slice(0, 100) } : {}),
    ...(typeof data.responsavelId === 'string' && data.responsavelId.trim() ? { responsavelId: data.responsavelId.trim() } : {}),
    ...(typeof data.dataEntregaEstimada === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.dataEntregaEstimada) ? { dataEntregaEstimada: data.dataEntregaEstimada } : {}),
    ...(typeof data.exibirPortalCliente === 'boolean' ? { exibirPortalCliente: data.exibirPortalCliente } : {}),
    etapas,
  };
}

function validateObrigacaoUpdate(value: unknown): ObrigacaoUpdateDraft | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  const obrigacaoId = typeof data.obrigacaoId === 'string' ? data.obrigacaoId.trim() : '';
  const entrada = data.atualizacao;
  if (!obrigacaoId || !entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return null;
  const atualizacao: ObrigacaoUpdateDraft['atualizacao'] = {};
  const changes = entrada as Record<string, unknown>;
  if (Object.prototype.hasOwnProperty.call(changes, 'status')) {
    if (!['pendente', 'em_andamento', 'aguardando_cliente'].includes(changes.status as string)) return null;
    atualizacao.status = changes.status as ObrigacaoUpdateDraft['atualizacao']['status'];
  }
  if (Object.prototype.hasOwnProperty.call(changes, 'dataVencimento')) {
    if (typeof changes.dataVencimento !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(changes.dataVencimento)) return null;
    atualizacao.dataVencimento = changes.dataVencimento;
  }
  if (Object.prototype.hasOwnProperty.call(changes, 'responsavelId')) {
    if (changes.responsavelId !== null && typeof changes.responsavelId !== 'string') return null;
    atualizacao.responsavelId = typeof changes.responsavelId === 'string' && changes.responsavelId.trim() ? changes.responsavelId.trim() : null;
  }
  if (Object.prototype.hasOwnProperty.call(changes, 'prioridade')) {
    if (!['baixa', 'media', 'alta', 'critico'].includes(changes.prioridade as string)) return null;
    atualizacao.prioridade = changes.prioridade as ObrigacaoUpdateDraft['atualizacao']['prioridade'];
  }
  return Object.keys(atualizacao).length ? { obrigacaoId, atualizacao } : null;
}

async function assertClient(clientId: string, officeId: string) {
  const snapshot = await db.collection('clientes').doc(clientId).get();
  if (!snapshot.exists || snapshot.get('userId') !== officeId) throw new Error('Cliente não encontrado no escritório autorizado.');
  return { id: snapshot.id, nome_empresa: String(snapshot.get('nome_empresa') || ''), cnpj: snapshot.get('cnpj') || null, status: snapshot.get('status') || 'ativo' };
}

async function assertResponsavel(responsavelId: string, officeId: string) {
  const snapshot = await db.collection('funcionarios').doc(responsavelId).get();
  if (!snapshot.exists || snapshot.get('userId') !== officeId) throw new Error('Responsável não encontrado no escritório autorizado.');
  return { id: snapshot.id, nome: String(snapshot.get('nome') || '') };
}

// Mantém o mesmo escopo do painel CALC: membros operam no officeId e o
// proprietário sem escritório explícito opera no próprio UID.
async function resolveOfficeId(access: AccessConfig, verifiedEmail: string): Promise<string> {
  // A identidade do Site já foi autorizada pelo segredo + allowlist. Ainda
  // assim, só aceitamos um único perfil Firebase com o mesmo e-mail: nunca
  // ampliamos a busca para escritórios adicionais em caso de ambiguidade.
  if (verifiedEmail) {
    const profiles = await db.collection('usuarios').where('email', '==', verifiedEmail.toLowerCase()).limit(2).get();
    if (profiles.size === 1) {
      const profile = profiles.docs[0];
      const officeId = profile.get('officeId');
      return typeof officeId === 'string' && officeId.trim() ? officeId : access.officeId;
    }
    if (profiles.size > 1) throw new Error('Há mais de um perfil CALC para este e-mail; a consulta foi bloqueada por segurança.');
  }
  const profile = await db.collection('usuarios').doc(access.operatorUid).get();
  const officeId = profile.exists ? profile.get('officeId') : null;
  return typeof officeId === 'string' && officeId.trim() ? officeId : access.operatorUid;
}

function confirmationToken(draft: ProcessoDraft, siteUserId: string, secret: string) {
  const expiresAt = Date.now() + CONFIRMATION_TTL_MS;
  const body = Buffer.from(stableJson({ draft, siteUserId, expiresAt }), 'utf8').toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

function parseConfirmationToken(token: unknown, siteUserId: string, secret: string): ProcessoDraft | null {
  if (typeof token !== 'string') return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra || !constantTimeEqual(sign(body, secret), signature)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { draft: unknown; siteUserId: string; expiresAt: number };
    if (parsed.siteUserId !== siteUserId || !Number.isFinite(parsed.expiresAt) || parsed.expiresAt < Date.now()) return null;
    return validateDraft(parsed.draft);
  } catch { return null; }
}

function obrigacaoUpdateToken(draft: ObrigacaoUpdateDraft, siteUserId: string, secret: string) {
  const expiresAt = Date.now() + CONFIRMATION_TTL_MS;
  const body = Buffer.from(stableJson({ kind: 'obrigacao-update', draft, siteUserId, expiresAt }), 'utf8').toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

function parseObrigacaoUpdateToken(token: unknown, siteUserId: string, secret: string): ObrigacaoUpdateDraft | null {
  if (typeof token !== 'string') return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra || !constantTimeEqual(sign(body, secret), signature)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { kind?: string; draft?: unknown; siteUserId?: string; expiresAt?: number };
    if (parsed.kind !== 'obrigacao-update' || parsed.siteUserId !== siteUserId || !Number.isFinite(parsed.expiresAt) || (parsed.expiresAt as number) < Date.now()) return null;
    return validateObrigacaoUpdate(parsed.draft);
  } catch { return null; }
}
function uploadToken(draft: UploadDraft, secret: string) { const body = Buffer.from(stableJson(draft), 'utf8').toString('base64url'); return `${body}.${sign(body, secret)}`; }
function parseUploadToken(token: unknown, secret: string): UploadDraft | null {
  if (typeof token !== 'string') return null; const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra || !constantTimeEqual(sign(body, secret), signature)) return null;
  try { const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as UploadDraft; return parsed.expiresAt >= Date.now() && parsed.uploadId && parsed.obrigacaoId && parsed.officeId && parsed.siteUserId ? parsed : null; } catch { return null; }
}

const DOT_ACTOR_NAME = 'Dot · Assistente CALC';

// Perfil técnico sem conta Firebase Auth: aparece como executor/auditoria, mas
// não pode fazer login nem consumir uma vaga humana da equipe.
async function ensureDotActor(officeId: string) {
  const uid = `dot-assistente-${officeId}`;
  await db.collection('usuarios').doc(uid).set({
    uid,
    nome: DOT_ACTOR_NAME,
    email: `dot+${officeId.slice(0, 24)}@sistema.local`,
    role: 'staff',
    status: 'ativo',
    officeId,
    isSystem: true,
    loginDisabled: true,
    integracao: 'mcp-dot',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
  return { uid, nome: DOT_ACTOR_NAME };
}

export const dotMcpBridge = onRequest(
  { region: 'us-central1', timeoutSeconds: 30, memory: '256MiB', secrets: [dotMcpSecret, dotMcpAccessConfig] },
  async (req, res) => {
    if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
    try {
      const secret = dotMcpSecret.value();
      const timestamp = readHeader(req, 'x-calc-timestamp');
      const signature = readHeader(req, 'x-calc-signature');
      const siteUserId = readHeader(req, 'x-calc-site-user-id');
      const siteUserEmail = readHeader(req, 'x-calc-site-user-email');
      const time = Number(timestamp);
      if (!timestamp || !signature || !siteUserId || !Number.isFinite(time) || Math.abs(Date.now() - time) > MAX_CLOCK_SKEW_MS) return json(res, 401, { error: 'Chamada não autenticada.' });
      // Assina os mesmos bytes enviados pelo Worker. Recriar o JSON aqui pode
      // alterar ordem/formatação e invalidar uma assinatura legítima.
      const rawBody = Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : stableJson(req.body);
      if (!constantTimeEqual(sign(`${timestamp}.${rawBody}`, secret), signature)) return json(res, 401, { error: 'Assinatura inválida.' });
      const access = parseAccessConfig();
      const emailAuthorized = Boolean(siteUserEmail) && (access.siteUserEmails || []).includes(siteUserEmail.toLowerCase());
      const idAuthorized = (access.siteUserIds || []).includes(siteUserId);
      if (!idAuthorized && !emailAuthorized) return json(res, 403, { error: 'Identidade do Site não autorizada.' });
      const officeId = await resolveOfficeId(access, siteUserEmail);
      const action = req.body?.action;
      if (action === 'buscar_clientes') {
        const term = typeof req.body?.termo === 'string' ? req.body.termo.trim().toLowerCase() : '';
        const status = req.body?.status === 'ativo' || req.body?.status === 'inativo' ? req.body.status : undefined;
        const snapshot = await db.collection('clientes').where('userId', '==', officeId).limit(100).get();
        const clientes = snapshot.docs.map(doc => ({ id: doc.id, nome_empresa: String(doc.get('nome_empresa') || ''), cnpj: doc.get('cnpj') || null, status: doc.get('status') || 'ativo', regime_tributario: doc.get('regime_tributario') || null }))
          .filter(cliente => (!status || cliente.status === status) && (!term || `${cliente.nome_empresa} ${cliente.cnpj || ''}`.toLowerCase().includes(term))).slice(0, 25);
        return json(res, 200, { clientes, totalRetornado: clientes.length, limite: 25 });
      }
      if (action === 'listar_responsaveis') {
        const snapshot = await db.collection('funcionarios').where('userId', '==', officeId).get();
        const responsaveis = snapshot.docs.map(doc => ({ id: doc.id, nome: doc.get('nome') || '', cargo: doc.get('cargo') || null, departamentoId: doc.get('departamentoId') || null }))
          .sort((a, b) => String(a.nome).localeCompare(String(b.nome))).slice(0, 100);
        return json(res, 200, { responsaveis, totalRetornado: responsaveis.length, limite: 100 });
      }
      if (action === 'listar_processos') {
        const status = ['pendente', 'em_andamento', 'concluido', 'suspenso'].includes(req.body?.status) ? req.body.status : undefined;
        const clienteId = typeof req.body?.clienteId === 'string' ? req.body.clienteId : undefined;
        const snapshot = await db.collection('processos').where('userId', '==', officeId).limit(100).get();
        const processos = snapshot.docs.map(doc => ({ id: doc.id, titulo: doc.get('titulo') || '', clienteId: doc.get('clienteId') || null, status: doc.get('status') || 'pendente', responsavelId: doc.get('responsavelId') || null, dataEntregaEstimada: doc.get('dataEntregaEstimada') || null, etapas: doc.get('etapas') || [] }))
          .filter(processo => (!status || processo.status === status) && (!clienteId || processo.clienteId === clienteId)).slice(0, 50);
        return json(res, 200, { processos, totalRetornado: processos.length });
      }
      if (action === 'listar_obrigacoes') {
        const status = ['pendente', 'em_andamento', 'aguardando_cliente', 'concluido'].includes(req.body?.status) ? req.body.status : undefined;
        const clienteId = typeof req.body?.clienteId === 'string' ? req.body.clienteId : undefined;
        const competencia = typeof req.body?.competencia === 'string' && /^\d{4}-\d{2}$/.test(req.body.competencia) ? req.body.competencia : undefined;
        const ate = typeof req.body?.ate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.ate) ? req.body.ate : undefined;
        // O limite deve ser aplicado depois dos filtros em memória. Aplicá-lo aqui
        // truncava arbitrariamente o escritório e podia ocultar obrigações válidas
        // de uma cliente, como ocorreu na consulta da Ninar.
        const snapshot = await db.collection('obrigacoes').where('userId', '==', officeId).get();
        const obrigacoes = snapshot.docs.map(doc => ({
          id: doc.id,
          titulo: doc.get('titulo') || '',
          clienteId: doc.get('clienteId') || null,
          mesCompetencia: doc.get('mesCompetencia') || doc.get('competencia') || null,
          dataVencimento: doc.get('dataVencimento') || null,
          dataMeta: doc.get('dataMeta') || null,
          status: doc.get('status') || 'pendente',
          prioridade: doc.get('prioridade') || 'media',
          departamentoPrincipal: doc.get('departamentoPrincipal') || null,
          aguardandoCliente: doc.get('aguardandoCliente') === true,
        })).filter(obrigacao =>
          (!status || obrigacao.status === status) &&
          (!clienteId || obrigacao.clienteId === clienteId) &&
          (!competencia || obrigacao.mesCompetencia === competencia) &&
          (!ate || (obrigacao.dataVencimento && obrigacao.dataVencimento <= ate))
        ).sort((a, b) => String(a.dataVencimento || '9999-12-31').localeCompare(String(b.dataVencimento || '9999-12-31'))).slice(0, 50);
        const clienteIds = [...new Set(obrigacoes.map(obrigacao => obrigacao.clienteId).filter((id): id is string => Boolean(id)))];
        const clientes = await Promise.all(clienteIds.map(async id => {
          const cliente = await db.collection('clientes').doc(id).get();
          return [id, cliente.exists && cliente.get('userId') === officeId ? String(cliente.get('nome_empresa') || '') : ''] as const;
        }));
        const nomesClientes = new Map(clientes);
        return json(res, 200, { obrigacoes: obrigacoes.map(obrigacao => ({ ...obrigacao, cliente: obrigacao.clienteId ? nomesClientes.get(obrigacao.clienteId) || null : null })), totalRetornado: obrigacoes.length, limite: 50 });
      }
      if (action === 'listar_documentos_cliente') {
        const clienteId = typeof req.body?.clienteId === 'string' ? req.body.clienteId.trim() : '';
        if (!clienteId) return json(res, 400, { error: 'clienteId é obrigatório.' });
        const cliente = await assertClient(clienteId, officeId);
        const snapshot = await db.collection('documentos').where('userId', '==', officeId).where('clienteId', '==', clienteId).get();
        const documentos = snapshot.docs.map(doc => ({
          id: doc.id, nome: doc.get('nome') || 'Documento sem nome', categoria: doc.get('categoria') || null,
          tipo: doc.get('tipo') || null, tamanho: doc.get('tamanho') || null, dataVencimento: doc.get('dataVencimento') || null,
          url: doc.get('url') || null,
        })).sort((a, b) => String(a.nome).localeCompare(String(b.nome))).slice(0, 50);
        return json(res, 200, { cliente: cliente.nome_empresa, documentos, totalRetornado: documentos.length, limite: 50 });
      }
      if (action === 'listar_guias_obrigacoes') {
        const clienteId = typeof req.body?.clienteId === 'string' ? req.body.clienteId.trim() : undefined;
        const competencia = typeof req.body?.competencia === 'string' && /^\d{4}-\d{2}$/.test(req.body.competencia) ? req.body.competencia : undefined;
        const status = ['pendente', 'em_andamento', 'aguardando_cliente', 'concluido'].includes(req.body?.status) ? req.body.status : undefined;
        const somenteSemDocumento = req.body?.somenteSemDocumento === true;
        if (clienteId) await assertClient(clienteId, officeId);
        const snapshot = await db.collection('obrigacoes').where('userId', '==', officeId).get();
        const guias = snapshot.docs.map(doc => {
          const linkDocumento = doc.get('linkDocumento') || null;
          const comprovanteUrl = doc.get('comprovanteUrl') || null;
          const anexos = Array.isArray(doc.get('anexos')) ? doc.get('anexos') : [];
          const historicoGuias = Array.isArray(doc.get('historicoGuias')) ? doc.get('historicoGuias') : [];
          const guiasComplementares = Array.isArray(doc.get('guiasComplementares')) ? doc.get('guiasComplementares') : [];
          return {
            id: doc.id, titulo: doc.get('titulo') || '', clienteId: doc.get('clienteId') || null,
            competencia: doc.get('mesCompetencia') || doc.get('competencia') || null,
            dataVencimento: doc.get('dataVencimento') || null, status: doc.get('status') || 'pendente',
            tipoDocumento: doc.get('tipoDocumento') || null, linkDocumento, comprovanteUrl,
            anexos: anexos.length, historicoGuias: historicoGuias.length, guiasComplementares: guiasComplementares.length,
            temDocumento: Boolean(linkDocumento || comprovanteUrl || anexos.length || historicoGuias.length || guiasComplementares.length),
          };
        }).filter(guia =>
          (!clienteId || guia.clienteId === clienteId) &&
          (!competencia || guia.competencia === competencia) &&
          (!status || guia.status === status) &&
          (!somenteSemDocumento || !guia.temDocumento)
        ).sort((a, b) => String(a.dataVencimento || '9999-12-31').localeCompare(String(b.dataVencimento || '9999-12-31'))).slice(0, 50);
        const clienteIds = [...new Set(guias.map(guia => guia.clienteId).filter((id): id is string => Boolean(id)))];
        const clientes = await Promise.all(clienteIds.map(async id => {
          const cliente = await db.collection('clientes').doc(id).get();
          return [id, cliente.exists && cliente.get('userId') === officeId ? String(cliente.get('nome_empresa') || '') : ''] as const;
        }));
        const nomesClientes = new Map(clientes);
        return json(res, 200, { guias: guias.map(guia => ({ ...guia, cliente: guia.clienteId ? nomesClientes.get(guia.clienteId) || null : null })), totalRetornado: guias.length, limite: 50 });
      }
      if (action === 'resumo_obrigacoes') {
        const diasInformados = Number(req.body?.dias);
        const dias = Number.isInteger(diasInformados) ? Math.min(90, Math.max(1, diasInformados)) : 7;
        const hoje = hojeEmSaoPaulo();
        const ate = somarDias(hoje, dias);
        const snapshot = await db.collection('obrigacoes').where('userId', '==', officeId).get();
        const obrigacoes = snapshot.docs.map(doc => ({
          id: doc.id,
          titulo: doc.get('titulo') || '',
          clienteId: doc.get('clienteId') || null,
          dataVencimento: doc.get('dataVencimento') || null,
          dataMeta: doc.get('dataMeta') || null,
          status: doc.get('status') || 'pendente',
          prioridade: doc.get('prioridade') || 'media',
          aguardandoCliente: doc.get('aguardandoCliente') === true,
        }));
        const emAberto = obrigacoes.filter(obrigacao => obrigacao.status !== 'concluido');
        const clienteIds = [...new Set(emAberto.map(obrigacao => obrigacao.clienteId).filter((id): id is string => Boolean(id)))];
        const clientes = await Promise.all(clienteIds.map(async id => {
          const cliente = await db.collection('clientes').doc(id).get();
          return [id, cliente.exists && cliente.get('userId') === officeId ? String(cliente.get('nome_empresa') || '') : ''] as const;
        }));
        const nomesClientes = new Map(clientes);
        const comCliente = (obrigacao: typeof emAberto[number]) => ({ ...obrigacao, cliente: obrigacao.clienteId ? nomesClientes.get(obrigacao.clienteId) || null : null });
        const ordenarPorVencimento = (a: typeof emAberto[number], b: typeof emAberto[number]) => String(a.dataVencimento || '9999-12-31').localeCompare(String(b.dataVencimento || '9999-12-31'));
        const atrasadas = emAberto.filter(obrigacao => obrigacao.dataVencimento && obrigacao.dataVencimento < hoje).sort(ordenarPorVencimento);
        const proximas = emAberto.filter(obrigacao => obrigacao.dataVencimento && obrigacao.dataVencimento >= hoje && obrigacao.dataVencimento <= ate).sort(ordenarPorVencimento);
        const aguardandoCliente = emAberto.filter(obrigacao => obrigacao.status === 'aguardando_cliente' || obrigacao.aguardandoCliente === true).sort(ordenarPorVencimento);
        return json(res, 200, {
          dataReferencia: hoje, dias,
          totalAtrasadas: atrasadas.length,
          totalProximas: proximas.length,
          totalAguardandoCliente: aguardandoCliente.length,
          atrasadas: atrasadas.slice(0, 15).map(comCliente),
          proximas: proximas.slice(0, 15).map(comCliente),
          aguardandoCliente: aguardandoCliente.slice(0, 15).map(comCliente),
        });
      }
      if (action === 'resumo_operacional') {
        const diasInformados = Number(req.body?.dias);
        const dias = Number.isInteger(diasInformados) ? Math.min(30, Math.max(1, diasInformados)) : 7;
        const hoje = hojeEmSaoPaulo();
        const ate = somarDias(hoje, dias);
        const haSeteDias = somarDias(hoje, -7);
        const [obrigacoesSnap, processosSnap, clientesSnap, funcionariosSnap] = await Promise.all([
          db.collection('obrigacoes').where('userId', '==', officeId).get(),
          db.collection('processos').where('userId', '==', officeId).get(),
          db.collection('clientes').where('userId', '==', officeId).get(),
          db.collection('funcionarios').where('userId', '==', officeId).get(),
        ]);
        const nomesClientes = new Map(clientesSnap.docs.map(doc => [doc.id, String(doc.get('nome_empresa') || '')]));
        const nomesResponsaveis = new Map(funcionariosSnap.docs.map(doc => [doc.id, String(doc.get('nome') || '')]));
        const obrigacoesAbertas = obrigacoesSnap.docs.map(doc => ({
          id: doc.id, titulo: String(doc.get('titulo') || ''), clienteId: doc.get('clienteId') || null,
          responsavelId: doc.get('responsavelId') || null, dataVencimento: doc.get('dataVencimento') || null,
          status: doc.get('status') || 'pendente', prioridade: doc.get('prioridade') || 'media',
          aguardandoCliente: doc.get('aguardandoCliente') === true,
        })).filter(obrigacao => obrigacao.status !== 'concluido');
        const processosAbertos = processosSnap.docs.map(doc => ({
          id: doc.id, titulo: String(doc.get('titulo') || ''), clienteId: doc.get('clienteId') || null,
          responsavelId: doc.get('responsavelId') || null, status: doc.get('status') || 'em_andamento',
          dataEntregaEstimada: doc.get('dataEntregaEstimada') || null, atualizadoEm: dataDeTimestamp(doc.get('updatedAt')) || dataDeTimestamp(doc.get('createdAt')),
        })).filter(processo => processo.status !== 'concluido');
        const comNomes = <T extends { clienteId: string | null; responsavelId: string | null }>(item: T) => ({
          ...item,
          cliente: item.clienteId ? nomesClientes.get(item.clienteId) || null : null,
          responsavel: item.responsavelId ? nomesResponsaveis.get(item.responsavelId) || null : null,
        });
        const atrasadas = obrigacoesAbertas.filter(obrigacao => obrigacao.dataVencimento && obrigacao.dataVencimento < hoje).sort((a, b) => String(a.dataVencimento).localeCompare(String(b.dataVencimento)));
        const proximas = obrigacoesAbertas.filter(obrigacao => obrigacao.dataVencimento && obrigacao.dataVencimento >= hoje && obrigacao.dataVencimento <= ate).sort((a, b) => String(a.dataVencimento).localeCompare(String(b.dataVencimento)));
        const processosParados = processosAbertos.filter(processo => processo.status === 'suspenso' || (processo.atualizadoEm && processo.atualizadoEm < haSeteDias)).map(processo => ({ ...processo, motivo: processo.status === 'suspenso' ? 'suspenso' : 'sem atualização há mais de 7 dias' }));
        const porCliente = new Map<string, { cliente: string; obrigacoes: number; processos: number }>();
        for (const item of [...obrigacoesAbertas, ...processosAbertos]) {
          const id = item.clienteId || 'sem-cliente';
          const atual = porCliente.get(id) || { cliente: item.clienteId ? nomesClientes.get(item.clienteId) || 'Cliente não identificado' : 'Sem cliente', obrigacoes: 0, processos: 0 };
          if ('dataVencimento' in item) atual.obrigacoes += 1; else atual.processos += 1;
          porCliente.set(id, atual);
        }
        const porResponsavel = new Map<string, { responsavel: string; obrigacoes: number; processos: number }>();
        for (const item of [...obrigacoesAbertas, ...processosAbertos]) {
          const id = item.responsavelId || 'sem-responsavel';
          const atual = porResponsavel.get(id) || { responsavel: item.responsavelId ? nomesResponsaveis.get(item.responsavelId) || 'Responsável não identificado' : 'Sem responsável', obrigacoes: 0, processos: 0 };
          if ('dataVencimento' in item) atual.obrigacoes += 1; else atual.processos += 1;
          porResponsavel.set(id, atual);
        }
        const ordenarPendencias = (a: { obrigacoes: number; processos: number }, b: { obrigacoes: number; processos: number }) => (b.obrigacoes + b.processos) - (a.obrigacoes + a.processos);
        return json(res, 200, {
          dataReferencia: hoje, janelaDias: dias,
          totais: { obrigacoesAtrasadas: atrasadas.length, obrigacoesProximas: proximas.length, obrigacoesAguardandoCliente: obrigacoesAbertas.filter(item => item.status === 'aguardando_cliente' || item.aguardandoCliente).length, processosEmAndamento: processosAbertos.filter(item => item.status === 'em_andamento').length, processosSuspensos: processosAbertos.filter(item => item.status === 'suspenso').length, processosParados: processosParados.length },
          obrigacoesAtrasadas: atrasadas.slice(0, 15).map(comNomes),
          proximosVencimentos: proximas.slice(0, 15).map(comNomes),
          processosParados: processosParados.slice(0, 15).map(comNomes),
          pendenciasPorCliente: [...porCliente.values()].sort(ordenarPendencias).slice(0, 15),
          pendenciasPorResponsavel: [...porResponsavel.values()].sort(ordenarPendencias).slice(0, 15),
        });
      }
      if (action === 'preparar_atualizacao_obrigacao') {
        const draft = validateObrigacaoUpdate(req.body);
        if (!draft) return json(res, 400, { error: 'Atualização inválida. Informe obrigação e ao menos um campo permitido.' });
        const ref = db.collection('obrigacoes').doc(draft.obrigacaoId);
        const atual = await ref.get();
        if (!atual.exists || atual.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
        const clienteId = atual.get('clienteId');
        const cliente = clienteId ? await assertClient(String(clienteId), officeId) : null;
        const novoResponsavel = draft.atualizacao.responsavelId ? await assertResponsavel(draft.atualizacao.responsavelId, officeId) : null;
        const responsavelAtual = atual.get('responsavelId') ? await assertResponsavel(String(atual.get('responsavelId')), officeId).catch(() => null) : null;
        const antes = { status: atual.get('status') || 'pendente', dataVencimento: atual.get('dataVencimento') || null, prioridade: atual.get('prioridade') || 'media', responsavelId: atual.get('responsavelId') || null, responsavel: responsavelAtual?.nome || null };
        const depois = {
          status: draft.atualizacao.status ?? antes.status,
          dataVencimento: draft.atualizacao.dataVencimento ?? antes.dataVencimento,
          prioridade: draft.atualizacao.prioridade ?? antes.prioridade,
          responsavelId: Object.prototype.hasOwnProperty.call(draft.atualizacao, 'responsavelId') ? draft.atualizacao.responsavelId : antes.responsavelId,
          responsavel: Object.prototype.hasOwnProperty.call(draft.atualizacao, 'responsavelId') ? novoResponsavel?.nome || null : antes.responsavel,
        };
        return json(res, 200, { obrigacaoId: ref.id, titulo: atual.get('titulo') || '', cliente: cliente?.nome_empresa || null, competencia: atual.get('mesCompetencia') || atual.get('competencia') || null, antes, depois, confirmationToken: obrigacaoUpdateToken(draft, siteUserId, secret), expiresInSeconds: CONFIRMATION_TTL_MS / 1000, instrucao: 'Peça confirmação explícita antes de chamar atualizar_obrigacao_confirmada.' });
      }
      if (action === 'atualizar_obrigacao_confirmada') {
        const draft = parseObrigacaoUpdateToken(req.body?.confirmationToken, siteUserId, secret);
        if (!draft || req.body?.confirmado !== true) return json(res, 400, { error: 'Confirmação inválida ou expirada.' });
        const ref = db.collection('obrigacoes').doc(draft.obrigacaoId);
        const atual = await ref.get();
        if (!atual.exists || atual.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
        if (draft.atualizacao.responsavelId) await assertResponsavel(draft.atualizacao.responsavelId, officeId);
        const updates: Record<string, unknown> = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
        if (draft.atualizacao.status) updates.status = draft.atualizacao.status;
        if (draft.atualizacao.dataVencimento) updates.dataVencimento = draft.atualizacao.dataVencimento;
        if (draft.atualizacao.prioridade) updates.prioridade = draft.atualizacao.prioridade;
        if (Object.prototype.hasOwnProperty.call(draft.atualizacao, 'responsavelId')) updates.responsavelId = draft.atualizacao.responsavelId ?? admin.firestore.FieldValue.delete();
        if (atual.get('status') === 'concluido' && draft.atualizacao.status) {
          updates.concluidoEm = admin.firestore.FieldValue.delete();
          updates.concluidoPor = admin.firestore.FieldValue.delete();
        }
        await ref.update(updates);
        await db.collection('auditoria_dot').add({ action: 'atualizar_obrigacao', obrigacaoId: ref.id, titulo: atual.get('titulo') || '', clienteId: atual.get('clienteId') || null, alteracoes: draft.atualizacao, officeId, operatorUid: access.operatorUid, siteUserId, siteUserEmail: siteUserEmail || null, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        return json(res, 200, { obrigacaoId: ref.id, atualizado: true, alteracoes: draft.atualizacao });
      }
      if (action === 'preparar_conclusao_obrigacao') {
        const titulo = typeof req.body?.titulo === 'string' ? req.body.titulo.trim().toLowerCase() : '';
        const clienteId = typeof req.body?.clienteId === 'string' ? req.body.clienteId.trim() : undefined;
        const competencia = typeof req.body?.competencia === 'string' && /^\d{4}-\d{2}$/.test(req.body.competencia) ? req.body.competencia : undefined;
        if (!titulo) return json(res, 400, { error: 'Informe o título da obrigação.' });
        if (clienteId) await assertClient(clienteId, officeId);
        const snapshot = await db.collection('obrigacoes').where('userId', '==', officeId).get();
        const encontradas = snapshot.docs.filter(doc =>
          String(doc.get('titulo') || '').trim().toLowerCase() === titulo &&
          (!clienteId || doc.get('clienteId') === clienteId) &&
          (!competencia || (doc.get('mesCompetencia') || doc.get('competencia')) === competencia)
        );
        if (encontradas.length !== 1) return json(res, 400, { error: encontradas.length ? 'A obrigação é ambígua; informe cliente e competência.' : 'Obrigação não encontrada.' });
        const obrigacao = encontradas[0];
        const cliente = obrigacao.get('clienteId') ? await assertClient(String(obrigacao.get('clienteId')), officeId) : null;
        return json(res, 200, {
          obrigacaoId: obrigacao.id,
          titulo: obrigacao.get('titulo') || '',
          cliente: cliente?.nome_empresa || null,
          clienteId: obrigacao.get('clienteId') || null,
          competencia: obrigacao.get('mesCompetencia') || obrigacao.get('competencia') || null,
          dataVencimento: obrigacao.get('dataVencimento') || null,
          status: obrigacao.get('status') || 'pendente',
          jaConcluida: obrigacao.get('status') === 'concluido',
          instrucao: 'Peça confirmação explícita antes de chamar concluir_obrigacao_confirmada.',
        });
      }
      if (action === 'concluir_obrigacao_confirmada') {
        if (req.body?.confirmado !== true || typeof req.body?.obrigacaoId !== 'string') return json(res, 400, { error: 'obrigacaoId e confirmação são obrigatórios.' });
        const ref = db.collection('obrigacoes').doc(req.body.obrigacaoId);
        const atual = await ref.get();
        if (!atual.exists || atual.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
        if (atual.get('status') === 'concluido') return json(res, 200, { obrigacaoId: ref.id, jaConcluida: true, alterado: false });
        const clienteId = atual.get('clienteId');
        if (clienteId) await assertClient(String(clienteId), officeId);
        const concluidoEm = new Date().toISOString();
        const actor = await ensureDotActor(officeId);
        await ref.update({ status: 'concluido', concluidoEm, concluidoPor: actor.nome, concluidoPorId: actor.uid, concluidoVia: 'mcp-dot', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
        await db.collection('auditoria_dot').add({ action: 'concluir_obrigacao', obrigacaoId: ref.id, titulo: atual.get('titulo') || '', clienteId: clienteId || null, officeId, actorUid: actor.uid, operatorUid: access.operatorUid, siteUserId, siteUserEmail: siteUserEmail || null, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        return json(res, 200, { obrigacaoId: ref.id, titulo: atual.get('titulo') || '', status: 'concluido', concluidoEm, concluidoPor: actor.nome, alterado: true });
      }
      if (action === 'preparar_protocolo_obrigacao') {
        const obrigacaoId = typeof req.body?.obrigacaoId === 'string' ? req.body.obrigacaoId.trim() : '';
        if (!obrigacaoId) return json(res, 400, { error: 'obrigacaoId é obrigatório.' });
        const obrigacao = await db.collection('obrigacoes').doc(obrigacaoId).get();
        if (!obrigacao.exists || obrigacao.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
        const clienteId = obrigacao.get('clienteId'); const cliente = clienteId ? await assertClient(String(clienteId), officeId) : null;
        return json(res, 200, { obrigacaoId, titulo: obrigacao.get('titulo') || '', cliente: cliente?.nome_empresa || null, competencia: obrigacao.get('mesCompetencia') || obrigacao.get('competencia') || null, arquivoVinculado: Boolean(obrigacao.get('linkDocumento')), jaProtocolada: Boolean(obrigacao.get('idProtocolo')), instrucao: 'Pergunte explicitamente se o arquivo também deve ser enviado ao Portal do Cliente. Só depois da resposta e confirmação chame protocolar_obrigacao_confirmada.' });
      }
      if (action === 'protocolar_obrigacao_confirmada') {
        const obrigacaoId = typeof req.body?.obrigacaoId === 'string' ? req.body.obrigacaoId.trim() : '';
        const enviarAoPortal = req.body?.enviarAoPortal;
        if (!obrigacaoId || req.body?.confirmado !== true || typeof enviarAoPortal !== 'boolean') return json(res, 400, { error: 'obrigacaoId, enviarAoPortal e confirmação são obrigatórios.' });
        const ref = db.collection('obrigacoes').doc(obrigacaoId); const atual = await ref.get();
        if (!atual.exists || atual.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
        if (atual.get('idProtocolo')) return json(res, 400, { error: 'A obrigação já possui protocolo.' });
        if (enviarAoPortal && !atual.get('linkDocumento')) return json(res, 400, { error: 'Não há documento vinculado para enviar ao Portal do Cliente.' });
        const clienteId = atual.get('clienteId'); if (clienteId) await assertClient(String(clienteId), officeId);
        const actor = await ensureDotActor(officeId); const concluidoEm = new Date().toISOString();
        const idProtocolo = `PROT-DOT-${Date.now()}-${ref.id.slice(0, 4).toUpperCase()}`;
        await ref.update({ status: 'concluido', concluidoEm, concluidoPor: actor.nome, concluidoPorId: actor.uid, concluidoVia: 'mcp-dot', idProtocolo, protocoladoPor: actor.nome, protocoladoPorId: actor.uid, exibirPortalCliente: enviarAoPortal, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
        await db.collection('auditoria_dot').add({ action: 'protocolar_obrigacao', obrigacaoId: ref.id, titulo: atual.get('titulo') || '', clienteId: clienteId || null, officeId, actorUid: actor.uid, enviarAoPortal, idProtocolo, operatorUid: access.operatorUid, siteUserId, siteUserEmail: siteUserEmail || null, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        return json(res, 200, { obrigacaoId: ref.id, titulo: atual.get('titulo') || '', idProtocolo, concluidoEm, concluidoPor: actor.nome, enviadoAoPortal: enviarAoPortal });
      }
      if (action === 'atualizar_processo_confirmado') {
        if (req.body?.confirmado !== true || typeof req.body?.processoId !== 'string') return json(res, 400, { error: 'Confirmação e processoId são obrigatórios.' });
        const ref = db.collection('processos').doc(req.body.processoId);
        const current = await ref.get();
        if (!current.exists || current.get('userId') !== officeId) return json(res, 404, { error: 'Processo não encontrado no escritório autorizado.' });
        const updates: Record<string, unknown> = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
        if (['pendente', 'em_andamento', 'concluido', 'suspenso'].includes(req.body?.status)) updates.status = req.body.status;
        if (typeof req.body?.responsavelId === 'string') updates.responsavelId = req.body.responsavelId;
        if (typeof req.body?.dataEntregaEstimada === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dataEntregaEstimada)) updates.dataEntregaEstimada = req.body.dataEntregaEstimada;
        if (Array.isArray(req.body?.etapas) && req.body.etapas.length <= 30) updates.etapas = req.body.etapas;
        if (Object.keys(updates).length === 1) return json(res, 400, { error: 'Nenhuma atualização válida informada.' });
        await ref.update(updates);
        await db.collection('auditoria_dot').add({ action: 'atualizar_processo', processId: ref.id, officeId, operatorUid: access.operatorUid, siteUserId, siteUserEmail: siteUserEmail || null, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        return json(res, 200, { id: ref.id, atualizado: true });
      }
      if (action === 'concluir_etapa_confirmada') {
        if (req.body?.confirmado !== true || typeof req.body?.processoId !== 'string' || typeof req.body?.etapa !== 'string') return json(res, 400, { error: 'processoId, etapa e confirmação são obrigatórios.' });
        const ref = db.collection('processos').doc(req.body.processoId);
        const current = await ref.get();
        if (!current.exists || current.get('userId') !== officeId) return json(res, 404, { error: 'Processo não encontrado no escritório autorizado.' });
        const needle = req.body.etapa.trim().toLowerCase();
        const etapas = Array.isArray(current.get('etapas')) ? current.get('etapas') : [];
        const matches = etapas.map((etapa: any, index: number) => ({ etapa, index })).filter(({ etapa }: any) => String(etapa.id || '').toLowerCase() === needle || String(etapa.titulo || '').trim().toLowerCase() === needle);
        if (matches.length !== 1) return json(res, 400, { error: matches.length ? 'A etapa é ambígua; use o ID exato.' : 'Etapa não encontrada.' });
        const { index } = matches[0];
        etapas[index] = { ...etapas[index], concluido: true, concluidoEm: new Date().toISOString(), concluidoPor: access.operatorUid };
        const concluido = etapas.length > 0 && etapas.every((etapa: any) => etapa.concluido === true);
        await ref.update({ etapas, status: concluido ? 'concluido' : (current.get('status') || 'em_andamento'), updatedAt: admin.firestore.FieldValue.serverTimestamp() });
        await db.collection('auditoria_dot').add({ action: 'concluir_etapa', processId: ref.id, etapa: etapas[index].titulo || etapas[index].id, officeId, operatorUid: access.operatorUid, siteUserId, siteUserEmail: siteUserEmail || null, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        return json(res, 200, { processoId: ref.id, etapaConcluida: etapas[index].titulo || etapas[index].id, processoConcluido: concluido });
      }
      if (action === 'preparar_conclusao_etapa') {
        const processoNome = typeof req.body?.processo === 'string' ? req.body.processo.trim().toLowerCase() : '';
        const etapaNome = typeof req.body?.etapa === 'string' ? req.body.etapa.trim().toLowerCase() : '';
        if (!processoNome || !etapaNome) return json(res, 400, { error: 'Informe processo e etapa.' });
        const snapshot = await db.collection('processos').where('userId', '==', officeId).limit(100).get();
        const processos = snapshot.docs.filter(doc => String(doc.get('titulo') || '').trim().toLowerCase() === processoNome);
        if (processos.length !== 1) return json(res, 400, { error: processos.length ? 'O processo é ambíguo.' : 'Processo não encontrado.' });
        const processo = processos[0]; const etapas = Array.isArray(processo.get('etapas')) ? processo.get('etapas') : [];
        const etapasEncontradas = etapas.filter((etapa: any) => String(etapa.titulo || '').trim().toLowerCase() === etapaNome);
        if (etapasEncontradas.length !== 1) return json(res, 400, { error: etapasEncontradas.length ? 'A etapa é ambígua.' : 'Etapa não encontrada.' });
        const etapa = etapasEncontradas[0];
        return json(res, 200, { processoId: processo.id, processo: processo.get('titulo'), etapa: etapa.titulo, etapaId: etapa.id, concluida: etapa.concluido === true, instrucao: 'Peça confirmação explícita antes de chamar concluir_etapa_confirmada.' });
      }
      if (action === 'preparar_processo') {
        const draft = validateDraft(req.body?.processo);
        if (!draft) return json(res, 400, { error: 'Dados do processo inválidos.' });
        const cliente = await assertClient(draft.clientId, officeId);
        if (cliente.status === 'inativo') return json(res, 400, { error: 'Não é permitido criar processo para cliente inativo.' });
        return json(res, 200, { cliente, processo: draft, confirmationToken: confirmationToken(draft, siteUserId, secret), expiresInSeconds: CONFIRMATION_TTL_MS / 1000 });
      }
      if (action === 'criar_processo_confirmado') {
        const draft = parseConfirmationToken(req.body?.confirmationToken, siteUserId, secret);
        if (!draft || req.body?.confirmado !== true) return json(res, 400, { error: 'Confirmação inválida ou expirada.' });
        const cliente = await assertClient(draft.clientId, officeId);
        if (cliente.status === 'inativo') return json(res, 400, { error: 'Não é permitido criar processo para cliente inativo.' });
        const processoRef = db.collection('processos').doc();
        const auditRef = db.collection('auditoria_dot').doc();
        const etapas = draft.etapas.map((etapa, index) => ({ id: randomUUID(), titulo: etapa.titulo, concluido: false, ...(etapa.instrucoes ? { instrucoes: etapa.instrucoes } : {}), ...(etapa.diasEstimados !== undefined ? { diasEstimados: etapa.diasEstimados } : {}), ordem: index + 1, checklist: [] }));
        const batch = db.batch();
        const { clientId, ...processo } = draft;
        batch.set(processoRef, { ...processo, clienteId: clientId, etapas, status: 'em_andamento', userId: officeId, createdBy: access.operatorUid, createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp(), dotAuditId: auditRef.id });
        batch.set(auditRef, { action: 'criar_processo', processId: processoRef.id, clientId: cliente.id, clientName: cliente.nome_empresa, officeId, operatorUid: access.operatorUid, siteUserId, siteUserEmail: siteUserEmail || null, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        await batch.commit();
        return json(res, 201, { id: processoRef.id, titulo: draft.titulo, cliente: cliente.nome_empresa, status: 'em_andamento' });
      }
      if (action === 'preparar_anexo_obrigacao') {
        const obrigacaoId = typeof req.body?.obrigacaoId === 'string' ? req.body.obrigacaoId.trim() : '';
        const substituir = req.body?.substituir === true;
        const concluirAoAnexar = req.body?.concluirAoAnexar === true;
        if (!obrigacaoId) return json(res, 400, { error: 'obrigacaoId é obrigatório.' });
        const obrigacao = await db.collection('obrigacoes').doc(obrigacaoId).get();
        if (!obrigacao.exists || obrigacao.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
        if (obrigacao.get('linkDocumento') && !substituir) return json(res, 400, { error: 'A obrigação já possui documento. Informe substituir=true para trocar o arquivo.' });
        const clienteId = obrigacao.get('clienteId'); const cliente = clienteId ? await assertClient(String(clienteId), officeId) : null;
        const uploadId = randomUUID(); const expiresAt = Date.now() + UPLOAD_TTL_MS;
        const token = uploadToken({ uploadId, obrigacaoId, officeId, siteUserId, expiresAt, substituir, concluirAoAnexar }, secret);
        return json(res, 200, { uploadId, uploadToken: token, titulo: obrigacao.get('titulo') || '', cliente: cliente?.nome_empresa || null, competencia: obrigacao.get('mesCompetencia') || obrigacao.get('competencia') || null, concluirAoAnexar, expiresInSeconds: UPLOAD_TTL_MS / 1000, instrucao: 'Abra o uploadUrl, selecione o arquivo e depois confirme o anexo nesta conversa.' });
      }
      if (action === 'confirmar_anexo_obrigacao') {
        if (req.body?.confirmado !== true || typeof req.body?.uploadId !== 'string') return json(res, 400, { error: 'uploadId e confirmação são obrigatórios.' });
        const upload = await db.collection('dot_uploads').doc(req.body.uploadId).get();
        if (!upload.exists || upload.get('officeId') !== officeId || upload.get('siteUserId') !== siteUserId || upload.get('status') !== 'uploaded' || Number(upload.get('expiresAt')) < Date.now()) return json(res, 400, { error: 'Upload não encontrado, expirado ou já confirmado.' });
        const ref = db.collection('obrigacoes').doc(String(upload.get('obrigacaoId'))); const obrigacao = await ref.get();
        if (!obrigacao.exists || obrigacao.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
        if (obrigacao.get('linkDocumento') && !upload.get('substituir')) return json(res, 409, { error: 'A obrigação recebeu outro documento; prepare um novo envio para substituir.' });
        const actor = await ensureDotActor(officeId);
        const updates: Record<string, unknown> = { linkDocumento: upload.get('url'), nomeDocumento: upload.get('fileName'), documentoAnexadoPor: actor.nome, documentoAnexadoPorId: actor.uid, updatedAt: admin.firestore.FieldValue.serverTimestamp() };
        if (upload.get('concluirAoAnexar') && obrigacao.get('status') !== 'concluido') { updates.status = 'concluido'; updates.concluidoEm = new Date().toISOString(); updates.concluidoPor = actor.nome; updates.concluidoPorId = actor.uid; updates.concluidoVia = 'mcp-dot'; }
        const batch = db.batch(); batch.update(ref, updates as any); batch.update(upload.ref, { status: 'confirmed', confirmedAt: admin.firestore.FieldValue.serverTimestamp(), cleanupAt: admin.firestore.FieldValue.delete() }); batch.set(db.collection('auditoria_dot').doc(), { action: 'anexar_documento_obrigacao', obrigacaoId: ref.id, uploadId: upload.id, officeId, actorUid: actor.uid, operatorUid: access.operatorUid, siteUserId, siteUserEmail: siteUserEmail || null, createdAt: admin.firestore.FieldValue.serverTimestamp() }); await batch.commit();
        return json(res, 200, { obrigacaoId: ref.id, arquivo: upload.get('fileName'), anexado: true, concluida: updates.status === 'concluido' });
      }
      return json(res, 400, { error: 'Ação inválida.' });
    } catch (error) {
      console.error('Erro na ponte MCP Dot:', error);
      return json(res, 500, { error: 'Erro interno na ponte MCP.' });
    }
  },
);

// Recebe o binário exclusivamente do Worker do Site privado. O navegador nunca
// grava diretamente no bucket e o link só entra na obrigação após a confirmação
// explícita na conversa MCP.
export const dotMcpUpload = onRequest(
  { region: 'us-central1', timeoutSeconds: 60, memory: '256MiB', secrets: [dotMcpSecret, dotMcpAccessConfig] },
  async (req, res) => {
    if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
    try {
      const secret = dotMcpSecret.value();
      const timestamp = readHeader(req, 'x-calc-timestamp');
      const signature = readHeader(req, 'x-calc-signature');
      const siteUserId = readHeader(req, 'x-calc-site-user-id');
      const siteUserEmail = readHeader(req, 'x-calc-site-user-email');
      const time = Number(timestamp);
      const raw = Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.from(req.rawBody || '');
      if (!timestamp || !signature || !siteUserId || !Number.isFinite(time) || Math.abs(Date.now() - time) > MAX_CLOCK_SKEW_MS) return json(res, 401, { error: 'Chamada não autenticada.' });
      if (!constantTimeEqual(sign(`${timestamp}.${raw.toString('base64')}`, secret), signature)) return json(res, 401, { error: 'Assinatura inválida.' });
      if (!raw.length || raw.length > MAX_UPLOAD_BYTES) return json(res, 400, { error: 'O arquivo deve ter entre 1 byte e 10 MB.' });

      const access = parseAccessConfig();
      const emailAuthorized = Boolean(siteUserEmail) && (access.siteUserEmails || []).includes(siteUserEmail.toLowerCase());
      const idAuthorized = (access.siteUserIds || []).includes(siteUserId);
      if (!idAuthorized && !emailAuthorized) return json(res, 403, { error: 'Identidade do Site não autorizada.' });
      const officeId = await resolveOfficeId(access, siteUserEmail);
      const draft = parseUploadToken(readHeader(req, 'x-calc-upload-token'), secret);
      if (!draft || draft.officeId !== officeId || draft.siteUserId !== siteUserId) return json(res, 400, { error: 'Autorização de upload inválida ou expirada.' });

      let originalName = 'arquivo';
      try { originalName = decodeURIComponent(readHeader(req, 'x-calc-file-name') || 'arquivo'); } catch { return json(res, 400, { error: 'Nome de arquivo inválido.' }); }
      const fileName = safeFileName(originalName);
      const contentType = (readHeader(req, 'content-type') || '').split(';')[0].trim().toLowerCase();
      if (!isAllowedUpload(fileName, contentType)) return json(res, 400, { error: 'Tipo de arquivo não permitido. Envie PDF, imagem, Word ou Excel.' });

      const obrigacao = await db.collection('obrigacoes').doc(draft.obrigacaoId).get();
      if (!obrigacao.exists || obrigacao.get('userId') !== officeId) return json(res, 404, { error: 'Obrigação não encontrada no escritório autorizado.' });
      const uploadRef = db.collection('dot_uploads').doc(draft.uploadId);
      if ((await uploadRef.get()).exists) return json(res, 409, { error: 'Este upload já foi utilizado.' });

      const path = `documentos/${officeId}/obrigacoes/${draft.obrigacaoId}/${draft.uploadId}-${fileName}`;
      const downloadToken = randomUUID();
      const file = admin.storage().bucket().file(path);
      await file.save(raw, { resumable: false, validation: 'crc32c', metadata: { contentType: contentType || undefined, metadata: { firebaseStorageDownloadTokens: downloadToken } } });
      const url = `https://firebasestorage.googleapis.com/v0/b/${file.bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${downloadToken}`;
      await uploadRef.create({
        officeId, siteUserId, siteUserEmail: siteUserEmail || null, obrigacaoId: draft.obrigacaoId,
        substituir: draft.substituir, concluirAoAnexar: draft.concluirAoAnexar,
        fileName, contentType: contentType || null, size: raw.length, path, url,
        status: 'uploaded', expiresAt: draft.expiresAt, cleanupAt: draft.expiresAt, createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return json(res, 201, { uploadId: draft.uploadId, arquivo: fileName, tamanho: raw.length, instrucao: 'Upload recebido. Volte ao ChatGPT e confirme o anexo.' });
    } catch (error) {
      console.error('Erro no upload MCP Dot:', error);
      return json(res, 500, { error: 'Não foi possível receber o arquivo.' });
    }
  },
);

// Remove apenas uploads temporários que nunca foram confirmados. Registros já
// vinculados perdem cleanupAt na confirmação e, portanto, não entram nesta fila.
export const dotMcpCleanupExpiredUploads = onSchedule(
  { region: 'us-central1', schedule: 'every 1 hours', timeZone: 'America/Sao_Paulo' },
  async () => {
    const now = Date.now();
    const snapshot = await db.collection('dot_uploads').where('cleanupAt', '<=', now).limit(100).get();
    let removed = 0;
    for (const upload of snapshot.docs) {
      const path = upload.get('path');
      if (typeof path === 'string' && path) await admin.storage().bucket().file(path).delete({ ignoreNotFound: true });
      await upload.ref.delete();
      removed += 1;
    }
    console.log(`Limpeza Dot: ${removed} upload(s) temporário(s) removido(s).`);
  },
);
