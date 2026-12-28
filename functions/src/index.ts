import * as admin from 'firebase-admin';
admin.initializeApp();

import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import Stripe from 'stripe';

import { gerarObrigacoes as g1, gerarObrigacoesAgendado as g2 } from './obrigacoes';
import {
  gerarSolicitacoesRecorrentes as gerarSolicitacoesRecorrentesHandler,
  gerarSolicitacoesRecorrentesAgendado as gerarSolicitacoesRecorrentesAgendadoHandler,
} from './solicitacoesRecorrentes';
import { dotMcpBridge as dotMcpBridgeHandler, dotMcpUpload as dotMcpUploadHandler, dotMcpCleanupExpiredUploads as dotMcpCleanupExpiredUploadsHandler } from './dotMcp';
import { calcMcp as calcMcpHandler } from './calcMcp';
import { consultarDadosEmpresaPortal as consultarDadosEmpresaPortalHandler } from './dadosEmpresa';
import {
  onObrigacaoNotificacao as onObrigacaoNotificacaoHandler,
  onSolicitacaoDocumentoNotificacao as onSolicitacaoDocumentoNotificacaoHandler,
  onDocumentoGedNotificacao as onDocumentoGedNotificacaoHandler,
  onProcessoNotificacao as onProcessoNotificacaoHandler,
  lembreteVencimentosDiario as lembreteVencimentosDiarioHandler,
  enviarEmailNotificacaoTeste as enviarEmailNotificacaoTesteHandler,
  sendPushToOffice,
} from './notifications';
export const dotMcpBridge = dotMcpBridgeHandler;
export const dotMcpUpload = dotMcpUploadHandler;
export const dotMcpCleanupExpiredUploads = dotMcpCleanupExpiredUploadsHandler;
export const calcMcp = calcMcpHandler;
export const gerarObrigacoes = g1;
export const gerarObrigacoesAgendado = g2;
export const gerarSolicitacoesRecorrentes = gerarSolicitacoesRecorrentesHandler;
export const gerarSolicitacoesRecorrentesAgendado = gerarSolicitacoesRecorrentesAgendadoHandler;
export const consultarDadosEmpresaPortal = consultarDadosEmpresaPortalHandler;
export const onObrigacaoNotificacao = onObrigacaoNotificacaoHandler;
export const onSolicitacaoDocumentoNotificacao = onSolicitacaoDocumentoNotificacaoHandler;
export const onDocumentoGedNotificacao = onDocumentoGedNotificacaoHandler;
export const onProcessoNotificacao = onProcessoNotificacaoHandler;
export const lembreteVencimentosDiario = lembreteVencimentosDiarioHandler;
export const enviarEmailNotificacaoTeste = enviarEmailNotificacaoTesteHandler;


const db = admin.firestore();

// ──────────────────────────────────────────────────────────────────────────────
// Mapeamento price_id â†’ nome do plano salvo no Firestore
const PRICE_TO_PLAN: Record<string, string> = {
  'price_1TKSxKK24aOMyS6nRo1IuyTu': 'essencial',
  'price_1TKSzBK24aOMyS6nYV22k8Y1': 'consultor',
  'price_1TKSyZK24aOMyS6ndipK0SEK': 'escritorio',
};

// DomÃ­nios permitidos para URLs de redirecionamento
const ALLOWED_URL_ORIGINS = [
  'https://calcsistemas.com.br',
  'https://www.calcsistemas.com.br',
  'https://app.calcsistemas.com.br',
  'http://localhost',
];


function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ALLOWED_URL_ORIGINS.some(origin => {
      const allowed = new URL(origin);
      return parsed.protocol === allowed.protocol && parsed.hostname === allowed.hostname;
    });
  } catch {
    return false;
  }
}

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY nÃ£o configurado.');
  return new Stripe(key, { apiVersion: '2025-02-24.acacia' });
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// FUNÃ‡ÃƒO 1: createCheckoutSession (HTTP Callable)
// O app chama esta funÃ§Ã£o diretamente passando { price, success_url, cancel_url }.
// Retorna { url } com o link do Stripe Checkout.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const createCheckoutSession = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'UsuÃ¡rio nÃ£o autenticado.');
  }

  const uid = request.auth.uid;
  const { price, success_url, cancel_url } = request.data as {
    price: string;
    success_url: string;
    cancel_url: string;
  };

  console.log('Recebido createCheckoutSession para o plano:', price);
  
  const normalizedPrice = (price || '').trim();

  // ValidaÃ§Ã£o: price deve estar na whitelist
  if (!normalizedPrice || !PRICE_TO_PLAN[normalizedPrice]) {
    console.error(`Erro de validaÃ§Ã£o: Plano "${normalizedPrice}" nÃ£o reconhecido.`);
    throw new HttpsError('invalid-argument', 'Plano invÃ¡lido ou ID nÃ£o reconhecido.');
  }

  // ValidaÃ§Ã£o: URLs devem pertencer ao domÃ­nio permitido
  if (!isAllowedUrl(success_url) || !isAllowedUrl(cancel_url)) {
    throw new HttpsError('invalid-argument', 'URL de redirecionamento invÃ¡lida.');
  }

  const stripe = getStripe();
  const stripeCustomerId = await getOrCreateStripeCustomer(stripe, uid);

  const session = await stripe.checkout.sessions.create({
    customer: stripeCustomerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price, quantity: 1 }],
    success_url,
    cancel_url,
    metadata: { firebaseUID: uid },
    subscription_data: {
      metadata: { firebaseUID: uid },
    },
  });

  return { url: session.url };
});

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// FUNÃ‡ÃƒO 2: stripeWebhook
// Recebe eventos do Stripe (pagamento, cancelamento, renovaÃ§Ã£o)
// e atualiza o Firestore com o status real da assinatura.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const stripeWebhook = onRequest(
  { invoker: 'public' },
  async (req, res) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      res.status(500).send('STRIPE_WEBHOOK_SECRET nÃ£o configurado.');
      return;
    }

    const sig = req.headers['stripe-signature'] as string;
    let event: Stripe.Event;

    try {
      const stripe = getStripe();
      event = stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret);
    } catch (err: any) {
      console.error('Assinatura do webhook invÃ¡lida:', err.message);
      res.status(400).send(`Webhook Error: ${err.message}`);
      return;
    }

    // IdempotÃªncia: ignora eventos jÃ¡ processados
    const eventRef = db.collection('processedEvents').doc(event.id);
    const alreadyProcessed = await eventRef.get();
    if (alreadyProcessed.exists) {
      res.json({ received: true, duplicate: true });
      return;
    }

    try {
      switch (event.type) {
        case 'customer.subscription.created':
        case 'customer.subscription.updated': {
          const sub = event.data.object as Stripe.Subscription;
          await handleSubscriptionChange(sub);
          break;
        }
        case 'customer.subscription.deleted': {
          const sub = event.data.object as Stripe.Subscription;
          await handleSubscriptionCanceled(sub);
          break;
        }
        case 'invoice.payment_failed': {
          const invoice = event.data.object as Stripe.Invoice;
          await handlePaymentFailed(invoice);
          break;
        }
        default:
          break;
      }

      // Marca evento como processado
      await eventRef.set({
        type: event.type,
        processedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      res.json({ received: true });
    } catch (err: any) {
      console.error('Erro ao processar webhook:', err);
      res.status(500).send('Erro interno ao processar evento.');
    }
  }
);

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// FUNÃ‡ÃƒO 3: createPortalSession (HTTP Callable)
// Cria uma sessÃ£o do Stripe Customer Portal para gerenciar faturas,
// cancelar assinatura e atualizar mÃ©todo de pagamento.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const createPortalSession = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'UsuÃ¡rio nÃ£o autenticado.');
  }

  const uid = request.auth.uid;
  const { return_url } = request.data as { return_url: string };

  // ValidaÃ§Ã£o: return_url deve pertencer ao domÃ­nio permitido
  const safeReturnUrl = return_url && isAllowedUrl(return_url)
    ? return_url
    : 'https://calcsistemas.com.br';

  let stripeCustomerId: string | undefined;

  // 1. Doc da extensÃ£o Stripe: customers/{uid}
  const customerExtDoc = await db.collection('customers').doc(uid).get();
  const customerExtData = customerExtDoc.data();
  stripeCustomerId = (customerExtData?.stripeId || customerExtData?.stripe_id || customerExtData?.customerId) as string | undefined;

  // 2. Doc do usuÃ¡rio
  if (!stripeCustomerId) {
    const userDoc = await db.collection('usuarios').doc(uid).get();
    const userData = userDoc.data();
    stripeCustomerId = (userData?.stripeCustomerId || userData?.stripeId) as string | undefined;
  }

  // 3. SubcoleÃ§Ã£o de subscriptions da extensÃ£o (status active ou trialing)
  if (!stripeCustomerId) {
    const subsSnap = await db
      .collection(`customers/${uid}/subscriptions`)
      .limit(5)
      .get();
    if (!subsSnap.empty) {
      stripeCustomerId = subsSnap.docs[0].data().customer as string | undefined;
    }
  }

  if (!stripeCustomerId) {
    throw new HttpsError('not-found', 'Nenhuma assinatura ativa encontrada.');
  }

  const stripe = getStripe();
  const session = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    return_url: safeReturnUrl,
  });

  return { url: session.url };
});

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// FUNÃ‡ÃƒO 4: criarAcessoPortal (HTTP Callable)
// O contador chama esta funÃ§Ã£o para criar um acesso de login
// para o cliente no subdomÃ­nio clientes.calcsistemas.com.br.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const criarAcessoPortal = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Usuário não autenticado.');
  }

  const callerUid = request.auth.uid;
  const callerDoc = await db.collection('usuarios').doc(callerUid).get();
  const callerOfficeId = String(callerDoc.data()?.officeId || callerUid);
  const contadorUserId = callerOfficeId;

  const { clienteId, senhaTemporaria } = request.data as {
    clienteId: string;
    email: string;
    senhaTemporaria: string;
  };
  const email = String(request.data?.email || '').trim().toLowerCase();

  if (!clienteId || !email || !senhaTemporaria) {
    throw new HttpsError('invalid-argument', 'clienteId, email e senhaTemporaria são obrigatórios.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Informe um endereço de e-mail válido.');
  }

  if (senhaTemporaria.length < 6) {
    throw new HttpsError('invalid-argument', 'A senha temporária deve ter pelo menos 6 caracteres.');
  }

  // Busca o cliente e valida que pertence ao escritório autenticado
  const clienteDoc = await db.collection('clientes').doc(clienteId).get();
  if (!clienteDoc.exists) {
    throw new HttpsError('not-found', 'Cliente não encontrado.');
  }
  if (clienteDoc.data()?.userId !== contadorUserId) {
    throw new HttpsError('permission-denied', 'Você não tem permissão para acessar este cliente.');
  }
  const clienteData = clienteDoc.data()!;
  const nomeEmpresa = String(clienteData.nome_empresa || clienteData.nomeEmpresa || '');
  const cnpjCliente = String(clienteData.cnpj || '');

  // Verifica se já existe um acesso portal para esse clienteId no mesmo escritório
  const portalExistente = await db
    .collection('clientes_portal')
    .where('clienteId', '==', clienteId)
    .where('contadorUserId', '==', contadorUserId)
    .limit(1)
    .get();

  if (!portalExistente.empty) {
    const docExistente = portalExistente.docs[0];
    const uidExistente = docExistente.id;

    // Nunca permitir alterar credenciais de uma conta de contador/usuário interno
    const usuarioInternoSnap = await db.collection('usuarios').doc(uidExistente).get();
    if (usuarioInternoSnap.exists) {
      throw new HttpsError('permission-denied', 'Esta conta pertence a um usuário interno e não pode ser alterada por este fluxo.');
    }

    // Se o e-mail mudou, verifica se o novo e-mail já pertence a outra conta
    if (docExistente.data()?.email !== email) {
      try {
        const existingByEmail = await admin.auth().getUserByEmail(email);
        if (existingByEmail.uid !== uidExistente) {
          throw new HttpsError('already-exists', 'Este e-mail já está em uso por outra conta.');
        }
      } catch (err: any) {
        if (err instanceof HttpsError) throw err;
        if (err.code !== 'auth/user-not-found') throw err;
      }
    }

    try {
      await admin.auth().updateUser(uidExistente, { email, password: senhaTemporaria });
      await db.collection('clientes_portal').doc(uidExistente).update({
        email,
        primeiroAcesso: true,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } catch (err: any) {
      if (err.code !== 'auth/user-not-found') throw err;
    }
    return { uid: uidExistente, criado: false };
  }

  // Cria novo usuário no Firebase Auth ou vincula de forma segura a um acesso portal do MESMO escritório
  let authUser: admin.auth.UserRecord;
  let vinculandoExistenteDoMesmoEscritorio = false;
  try {
    authUser = await admin.auth().createUser({
      email,
      password: senhaTemporaria,
      displayName: nomeEmpresa,
    });
  } catch (err: any) {
    if (err.code === 'auth/email-already-exists') {
      authUser = await admin.auth().getUserByEmail(email);

      // Bloqueia tomada de conta de qualquer contador/admin ou usuário fora deste escritório
      const [usuarioSnap, portalDocSnap] = await Promise.all([
        db.collection('usuarios').doc(authUser.uid).get(),
        db.collection('clientes_portal').doc(authUser.uid).get(),
      ]);

      if (usuarioSnap.exists) {
        throw new HttpsError(
          'already-exists',
          'Este e-mail pertence a uma conta de escritório/contador e não pode ser usado no Portal do Cliente.'
        );
      }

      if (!portalDocSnap.exists || portalDocSnap.data()?.contadorUserId !== contadorUserId) {
        throw new HttpsError(
          'permission-denied',
          'Este e-mail já está associado a outra conta. Utilize um e-mail diferente para este cliente.'
        );
      }

      // Mesmo escritório vinculando mais uma empresa ao mesmo login de cliente (sem sobrescrever senha de terceiros)
      vinculandoExistenteDoMesmoEscritorio = true;
    } else {
      throw err;
    }
  }

  if (vinculandoExistenteDoMesmoEscritorio) {
    const portalRef = db.collection('clientes_portal').doc(authUser.uid);
    const currentSnap = await portalRef.get();
    const currentData = currentSnap.data() || {};
    const existingIds = new Set<string>(
      Array.isArray(currentData.clienteIds) ? currentData.clienteIds.filter((v: unknown) => typeof v === 'string') : []
    );
    if (typeof currentData.clienteId === 'string' && currentData.clienteId) {
      existingIds.add(currentData.clienteId);
    }
    existingIds.add(clienteId);

    const existingEmpresas = Array.isArray(currentData.empresas) ? [...currentData.empresas] : [];
    if (!existingEmpresas.some((e: any) => e?.clienteId === clienteId)) {
      existingEmpresas.push({ clienteId, nomeEmpresa, cnpj: cnpjCliente });
    }

    await portalRef.set(
      {
        clienteIds: Array.from(existingIds),
        empresas: existingEmpresas,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return { uid: authUser.uid, criado: false };
  }

  // Cria o documento de mapeamento no Firestore para o novo cliente
  await db.collection('clientes_portal').doc(authUser.uid).set({
    clienteId,
    clienteIds: [clienteId],
    empresas: [{ clienteId, nomeEmpresa, cnpj: cnpjCliente }],
    contadorUserId,
    email,
    nomeEmpresa,
    cnpj: cnpjCliente,
    primeiroAcesso: true,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { uid: authUser.uid, criado: true };
});

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// FUNÃ‡ÃƒO 5: notificarPagamentoCliente (Firestore Trigger)
// Dispara quando o cliente marca um tributo como pago no portal
// e cria uma notificaÃ§Ã£o no painel do contador.
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const notificarPagamentoCliente = onDocumentUpdated(
  'tributos_calendario/{docId}',
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();

    if (!before || !after) return;

    // SÃ³ dispara quando o status muda para 'pago' pelo prÃ³prio cliente
    const foiMarcadoPago =
      before.status !== 'pago' &&
      after.status === 'pago' &&
      after.marcadoPagoPor === 'cliente';

    if (!foiMarcadoPago) return;

    const contadorUserId = after.contadorUserId as string;
    if (!contadorUserId) return;

    // Busca nome da empresa via clientes_portal
    const portalSnap = await db
      .collection('clientes_portal')
      .where('clienteId', '==', after.clienteId)
      .where('contadorUserId', '==', contadorUserId)
      .limit(1)
      .get();

    const nomeEmpresa = portalSnap.empty
      ? 'Cliente'
      : (portalSnap.docs[0].data().nomeEmpresa || 'Cliente');

    // Salva notificação na subcoleção do contador e na coleção raiz + dispara Push FCM
    const mensagemPagamento = `${nomeEmpresa} confirmou o pagamento de ${after.titulo} (${after.competencia}).`;
    await Promise.all([
      db
        .collection('usuarios')
        .doc(contadorUserId)
        .collection('notificacoes')
        .add({
          tipo: 'pagamento_confirmado',
          titulo: 'Pagamento confirmado',
          mensagem: mensagemPagamento,
          tributoId: event.params.docId,
          clienteId: after.clienteId,
          lida: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }),
      db.collection('notificacoes').add({
        userId: contadorUserId,
        tipo: 'success',
        titulo: `Pagamento confirmado · ${nomeEmpresa}`,
        mensagem: mensagemPagamento,
        link: 'obrigacoes',
        lida: false,
        data: admin.firestore.FieldValue.serverTimestamp(),
      }),
      sendPushToOffice(contadorUserId, {
        title: `Pagamento confirmado · ${nomeEmpresa}`,
        body: `${after.titulo} (${after.competencia})`,
        url: 'https://app.calcsistemas.com.br/?page=obrigacoes',
        tag: `office-tributo-pago-${event.params.docId}`,
        priority: 'high',
        page: 'obrigacoes',
        recordId: event.params.docId,
      }),
    ]);
  }
);

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// HELPERS
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Busca o Stripe Customer ID salvo no Firestore para o uid.
 * Se nÃ£o existir, cria um novo customer no Stripe e salva no Firestore.
 */
async function getOrCreateStripeCustomer(
  stripe: Stripe,
  uid: string
): Promise<string> {
  const userDoc = await db.collection('usuarios').doc(uid).get();
  const userData = userDoc.data();

  if (userData?.stripeCustomerId) {
    try {
      await stripe.customers.retrieve(userData.stripeCustomerId as string);
      return userData.stripeCustomerId as string;
    } catch (err) {
      console.log(`Cliente Stripe ${userData.stripeCustomerId} nÃ£o encontrado na conta atual. Criando um novo...`);
    }
  }


  // Cria um novo customer no Stripe
  const customer = await stripe.customers.create({
    metadata: { firebaseUID: uid },
    email: userData?.email || undefined,
    name: userData?.nome || undefined,
  });

  // Salva o stripeCustomerId no Firestore para uso futuro
  await db.collection('usuarios').doc(uid).set({
    stripeCustomerId: customer.id,
  }, { merge: true });

  return customer.id;
}

/**
 * Mapeia o Stripe Customer ID de volta para o Firebase UID.
 */
async function getUidFromCustomer(customerId: string): Promise<string | null> {
  // Tenta pela coleÃ§Ã£o usuarios (stripeCustomerId salvo no cadastro)
  const snap = await db
    .collection('usuarios')
    .where('stripeCustomerId', '==', customerId)
    .limit(1)
    .get();

  if (!snap.empty) return snap.docs[0].id;

  // Fallback: busca pelo metadata da subscription (firebaseUID)
  return null;
}

/**
 * Atualiza o Firestore quando uma assinatura Ã© criada ou atualizada.
 */
async function handleSubscriptionChange(sub: Stripe.Subscription) {
  const uid =
    (sub.metadata?.firebaseUID as string) ||
    (await getUidFromCustomer(sub.customer as string));

  if (!uid) {
    console.error('UID nÃ£o encontrado para customer:', sub.customer);
    return;
  }

  const priceId = sub.items.data[0]?.price.id ?? '';
  const plano = PRICE_TO_PLAN[priceId] ?? 'desconhecido';

  const currentPeriodEnd = (sub as any).current_period_end as number | undefined;
  const proximaRenovacao = currentPeriodEnd
    ? admin.firestore.Timestamp.fromMillis(currentPeriodEnd * 1000)
    : null;

  const cancelAt = sub.cancel_at
    ? admin.firestore.Timestamp.fromMillis(sub.cancel_at * 1000)
    : null;

  await db.collection('usuarios').doc(uid).set({
    planoAtual: plano,
    status: sub.cancel_at_period_end ? 'cancelando' : (sub.status === 'active' ? 'ativo' : sub.status),
    stripeSubscriptionId: sub.id,
    stripeCustomerId: sub.customer as string,
    proximaRenovacao,
    cancelAtPeriodEnd: sub.cancel_at_period_end || false,
    cancelAt,
    trialFim: null,
  }, { merge: true });
}

/**
 * Atualiza o Firestore quando uma assinatura Ã© cancelada.
 */
async function handleSubscriptionCanceled(sub: Stripe.Subscription) {
  const uid =
    (sub.metadata?.firebaseUID as string) ||
    (await getUidFromCustomer(sub.customer as string));

  if (!uid) return;

  await db.collection('usuarios').doc(uid).set({
    planoAtual: 'cancelado',
    status: 'cancelado',
    proximaRenovacao: null,
  }, { merge: true });
}

/**
 * Atualiza o Firestore quando um pagamento falha.
 */
async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const customerId = invoice.customer as string;
  const uid = await getUidFromCustomer(customerId);
  if (!uid) return;

  await db.collection('usuarios').doc(uid).set({
    status: 'pagamento_falhou',
  }, { merge: true });
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
