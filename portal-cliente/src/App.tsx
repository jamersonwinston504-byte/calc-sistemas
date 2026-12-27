import { lazy, Suspense, useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import { auth } from './services/firebase';
import type { PageName } from './types';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Historico = lazy(() => import('./pages/Historico'));
const MeuContador = lazy(() => import('./pages/MeuContador'));

function PageLoading() {
  return (
    <div className="min-h-screen bg-[var(--m3-surface)] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[var(--m3-primary)] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function getPageFromPath(): PageName {
  const p = window.location.pathname;
  if (p.startsWith('/historico')) return 'historico';
  if (p.startsWith('/meu-contador')) return 'meu-contador';
  return 'dashboard';
}

export default function App() {
  const { currentUser, clienteData, loading } = useAuth();
  const [page, setPage] = useState<PageName>(getPageFromPath);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('calc-portal-theme');
      if (saved) document.documentElement.dataset.appTheme = saved;
    } catch {
      // Ignora indisponibilidade de localStorage
    }
  }, []);

  const navigate = (p: PageName) => {
    setPage(p);
    window.history.replaceState({}, '', p === 'dashboard' ? '/' : `/${p}`);
  };

  if (loading) return <PageLoading />;

  // Não autenticado → login
  if (!currentUser) return <Suspense fallback={<PageLoading />}><Login /></Suspense>;

  // Auth OK mas sem mapeamento portal → acesso inválido
  if (!clienteData) {
    return (
      <div className="min-h-screen bg-[var(--m3-surface)] flex items-center justify-center p-6">
        <div className="m3-card p-8 text-center max-w-sm w-full space-y-4">
          <div className="w-14 h-14 rounded-full bg-[var(--m3-error-container)] text-[var(--m3-error)] flex items-center justify-center mx-auto">
            <AlertCircle size={26} />
          </div>
          <div>
            <p className="text-base font-semibold text-[var(--m3-on-surface)]">Acesso não autorizado</p>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1.5 leading-relaxed">
              Este e-mail não tem acesso a nenhum portal. Contate seu contador.
            </p>
          </div>
          <button
            onClick={() => auth.signOut()}
            className="m3-btn-filled w-full h-10 text-xs"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  // Primeiro acesso → Login.tsx cuida disso automaticamente via useAuth()
  if (clienteData.primeiroAcesso) return <Suspense fallback={<PageLoading />}><Login /></Suspense>;

  // Roteamento principal
  return (
    <Suspense fallback={<PageLoading />}>
      {page === 'historico' && <Historico onNavigate={navigate} />}
      {page === 'meu-contador' && <MeuContador onNavigate={navigate} />}
      {page === 'dashboard' && <Dashboard onNavigate={navigate} />}
    </Suspense>
  );
}
