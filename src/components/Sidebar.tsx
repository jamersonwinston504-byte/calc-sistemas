import React, { useState } from 'react';
import {
  LayoutGrid,
  CheckSquare,
  Layers,
  Calculator,
  Zap,
  ShieldCheck,
  Users,
  Building2,
  Briefcase,
  Settings,
  CreditCard,
  HelpCircle,
  LogOut,
  Receipt,
  Contact,
  BarChart3,
  FileText,
  DollarSign,
  ChevronDown,
  ChevronRight,
  BookOpen,
  Lock,
  FileUp,
  ClipboardList,
  CalendarRange,
  ScanSearch,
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

interface MenuSection {
  id: string;
  title: string;
  items: MenuItem[];
}

const FISCAL_CALCULATORS: Page[] = [
  'icms-st',
  'icms-antecipado',
  'difal',
  'simples-nacional',
  'simples-vs-presumido',
  'iss',
  'icms-normal-al',
  'lucro-real-trimestral',
  'lucro-presumido',
  'planejamento-anual',
];

const PESSOAL_CALCULATORS: Page[] = [
  'rescisao',
  'irpf',
  'irrf-mensal',
  'provisao-mensal',
  'custo-funcionario',
  'fgts',
  'ferias-abono',
  'salario-liquido',
  'estabilidade-provisoria',
  'hora-trabalhada',
];

const GESTAO_CALCULATORS: Page[] = [
  'dre-gerencial',
  'break-even',
  'markup',
  'liquidez-corrente',
  'liquidez-seca',
  'liquidez-geral',
  'liquidez-imediata',
  'depreciacao',
  'capital-giro',
  'ciclo-financeiro',
  'custo-capital',
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  isSidebarOpen,
  setIsSidebarOpen,
  className,
}) => {
  const { userData, isModuloBloqueado } = useAuth();

  const isOnCalculatorPage =
    ['calculadoraFiscal', 'calculadoraPessoal', 'gestaoAvancada', 'reports'].includes(currentPage) ||
    FISCAL_CALCULATORS.includes(currentPage) ||
    PESSOAL_CALCULATORS.includes(currentPage) ||
    GESTAO_CALCULATORS.includes(currentPage);

  const isOnSubscriptionPage = ['pricing', 'minha-assinatura'].includes(currentPage);
  const isOnSupportPage = ['central-ajuda', 'base-juridica', 'guias-manuais'].includes(currentPage);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'calculators-group': isOnCalculatorPage,
    'subscription-group': isOnSubscriptionPage,
    suporte: isOnSupportPage,
  });

  const toggleSection = (id: string) => {
    if (!isSidebarOpen) {
      setIsSidebarOpen(true);
      setExpandedSections(prev => ({ ...prev, [id]: true }));
      return;
    }
    setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Dados do Escritório - Restringe a logo se o módulo 'branding' estiver bloqueado
  const isBrandingBlocked = isModuloBloqueado('branding');
  const officeLogo = !isBrandingBlocked ? userData?.officeLogo : null;
  const officeName = userData?.officeData?.companyName || userData?.nomeEscritorio || 'Calc.';
  const officeLabel = userData?.officeData?.companyName ? 'Escritório ativo' : 'Portal do contador';

  const menuSections: MenuSection[] = [
    {
      id: 'operacao',
      title: 'Operação',
      items: [
        { id: 'dashboard', label: 'Painel', icon: LayoutGrid },
        { id: 'central-trabalho', label: 'Central de Trabalho', icon: CalendarRange },
        { id: 'obrigacoes', label: 'Obrigações', icon: CheckSquare },
        { id: 'processos', label: 'Processos', icon: Layers },
        { id: 'tarefas-escritorio', label: 'Tarefas', icon: ClipboardList },
        { id: 'solicitacoes-documentos', label: 'Solicitações', icon: FileUp },
      ],
    },
    {
      id: 'fiscal-calculos',
      title: 'Fiscal & Cálculos',
      items: [
        { id: 'monitor-fiscal', label: 'Monitor Fiscal', icon: ShieldCheck },
        { id: 'auditoria-icms-st-al', label: 'Auditoria — Alagoas', icon: ScanSearch },
        {
          id: 'calculators-group',
          label: 'Calculadoras',
          icon: Calculator,
          children: [
            { id: 'calculadoraFiscal', label: 'Fiscais', icon: Receipt },
            { id: 'calculadoraPessoal', label: 'DP / Pessoal', icon: Contact },
            { id: 'gestaoAvancada', label: 'Gestão / Contábil', icon: BarChart3 },
            { id: 'reports', label: 'Relatórios', icon: FileText },
          ],
        },
        { id: 'ferramentas-pdf', label: 'Utilitários', icon: Zap },
      ],
    },
    {
      id: 'gestao',
      title: 'Gestão',
      items: [
        { id: 'financeiro', label: 'Financeiro', icon: DollarSign },
        { id: 'clientes', label: 'Clientes', icon: Building2 },
        { id: 'equipe', label: 'Equipe', icon: Users },
        { id: 'departamentos', label: 'Departamentos', icon: Briefcase },
        { id: 'profile', label: 'Perfil Escritório', icon: Settings },
      ],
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
      ],
    },
    {
      id: 'suporte',
      label: 'Suporte',
      icon: HelpCircle,
      children: [
        { id: 'central-ajuda', label: 'Central de ajuda', icon: HelpCircle },
        { id: 'base-juridica', label: 'Base jurídica', icon: FileText },
        { id: 'guias-manuais', label: 'Guias e manuais', icon: BookOpen },
      ],
    },
  ];

  const isLeafItemActive = (itemId: string): boolean => {
    if (currentPage === itemId) return true;
    if (itemId === 'calculadoraFiscal' && FISCAL_CALCULATORS.includes(currentPage)) return true;
    if (itemId === 'calculadoraPessoal' && PESSOAL_CALCULATORS.includes(currentPage)) return true;
    if (itemId === 'gestaoAvancada' && GESTAO_CALCULATORS.includes(currentPage)) return true;
    return false;
  };

  const renderMenuItem = (item: MenuItem, isChild = false) => {
    const hasChildren = Boolean(item.children && item.children.length > 0);
    const isChildActive = Boolean(
      hasChildren && item.children?.some(child => isLeafItemActive(child.id)),
    );
    const isExpanded = Boolean(expandedSections[item.id] || isChildActive);
    const isActive = !hasChildren ? isLeafItemActive(item.id) : isChildActive;
    const isBlocked = !hasChildren && isModuloBloqueado(item.id);
    const Icon = item.icon;

    return (
      <div key={item.id} className="flex flex-col">
        <button
          type="button"
          onClick={() => {
            if (isBlocked) {
              onNavigate('pricing');
              return;
            }
            if (hasChildren) {
              toggleSection(item.id);
            } else {
              onNavigate(item.id as Page);
            }
          }}
          className={`w-full flex items-center rounded-md transition-colors duration-150 group relative
            ${!isSidebarOpen ? 'justify-center p-2.5' : `gap-2.5 px-3 py-2 ${isChild ? 'pl-9 py-1.5' : ''}`}
            ${
              isActive && !hasChildren
                ? 'bg-blue-50 text-blue-700 font-semibold'
                : isChildActive
                  ? 'bg-slate-100/80 text-slate-900 font-semibold'
                  : isBlocked
                    ? 'text-slate-400 cursor-not-allowed opacity-80 font-medium'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
            }
          `}
        >
          {/* Indicador lateral sutil para item ativo */}
          {isActive && !hasChildren && isSidebarOpen && (
            <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-blue-600" />
          )}

          <div className="relative shrink-0">
            <Icon
              size={isChild ? 15 : 16}
              strokeWidth={isActive ? 2 : 1.75}
              className={
                isActive && !hasChildren
                  ? 'text-blue-600'
                  : isChildActive
                    ? 'text-slate-700'
                    : isBlocked
                      ? 'text-slate-300'
                      : 'text-slate-400 group-hover:text-slate-600'
              }
            />
            {isBlocked && (
              <div className="absolute -top-1 -right-1 size-2.5 bg-amber-500 rounded-full border-2 border-white flex items-center justify-center">
                <Lock size={6} className="text-white" fill="white" />
              </div>
            )}
          </div>

          {isSidebarOpen && (
            <div className="flex-1 flex items-center justify-between overflow-hidden">
              <span
                className={`truncate ${isChild ? 'text-[12.5px]' : 'text-[13px]'} ${
                  isBlocked ? 'text-slate-400 italic' : ''
                }`}
              >
                {item.label}
              </span>
              {isBlocked && <Lock size={12} className="text-amber-500 ml-2 shrink-0" />}
              {hasChildren &&
                !isBlocked &&
                (isExpanded ? (
                  <ChevronDown size={14} className="text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight size={14} className="text-slate-400 shrink-0" />
                ))}
            </div>
          )}

          {!isSidebarOpen && (
            <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-md opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 shadow-lg">
              {item.label}
            </div>
          )}
        </button>

        {isSidebarOpen && hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {item.children?.map(child => renderMenuItem(child, true))}
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <>
      {/* Cabeçalho do Escritório */}
      <div
        className={`h-16 flex items-center border-b border-slate-200/80 shrink-0 ${
          !isSidebarOpen ? 'justify-center w-[68px]' : 'px-4'
        }`}
      >
        <div
          className={`flex items-center ${
            isSidebarOpen ? 'gap-2.5' : 'justify-center'
          } overflow-hidden`}
        >
          <div className="size-9 rounded-lg flex items-center justify-center shrink-0 overflow-hidden bg-white border border-slate-200/80 p-1">
            {officeLogo ? (
              <img
                src={officeLogo}
                alt="Logo Escritório"
                className="max-w-full max-h-full object-contain"
              />
            ) : (
              <img
                src="/logo.svg"
                alt="Logo Calc"
                className="max-w-full max-h-full object-contain"
              />
            )}
          </div>
          {isSidebarOpen && (
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold text-slate-900 leading-tight truncate">
                {officeName}
              </span>
              <span className="text-[11px] font-medium text-slate-500 leading-tight truncate mt-0.5">
                {officeLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Navegação em 3 Grupos (Operação, Fiscal & Cálculos, Gestão) */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-5 custom-scrollbar">
        {menuSections.map((section, idx) => (
          <div key={section.id}>
            {isSidebarOpen ? (
              <div className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                {section.title}
              </div>
            ) : (
              idx > 0 && <div className="h-px bg-slate-200/80 mx-1.5 mb-2.5" />
            )}
            <div className="space-y-0.5">{section.items.map(item => renderMenuItem(item))}</div>
          </div>
        ))}
      </div>

      {/* Rodapé: Assinatura, Suporte e Sair */}
      <div className="px-3 py-2.5 border-t border-slate-200/80 space-y-0.5">
        {bottomMenuItems.map(item => renderMenuItem(item))}
      </div>

      <div
        className={`p-3 border-t border-slate-200/80 ${
          !isSidebarOpen ? 'w-[68px] flex justify-center' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => auth.signOut()}
          className={`w-full flex items-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors duration-150
            ${!isSidebarOpen ? 'justify-center p-2' : 'gap-2.5 px-3 py-2'}
          `}
        >
          <LogOut size={15} strokeWidth={1.75} />
          {isSidebarOpen && <span className="text-[12.5px] font-medium">Sair</span>}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Sidebar Desktop (md+) */}
      <aside
        className={`fixed left-0 top-0 h-full bg-[#FBFBFB] border-r border-slate-200/90 z-40 transition-all duration-300 ${
          isSidebarOpen ? 'w-[236px]' : 'w-[68px]'
        } hidden md:flex flex-col ${className || ''}`}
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
        className={`fixed left-0 top-0 h-full bg-[#FBFBFB] border-r border-slate-200/90 z-50 flex flex-col md:hidden transition-transform duration-300 w-[252px] ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${className || ''}`}
      >
        {sidebarContent}
      </aside>
    </>
  );
};
