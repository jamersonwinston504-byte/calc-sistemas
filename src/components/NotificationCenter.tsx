import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  Info,
  Receipt,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { POPOVER_MOTION, SPRING_SNAPPY } from '../utils/motion';
import toast from 'react-hot-toast';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  disableDeviceNotifications,
  enableDeviceNotifications,
  getDeviceNotificationStatus,
  registerNotificationServiceWorker,
  showLocalDeviceNotification,
  subscribeForegroundFcm,
  subscribeInstallPrompt,
  syncFcmTokenIfAvailable,
  triggerPwaInstall,
  updateAppBadge,
  type DeviceNotificationStatus,
} from '../services/pushNotifications';
import type { Cliente, Notificacao, Obrigacao, Page } from '../types';

interface NotificationCenterProps {
  onNavigate: (page: Page, data?: any) => void;
}

type FilterTab = 'todas' | 'nao_lidas' | 'clientes' | 'prazos';

interface UnifiedNotification {
  id: string;
  source: 'derived' | 'firestore';
  firestoreId?: string;
  category: 'clientes' | 'prazos' | 'sistema';
  kind: 'payment' | 'receipt' | 'reissue_request' | 'document' | 'viewed' | 'overdue' | 'today' | 'info' | 'warning' | 'error' | 'success';
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
  page?: Page;
  navData?: any;
  url?: string;
}

interface SolicitacaoRaw {
  id: string;
  clienteId?: string;
  titulo?: string;
  status?: string;
  arquivoNome?: string;
  tipoResposta?: string;
  respondidoEm?: any;
  updatedAt?: any;
  createdAt?: any;
}

function toMs(value: any): number {
  if (!value) return 0;
  if (typeof value?.toDate === 'function') return value.toDate().getTime();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatDateBr(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function formatRelative(ms: number): string {
  if (!ms) return '';
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Agora';
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d`;
  return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function getCienciaMs(obrigacao: Obrigacao): number {
  const direct = toMs(obrigacao.lidoEm);
  if (direct) return direct;
  const historico = Array.isArray((obrigacao as any).historico) ? (obrigacao as any).historico : [];
  for (let i = historico.length - 1; i >= 0; i -= 1) {
    const ev = historico[i];
    if (ev?.tipo === 'ciencia_portal' || ev?.acao === 'ciencia_portal') {
      const ms = toMs(ev.data || ev.timestamp || ev.createdAt);
      if (ms) return ms;
    }
  }
  return 0;
}

function isNaoRequerPagamento(obrigacao: Obrigacao): boolean {
  if (obrigacao.geraGuiaPagamento === false) return true;
  if (obrigacao.tipoDocumento === 'declaracao' || obrigacao.tipoDocumento === 'recibo') return true;
  const t = `${obrigacao.titulo || ''} ${obrigacao.apelido || ''}`.toLowerCase();
  return /certid[aã]o|cnd|crf|alvar[aá]|licen[cç]a|recibo|declara[cç][aã]o|defis|dctf|pgdas/.test(t);
}

export default function NotificationCenter({ onNavigate }: NotificationCenterProps) {
  const { currentUser, userData } = useAuth();
  const officeId = userData?.officeId || currentUser?.uid || '';
  const storageKey = `calc_notificacoes_lidas_v2:${currentUser?.uid || 'anon'}`;

  const [isOpen, setIsOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>('todas');
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [obrigacoes, setObrigacoes] = useState<Obrigacao[]>([]);
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoRaw[]>([]);
  const [explicitNotifs, setExplicitNotifs] = useState<Notificacao[]>([]);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [deviceStatus, setDeviceStatus] = useState<DeviceNotificationStatus>(() => getDeviceNotificationStatus());
  const [togglingPush, setTogglingPush] = useState(false);
  const [canInstallPwa, setCanInstallPwa] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  // Sincroniza ids lidos salvos no perfil do usuário (entre PC e celular)
  useEffect(() => {
    if (!currentUser?.uid) return;
    let localIds: string[] = [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      localIds = raw ? JSON.parse(raw) : [];
    } catch {
      localIds = [];
    }
    const remoteIds = Array.isArray((userData as any)?.notificacoesLidasIds)
      ? ((userData as any).notificacoesLidasIds as unknown[]).filter((v): v is string => typeof v === 'string')
      : [];
    const merged = Array.from(new Set([...remoteIds, ...localIds])).slice(-200);
    setReadIds(merged);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(merged));
    } catch {
      // ignora
    }
  }, [currentUser?.uid, (userData as any)?.notificacoesLidasIds, storageKey]);

  // Registra Service Worker PWA + sincroniza FCM se já autorizado + prompt de instalação
  useEffect(() => {
    void registerNotificationServiceWorker();
    const unsubInstall = subscribeInstallPrompt(setCanInstallPwa);
    setDeviceStatus(getDeviceNotificationStatus());
    return () => unsubInstall();
  }, []);

  useEffect(() => {
    if (!currentUser?.uid || !officeId) return;
    const status = getDeviceNotificationStatus();
    setDeviceStatus(status);
    if (status.enabled) {
      void syncFcmTokenIfAvailable({ userId: currentUser.uid, officeId }).then(() => {
        setDeviceStatus(getDeviceNotificationStatus());
      });
    }

    let unsubFcm: (() => void) | null = null;
    void subscribeForegroundFcm((payload) => {
      const current = getDeviceNotificationStatus();
      if (current.enabled) {
        void showLocalDeviceNotification({
          title: payload.title,
          body: payload.body,
          tag: payload.tag,
          url: payload.url,
        });
      }
      toast(payload.body ? `${payload.title}: ${payload.body}` : payload.title, {
        icon: '🔔',
        duration: 5000,
      });
    }).then((fn) => {
      unsubFcm = fn;
    });

    return () => {
      if (unsubFcm) unsubFcm();
    };
  }, [currentUser?.uid, officeId]);

  // Listeners em tempo real para eventos do escritório e dos clientes
  useEffect(() => {
    if (!currentUser?.uid || !officeId) {
      setClientes([]);
      setObrigacoes([]);
      setSolicitacoes([]);
      setExplicitNotifs([]);
      return;
    }

    const unsubs = [
      onSnapshot(
        query(collection(db, 'clientes'), where('userId', '==', officeId)),
        (snap) => setClientes(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Cliente))),
        () => {}
      ),
      onSnapshot(
        query(collection(db, 'obrigacoes'), where('userId', '==', officeId)),
        (snap) => setObrigacoes(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Obrigacao))),
        () => {}
      ),
      onSnapshot(
        query(collection(db, 'solicitacoes_documentos'), where('userId', '==', officeId)),
        (snap) => setSolicitacoes(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SolicitacaoRaw))),
        () => {}
      ),
      onSnapshot(
        query(collection(db, 'notificacoes'), where('userId', '==', officeId)),
        (snap) => {
          const docs = snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Notificacao))
            .sort((a, b) => toMs(b.data) - toMs(a.data))
            .slice(0, 30);
          setExplicitNotifs(docs);
        },
        () => {
          // Mantém silencioso caso as regras de notificacoes ainda estejam aguardando deploy
        }
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [currentUser?.uid, officeId]);

  // Fechar dropdown ao clicar fora ou pressionar ESC
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const clientesById = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes]);

  const notifications = useMemo<UnifiedNotification[]>(() => {
    const items: UnifiedNotification[] = [];
    const derivedIndexByKey = new Map<string, number>();
    const now = Date.now();
    const todayIso = new Date().toLocaleDateString('en-CA');
    const cutoff14d = now - 14 * 86400000;
    const cutoff7d = now - 7 * 86400000;
    const readSet = new Set(readIds);

    const normalizeText = (value?: string) =>
      String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

    const pushDerived = (item: UnifiedNotification, dedupKey?: string) => {
      const idx = items.push(item) - 1;
      if (dedupKey) derivedIndexByKey.set(dedupKey, idx);
    };

    // 1. Eventos das obrigações (pagamentos, comprovantes, ciência e vencimentos)
    const atrasadas: Obrigacao[] = [];
    const vencemHoje: Obrigacao[] = [];

    for (const o of obrigacoes) {
      const clienteNome = o.clienteId ? clientesById.get(o.clienteId)?.nome_empresa || 'Cliente' : 'Cliente';
      const pagoMs = toMs(o.dataPagamentoCliente) || toMs(o.comprovanteEnviadoEm);
      const cienciaMs = getCienciaMs(o);
      const semPagamento = isNaoRequerPagamento(o);

      // 1.0. Cliente solicitou atualização/recálculo de guia vencida
      let solAtualizacao = o.solicitacaoAtualizacaoGuia?.status === 'pendente' ? o.solicitacaoAtualizacaoGuia : null;
      if (!solAtualizacao && o.solicitacaoAtualizacaoGuia?.status !== 'atendida' && !o.pagoPeloCliente) {
        const hist = Array.isArray(o.historico) ? o.historico : [];
        for (let i = hist.length - 1; i >= 0; i -= 1) {
          const ev = hist[i];
          if (ev?.tipo === 'reemissao_guia') break;
          if (ev?.tipo === 'solicitacao_atualizacao_guia') {
            solAtualizacao = {
              status: 'pendente',
              solicitadoEm: String(ev.data || ''),
              novaDataPagamento: ev.novaDataPagamento ? String(ev.novaDataPagamento) : undefined,
              observacao: ev.observacao ? String(ev.observacao) : undefined,
            };
            break;
          }
        }
      }
      if (solAtualizacao && !o.pagoPeloCliente) {
        const solMs = toMs(solAtualizacao.solicitadoEm) || now;
        const id = `cli-reemissao-${o.id}-${solMs}`;
        pushDerived(
          {
            id,
            source: 'derived',
            category: 'clientes',
            kind: 'reissue_request',
            title: `Atualização de guia solicitada · ${clienteNome}`,
            message: `${o.titulo}${solAtualizacao.novaDataPagamento ? ` · Nova data desejada: ${formatDateBr(solAtualizacao.novaDataPagamento)}` : ''}${solAtualizacao.observacao ? ` · ${solAtualizacao.observacao}` : ''}`,
            timestamp: solMs,
            read: readSet.has(id),
            page: 'obrigacoes',
            navData: { obrigacaoId: o.id, selectedObrigacao: o },
            url: `/?page=obrigacoes&obrigacaoId=${encodeURIComponent(o.id)}`,
          },
          `reissue_request:${o.id}`
        );
      }

      // 1a. Cliente confirmou pagamento ou enviou comprovante
      if ((o.pagoPeloCliente || o.comprovanteUrl) && pagoMs >= cutoff14d) {
        const id = `cli-pago-${o.id}-${pagoMs}`;
        const payKind: UnifiedNotification['kind'] = o.comprovanteUrl ? 'receipt' : 'payment';
        pushDerived(
          {
            id,
            source: 'derived',
            category: 'clientes',
            kind: payKind,
            title: o.comprovanteUrl ? `Comprovante enviado · ${clienteNome}` : `Pagamento confirmado · ${clienteNome}`,
            message: `${o.titulo}${o.competencia || o.mesCompetencia ? ` (${o.competencia || o.mesCompetencia})` : ''}${o.comprovanteNome ? ` · ${o.comprovanteNome}` : ''}`,
            timestamp: pagoMs,
            read: readSet.has(id),
            page: 'obrigacoes',
            navData: { obrigacaoId: o.id, selectedObrigacao: o },
            url: `/?page=obrigacoes&obrigacaoId=${encodeURIComponent(o.id)}`,
          },
          `payment:${o.id}`
        );
      }

      // 1b. Cliente visualizou guia/certidão no portal
      if (cienciaMs >= cutoff7d && !o.pagoPeloCliente) {
        const id = `cli-lido-${o.id}-${cienciaMs}`;
        items.push({
          id,
          source: 'derived',
          category: 'clientes',
          kind: 'viewed',
          title: semPagamento ? `Documento visualizado · ${clienteNome}` : `Guia visualizada · ${clienteNome}`,
          message: `${o.titulo}${o.dataVencimento ? ` · Venc. ${formatDateBr(o.dataVencimento)}` : ''}`,
          timestamp: cienciaMs,
          read: readSet.has(id),
          page: 'obrigacoes',
          navData: { obrigacaoId: o.id, selectedObrigacao: o },
          url: `/?page=obrigacoes&obrigacaoId=${encodeURIComponent(o.id)}`,
        });
      }

      // 1c. Obrigações em aberto vencendo hoje ou atrasadas
      if (o.status !== 'concluido' && o.dataVencimento) {
        const venc = o.dataVencimento.slice(0, 10);
        if (venc === todayIso) {
          vencemHoje.push(o);
        } else if (venc < todayIso) {
          atrasadas.push(o);
        }
      }
    }

    // Obrigações vencendo hoje (individuais até 4, ou resumo consolidado)
    if (vencemHoje.length > 0 && vencemHoje.length <= 4) {
      for (const o of vencemHoje) {
        const clienteNome = o.clienteId ? clientesById.get(o.clienteId)?.nome_empresa || '' : '';
        const id = `obr-hoje-${o.id}-${todayIso}`;
        items.push({
          id,
          source: 'derived',
          category: 'prazos',
          kind: 'today',
          title: `Vence hoje: ${o.titulo}`,
          message: clienteNome ? `${clienteNome} · Vencimento em ${formatDateBr(o.dataVencimento)}` : `Vencimento em ${formatDateBr(o.dataVencimento)}`,
          timestamp: new Date(`${todayIso}T08:00:00`).getTime(),
          read: readSet.has(id),
          page: 'obrigacoes',
          navData: { obrigacaoId: o.id, selectedObrigacao: o },
          url: `/?page=obrigacoes&obrigacaoId=${encodeURIComponent(o.id)}`,
        });
      }
    } else if (vencemHoje.length > 4) {
      const id = `obr-hoje-lote-${todayIso}-${vencemHoje.length}`;
      items.push({
        id,
        source: 'derived',
        category: 'prazos',
        kind: 'today',
        title: `${vencemHoje.length} obrigações vencem hoje`,
        message: 'Clique para abrir o painel de obrigações pendentes do dia.',
        timestamp: new Date(`${todayIso}T08:00:00`).getTime(),
        read: readSet.has(id),
        page: 'obrigacoes',
        navData: { filter: 'pending' },
        url: '/?page=obrigacoes',
      });
    }

    // Obrigações atrasadas (consolidado diário para não poluir)
    if (atrasadas.length > 0) {
      const id = `obr-atrasadas-${todayIso}-${atrasadas.length}`;
      items.push({
        id,
        source: 'derived',
        category: 'prazos',
        kind: 'overdue',
        title: atrasadas.length === 1 ? `1 obrigação em atraso` : `${atrasadas.length} obrigações em atraso`,
        message:
          atrasadas.length === 1
            ? `${atrasadas[0].titulo} · ${clientesById.get(atrasadas[0].clienteId || '')?.nome_empresa || 'Cliente'} (venc. ${formatDateBr(atrasadas[0].dataVencimento)})`
            : 'Clique para revisar e regularizar as obrigações vencidas.',
        timestamp: new Date(`${todayIso}T07:55:00`).getTime(),
        read: readSet.has(id),
        page: 'obrigacoes',
        navData: atrasadas.length === 1 ? { obrigacaoId: atrasadas[0].id, selectedObrigacao: atrasadas[0] } : { filter: 'vencidas' },
        url: '/?page=obrigacoes',
      });
    }

    // 2. Solicitações de documentos respondidas pelo cliente
    for (const sol of solicitacoes) {
      if (sol.status !== 'recebido') continue;
      const ms = toMs(sol.respondidoEm) || toMs(sol.updatedAt) || toMs(sol.createdAt);
      if (ms < cutoff14d) continue;
      const clienteNome = sol.clienteId ? clientesById.get(sol.clienteId)?.nome_empresa || 'Cliente' : 'Cliente';
      const id = `sol-recebida-${sol.id}-${ms}`;
      pushDerived(
        {
          id,
          source: 'derived',
          category: 'clientes',
          kind: 'document',
          title: `Documento recebido · ${clienteNome}`,
          message:
            sol.tipoResposta === 'sem_movimento'
              ? `${sol.titulo || 'Solicitação'} — cliente informou sem movimento.`
              : `${sol.titulo || 'Solicitação'}${sol.arquivoNome ? ` · ${sol.arquivoNome}` : ''}`,
          timestamp: ms,
          read: readSet.has(id),
          page: 'solicitacoes-documentos',
          url: '/?page=solicitacoes-documentos',
        },
        `document:${sol.id}`
      );
    }

    const matchObrigacaoForExplicit = (n: Notificacao, inferredKind: UnifiedNotification['kind']): Obrigacao | undefined => {
      if (n.obrigacaoId) {
        return obrigacoes.find((o) => o.id === n.obrigacaoId);
      }
      if ((n.link || 'obrigacoes') !== 'obrigacoes') return undefined;

      const tituloParts = String(n.titulo || '').split('·');
      const clienteNorm = normalizeText(tituloParts.length > 1 ? tituloParts.slice(1).join('·') : '');
      const msgFirstPart = String(n.mensagem || '').split('·')[0].split('(')[0];
      const obrigNorm = normalizeText(msgFirstPart);
      if (!clienteNorm && !obrigNorm) return undefined;

      let best: Obrigacao | undefined;
      let bestScore = 0;

      for (const o of obrigacoes) {
        let score = 0;
        const cNome = normalizeText(o.clienteId ? clientesById.get(o.clienteId)?.nome_empresa : '');
        const oTitulo = normalizeText(o.titulo);
        const oApelido = normalizeText(o.apelido);

        if (clienteNorm && cNome) {
          if (cNome === clienteNorm) score += 50;
          else if (cNome.includes(clienteNorm) || clienteNorm.includes(cNome)) score += 30;
          else continue;
        }
        if (obrigNorm) {
          if (oTitulo === obrigNorm || (oApelido && oApelido === obrigNorm)) score += 50;
          else if (oTitulo.includes(obrigNorm) || obrigNorm.includes(oTitulo)) score += 30;
          else continue;
        }

        if (inferredKind === 'reissue_request') {
          if (o.solicitacaoAtualizacaoGuia?.status === 'pendente') score += 40;
          else if (Array.isArray(o.historico) && o.historico.some((ev) => ev?.tipo === 'solicitacao_atualizacao_guia')) score += 25;
        } else if (inferredKind === 'payment' || inferredKind === 'receipt') {
          if (o.pagoPeloCliente || o.comprovanteUrl) score += 25;
        }

        if (score > bestScore) {
          bestScore = score;
          best = o;
        }
      }

      return bestScore >= 50 ? best : undefined;
    };

    // 3. Notificações explícitas (sendNotification / Cloud Functions)
    for (const n of explicitNotifs) {
      const ms = toMs(n.data) || now;
      const titleLower = normalizeText(n.titulo);
      const isReissue = n.eventType === 'reissue_request' || titleLower.includes('atualizacao de guia');
      const isReceipt = n.eventType === 'receipt' || titleLower.includes('comprovante enviado');
      const isPayment = n.eventType === 'payment' || titleLower.includes('pagamento confirmado');
      const isDocument = n.eventType === 'document' || titleLower.includes('documento recebido');

      const kind: UnifiedNotification['kind'] = isReissue
        ? 'reissue_request'
        : isReceipt
          ? 'receipt'
          : isPayment
            ? 'payment'
            : isDocument
              ? 'document'
              : n.tipo === 'success'
                ? 'success'
                : n.tipo === 'error'
                  ? 'error'
                  : n.tipo === 'warning'
                    ? 'warning'
                    : n.tipo === 'finance'
                      ? 'payment'
                      : 'info';

      const category: UnifiedNotification['category'] =
        isReissue || isReceipt || isPayment || isDocument
          ? 'clientes'
          : n.tipo === 'obrigacao'
            ? 'prazos'
            : 'sistema';

      const matchedObrigacao = matchObrigacaoForExplicit(n, kind);
      const dedupKey = isReissue && matchedObrigacao
        ? `reissue_request:${matchedObrigacao.id}`
        : (isPayment || isReceipt) && matchedObrigacao
          ? `payment:${matchedObrigacao.id}`
          : isDocument && n.solicitacaoId
            ? `document:${n.solicitacaoId}`
            : undefined;

      if (dedupKey && derivedIndexByKey.has(dedupKey)) {
        const existingIdx = derivedIndexByKey.get(dedupKey)!;
        const existing = items[existingIdx];
        items[existingIdx] = {
          ...existing,
          firestoreId: n.id,
          timestamp: Math.max(existing.timestamp, ms),
          read: existing.read || Boolean(n.lida) || readSet.has(`fs-${n.id}`),
        };
        continue;
      }

      const resolvedPage = (n.link as Page) || (matchedObrigacao ? 'obrigacoes' : undefined);
      const navData = matchedObrigacao
        ? { obrigacaoId: matchedObrigacao.id, selectedObrigacao: matchedObrigacao }
        : n.obrigacaoId
          ? { obrigacaoId: n.obrigacaoId }
          : undefined;

      items.push({
        id: `fs-${n.id}`,
        source: 'firestore',
        firestoreId: n.id,
        category,
        kind,
        title: n.titulo,
        message: n.mensagem,
        timestamp: ms,
        read: Boolean(n.lida) || readSet.has(`fs-${n.id}`),
        page: resolvedPage,
        navData,
        url: matchedObrigacao
          ? `/?page=obrigacoes&obrigacaoId=${encodeURIComponent(matchedObrigacao.id)}`
          : resolvedPage
            ? `/?page=${resolvedPage}`
            : undefined,
      });
    }

    return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, 40);
  }, [clientesById, explicitNotifs, obrigacoes, readIds, solicitacoes]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  // Atualiza App Badge no ícone do app instalado (Windows/Mac/Android/iOS)
  useEffect(() => {
    updateAppBadge(unreadCount);
  }, [unreadCount]);

  // Dispara notificação nativa no computador/celular quando chegar um evento NOVO ao vivo
  useEffect(() => {
    if (notifications.length === 0) return;

    if (!initializedRef.current) {
      notifications.forEach((n) => seenIdsRef.current.add(n.id));
      initializedRef.current = true;
      return;
    }

    const newlyArrived = notifications.filter((n) => !n.read && !seenIdsRef.current.has(n.id));
    notifications.forEach((n) => seenIdsRef.current.add(n.id));

    if (newlyArrived.length === 0) return;

    const status = getDeviceNotificationStatus();
    if (status.enabled) {
      newlyArrived.slice(0, 2).forEach((item) => {
        void showLocalDeviceNotification({
          title: item.title,
          body: item.message,
          tag: item.id,
          url: item.url || '/?page=dashboard',
        });
      });
    }
  }, [notifications]);

  const persistReadIds = async (nextIds: string[]) => {
    const limited = Array.from(new Set(nextIds)).slice(-200);
    setReadIds(limited);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(limited));
    } catch {
      // ignora
    }
    if (currentUser?.uid) {
      await updateDoc(doc(db, 'usuarios', currentUser.uid), {
        notificacoesLidasIds: limited,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const markItemRead = async (item: UnifiedNotification) => {
    if (item.firestoreId) {
      await updateDoc(doc(db, 'notificacoes', item.firestoreId), { lida: true }).catch(() => {});
    }
    const idsToAdd = [item.id, ...(item.firestoreId ? [`fs-${item.firestoreId}`] : [])];
    if (idsToAdd.some((id) => !readIds.includes(id))) {
      await persistReadIds([...readIds, ...idsToAdd]);
    }
  };

  const markAllAsRead = async () => {
    const allIds = notifications.flatMap((n) => (n.firestoreId ? [n.id, `fs-${n.firestoreId}`] : [n.id]));
    await persistReadIds([...readIds, ...allIds]);

    const unreadFs = notifications.filter((n) => !n.read && n.firestoreId);
    if (unreadFs.length > 0) {
      try {
        const batch = writeBatch(db);
        unreadFs.forEach((n) => {
          if (n.firestoreId) batch.update(doc(db, 'notificacoes', n.firestoreId), { lida: true });
        });
        await batch.commit();
      } catch {
        // ignora
      }
    }
  };

  const handleDeleteFirestoreNotif = async (firestoreId: string) => {
    await deleteDoc(doc(db, 'notificacoes', firestoreId)).catch(() => {});
  };

  const handleToggleDevicePush = async () => {
    if (!currentUser?.uid || !officeId || togglingPush) return;
    setTogglingPush(true);
    try {
      if (deviceStatus.enabled) {
        await disableDeviceNotifications(currentUser.uid);
        setDeviceStatus(getDeviceNotificationStatus());
        toast.success('Alertas neste dispositivo pausados.');
      } else {
        const result = await enableDeviceNotifications({ userId: currentUser.uid, officeId });
        setDeviceStatus(getDeviceNotificationStatus());
        if (result.ok) {
          toast.success(
            result.fcmActive
              ? 'Notificações ativadas neste dispositivo (inclusive com o app fechado).'
              : 'Alertas ativados neste computador/celular!'
          );
          void showLocalDeviceNotification({
            title: 'Alertas da Calc Sistemas ativados',
            body: 'Você receberá aqui avisos de pagamentos, documentos e vencimentos.',
            tag: 'calc-push-welcome',
            url: '/?page=dashboard',
          });
        } else if (result.message) {
          toast.error(result.message, { duration: 5000 });
        }
      }
    } finally {
      setTogglingPush(false);
    }
  };

  const handleTestNotification = async () => {
    const ok = await showLocalDeviceNotification({
      title: 'Teste de notificação — Calc Sistemas',
      body: 'Seus alertas no computador e celular estão funcionando corretamente.',
      tag: `calc-test-${Date.now()}`,
      url: '/?page=dashboard',
    });
    if (!ok) {
      toast.error('Ative primeiro a permissão de notificações do navegador.');
    }
  };

  const filteredNotifications = useMemo(() => {
    if (filterTab === 'nao_lidas') return notifications.filter((n) => !n.read);
    if (filterTab === 'clientes') return notifications.filter((n) => n.category === 'clientes');
    if (filterTab === 'prazos') return notifications.filter((n) => n.category === 'prazos');
    return notifications;
  }, [filterTab, notifications]);

  const renderIcon = (kind: UnifiedNotification['kind']) => {
    switch (kind) {
      case 'payment':
        return { Icon: CreditCard, cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]' };
      case 'receipt':
        return { Icon: Receipt, cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]' };
      case 'reissue_request':
        return { Icon: RefreshCw, cls: 'bg-[#FEF7E0] text-[#B06000]' };
      case 'document':
        return { Icon: FileCheck2, cls: 'bg-violet-50 text-violet-700' };
      case 'viewed':
        return { Icon: Eye, cls: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' };
      case 'overdue':
        return { Icon: AlertTriangle, cls: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]' };
      case 'today':
        return { Icon: CalendarClock, cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]' };
      case 'success':
        return { Icon: CheckCircle2, cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]' };
      case 'error':
        return { Icon: AlertCircle, cls: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]' };
      case 'warning':
        return { Icon: AlertTriangle, cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]' };
      default:
        return { Icon: Info, cls: 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)]' };
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
          isOpen
            ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
            : 'bg-transparent text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-primary)]'
        }`}
        title="Notificações"
        aria-label={`Notificações${unreadCount ? `, ${unreadCount} não lidas` : ''}`}
        aria-expanded={isOpen}
      >
        {deviceStatus.enabled ? <BellRing size={19} /> : <Bell size={19} />}
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-[var(--m3-surface)] bg-[var(--m3-error)] px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            {...POPOVER_MOTION}
            className="fixed inset-x-3 top-[68px] z-[120] overflow-hidden rounded-2xl m3-glass-popover sm:absolute sm:inset-auto sm:right-0 sm:top-12 sm:w-[410px]"
          >
            {/* Cabeçalho */}
            <div className="flex items-center justify-between gap-3 border-b border-[#eef2f6]/80 px-5 py-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Notificações</h3>
                <p className="mt-0.5 text-xs text-[var(--m3-on-surface-variant)] tabular-nums">
                  {unreadCount > 0
                    ? `${unreadCount} não lida${unreadCount === 1 ? '' : 's'}`
                    : 'Tudo em dia'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllAsRead()}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--m3-primary)] transition-colors hover:bg-[var(--m3-primary-container)]/50 active:scale-95"
                    title="Marcar todas como lidas"
                  >
                    <CheckCheck size={15} />
                    Ler todas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-full p-1.5 text-[var(--m3-on-surface-variant)] transition-colors hover:bg-[var(--m3-surface-low)]"
                  aria-label="Fechar notificações"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Faixa de Alertas no Dispositivo (PC / Celular / PWA) */}
            <div className="border-b border-[#eef2f6]/80 bg-[var(--m3-surface)]/65 px-5 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      deviceStatus.enabled
                        ? 'bg-[var(--m3-success-container)] text-[var(--m3-success)]'
                        : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                    }`}
                  >
                    {deviceStatus.enabled ? <BellRing size={15} /> : <Smartphone size={15} />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--m3-on-surface)]">
                      {deviceStatus.enabled
                        ? 'Alertas ativos neste dispositivo'
                        : 'Receber no PC e no celular'}
                    </p>
                    <p className="truncate text-[11px] text-[var(--m3-on-surface-variant)]">
                      {deviceStatus.needsIosInstall
                        ? 'No iPhone, adicione à Tela de Início para ativar.'
                        : deviceStatus.permission === 'denied'
                          ? 'Bloqueado nas configurações do navegador.'
                          : deviceStatus.enabled
                            ? deviceStatus.hasFcmToken
                              ? 'Push ativo mesmo com o navegador fechado.'
                              : 'Notificações do sistema + ícone ativo.'
                            : 'Pagamentos, documentos e vencimentos na hora.'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {deviceStatus.enabled && (
                    <button
                      type="button"
                      onClick={() => void handleTestNotification()}
                      className="rounded-full bg-white/85 px-2.5 py-1.5 text-[11px] font-medium text-[var(--m3-on-surface-variant)] ring-1 ring-[#e5eaf2] transition-colors hover:text-[var(--m3-primary)] active:scale-95"
                      title="Enviar notificação de teste"
                    >
                      <Send size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={togglingPush || deviceStatus.needsIosInstall}
                    onClick={() => void handleToggleDevicePush()}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-all active:scale-95 disabled:opacity-50 ${
                      deviceStatus.enabled
                        ? 'bg-white/85 text-[var(--m3-on-surface-variant)] ring-1 ring-[#e5eaf2] hover:bg-white'
                        : 'bg-[var(--m3-primary)] text-white hover:opacity-95'
                    }`}
                  >
                    {deviceStatus.enabled ? (
                      <>
                        <BellOff size={12} />
                        Pausar
                      </>
                    ) : (
                      'Ativar'
                    )}
                  </button>
                </div>
              </div>

              {canInstallPwa && (
                <button
                  type="button"
                  onClick={() => void triggerPwaInstall()}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-[11.5px] font-semibold text-[var(--m3-primary)] ring-1 ring-[#dbe3ef] transition-colors hover:bg-[var(--m3-primary-container)]/40 active:scale-[0.98]"
                >
                  <Download size={13} />
                  Instalar Calc Sistemas neste dispositivo
                </button>
              )}
            </div>

            {/* Filtros em pílula com deslize */}
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#eef2f6]/80 px-4 py-2.5">
              {(
                [
                  { id: 'todas', label: 'Todas' },
                  { id: 'nao_lidas', label: `Não lidas (${unreadCount})` },
                  { id: 'clientes', label: 'Clientes' },
                  { id: 'prazos', label: 'Prazos' },
                ] as const
              ).map((tab) => {
                const active = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`relative shrink-0 rounded-full px-3 py-1 text-[11.5px] transition-colors tabular-nums ${
                      active
                        ? 'text-[var(--m3-on-primary-container)] font-semibold'
                        : 'text-[var(--m3-on-surface-variant)] font-medium hover:bg-[var(--m3-surface-low)]/80'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="notif-filter-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full m3-glass-active-pill"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Lista de notificações */}
            <div className="max-h-[min(58vh,430px)] overflow-y-auto divide-y divide-[#f1f5f9]">
              {filteredNotifications.length === 0 ? (
                <div className="px-6 py-11 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--m3-success-container)] text-[var(--m3-success)]">
                    <CheckCheck size={20} />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-[var(--m3-on-surface)]">
                    {filterTab === 'nao_lidas' ? 'Nenhuma notificação pendente' : 'Nenhuma notificação por aqui'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--m3-on-surface-variant)]">
                    Pagamentos, documentos enviados por clientes e prazos aparecerão automaticamente.
                  </p>
                </div>
              ) : (
                filteredNotifications.map((item) => {
                  const { Icon, cls } = renderIcon(item.kind);
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        void markItemRead(item);
                        if (item.page) {
                          onNavigate(item.page, item.navData);
                          setIsOpen(false);
                        }
                      }}
                      className={`group flex cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--m3-surface)] ${
                        !item.read ? 'bg-[var(--m3-primary-container)]/18' : 'bg-white'
                      }`}
                    >
                      <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${cls}`}>
                        <Icon size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-xs leading-snug ${!item.read ? 'font-semibold text-[var(--m3-on-surface)]' : 'font-medium text-[var(--m3-on-surface-variant)]'}`}>
                            {item.title}
                          </p>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="text-[10.5px] text-slate-400 tabular-nums">
                              {formatRelative(item.timestamp)}
                            </span>
                            {!item.read && <span className="h-2 w-2 rounded-full bg-[var(--m3-primary)]" />}
                          </div>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--m3-on-surface-variant)]">
                          {item.message}
                        </p>
                      </div>
                      {item.source === 'firestore' && item.firestoreId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteFirestoreNotif(item.firestoreId!);
                          }}
                          className="rounded-full p-1 text-slate-300 opacity-0 transition-all hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100"
                          title="Excluir notificação"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
