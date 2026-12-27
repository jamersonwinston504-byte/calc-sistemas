import React from 'react';
import { Receipt, Contact, BarChart3, FileText, Lock } from 'lucide-react';
import PageHelp from '../components/PageHelp';
import { PainelFiscal } from '../components/PainelFiscal';
import { PainelPessoal } from '../components/PainelPessoal';
import { PainelGestao } from '../components/PainelGestao';
import { ReportsPage } from './ReportsPage';
import { Page, ReportData, SimulationHistoryItem } from '../types';

export type CalculadorasTab =
  | 'calculadoraFiscal'
  | 'calculadoraPessoal'
  | 'gestaoAvancada'
  | 'reports';

interface CalculadorasPageProps {
  activeTab: CalculadorasTab;
  onNavigate: (page: Page, data?: ReportData) => void;
  lockedFiscal: boolean;
  lockedPessoal: boolean;
  lockedGestao: boolean;
  onBloqueado: () => void;
  history: SimulationHistoryItem[];
  setHistory: React.Dispatch<React.SetStateAction<SimulationHistoryItem[]>>;
  onEditReport: (report: SimulationHistoryItem) => void;
  onViewReport: (report: SimulationHistoryItem) => void;
}

export default function CalculadorasPage({
  activeTab,
  onNavigate,
  lockedFiscal,
  lockedPessoal,
  lockedGestao,
  onBloqueado,
  history,
  setHistory,
  onEditReport,
  onViewReport,
}: CalculadorasPageProps) {
  const tabs: {
    id: CalculadorasTab;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
    locked?: boolean;
  }[] = [
    { id: 'calculadoraFiscal', label: 'Fiscais', icon: Receipt, locked: lockedFiscal },
    { id: 'calculadoraPessoal', label: 'DP / Pessoal', icon: Contact, locked: lockedPessoal },
    { id: 'gestaoAvancada', label: 'Gestão', icon: BarChart3, locked: lockedGestao },
    { id: 'reports', label: 'Relatórios', icon: FileText, locked: false },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Cabeçalho unificado de Calculadoras */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">
              Calculadoras
            </h1>
            <PageHelp
              title="Calculadoras e Relatórios"
              description="Acesse todos os simuladores tributários, trabalhistas e gerenciais do escritório, além do histórico de relatórios salvos."
              items={[
                'Fiscais: Simples Nacional, Lucro Presumido, Lucro Real, ICMS-ST, DIFAL, ISS e Planejamento Anual.',
                'DP / Pessoal: Rescisão, Férias, IRRF, IRPF, FGTS, Salário Líquido, Custo e Provisões.',
                'Gestão: DRE Gerencial, Markup, Ponto de Equilíbrio, Liquidez, Capital de Giro e Ciclo Financeiro.',
                'Relatórios: consulte, edite, imprima ou exporte memórias de cálculo salvas.',
              ]}
            />
          </div>
          <p className="text-[var(--m3-on-surface-variant)] text-[13px] mt-0.5">
            Simuladores fiscais, trabalhistas, gerenciais e central de relatórios em um único lugar.
          </p>
        </div>

        {/* Abas em pílula Material Design 3 */}
        <div
          role="tablist"
          aria-label="Categorias de Calculadoras"
          className="inline-flex items-center gap-1 rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)] self-start lg:self-auto overflow-x-auto max-w-full"
        >
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onNavigate(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                    : 'text-[var(--m3-on-surface-variant)] hover:bg-[#F0F4F9] hover:text-[var(--m3-on-surface)] font-medium'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
                {tab.locked && <Lock size={12} className="opacity-60" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Conteúdo da aba ativa */}
      <div>
        {activeTab === 'calculadoraFiscal' && (
          <PainelFiscal
            onNavigate={(page) => onNavigate(page as Page)}
            locked={lockedFiscal}
            onBloqueado={onBloqueado}
            embedded
          />
        )}
        {activeTab === 'calculadoraPessoal' && (
          <PainelPessoal
            onNavigate={(page) => onNavigate(page as Page)}
            locked={lockedPessoal}
            onBloqueado={onBloqueado}
            embedded
          />
        )}
        {activeTab === 'gestaoAvancada' && (
          <PainelGestao
            onNavigate={(page) => onNavigate(page as Page)}
            locked={lockedGestao}
            onBloqueado={onBloqueado}
            embedded
          />
        )}
        {activeTab === 'reports' && (
          <ReportsPage
            onNavigate={onNavigate}
            history={history}
            setHistory={setHistory}
            onEdit={onEditReport}
            onView={onViewReport}
            embedded
          />
        )}
      </div>
    </div>
  );
}
