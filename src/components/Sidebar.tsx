import React, { useState } from 'react';
import { 
  LayoutGrid, CheckSquare, Layers, Calculator, Zap, ShieldCheck,
  Users, CreditCard, HelpCircle, User, LogOut,
  Receipt, Contact, BarChart3, FileText, DollarSign,
  ChevronDown, ChevronRight, BookOpen, Lock, FileUp, ClipboardList, CalendarRange, ScanSearch
} from 'lucide-react';
import { Page } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../services/firebase';

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  planStatus: string;
  className?: string;
}

interface MenuItem {
  id: string;
  label: string;
  icon: any;
  children?: { id: string; label: string; icon: any }[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  isSidebarOpen,
  setIsSidebarOpen,
  className
}) => {
  const { userData, isModuloBloqueado } = useAuth();

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'work-group': true,
    'audit-group': true,
    'calculators-group': true,
    'utilities-group': false,
    'registration-group': false,
    'subscription-group': true
  });

  const toggleSection = (id: string) => {
    if (!isSidebarOpen) {
      setIsSidebarOpen(true);
      setExpandedSections(prev => ({ ...prev, [id]: true }));
      return;
    }
    setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const fiscalCalculators = [
    'icms-st', 'icms-antecipado', 'difal', 'simples-nacional', 'simples-vs-presumido', 
    'iss', 'icms-normal-al', 'lucro-real-trimestral', 'lucro-presumido', 'planejamento-anual'
  ];

  const pessoalCalculators = [
    'rescisao', 'irpf', 'irrf-mensal', 'provisao-mensal', 'custo-funcionario', 
    'fgts', 'ferias-abono', 'salario-liquido', 'estabilidade-provisoria', 'hora-trabalhada'
  ];

  const gestaoCalculators = [
    'dre-gerencial', 'break-even', 'markup', 'liquidez-corrente', 'liquidez-seca', 
    'liquidez-geral', 'liquidez-imediata', 'depreciacao', 'capital-giro', 'ciclo-financeiro', 'custo-capital'
  ];
  
  // Dados do Escritório - Restringe a logo se o módulo 'branding' estiver bloqueado
  const isBrandingBlocked = isModuloBloqueado('branding');
  const officeLogo = !isBrandingBlocked ? userData?.officeLogo : null;
  const officeName = userData?.officeData?.companyName || userData?.nomeEscritorio || 'Calc.';
  const officeLabel = userData?.officeData?.companyName ? 'Escritório ativo' : 'Portal do contador';

  const menuItems: MenuItem[] = [
    { id: 'dashboard', label: 'Painel', icon: LayoutGrid },
    {
      id: 'work-group',
      label: 'Central de Trabalho',
      icon: CalendarRange,
      children: [
        { id: 'central-trabalho', label: 'Visão geral', icon: CalendarRange },
        { id: 'obrigacoes', label: 'Obrigações', icon: CheckSquare },
        { id: 'processos', label: 'Processos', icon: Layers },
        { id: 'tarefas-escritorio', label: 'Tarefas', icon: ClipboardList },
      ],
    },
    { id: 'monitor-fiscal', label: 'Monitor Fiscal', icon: ShieldCheck },
    {
      id: 'audit-group',
      label: 'Auditoria',
      icon: ScanSearch,
      children: [
        { id: 'auditoria-icms-st-al', label: 'Entradas - Alagoas', icon: Receipt },
      ],
    },
    { id: 'solicitacoes-documentos', label: 'Solicitações', icon: FileUp },
    { 
      id: 'calculators-group', 
      label: 'Calculadoras', 
      icon: Calculator,
      children: [
        { id: 'calculadoraFiscal', label: 'Fiscais', icon: Receipt },
        { id: 'calculadoraPessoal', label: 'DP / Pessoal', icon: Contact },
        { id: 'gestaoAvancada', label: 'Gestão / Contábil', icon: BarChart3 },
        { id: 'reports', label: 'Relatórios', icon: FileText },
      ]
    },
    { id: 'financeiro', label: 'Financeiro', icon: DollarSign },
    { 
      id: 'utilities-group', 
      label: 'Utilidades', 
      icon: Zap,
      children: [
        { id: 'ferramentas-pdf', label: 'Utilitários de Escritório', icon: FileText },
      ]
    },
    { 
      id: 'registration-group', 
      label: 'Cadastros', 
      icon: Users,
      children: [
        { id: 'profile', label: 'Perfil Escritório', icon: User },
        { id: 'clientes', label: 'Clientes', icon: Users },
        { id: 'equipe', label: 'Equipe', icon: Users },
        { id: 'departamentos', label: 'Departamentos', icon: Users },
      ]
    },
  ];

  const bottomMenuItems: MenuItem[] = [
    {
      id: 'subscription-group',
      label: 'Assinatura',
      icon: CreditCard,
      children: [
        { id: 'pricing', label: 'Planos', icon: CreditCard },
        { id: 'minha-assinatura', label: 'Minha Assinatura', icon: Receipt },
      ]
    },
    { 
      id: 'suporte', 
      label: 'Suporte', 
      icon: HelpCircle,
      children: [
        { id: 'central-ajuda', label: 'Central de ajuda', icon: HelpCircle },
        { id: 'base-juridica', label: 'Base jurídica', icon: FileText },
        { id: 'guias-manuais', label: 'Guias e manuais', icon: BookOpen },
      ]
    },
  ];

  const renderMenuItem = (item: MenuItem, isChild = false) => {
    const isExpanded = expandedSections[item.id];
    const hasChildren = item.children && item.children.length > 0;
    const isChildActive = hasChildren && item.children?.some(child => 
      currentPage === child.id || 
      (child.id === 'calculadoraFiscal' && fiscalCalculators.includes(currentPage)) ||
      (child.id === 'calculadoraPessoal' && pessoalCalculators.includes(currentPage)) ||
      (child.id === 'gestaoAvancada' && gestaoCalculators.includes(currentPage)) ||
      (child.id === 'clientes' && ['equipe', 'departamentos'].includes(currentPage))
    );
    const isActive = currentPage === item.id || isChildActive;
    const isBlocked = !hasChildren && isModuloBloqueado(item.id);
    const Icon = item.icon;

    return (
      <div key={item.id} className="flex flex-col">
        <button
          onClick={() => {
            if (isBlocked) {
              onNavigate('pricing');
              return;
            }
            hasChildren ? toggleSection(item.id) : onNavigate(item.id as Page);
          }}
          className={`w-full flex items-center rounded-lg transition-all duration-200 group relative
            ${!isSidebarOpen ? 'justify-center p-2.5' : `gap-2.5 px-3 py-2.5 ${isChild ? 'pl-8' : ''}`}
            ${isActive && !hasChildren
              ? 'bg-blue-600 text-white shadow-md shadow-blue-200' 
              : isChildActive
                ? 'bg-blue-50 text-blue-700'
                : isBlocked
                  ? 'text-slate-400 cursor-not-allowed opacity-80'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
            }
          `}
        >
          <div className="relative">
            <Icon size={isChild ? 15 : 17} className={isActive ? (hasChildren ? 'text-blue-600' : 'text-white') : isBlocked ? 'text-slate-300' : 'text-slate-400 group-hover:text-slate-600'} />
            {isBlocked && (
              <div className="absolute -top-1 -right-1 size-2.5 bg-amber-500 rounded-full border-2 border-white flex items-center justify-center">
                <Lock size={6} className="text-white" fill="white" />
              </div>
            )}
          </div>
          
          {isSidebarOpen && (
            <div className="flex-1 flex items-center justify-between overflow-hidden">
              <span className={`text-xs font-bold truncate ${isActive ? 'text-blue-700' : isBlocked ? 'text-slate-400 italic' : ''} ${isActive && !hasChildren ? 'text-white' : ''}`}>
                {item.label}
              </span>
              {isBlocked && (
                <Lock size={12} className="text-amber-500 ml-2 shrink-0" />
              )}
              {hasChildren && !isBlocked && (
                isExpanded ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />
              )}
            </div>
          )}

          {!isSidebarOpen && (
            <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-slate-900 text-white text-[9px] font-bold rounded-md opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 shadow-xl">
              {item.label}
            </div>
          )}
        </button>

        {isSidebarOpen && hasChildren && isExpanded && (
          <div className="mt-1 space-y-0.5">
            {item.children?.map(child => renderMenuItem({ ...child, icon: child.icon }, true))}
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <>
      <div className={`h-20 flex items-center mb-1 shrink-0 ${!isSidebarOpen ? 'justify-center w-[68px]' : 'px-5'}`}>
        <div className={`flex items-center ${isSidebarOpen ? 'gap-2.5' : 'justify-center'} overflow-hidden`}>
          <div className="size-11 rounded-none flex items-center justify-center shrink-0 overflow-hidden">
            {officeLogo ? (
              <img src={officeLogo} alt="Logo Escritório" className="max-w-full max-h-full object-contain" />
            ) : (
              <img src="/logo.svg" alt="Logo Calc" className="max-w-full max-h-full object-contain" />
            )}
          </div>
          {isSidebarOpen && (
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] font-bold text-slate-800 leading-tight truncate">
                {officeName}
              </span>
              <span className="text-[8px] font-semibold text-slate-400 tracking-tight whitespace-nowrap">
                {officeLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 space-y-0.5 custom-scrollbar">
        {menuItems.map(item => renderMenuItem(item))}
      </div>

      <div className="px-2.5 py-2 border-t border-slate-100 space-y-0.5">
        {bottomMenuItems.map(item => renderMenuItem(item))}
      </div>

      <div className={`p-2.5 border-t border-slate-100 ${!isSidebarOpen ? 'w-[68px] flex justify-center' : ''}`}>
        <button
          onClick={() => auth.signOut()}
          className={`w-full flex items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-all duration-200
            ${!isSidebarOpen ? 'justify-center p-2' : 'gap-2.5 px-3 py-1.5'}
          `}
        >
          <LogOut size={15} />
          {isSidebarOpen && <span className="text-[11px] font-semibold">Sair</span>}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Sidebar Desktop (md+) */}
      <aside
        className={`fixed left-0 top-0 h-full bg-white border-r border-slate-200 z-40 transition-all duration-300 ${isSidebarOpen ? 'w-[190px]' : 'w-[68px]'} hidden md:flex flex-col ${className || ''}`}
      >
        {sidebarContent}
      </aside>

      {/* Overlay Mobile */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar Mobile Drawer */}
      <aside
        className={`fixed left-0 top-0 h-full bg-white border-r border-slate-200 z-50 flex flex-col md:hidden transition-transform duration-300 w-[220px] ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${className || ''}`}
      >
        {sidebarContent}
      </aside>
    </>
  );
};
