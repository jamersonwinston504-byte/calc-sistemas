import * as admin from 'firebase-admin';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';

const db = admin.firestore();
const dotMcpSecret = defineSecret('DOT_MCP_SHARED_SECRET');
const dotMcpAccessConfig = defineSecret('DOT_MCP_ACCESS_CONFIG');
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const CONFIRMATION_TTL_MS = 5 * 60 * 1000;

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

function readHeader(req: any, name: string): string {
  const value = req.get(name);
  return typeof value === 'string' ? value : '';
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

async function assertClient(clientId: string, officeId: string) {
  const snapshot = await db.collection('clientes').doc(clientId).get();
  if (!snapshot.exists || snapshot.get('userId') !== officeId) throw new Error('Cliente não encontrado no escritório autorizado.');
  return { id: snapshot.id, nome_empresa: String(snapshot.get('nome_empresa') || ''), cnpj: snapshot.get('cnpj') || null, status: snapshot.get('status') || 'ativo' };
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
      if (action === 'listar_processos') {
        const status = ['pendente', 'em_andamento', 'concluido', 'suspenso'].includes(req.body?.status) ? req.body.status : undefined;
        const clienteId = typeof req.body?.clienteId === 'string' ? req.body.clienteId : undefined;
        const snapshot = await db.collection('processos').where('userId', '==', officeId).limit(100).get();
        const processos = snapshot.docs.map(doc => ({ id: doc.id, titulo: doc.get('titulo') || '', clienteId: doc.get('clienteId') || null, status: doc.get('status') || 'pendente', responsavelId: doc.get('responsavelId') || null, dataEntregaEstimada: doc.get('dataEntregaEstimada') || null, etapas: doc.get('etapas') || [] }))
          .filter(processo => (!status || processo.status === status) && (!clienteId || processo.clienteId === clienteId)).slice(0, 50);
        return json(res, 200, { processos, totalRetornado: processos.length });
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
      return json(res, 400, { error: 'Ação inválida.' });
    } catch (error) {
      console.error('Erro na ponte MCP Dot:', error);
      return json(res, 500, { error: 'Erro interno na ponte MCP.' });
    }
  },
);
