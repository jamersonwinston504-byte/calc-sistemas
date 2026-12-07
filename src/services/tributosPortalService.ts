import {
 collection,
 addDoc,
 updateDoc,
 deleteDoc,
 doc,
 query,
 where,
 onSnapshot,
 getDocs,
 serverTimestamp,
 Timestamp,
 type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';

// ─── Tipos ────────────────────────────────────────────────────

export interface TributoCalendario {
 id: string;
 clienteAuthUid?: string;
 clienteId: string;
 contadorUserId?: string;
 userId?: string;
 titulo: string;
 tipo?: 'federal' | 'estadual' | 'municipal' | 'trabalhista';
 tipoObrigacao?: string;
 tipoDocumento?: 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
 valorApurado?: number;
 dataVencimento: string; // YYYY-MM-DD
 competencia?: string; // ex: "2025-04"
 mesCompetencia?: string; // ex: "2025-04"
 status: 'pendente' | 'pago' | 'atrasado' | 'concluido' | 'em_andamento' | 'aguardando_cliente';
 marcadoPagoEm?: Timestamp | null;
 marcadoPagoPor?: 'cliente' | 'contador' | null;
 comprovanteUrl?: string | null;
 comprovantePath?: string | null;
 linkDocumento?: string | null;
 origemCalculadora?: string | null;
 simulacaoId?: string | null;
 exibirPortalCliente?: boolean;
 geraGuiaPagamento?: boolean;
 createdAt?: Timestamp;
 updatedAt?: Timestamp;
}

export interface ClientePortal {
 id: string; // Firebase Auth UID do cliente
 clienteId: string;
 contadorUserId: string;
 email: string;
 nomeEmpresa: string;
 cnpj: string;
 primeiroAcesso: boolean;
 createdAt: Timestamp;
}

export type NovaTributoParams = {
 clienteId: string;
 contadorUserId: string;
 titulo: string;
 tipo: TributoCalendario['tipo'];
 valorApurado: number;
 dataVencimento: string;
 competencia: string;
  origemCalculadora?: string;
  simulacaoId?: string;
  tipoEnvioPortal?: 'original' | 'correcao' | 'complementar';
  observacaoCliente?: string;
};

function normalizePortalTributo(id: string, data: any): TributoCalendario {
 return {
  id,
  ...data,
  competencia: data.competencia || data.mesCompetencia || '',
  valorApurado: Number(data.valorApurado || 0),
  status: data.status === 'concluido' ? 'pago' : data.status,
 } as TributoCalendario;
}

// ─── Funções de leitura ────────────────────────────────────────

/**
 * Busca o mapeamento portal de um cliente pelo clienteId.
 * Retorna null se o cliente ainda não tem acesso ao portal.
 */
export async function getClientePortalByClienteId(
 clienteId: string,
 contadorUserId: string
): Promise<ClientePortal | null> {
 const q = query(
 collection(db, 'clientes_portal'),
 where('clienteId', '==', clienteId),
 where('contadorUserId', '==', contadorUserId)
 );
 const snap = await getDocs(q);
 if (snap.empty) return null;
 return { id: snap.docs[0].id, ...snap.docs[0].data() } as ClientePortal;
}

/**
 * Escuta em tempo real os tributos de um cliente específico.
 * Usado no painel do contador para visualizar o status dos pagamentos.
 */
export function listenTributosByCliente(
 contadorUserId: string,
 clienteId: string,
 callback: (tributos: TributoCalendario[]) => void
): Unsubscribe {
 const q = query(
 collection(db, 'obrigacoes'),
 where('userId', '==', contadorUserId),
 where('clienteId', '==', clienteId),
 where('exibirPortalCliente', '==', true)
 );
 return onSnapshot(q, (snap) => {
 const tributos = snap.docs.map(
 (d) => normalizePortalTributo(d.id, d.data())
 ).sort((a, b) => (a.dataVencimento || '').localeCompare(b.dataVencimento || ''));
 callback(tributos);
 }, (err) => {
 console.error('Erro no listener de tributos (cliente):', err);
 });
}

/**
 * Escuta em tempo real todos os tributos de todos os clientes do contador.
 * Útil para o painel de visão geral.
 */
export function listenTributosByContador(
 contadorUserId: string,
 callback: (tributos: TributoCalendario[]) => void
): Unsubscribe {
 const q = query(
 collection(db, 'obrigacoes'),
 where('userId', '==', contadorUserId),
 where('exibirPortalCliente', '==', true)
 );
 return onSnapshot(q, (snap) => {
 const tributos = snap.docs.map(
 (d) => normalizePortalTributo(d.id, d.data())
 ).sort((a, b) => (a.dataVencimento || '').localeCompare(b.dataVencimento || ''));
 callback(tributos);
 }, (err) => {
 console.error('Erro no listener de tributos (geral):', err);
 });
}

// ─── Funções de escrita (contador) ───────────────────────────

/**
 * Envia um tributo para o calendário do cliente.
 * Resolve o clienteAuthUid consultando clientes_portal.
 * Lança erro se o cliente ainda não tem acesso ao portal.
 */
export async function pushTributoToPortal(
  params: NovaTributoParams & { obrigacaoId?: string }
): Promise<string> {
 const portalCliente = await getClientePortalByClienteId(
 params.clienteId,
 params.contadorUserId
 );

 if (!portalCliente) {
 throw new Error(
 'Este cliente ainda não tem acesso ao portal. Crie o acesso nesse cliente na aba "Portal" em Visão Geral.'
 );
 }

 const payload: any = {
 userId: params.contadorUserId,
 clienteId: params.clienteId,
 titulo: params.titulo,
 tipoObrigacao: params.tipo === 'trabalhista' ? 'entrega' : 'pagamento',
 valorApurado: params.valorApurado,
 dataVencimento: params.dataVencimento,
 mesCompetencia: params.competencia,
 status: 'pendente',
 exibirPortalCliente: true,
 geraGuiaPagamento: true,
 origemCalculadora: params.origemCalculadora ?? 'calculadora',
 simulacaoId: params.simulacaoId ?? null,
 tipoEnvioPortal: params.tipoEnvioPortal ?? 'original',
 observacaoCliente: params.observacaoCliente ?? null,
 updatedAt: serverTimestamp(),
 };

  if (params.obrigacaoId) {
    await updateDoc(doc(db, 'obrigacoes', params.obrigacaoId), payload);
    return params.obrigacaoId;
  } else {
    const docRef = await addDoc(collection(db, 'obrigacoes'), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  }
}

/**
 * Marca uma obrigação como paga pelo contador (do painel principal).
 */
export async function marcarTributoPagoContador(
  tributoId: string
): Promise<void> {
  await updateDoc(doc(db, 'obrigacoes', tributoId), {
    status: 'concluido',
    marcadoPagoEm: serverTimestamp(),
    marcadoPagoPor: 'contador',
    updatedAt: serverTimestamp(),
  });
}

/**
 * Remove a visibilidade de uma obrigação do portal do cliente.
 */
export async function deletarTributo(tributoId: string): Promise<void> {
  await updateDoc(doc(db, 'obrigacoes', tributoId), {
    exibirPortalCliente: false,
    updatedAt: serverTimestamp(),
  });
}

// ─── Utilitários ─────────────────────────────────────────────

/**
 * Retorna a competência atual no formato "YYYY-MM".
 */
export function getCompetenciaAtual(): string {
 const now = new Date();
 return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Verifica e atualiza o status de tributos vencidos (pendente → atrasado).
 * Deve ser chamado ao carregar a listagem de tributos.
 */
export function resolverStatusTributo(
 tributo: TributoCalendario
): TributoCalendario['status'] {
 if (tributo.status === 'pago' || tributo.status === 'concluido') return 'pago';
 const hoje = new Date().toISOString().split('T')[0];
 if (tributo.dataVencimento < hoje) return 'atrasado';
 return 'pendente';
}
