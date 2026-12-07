import { useState, useEffect, useRef } from 'react';
import {
  Bell,
  Check,
  Trash2,
  ExternalLink,
  Info,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  History,
  CreditCard,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  collection,
  query,
  where,
  doc,
  updateDoc,
  writeBatch,
  getDocs,
  deleteDoc,
} from 'firebase/firestore';
import { Notificacao, NotificacaoTipo } from '../types';

interface NotificationCenterProps {
  onNavigate: (page: any) => void;
}

export default function NotificationCenter({ onNavigate }: NotificationCenterProps) {
  const { currentUser } = useAuth();
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currentUser) {
      setNotificacoes([]);
      setUnreadCount(0);
      return;
    }

    let ativo = true;

    const carregarNotificacoes = async () => {
      try {
        const q = query(
          collection(db, 'notificacoes'),
          where('userId', '==', currentUser.uid)
        );
        const snapshot = await getDocs(q);
        if (!ativo) return;

        const docs = snapshot.docs.map((snapshotDoc) => ({
          id: snapshotDoc.id,
          ...snapshotDoc.data(),
        })) as Notificacao[];

        const sortedDocs = docs
          .sort((a, b) => {
            const dateA = a.data?.toDate ? a.data.toDate().getTime() : 0;
            const dateB = b.data?.toDate ? b.data.toDate().getTime() : 0;
            return dateB - dateA;
          })
          .slice(0, 20);

        setNotificacoes(sortedDocs);
        setUnreadCount(sortedDocs.filter((notificacao) => !notificacao.lida).length);
      } catch (error) {
        console.error('Erro ao carregar notificacoes:', error);
      }
    };

    carregarNotificacoes();
    const intervalId = window.setInterval(carregarNotificacoes, 30000);

    return () => {
      ativo = false;
      window.clearInterval(intervalId);
    };
  }, [currentUser]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notificacoes', id), { lida: true });
      setNotificacoes((prev) =>
        prev.map((notificacao) =>
          notificacao.id === id ? { ...notificacao, lida: true } : notificacao
        )
      );
      setUnreadCount((prev) => Math.max(prev - 1, 0));
    } catch (error) {
      console.error('Erro ao marcar como lida:', error);
    }
  };

  const markAllAsRead = async () => {
    if (!currentUser) return;
    try {
      const q = query(
        collection(db, 'notificacoes'),
        where('userId', '==', currentUser.uid),
        where('lida', '==', false)
      );
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      snapshot.docs.forEach((snapshotDoc) => {
        batch.update(snapshotDoc.ref, { lida: true });
      });
      await batch.commit();

      setNotificacoes((prev) => prev.map((notificacao) => ({ ...notificacao, lida: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Erro ao marcar todas como lidas:', error);
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notificacoes', id));
      setNotificacoes((prev) => prev.filter((notificacao) => notificacao.id !== id));
      setUnreadCount((prev) => {
        const removida = notificacoes.find((notificacao) => notificacao.id === id);
        return removida && !removida.lida ? Math.max(prev - 1, 0) : prev;
      });
    } catch (error) {
      console.error('Erro ao deletar notificacao:', error);
    }
  };

  const getIcon = (tipo: NotificacaoTipo) => {
    switch (tipo) {
      case 'success':
        return <CheckCircle2 className="text-emerald-500" size={18} />;
      case 'error':
        return <AlertCircle className="text-rose-500" size={18} />;
      case 'warning':
        return <AlertTriangle className="text-amber-500" size={18} />;
      case 'obrigacao':
        return <History className="text-blue-500" size={18} />;
      case 'finance':
        return <CreditCard className="text-violet-500" size={18} />;
      default:
        return <Info className="text-slate-400" size={18} />;
    }
  };

  const formatData = (data: any) => {
    if (!data) return '...';
    try {
      const date = data.toDate ? data.toDate() : new Date(data);
      if (isNaN(date.getTime())) return '...';

      const agora = new Date();
      const diff = agora.getTime() - date.getTime();
      const minutos = Math.floor(diff / 60000);
      const horas = Math.floor(minutos / 60);
      const dias = Math.floor(horas / 24);

      if (minutos < 1) return 'Agora';
      if (minutos < 60) return `${minutos}m`;
      if (horas < 24) return `${horas}h`;
      return `${dias}d`;
    } catch {
      return '...';
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`relative p-2 rounded-xl transition-all duration-300 ${
          isOpen ? 'bg-blue-50 text-blue-600' : 'hover:bg-slate-50 text-slate-400 hover:text-slate-600'
        }`}
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 size-4 bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-white animate-in zoom-in">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute right-0 mt-3 w-[380px] bg-white rounded-xl border border-slate-100 shadow-2xl z-[100] overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">Notificacoes</h3>
                {unreadCount > 0 && (
                  <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {unreadCount} Novas
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="text-[10px] font-bold text-blue-600 hover:text-blue-700 transition-colors"
                >
                  Ler todas
                </button>
              )}
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-50">
              {notificacoes.length > 0 ? (
                notificacoes.map((notificacao) => (
                  <div
                    key={notificacao.id}
                    className={`p-5 group transition-all duration-300 hover:bg-slate-50/80 relative ${
                      !notificacao.lida ? 'bg-blue-50/30' : ''
                    }`}
                    onClick={() => {
                      if (!notificacao.lida) markAsRead(notificacao.id);
                      if (notificacao.link) {
                        onNavigate(notificacao.link as any);
                        setIsOpen(false);
                      }
                    }}
                  >
                    {!notificacao.lida && (
                      <div className="absolute top-6 left-0 w-1 h-8 bg-blue-600 rounded-r-full" />
                    )}
                    <div className="flex gap-4">
                      <div
                        className={`shrink-0 size-10 rounded-xl flex items-center justify-center transition-all duration-300 ${
                          !notificacao.lida ? 'bg-white shadow-sm' : 'bg-slate-50 opacity-60'
                        }`}
                      >
                        {getIcon(notificacao.tipo)}
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-bold transition-colors ${
                              !notificacao.lida ? 'text-slate-900' : 'text-slate-500'
                            }`}
                          >
                            {notificacao.titulo}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold">
                            {formatData(notificacao.data)}
                          </span>
                        </div>
                        <p
                          className={`text-[11px] leading-relaxed line-clamp-2 ${
                            !notificacao.lida ? 'text-slate-600 font-medium' : 'text-slate-400'
                          }`}
                        >
                          {notificacao.mensagem}
                        </p>
                        <div className="flex items-center gap-3 pt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          {!notificacao.lida && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                markAsRead(notificacao.id);
                              }}
                              className="text-[10px] font-bold text-blue-600 flex items-center gap-1 hover:underline"
                            >
                              <Check size={12} /> Marcar como lida
                            </button>
                          )}
                          {notificacao.link && (
                            <button className="text-[10px] font-bold text-slate-500 flex items-center gap-1 hover:text-slate-900">
                              <ExternalLink size={12} /> Ver detalhes
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteNotification(notificacao.id);
                            }}
                            className="text-[10px] font-bold text-rose-500 flex items-center gap-1 hover:text-rose-600 ml-auto"
                          >
                            <Trash2 size={12} /> Excluir
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-20 flex flex-col items-center justify-center text-center px-10">
                  <div className="size-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                    <Bell size={28} className="text-slate-200" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-400">Nenhuma notificacao</h4>
                  <p className="text-xs text-slate-300 mt-2">
                    Voce esta em dia com todos os seus alertas e novidades.
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-50 bg-slate-50/30 text-center">
              <button
                className="text-[11px] font-bold text-slate-400 hover:text-slate-600 flex items-center justify-center gap-2 mx-auto transition-colors"
                onClick={() => setIsOpen(false)}
              >
                Fechar Painel
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
