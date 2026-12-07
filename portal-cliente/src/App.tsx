import { useState } from 'react';
import { useAuth } from './contexts/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Historico from './pages/Historico';
import MeuContador from './pages/MeuContador';
import type { PageName } from './types';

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

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Não autenticado → login
  if (!currentUser) return <Login />;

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
            onClick={() => { import('./services/firebase').then(m => m.auth.signOut()); }}
            className="text-xs text-blue-600 hover:underline font-semibold"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  // Primeiro acesso → Login.tsx cuida disso automaticamente via useAuth()
  if (clienteData.primeiroAcesso) return <Login />;

  // Roteamento principal
  if (page === 'historico') return <Historico onNavigate={navigate} />;
  if (page === 'meu-contador') return <MeuContador onNavigate={navigate} />;
  return <Dashboard onNavigate={navigate} />;
}
