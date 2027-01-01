import React, { useState, useEffect } from 'react';
import {
  BarChart3, Settings, HelpCircle, LogOut, Package,
  ChevronLeft, LayoutDashboard, Calculator, FileText,
  User, Shield, DollarSign, CheckSquare, Layers,
  Menu, X, Bell, Globe, ArrowRight, Smartphone, BookOpen, Clock, Zap, Sparkles, Lock,
  Palette, Check, CreditCard, Receipt, Building2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Services & Context
import { db, auth } from './services/firebase';
import { useAuth } from './contexts/AuthContext';
import { collection, addDoc, serverTimestamp, doc, updateDoc } from 'firebase/firestore';

// Types
import { Page, ReportData, OfficeData, AppThemeId } from './types';

// Pages (Modularizadas)
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Financeiro from './pages/Financeiro';
import ObrigacoesPage from './pages/Obrigacoes';
import Processos from './pages/Processos';
import ClientesPage from './pages/Clientes';
import EscritorioPage from './pages/Escritorio';
import CalculadorasPage from './pages/Calculadoras';
import PricingPage from './pages/PricingPage';
import MySubscriptionPage from './pages/MySubscriptionPage';
import PoliticaDePrivacidade from './pages/PoliticaDePrivacidade';
import AcompanhamentoPublico from './pages/AcompanhamentoPublico';
import PortalCliente from './pages/PortalCliente';
import CentralAjuda from './pages/CentralAjuda';
import BaseJuridica from './pages/BaseJuridica';
import GuiasManuais from './pages/GuiasManuais';
import MonitorFiscal from './pages/MonitorFiscal';
import SolicitacoesDocumentos from './pages/SolicitacoesDocumentos';
import TarefasEscritorio from './pages/TarefasEscritorio';
import AuditoriaIcmsStAlagoas from './pages/AuditoriaIcmsStAlagoas';

// Components
import { Sidebar } from './components/Sidebar';
import ReportView from './components/ReportView';
import GenericCalculator from './components/GenericCalculator';
import AppPrivacyPolicy from './components/AppPrivacyPolicy';
import AppTermsOfUse from './components/AppTermsOfUse';
import NotificationCenter from './components/NotificationCenter';
import { FerramentasPdf } from './components/FerramentasPdf';
import GlobalSearchBar from './components/GlobalSearchBar';

const PAGE_TITLES: Record<string, string> = {
  dashboard: 'Painel de controle',
  'central-trabalho': 'Central de Trabalho',
  'monitor-fiscal': 'Monitor Fiscal',
  'auditoria-icms-st-al': 'Auditoria Tributária de Entradas - Alagoas',
  financeiro: 'Movimentação financeira',
  obrigacoes: 'Cronograma de obrigações',
  processos: 'Gestão de processos',
  'tarefas-escritorio': 'Tarefas do escritório',
  'solicitacoes-documentos': 'Solicitações de documentos',
  clientes: 'Base de clientes',
  equipe: 'Escritório — Equipe',
  departamentos: 'Escritório — Departamentos',
  reports: 'Calculadoras — Relatórios',
  pricing: 'Planos',
  'minha-assinatura': 'Minha assinatura',
  profile: 'Escritório — Perfil',
  'ferramentas-pdf': 'Utilitários de Escritório',
  'Ferramentas-pdf': 'Utilitários de Escritório',
  'Central-ajuda': 'Ajuda',
  'Privacidade': 'Privacidade',
  'Termos': 'Termos',
  'portal-cliente': 'Portal do cliente',
  'base-juridica': 'Base jurídica',
  'guias-manuais': 'Guias e manuais',
  'calculadoras': 'Calculadoras',
  'calculadoraFiscal': 'Calculadoras — Fiscais',
  'calculadoraPessoal': 'Calculadoras — DP / Pessoal',
  'gestaoAvancada': 'Calculadoras — Gestão',
  'simples-nacional': 'Simples nacional',
  'lucro-presumido': 'Lucro presumido',
  'lucro-real-trimestral': 'Lucro real',
  'icms-st': 'ICMS-ST',
  'iss': 'ISS',
  'irpf': 'IRPF',
  'salario-liquido': 'Salário líquido',
  'rescisao': 'Rescisão',
  'ferias-abono': 'Férias & abono',
  'custo-funcionario': 'Custo de funcionário',
  'hora-trabalhada': 'Hora trabalhada',
  'irrf-mensal': 'IRRF mensal',
  'provisao-mensal': 'Provisão mensal',
  'estabilidade-provisoria': 'Estabilidade provisória',
  'fgts': 'FGTS',
  'dre-gerencial': 'DRE gerencial',
  'markup': 'Markup / precificação',
  'break-even': 'Ponto de equilíbrio',
  'depreciacao': 'Depreciação',
  'ciclo-financeiro': 'Ciclo financeiro',
  'report': 'Memória de cálculo',
};

import { Toaster } from 'react-hot-toast';

const APP_THEMES: { id: AppThemeId; label: string; color: string }[] = [
  { id: 'blue', label: 'Azul Google', color: '#0B57D0' },
  { id: 'red', label: 'Vermelho', color: '#B3261E' },
  { id: 'purple', label: 'Roxo', color: '#6750A4' },
  { id: 'green', label: 'Verde', color: '#146C2E' },
  { id: 'pink', label: 'Rosa', color: '#AD1457' },
  { id: 'orange', label: 'Laranja', color: '#C2410C' },
  { id: 'gray', label: 'Grafite', color: '#3C4043' },
];

const APP_THEME_IDS = new Set<AppThemeId>(APP_THEMES.map(theme => theme.id));
const THEME_STORAGE_KEY = 'calc_app_theme';

function isAppThemeId(value: unknown): value is AppThemeId {
  return typeof value === 'string' && APP_THEME_IDS.has(value as AppThemeId);
}

export default function App() {
  const { currentUser, userData, planStatus, isPremium, diasRestantesTrial, isModuloBloqueado, loading: authLoading } = useAuth();
  const [currentPage, setCurrentPage] = useState<Page>('dashboard');
  const [lastPage, setLastPage] = useState<Page | null>(null);
  const [reportData, setReportData] = useState<any>(null);
  const [officeData, setOfficeData] = useState<OfficeData | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [isScrolled, setIsScrolled] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [obrigacoes, setObrigacoes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [appTheme, setAppTheme] = useState<AppThemeId>(() => {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    return isAppThemeId(savedTheme) ? savedTheme : 'blue';
  });

  // Estados para ProfilePage
  const [userPhoto, setUserPhoto] = useState<string | null>(null);
  const [officeLogo, setOfficeLogo] = useState<string | null>(null);
  const [personalData, setPersonalData] = useState<any | null>(null);

  useEffect(() => {
    if (userData) {
      setUserPhoto(userData.userPhoto || null);
      setOfficeLogo(userData.officeLogo || null);
      setPersonalData({
        fullName: userData.nome || '',
        email: currentUser?.email || '',
        phone: userData.telefone || '',
        officeName: userData.nomeEscritorio || ''
      });
      setOfficeData(userData.officeData || null);
      if (isAppThemeId(userData.appTheme)) {
        setAppTheme(userData.appTheme);
      }
    }
  }, [userData, currentUser]);

  useEffect(() => {
    document.documentElement.dataset.appTheme = appTheme;
    localStorage.setItem(THEME_STORAGE_KEY, appTheme);
  }, [appTheme]);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const page = params.get('page') as Page;
    if (page && page !== currentPage) {
      setCurrentPage(page);
    }
    const obrigacaoId = params.get('obrigacaoId');
    if (obrigacaoId) {
      setReportData((prev: any) => ({ ...(prev || {}), obrigacaoId }));
    }

    // Check for public tracking link
    if (window.location.pathname.startsWith('/track/')) {
      setCurrentPage('acompanhamento-publico');
    }
  }, []);

  const handleNavigate = (page: Page, data?: any) => {
    setLastPage(currentPage);
    setCurrentPage(page);
    setAccountMenuOpen(false);
    if (data) setReportData(data);
    else setReportData(null);

    // Fecha sidebar no mobile ao navegar
    if (window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }

    // Update URL without reload
    const url = new URL(window.location.origin);
    url.searchParams.set('page', page);
    window.history.pushState({}, '', url);
  };

  const handleThemeChange = async (themeId: AppThemeId) => {
    setAppTheme(themeId);
    if (!currentUser) return;

    try {
      await updateDoc(doc(db, 'usuarios', currentUser.uid), {
        appTheme: themeId,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Erro ao salvar tema do sistema:', error);
    }
  };

  const logSimulation = async (data: any) => {
    if (!currentUser) return;
    try {
      const officeId = userData?.officeId || currentUser.uid;
      const { calculatorId, result, inputData, detalhesCalculo, client, type, module, value, action } = data;

      await addDoc(collection(db, 'simulacoes'), {
        userId: officeId,
        uid: currentUser.uid,
        calculatorId: calculatorId || 'desconhecido',
        inputData: inputData || {},
        result: result || {},
        detalhesCalculo: detalhesCalculo || result || {},
        cliente: client || 'Simulação Avulsa',
        tipoCalculo: type || 'Calculadora',
        modulo: module || 'fiscal',
        resultados: { total: value || 0 },
        action: action || 'Simulação Salva',
        timestamp: serverTimestamp(),
        data: serverTimestamp(), // Compatibilidade
      });
    } catch (e) {
      console.error('Error logging simulation:', e);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin size-10 border-4 border-blue-600 border-t-transparent rounded-full shadow-lg" />
          <p className="text-slate-500 font-medium animate-pulse">Carregando Sistema Calc...</p>
        </div>
      </div>
    );
  }

  // Handle Public Tracking Routes
  if (currentPage === 'acompanhamento-publico') {
    return <AcompanhamentoPublico />;
  }

  // Handle Auth
  if (!currentUser) {
    return <Login onLogin={() => handleNavigate('dashboard')} />;
  }

  const renderPage = () => {
    // Verificações de Bloqueio (RBAC)
    if (isModuloBloqueado(currentPage)) {
      const moduleName = PAGE_TITLES[currentPage] || currentPage;
      return (
        <div className="flex flex-col items-center justify-center min-h-[70vh] px-4 animate-in fade-in zoom-in duration-300">
          <div className="bg-white p-8 sm:p-12 rounded-[2rem] border border-slate-200 shadow-2xl shadow-blue-900/5 max-w-lg w-full text-center relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 via-blue-600 to-indigo-600"></div>
            
            <div className="size-24 bg-blue-50 rounded-3xl flex items-center justify-center text-blue-600 mx-auto mb-8 rotate-3 shadow-inner">
              <Lock size={40} strokeWidth={2.5} />
            </div>

            <h2 className="text-2xl font-black text-slate-800 mb-3 tracking-tight">Upgrade Necessário</h2>
            
            <p className="text-slate-500 text-sm leading-relaxed mb-10">
              O módulo <span className="font-bold text-slate-900 border-b-4 border-blue-200">"{moduleName}"</span> é um recurso exclusivo dos planos premium. 
              Suba de nível hoje mesmo e libere todo o potencial do seu escritório.
            </p>

            <div className="grid gap-3">
              <button
                onClick={() => handleNavigate('pricing')}
                className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 hover:-translate-y-1 active:scale-[0.98] flex items-center justify-center gap-2"
              >
                <Zap size={18} fill="white" />
                Explorar Planos e Fazer Upgrade
              </button>
              
              <button
                onClick={() => handleNavigate('dashboard')}
                className="w-full py-4 bg-slate-50 text-slate-500 rounded-2xl font-bold hover:bg-slate-100 transition-all border border-slate-200"
              >
                Voltar ao Início
              </button>
            </div>
            
            <p className="mt-8 text-[10px] font-bold text-slate-400 flex items-center justify-center gap-2">
              <Shield size={12} />
              Ambiente Seguro & Pagamento via Stripe
            </p>
          </div>
        </div>
      );
    }

    const lockedPessoal = isModuloBloqueado('calculadoraPessoal');
    const lockedFiscal = isModuloBloqueado('calculadoraFiscal');
    const lockedGestao = isModuloBloqueado('gestaoAvancada');

    switch (currentPage) {
      case 'report':
        if (!reportData) {
          setTimeout(() => setCurrentPage('reports'), 0);
          return null;
        }
        return (
          <ReportView
            data={reportData}
            onNavigate={handleNavigate}
            onBack={() => {
              setReportData(null);
              setCurrentPage(lastPage || 'reports');
            }}
            officeLogo={!isModuloBloqueado('branding') ? officeLogo : null}
            officeData={!isModuloBloqueado('branding') ? officeData : null}
            officeId={userData?.officeId || currentUser.uid}
          />
        );

      case 'dashboard':
      case 'central-trabalho':
        return (
          <Dashboard
            onNavigate={handleNavigate}
            onEdit={(report) => handleNavigate(report.calculatorId as Page, report.inputData)}
            lockedPessoal={lockedPessoal}
            lockedFiscal={lockedFiscal}
            lockedGestao={lockedGestao}
            onBloqueado={() => handleNavigate('pricing')}
            statistics={history}
            obrigacoes={obrigacoes}
            loading={loading}
            initialTab={currentPage === 'central-trabalho' ? 'central_trabalho' : 'visao_geral'}
          />
        );

      case 'monitor-fiscal':
        return <MonitorFiscal />;

      case 'auditoria-icms-st-al':
        return <AuditoriaIcmsStAlagoas />;

      case 'reports':
      case 'calculadoraFiscal':
      case 'calculadoraPessoal':
      case 'gestaoAvancada':
      case 'calculadoras':
        return (
          <CalculadorasPage
            activeTab={currentPage === 'calculadoras' ? 'calculadoraFiscal' : currentPage}
            onNavigate={handleNavigate}
            lockedFiscal={lockedFiscal}
            lockedPessoal={lockedPessoal}
            lockedGestao={lockedGestao}
            onBloqueado={() => handleNavigate('pricing')}
            history={history}
            setHistory={setHistory}
            onEditReport={(report) => handleNavigate(report.calculatorId as Page, report.inputData)}
            onViewReport={(report) => handleNavigate('report', report.detalhesCalculo)}
          />
        );

      case 'ferramentas-pdf':
        return <FerramentasPdf onNavigate={handleNavigate} />;

      case 'financeiro':
        return <Financeiro onNavigate={handleNavigate} />;

      case 'obrigacoes':
        return (
          <ObrigacoesPage
            onNavigate={handleNavigate}
            initialAction={(reportData as any)?.action}
            initialFilter={(reportData as any)?.filter}
            initialView={(reportData as any)?.view}
            initialObrigacaoId={(reportData as any)?.obrigacaoId}
            initialSelectedObrigacao={(reportData as any)?.selectedObrigacao}
            onClearInitial={() => setReportData(null)}
          />
        );

      case 'processos':
        return (
          <Processos
            onNavigate={handleNavigate}
            initialAction={(reportData as any)?.action}
            initialProcessoId={(reportData as any)?.processoId}
            onClearInitial={() => setReportData(null)}
          />
        );

      case 'tarefas-escritorio':
        return <TarefasEscritorio initialTaskId={(reportData as any)?.tarefaId} />;

      case 'solicitacoes-documentos':
        return <SolicitacoesDocumentos onNavigate={handleNavigate} />;

      case 'clientes':
        return (
          <ClientesPage
            onNavigate={handleNavigate}
            initialAction={(reportData as any)?.action}
            initialClienteId={(reportData as any)?.clienteId}
            onClearInitial={() => setReportData(null)}
          />
        );

      case 'equipe':
      case 'departamentos':
      case 'profile':
        return (
          <EscritorioPage
            activeTab={currentPage}
            onNavigate={handleNavigate}
            userPhoto={userPhoto}
            setUserPhoto={setUserPhoto}
            officeLogo={officeLogo}
            setOfficeLogo={setOfficeLogo}
            personalData={personalData}
            setPersonalData={setPersonalData}
            officeData={officeData}
            setOfficeData={setOfficeData}
          />
        );

      case 'pricing':
        return (
          <PricingPage 
            onNavigate={handleNavigate} 
            isTrialActive={planStatus === 'teste'} 
            diasRestantesTrial={diasRestantesTrial} 
            hasActivePlan={isPremium} 
            planStatus={planStatus} 
          />
        );

      case 'minha-assinatura':
        return <MySubscriptionPage onNavigate={handleNavigate} />;

      case 'portal-cliente':
        return <PortalCliente onNavigate={handleNavigate} officeData={officeData} />;

      case 'central-ajuda':
        return <CentralAjuda onNavigate={handleNavigate} />;

      case 'base-juridica':
        return <BaseJuridica onNavigate={handleNavigate} />;

      case 'guias-manuais':
        return <GuiasManuais onNavigate={handleNavigate} />;

      case 'privacidade':
        return (
          <PoliticaDePrivacidade
            onNavigate={handleNavigate}
            onNavigateBack={() => handleNavigate(lastPage as Page)}
            onLogin={() => handleNavigate('login')}
            onStart={() => handleNavigate('pricing')}
          />
        );

      default:
        // Se for um ID de calculadora, renderiza a GenericCalculator
        return (
          <GenericCalculator
            calculator={{ id: currentPage, title: PAGE_TITLES[currentPage] || 'Calculadora' }}
            onNavigate={handleNavigate}
            officeData={officeData}
            logSimulation={logSimulation}
            initialData={reportData as any}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[var(--m3-surface)] flex font-sans text-[var(--m3-on-surface)] overflow-x-hidden">
      {/* Sidebar Desktop */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        planStatus={planStatus}
        className="no-print"
      />

      {/* Main Content Area */}
      <main className={`flex w-full min-w-0 flex-col transition-all duration-200 md:flex-none print:ml-0 print:w-full ${
        isSidebarOpen
          ? 'md:ml-[240px] md:w-[calc(100%-240px)]'
          : 'md:ml-[72px] md:w-[calc(100%-72px)]'
      }`}>
        {/* Superior Header — Google Workspace M3 */}
        <header className={`sticky top-0 z-30 transition-all duration-150 no-print ${isScrolled ? 'bg-[var(--m3-surface)]/92 backdrop-blur-md border-b border-[var(--m3-outline-variant)]' : 'bg-[var(--m3-surface)]'}`}>
          <div className="mx-auto flex h-16 w-full max-w-[1600px] min-w-0 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="p-2 -ml-2 text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] hover:bg-[var(--m3-surface-container)] rounded-full transition-colors"
                aria-label={isSidebarOpen ? 'Recolher menu' : 'Expandir menu'}
              >
                {isSidebarOpen ? <ChevronLeft size={19} /> : <Menu size={19} />}
              </button>
            </div>

            {/* Barra de Pesquisa Global em Pílula (Google M3) */}
            <GlobalSearchBar
              officeId={userData?.officeId || currentUser.uid}
              onNavigate={handleNavigate}
            />

            <div className="flex items-center gap-2 sm:gap-3">
              {(officeData?.companyName || userData?.officeData?.companyName || userData?.nomeEscritorio) && (
                <button
                  type="button"
                  onClick={() => handleNavigate('profile')}
                  className="hidden xl:inline-flex items-center gap-2 rounded-full bg-white border border-[var(--m3-outline-variant)] px-3.5 py-1.5 text-xs font-medium text-[var(--m3-on-surface)] hover:bg-[var(--m3-surface-low)] transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
                >
                  <Building2 size={14} className="text-[var(--m3-primary)]" />
                  <span className="max-w-[160px] truncate">
                    {officeData?.companyName || userData?.officeData?.companyName || userData?.nomeEscritorio}
                  </span>
                </button>
              )}

              <NotificationCenter onNavigate={handleNavigate} />

              <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen(open => !open)}
                className="flex items-center gap-2.5 py-1 pl-1 pr-2.5 hover:bg-[var(--m3-surface-container)]/75 rounded-full transition-colors group"
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
              >
                <div className="size-9 rounded-full bg-[var(--m3-primary)] flex items-center justify-center text-white text-xs font-bold shadow-[0_1px_2px_rgba(15,23,42,0.12)]">
                  {(userData?.nome || currentUser.displayName || currentUser.email || 'U')
                    .split(' ')
                    .slice(0, 2)
                    .map((p: string) => p.charAt(0).toUpperCase())
                    .join('')}
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-[12.5px] font-semibold text-[var(--m3-on-surface)] leading-tight">
                    {userData?.nome || currentUser.displayName || currentUser.email?.split('@')[0]}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 leading-tight capitalize">
                    {planStatus === 'expirado' ? (
                      <span className="text-[var(--m3-error)] font-semibold">Expirado</span>
                    ) : (
                      `Plano ${planStatus === 'teste' ? 'Teste' : (planStatus || 'Escritório')}`
                    )}
                  </p>
                </div>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-[var(--m3-outline-variant)] bg-white shadow-xl sm:w-[310px]">
                  <div className="flex items-start gap-3 border-b border-[var(--m3-outline-variant)]/70 px-4 py-4">
                    <div className="size-11 rounded-full bg-[var(--m3-surface-low)] flex items-center justify-center text-slate-500 overflow-hidden border border-[var(--m3-outline-variant)]">
                      {userPhoto ? (
                        <img src={userPhoto} alt="Perfil" className="h-full w-full object-cover" />
                      ) : (
                        <User size={22} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold leading-tight text-[var(--m3-on-surface)]">
                        {userData?.nome || currentUser.displayName || currentUser.email?.split('@')[0] || 'Usuário'}
                      </p>
                      <p className="mt-1 truncate text-xs font-normal text-slate-500">
                        {currentUser.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAccountMenuOpen(false)}
                      className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-[var(--m3-surface-low)] hover:text-slate-700"
                      aria-label="Fechar menu"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="border-b border-slate-100 py-2">
                    <button
                      onClick={() => handleNavigate('profile')}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Settings size={16} className="text-slate-400" />
                      Configurações do Escritório
                    </button>
                    <button
                      onClick={() => handleNavigate('minha-assinatura')}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Receipt size={16} className="text-slate-400" />
                      Minha Assinatura
                    </button>
                    <button
                      onClick={() => handleNavigate('pricing')}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <CreditCard size={16} className="text-slate-400" />
                      Planos
                    </button>
                  </div>

                  <div className="border-b border-slate-100 py-2">
                    <button
                      onClick={() => handleNavigate('central-ajuda')}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <HelpCircle size={16} className="text-slate-400" />
                      Central de Ajuda
                    </button>
                    <button
                      onClick={() => handleNavigate('base-juridica')}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <FileText size={16} className="text-slate-400" />
                      Base Jurídica
                    </button>
                    <button
                      onClick={() => handleNavigate('guias-manuais')}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <BookOpen size={16} className="text-slate-400" />
                      Guias e Manuais
                    </button>
                  </div>

                  <div className="border-b border-slate-100 py-2">
                    <div className="px-4 py-2">
                      <div className="mb-2.5 flex items-center gap-3 text-xs font-semibold text-slate-600">
                        <Palette size={16} className="text-slate-400" />
                        Temas
                      </div>
                      <div className="flex items-center gap-3 pl-7">
                        {APP_THEMES.map(theme => {
                          const isSelected = appTheme === theme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => handleThemeChange(theme.id)}
                              className={`size-6 rounded-full border transition-all ${isSelected ? 'border-white ring-2 ring-blue-600 ring-offset-2' : 'border-transparent hover:scale-110'}`}
                              style={{ backgroundColor: theme.color }}
                              aria-label={`Usar tema ${theme.label}`}
                              title={theme.label}
                            >
                              {isSelected && <Check size={13} className="m-auto text-white drop-shadow-sm" strokeWidth={3} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="py-2">
                    <button
                      onClick={() => auth.signOut()}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-xs font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <LogOut size={17} />
                      Fazer logoff
                    </button>
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
        </header>

        {/* Trial Notice Banner - Compact Style */}
        {planStatus === 'teste' && diasRestantesTrial !== null && (
          <div className="bg-white border-b border-blue-100/30 px-6 py-2 flex items-center justify-between shadow-[0_1px_2px_rgba(0,0,0,0.01)] no-print">
            <div className="flex items-center gap-3">
              <div className="size-7 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <Sparkles size={14} />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-bold uppercase tracking-widest text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">Plano Teste</span>
                <p className="text-[11px] font-medium text-slate-500">
                  Você tem <span className="text-blue-600 font-semibold">{diasRestantesTrial} {diasRestantesTrial === 1 ? 'dia' : 'dias'}</span> de acesso restante.
                </p>
              </div>
            </div>
            <button
              onClick={() => handleNavigate('pricing')}
              className="px-3 py-1.5 bg-blue-600 text-white text-[9px] font-bold rounded-lg hover:bg-blue-700 transition-all shadow-sm active:scale-95 flex items-center gap-2"
            >
              Fazer Upgrade <ArrowRight size={12} />
            </button>
          </div>
        )}

        {/* Expiration Banner */}
        {planStatus === 'expirado' && (
          <div className="bg-white border-b border-rose-100 px-6 py-2 flex items-center justify-between shadow-sm no-print">
            <div className="flex items-center gap-3">
              <div className="size-7 rounded-full bg-rose-50 flex items-center justify-center text-rose-600">
                <X size={14} />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-bold uppercase tracking-widest text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">Plano Expirado</span>
                <p className="text-[11px] font-medium text-slate-500">
                  Sua assinatura expirou. Renove seu plano para continuar acessando todos os recursos.
                </p>
              </div>
            </div>
            <button
              onClick={() => handleNavigate('pricing')}
              className="px-3 py-1.5 bg-rose-600 text-white text-[9px] font-bold rounded-lg hover:bg-rose-700 transition-all shadow-sm active:scale-95 flex items-center gap-2"
            >
              Renovar Agora <Zap size={12} />
            </button>
          </div>
        )}

        {/* Page Content */}
        <div className="mx-auto w-full max-w-[1600px] min-w-0 flex-1 overflow-x-hidden p-4 print:block print:w-full print:max-w-none print:p-0 sm:p-5 lg:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </div>

      </main>
      <Toaster position="top-right" />
    </div>
  );
}
