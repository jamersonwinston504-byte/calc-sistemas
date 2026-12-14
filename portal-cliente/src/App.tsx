import { lazy, Suspense, useState } from 'react';
import { useAuth } from './contexts/AuthContext';
import { auth } from './services/firebase';
import type { PageName } from './types';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Historico = lazy(() => import('./pages/Historico'));
const MeuContador = lazy(() => import('./pages/MeuContador'));

function PageLoading() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-rose-200 rounded-xl p-8 text-center max-w-sm space-y-3">
          <p className="text-sm font-bold text-rose-700">Acesso não autorizado</p>
          <p className="text-xs text-slate-500">
            Este e-mail não tem acesso a nenhum portal. Contate seu contador.
          </p>
          <button
            onClick={() => auth.signOut()}
            className="text-xs text-blue-600 hover:underline font-semibold"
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
