import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Page, ReportData } from '../types';
import EmDesenvolvimento from './EmDesenvolvimento';

// Importações do Módulo Fiscal
import { 
  SimplesNacionalCalculator, 
  LucroPresumidoCalculator, 
  LucroRealTrimestralCalculator,
  ISSCalculator,
  IcmsStCalculator,
  PlanejamentoTributarioCalculator,
  IcmsNormalALCalculator,
  IcmsAntecipadoAlagoasCalculator,
  DifalNaoContribuinteCalculator,
  SimplesVsPresumido
} from '../calculadoras/fiscal';

// Importações do Módulo Pessoal
import {
  SalarioLiquidoCalculator,
  IrrfMensalCalculator,
  RescisaoSimulator,
  EmployeeCostCalculator,
  FeriasAbonoCalculator,
  HoraTrabalhadaCalculator,
  ProvisaoCalculator,
  EstabilidadeProvisoriaCalculator,
  CalculadoraFGTS
} from '../calculadoras/pessoal';

// Importações do Módulo Gestão
import {
  LucratividadeCalculator,
  PricingMarkupCalculator,
  PontoDeEquilibrioCalculator,
  DepreciationCalculator,
  CicloFinanceiroCalculator,
  CustoCapitalCalculator,
  LiquidezCorrenteCalculator,
  LiquidezSecaCalculator,
  LiquidezImediataCalculator,
  LiquidezGeralCalculator,
  CalculadoraCapitalGiro
} from '../calculadoras/gestao';

interface GenericCalculatorProps {
  calculator: {
    id: string;
    title: string;
    name?: string;
  };
  onNavigate: (page: Page, data?: ReportData) => void;
  officeData: any;
  logSimulation: (data: any) => void;
  initialData?: Record<string, any>;
}

export default function GenericCalculator({ 
  calculator, 
  onNavigate, 
  officeData, 
  logSimulation,
  initialData 
}: GenericCalculatorProps) {

  // Mapeamento de IDs (vindos do Painel) para Componentes
  const CALCULATOR_MAP: Record<string, React.ComponentType<any>> = {
    // Fiscal
    'simples-nacional': SimplesNacionalCalculator,
    'lucro-presumido': LucroPresumidoCalculator,
    'lucro-real-trimestral': LucroRealTrimestralCalculator,
    'iss': ISSCalculator,
    'icms-st': IcmsStCalculator,
    'planejamento-anual': PlanejamentoTributarioCalculator,
    'planejamento-tributario': PlanejamentoTributarioCalculator,
    'icms-normal-al': IcmsNormalALCalculator,
    'icms-antecipado': IcmsAntecipadoAlagoasCalculator,
    'difal': DifalNaoContribuinteCalculator,
    'simples-vs-presumido': SimplesVsPresumido,

    // Pessoal
    'salario-liquido': SalarioLiquidoCalculator,
    'irrf-mensal': IrrfMensalCalculator,
    'irpf': IrrfMensalCalculator, // Mapeamento de conveniência
    'rescisao': RescisaoSimulator,
    'custo-funcionario': EmployeeCostCalculator,
    'ferias-abono': FeriasAbonoCalculator,
    'hora-trabalhada': HoraTrabalhadaCalculator,
    'provisao-mensal': ProvisaoCalculator,
    'estabilidade-provisoria': EstabilidadeProvisoriaCalculator,
    'fgts': CalculadoraFGTS,

    // Gestão
    'dre-gerencial': LucratividadeCalculator,
    'markup': PricingMarkupCalculator,
    'break-even': PontoDeEquilibrioCalculator,
    'depreciacao': DepreciationCalculator,
    'ciclo-financeiro': CicloFinanceiroCalculator,
    'custo-capital': CustoCapitalCalculator,
    'liquidez-corrente': LiquidezCorrenteCalculator,
    'liquidez-seca': LiquidezSecaCalculator,
    'liquidez-imediata': LiquidezImediataCalculator,
    'liquidez-geral': LiquidezGeralCalculator,
    'capital-giro': CalculadoraCapitalGiro
  };

  const CalculatorComponent = CALCULATOR_MAP[calculator.id];

  if (!CalculatorComponent) {
    return (
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => onNavigate('dashboard')} 
            className="p-2 hover:bg-slate-200 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-bold">{calculator.title}</h1>
        </div>
        <EmDesenvolvimento titulo={(calculator as any).name || calculator.title} onNavigate={onNavigate} />
      </div>
    );
  }

  // Renderiza a calculadora real com as props necessárias
  return (
    <CalculatorComponent 
      onNavigate={onNavigate}
      officeData={officeData}
      logSimulation={logSimulation}
      initialData={initialData}
    />
  );
}
