import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  Briefcase,
  CalendarClock,
  CheckCheck,
  Download,
  FileText,
  FileUp,
  Send,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { Processo, SolicitacaoDocumento, TributoCalendario } from '../types';
import { auth, db } from '../services/firebase';
import { formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';
import {
  isObrigacaoSemPagamento,
  labelDocumentoSemPagamento,
  obrigacaoFoiFinalizada,
} from '../utils/obrigacaoStatus';
import {
  disableClientDeviceNotifications,
  enableClientDeviceNotifications,
  getDeviceNotificationStatus,
  registerNotificationServiceWorker,
  showClientDeviceNotification,
  subscribeClientForegroundFcm,
  subscribeInstallPrompt,
  syncClientFcmTokenIfAvailable,
  triggerPwaInstall,
  updateAppBadge,
  type DeviceNotificationStatus,
} from '../services/pushNotifications';

type PortalTab = 'obrigacoes' | 'processos' | 'solicitacoes' | 'documentos';

interface PortalNotificationCenterProps {
  clienteId?: string;
  contadorUserId?: string;
  clienteIds?: string[];
  tributos: any[];
  documentos: any[];
  processos: Processo[];
  solicitacoes: SolicitacaoDocumento[];
  onOpenTributo: (tributo: TributoCalendario) => void;
  onOpenTab: (tab: PortalTab) => void;
}

interface PortalNotification {
  id: string;
  title: string;
  description: string;
  type: 'danger' | 'warning' | 'new_item' | 'document' | 'process' | 'request';
  timestamp: number;
  action: () => void;
}

function timestampFrom(value: any): number {
  if (!value) return 0;
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatRelative(ms: number): string {
  if (!ms || ms < 100000) return '';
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

function diasParaVencer(data?: string): number | null {
  if (!data) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const vencimento = new Date(`${data}T00:00:00`);
  if (Number.isNaN(vencimento.getTime())) return null;
  return Math.round((vencimento.getTime() - hoje.getTime()) / 86400000);
}

function progresso(processo: Processo): number {
  if (!processo.etapas?.length) return 0;
  return Math.round((processo.etapas.filter(etapa => etapa.concluido).length / processo.etapas.length) * 100);
}

export default function PortalNotificationCenter({
  clienteId,
  contadorUserId,
  clienteIds,
  tributos,
  documentos,
  processos,
  solicitacoes,
  onOpenTributo,
  onOpenTab,
}: PortalNotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<'todas' | 'nao_lidas'>('todas');
  const [readIds, setReadIds] = useState<string[]>([]);
  const [syncError, setSyncError] = useState(false);
  const [deviceStatus, setDeviceStatus] = useState<DeviceNotificationStatus>(() => getDeviceNotificationStatus());
  const [deviceFeedback, setDeviceFeedback] = useState<string | null>(null);
  const [togglingPush, setTogglingPush] = useState(false);
  const [canInstallPwa, setCanInstallPwa] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const storageKey = `calc-portal-notificacoes-lidas:${clienteId || 'cliente'}`;

  const resolvedClienteIds = useMemo(() => {
    const set = new Set<string>();
    if (clienteId) set.add(clienteId);
    (clienteIds || []).forEach(id => { if (id) set.add(id); });
    return Array.from(set);
  }, [clienteId, clienteIds]);

  // Registra SW PWA + prompt de instalação
  useEffect(() => {
    void registerNotificationServiceWorker();
    const unsubInstall = subscribeInstallPrompt(setCanInstallPwa);
    setDeviceStatus(getDeviceNotificationStatus());
    return () => unsubInstall();
  }, []);

  // Sincroniza FCM quando já autorizado + escuta push foreground
  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !contadorUserId || resolvedClienteIds.length === 0) return;
    const status = getDeviceNotificationStatus();
    setDeviceStatus(status);
    if (status.enabled) {
      void syncClientFcmTokenIfAvailable({
        userId: user.uid,
        officeId: contadorUserId,
        clienteIds: resolvedClienteIds,
      }).then(() => {
        setDeviceStatus(getDeviceNotificationStatus());
      });
    }

    let unsubFcm: (() => void) | null = null;
    void subscribeClientForegroundFcm((payload) => {
      const current = getDeviceNotificationStatus();
      if (current.enabled) {
        void showClientDeviceNotification({
          title: payload.title,
          body: payload.body,
          tag: payload.tag,
          url: payload.url || '/',
        });
      }
    }).then((fn) => {
      unsubFcm = fn;
    });

    return () => {
      if (unsubFcm) unsubFcm();
    };
  }, [contadorUserId, resolvedClienteIds]);

  useEffect(() => {
    let active = true;
    const loadReadState = async () => {
      let localIds: string[] = [];
      try {
        const stored = window.localStorage.getItem(storageKey);
        localIds = stored ? JSON.parse(stored) : [];
      } catch {
        localIds = [];
      }

      const user = auth.currentUser;
      if (!user || !clienteId) {
        if (active) setReadIds(localIds);
        return;
      }

      try {
        const snapshot = await getDoc(doc(db, 'clientes_portal', user.uid, 'notificacoes', clienteId));
        const remoteIds = snapshot.exists() && Array.isArray(snapshot.data().idsLidos)
          ? snapshot.data().idsLidos.filter((value: unknown): value is string => typeof value === 'string')
          : [];
        const merged = Array.from(new Set([...remoteIds, ...localIds])).slice(-100);
        if (active) {
          setReadIds(merged);
          setSyncError(false);
        }
        window.localStorage.setItem(storageKey, JSON.stringify(merged));
        if (localIds.some(id => !remoteIds.includes(id))) {
          await setDoc(doc(db, 'clientes_portal', user.uid, 'notificacoes', clienteId), {
            clienteId,
            idsLidos: merged,
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(error => {
            console.error('Erro ao migrar notificações locais:', error);
            if (active) setSyncError(true);
          });
        }
      } catch (error) {
        console.error('Erro ao carregar notificações persistentes:', error);
        if (active) {
          setReadIds(localIds);
          setSyncError(true);
        }
      }
    };

    void loadReadState();
    return () => { active = false; };
  }, [clienteId, storageKey]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const notifications = useMemo<PortalNotification[]>(() => {
    const items: PortalNotification[] = [];
    const limiteRecente14d = Date.now() - 14 * 86400000;

    tributos.forEach(tributo => {
      if (obrigacaoFoiFinalizada(tributo)) return;
      const dias = diasParaVencer(tributo.dataVencimento);
      const aguardando = tributo.status === 'aguardando_cliente' || tributo.aguardandoCliente;
      const semPagamento = isObrigacaoSemPagamento(tributo);
      const publicadoEm = timestampFrom(tributo.concluidoEm) || timestampFrom(tributo.updatedAt) || timestampFrom(tributo.createdAt);
      const version = publicadoEm || tributo.dataVencimento || 'item';
      const tituloFmt = formatTituloObrigacao(tributo.titulo);

      if (aguardando) {
        items.push({
          id: `obrigacao-aguardando-${tributo.id}-${version}`,
          title: tituloFmt,
          description: `O escritório aguarda uma ação sua. Vencimento: ${formatDataBR(tributo.dataVencimento)}.`,
          type: 'warning',
          timestamp: publicadoEm || Date.now(),
          action: () => onOpenTributo(tributo),
        });
      } else if (dias != null && dias < 0) {
        items.push({
          id: `obrigacao-vencida-${tributo.id}-${version}`,
          title: `${tituloFmt} está vencida`,
          description: `Venceu em ${formatDataBR(tributo.dataVencimento)}.`,
          type: 'danger',
          timestamp: new Date(`${tributo.dataVencimento}T00:00:00`).getTime(),
          action: () => onOpenTributo(tributo),
        });
      } else if (dias != null && dias >= 0 && dias <= 7) {
        items.push({
          id: `obrigacao-proxima-${tributo.id}-${version}`,
          title: tituloFmt,
          description: dias === 0
            ? `Vence hoje (${formatDataBR(tributo.dataVencimento)}).`
            : `Vence em ${dias} dia${dias === 1 ? '' : 's'} (${formatDataBR(tributo.dataVencimento)}).`,
          type: 'warning',
          timestamp: publicadoEm || new Date(`${tributo.dataVencimento}T00:00:00`).getTime(),
          action: () => onOpenTributo(tributo),
        });
      } else if (publicadoEm >= limiteRecente14d && (tributo.linkDocumento || tributo.exibirPortalCliente)) {
        const label = semPagamento ? labelDocumentoSemPagamento(tributo) : 'Nova guia disponível';
        items.push({
          id: `obrigacao-nova-${tributo.id}-${version}`,
          title: `${label}: ${tituloFmt}`,
          description: tributo.dataVencimento
            ? `Disponível no portal · Vencimento em ${formatDataBR(tributo.dataVencimento)}.`
            : 'Disponível para visualização e download no portal.',
          type: 'new_item',
          timestamp: publicadoEm,
          action: () => onOpenTributo(tributo),
        });
      }
    });

    const limiteDocumentos = Date.now() - 30 * 86400000;
    documentos.forEach(documento => {
      const criadoEm = timestampFrom(documento.createdAt || documento.updatedAt);
      if (!criadoEm || criadoEm < limiteDocumentos) return;
      items.push({
        id: `documento-${documento.id}-${criadoEm}`,
        title: documento.nome || 'Novo documento',
        description: `Disponível em ${documento.category || documento.categoria || 'Documentos PDF'}.`,
        type: 'document',
        timestamp: criadoEm,
        action: () => onOpenTab('documentos'),
      });
    });

    processos.forEach(processo => {
      const percentual = progresso(processo);
      if (processo.status === 'concluido' || percentual >= 100) return;
      const updatedMs = timestampFrom((processo as any).updatedAt) || timestampFrom((processo as any).createdAt) || 1;
      items.push({
        id: `processo-${processo.id}-${percentual}`,
        title: processo.titulo,
        description: `Processo em andamento: ${percentual}% concluído.`,
        type: 'process',
        timestamp: updatedMs,
        action: () => onOpenTab('processos'),
      });
    });

    solicitacoes.forEach(solicitacao => {
      if (solicitacao.status !== 'pendente') return;
      const criadoEm = timestampFrom(solicitacao.createdAt) || timestampFrom(solicitacao.updatedAt) || Date.now();
      items.push({
        id: `solicitacao-${solicitacao.id}-${criadoEm}`,
        title: solicitacao.titulo,
        description: solicitacao.dataLimite
          ? `Documento solicitado para até ${formatDataBR(solicitacao.dataLimite)}.`
          : 'O escritório solicitou um novo documento.',
        type: 'request',
        timestamp: criadoEm,
        action: () => onOpenTab('solicitacoes'),
      });
    });

    return items.sort((a, b) => {
      const prioridade = { danger: 6, request: 5, warning: 4, new_item: 3, document: 2, process: 1 };
      return prioridade[b.type] - prioridade[a.type] || b.timestamp - a.timestamp;
    }).slice(0, 30);
  }, [tributos, documentos, processos, solicitacoes, onOpenTributo, onOpenTab]);

  const unreadCount = useMemo(
    () => notifications.filter(item => !readIds.includes(item.id)).length,
    [notifications, readIds]
  );

  // Atualiza App Badge no ícone do app instalado
  useEffect(() => {
    updateAppBadge(unreadCount);
  }, [unreadCount]);

  // Dispara notificação nativa no computador/celular quando chegar uma novidade ao vivo
  useEffect(() => {
    if (notifications.length === 0) return;

    if (!initializedRef.current) {
      notifications.forEach(item => seenIdsRef.current.add(item.id));
      initializedRef.current = true;
      return;
    }

    const newlyArrived = notifications.filter(
      item => !readIds.includes(item.id) && !seenIdsRef.current.has(item.id)
    );
    notifications.forEach(item => seenIdsRef.current.add(item.id));

    if (newlyArrived.length === 0) return;
    const status = getDeviceNotificationStatus();
    if (status.enabled) {
      newlyArrived.slice(0, 2).forEach(item => {
        void showClientDeviceNotification({
          title: item.title,
          body: item.description,
          tag: item.id,
          url: '/',
        });
      });
    }
  }, [notifications, readIds]);

  const persistReadIds = async (ids: string[]) => {
    const limited = ids.slice(-100);
    setReadIds(limited);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(limited));
    } catch {
      // A central continua funcionando mesmo quando o armazenamento local está indisponível.
    }

    const user = auth.currentUser;
    if (!user || !clienteId) return;
    try {
      await setDoc(doc(db, 'clientes_portal', user.uid, 'notificacoes', clienteId), {
        clienteId,
        idsLidos: limited,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setSyncError(false);
    } catch (error) {
      console.error('Erro ao salvar notificações persistentes:', error);
      setSyncError(true);
    }
  };

  const openNotification = (notification: PortalNotification) => {
    if (!readIds.includes(notification.id)) void persistReadIds([...readIds, notification.id]);
    setOpen(false);
    notification.action();
  };

  const markAllRead = () => void persistReadIds(Array.from(new Set([...readIds, ...notifications.map(item => item.id)])));

  const handleToggleDevicePush = async () => {
    const user = auth.currentUser;
    if (!user || togglingPush) return;
    setTogglingPush(true);
    setDeviceFeedback(null);
    try {
      if (deviceStatus.enabled) {
        await disableClientDeviceNotifications(user.uid);
        setDeviceStatus(getDeviceNotificationStatus());
        setDeviceFeedback('Alertas neste dispositivo pausados.');
      } else {
        const res = await enableClientDeviceNotifications({
          userId: user.uid,
          officeId: contadorUserId || '',
          clienteIds: resolvedClienteIds,
        });
        setDeviceStatus(getDeviceNotificationStatus());
        if (res.ok) {
          setDeviceFeedback(
            res.fcmActive
              ? 'Notificações ativadas (inclusive com o portal fechado).'
              : 'Alertas ativados neste dispositivo!'
          );
          void showClientDeviceNotification({
            title: 'Alertas do Portal do Cliente ativados',
            body: 'Você será avisado sobre novas guias, certidões, documentos e vencimentos.',
            tag: 'calc-portal-welcome',
            url: '/',
          });
        } else if (res.message) {
          setDeviceFeedback(res.message);
        }
      }
    } finally {
      setTogglingPush(false);
    }
  };

  const handleTestNotification = async () => {
    const ok = await showClientDeviceNotification({
      title: 'Teste de alerta — Portal do Cliente',
      body: 'Seus avisos de guias e vencimentos estão funcionando neste dispositivo.',
      tag: `calc-portal-test-${Date.now()}`,
      url: '/',
    });
    if (!ok) {
      setDeviceFeedback('Ative primeiro a permissão de notificações do navegador.');
    }
  };

  const visibleNotifications = useMemo(
    () => (filterMode === 'nao_lidas' ? notifications.filter(item => !readIds.includes(item.id)) : notifications),
    [filterMode, notifications, readIds]
  );

  const iconFor = (type: PortalNotification['type']) => {
    if (type === 'danger') return AlertTriangle;
    if (type === 'new_item') return Sparkles;
    if (type === 'document') return FileText;
    if (type === 'process') return Briefcase;
    if (type === 'request') return FileUp;
    return CalendarClock;
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full transition active:scale-[0.95] ${
          open
            ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
            : 'bg-white/75 text-[var(--m3-on-surface-variant)] hover:bg-white hover:text-[var(--m3-primary)]'
        }`}
        title="Notificações"
        aria-label={`Notificações${unreadCount ? `, ${unreadCount} não lidas` : ''}`}
        aria-expanded={open}
      >
        {deviceStatus.enabled ? <BellRing size={18} /> : <Bell size={18} />}
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[var(--m3-error)] px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="m3-glass-popover fixed inset-x-3 top-20 z-[120] overflow-hidden rounded-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-12 sm:w-[400px]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#eef2f6]/80 px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Notificações</h2>
                <p className="mt-0.5 text-xs text-[var(--m3-on-surface-variant)] tabular-nums">
                  {unreadCount ? `${unreadCount} não lida${unreadCount === 1 ? '' : 's'}` : 'Tudo visualizado'}
                </p>
                {syncError && <p className="mt-1 text-[11px] font-medium text-[var(--m3-warning)]">Sincronização pendente · salvo neste dispositivo</p>}
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--m3-primary)] transition-colors hover:bg-[var(--m3-primary-container)]/50"
                    title="Marcar todas como lidas"
                  >
                    <CheckCheck size={15} />
                    Ler todas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full p-2 text-[var(--m3-on-surface-variant)] transition-colors hover:bg-[var(--m3-surface-low)]"
                  aria-label="Fechar notificações"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* Alertas no PC e Celular (PWA + FCM) */}
            <div className="border-b border-[#eef2f6]/80 bg-white/55 px-5 py-3">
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
                      {deviceStatus.enabled ? 'Alertas ativos neste dispositivo' : 'Receber no computador ou celular'}
                    </p>
                    <p className="truncate text-[11px] text-[var(--m3-on-surface-variant)]">
                      {deviceStatus.needsIosInstall
                        ? 'No iPhone, toque em Compartilhar → Tela de Início.'
                        : deviceStatus.permission === 'denied'
                          ? 'Bloqueado nas configurações do navegador.'
                          : deviceStatus.enabled
                            ? deviceStatus.hasFcmToken
                              ? 'Push ativo mesmo com o portal fechado.'
                              : 'Avisos de guias, documentos e prazos ativos.'
                            : 'Saiba na hora quando chegar guia ou certidão.'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {deviceStatus.enabled && (
                    <button
                      type="button"
                      onClick={() => void handleTestNotification()}
                      className="rounded-full bg-white p-1.5 text-[var(--m3-on-surface-variant)] ring-1 ring-[#e5eaf2] transition-colors hover:text-[var(--m3-primary)]"
                      title="Enviar alerta de teste"
                    >
                      <Send size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={togglingPush || deviceStatus.needsIosInstall}
                    onClick={() => void handleToggleDevicePush()}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors disabled:opacity-50 ${
                      deviceStatus.enabled
                        ? 'bg-white text-[var(--m3-on-surface-variant)] ring-1 ring-[#e5eaf2] hover:bg-slate-50'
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

              {deviceFeedback && (
                <p className="mt-2 text-[11px] font-medium text-[var(--m3-primary)]">{deviceFeedback}</p>
              )}

              {canInstallPwa && (
                <button
                  type="button"
                  onClick={() => void triggerPwaInstall()}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[var(--m3-primary)] ring-1 ring-[#dbe3ef] transition-colors hover:bg-[var(--m3-primary-container)]/40"
                >
                  <Download size={13} />
                  Instalar aplicativo do Portal
                </button>
              )}
            </div>

            {/* Filtros em pílula com indicador deslizante */}
            <div className="flex items-center gap-1.5 border-b border-[#eef2f6]/80 px-4 py-2.5">
              {(
                [
                  { id: 'todas', label: `Todas (${notifications.length})` },
                  { id: 'nao_lidas', label: `Não lidas (${unreadCount})` },
                ] as const
              ).map(tab => {
                const active = filterMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`relative rounded-full px-3 py-1 text-[11.5px] transition-colors tabular-nums ${
                      active
                        ? 'text-[var(--m3-on-primary-container)] font-semibold'
                        : 'text-[var(--m3-on-surface-variant)] hover:bg-white/60 font-medium'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="portal-notif-filter-pill"
                        transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.78 }}
                        className="m3-glass-active-pill absolute inset-0 rounded-full"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="max-h-[min(56vh,430px)] overflow-y-auto custom-scrollbar">
              {visibleNotifications.length === 0 ? (
                <div className="px-6 py-11 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--m3-success-container)] text-[var(--m3-success)]">
                    <CheckCheck size={22} />
                  </div>
                  <p className="mt-3.5 text-sm font-semibold text-[var(--m3-on-surface)]">
                    {filterMode === 'nao_lidas' ? 'Nenhuma notificação não lida' : 'Nenhuma notificação'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--m3-on-surface-variant)]">
                    Novas guias, vencimentos, documentos e processos aparecerão aqui.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#f1f5f9]/80">
                  {visibleNotifications.map(notification => {
                    const Icon = iconFor(notification.type);
                    const unread = !readIds.includes(notification.id);
                    const colors = notification.type === 'danger'
                      ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]'
                      : notification.type === 'warning'
                        ? 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]'
                        : notification.type === 'new_item'
                          ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                          : notification.type === 'document'
                            ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                            : notification.type === 'request'
                              ? 'bg-violet-50 text-violet-700'
                              : 'bg-[var(--m3-success-container)] text-[var(--m3-success)]';
                    const rel = formatRelative(notification.timestamp);
                    return (
                      <button
                        type="button"
                        key={notification.id}
                        onClick={() => openNotification(notification)}
                        className={`flex w-full gap-3 px-5 py-3.5 text-left transition hover:bg-white/80 ${unread ? 'bg-[var(--m3-primary-container)]/18' : 'bg-white/40'}`}
                      >
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${colors}`}>
                          <Icon size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-2">
                            <p className="flex-1 text-xs font-semibold text-[var(--m3-on-surface)] leading-snug">{notification.title}</p>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {rel && <span className="text-[10.5px] text-slate-400 tabular-nums">{rel}</span>}
                              {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--m3-primary)]" />}
                            </div>
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-[var(--m3-on-surface-variant)]">{notification.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
