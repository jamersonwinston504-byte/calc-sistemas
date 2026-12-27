import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Bell, Briefcase, CalendarClock, CheckCheck, FileText, FileUp, X,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { Processo, SolicitacaoDocumento, TributoCalendario } from '../types';
import { auth, db } from '../services/firebase';
import { formatDataBR, formatTituloObrigacao } from '../utils/portalFormatters';
import { obrigacaoFoiFinalizada } from '../utils/obrigacaoStatus';

type PortalTab = 'obrigacoes' | 'processos' | 'solicitacoes' | 'documentos';

interface PortalNotificationCenterProps {
  clienteId?: string;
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
  type: 'danger' | 'warning' | 'document' | 'process' | 'request';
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
  tributos,
  documentos,
  processos,
  solicitacoes,
  onOpenTributo,
  onOpenTab,
}: PortalNotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [syncError, setSyncError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const storageKey = `calc-portal-notificacoes-lidas:${clienteId || 'cliente'}`;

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

    tributos.forEach(tributo => {
      if (obrigacaoFoiFinalizada(tributo)) return;
      const dias = diasParaVencer(tributo.dataVencimento);
      const aguardando = tributo.status === 'aguardando_cliente' || tributo.aguardandoCliente;
      const version = timestampFrom(tributo.updatedAt) || timestampFrom(tributo.createdAt) || tributo.dataVencimento || 'item';

      if (aguardando) {
        items.push({
          id: `obrigacao-aguardando-${tributo.id}-${version}`,
          title: formatTituloObrigacao(tributo.titulo),
          description: `O escritório aguarda uma ação sua. Vencimento: ${formatDataBR(tributo.dataVencimento)}.`,
          type: 'warning',
          timestamp: timestampFrom(tributo.updatedAt) || Date.now(),
          action: () => onOpenTributo(tributo),
        });
      } else if (dias != null && dias < 0) {
        items.push({
          id: `obrigacao-vencida-${tributo.id}-${version}`,
          title: `${formatTituloObrigacao(tributo.titulo)} está vencida`,
          description: `Venceu em ${formatDataBR(tributo.dataVencimento)}.`,
          type: 'danger',
          timestamp: new Date(`${tributo.dataVencimento}T00:00:00`).getTime(),
          action: () => onOpenTributo(tributo),
        });
      } else if (dias != null && dias >= 0 && dias <= 7) {
        items.push({
          id: `obrigacao-proxima-${tributo.id}-${version}`,
          title: formatTituloObrigacao(tributo.titulo),
          description: dias === 0 ? 'Vence hoje.' : `Vence em ${dias} dia${dias === 1 ? '' : 's'} (${formatDataBR(tributo.dataVencimento)}).`,
          type: 'warning',
          timestamp: new Date(`${tributo.dataVencimento}T00:00:00`).getTime(),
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
      items.push({
        id: `processo-${processo.id}-${percentual}`,
        title: processo.titulo,
        description: `Processo em andamento: ${percentual}% concluído.`,
        type: 'process',
        timestamp: 1,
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
      const prioridade = { danger: 5, request: 4, warning: 3, document: 2, process: 1 };
      return prioridade[b.type] - prioridade[a.type] || b.timestamp - a.timestamp;
    }).slice(0, 20);
  }, [tributos, documentos, processos, solicitacoes, onOpenTributo, onOpenTab]);

  const unreadCount = notifications.filter(item => !readIds.includes(item.id)).length;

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

  const iconFor = (type: PortalNotification['type']) => {
    if (type === 'danger') return AlertTriangle;
    if (type === 'document') return FileText;
    if (type === 'process') return Briefcase;
    if (type === 'request') return FileUp;
    return CalendarClock;
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen(value => !value)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] transition hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-primary)]"
        title="Notificações"
        aria-label={`Notificações${unreadCount ? `, ${unreadCount} não lidas` : ''}`}
        aria-expanded={open}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[var(--m3-error)] px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-20 z-[120] overflow-hidden rounded-2xl border-0 bg-white shadow-[0_8px_28px_rgba(15,23,42,0.14)] sm:absolute sm:inset-auto sm:right-0 sm:top-12 sm:w-[390px]">
          <div className="flex items-center justify-between gap-4 border-b border-[#eef2f6] px-5 py-4">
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
                  onClick={markAllRead}
                  className="rounded-full p-2 text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-primary-container)] hover:text-[var(--m3-on-primary-container)] transition-colors"
                  title="Marcar todas como lidas"
                >
                  <CheckCheck size={17} />
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="rounded-full p-2 text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] transition-colors"
                aria-label="Fechar notificações"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          <div className="max-h-[min(65vh,520px)] overflow-y-auto custom-scrollbar">
            {notifications.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--m3-success-container)] text-[var(--m3-success)]">
                  <CheckCheck size={22} />
                </div>
                <p className="mt-3.5 text-sm font-semibold text-[var(--m3-on-surface)]">Nenhuma notificação</p>
                <p className="mt-1 text-xs text-[var(--m3-on-surface-variant)]">Novos vencimentos, documentos e processos aparecerão aqui.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#f1f5f9]">
                {notifications.map(notification => {
                  const Icon = iconFor(notification.type);
                  const unread = !readIds.includes(notification.id);
                  const colors = notification.type === 'danger'
                    ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]'
                    : notification.type === 'warning'
                      ? 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]'
                      : notification.type === 'document'
                        ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                        : notification.type === 'request'
                          ? 'bg-violet-50 text-violet-700'
                          : 'bg-[var(--m3-success-container)] text-[var(--m3-success)]';
                  return (
                    <button
                      key={notification.id}
                      onClick={() => openNotification(notification)}
                      className={`flex w-full gap-3 px-5 py-3.5 text-left transition hover:bg-[var(--m3-surface)] ${unread ? 'bg-[var(--m3-primary-container)]/20' : 'bg-white'}`}
                    >
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${colors}`}>
                        <Icon size={17} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <p className="flex-1 text-xs font-semibold text-[var(--m3-on-surface)] leading-snug">{notification.title}</p>
                          {unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--m3-primary)]" />}
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--m3-on-surface-variant)]">{notification.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
