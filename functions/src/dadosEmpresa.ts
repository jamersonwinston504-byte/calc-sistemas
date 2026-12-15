import * as admin from 'firebase-admin';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const db = admin.firestore();
const CACHE_MS = 24 * 60 * 60 * 1000;

function portalVinculadoAoCliente(portal: FirebaseFirestore.DocumentData, clienteId: string): boolean {
  if (portal.clienteId === clienteId) return true;
  if (Array.isArray(portal.clienteIds) && portal.clienteIds.includes(clienteId)) return true;
  return Array.isArray(portal.empresas)
    && portal.empresas.some((empresa: { clienteId?: string }) => empresa?.clienteId === clienteId);
}

function cadastroBasico(cliente: FirebaseFirestore.DocumentData) {
  return {
    nome_empresa: cliente.nome_empresa || cliente.nomeEmpresa || '',
    tipoPessoa: cliente.tipoPessoa || 'juridica',
    cnpj: cliente.cnpj || '',
    cpf: cliente.cpf || '',
    inscricao_estadual: cliente.inscricao_estadual || '',
    inscricao_municipal: cliente.inscricao_municipal || '',
    regime_tributario: cliente.regime_tributario || '',
    atividade: cliente.atividade || '',
    estado: cliente.estado || '',
    contato: cliente.contato || '',
    email: cliente.email || '',
    telefone: cliente.telefone || '',
  };
}

export const consultarDadosEmpresaPortal = onCall({ timeoutSeconds: 30 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Usuário não autenticado.');

  const clienteId = String(request.data?.clienteId || '').trim();
  const forcarAtualizacao = request.data?.forcarAtualizacao === true;
  if (!clienteId) throw new HttpsError('invalid-argument', 'Cliente não informado.');

  const [portalSnapshot, clienteSnapshot] = await Promise.all([
    db.collection('clientes_portal').doc(request.auth.uid).get(),
    db.collection('clientes').doc(clienteId).get(),
  ]);

  if (!portalSnapshot.exists || !portalVinculadoAoCliente(portalSnapshot.data() || {}, clienteId)) {
    throw new HttpsError('permission-denied', 'Este acesso não está vinculado à empresa solicitada.');
  }
  if (!clienteSnapshot.exists) throw new HttpsError('not-found', 'Cadastro da empresa não encontrado.');

  const portal = portalSnapshot.data() || {};
  const cliente = clienteSnapshot.data() || {};
  if (portal.contadorUserId && cliente.userId !== portal.contadorUserId) {
    throw new HttpsError('permission-denied', 'Empresa vinculada a outro escritório.');
  }

  const cadastro = cadastroBasico(cliente);
  const documento = String(cadastro.cnpj || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cacheRef = db.collection('dados_cadastrais_empresas').doc(clienteId);
  const cacheSnapshot = await cacheRef.get();
  const cache = cacheSnapshot.data();
  const cacheAtualizadoEm = cache?.atualizadoEm?.toMillis?.() || 0;

  if (!forcarAtualizacao && cache?.publico && Date.now() - cacheAtualizadoEm < CACHE_MS) {
    return {
      cadastro,
      publico: cache.publico,
      atualizadoEm: cacheAtualizadoEm,
      fonte: 'cache',
    };
  }

  if (cadastro.tipoPessoa === 'fisica' || documento.length !== 14) {
    return {
      cadastro,
      publico: cache?.publico || null,
      atualizadoEm: cacheAtualizadoEm || null,
      fonte: cache?.publico ? 'cache' : 'cadastro',
      aviso: cadastro.tipoPessoa === 'fisica'
        ? 'Este cadastro é de pessoa física e não possui cartão CNPJ.'
        : 'Cadastre um CNPJ válido para consultar os dados públicos.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resposta = await fetch(`https://publica.cnpj.ws/cnpj/${encodeURIComponent(documento)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const payload = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      const detalhe = typeof payload?.detalhes === 'string' ? payload.detalhes : 'A fonte pública não respondeu.';
      if (cache?.publico) {
        return { cadastro, publico: cache.publico, atualizadoEm: cacheAtualizadoEm, fonte: 'cache', aviso: detalhe };
      }
      return { cadastro, publico: null, atualizadoEm: null, fonte: 'cadastro', aviso: detalhe };
    }

    const atualizadoEm = admin.firestore.Timestamp.now();
    await cacheRef.set({
      clienteId,
      cnpj: documento,
      publico: payload,
      atualizadoEm,
      consultadoPor: request.auth.uid,
    }, { merge: true });

    return {
      cadastro,
      publico: payload,
      atualizadoEm: atualizadoEm.toMillis(),
      fonte: 'cnpj.ws',
    };
  } catch (error) {
    console.error('Erro ao consultar dados cadastrais públicos:', error);
    if (cache?.publico) {
      return {
        cadastro,
        publico: cache.publico,
        atualizadoEm: cacheAtualizadoEm,
        fonte: 'cache',
        aviso: 'Não foi possível atualizar agora. Exibindo a última consulta disponível.',
      };
    }
    return {
      cadastro,
      publico: null,
      atualizadoEm: null,
      fonte: 'cadastro',
      aviso: 'Não foi possível consultar os dados públicos agora. Tente novamente mais tarde.',
    };
  } finally {
    clearTimeout(timer);
  }
});
