import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, query, where, onSnapshot, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, serverTimestamp, limit } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { PRICE_TO_PLAN } from '../config/stripe';
import { UserProfile, UserRole } from '../types';

// --- Tipos ---

export type PlanStatus = 'essencial' | 'consultor' | 'escritorio' | 'teste' | 'expirado';

interface AuthContextType {
  currentUser: User | null;
  loading: boolean;
  needsEmailVerification: boolean;
  planStatus: PlanStatus;
  isPremium: boolean;
  acessoBloqueado: boolean;
  trialFim: Date | null;
  proximaRenovacao: string;
  cancelAtPeriodEnd: boolean;
  cancelAt: string;
  isModuloBloqueado: (modulo: string) => boolean;
  hasHadSubscription?: boolean;
  planLimiteClientes: number;
  diasRestantesTrial: number | null;
  // Retrocompatibilidade
  planoAtual: string | null;
  // Controle de sessão
  sessionKicked: boolean;
  clearSessionKicked: () => void;
  userData: UserProfile | null;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  loading: true,
  needsEmailVerification: false,
  planStatus: 'expirado',
  isPremium: false,
  acessoBloqueado: true,
  trialFim: null,
  proximaRenovacao: '',
  cancelAtPeriodEnd: false,
  cancelAt: '',
  isModuloBloqueado: () => true,
  planLimiteClientes: 0,
  diasRestantesTrial: null,
  planoAtual: null,
  sessionKicked: false,
  clearSessionKicked: () => { },
  userData: null,
});

export function useAuth() {
  return useContext(AuthContext);
}

// --- Constantes ---

const PRICE_TO_PLAN_MAP = PRICE_TO_PLAN as Record<string, PlanStatus>;
const BILLING_OVERRIDE_PLANS: PlanStatus[] = ['essencial', 'consultor', 'escritorio'];

function getBillingOverridePlan(data: any): PlanStatus | null {
  if (data?.billingOverride !== true) return null;
  const rawPlan = data.billingOverridePlan || data.planoAtual;
  if (typeof rawPlan !== 'string') return null;

  const plan = rawPlan.toLowerCase() as PlanStatus;
  return BILLING_OVERRIDE_PLANS.includes(plan) ? plan : null;
}

function parseBillingDate(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (value.toDate) {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (value.seconds) {
    const date = new Date(value.seconds * 1000);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'number') {
    const date = new Date(value > 1_000_000_000_000 ? value : value * 1000);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'string') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

// --- Provider ---

interface PlanState {
  planStatus: PlanStatus;
  trialFim: Date | null;
  proximaRenovacao: string;
  cancelAtPeriodEnd: boolean;
  cancelAt: string;
  hasHadSubscription: boolean;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionKicked, setSessionKicked] = useState(false);
  const [planState, setPlanState] = useState<PlanState>({
    planStatus: 'expirado',
    trialFim: null,
    proximaRenovacao: '',
    cancelAtPeriodEnd: false,
    cancelAt: '',
    hasHadSubscription: false,
  });

  // Verificação de e-mail desativada — acesso liberado direto após cadastro
  const needsEmailVerification = false;

  useEffect(() => {
    let unsubscribeSubs: (() => void) | undefined;
    let unsubscribeSession: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setSessionKicked(false); // Reseta ao trocar de usuário

      // Limpa listeners anteriores ao trocar de usuário
      if (unsubscribeSubs) { unsubscribeSubs(); unsubscribeSubs = undefined; }
      if (unsubscribeSession) { unsubscribeSession(); unsubscribeSession = undefined; }

      setCurrentUser(user);

      if (!user) {
        setUserData(null);
        setPlanState(prev => ({ ...prev, planStatus: 'expirado', trialFim: null, proximaRenovacao: '', cancelAtPeriodEnd: false, cancelAt: '' }));
        setLoading(false);
        return;
      }

      setLoading(true);

      // --- Etapa 1: Listener real-time nas assinaturas Stripe ---
      const subsRef = collection(db, `customers/${user.uid}/subscriptions`);
      const q = query(subsRef, where('status', 'in', ['active', 'trialing']));

      // Controlar o carregamento de forma mais robusta
      let subsLoaded = false;
      let userDocLoaded = false;

      const checkAllLoaded = () => {
        if (subsLoaded && userDocLoaded) {
          setLoading(false);
        }
      };

      // Atualizar o listener de sessão para marcar como carregado
      const originalUnsubscribeSession = unsubscribeSession;
      unsubscribeSession = onSnapshot(doc(db, 'usuarios', user.uid), async (snap) => {
        if (!snap.exists()) {
          // Lógica de convite...
          if (user.email) {
            const qInvite = query(collection(db, 'usuarios'), where('email', '==', user.email), limit(1));
            const inviteSnap = await getDocs(qInvite);
            if (!inviteSnap.empty) {
              const inviteDoc = inviteSnap.docs[0];
              await setDoc(doc(db, 'usuarios', user.uid), {
                ...inviteDoc.data(),
                uid: user.uid,
                status: 'ativo',
                acceptedInviteId: inviteDoc.id,
                updatedAt: serverTimestamp(),
              });
              if (inviteDoc.id !== user.uid) await deleteDoc(doc(db, 'usuarios', inviteDoc.id));
            }
          }
          userDocLoaded = true;
          checkAllLoaded();
          return;
        }

        const data = snap.data();
        if (data) {
          setUserData({
            uid: snap.id,
            email: data.email || user.email || '',
            nome: data.nome || user.displayName || 'Usuário',
            role: (data.role as UserRole) || 'staff',
            departmentId: data.departmentId,
            status: data.status || 'ativo',
            officeId: data.officeId,
            userPhoto: data.userPhoto,
            officeLogo: data.officeLogo,
            telefone: data.telefone,
            nomeEscritorio: data.nomeEscritorio,
            appTheme: data.appTheme,
            billingOverride: data.billingOverride,
            billingOverridePlan: data.billingOverridePlan,
            billingOverrideReason: data.billingOverrideReason,
            officeData: data.officeData,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
            invitedBy: data.invitedBy,
          });

          // Sincronizar dados do escritório com LocalStorage para uso em PDFs e componentes legados
          if (data.officeData) {
            localStorage.setItem(`officeData_${user.uid}`, JSON.stringify(data.officeData));
          }
          if (data.officeLogo) {
            localStorage.setItem(`officeLogo_${user.uid}`, data.officeLogo);
          }
        }
        userDocLoaded = true;
        const overridePlan = getBillingOverridePlan(data);
        if (overridePlan) {
          setPlanState(prev => ({
            ...prev,
            planStatus: overridePlan,
            trialFim: null,
            proximaRenovacao: 'Acesso interno',
            cancelAtPeriodEnd: false,
            cancelAt: '',
            hasHadSubscription: false,
          }));
        }
        checkAllLoaded();

        const sessions = data?.sessions as { token: string }[] | undefined;
        const currentLocalToken = localStorage.getItem(`calc_session_${user.uid}`);
        if (sessions !== undefined && currentLocalToken && !sessions.some(s => s.token === currentLocalToken)) {
          setTimeout(async () => {
            const reSnap = await getDoc(doc(db, 'usuarios', user.uid));
            if (reSnap.data()?.sessions && !reSnap.data()?.sessions?.some((s: any) => s.token === currentLocalToken)) {
              localStorage.removeItem(`calc_session_${user.uid}`);
              setSessionKicked(true);
              signOut(auth);
            }
          }, 2000);
        }
      });

      unsubscribeSubs = onSnapshot(
        q,
        async (snapshot) => {
          try {
            const userDocSnap = await getDoc(doc(db, 'usuarios', user.uid));
            const overridePlan = userDocSnap.exists() ? getBillingOverridePlan(userDocSnap.data()) : null;
            if (overridePlan) {
              setPlanState(prev => ({
                ...prev,
                planStatus: overridePlan,
                trialFim: null,
                proximaRenovacao: 'Acesso interno',
                cancelAtPeriodEnd: false,
                cancelAt: '',
                hasHadSubscription: false,
              }));
              subsLoaded = true;
              checkAllLoaded();
              return;
            }

            if (!snapshot.empty) {
              const subData = snapshot.docs[0].data();
              const priceId = subData.items?.data?.[0]?.price?.id || subData.price?.id || '';
              const role: PlanStatus = (subData.role as PlanStatus) || PRICE_TO_PLAN_MAP[priceId] || 'consultor';

              let renewalDate = '';
              if (subData.current_period_end) {
                const end = parseBillingDate(subData.current_period_end);
                if (end) renewalDate = end.toLocaleDateString('pt-BR');
              }

              const isCanceling = subData.cancel_at_period_end === true;
              let cancelDate = '';
              if (isCanceling && subData.cancel_at) {
                const cAt = parseBillingDate(subData.cancel_at);
                if (cAt) cancelDate = cAt.toLocaleDateString('pt-BR');
              } else if (isCanceling && renewalDate) {
                cancelDate = renewalDate;
              }

              setPlanState(prev => ({ ...prev,
                planStatus: role ? role.toLowerCase() as PlanStatus : 'expirado',
                trialFim: null,
                proximaRenovacao: renewalDate,
                cancelAtPeriodEnd: isCanceling,
                cancelAt: cancelDate,
                hasHadSubscription: true,
              }));
            } else {
              // Se não há assinatura ativa/trialing, verificamos se a extensão já sincronizou algo (como past_due ou canceled).
              const allSubsQ = query(collection(db, `customers/${user.uid}/subscriptions`), limit(1));
              const allSubsSnap = await getDocs(allSubsQ);
              
              if (!allSubsSnap.empty) {
                // A extensão Stripe sincronizou assinaturas, mas nenhuma está ativa. Portanto, o plano expirou.
                setPlanState(prev => ({ ...prev, planStatus: 'expirado', trialFim: null, proximaRenovacao: '', cancelAtPeriodEnd: false, cancelAt: '', hasHadSubscription: true }));
              } else {
                // Não há NENHUMA assinatura (a extensão ainda não sincronizou ou o usuário nunca assinou).
                await checkTrialFallback(user);
              }
            }
          } catch (error) {
            console.error('Erro na verificação de assinatura:', error);
            setPlanState(prev => ({ ...prev, planStatus: 'expirado', trialFim: null, proximaRenovacao: '', cancelAtPeriodEnd: false, cancelAt: '' }));
          } finally {
            subsLoaded = true;
            checkAllLoaded();
          }
        },
        (error) => {
          console.error('Erro no listener de assinatura:', error);
          setPlanState(prev => ({ ...prev, planStatus: 'expirado', trialFim: null, proximaRenovacao: '', cancelAtPeriodEnd: false, cancelAt: '' }));
          subsLoaded = true;
          checkAllLoaded();
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSubs) unsubscribeSubs();
      if (unsubscribeSession) unsubscribeSession();
    };
  }, []);

  // --- Fallback: verificação de trial ---
  async function checkTrialFallback(user: User) {
    // Guard contra race condition: se o usuário mudou enquanto a Promise rodava, aborta
    const isStillCurrentUser = () => auth.currentUser?.uid === user.uid;
    try {
      const userDocSnap = await getDoc(doc(db, 'usuarios', user.uid));
      if (!isStillCurrentUser()) return;

      let trialFimDate: Date | null = null;

      if (userDocSnap.exists()) {
        const data = userDocSnap.data();

        // Caso o webhook do Stripe tenha gravado um plano ativo no doc do usuário
        // mas a subcoleção subscriptions ainda não tenha sido populada pela extensão
        if (
          (data?.status === 'ativo' || data?.status === 'trialing' || data?.status === 'active') &&
          data?.planoAtual &&
          data.planoAtual !== 'trial' &&
          data.planoAtual !== 'Teste' &&
          data?.statusStripe !== 'canceled'
        ) {
          let renewalDate = '';
          if (data?.proximaRenovacao) {
            const end = parseBillingDate(data.proximaRenovacao);
            if (end) {
              renewalDate = end.toLocaleDateString('pt-BR');
            }
          }

          if (!isStillCurrentUser()) return;
          const isCancelingFb = data?.cancelAtPeriodEnd === true;
          let cancelDateFb = '';
          if (isCancelingFb && data?.cancelAt) {
            const cAt = parseBillingDate(data.cancelAt);
            if (cAt) {
              cancelDateFb = cAt.toLocaleDateString('pt-BR');
            }
          }
          setPlanState(prev => ({ ...prev,
            planStatus: data.planoAtual ? (data.planoAtual as string).toLowerCase() as PlanStatus : 'expirado',
            trialFim: null,
            proximaRenovacao: renewalDate,
            cancelAtPeriodEnd: isCancelingFb,
            cancelAt: cancelDateFb,
          }));
          return;
        }

        // Calcula trialFim
        if (data?.trialFim) {
          trialFimDate = data.trialFim.toDate
            ? data.trialFim.toDate()
            : new Date(data.trialFim);
        } else if (data?.dataCriacao) {
          const criacao = data.dataCriacao.toDate
            ? data.dataCriacao.toDate()
            : new Date(data.dataCriacao);
          trialFimDate = new Date(criacao.getTime() + 7 * 24 * 60 * 60 * 1000);
        }
      }

      // Fallback para cadastros via Google (sem doc no Firestore ainda)
      if (!trialFimDate && user.metadata.creationTime) {
        const authCreation = new Date(user.metadata.creationTime);
        trialFimDate = new Date(authCreation.getTime() + 7 * 24 * 60 * 60 * 1000);
      }

      const isTrialValid = trialFimDate !== null && trialFimDate > new Date();

      if (!isStillCurrentUser()) return;
      setPlanState(prev => ({ ...prev,
        planStatus: isTrialValid ? 'teste' : 'expirado',
        trialFim: trialFimDate,
        proximaRenovacao: '',
        cancelAtPeriodEnd: false,
        cancelAt: '',
      }));
    } catch (error) {
      if (!isStillCurrentUser()) return;
      console.error('Erro na verificação de trial:', error);
      setPlanState(prev => ({ ...prev, planStatus: 'expirado', trialFim: null, proximaRenovacao: '', cancelAtPeriodEnd: false, cancelAt: '' }));
    }
  }

  // --- Valores derivados ---
  const isPremium = planState.planStatus !== 'expirado' && userData?.status !== 'pagamento_falhou';
  const acessoBloqueado = planState.planStatus === 'expirado' || userData?.status === 'pagamento_falhou';

  const isModuloBloqueado = useCallback(
    (modulo: string): boolean => {
      // Módulos que SEMPRE devem estar liberados (mesmo se expirado)
      const modulosSempreLiberados = [
        'pricing',
        'minha-assinatura',
        'profile',
        'central-ajuda',
        'base-juridica',
        'guias-manuais'
      ];

      if (modulosSempreLiberados.includes(modulo)) {
        return false;
      }

      if (acessoBloqueado) return true;

      const status = planState.planStatus;

      // ── Plano Essencial ─────────────────────────────────────────
      // Liberado: Calculadoras, PDF, Obrigações (tarefas) — sem Portal, sem Financeiro
      if (status === 'essencial') {
        return ['financeiro', 'financeiroAvancado', 'processos',
          'ged', 'portal', 'matrizPendencias', 'protocolo', 'branding'].includes(modulo);
      }

      // ── Plano Consultor ─────────────────────────────────────────
      // Financeiro é exclusivo do Escritório; Processos liberado aqui
      if (status === 'consultor') {
        return ['financeiro', 'financeiroAvancado', 'branding'].includes(modulo);
      }

      // ── Plano Teste Grátis ──────────────────────────────────────
      // Mesmas permissões do Escritório (acesso total), limite de 50 clientes
      // Nenhum módulo bloqueado

      // ── Plano Escritório e Teste: acesso total ──────────────────
      return false;
    },
    [acessoBloqueado, planState.planStatus]
  );

  // Limite de clientes por plano
  const planLimiteClientes = useMemo(() => {
    switch (planState.planStatus) {
      case 'essencial': return 15;
      case 'consultor': return 50;
      case 'teste': return 50;
      case 'escritorio': return 150;
      default: return 0; // expirado: sem acesso
    }
  }, [planState.planStatus]);

  // Dias restantes no trial (null se não for trial)
  const diasRestantesTrial = useMemo(() => {
    if (planState.planStatus !== 'teste' || !planState.trialFim) return null;
    const agora = new Date();
    const diff = planState.trialFim.getTime() - agora.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [planState.planStatus, planState.trialFim]);

  // Retrocompatibilidade: planoAtual como string legível
  const planoAtual = useMemo(() => {
    switch (planState.planStatus) {
      case 'essencial': return 'Essencial';
      case 'consultor': return 'Consultor';
      case 'escritorio': return 'Escritório';
      case 'teste': return 'Teste';
      case 'expirado': return null;
    }
  }, [planState.planStatus]);

  const clearSessionKicked = useCallback(() => setSessionKicked(false), []);

  const value = useMemo<AuthContextType>(
    () => ({
      currentUser,
      loading,
      needsEmailVerification,
      planStatus: planState.planStatus,
      isPremium,
      acessoBloqueado,
      trialFim: planState.trialFim,
      proximaRenovacao: planState.proximaRenovacao,
      cancelAtPeriodEnd: planState.cancelAtPeriodEnd,
      cancelAt: planState.cancelAt,
      hasHadSubscription: !!userData?.status && userData?.status === 'pagamento_falhou' || !!planState.cancelAt,
      isModuloBloqueado,
      planLimiteClientes,
      diasRestantesTrial,
      planoAtual,
      sessionKicked,
      clearSessionKicked,
      userData,
    }),
    [currentUser, loading, needsEmailVerification, planState, isPremium, acessoBloqueado,
      isModuloBloqueado, planLimiteClientes, diasRestantesTrial, planoAtual,
      sessionKicked, clearSessionKicked, userData]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-slate-200 rounded-full"></div>
          <div className="w-16 h-16 border-4 border-blue-600 rounded-full border-t-transparent animate-spin absolute top-0 left-0"></div>
        </div>
        <p className="mt-4 text-sm font-bold text-slate-500 animate-pulse">
          Verificando Autenticação e Assinatura...
        </p>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
