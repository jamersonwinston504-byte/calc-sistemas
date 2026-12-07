// ============================================================
// MÓDULO: GESTÃO - Calculadoras do Módulo Gestão & Contábil
// ============================================================

import { useState, useEffect } from 'react';
import {
 ArrowLeft, ArrowRight, Calculator, Check, Database, Printer,
 CheckCircle2, XCircle, Info, AlertTriangle, ChevronDown, ChevronUp,
 ChevronLeft, ChevronRight, TrendingDown, FileText, Calendar, Filter,
 Trash2, Download, ListFilter, Eye, Trophy, History, PlusCircle
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Page, ReportData, SimulationHistoryItem, Cliente } from '../types';
import { CalculatorActions } from '../components/CalculatorActions';
import { ClienteSelector, BotaoNovoCliente } from '../components/ClienteSelector';
import {
 parseCurrency, formatCurrency, formatNumber, formatPct,
 handleCurrencyInputChange, handleSignedCurrencyInputChange,
 parseSignedCurrency, formatSignedCurrency, maskCNPJ
} from './utils';

// ===========================================================
// CALCULADORA: DRE Gerencial (Lucratividade)
// ===========================================================
export function LucratividadeCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');

 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 O DRE Gerencial é uma ferramenta Premium. Assine o plano Escritório ou Consultor para liberar análises de lucratividade exclusivas e gerar relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }
 const [cnpjEmpresa, setCnpjEmpresa] = useState(initialData?.cnpjEmpresa ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpjEmpresa(c.cnpj);
 }
 };

 const [faturamentoBruto, setFaturamentoBruto] = useState<string>(initialData?.faturamentoBruto ?? '');
 const [devolucoes, setDevolucoes] = useState<string>(initialData?.devolucoes ?? '');
 const [deducoesImpostos, setDeducoesImpostos] = useState<string>(initialData?.deducoesImpostos ?? '');
 const [custosVariaveis, setCustosVariaveis] = useState<string>(initialData?.custosVariaveis ?? '');
 const [despesasFixas, setDespesasFixas] = useState<string>(initialData?.despesasFixas ?? '');
 const [proLabore, setProLabore] = useState<string>(initialData?.proLabore ?? '');
 const [depreciacao, setDepreciacao] = useState<string>(initialData?.depreciacao ?? '');
 const [despFinanceiras, setDespFinanceiras] = useState<string>(initialData?.despFinanceiras ?? '');
 const [provisoes, setProvisoes] = useState<string>(initialData?.provisoes ?? '');
 const [setor, setSetor] = useState(initialData?.setor ?? 'servicos');
 const [resultado, setResultado] = useState<any>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!faturamentoBruto) {
 setResultado(null);
 return;
 }
 const fatBruto = parseCurrency(faturamentoBruto);
 const devol = parseCurrency(devolucoes);
 const deducoes = parseCurrency(deducoesImpostos);
 const custosVar = parseCurrency(custosVariaveis);
 const despFix = parseCurrency(despesasFixas);
 const prolabore = parseCurrency(proLabore);
 const deprec = parseCurrency(depreciacao);
 const despFin = parseCurrency(despFinanceiras);
 const prov = parseCurrency(provisoes);

 const receitaLiquida = fatBruto - devol - deducoes;
 const margemContribuicao = receitaLiquida - custosVar;
 const margemBruta = receitaLiquida > 0 ? (margemContribuicao / receitaLiquida) * 100 : 0;
 const totalDespesas = despFix + prolabore + deprec + despFin + prov;
 // EBITDA = Margem de Contribuição − Despesas Fixas − Pró-labore
 // Provisões, Depreciação e Despesas Financeiras são deduzidas APÓS o EBITDA
 const ebitda = margemContribuicao - despFix - prolabore;
 const margemEbitda = receitaLiquida > 0 ? (ebitda / receitaLiquida) * 100 : 0;
 const lucroLiquido = margemContribuicao - totalDespesas;
 const lucratividade = receitaLiquida > 0 ? (lucroLiquido / receitaLiquida) * 100 : 0;

 const SETOR_LIMIARES: Record<string, { nome: string; excelente: number; bom: number }> = {
 comercio: { nome: 'Comércio', excelente: 8, bom: 3 },
 servicos: { nome: 'Serviços', excelente: 15, bom: 5 },
 industria: { nome: 'Indústria', excelente: 10, bom: 4 },
 tecnologia: { nome: 'Tecnologia/TI', excelente: 20, bom: 8 },
 construcao: { nome: 'Construção Civil', excelente: 8, bom: 3 },
 saude: { nome: 'Saúde', excelente: 12, bom: 5 },
 educacao: { nome: 'Educação', excelente: 15, bom: 6 },
 alimentacao: { nome: 'Alimentação', excelente: 10, bom: 4 },
 };
 const limiar = SETOR_LIMIARES[setor] || SETOR_LIMIARES.servicos;

 let analise = '';
 let status = 'success';
 if (lucratividade > limiar.excelente) {
 analise = `Excelente! O negócio apresenta lucratividade acima da média do setor de ${limiar.nome} (>${limiar.excelente}%). Resultado saudável.`;
 status = 'success';
 } else if (lucratividade >= limiar.bom) {
 analise = `Atenção: Margem apertada para o setor de ${limiar.nome}. Avalie redução de custos fixos ou reajuste de preços para melhorar o caixa.`;
 status = 'warning';
 } else {
 analise = `Alerta Crítico: Lucratividade abaixo do mínimo esperado para ${limiar.nome} (<${limiar.bom}%). Revisão imediata de precificação é necessária.`;
 status = 'danger';
 }

 setResultado({
 fatBruto, devol, deducoes, custosVar, despFix, prolabore, deprec, despFin, prov,
 receitaLiquida,
 margemContribuicao,
 margemBruta,
 ebitda,
 margemEbitda,
 totalDespesas,
 lucroLiquido,
 lucratividade,
 analise,
 status,
 setor
 });
 setIsSaved(false);
 };

 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'Análise de Lucratividade',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'DRE-' + new Date().getFullYear(),
 summary: {
 proventos: resultado.fatBruto,
 descontos: resultado.devol + resultado.deducoes + resultado.custosVar + resultado.totalDespesas,
 saldo: resultado.lucroLiquido,
 },
 items: [],
 summaryCards: [
 { title: 'Lucro Líquido Real', value: resultado.lucroLiquido, subtitle: 'Resultado final do período', colorType: resultado.lucroLiquido > 0 ? 'blue' : 'orange', icon: 'payments' },
 { title: 'Lucratividade', value: resultado.lucratividade, subtitle: 'Margem sobre faturamento', colorType: 'blue', icon: 'trending_up' },
 { title: 'Faturamento Bruto', value: resultado.fatBruto, subtitle: 'Receita Total 100%', colorType: 'neutral', icon: 'receipt_long' },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Estrutura Contábil', 'Valor', 'AV%'],
 tableRows: [
 ['Faturamento Bruto', { valor: resultado.fatBruto, format: 'moeda' }, { valor: (resultado.fatBruto / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Devoluções', { valor: resultado.devol, format: 'moeda' }, { valor: (resultado.devol / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Impostos sobre Venda', { valor: resultado.deducoes, format: 'moeda' }, { valor: (resultado.deducoes / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) Receita Líquida', { valor: resultado.receitaLiquida, format: 'moeda' }, { valor: 100, format: 'percentual' }],
 ['(-) CMV / CSV', { valor: resultado.custosVar, format: 'moeda' }, { valor: (resultado.custosVar / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) Margem de Contribuição', { valor: resultado.margemContribuicao, format: 'moeda' }, { valor: (resultado.margemContribuicao / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Despesas Fixas', { valor: resultado.despFix, format: 'moeda' }, { valor: (resultado.despFix / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Pró-labore', { valor: resultado.prolabore, format: 'moeda' }, { valor: (resultado.prolabore / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) EBITDA / LAJIDA', { valor: resultado.ebitda, format: 'moeda' }, { valor: (resultado.ebitda / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Depreciação', { valor: resultado.deprec, format: 'moeda' }, { valor: (resultado.deprec / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Despesas Financeiras', { valor: resultado.despFin, format: 'moeda' }, { valor: (resultado.despFin / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Provisões (férias/13°)', { valor: resultado.prov, format: 'moeda' }, { valor: (resultado.prov / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) LUCRO LÍQUIDO REAL', { valor: resultado.lucroLiquido, format: 'moeda' }, { valor: (resultado.lucroLiquido / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ],
 notes: 'DRE Gerencial Completa. A lucratividade mede o ganho líquido real após todas as despesas operacionais, financeiras e provisões em relação à receita líquida.'
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Lucratividade (DRE)',
 module: 'gestao',
 value: resultado.lucroLiquido,
 action: 'Simulação Salva',
 calculatorId: 'lucratividade',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpjEmpresa, faturamentoBruto, devolucoes, deducoesImpostos, custosVariaveis, despesasFixas, proLabore, depreciacao, despFinanceiras, provisoes, setor }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'Análise de Lucratividade',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'DRE-' + new Date().getFullYear(),

 summary: {
 proventos: resultado.fatBruto,
 descontos: resultado.deducoes + resultado.custosVar + resultado.despFix,
 saldo: resultado.lucroLiquido,
 },
 items: [],

 summaryCards: [
 {
 title: 'Lucro Líquido',
 value: resultado.lucroLiquido,
 subtitle: 'Resultado final do período',
 colorType: resultado.lucroLiquido > 0 ? 'blue' : 'orange',
 icon: 'payments',
 },
 {
 title: 'Lucratividade',
 value: resultado.lucratividade,
 subtitle: 'Margem sobre faturamento',
 colorType: 'blue',
 icon: 'trending_up',
 },
 {
 title: 'Faturamento Bruto',
 value: resultado.fatBruto,
 subtitle: 'Receita Total 100%',
 colorType: 'neutral',
 icon: 'receipt_long',
 },
 ],

 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Estrutura Contábil', 'Valor', 'AV%'],
 tableRows: [
 ['Faturamento Bruto', { valor: resultado.fatBruto, format: 'moeda' }, { valor: (resultado.fatBruto / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Devoluções', { valor: resultado.devol, format: 'moeda' }, { valor: (resultado.devol / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Impostos sobre Venda', { valor: resultado.deducoes, format: 'moeda' }, { valor: (resultado.deducoes / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) Receita Líquida', { valor: resultado.receitaLiquida, format: 'moeda' }, { valor: 100, format: 'percentual' }],
 ['(-) CMV / CSV', { valor: resultado.custosVar, format: 'moeda' }, { valor: (resultado.custosVar / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) Margem de Contribuição', { valor: resultado.margemContribuicao, format: 'moeda' }, { valor: (resultado.margemContribuicao / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Despesas Fixas', { valor: resultado.despFix, format: 'moeda' }, { valor: (resultado.despFix / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Pró-labore', { valor: resultado.prolabore, format: 'moeda' }, { valor: (resultado.prolabore / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) EBITDA / LAJIDA', { valor: resultado.ebitda, format: 'moeda' }, { valor: (resultado.ebitda / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Depreciação', { valor: resultado.deprec, format: 'moeda' }, { valor: (resultado.deprec / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Despesas Financeiras', { valor: resultado.despFin, format: 'moeda' }, { valor: (resultado.despFin / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(-) Provisões (férias/13°)', { valor: resultado.prov, format: 'moeda' }, { valor: (resultado.prov / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ['(=) LUCRO LÍQUIDO REAL', { valor: resultado.lucroLiquido, format: 'moeda' }, { valor: (resultado.lucroLiquido / (resultado.receitaLiquida || 1)) * 100, format: 'percentual' }],
 ],

 notes: 'Este relatório apresenta uma visão gerencial do resultado da empresa. A lucratividade mede o ganho líquido em relação à receita líquida.'
 };
 onNavigate('report', data);
 };

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO CALCULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">
 DRE Gerencial (Lucratividade)
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">
 Gestão & Contábil
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Visão Gerencial do Resultado Líquido
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: EMPRESA */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Contruções LTDA"
 value={nomeEmpresa}
 onChange={(e) => setNomeEmpresa(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Setor de Atividade</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={setor}
 onChange={(e) => setSetor(e.target.value)}
 >
 <option value="servicos">Serviços</option>
 <option value="comercio">Comércio</option>
 <option value="industria">Indústria</option>
 <option value="tecnologia">Tecnologia / TI</option>
 <option value="construcao">Construção Civil</option>
 <option value="saude">Saúde</option>
 <option value="educacao">Educação</option>
 <option value="alimentacao">Alimentação</option>
 </select>
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: RECEITAS E CUSTOS VARIÁVEIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Faturamento e Custos Variáveis</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Faturamento Bruto</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={faturamentoBruto}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFaturamentoBruto)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Devoluções</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={devolucoes}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDevolucoes)}
 placeholder="Ex: 500,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Impostos sobre Venda</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={deducoesImpostos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDeducoesImpostos)}
 placeholder="Ex: 1.500,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Custos de CMV/CSV</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={custosVariaveis}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setCustosVariaveis)}
 placeholder="Ex: 1.500,00"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: DESPESAS FIXAS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Despesas Operacionais Fixas</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Despesas Fixas (Folha, Aluguel, etc.)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={despesasFixas}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDespesasFixas)}
 placeholder="Ex: 1.500,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Pró-labore</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={proLabore}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setProLabore)}
 placeholder="Ex: 3.000,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Depreciação</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={depreciacao}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDepreciacao)}
 placeholder="Ex: 500,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Despesas Financeiras</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={despFinanceiras}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDespFinanceiras)}
 placeholder="Ex: 800,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Provisões (Férias/13°)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={provisoes}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setProvisoes)}
 placeholder="Ex: 600,00"
 />
 </div>
 </div>
 </section>

 {/* AÇÕES */}
 <CalculatorActions
 canSave={resultado !== null}
 onSave={handleSave}
 isSaved={isSaved}
 canPrint={resultado !== null}
 onPrint={handlePrint}
 />
 </form>
 </div>
 </div>

 {/* DASHBOARD DE RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-900 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold text-blue-600">Valor do Lucro Líquido Final</span>
 </div>
 <h2 className={`text-4xl md:text-5xl font-bold drop-shadow-sm leading-none ${resultado.lucroLiquido < 0 ? 'text-rose-600' : 'text-blue-600'}`}>
 {formatCurrency(resultado.lucroLiquido)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className={`px-6 py-2 rounded-full text-[11px] font-bold border backdrop-blur-md shadow-sm ${resultado.lucroLiquido < 0 ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' : 'bg-blue-500/10 text-blue-600 border-blue-500/20'}`}>
 {resultado.lucratividade.toFixed(2)}% Margem Líquida
 </div>
 <div className="px-6 py-2 bg-slate-100 backdrop-blur-md rounded-full text-[11px] font-bold text-slate-600 border border-slate-200 shadow-sm">
 {resultado.margemBruta.toFixed(2)}% Margem de Contribuição
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 pt-10 border-t border-slate-100">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Receita Líquida
 </p>
 <p className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{formatCurrency(resultado.receitaLiquida)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold italic">Pós deduções</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Margem de Contribuição
 </p>
 <p className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{formatCurrency(resultado.margemContribuicao)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold italic">Pós-custos variáveis</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Ponto de Equilíbrio
 </p>
 <p className="text-xl font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.totalDespesas / ((resultado.margemBruta / 100) || 1))}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold italic">Faturamento Mínimo</p>
 </div>
 </div>

 {/* BOX DE ANÁLISE ESTRATÉGICA */}
 <div className={`p-10 rounded-lg border-2 flex flex-col md:flex-row gap-8 items-start md:items-center ${resultado.status === 'success' ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-400' : resultado.status === 'warning' ? 'bg-amber-500/5 border-amber-500/20 text-amber-400' : 'bg-rose-500/5 border-rose-500/20 text-rose-400'}`}>
 <div className={`size-16 rounded-[22px] flex items-center justify-center shrink-0 ${resultado.status === 'success' ? 'bg-emerald-500/20 text-emerald-400' : resultado.status === 'warning' ? 'bg-amber-500/20 text-amber-400' : 'bg-rose-500/20 text-rose-400'}`}>
 <span className="material-symbols-outlined text-2xl font-bold">analytics</span>
 </div>
 <div className="space-y-2">
 <h4 className={`text-xs font-bold tracking-[0.2em] opacity-60`}>Análise de Performance</h4>
 <p className="text-lg font-medium leading-relaxed italic Normal-case">{resultado.analise}</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-12 backdrop-blur-xl transition-all">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">visibility</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">Faturamento Bruto</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(resultado.fatBruto)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Devoluções</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.devol)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Impostos/Deduções</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.deducoes)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Custos Variáveis</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.custosVar)}</span>
 </div>
 <div className="flex justify-between items-center group pb-3 border-b border-slate-200">
 <span className="text-[10px] font-bold text-slate-400 ">(=) Margem Contribuição</span>
 <span className="text-sm font-bold text-blue-600">{formatCurrency(resultado.margemContribuicao)}</span>
 </div>
 <div className="flex justify-between items-center group pt-3">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Despesas Fixas</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.despFix)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Pró-labore</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.prolabore)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-700 ">(=) EBITDA / LAJIDA</span>
 <span className={`text-sm font-bold ${resultado.ebitda < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{formatCurrency(resultado.ebitda)}</span>
 </div>
 <div className="flex justify-between items-center group pt-3">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Depreciação</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.deprec)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Desp. Financeiras</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.despFin)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">(-) Provisões</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.prov)}</span>
 </div>
 <div className="flex justify-between items-center group border-t border-slate-200 pt-3">
 <span className="text-[10px] font-bold text-slate-700 ">(=) Total Despesas Fixas</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(resultado.totalDespesas)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-700 ">(=) Lucro Líquido</span>
 <span className={`text-sm font-bold ${resultado.lucroLiquido < 0 ? 'text-rose-600' : 'text-blue-600'}`}>{formatCurrency(resultado.lucroLiquido)}</span>
 </div>
 <div className="pt-6">
 <p className="text-[10px] text-blue-300 font-medium leading-relaxed italic ">
 A lucratividade mede o quanto sobra de lucro líquido após o pagamento de todas as despesas em relação à receita líquida.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {resultado === null && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-blue-600">monitoring</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule a Lucratividade<br />(DRE Gerencial e Análise de Performance)
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Markup / Precificação
// ===========================================================
export function PricingMarkupCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [produtoServico, setProdutoServico] = useState<string>(initialData?.produtoServico ?? '');
 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpjEmpresa, setCnpjEmpresa] = useState(initialData?.cnpjEmpresa ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpjEmpresa(c.cnpj);
 }
 };

 const [custoUnitario, setCustoUnitario] = useState<string>(initialData?.custoUnitario ?? '');
 const [impostos, setImpostos] = useState<string>(initialData?.impostos ?? '');
 const [comissoes, setComissoes] = useState<string>(initialData?.comissoes ?? '');
 const [custosFixos, setCustosFixos] = useState<string>(initialData?.custosFixos ?? '');
 const [despesasFinanceiras, setDespesasFinanceiras] = useState<string>(initialData?.despesasFinanceiras ?? '');
 const [margemLucro, setMargemLucro] = useState<string>(initialData?.margemLucro ?? '');
 const [resultado, setResultado] = useState<any>(null);
 const [erro, setErro] = useState<string>('');
 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'Formação de Preço (Markup)',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'PRC-' + new Date().getFullYear(),
 summary: {
 proventos: resultado.precoVenda,
 descontos: resultado.custo + resultado.valorImpostos + resultado.valorComissoes + resultado.valorCustosFixos,
 saldo: resultado.valorLucro,
 },
 items: [],
 summaryCards: [
 {
 title: 'Preço de Venda Sugerido',
 value: resultado.precoVenda,
 subtitle: 'Markup por dentro',
 colorType: 'blue',
 icon: 'sell',
 },
 {
 title: 'Markup Multiplicador',
 value: resultado.markupMultiplicador,
 formatType: 'indice' as const,
 subtitle: `Divisor: ${resultado.markupDivisorVal.toFixed(4)}`,
 colorType: 'neutral',
 icon: 'layers',
 },
 {
 title: 'Lucro Líquido',
 value: resultado.valorLucro,
 subtitle: `${resultado.luc}% sobre o preço de venda`,
 colorType: 'green',
 icon: 'trending_up',
 },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Componente', 'Percentual', 'Valor'],
 tableRows: [
 ['Preço de Venda', { valor: 100, format: 'percentual' }, { valor: resultado.precoVenda, format: 'moeda' }],
 ['(−) Impostos s/ Venda', { valor: resultado.imp, format: 'percentual' }, { valor: resultado.valorImpostos, format: 'moeda' }],
 ['(−) Comissões', { valor: resultado.com, format: 'percentual' }, { valor: resultado.valorComissoes, format: 'moeda' }],
 ['(−) Despesas Administrativas', { valor: resultado.fix, format: 'percentual' }, { valor: resultado.valorCustosFixos, format: 'moeda' }],
 ['(−) Despesas Financeiras', { valor: resultado.fin, format: 'percentual' }, { valor: resultado.valorDespesasFinanceiras, format: 'moeda' }],
 ['(−) Custo do Produto', { valor: resultado.percentualCusto, format: 'percentual' }, { valor: resultado.custo, format: 'moeda' }],
 ['= Lucro Líquido', { valor: resultado.luc, format: 'percentual' }, { valor: resultado.valorLucro, format: 'moeda' }],
 ['Ponto de Equilíbrio (sem margem)', '-', { valor: resultado.pontoEquilibrio, format: 'moeda' }],
 ],
 notes: `Markup Divisor = 1 − (${resultado.totalPercentuais.toFixed(2)}% ÷ 100) = ${resultado.markupDivisorVal.toFixed(4)} | Markup Multiplicador = 1 ÷ ${resultado.markupDivisorVal.toFixed(4)} = ${resultado.markupMultiplicador.toFixed(4)}. O preço foi formado pelo método "por dentro" (markup sobre o preço de venda), garantindo que todos os custos, despesas e margem de lucro estejam cobertos. Ponto de Equilíbrio = Custo ÷ (1 − despesas variáveis sem lucro) = ${formatCurrency(resultado.pontoEquilibrio)}.`
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Formação de Preço (Markup)',
 module: 'gestao',
 value: resultado.precoVenda,
 action: 'Simulação Salva',
 calculatorId: 'pricing-markup',
 detalhesCalculo: detalhes,
 inputData: { produtoServico, nomeEmpresa, cnpjEmpresa, custoUnitario, impostos, comissoes, custosFixos, despesasFinanceiras, margemLucro }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!custoUnitario) {
 setErro('O custo unitário é obrigatório.');
 setResultado(null);
 return;
 }
 setErro('');
 const custo = parseCurrency(custoUnitario);
 const imp = parseFloat(impostos) || 0;
 const com = parseFloat(comissoes) || 0;
 const fix = parseFloat(custosFixos) || 0;
 const fin = parseFloat(despesasFinanceiras) || 0;
 const luc = parseFloat(margemLucro) || 0;
 const totalPercentuais = imp + com + fix + fin + luc;

 if (totalPercentuais >= 100) {
 setErro('A soma dos percentuais não pode ser maior ou igual a 100%. O Markup exige uma margem para o custo.');
 setResultado(null);
 return;
 }

 // Markup Divisor = 1 − (Percentuais / 100)
 const markupDivisorVal = 1 - (totalPercentuais / 100);
 // Markup Multiplicador = 1 ÷ Markup Divisor
 const markupMultiplicador = 1 / markupDivisorVal;
 // Preço de Venda = Custo ÷ Markup Divisor
 const precoVendaBase = custo / markupDivisorVal;

 // Valores monetários embutidos no preço (verificação por dentro)
 const valorImpostos = precoVendaBase * (imp / 100);
 const valorComissoes = precoVendaBase * (com / 100);
 const valorCustosFixos = precoVendaBase * (fix / 100);
 const valorDespesasFinanceiras = precoVendaBase * (fin / 100);
 const valorLucro = precoVendaBase * (luc / 100);
 const percentualCusto = (custo / precoVendaBase) * 100;

 // Ponto de equilíbrio: preço mínimo onde todas as despesas variáveis (exceto lucro) são cobertas
 // Fórmula: custo ÷ (1 − percentuais_sem_lucro / 100)
 const percentuaisSemLucro = imp + com + fix + fin;
 const divisorSemLucro = 1 - (percentuaisSemLucro / 100);
 const pontoEquilibrio = divisorSemLucro > 0 ? custo / divisorSemLucro : precoVendaBase;

 setResultado({
 custo, imp, com, fix, fin, luc,
 precoVenda: precoVendaBase,
 markupDivisorVal,
 markupMultiplicador,
 valorImpostos,
 valorComissoes,
 valorCustosFixos,
 valorDespesasFinanceiras,
 valorLucro,
 percentualCusto,
 totalPercentuais,
 pontoEquilibrio,
 });
 setIsSaved(false);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'Formação de Preço (Markup)',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'PRC-' + new Date().getFullYear(),

 summary: {
 proventos: resultado.precoVenda,
 descontos: resultado.custo + resultado.valorImpostos + resultado.valorComissoes + resultado.valorCustosFixos,
 saldo: resultado.valorLucro,
 },
 items: [],

 summaryCards: [
 {
 title: 'Preço de Venda Sugerido',
 value: resultado.precoVenda,
 subtitle: 'Markup por dentro',
 colorType: 'blue',
 icon: 'sell',
 },
 {
 title: 'Markup Multiplicador',
 value: resultado.markupMultiplicador,
 formatType: 'indice' as const,
 subtitle: `Divisor: ${resultado.markupDivisorVal.toFixed(4)}`,
 colorType: 'neutral',
 icon: 'layers',
 },
 {
 title: 'Lucro Líquido',
 value: resultado.valorLucro,
 subtitle: `${resultado.luc}% sobre o preço de venda`,
 colorType: 'green',
 icon: 'trending_up',
 },
 ],

 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Componente', 'Percentual', 'Valor'],
 tableRows: [
 ['Preço de Venda', { valor: 100, format: 'percentual' }, { valor: resultado.precoVenda, format: 'moeda' }],
 ['(−) Impostos s/ Venda', { valor: resultado.imp, format: 'percentual' }, { valor: resultado.valorImpostos, format: 'moeda' }],
 ['(−) Comissões', { valor: resultado.com, format: 'percentual' }, { valor: resultado.valorComissoes, format: 'moeda' }],
 ['(−) Despesas Administrativas', { valor: resultado.fix, format: 'percentual' }, { valor: resultado.valorCustosFixos, format: 'moeda' }],
 ['(−) Despesas Financeiras', { valor: resultado.fin, format: 'percentual' }, { valor: resultado.valorDespesasFinanceiras, format: 'moeda' }],
 ['(−) Custo do Produto', { valor: resultado.percentualCusto, format: 'percentual' }, { valor: resultado.custo, format: 'moeda' }],
 ['= Lucro Líquido', { valor: resultado.luc, format: 'percentual' }, { valor: resultado.valorLucro, format: 'moeda' }],
 ['Ponto de Equilíbrio (sem margem)', '-', { valor: resultado.pontoEquilibrio, format: 'moeda' }],
 ],

 notes: `Markup Divisor = 1 − (${resultado.totalPercentuais.toFixed(2)}% ÷ 100) = ${resultado.markupDivisorVal.toFixed(4)} | Markup Multiplicador = 1 ÷ ${resultado.markupDivisorVal.toFixed(4)} = ${resultado.markupMultiplicador.toFixed(4)}. O preço foi formado pelo método "por dentro" (markup sobre o preço de venda), garantindo que todos os custos, despesas e margem de lucro estejam cobertos. Ponto de Equilíbrio = Custo ÷ (1 − despesas variáveis sem lucro) = ${formatCurrency(resultado.pontoEquilibrio)}.`
 };
 onNavigate('report', data);
 };

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO CALCULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">
 Formação de Preço (Markup)
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">
 Gestão & Contábil
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Preço de Venda "Por Dentro"
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: IDENTIFICAÇÃO */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Referência (Nome)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: Consultoria, Produto X..."
 value={produtoServico}
 onChange={(e) => setProdutoServico(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Contruções LTDA"
 value={nomeEmpresa}
 onChange={(e) => setNomeEmpresa(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: CUSTO E COMPOSIÇÃO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Base de Custo e Percentuais</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2 mt-4">
 <label className="block text-xs font-medium">Custo Unitário de Aquisição/Produção</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={custoUnitario}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setCustoUnitario)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="grid grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Impostos s/ Venda (%)</label>
 <input type="number"
 step="0.01"
 min="0"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 8,0"
 value={impostos}
 onChange={(e) => setImpostos(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Comissões (%)</label>
 <input type="number"
 step="0.01"
 min="0"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 3,0"
 value={comissoes}
 onChange={(e) => setComissoes(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Despesas Administrativas (%)</label>
 <input type="number"
 step="0.01"
 min="0"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 10,0"
 value={custosFixos}
 onChange={(e) => setCustosFixos(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Despesas Financeiras (%)</label>
 <input type="number"
 step="0.01"
 min="0"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 2,0"
 value={despesasFinanceiras}
 onChange={(e) => setDespesasFinanceiras(e.target.value)}
 />
 </div>
 <div className="space-y-2 col-span-2">
 <label className="block text-xs font-medium">Margem de Lucro Desejada (%)</label>
 <input type="number"
 step="0.01"
 min="0"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 15,0"
 value={margemLucro}
 onChange={(e) => setMargemLucro(e.target.value)}
 />
 </div>
 </div>
 </div>
 </section>

 {erro && (
 <div className="p-6 bg-rose-500/10 border-2 border-rose-500/20 rounded-[20px] flex items-center gap-4 text-rose-500 animate-pulse">
 <span className="material-symbols-outlined font-bold">warning</span>
 <p className="text-xs font-bold leading-relaxed">{erro}</p>
 </div>
 )}

 {/* AÇÕES */}
 <CalculatorActions
 canSave={resultado !== null}
 onSave={handleSave}
 isSaved={isSaved}
 canPrint={resultado !== null}
 onPrint={handlePrint}
 />
 </form>
 </div>
 </div>

 {/* DASHBOARD DE RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-900 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] -mr-64 -mt-64" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Valor do Preço de Venda Sugerido</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-2xl leading-none">
 {formatCurrency(resultado.precoVenda)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-blue-600/5 backdrop-blur-md rounded-full text-[11px] font-bold text-blue-600 border border-blue-600/20">
 Multiplicador: {resultado.markupMultiplicador.toFixed(4)}x
 </div>
 <div className="px-6 py-2 bg-slate-100 backdrop-blur-md rounded-full text-[11px] font-bold text-slate-600 border border-slate-200">
 Divisor: {resultado.markupDivisorVal.toFixed(4)}
 </div>
 <div className="px-6 py-2 bg-slate-100 backdrop-blur-md rounded-full text-[11px] font-bold text-slate-600 border border-slate-200">
 {resultado.percentualCusto.toFixed(1)}% Custo no Preço
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 pt-10 border-t border-slate-100">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4">Lucro Líquido Unitário</p>
 <p className="text-xl font-bold text-blue-600 transition-colors">{formatCurrency(resultado.valorLucro)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold italic">Ganha por unidade</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4">Custo Bruto</p>
 <p className="text-xl font-bold text-rose-600 transition-colors">{formatCurrency(resultado.custo)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold italic">Valor de aquisição</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4">Ponto de Equilíbrio</p>
 <p className="text-xl font-bold text-slate-600 transition-colors">{formatCurrency(resultado.pontoEquilibrio)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold italic">Preço sem margem</p>
 </div>
 </div>

 {/* DICA ESTRATÉGICA */}
 <div className="p-10 bg-blue-500/5 border-2 border-blue-500/20 rounded-lg flex flex-col md:flex-row gap-8 items-start md:items-center">
 <div className="size-16 rounded-[22px] bg-blue-500/20 flex items-center justify-center shrink-0">
 <span className="material-symbols-outlined text-2xl font-bold text-blue-400">lightbulb</span>
 </div>
 <div className="space-y-2 text-blue-300">
 <h4 className="text-xs font-bold tracking-[0.2em] opacity-50">Explicação Técnica (Markup)</h4>
 <p className="text-lg font-medium leading-relaxed italic normal-case">
 Ao vender por <strong>{formatCurrency(resultado.precoVenda)}</strong>, você cobre {resultado.totalPercentuais.toFixed(2)}% em custos/despesas e retém <strong>{resultado.luc}% de lucro líquido</strong> ({formatCurrency(resultado.valorLucro)}). Markup Multiplicador: <strong>{resultado.markupMultiplicador.toFixed(4)}x</strong> — aplique sobre qualquer custo para obter o preço de venda automaticamente.
 </p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-12 backdrop-blur-xl">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">visibility</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-5">
 <div className="space-y-1 pb-3 border-b border-slate-200">
 <p className="text-[9px] font-bold text-slate-400 ">Fórmula</p>
 <p className="text-[10px] font-bold text-blue-600">Divisor = 1 − ({resultado.totalPercentuais.toFixed(2)}% ÷ 100) = {resultado.markupDivisorVal.toFixed(4)}</p>
 <p className="text-[10px] font-bold text-blue-600">Multiplicador = 1 ÷ {resultado.markupDivisorVal.toFixed(4)} = {resultado.markupMultiplicador.toFixed(4)}</p>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Custo do Produto ({resultado.percentualCusto.toFixed(2)}%)</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(resultado.custo)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Impostos ({resultado.imp}%)</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.valorImpostos)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Comissões ({resultado.com}%)</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.valorComissoes)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Desp. Administrativas ({resultado.fix}%)</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.valorCustosFixos)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Desp. Financeiras ({resultado.fin}%)</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(resultado.valorDespesasFinanceiras)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">Lucro Líquido ({resultado.luc}%)</span>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.valorLucro)}</span>
 </div>
 <div className="pt-4 border-t border-slate-200">
 <p className="text-[9px] text-blue-600 font-medium leading-relaxed italic ">
 Markup "por dentro": impostos e despesas incidem sobre o preço de venda, não sobre o custo.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {resultado === null && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-blue-600">payments</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule o Preço Ideal<br />(Metodologia Markup Calc)
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Ponto de Equilíbrio (Break-Even)
// ===========================================================
export function PontoDeEquilibrioCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpjEmpresa, setCnpjEmpresa] = useState(initialData?.cnpjEmpresa ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpjEmpresa(c.cnpj);
 }
 };

 const [precoVenda, setPrecoVenda] = useState(initialData?.precoVenda ?? '');
 const [custoVariavel, setCustoVariavel] = useState(initialData?.custoVariavel ?? '');
 const [custosFixos, setCustosFixos] = useState(initialData?.custosFixos ?? '');
 const [depreciacao, setDepreciacao] = useState(initialData?.depreciacao ?? '');
 const [custoOportunidade, setCustoOportunidade] = useState(initialData?.custoOportunidade ?? '');
 const [faturamentoAtual, setFaturamentoAtual] = useState(initialData?.faturamentoAtual ?? '');
 const [resultado, setResultado] = useState<any>(null);
 const [isSaved, setIsSaved] = useState(false);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 const pv = parseCurrency(precoVenda);
 const cv = parseCurrency(custoVariavel);
 const cf = parseCurrency(custosFixos);
 const dep = parseCurrency(depreciacao);
 const opp = parseCurrency(custoOportunidade);
 const fat = parseCurrency(faturamentoAtual);

 if (pv <= 0 || cf <= 0) { setResultado(null); return; }

 const mcUnitaria = pv - cv;
 const indiceMC = pv > 0 ? mcUnitaria / pv : 0;

 if (mcUnitaria <= 0) { setResultado(null); return; }

 // PEC — Ponto de Equilíbrio Contábil
 const pecUnidades = cf / mcUnitaria;
 const pecReceita = pecUnidades * pv; // consistente: unidades × PV

 // PEF — Ponto de Equilíbrio Financeiro (exclui depreciação)
 const pefUnidades = (cf - dep) / mcUnitaria;
 const pefReceita = pefUnidades * pv;

 // PEE — Ponto de Equilíbrio Econômico (inclui custo de oportunidade)
 const peeUnidades = (cf + opp) / mcUnitaria;
 const peeReceita = peeUnidades * pv;

 // Margem de Segurança (se faturamento atual informado)
 const msValor = fat > 0 ? fat - pecReceita : null;
 const msPct = fat > 0 && pecReceita > 0 ? ((fat - pecReceita) / fat) * 100 : null;

 setResultado({ pv, cv, cf, dep, opp, fat, mcUnitaria, indiceMC, pecUnidades, pecReceita, pefUnidades, pefReceita, peeUnidades, peeReceita, msValor, msPct });
 };

 const buildReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Ponto de Equilíbrio (Break-Even)',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'PEQ-' + new Date().getFullYear(),
 module: 'gestao',
 summary: { proventos: resultado.pecReceita, descontos: resultado.cf, saldo: resultado.pecReceita - resultado.cf },
 resumoCards: [
 { title: 'PE Contábil (Receita)', value: resultado.pecReceita, formatType: 'moeda', colorType: 'blue', icon: 'balance' },
 { title: 'PE Financeiro (Receita)', value: resultado.pefReceita, formatType: 'moeda', colorType: 'neutral', icon: 'payments' },
 { title: 'PE Econômico (Receita)', value: resultado.peeReceita, formatType: 'moeda', colorType: 'orange', icon: 'trending_up' },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Tipo', 'Unidades/mês', 'Receita Mínima'],
 tableRows: [
 ['PE Financeiro (PEF)', Math.ceil(resultado.pefUnidades).toString() + ' un.', { valor: resultado.pefReceita, format: 'moeda' }],
 ['PE Contábil (PEC)', Math.ceil(resultado.pecUnidades).toString() + ' un.', { valor: resultado.pecReceita, format: 'moeda' }],
 ['PE Econômico (PEE)', Math.ceil(resultado.peeUnidades).toString() + ' un.', { valor: resultado.peeReceita, format: 'moeda' }],
 ...(resultado.msValor !== null ? [['Margem de Segurança', { valor: resultado.msPct, format: 'percentual' as const }, { valor: resultado.msValor, format: 'moeda' as const }]] : []),
 ],
 notes: `MC Unitária = ${formatCurrency(resultado.pv)} − ${formatCurrency(resultado.cv)} = ${formatCurrency(resultado.mcUnitaria)} | Índice MC = ${(resultado.indiceMC * 100).toFixed(2)}%. PEF exclui depreciação (não é saída de caixa). PEE inclui custo de oportunidade do capital. Vendas acima do PEE indicam negócio plenamente viável.`
 };
 };

 const handleSave = () => {
 if (!resultado) return;
 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Ponto de Equilíbrio',
 module: 'gestao',
 value: resultado.pecReceita,
 action: 'Simulação Salva',
 calculatorId: 'break-even',
 detalhesCalculo: buildReportData(),
 inputData: { nomeEmpresa, cnpjEmpresa, precoVenda, custoVariavel, custosFixos, depreciacao, custoOportunidade, faturamentoAtual }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 onNavigate('report', buildReportData());
 };

 const inputCls = 'w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all';

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button onClick={() => onNavigate && onNavigate('dashboard')} className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95">
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Ponto de Equilíbrio</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">Gestão & Contábil</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Contábil · Financeiro · Econômico</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">

 {/* SEÇÃO 1: EMPRESA */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input type="text" className={inputCls} placeholder="Ex.: Unic Construções LTDA" value={nomeEmpresa} onChange={(e) => setNomeEmpresa(e.target.value)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text" className={inputCls} placeholder="00.000.000/0000-00" value={cnpjEmpresa} onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))} />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: MARGEM DE CONTRIBUIÇÃO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Margem de Contribuição Unitária</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Preço de Venda Unitário (R$)</label>
 <input type="text" className={inputCls} placeholder="Ex: 100,00" value={precoVenda} onChange={(e) => handleCurrencyInputChange(e.target.value, setPrecoVenda)} required />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Custo Variável Unitário (R$)</label>
 <input type="text" className={inputCls} placeholder="Ex: 40,00" value={custoVariavel} onChange={(e) => handleCurrencyInputChange(e.target.value, setCustoVariavel)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Custos Fixos Totais/mês (R$)</label>
 <input type="text" className={inputCls} placeholder="Ex: 30.000,00" value={custosFixos} onChange={(e) => handleCurrencyInputChange(e.target.value, setCustosFixos)} required />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: PE FINANCEIRO E ECONÔMICO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">PE Financeiro e Econômico <span className="text-slate-400 font-medium normal-case">(opcional)</span></h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Depreciação Mensal (R$)</label>
 <input type="text" className={inputCls} placeholder="Ex: 2.000,00" value={depreciacao} onChange={(e) => handleCurrencyInputChange(e.target.value, setDepreciacao)} />
 <p className="text-[10px] text-slate-400 ml-1">Para cálculo do PE Financeiro</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Custo de Oportunidade/mês (R$)</label>
 <input type="text" className={inputCls} placeholder="Ex: 3.000,00" value={custoOportunidade} onChange={(e) => handleCurrencyInputChange(e.target.value, setCustoOportunidade)} />
 <p className="text-[10px] text-slate-400 ml-1">Para cálculo do PE Econômico</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Faturamento Atual/mês (R$)</label>
 <input type="text" className={inputCls} placeholder="Ex: 80.000,00" value={faturamentoAtual} onChange={(e) => handleCurrencyInputChange(e.target.value, setFaturamentoAtual)} />
 <p className="text-[10px] text-slate-400 ml-1">Para calcular a Margem de Segurança</p>
 </div>
 </div>
 </section>

 <CalculatorActions canSave={resultado !== null} onSave={handleSave} isSaved={isSaved} canPrint={resultado !== null} onPrint={handlePrint} />
 </form>
 </div>
 </div>

 {/* RESULTADO */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-900 leading-none"
 >
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-12 items-stretch">
 <div className="flex-1 space-y-10">

 {/* INDICADOR PRINCIPAL — PEC */}
 <div className="space-y-4">
 <div className="flex items-center gap-3">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Ponto de Equilíbrio Contábil</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 leading-none">
 {formatCurrency(resultado.pecReceita)}
 </h2>
 <div className="flex flex-wrap items-center gap-3 mt-4">
 <div className="px-5 py-2 bg-blue-50 rounded-full text-[11px] font-bold text-blue-600 border border-blue-200">
 {Math.ceil(resultado.pecUnidades)} unidades/mês
 </div>
 <div className="px-5 py-2 bg-slate-100 rounded-full text-[11px] font-bold text-slate-600 border border-slate-200">
 MC: {formatCurrency(resultado.mcUnitaria)}/un. ({(resultado.indiceMC * 100).toFixed(1)}%)
 </div>
 </div>
 </div>

 {/* TRÊS TIPOS DE PE */}
 <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-8 border-t border-slate-100">
 <div className="p-6 bg-slate-50 rounded-xl border border-slate-200">
 <p className="text-[9px] font-bold text-slate-400 mb-3 flex items-center gap-2">
 <span className="w-2 h-2 rounded-full bg-slate-400"></span>PE Financeiro
 </p>
 <p className="text-xl font-bold text-slate-700">{formatCurrency(resultado.pefReceita)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold">{Math.ceil(resultado.pefUnidades)} un. — Cobre o caixa</p>
 </div>
 <div className="p-6 bg-blue-50 rounded-xl border border-blue-200">
 <p className="text-[9px] font-bold text-blue-500 mb-3 flex items-center gap-2">
 <span className="w-2 h-2 rounded-full bg-blue-500"></span>PE Contábil
 </p>
 <p className="text-xl font-bold text-blue-600">{formatCurrency(resultado.pecReceita)}</p>
 <p className="text-[10px] text-blue-400 mt-2 font-bold">{Math.ceil(resultado.pecUnidades)} un. — Sem lucro/prejuízo</p>
 </div>
 <div className="p-6 bg-amber-50 rounded-xl border border-amber-200">
 <p className="text-[9px] font-bold text-amber-500 mb-3 flex items-center gap-2">
 <span className="w-2 h-2 rounded-full bg-amber-500"></span>PE Econômico
 </p>
 <p className="text-xl font-bold text-amber-600">{formatCurrency(resultado.peeReceita)}</p>
 <p className="text-[10px] text-amber-500 mt-2 font-bold">{Math.ceil(resultado.peeUnidades)} un. — Viável economicamente</p>
 </div>
 </div>

 {/* MARGEM DE SEGURANÇA */}
 {resultado.msValor !== null && (
 <div className={`p-8 rounded-xl border-2 flex flex-col md:flex-row gap-6 items-start md:items-center ${resultado.msValor >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
 <div className={`size-14 rounded-xl flex items-center justify-center shrink-0 ${resultado.msValor >= 0 ? 'bg-emerald-100' : 'bg-rose-100'}`}>
 <span className={`material-symbols-outlined text-xl font-bold ${resultado.msValor >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{resultado.msValor >= 0 ? 'shield' : 'warning'}</span>
 </div>
 <div className="space-y-1">
 <p className={`text-[10px] font-bold ${resultado.msValor >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>Margem de Segurança</p>
 <p className={`text-2xl font-bold ${resultado.msValor >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
 {formatCurrency(resultado.msValor)} <span className="text-base">({resultado.msPct!.toFixed(1)}%)</span>
 </p>
 <p className={`text-[10px] font-bold normal-case ${resultado.msValor >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
 {resultado.msValor >= 0 ? `Você fatura ${formatCurrency(resultado.msValor)} acima do equilíbrio — ${resultado.msPct!.toFixed(1)}% de folga.` : `Faturamento abaixo do equilíbrio por ${formatCurrency(Math.abs(resultado.msValor))} — empresa em prejuízo contábil.`}
 </p>
 </div>
 </div>
 )}

 {/* BANNER INTERPRETAÇÃO */}
 <div className="p-8 bg-blue-500/5 border-2 border-blue-500/20 rounded-xl flex flex-col md:flex-row gap-6 items-start md:items-center">
 <div className="size-14 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
 <span className="material-symbols-outlined text-xl font-bold text-blue-600">lightbulb</span>
 </div>
 <div className="space-y-1">
 <p className="text-[10px] font-bold text-blue-600">Como interpretar</p>
 <p className="text-sm font-medium leading-relaxed normal-case text-blue-800">
 Abaixo de {formatCurrency(resultado.pefReceita)} <strong>(PEF)</strong> → déficit de caixa. Acima de {formatCurrency(resultado.pecReceita)} <strong>(PEC)</strong> → negócio viável (sem prejuízo). Acima de {formatCurrency(resultado.peeReceita)} <strong>(PEE)</strong> → rentabilidade desejada atingida.
 </p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA */}
 <div className="w-full xl:w-[420px]">
 <div className="bg-slate-50 rounded-[40px] border border-slate-200 p-10 h-full space-y-8 backdrop-blur-xl">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">receipt_long</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-5">
 <div className="space-y-1 pb-4 border-b border-slate-200">
 <p className="text-[9px] font-bold text-slate-400 ">Margem de Contribuição</p>
 <p className="text-[10px] font-bold text-blue-600">MC = {formatCurrency(resultado.pv)} − {formatCurrency(resultado.cv)} = {formatCurrency(resultado.mcUnitaria)}</p>
 <p className="text-[10px] font-bold text-blue-600">Índice MC = {formatCurrency(resultado.mcUnitaria)} ÷ {formatCurrency(resultado.pv)} = {(resultado.indiceMC * 100).toFixed(2)}%</p>
 </div>

 <div className="space-y-4">
 <div className="flex justify-between items-start pb-3 border-b border-slate-100">
 <div>
 <p className="text-[9px] font-bold text-slate-400 ">PE Financeiro (PEF)</p>
 <p className="text-[9px] text-slate-400 normal-case">CF − Depreciação = {formatCurrency(resultado.cf - resultado.dep)}</p>
 </div>
 <div className="text-right">
 <p className="text-sm font-bold text-slate-700">{Math.ceil(resultado.pefUnidades)} un.</p>
 <p className="text-[10px] font-bold text-slate-500">{formatCurrency(resultado.pefReceita)}</p>
 </div>
 </div>
 <div className="flex justify-between items-start pb-3 border-b border-slate-100">
 <div>
 <p className="text-[9px] font-bold text-blue-500 ">PE Contábil (PEC)</p>
 <p className="text-[9px] text-slate-400 normal-case">CF = {formatCurrency(resultado.cf)}</p>
 </div>
 <div className="text-right">
 <p className="text-sm font-bold text-blue-600">{Math.ceil(resultado.pecUnidades)} un.</p>
 <p className="text-[10px] font-bold text-blue-500">{formatCurrency(resultado.pecReceita)}</p>
 </div>
 </div>
 <div className="flex justify-between items-start pb-3 border-b border-slate-100">
 <div>
 <p className="text-[9px] font-bold text-amber-500 ">PE Econômico (PEE)</p>
 <p className="text-[9px] text-slate-400 normal-case">CF + Oport. = {formatCurrency(resultado.cf + resultado.opp)}</p>
 </div>
 <div className="text-right">
 <p className="text-sm font-bold text-amber-600">{Math.ceil(resultado.peeUnidades)} un.</p>
 <p className="text-[10px] font-bold text-amber-500">{formatCurrency(resultado.peeReceita)}</p>
 </div>
 </div>
 </div>

 {resultado.msValor !== null && (
 <div className={`rounded-xl p-5 text-center ${resultado.msValor >= 0 ? 'bg-emerald-50 border border-emerald-200' : 'bg-rose-50 border border-rose-200'}`}>
 <p className={`text-[10px] font-bold ${resultado.msValor >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>Margem de Segurança</p>
 <p className={`text-xl font-bold mt-1 ${resultado.msValor >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{resultado.msPct!.toFixed(1)}%</p>
 <p className={`text-[10px] font-bold mt-1 ${resultado.msValor >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>{formatCurrency(resultado.msValor)}</p>
 </div>
 )}
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!resultado && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-blue-600">analytics</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Calcule os 3 Tipos de<br />Ponto de Equilíbrio
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Depreciação de Ativos
// ===========================================================
export function DepreciationCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };

 const [assetValue, setAssetValue] = useState(initialData?.assetValue ?? '');
 const [usefulLife, setUsefulLife] = useState(initialData?.usefulLife ?? '');
 const [residualValue, setResidualValue] = useState(initialData?.residualValue ?? '');
 const [result, setResult] = useState<number | null>(null);
 const [isSaved, setIsSaved] = useState(false);
 const [isSaving, setIsSaving] = useState(false);

 const handleCurrencyInput = (value: string, setter: (v: string) => void) => {
 handleCurrencyInputChange(value, setter);
 };

 const handleCalculate = (e: React.FormEvent) => {
 e.preventDefault();
 const v = parseCurrency(assetValue);
 const l = parseFloat(usefulLife);
 const r = parseCurrency(residualValue);
 if (!isNaN(v) && !isNaN(l) && !isNaN(r) && l > 0) {
 setResult((v - r) / l);
 }
 };

 const handleSave = () => {
 if (result === null) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const originalAssetValue = parseCurrency(assetValue);
 const originalResidualValue = parseCurrency(residualValue);

 const detalhes: ReportData = {
 title: 'Depreciação Anual',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: {
 proventos: originalAssetValue,
 descontos: result,
 saldo: originalAssetValue - result
 },
 module: 'gestao',
 resumoCards: [
 { title: 'Valor do Ativo', value: originalAssetValue, formatType: 'moeda', colorType: 'neutral', icon: 'inventory_2' },
 { title: 'Depreciação Anual', value: result, formatType: 'moeda', colorType: 'orange', icon: 'trending_down' },
 { title: 'Vida Útil', value: usefulLife, formatType: 'dias', subtitle: 'Anos', colorType: 'blue', icon: 'hourglass_empty' },
 ],
 items: [
 { code: 'VAL', description: 'Valor Original do Ativo', resultado: originalAssetValue, formatType: 'moeda' },
 { code: 'RES', description: 'Valor Residual Esperado', resultado: originalResidualValue, formatType: 'moeda' },
 { code: 'VIDA', description: 'Vida Útil Planejada', resultado: parseFloat(usefulLife), formatType: 'indice' },
 { code: 'DEP', description: 'Custo de Depreciação (Anual)', resultado: result, formatType: 'moeda' },
 { code: 'DEPM', description: 'Custo de Depreciação (Mensal)', resultado: result / 12, formatType: 'moeda' }
 ],
 reference: `DEP-${new Date().getFullYear()}-009`
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Depreciação',
 module: 'gestao',
 value: result,
 action: 'Simulação Salva',
 calculatorId: 'depreciacao',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpj, assetValue, usefulLife, residualValue }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (result === null) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const originalAssetValue = parseCurrency(assetValue);
 const originalResidualValue = parseCurrency(residualValue);

 const data: ReportData = {
 title: 'Depreciação Anual',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: {
 proventos: originalAssetValue,
 descontos: result,
 saldo: originalAssetValue - result
 },
 module: 'gestao',
 resumoCards: [
 { title: 'Valor do Ativo', value: originalAssetValue, formatType: 'moeda', colorType: 'neutral', icon: 'inventory_2' },
 { title: 'Depreciação Anual', value: result, formatType: 'moeda', colorType: 'orange', icon: 'trending_down' },
 { title: 'Vida Útil Estimada', value: usefulLife, formatType: 'indice', subtitle: 'Anos', colorType: 'blue', icon: 'hourglass_empty' },
 ],
 items: [
 { code: 'VAL', description: 'Valor Original do Ativo', resultado: originalAssetValue, formatType: 'moeda' },
 { code: 'RES', description: 'Valor Residual Esperado', resultado: originalResidualValue, formatType: 'moeda' },
 { code: 'VIDA', description: 'Vida Útil Planejada', resultado: parseFloat(usefulLife), formatType: 'indice' },
 { code: 'DEP', description: 'Custo de Depreciação (Anual)', resultado: result, formatType: 'moeda' },
 { code: 'DEPM', description: 'Custo de Depreciação (Mensal)', resultado: result / 12, formatType: 'moeda' }
 ],
 reference: `DEP-${new Date().getFullYear()}-009`
 };
 onNavigate('report', data);
 };

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO CALCULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900 transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">
 Depreciação de Ativos
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">
 Gestão & Contábil
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Desvalorização Contábil
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={handleCalculate} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: DADOS DO CLIENTE */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-800">
 <h3 className="text-xs font-bold ">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Construções LTDA"
 value={nomeEmpresa}
 onChange={(e) => setNomeEmpresa(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: DADOS TÉCNICOS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Parâmetros de Depreciação</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Valor Total do Ativo (R$)</label>
 <input
 type="text"
 value={assetValue}
 onChange={(e) => handleCurrencyInput(e.target.value, setAssetValue)}
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="R$ 0,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Vida Útil (Anos)</label>
 <input
 type="number"
 value={usefulLife}
 onChange={(e) => setUsefulLife(e.target.value)}
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 10"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Valor Residual (R$)</label>
 <input
 type="text"
 value={residualValue}
 onChange={(e) => handleCurrencyInput(e.target.value, setResidualValue)}
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="R$ 0,00"
 />
 </div>
 </div>
 </section>

 {/* AÇÕES */}
 <CalculatorActions
 canSave={result !== null}
 onSave={handleSave}
 isSaved={isSaved}
 canPrint={result !== null}
 onPrint={handlePrint}
 />
 </form>
 </div>
 </div>

 {/* DASHBOARD DE RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {result !== null && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-900 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-white/50">
 <span className="w-8 h-px bg-white/30"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">Valor da Depreciação Anual Estimada</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-2xl leading-none">
 R$ {result.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
 </h2>
 <div className="flex items-center gap-3 mt-3">
 <span className="text-[10px] font-bold text-slate-400 ">Mensal:</span>
 <span className="text-xl font-bold text-slate-600">
 R$ {(result / 12).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
 </span>
 <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-[9px] font-bold rounded-full border border-slate-200 ">÷ 12</span>
 </div>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-blue-600/10 backdrop-blur-md rounded-full text-[11px] font-bold text-blue-600 border border-blue-600/20">
 Método de Quotas Constantes
 </div>
 <div className="px-6 py-2 bg-slate-100/50 backdrop-blur-md rounded-full text-[11px] font-bold text-slate-500 border border-slate-200">
 Vida Útil: {usefulLife} Anos
 </div>
 </div>
 </div>

 {/* DIAGNÓSTICO DETALHADO */}
 <div className="grid grid-cols-1 gap-6 pt-10 border-t border-slate-100">
 <div className="p-6 rounded-[30px] border border-slate-200 bg-slate-50 backdrop-blur-sm transition-all shadow-lg">
 <div className="flex items-start gap-4">
 <span className="material-symbols-outlined text-3xl text-blue-400">info</span>
 <div>
 <p className="text-[10px] font-bold text-slate-400 mb-2">Nota Contábil</p>
 <p className="text-xl font-bold text-slate-900 leading-relaxed">
 O ativo sofrerá uma desvalorização anual de R$ {result.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} — equivalente a R$ {(result / 12).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por mês — até atingir o valor residual de R$ {parseCurrency(residualValue).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-lg border border-slate-200 p-8 h-full space-y-10">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-slate-700">timeline</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Projeção de Valor Contábil</h4>
 </div>

 <div className="space-y-6">
 {[...Array(Math.min(parseInt(usefulLife), 5))].map((_, i) => (
 <div key={i} className="flex justify-between items-center group border-b border-white/5 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Ano {i + 1}</span>
 <span className="text-sm font-bold text-slate-900">R$ {(parseCurrency(assetValue) - (result * (i + 1))).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
 </div>
 ))}
 {parseInt(usefulLife) > 5 && (
 <p className="text-center text-white/30 text-[10px] italic pt-2">Exibindo os primeiros 5 anos</p>
 )}
 </div>
 </div>

 <div className="p-8 bg-blue-500/5 rounded-xl border border-blue-500/20 flex gap-4">
 <span className="material-symbols-outlined text-blue-400 text-[20px]">psychology</span>
 <p className="text-[10px] leading-relaxed text-blue-300 font-medium italic">
 A depreciação linear é o método mais comum e aceito pelo FISCO para a maioria dos bens do ativo imobilizado.
 </p>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {result === null && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-blue-600">inventory_2</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Insira os dados do ativo<br />para analisar a depreciação
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Ciclo Financeiro
// ===========================================================
export function CicloFinanceiroCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };


 // PME — Estocagem
 const [estoqueInicial, setEstoqueInicial] = useState(initialData?.estoqueInicial ?? '');
 const [estoqueFinal, setEstoqueFinal] = useState(initialData?.estoqueFinal ?? '');
 const [cmv, setCmv] = useState(initialData?.cmv ?? '');

 // PMV — Vendas (indústria)
 const [empresaComercial, setEmpresaComercial] = useState(initialData?.empresaComercial ?? true);
 const [estoqueProcesso, setEstoqueProcesso] = useState(initialData?.estoqueProcesso ?? '');
 const [custoProducao, setCustoProducao] = useState(initialData?.custoProducao ?? '');

 // PMR — Recebimento
 const [contasReceber, setContasReceber] = useState(initialData?.contasReceber ?? '');
 const [receitaBruta, setReceitaBruta] = useState(initialData?.receitaBruta ?? '');

 // PMP — Pagamento
 const [fornecedores, setFornecedores] = useState(initialData?.fornecedores ?? '');
 const [compras, setCompras] = useState(initialData?.compras ?? '');

 const [results, setResults] = useState<any>(null);
 const [periodoDias, setPeriodoDias] = useState(initialData?.periodoDias ?? '360');

 const [isSaved, setIsSaved] = useState(false);

 const calculate = () => {
 const ei = parseCurrency(estoqueInicial);
 const ef = parseCurrency(estoqueFinal);
 const cmvVal = parseCurrency(cmv);
 const rb = parseCurrency(receitaBruta);
 const cr = parseCurrency(contasReceber);
 const forn = parseCurrency(fornecedores);
 const comp = parseCurrency(compras);
 const ep = parseCurrency(estoqueProcesso);
 const cp = parseCurrency(custoProducao);

 if (!cmvVal && !rb && !comp) { setResults(null); return; }

 const diasBase = parseFloat(periodoDias) || 360;
 const estoqueMedia = (ei + ef) / 2;
 const pme = cmvVal > 0 ? (estoqueMedia / cmvVal) * diasBase : 0;
 const pmv = (!empresaComercial && custoProducao > '' && cp > 0) ? (ep / cp) * diasBase : 0;
 const pmr = rb > 0 ? (cr / rb) * diasBase : 0;
 const pmp = comp > 0 ? (forn / comp) * diasBase : 0;

 const cicloEconomico = pme + pmv;
 const cicloOperacional = pme + pmv + pmr;
 const cicloFinanceiro = cicloOperacional - pmp;
 const receitaDiaria = rb / diasBase;
 const ncg = cicloFinanceiro > 0 && rb > 0 ? cicloFinanceiro * receitaDiaria : 0;

 setResults({ pme, pmv, pmr, pmp, cicloEconomico, cicloOperacional, cicloFinanceiro, ncg, receitaDiaria, estoqueMedia, rb, diasBase });
 };

 useEffect(() => { calculate(); }, [estoqueInicial, estoqueFinal, cmv, empresaComercial, estoqueProcesso, custoProducao, contasReceber, receitaBruta, fornecedores, compras, periodoDias]);

 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Ciclo Financeiro e NCG',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: { proventos: results?.cicloOperacional || 0, descontos: results?.pmp || 0, saldo: results?.cicloFinanceiro || 0 },
 module: 'gestao',
 resumoCards: [
 { title: 'Ciclo Financeiro', value: Math.round(results?.cicloFinanceiro || 0), formatType: 'dias', colorType: results?.cicloFinanceiro <= 0 ? 'blue' : 'orange', icon: 'attach_money' },
 { title: 'Ciclo Operacional', value: Math.round(results?.cicloOperacional || 0), formatType: 'dias', colorType: 'neutral', icon: 'settings' },
 { title: 'NCG', value: results?.ncg || 0, formatType: 'moeda', colorType: 'neutral', icon: 'account_balance_wallet' },
 ],
 items: [
 { code: 'PME', description: 'PME — Prazo Médio de Estocagem', resultado: Math.round(results?.pme || 0), formatType: 'dias' },
 { code: 'PMV', description: 'PMV — Prazo Médio de Vendas (produção)', resultado: Math.round(results?.pmv || 0), formatType: 'dias' },
 { code: 'PMR', description: 'PMR — Prazo Médio de Recebimento', resultado: Math.round(results?.pmr || 0), formatType: 'dias' },
 { code: 'PMP', description: 'PMP — Prazo Médio de Pagamento', resultado: Math.round(results?.pmp || 0), formatType: 'dias' },
 { code: 'CE', description: 'Ciclo Econômico (PME + PMV)', resultado: Math.round(results?.cicloEconomico || 0), formatType: 'dias' },
 { code: 'CO', description: 'Ciclo Operacional (PME + PMV + PMR)', resultado: Math.round(results?.cicloOperacional || 0), formatType: 'dias' },
 { code: 'CF', description: 'Ciclo Financeiro (CO − PMP)', resultado: Math.round(results?.cicloFinanceiro || 0), formatType: 'dias' },
 { code: 'NCG', description: 'Necessidade de Capital de Giro', resultado: results?.ncg || 0, formatType: 'moeda' },
 ],
 reference: 'CIC-2026-REF'
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({ client: nomeEmpresa || 'Simulação Avulsa', type: 'Ciclo Financeiro', module: 'gestao', value: results.cicloFinanceiro, action: 'Simulação Salva', calculatorId: 'ciclo-financeiro', detalhesCalculo: getReportData(), inputData: { nomeEmpresa, cnpj, estoqueInicial, estoqueFinal, cmv, empresaComercial, estoqueProcesso, custoProducao, contasReceber, receitaBruta, fornecedores, compras, periodoDias } });
 setIsSaved(true); setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => { if (!results) return; onNavigate('report', getReportData()); };

 const getDiagnostic = (cf: number) => {
 if (cf < 0) return { color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', icon: 'thumb_up', text: 'Ciclo Negativo: A empresa recebe antes de pagar os fornecedores — gera caixa operacional. Vantagem competitiva enorme!' };
 if (cf === 0) return { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', icon: 'balance', text: 'Equilíbrio: Recebimentos e pagamentos se compensam. Não há necessidade de capital de giro operacional.' };
 return { color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', icon: 'warning', text: `Ciclo Positivo: A empresa precisa financiar ${Math.round(cf)} dias de operação com capital próprio ou crédito.` };
 };

 const diagnostic = results ? getDiagnostic(results.cicloFinanceiro) : null;

 const currencyField = (label: string, value: string, setter: (v: string) => void, placeholder = 'R$ 0,00') => (
 <div className="space-y-2">
 <label className="block text-xs font-medium">{label}</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={value} onChange={(e) => handleCurrencyInputChange(e.target.value, setter)} placeholder={placeholder}
 />
 </div>
 );

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button onClick={() => onNavigate && onNavigate('dashboard')} className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95">
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Ciclo Financeiro</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">Gestão & Contábil</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">PME · PMV · PMR · PMP · NCG</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">

 {/* IDENTIFICAÇÃO */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4">
 <h3 className="text-xs font-bold ">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400" placeholder="Ex.: Unic Construções LTDA" value={nomeEmpresa} onChange={(e) => setNomeEmpresa(e.target.value)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="00.000.000/0000-00" value={cnpj} onChange={(e) => setCnpj(maskCNPJ(e.target.value))} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Período Base (Dias)</label>
 <input type="number" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="Ex: 360 ou 30" value={periodoDias} onChange={(e) => setPeriodoDias(e.target.value)} />
 </div>
 </div>
 </section>

 {/* PME — ESTOCAGEM */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">PME — Prazo Médio de Estocagem</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case ">PME = (Estoque Médio ÷ CMV) × 360</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
 {currencyField('Estoque Inicial (R$)', estoqueInicial, setEstoqueInicial)}
 {currencyField('Estoque Final (R$)', estoqueFinal, setEstoqueFinal)}
 {currencyField('CMV Anual (R$)', cmv, setCmv, 'Custo das Mercadorias Vendidas')}
 </div>
 </section>

 {/* PMV — PRODUÇÃO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 justify-between flex-wrap gap-y-3">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">PMV — Prazo Médio de Vendas (Produção)</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case ">PMV = (Estoque em Processo ÷ Custo de Produção) × 360</p>
 </div>
 </div>
 <button type="button"
 onClick={() => setEmpresaComercial(!empresaComercial)}
 className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-bold border transition-all ${empresaComercial ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-orange-50 text-orange-600 border-orange-200'}`}
 >
 <span className="material-symbols-outlined text-base notranslate normal-case">{empresaComercial ? 'storefront' : 'factory'}</span>
 {empresaComercial ? 'Empresa Comercial (PMV = 0)' : 'Empresa Industrial'}
 </button>
 </div>
 {!empresaComercial && (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 {currencyField('Estoque de Produtos em Processo (R$)', estoqueProcesso, setEstoqueProcesso)}
 {currencyField('Custo de Produção Anual (R$)', custoProducao, setCustoProducao)}
 </div>
 )}
 {empresaComercial && (
 <p className="text-[10px] text-slate-400 italic normal-case ml-1">Empresas comerciais não têm processo produtivo — PMV = 0 dias automaticamente.</p>
 )}
 </section>

 {/* PMR — RECEBIMENTO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">PMR — Prazo Médio de Recebimento</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case ">PMR = (Contas a Receber ÷ Receita Bruta) × 360</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 {currencyField('Contas a Receber (R$)', contasReceber, setContasReceber)}
 {currencyField('Receita Bruta Anual (R$)', receitaBruta, setReceitaBruta)}
 </div>
 </section>

 {/* PMP — PAGAMENTO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">PMP — Prazo Médio de Pagamento</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case ">PMP = (Fornecedores ÷ Compras) × 360</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 {currencyField('Saldo de Fornecedores (R$)', fornecedores, setFornecedores)}
 {currencyField('Compras Anuais (R$)', compras, setCompras)}
 </div>
 </section>

 <CalculatorActions canSave={results !== null} onSave={handleSave} isSaved={isSaved} canPrint={results !== null} onPrint={handlePrint} />
 </form>
 </div>
 </div>

 {/* RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {results && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/30 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-10 lg:gap-20 items-stretch">
 <div className="flex-1 space-y-12">

 {/* INDICADOR PRINCIPAL — CICLO FINANCEIRO */}
 <div className="space-y-4">
 <div className="flex items-center gap-3">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Ciclo Financeiro</span>
 </div>
 <h2 className={`text-5xl md:text-6xl font-bold drop-shadow-sm leading-none ${results.cicloFinanceiro < 0 ? 'text-emerald-600' : results.cicloFinanceiro === 0 ? 'text-blue-600' : 'text-amber-600'}`}>
 {Math.round(results.cicloFinanceiro)}<span className="text-3xl ml-1">dias</span>
 </h2>
 <p className="text-[10px] text-slate-400 font-bold normal-case italic">
 CF = CO − PMP = {results.cicloOperacional.toFixed(2).replace('.', ',')} − {results.pmp.toFixed(2).replace('.', ',')} = {results.cicloFinanceiro.toFixed(2).replace('.', ',')} dias
 </p>

 {/* 3 ciclos em cards */}
 <div className="grid grid-cols-3 gap-3 mt-4">
 {[
 { label: 'Ciclo Econômico', value: Math.round(results.cicloEconomico), formula: 'PME + PMV', color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-100' },
 { label: 'Ciclo Operacional', value: Math.round(results.cicloOperacional), formula: 'PME + PMV + PMR', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100' },
 { label: 'Ciclo Financeiro', value: Math.round(results.cicloFinanceiro), formula: 'CO − PMP', color: results.cicloFinanceiro < 0 ? 'text-emerald-600' : 'text-amber-600', bg: results.cicloFinanceiro < 0 ? 'bg-emerald-50' : 'bg-amber-50', border: results.cicloFinanceiro < 0 ? 'border-emerald-100' : 'border-amber-100' },
 ].map((c) => (
 <div key={c.label} className={`p-4 rounded-xl border ${c.bg} ${c.border} space-y-1`}>
 <p className={`text-[9px] font-bold ${c.color}`}>{c.label}</p>
 <p className={`text-xl font-bold ${c.color}`}>{c.value}<span className="text-xs ml-1">d</span></p>
 <p className="text-[9px] text-slate-400 normal-case">{c.formula}</p>
 </div>
 ))}
 </div>
 </div>

 {/* NCG */}
 {results.ncg > 0 && (
 <div className="pt-10 border-t border-slate-200 space-y-3">
 <p className="text-[10px] font-bold text-slate-400 ">Necessidade de Capital de Giro (NCG)</p>
 <div className="flex items-end gap-3">
 <p className="text-3xl font-bold text-amber-600">{formatCurrency(results.ncg)}</p>
 </div>
 <p className="text-[10px] text-slate-400 normal-case italic">
 NCG = (CF ÷ {results.diasBase}) × Receita Anual = ({results.cicloFinanceiro.toFixed(2).replace('.', ',')} ÷ {results.diasBase}) × {formatCurrency(results.rb)}
 </p>
 </div>
 )}

 {/* DIAGNÓSTICO */}
 <div className={`p-8 rounded-xl border-2 flex gap-6 items-start ${diagnostic?.bg} ${diagnostic?.border}`}>
 <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 ${diagnostic?.bg}`}>
 <span className={`material-symbols-outlined text-xl font-bold normal-case notranslate ${diagnostic?.color}`}>{diagnostic?.icon}</span>
 </div>
 <div className="space-y-1">
 <h4 className={`text-[10px] font-bold tracking-[0.2em] opacity-60 ${diagnostic?.color}`}>Diagnóstico</h4>
 <p className={`text-sm font-medium leading-relaxed italic normal-case ${diagnostic?.color}`}>{diagnostic?.text}</p>
 </div>
 </div>
 </div>

 {/* MEMÓRIA DE CÁLCULO */}
 <div className="w-full xl:w-[400px]">
 <div className="bg-slate-50 rounded-[40px] border border-slate-200 p-10 h-full space-y-8 shadow-sm">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-emerald-600">query_stats</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Prazos Apurados</h4>
 </div>

 <div className="space-y-3">
 {[
 { label: '(+) PME — Estocagem', value: `${results.pme.toFixed(2).replace('.', ',')} dias`, color: 'text-yellow-600' },
 { label: '(+) PMV — Produção', value: `${results.pmv.toFixed(2).replace('.', ',')} dias`, color: 'text-orange-600' },
 { label: '(+) PMR — Recebimento', value: `${results.pmr.toFixed(2).replace('.', ',')} dias`, color: 'text-blue-600' },
 { label: '= Ciclo Operacional', value: `${results.cicloOperacional.toFixed(2).replace('.', ',')} dias`, color: 'text-slate-800', bold: true },
 { label: '(−) PMP — Pagamento', value: `${results.pmp.toFixed(2).replace('.', ',')} dias`, color: 'text-emerald-600' },
 { label: '= Ciclo Financeiro', value: `${results.cicloFinanceiro.toFixed(2).replace('.', ',')} dias`, color: results.cicloFinanceiro < 0 ? 'text-emerald-600' : 'text-amber-600', bold: true },
 ].map((r, i) => (
 <div key={i} className={`flex justify-between items-center ${r.bold ? 'pt-3 border-t border-slate-200' : ''}`}>
 <span className="text-[10px] font-bold text-slate-400 normal-case">{r.label}</span>
 <span className={`text-sm font-bold ${r.color}`}>{r.value}</span>
 </div>
 ))}
 </div>

 {/* Tabela referência de setores */}
 <div className="pt-6 border-t border-slate-200 space-y-4">
 <p className="text-[10px] font-bold text-slate-400 ">Referência por Setor</p>
 <div className="space-y-2">
 {[
 { setor: 'Supermercado', cf: '-25 dias', badge: 'bg-emerald-100 text-emerald-700' },
 { setor: 'Comércio Geral', cf: '45 dias', badge: 'bg-yellow-100 text-yellow-700' },
 { setor: 'Indústria', cf: '90 dias', badge: 'bg-orange-100 text-orange-700' },
 { setor: 'Construção Civil', cf: '210 dias', badge: 'bg-red-100 text-red-700' },
 ].map((s) => (
 <div key={s.setor} className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-500 normal-case">{s.setor}</span>
 <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${s.badge}`}>{s.cf}</span>
 </div>
 ))}
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!results && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-emerald-600">event_repeat</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Preencha os dados financeiros<br />para calcular os ciclos e a NCG
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Capital de Giro
// (Importada de ../components/CalculadoraCapitalGiro)
// ===========================================================
// export { CalculadoraCapitalGiro } from '../components/CalculadoraCapitalGiro';

// ===========================================================
// CALCULADORA: Custo de Capital (WACC)
// ===========================================================
export function CustoCapitalCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const [taxaBanco, setTaxaBanco] = useState(initialData?.taxaBanco ?? '');
 const [aliquota, setAliquota] = useState(initialData?.aliquota ?? '');
 const [alertaRegime, setAlertaRegime] = useState<string | null>(null);

 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 
 // Automação da Alíquota baseada no Regime
 if (c.regime_tributario === 'Simples Nacional' || c.regime_tributario === 'MEI') {
 setAliquota('0');
 setAlertaRegime(`Sugerido 0% para ${c.regime_tributario} (Sem benefício fiscal na dívida).`);
 } else if (c.regime_tributario === 'Lucro Presumido') {
 setAliquota('0');
 setAlertaRegime('Sugerido 0% para Lucro Presumido (Geralmente sem aproveitamento de juros).');
 } else if (c.regime_tributario === 'Lucro Real') {
 setAliquota('34');
 setAlertaRegime('Sugerido 34% para Lucro Real (Alíquota padrão IR+CSLL).');
 } else {
 setAlertaRegime(null);
 }
 } else {
 setAlertaRegime(null);
 }
 };
 // CAPM / Ke inputs
 const [rf, setRf] = useState(initialData?.rf ?? '');
 const [beta, setBeta] = useState(initialData?.beta ?? '');
 const [rm, setRm] = useState(initialData?.rm ?? '');
 // Capital structure
 const [capitalProprio, setCapitalProprio] = useState(initialData?.capitalProprio ?? '');
 const [capitalTerceiros, setCapitalTerceiros] = useState(initialData?.capitalTerceiros ?? '');
 const [results, setResults] = useState<any>(null);
 const [isSaved, setIsSaved] = useState(false);

 const calculate = () => {
 const tb = parseFloat(taxaBanco) || 0;
 const al = parseFloat(aliquota) || 0;
 const rfVal = parseFloat(rf) || 0;
 const betaVal = parseFloat(beta) || 0;
 const rmVal = parseFloat(rm) || 0;
 const cp = parseCurrency(capitalProprio);
 const ct = parseCurrency(capitalTerceiros);

 if (!tb || !al || !rfVal || !betaVal || !rmVal) {
 setResults(null);
 return;
 }

 const kd = (tb / 100) * (1 - al / 100);
 const premioRisco = rmVal / 100 - rfVal / 100;
 const ke = rfVal / 100 + betaVal * premioRisco;
 const totalCapital = cp + ct;
 const we = totalCapital > 0 ? cp / totalCapital : 0.5;
 const wd = totalCapital > 0 ? ct / totalCapital : 0.5;
 const wacc = (ke * we) + (kd * wd);

 setResults({ kd, ke, wacc, we, wd, cp, ct, totalCapital, tb, al, rfVal, betaVal, rmVal, premioRisco });
 };

 useEffect(() => {
 calculate();
 }, [taxaBanco, aliquota, rf, beta, rm, capitalProprio, capitalTerceiros]);

 const getWaccDiagnostic = (wacc: number) => {
 if (wacc < 0.08) return { color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', icon: 'thumb_up', text: 'WACC Baixo: Custo de capital favorável. A empresa cria valor se o retorno dos projetos superar este patamar.' };
 if (wacc < 0.15) return { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', icon: 'trending_up', text: 'WACC Moderado: Custo de capital em nível razoável. Projetos precisam gerar retorno superior ao WACC para criar valor.' };
 return { color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', icon: 'warning', text: 'WACC Elevado: Custo de capital alto. Dificulta a criação de valor. Revise a estrutura de capital ou reduza o endividamento.' };
 };

 const diagnostic = results ? getWaccDiagnostic(results.wacc) : null;

 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Custo de Capital (WACC)',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: nomeEmpresa || 'Não informada',
 cnpj: cnpj || 'Não informado'
 },
 summary: {
 proventos: results?.ke * 100 || 0,
 descontos: results?.kd * 100 || 0,
 saldo: results?.wacc * 100 || 0
 },
 module: 'gestao',
 resumoCards: [
 { title: 'WACC', value: (results?.wacc || 0) * 100, formatType: 'percentual', colorType: 'blue', icon: 'balance' },
 { title: 'Custo Dívida (Kd)', value: (results?.kd || 0) * 100, formatType: 'percentual', colorType: 'orange', icon: 'money_off' },
 { title: 'Custo Próprio (Ke)', value: (results?.ke || 0) * 100, formatType: 'percentual', colorType: 'neutral', icon: 'trending_up' },
 ],
 items: [
 { code: 'RF', description: 'Taxa Livre de Risco (Rf)', resultado: parseFloat(rf) || 0, formatType: 'percentual' },
 { code: 'BETA', description: 'Beta do Setor (β)', resultado: parseFloat(beta) || 0, formatType: 'percentual' },
 { code: 'RM', description: 'Retorno de Mercado (Rm)', resultado: parseFloat(rm) || 0, formatType: 'percentual' },
 { code: 'KE', description: 'Custo do Capital Próprio (Ke) — CAPM', resultado: (results?.ke || 0) * 100, formatType: 'percentual' },
 { code: 'TJB', description: 'Taxa de Juros Bruta (Kd pré-IR)', resultado: parseFloat(taxaBanco) || 0, formatType: 'percentual' },
 { code: 'ALIQ', description: 'Alíquota IR/CSLL (Escudo Fiscal)', resultado: parseFloat(aliquota) || 0, formatType: 'percentual' },
 { code: 'KD', description: 'Custo da Dívida após IR (Kd)', resultado: (results?.kd || 0) * 100, formatType: 'percentual' },
 { code: 'WE', description: 'Peso Capital Próprio (We)', resultado: (results?.we || 0) * 100, formatType: 'percentual' },
 { code: 'WD', description: 'Peso Capital de Terceiros (Wd)', resultado: (results?.wd || 0) * 100, formatType: 'percentual' },
 { code: 'WACC', description: 'WACC — Custo Médio Ponderado de Capital', resultado: (results?.wacc || 0) * 100, formatType: 'percentual' },
 ],
 reference: 'CAP-2026-REF'
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Custo de Capital',
 module: 'gestao',
 value: results.wacc * 100,
 action: 'Simulação Salva',
 calculatorId: 'custo-capital',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, taxaBanco, aliquota, rf, beta, rm, capitalProprio, capitalTerceiros }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!results) return;
 onNavigate('report', getReportData());
 };

 const pctInput = (label: string, value: string, setter: (v: string) => void, placeholder: string, hint?: string) => (
 <div className="space-y-2">
 <label className="block text-xs font-medium">{label}</label>
 {hint && <p className="text-[10px] text-slate-400 ml-1 -mt-1 mb-1 italic">{hint}</p>}
 <div className="relative">
 <input type="number" step="any"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={value} onChange={(e) => setter(e.target.value)} placeholder={placeholder}
 />
 <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">%</span>
 </div>
 </div>
 );

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95">
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Custo de Capital</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">Gestão & Contábil</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">WACC · Kd · Ke (CAPM)</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">

 {/* IDENTIFICAÇÃO */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <h3 className="text-xs font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Construções LTDA" value={nomeEmpresa} onChange={(e) => setNomeEmpresa(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00" value={cnpj} onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* KD — CUSTO DE CAPITAL DE TERCEIROS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">Kd — Custo de Capital de Terceiros</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case ">Kd = Taxa de Juros × (1 − Alíquota IR/CSLL)</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 {pctInput('Taxa de Juros do Banco (%)', taxaBanco, setTaxaBanco, 'Ex: 18', 'Taxa bruta anual do financiamento')}
 <div className="space-y-2">
 {pctInput('Alíquota IR + CSLL (%)', aliquota, setAliquota, 'Ex: 34', 'Abatimento fiscal sobre os juros')}
 {alertaRegime && (
 <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-100 rounded-lg animate-in fade-in slide-in-from-top-1 duration-300">
 <span className="material-symbols-outlined text-[14px] text-blue-500">info</span>
 <p className="text-[10px] font-bold text-blue-600 leading-tight">{alertaRegime}</p>
 </div>
 )}
 </div>
 </div>
 </section>

 {/* KE — CAPM */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">Ke — Custo do Capital Próprio (CAPM)</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case ">Ke = Rf + β × (Rm − Rf)</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
 {pctInput('Taxa Livre de Risco — Rf (%)', rf, setRf, 'Ex: 13,75', 'Referência: Selic atual')}
 <div className="space-y-2">
 <label className="block text-xs font-medium">Beta do Setor (β)</label>
 <p className="text-[10px] text-slate-400 ml-1 -mt-1 mb-1 italic">Sensibilidade ao mercado (1 = mercado)</p>
 <input type="number" step="any"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={beta} onChange={(e) => setBeta(e.target.value)} placeholder="Ex: 1,2"
 />
 </div>
 {pctInput('Retorno de Mercado — Rm (%)', rm, setRm, 'Ex: 18', 'Retorno médio anual do Ibovespa')}
 </div>
 </section>

 {/* ESTRUTURA DE CAPITAL */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">Estrutura de Capital</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case ">Pesos We e Wd para o WACC (opcional — padrão 50/50)</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Capital Próprio (R$)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={capitalProprio}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setCapitalProprio)}
 placeholder="R$ 0,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Capital de Terceiros (R$)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={capitalTerceiros}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setCapitalTerceiros)}
 placeholder="R$ 0,00"
 />
 </div>
 </div>
 </section>

 <CalculatorActions canSave={results !== null} onSave={handleSave} isSaved={isSaved} canPrint={results !== null} onPrint={handlePrint} />
 </form>
 </div>
 </div>

 {/* RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {results && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/30 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-10 lg:gap-20 items-stretch">
 <div className="flex-1 space-y-12">

 {/* WACC — INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">WACC — Custo Médio Ponderado</span>
 </div>
 <h2 className="text-5xl md:text-6xl font-bold drop-shadow-sm leading-none text-blue-600">
 {(results.wacc * 100).toFixed(2)}<span className="text-3xl ml-1">%</span>
 </h2>
 <p className="text-[10px] text-slate-400 font-bold normal-case italic">
 WACC = (Ke × We) + (Kd × Wd) = ({(results.ke * 100).toFixed(2)}% × {(results.we * 100).toFixed(1)}%) + ({(results.kd * 100).toFixed(2)}% × {(results.wd * 100).toFixed(1)}%)
 </p>

 {/* Kd e Ke cards */}
 <div className="grid grid-cols-2 gap-4 mt-6">
 <div className="p-5 rounded-xl bg-orange-50 border border-orange-100 space-y-1">
 <p className="text-[10px] font-bold text-orange-500 ">Kd — Custo Dívida (após IR)</p>
 <p className="text-2xl font-bold text-orange-600">{(results.kd * 100).toFixed(2)}<span className="text-base">%</span></p>
 <p className="text-[10px] text-slate-400 normal-case">{results.tb}% × (1 − {results.al}%) · Peso {(results.wd * 100).toFixed(1)}%</p>
 </div>
 <div className="p-5 rounded-xl bg-blue-50 border border-blue-100 space-y-1">
 <p className="text-[10px] font-bold text-blue-500 ">Ke — Custo Próprio (CAPM)</p>
 <p className="text-2xl font-bold text-blue-600">{(results.ke * 100).toFixed(2)}<span className="text-base">%</span></p>
 <p className="text-[10px] text-slate-400 normal-case">{results.rfVal}% + {results.betaVal} × ({results.rmVal}% − {results.rfVal}%) · Peso {(results.we * 100).toFixed(1)}%</p>
 </div>
 </div>
 </div>

 {/* TABELA DE INTERPRETAÇÃO */}
 <div className="pt-10 border-t border-slate-200 space-y-4">
 <h4 className="text-[10px] font-bold text-slate-400 ">Interpretação do WACC</h4>
 <div className="space-y-2">
 {[
 { label: 'Retorno do Projeto > WACC', badge: 'Cria Valor', badgeColor: 'bg-emerald-100 text-emerald-700' },
 { label: 'Retorno do Projeto = WACC', badge: 'Neutro', badgeColor: 'bg-slate-100 text-slate-500' },
 { label: 'Retorno do Projeto < WACC', badge: 'Destrói Valor', badgeColor: 'bg-red-100 text-red-600' },
 ].map((row) => (
 <div key={row.label} className="flex justify-between items-center px-4 py-3 rounded-xl bg-slate-50">
 <span className="text-[11px] font-bold text-slate-600 normal-case">{row.label}</span>
 <span className={`text-[10px] font-bold px-3 py-1 rounded-full ${row.badgeColor}`}>{row.badge}</span>
 </div>
 ))}
 </div>
 </div>

 {/* DIAGNÓSTICO */}
 <div className={`p-8 rounded-xl border-2 flex gap-6 items-start ${diagnostic?.bg} ${diagnostic?.border}`}>
 <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 ${diagnostic?.bg}`}>
 <span className={`material-symbols-outlined text-xl font-bold normal-case notranslate ${diagnostic?.color}`}>{diagnostic?.icon}</span>
 </div>
 <div className="space-y-1">
 <h4 className={`text-[10px] font-bold tracking-[0.2em] opacity-60 ${diagnostic?.color}`}>Diagnóstico</h4>
 <p className={`text-sm font-medium leading-relaxed italic normal-case ${diagnostic?.color}`}>{diagnostic?.text}</p>
 </div>
 </div>
 </div>

 {/* MEMÓRIA DE CÁLCULO */}
 <div className="w-full xl:w-[420px]">
 <div className="bg-slate-50 rounded-[40px] border border-slate-200 p-10 h-full space-y-8 shadow-sm backdrop-blur-xl">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">functions</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 {/* Kd */}
 <div className="space-y-3">
 <p className="text-[10px] font-bold text-orange-500 border-b border-slate-200 pb-2">Kd — Capital de Terceiros</p>
 {[
 { label: 'Taxa Bruta', value: `${results.tb}%` },
 { label: 'Escudo Fiscal', value: `(1 − ${results.al}%) = ${((1 - results.al / 100) * 100).toFixed(1)}%` },
 { label: 'Kd = taxa × (1 − alíquota)', value: `${(results.kd * 100).toFixed(2)}%`, highlight: true },
 ].map((r) => (
 <div key={r.label} className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-400 normal-case">{r.label}</span>
 <span className={`text-sm font-bold ${r.highlight ? 'text-orange-600' : 'text-slate-700'}`}>{r.value}</span>
 </div>
 ))}
 </div>

 {/* Ke CAPM */}
 <div className="space-y-3">
 <p className="text-[10px] font-bold text-blue-500 border-b border-slate-200 pb-2">Ke — CAPM</p>
 {[
 { label: 'Rf (livre de risco)', value: `${results.rfVal}%` },
 { label: 'β (beta)', value: `${results.betaVal}` },
 { label: 'Prêmio de risco (Rm − Rf)', value: `${(results.premioRisco * 100).toFixed(2)}%` },
 { label: 'Ke = Rf + β × prêmio', value: `${(results.ke * 100).toFixed(2)}%`, highlight: true },
 ].map((r) => (
 <div key={r.label} className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-400 normal-case">{r.label}</span>
 <span className={`text-sm font-bold ${r.highlight ? 'text-blue-600' : 'text-slate-700'}`}>{r.value}</span>
 </div>
 ))}
 </div>

 {/* WACC */}
 <div className="space-y-3 pt-4 border-t border-slate-200">
 <p className="text-[10px] font-bold text-emerald-500 pb-2">WACC</p>
 {[
 { label: 'We (peso próprio)', value: `${(results.we * 100).toFixed(1)}%` },
 { label: 'Wd (peso terceiros)', value: `${(results.wd * 100).toFixed(1)}%` },
 { label: 'WACC = (Ke×We)+(Kd×Wd)', value: `${(results.wacc * 100).toFixed(2)}%`, highlight: true },
 ].map((r) => (
 <div key={r.label} className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-400 normal-case">{r.label}</span>
 <span className={`text-sm font-bold ${r.highlight ? 'text-emerald-600' : 'text-slate-700'}`}>{r.value}</span>
 </div>
 ))}
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!results && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-blue-600">balance</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Calcule o WACC, Kd e Ke (CAPM)<br />da sua empresa
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Liquidez Corrente
// ===========================================================
export function LiquidezCorrenteCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };

 const [ativoCirculante, setAtivoCirculante] = useState(initialData?.ativoCirculante ?? '');
 const [passivoCirculante, setPassivoCirculante] = useState(initialData?.passivoCirculante ?? '');
 const [results, setResults] = useState<any>(null);

 const calculate = () => {
 if (!ativoCirculante || !passivoCirculante) {
 setResults(null);
 return;
 }
 const ac = parseCurrency(ativoCirculante);
 const pc = parseCurrency(passivoCirculante);
 const liquidez = pc > 0 ? ac / pc : 0;
 setResults({ ac, pc, liquidez });
 };

 const [isSaved, setIsSaved] = useState(false);

 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Liquidez Corrente',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: nomeEmpresa || 'Não informada',
 cnpj: cnpj || 'Não informado'
 },
 summary: {
 proventos: results?.ac || 0,
 descontos: results?.pc || 0,
 saldo: (results?.ac || 0) - (results?.pc || 0)
 },
 module: 'gestao',
 resumoCards: [
 { title: 'Ativo Circulante', value: results?.ac || 0, formatType: 'moeda', colorType: 'neutral', icon: 'account_balance_wallet' },
 { title: 'Passivo Circulante', value: results?.pc || 0, formatType: 'moeda', colorType: 'orange', icon: 'money_off' },
 { title: 'Índice de Liquidez', value: results?.liquidez || 0, formatType: 'indice', colorType: 'blue', icon: 'analytics' },
 ],
 items: [
 { code: 'AC', description: 'Ativo Circulante (Realizável Curto Prazo)', resultado: results?.ac || 0, formatType: 'moeda' },
 { code: 'PC', description: 'Passivo Circulante (Dívidas Curto Prazo)', resultado: results?.pc || 0, formatType: 'moeda' },
 { code: 'ILC', description: 'Índice de Liquidez Corrente (Capacidade de Pagamento)', resultado: results?.liquidez || 0, formatType: 'indice' }
 ],
 reference: `LIQ-${new Date().getFullYear()}-005`
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Liquidez Corrente',
 module: 'gestao',
 value: results.liquidez,
 action: 'Simulação Salva',
 calculatorId: 'liquidez-corrente',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, ativoCirculante, passivoCirculante }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!results) return;
 onNavigate('report', getReportData());
 };

 useEffect(() => {
 if (ativoCirculante && passivoCirculante) {
 calculate();
 } else {
 setResults(null);
 }
 }, [ativoCirculante, passivoCirculante]);

 const getDiagnostic = (val: number) => {
 if (val > 1.5) return { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100', text: 'Boa Liquidez: A empresa possui folga financeira para honrar seus compromissos de curto prazo.' };
 if (val >= 1) return { color: 'text-slate-600', bg: 'bg-slate-50', border: 'border-slate-100', text: 'Liquidez Equilibrada: Os recursos cobrem exatamente as dívidas. Atenção à gestão do fluxo.' };
 return { color: 'text-slate-500', bg: 'bg-slate-100', border: 'border-slate-200', text: 'Baixa Liquidez: A empresa pode ter dificuldades em pagar suas dívidas imediatas.' };
 };

 const diagnostic = results ? getDiagnostic(results.liquidez) : null;

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO CALCULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">
 Liquidez Corrente
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">
 Gestão & Contábil
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Solvência de Curto Prazo
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: IDENTIFICAÇÃO */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Construções LTDA"
 value={nomeEmpresa}
 onChange={(e) => setNomeEmpresa(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: VALORES PATRIMONIAIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Dados para Cálculo</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Ativo Circulante (Disponível)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={formatCurrency(parseCurrency(ativoCirculante))}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setAtivoCirculante)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Passivo Circulante (Dívidas)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={formatCurrency(parseCurrency(passivoCirculante))}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setPassivoCirculante)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 </div>
 </section>

 {/* AÇÕES */}
 <CalculatorActions
 canSave={results !== null}
 onSave={handleSave}
 isSaved={isSaved}
 canPrint={results !== null}
 onPrint={handlePrint}
 />
 </form>
 </div>
 </div>

 {/* DASHBOARD DE RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {results && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/30 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-10 lg:gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Índice de Liquidez Corrente</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold drop-shadow-sm leading-none text-blue-600">
 {results.liquidez.toFixed(2)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white rounded-full text-[11px] font-bold text-slate-500 border border-slate-200 shadow-sm">
 {results.liquidez >= 1 ? 'Solvência OK' : 'Solvência Comprometida'}
 </div>
 <div className="px-6 py-2 bg-white rounded-full text-[11px] font-bold text-slate-500 border border-slate-200 shadow-sm">
 Capacidade: {results.liquidez.toFixed(2)}x
 </div>
 </div>
 </div>

 {/* ANÁLISE DO INDICADOR */}
 <div className="grid grid-cols-1 gap-6 pt-10 border-t border-slate-200">
 <div className={`p-10 rounded-lg border-2 bg-white flex flex-col md:flex-row gap-8 items-start md:items-center ${diagnostic?.border}`}>
 <div className={`size-16 rounded-[22px] flex items-center justify-center shrink-0 overflow-hidden ${diagnostic?.bg}`}>
 <span className={`material-symbols-outlined text-2xl font-bold normal-case notranslate ${diagnostic?.color}`}>payments</span>
 </div>
 <div className="space-y-2">
 <h4 className={`text-xs font-bold tracking-[0.2em] opacity-50 ${diagnostic?.color}`}>Diagnóstico de Liquidez</h4>
 <p className={`text-lg font-medium leading-relaxed italic ${diagnostic?.color}`}>
 {diagnostic?.text}
 </p>
 </div>
 </div>
 </div>
 </div>

 {/* LATERAL: DETALHAMENTO */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-12 backdrop-blur-xl transition-all shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-emerald-600">balance</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 block leading-none">Recursos Disponíveis</span>
 <span className="text-sm font-bold text-blue-600 leading-none">{formatCurrency(results.ac)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 block leading-none">Dívidas de Curto Prazo</span>
 <span className="text-sm font-bold text-slate-600 leading-none">{formatCurrency(results.pc)}</span>
 </div>
 </div>

 <div className="pt-6 border-t border-slate-100">
 <p className="text-[10px] text-emerald-600 font-bold leading-relaxed italic ">
 Este índice indica quanto a empresa possui em dinheiro, bens e direitos conversíveis no curto prazo para cada R$ 1,00 de dívida.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!results && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-emerald-600">trending_up</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Verifique a Capacidade de Pagamento<br />da Empresa (Curto Prazo)
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Liquidez Seca
// ===========================================================
export function LiquidezSecaCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };

 const [ativoCirculante, setAtivoCirculante] = useState(initialData?.ativoCirculante ?? '');
 const [estoques, setEstoques] = useState(initialData?.estoques ?? '');
 const [despesasAntecipadas, setDespesasAntecipadas] = useState(initialData?.despesasAntecipadas ?? '');
 const [passivoCirculante, setPassivoCirculante] = useState(initialData?.passivoCirculante ?? '');
 const [results, setResults] = useState<any>(null);

 const calculate = () => {
 if (!ativoCirculante || !passivoCirculante) {
 setResults(null);
 return;
 }

 const ac = parseCurrency(ativoCirculante);
 const est = parseCurrency(estoques);
 const da = parseCurrency(despesasAntecipadas);
 const pc = parseCurrency(passivoCirculante);

 const numerador = ac - est - da;
 const liquidez = pc > 0 ? numerador / pc : 0;
 setResults({ ac, est, da, numerador, pc, liquidez });
 };

 const [isSaved, setIsSaved] = useState(false);

 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Liquidez Seca',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: nomeEmpresa || 'Não informada',
 cnpj: cnpj || 'Não informado'
 },
 summary: {
 proventos: (results?.ac || 0) - (results?.est || 0),
 descontos: results?.pc || 0,
 saldo: ((results?.ac || 0) - (results?.est || 0)) - (results?.pc || 0)
 },
 module: 'gestao',
 resumoCards: [
 { title: 'Ativos Líquidos (Numerador)', value: results?.numerador || 0, formatType: 'moeda', colorType: 'neutral', icon: 'account_balance_wallet' },
 { title: 'Passivo Circulante', value: results?.pc || 0, formatType: 'moeda', colorType: 'orange', icon: 'money_off' },
 { title: 'Índice de Liquidez Seca', value: results?.liquidez || 0, formatType: 'indice', colorType: 'blue', icon: 'water_drop' },
 ],
 items: [
 { code: 'AC', description: 'Ativo Circulante', resultado: results?.ac || 0, formatType: 'moeda' },
 { code: 'EST', description: '(−) Estoques', resultado: results?.est || 0, formatType: 'moeda' },
 { code: 'DA', description: '(−) Despesas Antecipadas', resultado: results?.da || 0, formatType: 'moeda' },
 { code: 'NUM', description: 'Total Numerador (AC − Est − DA)', resultado: results?.numerador || 0, formatType: 'moeda' },
 { code: 'PC', description: 'Passivo Circulante', resultado: results?.pc || 0, formatType: 'moeda' },
 { code: 'ILS', description: 'Índice de Liquidez Seca (Capacidade de Pagamento)', resultado: results?.liquidez || 0, formatType: 'indice' }
 ],
 reference: `LIQ-SEC-${new Date().getFullYear()}-006`
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Liquidez Seca',
 module: 'gestao',
 value: results.liquidez,
 action: 'Simulação Salva',
 calculatorId: 'liquidez-seca',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, ativoCirculante, estoques, despesasAntecipadas, passivoCirculante }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!results) return;
 onNavigate('report', getReportData());
 };

 useEffect(() => {
 if (ativoCirculante && passivoCirculante) {
 calculate();
 } else {
 setResults(null);
 }
 }, [ativoCirculante, estoques, despesasAntecipadas, passivoCirculante]);

 const getDiagnostic = (val: number) => {
 if (val > 1) return { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100', text: 'Segurança Alta: Os ativos líquidos (excluídos estoques) cobrem todas as dívidas de curto prazo com folga.' };
 if (val === 1) return { color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'Equilíbrio Exato: Os ativos líquidos cobrem exatamente as dívidas de curto prazo — boa situação.' };
 if (val >= 0.5) return { color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100', text: 'Liquidez Insuficiente: Os ativos líquidos disponíveis (sem estoques) cobrem menos de 100% das obrigações de curto prazo — atenção ao nível geral de liquidez.' };
 return { color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100', text: 'Liquidez Crítica: O volume de ativos líquidos é insuficiente para cobrir as obrigações de curto prazo — risco elevado de inadimplência.' };
 };

 const diagnostic = results ? getDiagnostic(results.liquidez) : null;

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO CALCULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">
 Liquidez Seca
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">
 Gestão & Contábil
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Solvência sem Dependência de Estoques
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: IDENTIFICAÇÃO */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Construções LTDA"
 value={nomeEmpresa}
 onChange={(e) => setNomeEmpresa(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: VALORES PATRIMONIAIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Dados para Cálculo</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Ativo Circulante</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={formatCurrency(parseCurrency(ativoCirculante))}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setAtivoCirculante)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Estoques</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={formatCurrency(parseCurrency(estoques))}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setEstoques)}
 placeholder="Ex: 60.000,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">(-) Despesas Antecipadas</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={formatCurrency(parseCurrency(despesasAntecipadas))}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDespesasAntecipadas)}
 placeholder="Ex: 10.000,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Passivo Circulante</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={formatCurrency(parseCurrency(passivoCirculante))}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setPassivoCirculante)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 </div>
 </section>

 {/* AÇÕES */}
 <CalculatorActions
 canSave={results !== null}
 onSave={handleSave}
 isSaved={isSaved}
 canPrint={results !== null}
 onPrint={handlePrint}
 />
 </form>
 </div>
 </div>

 {/* DASHBOARD DE RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {results && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-rose-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-10 lg:gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Índice de Liquidez Seca</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold drop-shadow-2xl leading-none text-blue-600">
 {results.liquidez.toFixed(2)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-blue-600/10 backdrop-blur-md rounded-full text-[11px] font-bold text-blue-600 border border-blue-600/20">
 {results.liquidez >= 1 ? 'Segurança Alta' : 'Liquidez Insuficiente'}
 </div>
 <div className="px-6 py-2 bg-white rounded-full text-[11px] font-bold text-slate-500 border border-slate-200 shadow-sm">
 Capacidade: {results.liquidez.toFixed(2)}x
 </div>
 </div>
 </div>

 {/* ANÁLISE DO INDICADOR */}
 <div className="grid grid-cols-1 gap-6 pt-10 border-t border-slate-200">
 <div className={`p-10 rounded-lg border-2 flex flex-col md:flex-row gap-8 items-start md:items-center ${diagnostic?.bg.replace('bg-', 'bg-opacity-5 bg-')} ${diagnostic?.border.replace('border-', 'border-opacity-20 border-')}`}>
 <div className={`size-16 rounded-[22px] flex items-center justify-center shrink-0 overflow-hidden ${diagnostic?.bg.replace('bg-', 'bg-opacity-20 bg-')}`}>
 <span className={`material-symbols-outlined text-2xl font-bold normal-case notranslate ${diagnostic?.color}`}>water_drop</span>
 </div>
 <div className="space-y-2">
 <h4 className={`text-xs font-bold tracking-[0.2em] opacity-50 ${diagnostic?.color}`}>Diagnóstico de Solvência</h4>
 <p className={`text-lg font-medium leading-relaxed italic ${diagnostic?.color}`}>
 {diagnostic?.text}
 </p>
 </div>
 </div>
 </div>
 </div>

 {/* LATERAL: DETALHAMENTO */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-12 backdrop-blur-xl transition-all shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">receipt_long</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Ativo Circulante</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.ac)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">(−) Estoques</span>
 <span className="text-sm font-bold text-rose-500">− {formatCurrency(results.est)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">(−) Despesas Antecipadas</span>
 <span className="text-sm font-bold text-rose-500">− {formatCurrency(results.da)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Numerador</span>
 <span className="text-sm font-bold text-blue-600">{formatCurrency(results.numerador)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Passivo Circulante</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(results.pc)}</span>
 </div>
 </div>

 <div className="pt-6 border-t border-slate-200">
 <p className="text-[10px] text-blue-600 font-bold leading-relaxed italic ">
 Fórmula: (AC − Estoques − Despesas Antecipadas) ÷ Passivo Circulante
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!results && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-rose-600">health_and_safety</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Analise a Solvência sem<br />Dependência de Estoques
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Liquidez Imediata
// ===========================================================
export function LiquidezImediataCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };

 const [disponibilidades, setDisponibilidades] = useState(initialData?.disponibilidades ?? '');
 const [passivoCirculante, setPassivoCirculante] = useState(initialData?.passivoCirculante ?? '');
 const [results, setResults] = useState<any>(null);

 const handleCurrencyInput = (value: string) => {
 let v = value.replace(/\D/g, '');
 if (!v) return '';
 v = (parseInt(v, 10) / 100).toFixed(2);
 v = v.replace('.', ',');
 v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
 return v;
 };

 const calculate = () => {
 if (!disponibilidades || !passivoCirculante) {
 setResults(null);
 return;
 }
 const disp = parseCurrency(disponibilidades);
 const pc = parseCurrency(passivoCirculante);
 const liquidez = pc > 0 ? disp / pc : 0;
 setResults({ disp, pc, liquidez });
 };



 const [isSaved, setIsSaved] = useState(false);

 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Liquidez Imediata',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: nomeEmpresa || 'Não informada',
 cnpj: cnpj || 'Não informado'
 },
 summary: {
 proventos: results?.disp || 0,
 descontos: results?.pc || 0,
 saldo: results?.liquidez || 0
 },
 summaryCards: [
 { title: 'Disponibilidades', value: results?.disp || 0, formatType: 'moeda', colorType: 'neutral', icon: 'account_balance_wallet' },
 { title: 'Passivo Circulante', value: results?.pc || 0, formatType: 'moeda', colorType: 'red', icon: 'money_off' },
 { title: 'Índice de Liquidez', value: results?.liquidez || 0, formatType: 'indice', colorType: 'blue', icon: 'bolt' }
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Conta / Parâmetro', 'Classificação Patrimonial', 'Valor'],
 tableRows: [
 ['Caixa, Bancos e Aplicações Livres', 'Disponibilidades (Ativo)', { valor: results?.disp || 0, format: 'moeda' }],
 ['Obrigações de Curto Prazo', 'Passivo Circulante', { valor: results?.pc || 0, format: 'moeda' }],
 ['Resultado da Fórmula (Disp / PC)', 'Índice Avaliado', { valor: results?.liquidez || 0, format: 'indice' }]
 ],
 notes: "Relatório Gerencial: O Índice de Liquidez Imediata revela que para cada R$ 1,00 de dívida a vencer no curto prazo, a empresa possui R$ " + (results?.liquidez || 0).toFixed(2) + " imediatamente disponíveis no caixa ou banco, sem necessitar da venda de estoques ou recebimento de clientes."
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Liquidez Imediata',
 module: 'gestao',
 value: results.liquidez,
 action: 'Simulação Salva',
 calculatorId: 'liquidez-imediata',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, disponibilidades, passivoCirculante }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!results) return;
 onNavigate('report', getReportData());
 };

 const getDiagnostic = (val: number) => {
 if (val >= 1) return { color: 'text-blue-600', bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'Folga de Caixa: A empresa possui recursos líquidos mais que suficientes para quitar todas as dívidas de curtíssimo prazo no ato.' };
 return { color: 'text-slate-600', bg: 'bg-amber-50', border: 'border-amber-100', text: 'Atenção ao fluxo de caixa: A empresa não consegue quitar todo o passivo circulante apenas com os recursos já convertidos em dinheiro no momento.' };
 };

 const diagnostic = results ? getDiagnostic(results.liquidez) : null;

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO CALCULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">
 Liquidez Imediata
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">
 Gestão & Contábil
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Solvência de Curtíssimo Prazo
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">

 {/* SEÇÃO 1: IDENTIFICAÇÃO DA EMPRESA */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-6">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">Dados da Empresa</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Construções LTDA"
 value={nomeEmpresa}
 onChange={(e) => setNomeEmpresa(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: SALDOS DO BALANÇO PATRIMONIAL */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">Dados para Cálculo</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Disponibilidades (R$)</label>
 <p className="text-[10px] text-slate-400 mb-2 ml-1 lowercase first-letter:">Caixa, Bancos e Aplicações de liquidez imediata</p>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 15.000,00"
 value={disponibilidades}
 onChange={(e) => setDisponibilidades(handleCurrencyInput(e.target.value))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Passivo Circulante (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 10.000,00"
 value={passivoCirculante}
 onChange={(e) => setPassivoCirculante(handleCurrencyInput(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* AÇÕES */}
 <CalculatorActions
 canSave={results !== null}
 onSave={handleSave}
 isSaved={isSaved}
 canPrint={results !== null}
 onPrint={handlePrint}
 />
 </form>
 </div>

 {/* DASHBOARD DE RESULTADOS */}
 <AnimatePresence mode="wait">
 {results && diagnostic && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 20 }}
 className="mt-8 bg-slate-50 rounded-xl p-8 border border-slate-200 text-slate-700"
 >
 <div className="flex flex-col xl:flex-row gap-10 items-stretch">
 {/* ESQUERDA: índice + diagnóstico */}
 <div className="flex-1 flex flex-col gap-6 justify-center">
 <div className="text-center md:text-left">
 <p className="text-[10px] font-bold tracking-[0.3em] text-slate-400 mb-3">Índice Imediato</p>
 <h2 className="text-6xl font-bold text-blue-600 leading-none">
 {results.liquidez.toFixed(2)}x
 </h2>
 </div>
 <div className={`w-full p-6 rounded-xl border ${diagnostic.bg} ${diagnostic.border}`}>
 <div className="flex items-start gap-4">
 <span className={`material-symbols-outlined text-3xl ${diagnostic.color}`}>
 {results.liquidez >= 1 ? 'task_alt' : 'warning'}
 </span>
 <div>
 <p className="text-[10px] font-bold text-slate-500 mb-1">Diagnóstico de Solvência</p>
 <p className={`text-lg font-bold leading-tight ${diagnostic.color}`}>
 {diagnostic.text}
 </p>
 </div>
 </div>
 </div>
 </div>

 {/* DIREITA: Memória de Cálculo */}
 <div className="w-full xl:w-[400px]">
 <div className="bg-white rounded-[40px] border border-slate-200 p-10 h-full space-y-10 shadow-sm">
 <div className="space-y-8">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">calculate</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>
 <div className="space-y-5">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Disponibilidades (Ativo)</span>
 <span className="text-sm font-bold text-blue-600">{formatCurrency(results.disp)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Passivo Circulante</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(results.pc)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-600 ">Índice Imediato</span>
 <span className="text-sm font-bold text-slate-800">{results.liquidez.toFixed(4)}x</span>
 </div>
 </div>
 <div className="pt-4 border-t border-slate-100">
 <p className="text-[10px] text-blue-600 font-bold leading-relaxed italic ">
 Fórmula: Disponibilidades ÷ Passivo Circulante
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Liquidez Geral
// ===========================================================
export function LiquidezGeralCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <span className="material-symbols-outlined text-yellow-500 text-6xl mb-6">lock</span>
 <h2 className="text-2xl font-bold text-white mb-4">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 mb-8 max-w-lg">
 Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.
 </p>
 <button
 onClick={() => onNavigate && typeof onNavigate === 'function' && onNavigate('pricing')}
 className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 mx-auto inline-flex"
 >
 Ver Planos <ArrowRight size={18} />
 </button>
 </div>
 );
 }

 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [razaoSocial, setRazaoSocial] = useState(initialData?.razaoSocial ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setRazaoSocial(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };

 const [ativoCirculante, setAtivoCirculante] = useState(initialData?.ativoCirculante ?? '');
 const [ativoLongoPrazo, setAtivoLongoPrazo] = useState(initialData?.ativoLongoPrazo ?? '');
 const [passivoCirculante, setPassivoCirculante] = useState(initialData?.passivoCirculante ?? '');
 const [passivoNaoCirculante, setPassivoNaoCirculante] = useState(initialData?.passivoNaoCirculante ?? '');
 const [results, setResults] = useState<any>(null);

 const handleCurrencyInput = (value: string) => {
 let v = value.replace(/\D/g, '');
 if (!v) return '';
 v = (parseInt(v, 10) / 100).toFixed(2);
 v = v.replace('.', ',');
 v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
 return v;
 };

 const calculate = () => {
 if (!ativoCirculante || !passivoCirculante) {
 setResults(null);
 return;
 }
 const ac = parseCurrency(ativoCirculante);
 const arlp = parseCurrency(ativoLongoPrazo);
 const pc = parseCurrency(passivoCirculante);
 const pnc = parseCurrency(passivoNaoCirculante);

 const somaAtivos = ac + arlp;
 const somaPassivos = pc + pnc;
 const liquidez = somaPassivos > 0 ? somaAtivos / somaPassivos : 0;

 setResults({ ac, arlp, pc, pnc, somaAtivos, somaPassivos, liquidez });
 };



 const [isSaved, setIsSaved] = useState(false);

 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Liquidez Geral',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: razaoSocial || 'Não informada',
 cnpj: cnpj || 'Não informado'
 },
 summary: {
 proventos: results?.somaAtivos || 0,
 descontos: results?.somaPassivos || 0,
 saldo: results?.liquidez || 0
 },
 summaryCards: [
 { title: 'Total Ativos (AC+LP)', value: results?.somaAtivos || 0, formatType: 'moeda', colorType: 'neutral', icon: 'account_balance_wallet' },
 { title: 'Total Passivos (PC+LP)', value: results?.somaPassivos || 0, formatType: 'moeda', colorType: 'neutral', icon: 'money_off' },
 { title: 'Índice de Liquidez Geral', value: results?.liquidez || 0, formatType: 'indice', colorType: (results?.liquidez || 0) >= 1 ? 'green' : 'red', icon: 'account_balance' }
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Grupo Patrimonial', 'Composição', 'Valor'],
 tableRows: [
 ['Ativo Circulante', 'Curto Prazo', { valor: results?.ac || 0, format: 'moeda' }],
 ['Ativo Realizável a Longo Prazo', 'Longo Prazo', { valor: results?.arlp || 0, format: 'moeda' }],
 ['SOMA DOS ATIVOS', 'TOTAL', { valor: results?.somaAtivos || 0, format: 'moeda' }],
 ['Passivo Circulante', 'Curto Prazo', { valor: results?.pc || 0, format: 'moeda' }],
 ['Passivo Não Circulante', 'Exigível a Longo Prazo', { valor: results?.pnc || 0, format: 'moeda' }],
 ['SOMA DOS PASSIVOS', 'TOTAL', { valor: results?.somaPassivos || 0, format: 'moeda' }],
 ['FÓRMULA (Ativos / Passivos)', 'Resultado Final', { valor: results?.liquidez || 0, format: 'indice' }]
 ],
 notes: "Relatório Gerencial: O Índice de Liquidez Geral avalia a solvência global da empresa. Um índice maior que 1,00x indica que, se a empresa realizasse todos os seus ativos hoje e pagasse todas as suas dívidas de curto e longo prazos, ainda restaria saldo positivo de capital."
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: razaoSocial || 'Simulação Avulsa',
 type: 'Liquidez Geral',
 module: 'gestao',
 value: results.liquidez,
 action: 'Simulação Salva',
 calculatorId: 'liquidez-geral',
 detalhesCalculo: getReportData(),
 inputData: { razaoSocial, cnpj, ativoCirculante, ativoLongoPrazo, passivoCirculante, passivoNaoCirculante }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!results) return;
 onNavigate('report', getReportData());
 };

 const getDiagnostic = (val: number) => {
 if (val >= 1) return { color: 'text-blue-600', bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'Solvência Geral: A empresa possui estrutura de ativos totais para cobrir todas as obrigações atuais e de longo prazo.' };
 return { color: 'text-slate-600', bg: 'bg-amber-50', border: 'border-amber-100', text: 'Alerta de Solvência a Longo Prazo: O patrimônio total mobilizável e circulante é inferior às dívidas totais acumuladas.' };
 };

 const diagnostic = results ? getDiagnostic(results.liquidez) : null;

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">
 Liquidez Geral
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">
 Gestão & Contábil
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Solvência de Longo Prazo
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">

 {/* SEÇÃO 1: IDENTIFICAÇÃO */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-6">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Construções LTDA"
 value={razaoSocial}
 onChange={(e) => setRazaoSocial(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: ATIVOS */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">ATIVOS (BENS E DIREITOS)</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Ativo Circulante (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 150.000,00"
 value={ativoCirculante}
 onChange={(e) => setAtivoCirculante(handleCurrencyInput(e.target.value))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Ativo Realizável a LP (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 50.000,00"
 value={ativoLongoPrazo}
 onChange={(e) => setAtivoLongoPrazo(handleCurrencyInput(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: PASSIVOS */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">PASSIVOS (OBRIGAÇÕES E DÍVIDAS)</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Passivo Circulante (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 100.000,00"
 value={passivoCirculante}
 onChange={(e) => setPassivoCirculante(handleCurrencyInput(e.target.value))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Passivo Não Circulante (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 30.000,00"
 value={passivoNaoCirculante}
 onChange={(e) => setPassivoNaoCirculante(handleCurrencyInput(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* AÇÕES */}
 <CalculatorActions
 canSave={results !== null}
 onSave={handleSave}
 isSaved={isSaved}
 canPrint={results !== null}
 onPrint={handlePrint}
 />
 </form>
 </div>

 {/* PAINEL DE RESULTADOS */}
 <AnimatePresence mode="wait">
 {results && diagnostic && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 20 }}
 className="mt-8 bg-slate-50 rounded-xl p-8 border border-slate-200 text-slate-700"
 >
 <div className="flex flex-col xl:flex-row gap-10 items-stretch">
 {/* ESQUERDA: índice + diagnóstico */}
 <div className="flex-1 flex flex-col gap-6 justify-center">
 <div className="text-center md:text-left">
 <p className="text-[10px] font-bold tracking-[0.3em] text-slate-400 mb-3">Índice Geral</p>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 leading-none">
 {results.liquidez.toFixed(2)}x
 </h2>
 </div>
 <div className={`w-full p-6 rounded-xl border ${diagnostic.bg} ${diagnostic.border}`}>
 <div className="flex items-start gap-4">
 <span className={`material-symbols-outlined text-3xl ${diagnostic.color}`}>
 {results.liquidez >= 1 ? 'verified_user' : 'report_problem'}
 </span>
 <div>
 <p className="text-[10px] font-bold text-slate-500 mb-1">Análise de Solvência</p>
 <p className={`text-lg font-bold leading-tight ${diagnostic.color}`}>
 {diagnostic.text}
 </p>
 </div>
 </div>
 </div>
 </div>

 {/* DIREITA: Memória de Cálculo */}
 <div className="w-full xl:w-[420px]">
 <div className="bg-white rounded-[40px] border border-slate-200 p-10 h-full space-y-10 shadow-sm">
 <div className="space-y-8">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">calculate</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>
 <div className="space-y-4">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Ativo Circulante</span>
 <span className="text-sm font-bold text-blue-600">{formatCurrency(results.ac)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Ativo Realizável a LP</span>
 <span className="text-sm font-bold text-blue-600">{formatCurrency(results.arlp)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-600 ">Soma dos Ativos</span>
 <span className="text-sm font-bold text-blue-700">{formatCurrency(results.somaAtivos)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Passivo Circulante</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(results.pc)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Passivo Não Circulante</span>
 <span className="text-sm font-bold text-rose-500">{formatCurrency(results.pnc)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-600 ">Soma dos Passivos</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(results.somaPassivos)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-600 ">Índice Geral</span>
 <span className="text-sm font-bold text-slate-800">{results.liquidez.toFixed(4)}x</span>
 </div>
 </div>
 <div className="pt-4 border-t border-slate-100">
 <p className="text-[10px] text-blue-600 font-bold leading-relaxed italic ">
 Fórmula: (AC + ARLP) ÷ (PC + PNC)
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Análise de Capital de Giro (Modelo Fleuriet)
// ===========================================================

const _handleCurrencyInputCG = (value: string) => {
 let val = value.replace(/\D/g, '');
 if (val.length === 0) return '';
 val = (parseInt(val, 10) / 100).toFixed(2);
 val = val.replace('.', ',');
 val = val.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
 return val;
};

const CField = ({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) => (
 <div className="space-y-2">
 <label className="block text-xs font-medium">{label}</label>
 {hint && <p className="text-[10px] text-slate-400 ml-1 italic normal-case">{hint}</p>}
 <div className="relative">
 <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">R$</span>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 style={{ paddingLeft: '2.5rem' }}
 value={value} onChange={(e) => onChange(_handleCurrencyInputCG(e.target.value))} placeholder="0,00"
 />
 </div>
 </div>
);

interface CapitalGiroProps {
 onNavigate: (page: Page, data?: ReportData) => void;
 officeData: any;
 logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void;
}

export function CalculadoraCapitalGiro({ onNavigate, officeData, logSimulation, initialData }: CapitalGiroProps & { initialData?: Record<string, any> }) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <div className="size-16 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center mb-6"><span className="material-symbols-outlined text-amber-400 text-3xl">lock</span></div>
 <h2 className="text-2xl font-bold text-white mb-3">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 max-w-sm mb-8">Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.</p>
 <button onClick={() => onNavigate('pricing')} className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-8 rounded-xl transition-colors">Ver Planos →</button>
 </div>
 );
 }
 const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
 const [nomeEmpresa, setNomeEmpresa] = useState(initialData?.nomeEmpresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };


 const [contasReceber, setContasReceber] = useState(initialData?.contasReceber ?? '');
 const [estoques, setEstoques] = useState(initialData?.estoques ?? '');
 const [adiantFornecedores, setAdiantFornecedores] = useState(initialData?.adiantFornecedores ?? '');
 const [outrosAco, setOutrosAco] = useState(initialData?.outrosAco ?? '');

 const [fornecedores, setFornecedores] = useState(initialData?.fornecedores ?? '');
 const [salariosEncargos, setSalariosEncargos] = useState(initialData?.salariosEncargos ?? '');
 const [impostosOperacionais, setImpostosOperacionais] = useState(initialData?.impostosOperacionais ?? '');
 const [adiantClientes, setAdiantClientes] = useState(initialData?.adiantClientes ?? '');
 const [outrosPco, setOutrosPco] = useState(initialData?.outrosPco ?? '');

 const [caixaEquivalentes, setCaixaEquivalentes] = useState(initialData?.caixaEquivalentes ?? '');
 const [aplicacoesFinanceiras, setAplicacoesFinanceiras] = useState(initialData?.aplicacoesFinanceiras ?? '');
 const [outrosAcf, setOutrosAcf] = useState(initialData?.outrosAcf ?? '');

 const [emprestimosCP, setEmprestimosCP] = useState(initialData?.emprestimosCP ?? '');
 const [outrosPcf, setOutrosPcf] = useState(initialData?.outrosPcf ?? '');

 const [receitaLiquida, setReceitaLiquida] = useState(initialData?.receitaLiquida ?? '');
 const [lucroOperacional, setLucroOperacional] = useState(initialData?.lucroOperacional ?? '');

 const [results, setResults] = useState<any>(null);
 const [isSaved, setIsSaved] = useState(false);

 const calculate = () => {
 const aco = parseCurrency(contasReceber) + parseCurrency(estoques) + parseCurrency(adiantFornecedores) + parseCurrency(outrosAco);
 const pco = parseCurrency(fornecedores) + parseCurrency(salariosEncargos) + parseCurrency(impostosOperacionais) + parseCurrency(adiantClientes) + parseCurrency(outrosPco);
 const acf = parseCurrency(caixaEquivalentes) + parseCurrency(aplicacoesFinanceiras) + parseCurrency(outrosAcf);
 const pcf = parseCurrency(emprestimosCP) + parseCurrency(outrosPcf);

 if (aco === 0 && acf === 0) { setResults(null); return; }

 const ac = aco + acf;
 const pc = pco + pcf;
 const cgb = ac;
 const cgl = ac - pc;
 const ncg = aco - pco;
 const st = cgl - ncg;

 const rl = parseCurrency(receitaLiquida);
 const lo = parseCurrency(lucroOperacional);
 const gcg = rl > 0 && cgl !== 0 ? rl / cgl : null;
 const rcg = lo !== 0 && cgl !== 0 ? (lo / cgl) * 100 : null;
 const cgr = ncg > 0 && rl > 0 ? (ncg / rl) * 100 : null;

 const cglSign = cgl > 0 ? '+' : cgl < 0 ? '-' : '0';
 const ncgSign = ncg > 0 ? '+' : ncg < 0 ? '-' : '0';
 const stSign = st > 0 ? '+' : st < 0 ? '-' : '0';
 const key = `${cglSign}${ncgSign}${stSign}`;
 const fleurietMap: Record<string, { tipo: string; situacao: string; icon: string; color: string; bg: string; border: string }> = {
 '+-+': { tipo: 'Tipo I', situacao: 'Excelente — empresa gera caixa operacional', icon: 'star', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' },
 '+++': { tipo: 'Tipo II', situacao: 'Sólida — CGL financia a NCG com sobra', icon: 'thumb_up', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' },
 '++-': { tipo: 'Tipo III', situacao: 'Insatisfatória — depende de crédito de curto prazo', icon: 'warning', color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-200' },
 '-+-': { tipo: 'Tipo IV', situacao: 'Péssima — alto risco de insolvência', icon: 'dangerous', color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-200' },
 '---': { tipo: 'Tipo V', situacao: 'Muito ruim — passivos superam todos os ativos', icon: 'crisis_alert', color: 'text-rose-700', bg: 'bg-rose-100', border: 'border-rose-300' },
 '--+': { tipo: 'Tipo VI', situacao: 'Arriscada — crescimento desequilibrado (Efeito Tesoura)', icon: 'content_cut', color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-200' },
 };
 const fleuriet = fleurietMap[key] || { tipo: 'Indefinido', situacao: 'Verifique os dados inseridos', icon: 'help', color: 'text-slate-500', bg: 'bg-slate-50', border: 'border-slate-200' };
 const efeitoTesoura = st < 0 && ncg > 0 && Math.abs(st) > cgl * 0.5;

 setResults({ aco, pco, acf, pcf, ac, pc, cgb, cgl, ncg, st, gcg, rcg, cgr, fleuriet, efeitoTesoura, rl, lo });
 };

 useEffect(() => { calculate(); }, [
 contasReceber, estoques, adiantFornecedores, outrosAco,
 fornecedores, salariosEncargos, impostosOperacionais, adiantClientes, outrosPco,
 caixaEquivalentes, aplicacoesFinanceiras, outrosAcf,
 emprestimosCP, outrosPcf, receitaLiquida, lucroOperacional
 ]);

 const getReportData = (): ReportData => {
 const items: any[] = [
 { code: 'ACO', description: 'Ativo Circulante Operacional (ACO)', resultado: results?.aco || 0, formatType: 'moeda' },
 { code: 'PCO', description: 'Passivo Circulante Operacional (PCO)', resultado: results?.pco || 0, formatType: 'moeda' },
 { code: 'NCG', description: 'NCG = ACO − PCO', resultado: results?.ncg || 0, formatType: 'moeda' },
 { code: 'ACF', description: 'Ativo Circulante Financeiro (ACF)', resultado: results?.acf || 0, formatType: 'moeda' },
 { code: 'PCF', description: 'Passivo Circulante Financeiro (PCF)', resultado: results?.pcf || 0, formatType: 'moeda' },
 { code: 'CGB', description: 'Capital de Giro Bruto (Ativo Circulante Total)', resultado: results?.cgb || 0, formatType: 'moeda' },
 { code: 'CGL', description: 'Capital de Giro Líquido (AC − PC)', resultado: results?.cgl || 0, formatType: 'moeda' },
 { code: 'ST', description: 'Saldo de Tesouraria (CGL − NCG)', resultado: results?.st || 0, formatType: 'moeda' },
 ];

 if (results?.gcg !== null && results?.gcg !== undefined) {
 items.push({ code: 'GCG', description: 'Giro do Capital de Giro (Vezes)', resultado: results.gcg, formatType: 'numero' });
 }
 if (results?.rcg !== null && results?.rcg !== undefined) {
 items.push({ code: 'RCG', description: 'Rentabilidade do CG (%)', resultado: results.rcg, formatType: 'percentual' });
 }
 if (results?.cgr !== null && results?.cgr !== undefined) {
 items.push({ code: 'CGR', description: 'CG sobre Receita (%)', resultado: results.cgr, formatType: 'percentual' });
 }

 return {
 title: 'ANÁLISE DE CAPITAL DE GIRO — Modelo Fleuriet',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: { proventos: results?.cgl || 0, descontos: results?.ncg || 0, saldo: results?.st || 0 },
 module: 'gestao',
 resumoCards: [
 { title: 'Capital de Giro Bruto', value: results?.cgb || 0, formatType: 'moeda', colorType: 'neutral', icon: 'account_balance_wallet' },
 { title: 'Capital de Giro Líquido', value: results?.cgl || 0, formatType: 'moeda', colorType: results?.cgl > 0 ? 'blue' : 'red', icon: 'balance' },
 { title: 'Necessidade CG (NCG)', value: results?.ncg || 0, formatType: 'moeda', colorType: results?.ncg > 0 ? 'orange' : 'neutral', icon: 'sync' },
 { title: 'Saldo Tesouraria (ST)', value: results?.st || 0, formatType: 'moeda', colorType: results?.st > 0 ? 'blue' : 'red', icon: 'savings' },
 ],
 items,
 reference: 'ACG-2026-001'
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({ client: nomeEmpresa || 'Análise Avulsa', type: 'Capital de Giro', module: 'gestao', value: results.st, action: 'Análise Salva', calculatorId: 'capital-giro', detalhesCalculo: getReportData(), inputData: { nomeEmpresa, cnpj, contasReceber, estoques, adiantFornecedores, outrosAco, fornecedores, salariosEncargos, impostosOperacionais, adiantClientes, outrosPco, caixaEquivalentes, aplicacoesFinanceiras, outrosAcf, emprestimosCP, outrosPcf, receitaLiquida, lucroOperacional } });
 setIsSaved(true); setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => { if (!results) return; onNavigate('report', getReportData()); };

 const signColor = (v: number, positiveGood = true) => {
 if (v > 0) return positiveGood ? 'text-emerald-600' : 'text-rose-600';
 if (v < 0) return positiveGood ? 'text-rose-600' : 'text-emerald-600';
 return 'text-slate-500';
 };
 const signCardColor = (v: number, positiveGood = true) => {
 if (v > 0) return positiveGood ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700';
 if (v < 0) return positiveGood ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700';
 return 'bg-slate-50 border-slate-200 text-slate-600';
 };

 return (
 <div className="max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
 {/* CABEÇALHO */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button onClick={() => onNavigate('dashboard')} className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95">
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Análise de Capital de Giro</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-bold rounded-full">Gestão & Contábil</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">CGB · CGL · NCG · ST · Fleuriet</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">

 {/* EMPRESA */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400" placeholder="Nome da Empresa" value={nomeEmpresa} onChange={(e) => setNomeEmpresa(e.target.value)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400" placeholder="00.000.000/0000-00" value={cnpj} onChange={(e) => setCnpj(maskCNPJ(e.target.value))} maxLength={18} />
 </div>
 </div>
 </section>

 {/* ACO */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">ACO — Ativo circulante operacional</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case">Clientes, estoques, adiantamentos — ativos ligados ao ciclo operacional</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
 <CField label="Contas a receber (clientes)" value={contasReceber} onChange={setContasReceber} />
 <CField label="Estoques" value={estoques} onChange={setEstoques} />
 <CField label="Adiantamentos a fornecedores" value={adiantFornecedores} onChange={setAdiantFornecedores} />
 <CField label="Outros ACO" value={outrosAco} onChange={setOutrosAco} hint="Outros ativos operacionais" />
 </div>
 </section>

 {/* PCO */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">PCO — Passivo circulante operacional</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case">Fornecedores, salários, impostos — obrigações do ciclo operacional</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5">
 <CField label="Fornecedores" value={fornecedores} onChange={setFornecedores} />
 <CField label="Salários e encargos" value={salariosEncargos} onChange={setSalariosEncargos} />
 <CField label="Impostos operacionais" value={impostosOperacionais} onChange={setImpostosOperacionais} />
 <CField label="Adiantamentos de clientes" value={adiantClientes} onChange={setAdiantClientes} />
 <CField label="Outros PCO" value={outrosPco} onChange={setOutrosPco} />
 </div>
 </section>

 {/* ACF */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">ACF — Ativo circulante financeiro</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case">Caixa, aplicações — ativos financeiros (não operacionais)</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
 <CField label="Caixa e equivalentes" value={caixaEquivalentes} onChange={setCaixaEquivalentes} />
 <CField label="Aplicações financeiras" value={aplicacoesFinanceiras} onChange={setAplicacoesFinanceiras} />
 <CField label="Outros ACF" value={outrosAcf} onChange={setOutrosAcf} />
 </div>
 </section>

 {/* PCF */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">PCF — Passivo circulante financeiro</h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case">Empréstimos, financiamentos de curto prazo — passivos financeiros</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
 <CField label="Empréstimos e financiamentos CP" value={emprestimosCP} onChange={setEmprestimosCP} />
 <CField label="Outros PCF" value={outrosPcf} onChange={setOutrosPcf} />
 </div>
 </section>

 {/* INDICADORES EFICIÊNCIA */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-4">
 <div>
 <h3 className="text-xs font-bold text-slate-800">Indicadores de eficiência <span className="font-normal text-slate-400">(opcional)</span></h3>
 <p className="text-[10px] text-slate-400 mt-0.5 font-normal normal-case">Para calcular GCG, RCG e CGR</p>
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
 <CField label="Receita líquida anual" value={receitaLiquida} onChange={setReceitaLiquida} />
 <CField label="Lucro operacional" value={lucroOperacional} onChange={setLucroOperacional} />
 </div>
 </section>

 <CalculatorActions canSave={results !== null} onSave={handleSave} isSaved={isSaved} canPrint={results !== null} onPrint={handlePrint} />
 </form>
 </div>
 </div>

 {/* RESULTADOS */}
 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {results && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="space-y-8"
 >
 {/* 4 INDICADORES PRINCIPAIS */}
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
 {[
 { label: 'Capital de Giro Bruto', sublabel: 'CGB = AC Total', value: results.cgb, icon: 'inventory', good: true, neutral: true },
 { label: 'Capital de Giro Líquido', sublabel: 'CGL = AC − PC', value: results.cgl, icon: 'account_balance_wallet', good: true },
 { label: 'Necessidade de Cap. Giro', sublabel: 'NCG = ACO − PCO', value: results.ncg, icon: 'sync', good: false },
 { label: 'Saldo de Tesouraria', sublabel: 'ST = CGL − NCG', value: results.st, icon: 'savings', good: true },
 ].map((card) => (
 <div key={card.label} className={`card p-6 flex flex-col gap-4 ${card.neutral ? 'bg-slate-50 border-slate-200 text-slate-700' : signCardColor(card.value, card.good)}`}>
 <div className="flex justify-between items-start">
 <span className="material-symbols-outlined text-2xl notranslate normal-case">{card.icon}</span>
 <span className={`text-[9px] font-bold px-2 py-1 rounded-full ${card.neutral ? 'bg-slate-100 text-slate-500' : card.value > 0 ? (card.good ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700') : (card.good ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700')}`}>
 {card.value > 0 ? '▲ Positivo' : card.value < 0 ? '▼ Negativo' : '= Zero'}
 </span>
 </div>
 <div>
 <p className="text-[10px] font-bold opacity-70 mb-1">{card.label}</p>
 <p className="text-2xl font-bold ">{formatCurrency(card.value)}</p>
 <p className="text-[9px] opacity-50 mt-1 normal-case font-medium">{card.sublabel}</p>
 </div>
 </div>
 ))}
 </div>

 {/* MODELO FLEURIET */}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
 <div className={`p-8 rounded-xl border-2 flex gap-5 items-start ${results.fleuriet.bg} ${results.fleuriet.border}`}>
 <div className={`size-14 rounded-xl flex items-center justify-center shrink-0 ${results.fleuriet.bg}`}>
 <span className={`material-symbols-outlined text-2xl notranslate normal-case ${results.fleuriet.color}`}>{results.fleuriet.icon}</span>
 </div>
 <div className="space-y-2">
 <div className="flex items-center gap-3">
 <span className={`text-[10px] font-bold ${results.fleuriet.color}`}>Modelo Fleuriet</span>
 <span className={`text-[10px] font-bold px-3 py-1 rounded-full ${results.fleuriet.bg} ${results.fleuriet.color} border ${results.fleuriet.border}`}>{results.fleuriet.tipo}</span>
 </div>
 <p className={`text-sm font-bold leading-relaxed normal-case ${results.fleuriet.color}`}>{results.fleuriet.situacao}</p>
 <div className="flex gap-3 mt-2">
 {[
 { label: 'CGL', value: results.cgl },
 { label: 'NCG', value: results.ncg },
 { label: 'ST', value: results.st },
 ].map((item) => (
 <div key={item.label} className="text-center">
 <p className="text-[9px] font-bold opacity-60">{item.label}</p>
 <p className={`text-xs font-bold ${item.value > 0 ? 'text-emerald-600' : item.value < 0 ? 'text-rose-600' : 'text-slate-400'}`}>{item.value > 0 ? '(+)' : item.value < 0 ? '(−)' : '(0)'}</p>
 </div>
 ))}
 </div>
 </div>
 </div>

 <div className="card p-6 space-y-4">
 <p className="text-[10px] font-bold text-slate-400 ">Interpretação dos Indicadores</p>
 <div className="space-y-2">
 {[
 { ind: 'CGL > 0', label: 'Folga financeira — honra compromissos', condition: results.cgl > 0, badLabel: 'CRÍTICO' },
 { ind: 'NCG > 0', label: 'Necessita financiar operações', condition: results.ncg <= 0, warning: true, badLabel: 'REQUER RECURSO' },
 { ind: 'ST > 0', label: 'Caixa protegido e folga financeira', condition: results.st > 0, badLabel: 'ALERTA CRÍTICO' },
 ].map((row) => {
 const isWarning = row.warning && !row.condition;
 const badgeStyle = row.condition
 ? 'bg-emerald-100 text-emerald-700'
 : isWarning ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700';

 return (
 <div key={row.ind} className="flex justify-between items-center px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-100 shadow-sm">
 <span className="text-[10px] font-bold text-slate-500 ">{row.ind}</span>
 <span className="text-[10px] font-medium text-slate-600 normal-case flex-1 px-4">{row.label}</span>
 <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full ${badgeStyle}`}>
 {!row.condition && <span className="material-symbols-outlined text-[10px] font-bold">{row.warning ? 'info' : 'warning'}</span>}
 <span className="text-[9px] font-bold ">{row.condition ? 'OK' : row.badLabel}</span>
 </div>
 </div>
 );
 })}
 </div>
 </div>
 </div>

 {/* EFEITO TESOURA */}
 {results.efeitoTesoura && (
 <div className="p-6 rounded-xl border-2 border-rose-300 bg-rose-50 flex gap-4 items-start">
 <span className="material-symbols-outlined text-rose-600 text-2xl notranslate normal-case mt-0.5">content_cut</span>
 <div>
 <p className="text-[10px] font-bold text-rose-600 mb-1">Alerta — Possível Efeito Tesoura</p>
 <p className="text-sm text-rose-700 font-medium leading-relaxed normal-case">
 O Saldo de Tesouraria está muito negativo em relação ao CGL. Isso pode indicar que a empresa está financiando crescimento operacional com dívidas de curto prazo. Converta dívidas CP para LP ou aporte capital próprio.
 </p>
 </div>
 </div>
 )}

 {/* DETALHAMENTO */}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
 <div className="card p-6 space-y-5">
 <p className="text-[10px] font-bold text-slate-400 ">Composição do Capital de Giro</p>
 {[
 { label: 'Ativo Circulante Operacional (ACO)', value: results.aco, color: 'text-blue-600' },
 { label: '(−) Passivo Circulante Operacional (PCO)', value: results.pco, color: 'text-orange-600' },
 { label: '= NCG', value: results.ncg, color: signColor(results.ncg, false), bold: true },
 { label: 'Ativo Circulante Financeiro (ACF)', value: results.acf, color: 'text-emerald-600' },
 { label: '(−) Passivo Circulante Financeiro (PCF)', value: results.pcf, color: 'text-rose-600' },
 { label: '= ST (ACF − PCF)', value: results.st, color: signColor(results.st, true), bold: true },
 { label: 'Capital de Giro Bruto (AC Total)', value: results.cgb, color: 'text-slate-700' },
 { label: '(−) Passivo Circulante Total (PC)', value: results.pc, color: 'text-slate-500' },
 { label: '= CGL', value: results.cgl, color: signColor(results.cgl, true), bold: true },
 ].map((r, i) => (
 <div key={i} className={`flex justify-between items-center ${r.bold ? 'pt-3 border-t border-slate-100' : ''}`}>
 <span className="text-[10px] font-bold text-slate-400 normal-case">{r.label}</span>
 <span className={`text-sm font-bold ${r.color}`}>{formatCurrency(r.value)}</span>
 </div>
 ))}
 </div>

 <div className="card p-6 space-y-5">
 <p className="text-[10px] font-bold text-slate-400 ">Indicadores de Eficiência do Capital de Giro</p>
 {results.gcg !== null ? (
 <div className="space-y-4">
 <div className="p-4 rounded-xl bg-blue-50 border border-blue-100 space-y-1">
 <p className="text-[10px] font-bold text-blue-500 ">Giro do Capital de Giro (GCG)</p>
 <p className="text-2xl font-bold text-blue-600">{results.gcg.toFixed(2)}×</p>
 <p className="text-[10px] text-slate-400 normal-case">Receita Líquida ÷ CGL</p>
 </div>
 {results.rcg !== null && (
 <div className="p-4 rounded-xl bg-violet-50 border border-violet-100 space-y-1">
 <p className="text-[10px] font-bold text-violet-500 ">Rentabilidade do CG (RCG)</p>
 <p className="text-2xl font-bold text-violet-600">{results.rcg.toFixed(2)}%</p>
 <p className="text-[10px] text-slate-400 normal-case">Lucro Operacional ÷ CGL × 100</p>
 </div>
 )}
 {results.cgr !== null && (
 <div className="p-4 rounded-xl bg-orange-50 border border-orange-100 space-y-1">
 <p className="text-[10px] font-bold text-orange-500 ">Capital de Giro sobre Receita (CGR)</p>
 <p className="text-2xl font-bold text-orange-600">{results.cgr.toFixed(2)}%</p>
 <p className="text-[10px] text-slate-400 normal-case">NCG ÷ Receita Líquida × 100</p>
 </div>
 )}
 </div>
 ) : (
 <div className="flex flex-col items-center justify-center py-10 bg-slate-50/50 rounded-xl border-2 border-dashed border-slate-200 gap-4 group hover:bg-white transition-all">
 <div className="size-12 bg-white rounded-xl shadow-md flex items-center justify-center group-hover:scale-110 transition-transform">
 <span className="material-symbols-outlined text-slate-300">query_stats</span>
 </div>
 <div className="text-center space-y-1">
 <p className="text-[11px] font-bold text-slate-500 ">Indicadores Desativados</p>
 <p className="text-[10px] text-slate-400 normal-case italic px-6">Preencha o faturamento e lucro operacional para liberar as análises de eficiência.</p>
 </div>
 </div>
 )}
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!results && (
 <div className="mt-12 flex flex-col items-center justify-center p-20 bg-slate-50 rounded-[40px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center shadow-md mb-8 group-hover:-translate-y-2 transition-transform">
 <span className="material-symbols-outlined text-6xl text-violet-600">pie_chart</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Preencha os ativos e passivos<br />para revelar sua saúde financeira
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}
