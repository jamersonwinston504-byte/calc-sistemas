import * as admin from 'firebase-admin';
import {
  onDocumentCreated,
  onDocumentUpdated,
  onDocumentWritten,
} from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  sendDocumentoRecebidoEmailToOffice,
  sendNovaGuiaEmailToClient,
  sendNovaSolicitacaoEmailToClient,
  sendPagamentoConfirmadoEmailToOffice,
  sendTestBrandedEmail,
} from './emailService';

const PORTAL_CLIENTE_URL = 'https://clientes.calcsistemas.com.br';
const PORTAL_CONTADOR_URL = 'https://app.calcsistemas.com.br';

const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/unregistered',
]);

interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  priority?: 'normal' | 'high';
  page?: string;
  tab?: string;
  recordId?: string;
}

function db() {
  return admin.firestore();
}

function formatDateBr(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function isNaoExigePagamento(data: Record<string, any>): boolean {
  const tipoDoc = String(data.tipoDocumento || '').toLowerCase();
  const tipoObrig = String(data.tipoObrigacao || '').toLowerCase();
  const titulo = String(data.titulo || '').toLowerCase();
  return (
    ['declaracao', 'recibo', 'folha', 'certidao'].includes(tipoDoc) ||
    tipoObrig === 'entrega' ||
    tipoObrig === 'certidão' ||
    tipoObrig === 'certidao' ||
    data.geraGuiaPagamento === false ||
    /certid[aã]o|declara|recibo|\bcnd\b|\bcrf\b/.test(titulo)
  );
}

function isFinalizadaCliente(data: Record<string, any>): boolean {
  if (data.pagoPeloCliente) return true;
  if (isNaoExigePagamento(data) && Boolean(data.lidoEm)) return true;
  return false;
}

function hasCiencia(data?: Record<string, any>): boolean {
  if (!data) return false;
  if (data.lidoEm) return true;
  if (Array.isArray(data.historico)) {
    return data.historico.some((item: any) => item?.tipo === 'ciencia_portal');
  }
  return false;
}

async function getClienteNome(clienteId?: string): Promise<string> {
  if (!clienteId) return 'Cliente';
  try {
    const snap = await db().collection('clientes').doc(clienteId).get();
    if (snap.exists) {
      return String(snap.data()?.nome_empresa || 'Cliente');
    }
  } catch {
    // fallback
  }
  return 'Cliente';
}

export async function sendPushToDocs(
  tokenDocs: admin.firestore.QueryDocumentSnapshot[],
  payload: PushPayload
): Promise<number> {
  if (tokenDocs.length === 0) return 0;

  // Deduplica por token mantendo referência do doc para limpeza
  const tokenMap = new Map<string, admin.firestore.DocumentReference>();
  for (const docSnap of tokenDocs) {
    const tok = String(docSnap.data()?.token || '').trim();
    if (tok) tokenMap.set(tok, docSnap.ref);
  }
  const tokens = Array.from(tokenMap.keys());
  if (tokens.length === 0) return 0;

  let sent = 0;
  const deadRefs: admin.firestore.DocumentReference[] = [];

  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    try {
      const response = await admin.messaging().sendEachForMulticast({
        tokens: chunk,
        notification: {
          title: payload.title,
          body: payload.body,
        },
        data: {
          title: payload.title,
          body: payload.body,
          url: payload.url,
          tag: payload.tag,
          priority: payload.priority || 'normal',
          page: payload.page || '',
          tab: payload.tab || '',
          recordId: payload.recordId || '',
        },
        webpush: {
          headers: {
            Urgency: payload.priority === 'high' ? 'high' : 'normal',
          },
          notification: {
            title: payload.title,
            body: payload.body,
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            tag: payload.tag,
          },
          fcmOptions: {
            link: payload.url,
          },
        },
      });

      sent += response.successCount;
      response.responses.forEach((res, idx) => {
        if (!res.success && res.error?.code && DEAD_TOKEN_CODES.has(res.error.code)) {
          const ref = tokenMap.get(chunk[idx]);
          if (ref) deadRefs.push(ref);
        }
      });
    } catch (error) {
      console.error('Erro ao enviar lote FCM:', error);
    }
  }

  if (deadRefs.length > 0) {
    const batch = db().batch();
    deadRefs.forEach((ref) => batch.delete(ref));
    await batch.commit().catch(() => {});
  }

  return sent;
}

export async function sendPushToOffice(officeId: string, payload: PushPayload): Promise<number> {
  if (!officeId) return 0;
  const snap = await db()
    .collection('push_tokens')
    .where('role', '==', 'contador')
    .where('officeId', '==', officeId)
    .where('enabled', '==', true)
    .get();
  return sendPushToDocs(snap.docs, payload);
}

export async function sendPushToClient(clienteId: string, payload: PushPayload): Promise<number> {
  if (!clienteId) return 0;
  const snap = await db()
    .collection('push_tokens')
    .where('role', '==', 'cliente')
    .where('enabled', '==', true)
    .where('clienteIds', 'array-contains', clienteId)
    .get();
  return sendPushToDocs(snap.docs, payload);
}

async function createOfficeNotification(params: {
  officeId: string;
  titulo: string;
  mensagem: string;
  tipo: 'info' | 'warning' | 'error' | 'success' | 'obrigacao' | 'finance';
  link?: string;
  obrigacaoId?: string;
  clienteId?: string;
  solicitacaoId?: string;
  eventType?: string;
}): Promise<void> {
  if (!params.officeId) return;
  await db().collection('notificacoes').add({
    userId: params.officeId,
    titulo: params.titulo,
    mensagem: params.mensagem,
    tipo: params.tipo,
    link: params.link || 'obrigacoes',
    ...(params.obrigacaoId ? { obrigacaoId: params.obrigacaoId } : {}),
    ...(params.clienteId ? { clienteId: params.clienteId } : {}),
    ...(params.solicitacaoId ? { solicitacaoId: params.solicitacaoId } : {}),
    ...(params.eventType ? { eventType: params.eventType } : {}),
    lida: false,
    data: admin.firestore.FieldValue.serverTimestamp(),
  });
}

// ── 1. Obrigações: publicação para cliente + pagamento/comprovante/ciência para contador ──
export const onObrigacaoNotificacao = onDocumentWritten('obrigacoes/{docId}', async (event) => {
  const before = event.data?.before.exists ? (event.data.before.data() as Record<string, any>) : null;
  const after = event.data?.after.exists ? (event.data.after.data() as Record<string, any>) : null;
  if (!after) return;

  const docId = event.params.docId;
  const officeId = String(after.userId || '');
  const clienteId = String(after.clienteId || '');
  const titulo = String(after.titulo || 'Obrigação');
  const vencBr = formatDateBr(after.dataVencimento);
  const comp = String(after.competencia || after.mesCompetencia || '');
  const semPagamento = isNaoExigePagamento(after);

  // A) Para o CLIENTE: nova guia/certidão disponibilizada no portal
  const virouVisivelComArquivo =
    after.exibirPortalCliente === true &&
    Boolean(after.linkDocumento) &&
    (!before || before.exibirPortalCliente !== true || before.linkDocumento !== after.linkDocumento);

  if (clienteId && virouVisivelComArquivo && !isFinalizadaCliente(after)) {
    const reemitida = after.foiReemitida === true;
    const prefixo = semPagamento
      ? 'Novo documento disponível'
      : reemitida
        ? 'Guia atualizada disponível'
        : 'Nova guia disponível';
    const detalhes = [titulo, comp ? `Comp. ${comp}` : '', vencBr ? `Venc. ${vencBr}` : ''].filter(Boolean).join(' · ');
    await Promise.allSettled([
      sendPushToClient(clienteId, {
        title: prefixo,
        body: detalhes,
        url: PORTAL_CLIENTE_URL,
        tag: `portal-guia-${docId}`,
        priority: 'high',
        tab: 'obrigacoes',
        recordId: docId,
      }),
      officeId
        ? sendNovaGuiaEmailToClient({
            officeId,
            clienteId,
            titulo,
            competencia: comp,
            dataVencimento: after.dataVencimento,
            valorApurado: after.valorApurado,
            infoAdicionalPortal: after.infoAdicionalPortal || after.observacaoCliente,
            semPagamento,
            reemitida,
          })
        : Promise.resolve(),
    ]);
  }

  // B) Para o CLIENTE: status mudou para aguardando ação do cliente
  const virouAguardando =
    after.exibirPortalCliente === true &&
    (after.status === 'aguardando_cliente' || after.aguardandoCliente === true) &&
    !(before && (before.status === 'aguardando_cliente' || before.aguardandoCliente === true));

  if (clienteId && virouAguardando) {
    await sendPushToClient(clienteId, {
      title: 'Ação necessária no Portal',
      body: `${titulo}${vencBr ? ` · Vencimento em ${vencBr}` : ''}. O escritório aguarda sua confirmação.`,
      url: PORTAL_CLIENTE_URL,
      tag: `portal-aguardando-${docId}`,
      priority: 'high',
      tab: 'obrigacoes',
      recordId: docId,
    });
  }

  // B2) Para o CONTADOR: cliente solicitou atualização/recálculo da guia vencida
  const solAntes = before?.solicitacaoAtualizacaoGuia;
  const solDepois = after.solicitacaoAtualizacaoGuia;
  const novaSolicitacaoAtualizacao =
    solDepois?.status === 'pendente' &&
    Boolean(solDepois?.solicitadoEm) &&
    (solAntes?.status !== 'pendente' || solAntes?.solicitadoEm !== solDepois.solicitadoEm);

  if (officeId && novaSolicitacaoAtualizacao) {
    const nomeEmpresa = await getClienteNome(clienteId);
    const novaDataBr = formatDateBr(solDepois.novaDataPagamento);
    const notifTitle = `Atualização de guia solicitada · ${nomeEmpresa}`;
    const notifBody = `${titulo}${novaDataBr ? ` · Nova data desejada: ${novaDataBr}` : ''}${solDepois.observacao ? ` · ${solDepois.observacao}` : ''}`;

    await Promise.allSettled([
      createOfficeNotification({
        officeId,
        titulo: notifTitle,
        mensagem: notifBody,
        tipo: 'warning',
        link: 'obrigacoes',
        obrigacaoId: docId,
        clienteId,
        eventType: 'reissue_request',
      }),
      sendPushToOffice(officeId, {
        title: notifTitle,
        body: notifBody,
        url: `${PORTAL_CONTADOR_URL}/?page=obrigacoes&obrigacaoId=${encodeURIComponent(docId)}`,
        tag: `office-reemissao-${docId}-${solDepois.solicitadoEm}`,
        priority: 'high',
        page: 'obrigacoes',
        recordId: docId,
      }),
    ]);
  }

  // C) Para o CONTADOR: cliente confirmou pagamento ou anexou comprovante
  const novoPagamento = Boolean(after.pagoPeloCliente) && !before?.pagoPeloCliente;
  const novoComprovante = Boolean(after.comprovanteUrl) && after.comprovanteUrl !== before?.comprovanteUrl;

  if (officeId && (novoPagamento || novoComprovante)) {
    const nomeEmpresa = await getClienteNome(clienteId);
    const notifTitle = novoComprovante ? `Comprovante enviado · ${nomeEmpresa}` : `Pagamento confirmado · ${nomeEmpresa}`;
    const notifBody = `${titulo}${comp ? ` (${comp})` : ''}${after.comprovanteNome ? ` · ${after.comprovanteNome}` : ''}`;

    await Promise.allSettled([
      createOfficeNotification({
        officeId,
        titulo: notifTitle,
        mensagem: notifBody,
        tipo: 'success',
        link: 'obrigacoes',
        obrigacaoId: docId,
        clienteId,
        eventType: novoComprovante ? 'receipt' : 'payment',
      }),
      sendPushToOffice(officeId, {
        title: notifTitle,
        body: notifBody,
        url: `${PORTAL_CONTADOR_URL}/?page=obrigacoes&obrigacaoId=${encodeURIComponent(docId)}`,
        tag: `office-pago-${docId}`,
        priority: 'high',
        page: 'obrigacoes',
        recordId: docId,
      }),
      sendPagamentoConfirmadoEmailToOffice({
        officeId,
        clienteId,
        titulo,
        competencia: comp,
        comprovanteNome: after.comprovanteNome,
      }),
    ]);
    return;
  }

  // D) Para o CONTADOR: cliente visualizou guia/certidão (primeira ciência)
  const novaCiencia = hasCiencia(after) && !hasCiencia(before || undefined) && !after.pagoPeloCliente;
  if (officeId && novaCiencia) {
    const nomeEmpresa = await getClienteNome(clienteId);
    const notifTitle = semPagamento ? `Documento visualizado · ${nomeEmpresa}` : `Guia visualizada · ${nomeEmpresa}`;
    const notifBody = `${titulo}${vencBr ? ` · Venc. ${vencBr}` : ''}`;

    await sendPushToOffice(officeId, {
      title: notifTitle,
      body: notifBody,
      url: `${PORTAL_CONTADOR_URL}/?page=obrigacoes&obrigacaoId=${encodeURIComponent(docId)}`,
      tag: `office-ciencia-${docId}`,
      page: 'obrigacoes',
      recordId: docId,
    });
  }
});

// ── 2. Solicitações de documentos: pedido para cliente + resposta para contador ──
export const onSolicitacaoDocumentoNotificacao = onDocumentWritten(
  'solicitacoes_documentos/{docId}',
  async (event) => {
    const before = event.data?.before.exists ? (event.data.before.data() as Record<string, any>) : null;
    const after = event.data?.after.exists ? (event.data.after.data() as Record<string, any>) : null;
    if (!after) return;

    const docId = event.params.docId;
    const officeId = String(after.userId || after.contadorUserId || '');
    const clienteId = String(after.clienteId || '');
    const titulo = String(after.titulo || 'Documento solicitado');
    const limiteBr = formatDateBr(after.dataLimite);

    // Nova solicitação para o cliente
    if (!before && clienteId && after.status === 'pendente') {
      await Promise.allSettled([
        sendPushToClient(clienteId, {
          title: 'Novo documento solicitado',
          body: limiteBr ? `${titulo} · Enviar até ${limiteBr}.` : `${titulo} · Acesse o portal para enviar.`,
          url: PORTAL_CLIENTE_URL,
          tag: `portal-sol-${docId}`,
          priority: 'high',
          tab: 'solicitacoes',
          recordId: docId,
        }),
        officeId
          ? sendNovaSolicitacaoEmailToClient({
              officeId,
              clienteId,
              titulo,
              descricao: after.descricao || after.instrucoes,
              dataLimite: after.dataLimite,
            })
          : Promise.resolve(),
      ]);
      return;
    }

    // Cliente respondeu / enviou documento para o contador
    if (officeId && after.status === 'recebido' && before?.status !== 'recebido') {
      const nomeEmpresa = await getClienteNome(clienteId);
      const notifTitle = `Documento recebido · ${nomeEmpresa}`;
      const notifBody =
        after.tipoResposta === 'sem_movimento'
          ? `${titulo} — cliente informou sem movimento.`
          : `${titulo}${after.arquivoNome ? ` · ${after.arquivoNome}` : ''}`;

      await Promise.allSettled([
        createOfficeNotification({
          officeId,
          titulo: notifTitle,
          mensagem: notifBody,
          tipo: 'info',
          link: 'solicitacoes-documentos',
          clienteId,
          solicitacaoId: docId,
          eventType: 'document',
        }),
        sendPushToOffice(officeId, {
          title: notifTitle,
          body: notifBody,
          url: `${PORTAL_CONTADOR_URL}/?page=solicitacoes-documentos`,
          tag: `office-sol-${docId}`,
          priority: 'high',
          page: 'solicitacoes-documentos',
          recordId: docId,
        }),
        sendDocumentoRecebidoEmailToOffice({
          officeId,
          clienteId,
          titulo,
          arquivoNome: after.arquivoNome,
          tipoResposta: after.tipoResposta,
          mensagemCliente: after.mensagemCliente,
        }),
      ]);
    }
  }
);

// ── 3. Documentos no GED: novo arquivo disponível para o cliente ──
export const onDocumentoGedNotificacao = onDocumentCreated(
  'clientes/{clienteId}/documentos/{docGedId}',
  async (event) => {
    const data = event.data?.data() as Record<string, any> | undefined;
    if (!data) return;

    const clienteId = event.params.clienteId;
    const docGedId = event.params.docGedId;
    const nome = String(data.nome || 'Novo documento');
    const categoria = String(data.category || data.categoria || 'Documentos');

    await sendPushToClient(clienteId, {
      title: 'Novo documento disponível no portal',
      body: `${nome} · ${categoria}`,
      url: PORTAL_CLIENTE_URL,
      tag: `portal-ged-${docGedId}`,
      tab: 'documentos',
      recordId: docGedId,
    });
  }
);

// ── 4. Processos: avanço de etapas ou conclusão para o cliente ──
export const onProcessoNotificacao = onDocumentUpdated('processos/{docId}', async (event) => {
  const before = event.data?.before.data() as Record<string, any> | undefined;
  const after = event.data?.after.data() as Record<string, any> | undefined;
  if (!before || !after) return;

  if (after.exibirPortalCliente !== true || !after.clienteId) return;

  const etapasAntes = Array.isArray(before.etapas) ? before.etapas : [];
  const etapasDepois = Array.isArray(after.etapas) ? after.etapas : [];
  const concluidasAntes = etapasAntes.filter((e: any) => e?.concluido).length;
  const concluidasDepois = etapasDepois.filter((e: any) => e?.concluido).length;
  const virouConcluido = before.status !== 'concluido' && after.status === 'concluido';

  if (concluidasDepois <= concluidasAntes && !virouConcluido) return;

  const pct = etapasDepois.length > 0 ? Math.round((concluidasDepois / etapasDepois.length) * 100) : 100;
  const titulo = String(after.titulo || 'Processo');

  await sendPushToClient(String(after.clienteId), {
    title: virouConcluido ? 'Processo concluído' : 'Atualização no seu processo',
    body: virouConcluido ? `${titulo} foi concluído pelo escritório.` : `${titulo} avançou para ${pct}% concluído.`,
    url: PORTAL_CLIENTE_URL,
    tag: `portal-proc-${event.params.docId}-${pct}`,
    tab: 'processos',
    recordId: event.params.docId,
  });
});

// ── 5. Resumo diário de vencimentos (08:00 horário de Brasília) ──
export const lembreteVencimentosDiario = onSchedule(
  {
    schedule: '0 8 * * *',
    timeZone: 'America/Sao_Paulo',
  },
  async () => {
    const tokensSnap = await db().collection('push_tokens').where('enabled', '==', true).get();
    if (tokensSnap.empty) return;

    // Agrupa escritórios e clientes com push ativo para consultar só o necessário
    const officeTokens = new Map<string, admin.firestore.QueryDocumentSnapshot[]>();
    const clientTokens = new Map<string, admin.firestore.QueryDocumentSnapshot[]>();

    for (const docSnap of tokensSnap.docs) {
      const d = docSnap.data();
      if (d.role === 'contador' && d.officeId) {
        const list = officeTokens.get(d.officeId) || [];
        list.push(docSnap);
        officeTokens.set(d.officeId, list);
      } else if (d.role === 'cliente' && Array.isArray(d.clienteIds)) {
        for (const cid of d.clienteIds) {
          if (typeof cid !== 'string' || !cid) continue;
          const list = clientTokens.get(cid) || [];
          list.push(docSnap);
          clientTokens.set(cid, list);
        }
      }
    }

    // Data atual em America/Sao_Paulo (YYYY-MM-DD)
    const nowBr = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const pad = (n: number) => String(n).padStart(2, '0');
    const toIso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const todayIso = toIso(nowBr);
    const in2Days = new Date(nowBr);
    in2Days.setDate(in2Days.getDate() + 2);
    const in2DaysIso = toIso(in2Days);

    // A) Resumo diário para cada escritório com push ativo
    for (const [officeId, docs] of officeTokens.entries()) {
      const obrSnap = await db().collection('obrigacoes').where('userId', '==', officeId).get();
      let vencemHoje = 0;
      let atrasadas = 0;
      obrSnap.forEach((docSnap) => {
        const o = docSnap.data();
        if (o.status === 'concluido' || !o.dataVencimento) return;
        const venc = String(o.dataVencimento).slice(0, 10);
        if (venc === todayIso) vencemHoje += 1;
        else if (venc < todayIso) atrasadas += 1;
      });

      if (vencemHoje === 0 && atrasadas === 0) continue;

      const partes = [
        vencemHoje > 0 ? `${vencemHoje} vence${vencemHoje === 1 ? '' : 'm'} hoje` : '',
        atrasadas > 0 ? `${atrasadas} em atraso` : '',
      ].filter(Boolean);

      await sendPushToDocs(docs, {
        title: 'Resumo de obrigações do dia',
        body: `${partes.join(' · ')}. Clique para abrir o painel de obrigações.`,
        url: `${PORTAL_CONTADOR_URL}/?page=obrigacoes`,
        tag: `office-resumo-${todayIso}`,
        page: 'obrigacoes',
      });
    }

    // B) Lembrete diário para clientes com guias vencendo hoje ou em 2 dias
    for (const [clienteId, docs] of clientTokens.entries()) {
      const obrSnap = await db()
        .collection('obrigacoes')
        .where('clienteId', '==', clienteId)
        .where('exibirPortalCliente', '==', true)
        .get();

      const hojeList: string[] = [];
      const em2DiasList: string[] = [];

      obrSnap.forEach((docSnap) => {
        const o = docSnap.data();
        if (isFinalizadaCliente(o) || !o.dataVencimento) return;
        const venc = String(o.dataVencimento).slice(0, 10);
        if (venc === todayIso) hojeList.push(String(o.titulo || 'Guia'));
        else if (venc === in2DaysIso) em2DiasList.push(String(o.titulo || 'Guia'));
      });

      if (hojeList.length === 0 && em2DiasList.length === 0) continue;

      const title =
        hojeList.length > 0
          ? hojeList.length === 1
            ? `Vence hoje: ${hojeList[0]}`
            : `${hojeList.length} obrigações vencem hoje`
          : em2DiasList.length === 1
            ? `Vence em 2 dias: ${em2DiasList[0]}`
            : `${em2DiasList.length} obrigações vencem em 2 dias`;

      const body =
        hojeList.length > 0
          ? `Acesse o Portal do Cliente para consultar e confirmar o pagamento.`
          : `Lembrete de vencimento em ${formatDateBr(in2DaysIso)}. Acesse o Portal do Cliente.`;

      await sendPushToDocs(docs, {
        title,
        body,
        url: PORTAL_CLIENTE_URL,
        tag: `portal-lembrete-${clienteId}-${todayIso}`,
        priority: hojeList.length > 0 ? 'high' : 'normal',
        tab: 'obrigacoes',
      });
    }
  }
);

// ── 6. Callable: Enviar e-mail de teste personalizado ──
export const enviarEmailNotificacaoTeste = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Faça login para enviar um e-mail de teste.');
  }

  const uid = request.auth.uid;
  const userSnap = await db().collection('usuarios').doc(uid).get();
  const userData = userSnap.data() as Record<string, any> | undefined;
  const officeId = String(userData?.officeId || uid);

  const requestedEmail = String(request.data?.toEmail || '').trim().toLowerCase();
  const fallbackEmail = String(
    userData?.officeData?.emailConfig?.replyToEmail ||
      userData?.personalData?.email ||
      request.auth.token.email ||
      ''
  )
    .trim()
    .toLowerCase();
  const toEmail = requestedEmail || fallbackEmail;

  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    throw new HttpsError('invalid-argument', 'Informe um endereço de e-mail válido para o teste.');
  }

  const result = await sendTestBrandedEmail({ officeId, toEmail });
  if (!result.sent) {
    if (result.reason === 'missing_resend_api_key') {
      throw new HttpsError(
        'failed-precondition',
        'A chave RESEND_API_KEY ainda não foi configurada nas Cloud Functions do Firebase.'
      );
    }
    throw new HttpsError(
      'internal',
      `Não foi possível enviar o e-mail de teste (${result.reason || 'erro desconhecido'}).`
    );
  }

  return { ok: true, id: result.id, toEmail };
});

