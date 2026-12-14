// ============================================================
// MÓDULO: PESSOAL - Calculadoras do Módulo Pessoal & Folha
// ============================================================

import { useState, useEffect } from 'react';
import {
 ArrowLeft, ArrowRight, Calculator, Check, Database, Printer,
 CheckCircle2, XCircle, Info, AlertTriangle, ChevronDown, ChevronUp,
 ChevronLeft, ChevronRight, TrendingDown, FileText, Calendar, Filter,
 Trash2, Download, ListFilter, Eye, User, Trophy, History,
 Users, Gavel, PlusCircle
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
 handleCurrencyInputChange, maskCNPJ, maskCPF, maskCEP,
 calcularIRRF2026Mensal
} from './utils';

// === CONSTANTES PESSOAL ===
const SALARIO_MINIMO_2026 = 1621.00;
const RAT_ALQ: Record<string, number> = { leve: 0.01, medio: 0.02, grave: 0.03 };
const INSALUB_RATES: Record<string, number> = { nao: 0, minimo: 0.10, medio: 0.20, maximo: 0.40 };


// Tabela INSS Férias 2026
const TABELA_INSS_FERIAS_2026 = [
 { limite: 1621.00, aliquota: 0.075 },
 { limite: 2902.84, aliquota: 0.090 },
 { limite: 4354.27, aliquota: 0.120 },
 { limite: 8475.55, aliquota: 0.140 },
];

function calcularINSSProgressivo(base: number): number {
 if (base > 8475.55) return 988.10;
 let inss = 0, ant = 0;
 for (const f of TABELA_INSS_FERIAS_2026) {
 if (base <= ant) break;
 inss += (Math.min(base, f.limite) - ant) * f.aliquota;
 ant = f.limite;
 if (base <= f.limite) break;
 }
 return inss;
}

// Helpers de Estabilidade Provisória
function estAddMeses(data: Date, meses: number): Date { const d = new Date(data); d.setMonth(d.getMonth() + meses); return d; }
function estSubMeses(data: Date, meses: number): Date { const d = new Date(data); d.setMonth(d.getMonth() - meses); return d; }

// ===========================================================
// CALCULADORA: Salário Líquido
// ===========================================================
export function SalarioLiquidoCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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
 const [funcionario, setFuncionario] = useState(initialData?.funcionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [salarioBruto, setSalarioBruto] = useState<string>(initialData?.salarioBruto ?? '');
 const [dependentes, setDependentes] = useState<string>(initialData?.dependentes ?? '');
 const [pensaoAlimenticia, setPensaoAlimenticia] = useState<string>(initialData?.pensaoAlimenticia ?? '');
 const [outrosDescontos, setOutrosDescontos] = useState<string>(initialData?.outrosDescontos ?? '');
 const [resultado, setResultado] = useState<{
 bruto: number;
 inss: number;
 irrf: number;
 dependentesDed: number;
 pensaoValor: number;
 outros: number;
 liquido: number;
 baseIRRF: number;
 aliqEfetiva: number;
 } | null>(null);

 const [isSaved, setIsSaved] = useState(false);

 // Autopreenchimento ao selecionar cliente
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 setCnpj(c.cnpj ?? '');
 }
 };

 const handleCurrencyInput = (value: string, setter: (v: string) => void) => {
 handleCurrencyInputChange(value, setter);
 };

 const calcular = (e?: React.FormEvent) => {
 if (e) e.preventDefault();
 const bruto = parseCurrency(salarioBruto);
 const pensaoValor = parseCurrency(pensaoAlimenticia);
 const outros = parseCurrency(outrosDescontos);

 if (bruto <= 0) {
 setResultado(null);
 return;
 }

 // INSS 2026
 let inss = 0;
 if (bruto <= 1621.00) {
 inss = bruto * 0.075;
 } else if (bruto <= 2902.84) {
 inss = bruto * 0.09 - 24.32;
 } else if (bruto <= 4354.27) {
 inss = bruto * 0.12 - 111.40;
 } else if (bruto <= 8475.55) {
 inss = bruto * 0.14 - 198.49;
 } else {
 inss = 988.09;
 }

 // IRRF 2026
 const deducaoDependentes = (parseInt(dependentes) || 0) * 189.59;
 const baseMensal = Math.max(0, bruto - inss - deducaoDependentes - pensaoValor);

 let irrf = calcularIRRF2026Mensal(baseMensal, bruto);
 let baseIRRF = baseMensal;

 const liquido = bruto - inss - irrf - outros;
 const aliqEfetiva = bruto > 0 ? ((inss + irrf) / bruto) * 100 : 0;

 setResultado({
 bruto,
 inss,
 irrf,
 dependentesDed: deducaoDependentes,
 pensaoValor,
 outros,
 liquido,
 baseIRRF,
 aliqEfetiva
 });
 setIsSaved(false);
 };

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 const detalhes: ReportData = {
 title: 'SALÁRIO LÍQUIDO',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: funcionario || 'Não Informado', cpf: cpf || 'Não Informado' },
 summary: {
 proventos: resultado.bruto,
 descontos: resultado.inss + resultado.irrf + resultado.outros,
 saldo: resultado.liquido
 },
 summaryCards: [
 { title: 'Salário Bruto', value: resultado.bruto, colorType: 'green', icon: 'trending_up' },
 { title: 'Total de Descontos', value: resultado.inss + resultado.irrf + resultado.outros, colorType: 'red', icon: 'trending_down' },
 { title: 'Salário Líquido Estimado', value: resultado.liquido, colorType: 'blue', icon: 'payments' },
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO",
 tableHeaders: ["Descrição da Verba", "Vencimentos (R$)", "Descontos (R$)"],
 tableRows: [
 ["Salário Bruto Base", formatNumber(resultado.bruto), "-"],
 ["▼ VERBAS DE DESCONTO REAL", "-", "-"],
 [
 "INSS (Tabela Vigente)",
 `Alíq. ref.: ${resultado.bruto <= 1621 ? '7,5%' : resultado.bruto <= 2902.84 ? '9%' : resultado.bruto <= 4354.27 ? '12%' : resultado.bruto <= 8475.55 ? '14%' : 'Teto'}`,
 formatNumber(resultado.inss)
 ],
 [
 "IRRF",
 `Alíq. ef.: ${resultado.aliqEfetiva.toFixed(2)}% | Base: ${formatNumber(resultado.baseIRRF)}`,
 formatNumber(resultado.irrf)
 ],
 ...(resultado.outros > 0 ? [
 ["Outros Descontos", "-", formatNumber(resultado.outros)]
 ] : []),
 ...( (resultado.dependentesDed > 0 || resultado.pensaoValor > 0) ? [
 ["▼ DEDUÇÕES DE BASE (ABATEM APENAS NO IRRF)", "-", "-"],
 ...(resultado.dependentesDed > 0 ? [
 ["Dedução Dependentes", `${parseInt(dependentes)||0} dep. x R$ 189,59`, formatNumber(resultado.dependentesDed)]
 ] : []),
 ...(resultado.pensaoValor > 0 ? [
 ["Pensão Alimentícia", "-", formatNumber(resultado.pensaoValor)]
 ] : [])
 ] : [])
 ],
 notes: "Atenção: Esta é uma simulação gerencial de salário líquido. O valor final pode sofrer pequenas variações no holerite oficial devido a arredondamentos de sistema folha, faltas, atrasos ou descontos sindicais específicos.",
 reference: 'SL-SIM-2026'
 };

 logSimulation({
 client: funcionario || nomeEmpresa || 'Simulação Avulsa',
 type: 'Salário Líquido',
 module: 'pessoal',
 value: resultado.liquido,
 action: 'Simulação Salva',
 calculatorId: 'salario-liquido',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpj, funcionario, cpf, salarioBruto, dependentes, pensaoAlimenticia, outrosDescontos }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 const data: ReportData = {
 title: 'SALÁRIO LÍQUIDO',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: funcionario || 'Não Informado', cpf: cpf || 'Não Informado' },
 summary: {
 proventos: resultado.bruto,
 descontos: resultado.inss + resultado.irrf + resultado.outros,
 saldo: resultado.liquido
 },
 summaryCards: [
 { title: 'Salário Bruto', value: resultado.bruto, colorType: 'green', icon: 'trending_up' },
 { title: 'Total de Descontos', value: resultado.inss + resultado.irrf + resultado.outros, colorType: 'red', icon: 'trending_down' },
 { title: 'Salário Líquido Estimado', value: resultado.liquido, colorType: 'blue', icon: 'payments' },
 ],
 tableTitle: "DEMONSTRATIVO DE SALÁRIO LÍQUIDO",
 tableHeaders: ["Descrição da Verba", "Alíquota / Referência", "Descontos (R$)"],
 tableRows: [
 ["Salário Bruto Base", "-", formatNumber(resultado.bruto)],
 ["▼ VERBAS DE DESCONTO REAL", "-", "-"],
 [
 "INSS (Tabela Progressiva 2026)",
 resultado.bruto <= 1621 ? '7,5% (1ª faixa)' : resultado.bruto <= 2902.84 ? '9% (2ª faixa)' : resultado.bruto <= 4354.27 ? '12% (3ª faixa)' : resultado.bruto <= 8475.55 ? '14% (4ª faixa)' : 'Teto R$ 988,09',
 formatNumber(resultado.inss)
 ],
 [
 "IRRF (Tabela Mensal 2026)",
 `Alíq. ef. ${resultado.aliqEfetiva.toFixed(2)}% | Base: ${formatNumber(resultado.baseIRRF)}`,
 formatNumber(resultado.irrf)
 ],
 ...(resultado.outros > 0 ? [
 ["Outros Descontos", "-", formatNumber(resultado.outros)]
 ] : []),
 ...( (resultado.dependentesDed > 0 || resultado.pensaoValor > 0) ? [
 ["▼ DEDUÇÕES DE BASE (ABATEM APENAS NO IRRF)", "-", "-"],
 ...(resultado.dependentesDed > 0 ? [
 ["Dedução Dependentes", `${parseInt(dependentes)||0} dep. × R$ 189,59`, formatNumber(resultado.dependentesDed)]
 ] : []),
 ...(resultado.pensaoValor > 0 ? [
 ["Pensão Alimentícia", "-", formatNumber(resultado.pensaoValor)]
 ] : [])
 ] : [])
 ],
 notes: "Atenção: Esta é uma simulação gerencial de salário líquido. O valor final pode sofrer pequenas variações no holerite oficial devido a arredondamentos de sistema folha, faltas, atrasos ou descontos sindicais específicos.",
 reference: 'SL-SIM-2026'
 };
 onNavigate('report', data);
 };

 return (
 <div className="max-w-5xl mx-auto">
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
 <h1 className="heading-2">Salário Líquido</h1>
 <div className="flex items-center gap-2 mt-1">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">Pessoal & Folha</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Valor Salarial a Receber</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SELETOR DE CLIENTE */}
 <section className="space-y-3">
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />
 </section>

 {/* SEÇÃO 1: DADOS DA EMPRESA */}
 <section className="space-y-8 pt-6 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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

 {/* SEÇÃO 2: DADOS DO FUNCIONÁRIO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados do Funcionário</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nome Completo</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all placeholder:text-slate-400"
 value={funcionario}
 onChange={(e) => setFuncionario(e.target.value)}
 placeholder="Ex.: João da Silva"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={cpf}
 onChange={(e) => setCpf(maskCPF(e.target.value))}
 placeholder="000.000.000-00"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: RENDIMENTOS E DEPENDENTES */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados para Cálculo</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="lg:col-span-2 space-y-2">
 <label className="block text-xs font-medium">Salário Bruto Mensal</label>
 <input
 type="text"
 required
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: R$ 3.500,00"
 value={salarioBruto}
 onChange={(e) => handleCurrencyInput(e.target.value, setSalarioBruto)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Qtd. Dependentes</label>
 <input
 type="number"
 min="0"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="0"
 value={dependentes}
 onChange={(e) => setDependentes(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Pensão Alimentícia</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: R$ 500,00"
 value={pensaoAlimenticia}
 onChange={(e) => handleCurrencyInput(e.target.value, setPensaoAlimenticia)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: OUTROS DESCONTOS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Outros Descontos</h3>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Total de Descontos Diversos</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: R$ 100,00"
 value={outrosDescontos}
 onChange={(e) => handleCurrencyInput(e.target.value, setOutrosDescontos)}
 />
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

 {/* DASHBOARD DE RESULTADOS NA TELA */}
 <div className="lg:col-span-12">
 <AnimatePresence>
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/30 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Valor Salário Líquido</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.liquido)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-blue-50 rounded-full text-[11px] font-bold text-blue-600 border border-blue-200 shadow-sm flex items-center gap-2">
 <span className="material-symbols-outlined text-[14px]">verified</span>
 Alíquota Efetiva: {resultado.aliqEfetiva.toFixed(2)}%
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS */}
 <div className="flex flex-wrap gap-4 mt-8">
 <div className="flex-1 min-w-[200px] p-8 bg-white rounded-lg border border-slate-100 hover:border-blue-200:border-blue-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Salário Bruto
 </p>
 <p className="text-l font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.bruto)}</p>
 </div>
 <div className="flex-1 min-w-[200px] p-8 bg-white rounded-lg border border-slate-100 hover:border-blue-200:border-blue-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
 Total Descontos
 </p>
 <p className="text-l font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.bruto - resultado.liquido)}</p>
 </div>
 <div className="flex-1 min-w-[200px] p-8 bg-white rounded-lg border border-slate-100 hover:border-blue-200:border-blue-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
 Base IRRF
 </p>
 <p className="text-l font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.baseIRRF)}</p>
 </div>
 <div className="flex-1 min-w-[200px] p-8 bg-white rounded-lg border border-slate-100 hover:border-blue-200:border-blue-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
 Dep. Abatidos
 </p>
 <p className="text-l font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.dependentesDed)}</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA DE CÁLCULO */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-slate-400">list_alt</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center group">
 <span 
 className="text-[10px] font-bold text-slate-400 flex items-center gap-1 cursor-help"
 title="Cálculo progressivo (2026). Alíquota máx. de 14% ou teto."
 >
 INSS Retido <Info size={12} className="text-slate-300" />
 </span>
 <span className="text-sm font-bold text-slate-600">-{formatCurrency(resultado.inss)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">IRRF Mensal</span>
 <span className="text-sm font-bold text-slate-600">-{formatCurrency(resultado.irrf)}</span>
 </div>
 {resultado.outros > 0 && (
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-400 ">Outros Descontos</span>
 <span className="text-sm font-bold text-slate-600">-{formatCurrency(resultado.outros)}</span>
 </div>
 )}
 </div>

 <div className="pt-8 border-t border-slate-200">
 <div className="flex flex-col gap-2">
 <span className="text-[11px] font-bold text-slate-400 ">Total Descontado</span>
 <span className="text-3xl font-bold text-blue-600">{formatCurrency(resultado.bruto - resultado.liquido)}</span>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100 flex gap-4">
 <span className="material-symbols-outlined text-blue-500 text-[20px]">help_outline</span>
 <div>
 <span className="text-[10px] font-bold text-blue-600 block mb-2">Dica Financeira</span>
 <p className="text-[10px] leading-relaxed text-blue-700 font-medium italic normal-case">
 O desconto total apurado representa <strong>{((resultado.bruto - resultado.liquido) / resultado.bruto * 100).toFixed(1)}%</strong> do seu salário bruto. Planeje seus gastos fixos com base no valor líquido.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!resultado && (
 <div className="mt-12 flex flex-col items-center justify-center p-20 bg-slate-50 rounded-[80px] border-4 border-dashed border-slate-200 transition-all opacity-40">
 <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center shadow-sm mb-8">
 <span className="material-symbols-outlined text-5xl text-slate-300">savings</span>
 </div>
 <p className="text-xs font-bold tracking-[0.4em] text-slate-400 text-center">Informe os rendimentos para gerar o cálculo</p>
 </div>
 )}
 </div>
 </div>
 </div >
 );
}

// ===========================================================
// CALCULADORA: IRRF Mensal
// ===========================================================
export function IrrfMensalCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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
 const [funcionario, setFuncionario] = useState(initialData?.funcionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');

 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };

 // 1. Campos
 const [rendimentos, setRendimentos] = useState<string>(initialData?.rendimentos ?? '');
 const [isSaved, setIsSaved] = useState(false);
 const [inss, setInss] = useState<string>(initialData?.inss ?? '');
 const [dependentes, setDependentes] = useState<number>(initialData?.dependentes ?? 0);
 const [pensao, setPensao] = useState<string>(initialData?.pensao ?? '');
 const [outrasDeducoes, setOutrasDeducoes] = useState<string>(initialData?.outrasDeducoes ?? '');

 const [resultado, setResultado] = useState<{
 bruto: number;
 inssValidado: number;
 dependentesValor: number;
 pensaoValor: number;
 outrasValor: number;
 totalDeducoesLegais: number;
 descontoSimplificado: number;
 deducaoAplicada: number;
 baseCalculoUtilizada: number;
 modeloVantajoso: string;
 impostoApurado: number;
 aliqEfetiva: number;
 faixaEnquadramento: string;
 parcelaDeduzir: number;
 aliquota: number;
 } | null>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 const bruto = parseCurrency(rendimentos);
 if (bruto <= 0) {
 setResultado(null);
 return;
 }

 const varInss = parseCurrency(inss);
 const varPensao = parseCurrency(pensao);
 const varOutras = parseCurrency(outrasDeducoes);

 // Regra RFB
 const valorDependente = 189.59;
 const dependentesTotal = dependentes * valorDependente;

 const totalDeducoesLegais = varInss + dependentesTotal + varPensao + varOutras;
 const descontoSimplificadoMensal = 607.20;

 let modeloVantajoso = 'Legal';
 let deducaoAplicada = totalDeducoesLegais;

 if (descontoSimplificadoMensal > totalDeducoesLegais) {
 modeloVantajoso = 'Simplificada';
 deducaoAplicada = descontoSimplificadoMensal;
 }

 const baseCalculoFinal = Math.max(0, bruto - deducaoAplicada);

 const impostoDevido = calcularIRRF2026Mensal(baseCalculoFinal, bruto);
 const aliqEfetiva = bruto > 0 ? (impostoDevido / bruto) * 100 : 0;

 // Extrair para UI a alíquota da tabela progressiva
 let aliquota = 0;
 let parcelaDeduzir = 0;
 if (baseCalculoFinal <= 2428.80) { aliquota = 0; parcelaDeduzir = 0; }
 else if (baseCalculoFinal <= 2826.65) { aliquota = 7.5; parcelaDeduzir = 182.16; }
 else if (baseCalculoFinal <= 3751.05) { aliquota = 15.0; parcelaDeduzir = 394.16; }
 else if (baseCalculoFinal <= 4664.68) { aliquota = 22.5; parcelaDeduzir = 675.49; }
 else { aliquota = 27.5; parcelaDeduzir = 908.73; }

 setResultado({
 bruto,
 inssValidado: varInss,
 dependentesValor: dependentesTotal,
 pensaoValor: varPensao,
 outrasValor: varOutras,
 totalDeducoesLegais,
 descontoSimplificado: descontoSimplificadoMensal,
 deducaoAplicada,
 baseCalculoUtilizada: baseCalculoFinal,
 modeloVantajoso,
 impostoApurado: impostoDevido,
 aliqEfetiva,
 faixaEnquadramento: aliquota > 0 ? `${aliquota}%` : 'Isento',
 parcelaDeduzir,
 aliquota
 });
 setIsSaved(false);
 };


 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'IRRF MENSAL',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: funcionario || 'Não Informado', cpf: cpf || 'Não Informado' },
 summary: {
 proventos: resultado?.bruto || 0,
 descontos: resultado?.impostoApurado || 0,
 saldo: (resultado?.bruto || 0) - (resultado?.impostoApurado || 0)
 },
 summaryCards: [
 { title: 'Rendimento Tributável', value: resultado?.bruto || 0, colorType: 'green', icon: 'trending_up' },
 { title: 'Base de Cálculo Utilizada', value: resultado?.baseCalculoUtilizada || 0, colorType: 'neutral', icon: 'analytics', subtitle: resultado?.modeloVantajoso || '' },
 { title: 'IRRF a Reter', value: resultado?.impostoApurado || 0, colorType: 'red', icon: 'payments' }
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO",
 tableHeaders: ["Descrição da Verba", "Referência", "Valor (R$)"],
 tableRows: [
 ["Rendimento Bruto (Tributável)", "-", formatNumber(resultado?.bruto || 0)],
 ["Dedução: INSS Retido", resultado && resultado.bruto > 0 ? `Alíq. ef.: ${((resultado.inssValidado / resultado.bruto) * 100).toFixed(2)}%` : '-', formatNumber(resultado?.inssValidado || 0)],
 [`Dedução: Dependentes (${dependentes})`, "-", formatNumber(resultado?.dependentesValor || 0)],
 ["Base de Cálculo Apurada", resultado?.modeloVantajoso || '-', formatNumber(resultado?.baseCalculoUtilizada || 0)],
 ["Alíquota Enquadrada na Tabela", `${resultado?.aliquota || 0}%`, "-"],
 ["Parcela a Deduzir do Imposto", "-", formatNumber(resultado?.parcelaDeduzir || 0)],
 ["TOTAL IMPOSTO A RETER (IRRF)", resultado ? `Alíq. ef.: ${resultado.aliqEfetiva.toFixed(2)}%` : '-', formatNumber(resultado?.impostoApurado || 0)]
 ],
 notes: "Atenção: Esta é uma simulação da retenção mensal na fonte (Antecipação). O valor exato pode variar caso o contribuinte possua outras fontes de renda não declaradas nesta simulação. Declaração sujeita ao Ajuste Anual.",
 reference: 'IRRF-2026-MENSAL'
 };
 };

 const handleSave = () => {
 if (!resultado) return;
 logSimulation({
 client: funcionario || nomeEmpresa || 'Simulação Avulsa',
 type: 'IRRF Mensal',
 module: 'fiscal',
 value: resultado.impostoApurado,
 action: 'Simulação Salva',
 calculatorId: 'irrf-mensal',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, funcionario, cpf, rendimentos, inss, dependentes, pensao, outrasDeducoes }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 onNavigate('report', getReportData());
 };

 return (
 <div className="max-w-5xl mx-auto">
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
 <h1 className="heading-2">IRRF Mensal</h1>
 <div className="flex items-center gap-2 mt-1">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">Pessoal & Folha</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Retenção na Fonte</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SELETOR DE CLIENTE */}
 <section className="space-y-3">
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />
 </section>

 {/* SEÇÃO 1: DADOS DA EMPRESA */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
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

 {/* SEÇÃO 2: DADOS DO FUNCIONÁRIO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados do Funcionário</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Contribuinte</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex.: João da Silva"
 value={funcionario}
 onChange={(e) => setFuncionario(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="000.000.000-00"
 value={cpf}
 onChange={(e) => setCpf(maskCPF(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: VALORES BRUTOS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Rendimentos e Descontos Oficiais</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Rendimento Mensal (Bruto)</label>
 <input type="text"
 required
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 1.500,00"
 value={rendimentos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setRendimentos)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">INSS Retido (Mensal)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 1.500,00"
 value={inss}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setInss)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 4: DEDUÇÕES EXTRAS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Deduções Adicionais</h3> </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
 <div className="space-y-2">
 <div className="flex items-center justify-between mb-2 ml-1">
 <label className="block text-xs font-bold text-slate-500">Dependentes</label>
 <Users size={16} className="text-slate-300" />
 </div>
 <input type="number"
 min="0"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 10"
 value={dependentes}
 onChange={(e) => setDependentes(parseInt(e.target.value) || 0)}
 />
 <p className="text-[9px] text-slate-400 font-bold italic ml-1">Abatimento: R$ 189,59/cada</p>
 </div>

 <div className="space-y-2">
 <div className="flex items-center justify-between mb-2 ml-1">
 <label className="block text-xs font-bold text-slate-500">Pensão Judicial</label>
 <Gavel size={16} className="text-slate-300" />
 </div>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 1.500,00"
 value={pensao}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setPensao)}
 />
 </div>

 <div className="space-y-2">
 <div className="flex items-center justify-between mb-2 ml-1">
 <label className="block text-xs font-bold text-slate-500">Outros (PGBL/Fundos)</label>
 <PlusCircle size={16} className="text-slate-300" />
 </div>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 1.500,00"
 value={outrasDeducoes}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setOutrasDeducoes)}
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

 {/* DASHBOARD DE RESULTADOS NA TELA */}
 <div className="lg:col-span-12">
 <AnimatePresence>
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-[60px] p-12 md:p-20 shadow-2xl relative overflow-hidden text-slate-800 leading-none mt-12"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">Valor IRRF Mensal</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.impostoApurado)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500 flex items-center gap-2">
 <span className="material-symbols-outlined text-[14px] text-blue-600">info</span>
 Fator: {resultado.faixaEnquadramento}
 </div>
 {resultado.impostoApurado > 0 && (
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-blue-600 font-bold flex items-center gap-2">
 ⚠ Antecipação Devida
 </div>
 )}
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Base Tributável
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.bruto)}</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
 Deduções Totais
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.deducaoAplicada)}</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Base Cálculo
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.baseCalculoUtilizada)}</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Aliq. Efetiva
 </p>
 <p className="text-xl font-bold text-blue-600 group-hover:text-blue-600:text-blue-400 transition-colors">{resultado.aliqEfetiva.toFixed(2)}%</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">history_edu</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="p-6 rounded-xl bg-white border border-slate-100 flex items-center justify-between">
 <div>
 <span className="text-[10px] font-bold text-slate-400 leading-none block">Modelo Aplicado</span>
 <p className="text-lg font-bold text-slate-900 leading-none mt-2">{resultado.modeloVantajoso}</p>
 </div>
 <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
 <Check className="text-blue-600 w-5 h-5" />
 </div>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">INSS + Dep. + Pensão</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(resultado.totalDeducoesLegais)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 ">Desconto Simplificado</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(resultado.descontoSimplificado)}</span>
 </div>
 </div>

 <div className="pt-8 border-t border-slate-200">
 <div className="flex flex-col gap-2">
 <span className="text-[11px] font-bold text-blue-600 ">Dedução Aplicada</span>
 <span className="text-3xl font-bold text-blue-600">{formatCurrency(resultado.deducaoAplicada)}</span>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100 flex gap-4 shadow-sm transition-all group">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <div>
 <span className="text-[10px] font-bold text-blue-600 block mb-2">Conclusão Fiscal</span>
 <p className="text-[10px] leading-relaxed text-blue-900 font-medium italic normal-case">
 O modelo <strong>{resultado.modeloVantajoso}</strong> resultou em carga tributária reduzida para uma alíquota efetiva de <strong>{resultado.aliqEfetiva.toFixed(2)}%</strong>.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!resultado && (
 <div className="mt-12 flex flex-col items-center justify-center p-20 bg-slate-50 rounded-[80px] border-4 border-dashed border-slate-200 transition-all opacity-40">
 <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center shadow-sm mb-8">
 <span className="material-symbols-outlined text-5xl text-slate-300">calculate</span>
 </div>
 <p className="text-xs font-bold tracking-[0.4em] text-slate-400 text-center">Informe os rendimentos para gerar a simulação</p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
};

// ===========================================================
// CALCULADORA: Rescisão — Constantes
// ===========================================================
const RESC_TABELA_INSS = [
 { limite: 1621.00, aliquota: 0.075 },
 { limite: 2902.84, aliquota: 0.090 },
 { limite: 4354.27, aliquota: 0.120 },
 { limite: 8475.55, aliquota: 0.140 },
] as const;

const RESC_DESCONTO_SIMPLIFICADO_IRRF_2026 = 607.20;

const rescRound = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function rescAddDays(date: Date, days: number) {
 const result = new Date(date);
 result.setDate(result.getDate() + days);
 return result;
}

function rescAddMonths(date: Date, months: number) {
 const day = date.getDate();
 const result = new Date(date.getFullYear(), date.getMonth() + months, 1);
 const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
 result.setDate(Math.min(day, lastDay));
 return result;
}

function rescAddYears(date: Date, years: number) {
 const result = new Date(date);
 result.setFullYear(result.getFullYear() + years);
 return result;
}

function rescDaysInclusive(start: Date, end: Date) {
 if (end < start) return 0;
 return Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
}

function rescCount13Avos(start: Date, end: Date, year: number) {
 let avos = 0;
 for (let month = 0; month < 12; month++) {
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0);
  const periodStart = start > monthStart ? start : monthStart;
  const periodEnd = end < monthEnd ? end : monthEnd;
  if (rescDaysInclusive(periodStart, periodEnd) >= 15) avos++;
 }
 return avos;
}

function rescCountFeriasAvos(admission: Date, projectedEnd: Date) {
 let completedYears = projectedEnd.getFullYear() - admission.getFullYear();
 if (rescAddYears(admission, completedYears) > projectedEnd) completedYears--;
 const acquisitionStart = rescAddYears(admission, Math.max(0, completedYears));
 let fullMonths = 0;
 while (fullMonths < 12 && rescAddMonths(acquisitionStart, fullMonths + 1) <= projectedEnd) fullMonths++;
 const remainderStart = rescAddMonths(acquisitionStart, fullMonths);
 const remainderDays = rescDaysInclusive(remainderStart, projectedEnd);
 return Math.min(12, fullMonths + (remainderDays >= 15 ? 1 : 0));
}

const RESC_DIREITOS: Record<string, Record<string, boolean>> = {
 'sem-justa-causa': { decimo13: true, feriasProp: true, aviso: true, multa40: true, multa20: false, seguro: true },
 'pedido-demissao': { decimo13: true, feriasProp: true, aviso: false, multa40: false, multa20: false, seguro: false },
 'com-justa-causa': { decimo13: false, feriasProp: false, aviso: false, multa40: false, multa20: false, seguro: false },
 'rescisao-indireta': { decimo13: true, feriasProp: true, aviso: true, multa40: true, multa20: false, seguro: true },
 'termino-experiencia': { decimo13: true, feriasProp: true, aviso: false, multa40: false, multa20: false, seguro: false },
 'acordo-comum': { decimo13: true, feriasProp: true, aviso: true, multa40: false, multa20: true, seguro: false },
 'falecimento': { decimo13: true, feriasProp: true, aviso: false, multa40: false, multa20: false, seguro: false },
 'extincao-empresa': { decimo13: true, feriasProp: true, aviso: true, multa40: true, multa20: false, seguro: true },
};

const RESC_ALERTAS: Record<string, string[]> = {
 'com-justa-causa': ['Justa causa exige comprovação documental robusta', 'Recomendado instaurar processo administrativo antes da demissão', 'Empregado pode contestar a justa causa na Justiça do Trabalho', 'Trabalhador recebe apenas: saldo de salário + férias vencidas + 1/3'],
 'rescisao-indireta': ['Empregado deve notificar o empregador antes de rescindir', 'Empresa pode contestar na Justiça do Trabalho (CLT Art. 483)', 'Mesmos direitos da dispensa sem justa causa'],
 'acordo-comum': ['Acordo deve ser formalizado por escrito e homologado no sindicato', 'Aviso prévio limitado a 50% do valor normal (CLT Art. 484-A)', 'Multa FGTS limitada a 20% — não 40%', 'Empregado não tem direito ao seguro-desemprego'],
 'termino-experiencia': ['Término natural: sem aviso prévio e sem multa FGTS', 'Se a empresa não renovar ou efetivar, pode gerar direito a indenização', 'Contrato de experiência: máximo 90 dias, prorrogável apenas 1 vez (CLT Art. 445)'],
 'falecimento': ['Verbas rescisórias são pagas aos dependentes ou espólio', 'Não há incidência de multa FGTS — FGTS é liberado pelo INSS'],
};

const RESC_NATUREZA: Record<string, { label: string; tipo: 'salarial' | 'indenizatoria'; obs?: string }> = {
 saldo: { label: 'Saldo de Salário', tipo: 'salarial' },
 decimo13: { label: '13º Salário', tipo: 'salarial' },
 feriasProp: { label: 'Férias Prop. + 1/3', tipo: 'indenizatoria', obs: 'isenta INSS/IRRF' },
 feriasVenc: { label: 'Férias Vencidas + 1/3', tipo: 'indenizatoria', obs: 'isenta INSS/IRRF' },
 aviso: { label: 'Aviso Prévio Indenizado', tipo: 'indenizatoria', obs: 'isento INSS/IRRF; incide FGTS' },
 multa: { label: 'Multa FGTS', tipo: 'indenizatoria', obs: 'isenta INSS/IRRF' },
};

export function RescisaoSimulator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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
 const [nomeFuncionario, setNomeFuncionario] = useState<string>(initialData?.nomeFuncionario ?? '');
 const [cpfFuncionario, setCpfFuncionario] = useState<string>(initialData?.cpfFuncionario ?? '');
 const [cargoFuncionario, setCargoFuncionario] = useState<string>(initialData?.cargoFuncionario ?? '');

 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpjEmpresa(c.cnpj);
 }
 };
 const [salario, setSalario] = useState<string>(initialData?.salario ?? '');
 const [comissoes, setComissoes] = useState<string>(initialData?.comissoes ?? '');
 const [variaveisMes, setVariaveisMes] = useState<string>(initialData?.variaveisMes ?? '');
 const [salarioMesPago, setSalarioMesPago] = useState<string>(initialData?.salarioMesPago ?? 'nao');
 const [dataAdmissao, setDataAdmissao] = useState<string>(initialData?.dataAdmissao ?? '');
 const [dataDemissao, setDataDemissao] = useState<string>(initialData?.dataDemissao ?? '');
 const [motivo, setMotivo] = useState<string>(initialData?.motivo ?? 'sem-justa-causa');
 const [avisoPrevio, setAvisoPrevio] = useState<string>(initialData?.avisoPrevio ?? 'indenizado');
 const [feriasVencidas, setFeriasVencidas] = useState<string>(initialData?.feriasVencidas ?? 'nao');
 const [decimoTerceiroVencido, setDecimoTerceiroVencido] = useState<string>(initialData?.decimoTerceiroVencido ?? 'nao');
 const [decimoTerceiroPago, setDecimoTerceiroPago] = useState<string>(initialData?.decimoTerceiroPago ?? '');
 const [inss13Pago, setInss13Pago] = useState<string>(initialData?.inss13Pago ?? '');
 const [irrf13Pago, setIrrf13Pago] = useState<string>(initialData?.irrf13Pago ?? '');
 const [adiantamentos, setAdiantamentos] = useState<string>(initialData?.adiantamentos ?? '');
 const [saldoFGTS, setSaldoFGTS] = useState<string>(initialData?.saldoFGTS ?? '');
 const [fgtsPendente, setFgtsPendente] = useState<string>(initialData?.fgtsPendente ?? '');
 const [numeroRequerimentos, setNumeroRequerimentos] = useState<string>(initialData?.numeroRequerimentos ?? '1');
 const [resultado, setResultado] = useState<any>(null);
 const [isSaved, setIsSaved] = useState(false);

 // ─── HELPERS INTERNOS ────────────────────────────────────────────────────────
 const calcINSSProgressivo = (base: number): number => {
 const baseCalc = Math.min(base, 8475.55);
 let inss = 0, anterior = 0;
 for (const faixa of RESC_TABELA_INSS) {
 if (baseCalc <= anterior) break;
 inss += (Math.min(baseCalc, faixa.limite) - anterior) * faixa.aliquota;
 anterior = faixa.limite;
 if (baseCalc <= faixa.limite) break;
 }
 return Math.round(inss * 100) / 100;
 };

 const calcParcelaSeguro = (salMedio: number): number => {
 if (salMedio <= 1621.00) return salMedio;
 if (salMedio <= 2704.36) return 1621.00 + (salMedio - 1621.00) * 0.50;
 return 2162.68;
 };

 // ─── CÁLCULO PRINCIPAL ────────────────────────────────────────────────────────
 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 const sal = parseCurrency(salario);
 const mediaVariaveis = parseCurrency(comissoes);
 const variaveisNoMes = parseCurrency(variaveisMes);
 const baseRemuneracao = sal + mediaVariaveis;
 const fgts = parseCurrency(saldoFGTS);
 const fgtsDevidoForaDoSaldo = parseCurrency(fgtsPendente);
 const adiant = parseCurrency(adiantamentos);
 const valor13JaPago = parseCurrency(decimoTerceiroPago);
 const inss13JaPago = parseCurrency(inss13Pago);
 const irrf13JaPago = parseCurrency(irrf13Pago);
 const adm = new Date(dataAdmissao + 'T00:00:00');
 const dem = new Date(dataDemissao + 'T00:00:00');
 const dir = RESC_DIREITOS[motivo] ?? RESC_DIREITOS['sem-justa-causa'];

 if (isNaN(adm.getTime()) || isNaN(dem.getTime())) { alert("Por favor, preencha as datas corretamente."); return; }
 if (dem < adm) { alert("A data de demissão não pode ser anterior à data de admissão."); return; }

 // 1. Tempo de Serviço
 let anosCompletos = dem.getFullYear() - adm.getFullYear();
 const mDiff = dem.getMonth() - adm.getMonth();
 if (mDiff < 0 || (mDiff === 0 && dem.getDate() < adm.getDate())) anosCompletos--;
 anosCompletos = Math.max(0, anosCompletos);
 const mesesCalendario = (dem.getFullYear() - adm.getFullYear()) * 12 + (dem.getMonth() - adm.getMonth());
 const mesesTrabalhadosTotal = Math.max(0, mesesCalendario + (dem.getDate() >= adm.getDate() ? 1 : 0));

 // Saldo de salário: remuneração efetiva do mês, sem incorporar a média histórica.
 const diasNoMes = new Date(dem.getFullYear(), dem.getMonth() + 1, 0).getDate();
 const diasTrabalhadosMes = dem.getDate();
 const trabalhouMesCompleto = diasTrabalhadosMes === diasNoMes;
 const saldoFixo = trabalhouMesCompleto ? sal : sal * (Math.min(30, diasTrabalhadosMes) / 30);
 const valorSaldoSalario = salarioMesPago === 'sim' ? 0 : rescRound(saldoFixo + variaveisNoMes);

 // 3. Aviso Prévio (Lei 12.506/11)
 const diasAvisoTotais = Math.min(90, 30 + anosCompletos * 3);
 let valorAviso = 0;
 let descontoAviso = 0;

 if (dir.aviso && avisoPrevio === 'indenizado') {
 // CORREÇÃO 3 — aviso indenizado pelo empregador: valor correto por dias
 let val = rescRound((baseRemuneracao / 30) * diasAvisoTotais);
 if (motivo === 'acordo-comum') val = rescRound(val * 0.5); // PDT: 50%
 valorAviso = val;
 } else if (!dir.aviso && motivo === 'pedido-demissao' && avisoPrevio === 'nao-cumprido') {
 descontoAviso = rescRound((baseRemuneracao / 30) * diasAvisoTotais);
 }

 // Projeção do aviso para 13º e férias (apenas aviso indenizado pelo empregador).
 const diasProjecao = (dir.aviso && avisoPrevio === 'indenizado') ? diasAvisoTotais : 0;
 const dataProjetada = diasProjecao > 0 ? rescAddDays(dem, diasProjecao) : dem;

 // 5. 13º Salário
 const valor13Vencido = decimoTerceiroVencido === 'sim' ? baseRemuneracao : 0;
 let avos13 = 0;
 let avos13Trabalhados = 0;
 let avos13Projecao = 0;
 let valor13Devido = 0;
 let valor13Trabalhado = 0;
 let valor13SobreAviso = 0;
 let valor13Prop = 0;
 if (dir.decimo13) {
 const inicioAnoDemissao = new Date(dem.getFullYear(), 0, 1);
 const inicio13 = adm > inicioAnoDemissao ? adm : inicioAnoDemissao;
 avos13Trabalhados = rescCount13Avos(inicio13, dem, dem.getFullYear());
 let avosTotais = 0;
 for (let year = dem.getFullYear(); year <= dataProjetada.getFullYear(); year++) {
  const inicioAno = new Date(year, 0, 1);
  const fimAno = new Date(year, 11, 31);
  const inicioPeriodo = adm > inicioAno ? adm : inicioAno;
  const fimPeriodo = dataProjetada < fimAno ? dataProjetada : fimAno;
  avosTotais += rescCount13Avos(inicioPeriodo, fimPeriodo, year);
 }
 avos13 = avosTotais;
 avos13Projecao = Math.max(0, avos13 - avos13Trabalhados);
 valor13Trabalhado = rescRound((baseRemuneracao / 12) * avos13Trabalhados);
 valor13SobreAviso = rescRound((baseRemuneracao / 12) * avos13Projecao);
 valor13Devido = rescRound(valor13Trabalhado + valor13SobreAviso);
 valor13Prop = Math.max(0, rescRound(valor13Devido - valor13JaPago));
 }

 // 6. Férias
 // CORREÇÃO 2 — férias proporcionais com meses corretos do período aquisitivo
 const valorFeriasVencidas = feriasVencidas === 'sim' ? rescRound(baseRemuneracao * (4 / 3)) : 0;
 let avosFerias = 0;
 let valorFeriasProp = 0;
 if (dir.feriasProp) {
 avosFerias = rescCountFeriasAvos(adm, dataProjetada);
 valorFeriasProp = rescRound(baseRemuneracao * (avosFerias / 12) * (4 / 3));
 }

 // 8. Seguro-Desemprego — Tabela MTE 2026
 let temDireitoSeguro = false;
 let parcelasSeguro = 0;
 let valorParcelaSeguro = 0;
 let totalSeguro = 0;
 let motivoSemSeguro = '';
 if (!dir.seguro) {
 motivoSemSeguro = 'Motivo da dispensa não gera direito';
 } else if (mesesTrabalhadosTotal < 12) {
 motivoSemSeguro = 'Tempo insuficiente (mínimo 12 meses contínuos)';
 } else {
 temDireitoSeguro = true;
 const nReq = parseInt(numeroRequerimentos) || 1;
 let parcelas = mesesTrabalhadosTotal >= 24 ? 5 : 4;
 if (nReq === 2) parcelas = Math.max(3, parcelas - 1);
 if (nReq >= 3) parcelas = 3;
 parcelasSeguro = parcelas;
 valorParcelaSeguro = Math.round(calcParcelaSeguro(sal) * 100) / 100;
 totalSeguro = Math.round(valorParcelaSeguro * parcelasSeguro * 100) / 100;
 }

 // 9. Proventos totais
 const proventos = valorSaldoSalario + valor13Prop + valor13Vencido + valorFeriasProp + valorFeriasVencidas + valorAviso;

 // INSS: remuneração mensal e 13º são apurados em bases separadas.
 // Aviso e férias indenizadas não integram o salário de contribuição.
 const baseINSSSalario = valorSaldoSalario;
 const inssSalario = calcINSSProgressivo(baseINSSSalario);
 const baseINSS13Total = valor13Devido + valor13Vencido;
 const inss13DevidoTotal = calcINSSProgressivo(baseINSS13Total);
 const inss13Rescisao = Math.max(0, rescRound(inss13DevidoTotal - inss13JaPago));
 const baseINSS = baseINSSSalario + baseINSS13Total;
 const inssTotal = rescRound(inssSalario + inss13Rescisao);

 // IRRF 2026: salário e 13º em cálculos separados; aviso e férias indenizadas são isentos.
 const deducaoSalarioIRRF = Math.max(inssSalario, RESC_DESCONTO_SIMPLIFICADO_IRRF_2026);
 const baseIRRFSalario = Math.max(0, rescRound(valorSaldoSalario - deducaoSalarioIRRF));
 const irrfSalario = rescRound(calcularIRRF2026Mensal(baseIRRFSalario, valorSaldoSalario));
 const baseIRRF13 = Math.max(0, rescRound(baseINSS13Total - inss13DevidoTotal));
 const irrf13DevidoTotal = rescRound(calcularIRRF2026Mensal(baseIRRF13, baseINSS13Total));
 const irrf13Rescisao = Math.max(0, rescRound(irrf13DevidoTotal - irrf13JaPago));
 const baseIRRFCalc = baseIRRFSalario + baseIRRF13;
 const irrf = rescRound(irrfSalario + irrf13Rescisao);

 // FGTS: saldo informado + depósitos ainda devidos. A multa não incide sobre a
 // projeção do aviso indenizado (TST, Tema 255/OJ 42-II).
 const valor13TrabalhadoPendente = Math.max(0, rescRound(valor13Trabalhado - valor13JaPago));
 const valorPagoExcedente13Trabalhado = Math.max(0, rescRound(valor13JaPago - valor13Trabalhado));
 const valor13AvisoPendente = Math.max(0, rescRound(valor13SobreAviso - valorPagoExcedente13Trabalhado));
 const fgtsMesRescisao = rescRound(valorSaldoSalario * 0.08);
 const fgts13Rescisao = rescRound((valor13TrabalhadoPendente + valor13AvisoPendente + valor13Vencido) * 0.08);
 const fgtsAviso = rescRound(valorAviso * 0.08);
 const baseMultaFGTS = rescRound(fgts + fgtsDevidoForaDoSaldo + fgtsMesRescisao + (valor13TrabalhadoPendente + valor13Vencido) * 0.08);
 let multaFGTS = 0;
 if (dir.multa40) multaFGTS = rescRound(baseMultaFGTS * 0.40);
 else if (dir.multa20) multaFGTS = rescRound(baseMultaFGTS * 0.20);
 const totalFGTSConta = rescRound(fgts + fgtsDevidoForaDoSaldo + fgtsMesRescisao + fgts13Rescisao + fgtsAviso);
 const totalFGTSSaque = rescRound(totalFGTSConta + multaFGTS);

 const totalDescontos = inssTotal + irrf + descontoAviso + adiant;
 const liquido = proventos - totalDescontos;

 // Resumo fiscal
 const totalSalarial = valorSaldoSalario + valor13Prop + valor13Vencido;
 const totalIndenizatorio = valorFeriasProp + valorFeriasVencidas + valorAviso;

 setResultado({
 nome: nomeFuncionario, cpf: cpfFuncionario, cargo: cargoFuncionario,
 baseCalculo: baseRemuneracao, motivo,
 valorSaldoSalario, diasTrabalhadosMes, diasNoMes,
 valor13Prop, avos13, avos13Trabalhados, avos13Projecao, valor13Devido, valor13JaPago,
 valor13SobreAviso, valor13Vencido,
 valorFeriasProp, avosFerias,
 valorFeriasVencidas,
 valorAviso, descontoAviso, diasAviso: diasAvisoTotais,
 saldoFGTSInformado: fgts, fgtsPendente: fgtsDevidoForaDoSaldo, fgtsMesRescisao, fgts13Rescisao, fgtsAviso,
 baseMultaFGTS, multaFGTS, totalFGTSConta, totalFGTSSaque,
 parcelasSeguro, valorParcelaSeguro, totalSeguro, temDireitoSeguro, motivoSemSeguro,
 baseINSS, baseINSSSalario, baseINSS13: baseINSS13Total,
 inssSalario, inss13DevidoTotal, inss13JaPago, inss13Rescisao, inssTotal,
 baseIRRF: baseIRRFCalc, baseIRRFSalario, baseIRRF13,
 irrfSalario, irrf13DevidoTotal, irrf13JaPago, irrf13Rescisao, irrf,
 adiantamentos: adiant,
 totalDescontos, proventos, liquido,
 totalSalarial, totalIndenizatorio,
 alertas: RESC_ALERTAS[motivo] ?? [],
 dir,
 });
 setIsSaved(false);
 };

 const buildReportData = (forPrint = false): ReportData => {
 const od = forPrint ? (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })() : {};
 const r = resultado!;
 const tableRows: [string, string, string][] = [
 ['— VERBAS RESCISÓRIAS —', '', ''],
 ...(r.valorSaldoSalario > 0 ? [[`Saldo de Salário (${r.diasTrabalhadosMes}d / ${r.diasNoMes}d)`, formatCurrency(r.valorSaldoSalario), '-'] as [string, string, string]] : []),
 ...(r.dir.decimo13 && (r.valor13Prop + r.valor13Vencido) > 0 ? [[`13º a pagar (${r.avos13}/12; já pago ${formatCurrency(r.valor13JaPago)})`, formatCurrency(r.valor13Prop + r.valor13Vencido), '-'] as [string, string, string]] : []),
 ...(r.dir.feriasProp ? [[`Férias Proporcionais (${r.avosFerias}/12) + 1/3 [Indenizatória — isenta]`, formatCurrency(r.valorFeriasProp), '-'] as [string, string, string]] : []),
 ...(r.valorFeriasVencidas > 0 ? [['Férias Vencidas + 1/3 [Indenizatória — isenta]', formatCurrency(r.valorFeriasVencidas), '-'] as [string, string, string]] : []),
 ...(r.valorAviso > 0 ? [[`Aviso Prévio Indenizado (${r.diasAviso}d)${r.motivo === 'acordo-comum' ? ' — 50% PDT' : ''} [Indenizatória — isenta]`, formatCurrency(r.valorAviso), '-'] as [string, string, string]] : []),
 ['— DESCONTOS —', '', ''],
 ...(r.inssSalario > 0 ? [[`INSS mensal (base: ${formatCurrency(r.baseINSSSalario)})`, '-', formatCurrency(r.inssSalario)] as [string, string, string]] : []),
 ...(r.inss13Rescisao > 0 ? [[`INSS 13º a recolher (devido ${formatCurrency(r.inss13DevidoTotal)}; já retido ${formatCurrency(r.inss13JaPago)})`, '-', formatCurrency(r.inss13Rescisao)] as [string, string, string]] : []),
 ...(r.irrfSalario > 0 ? [[`IRRF mensal (base: ${formatCurrency(r.baseIRRFSalario)})`, '-', formatCurrency(r.irrfSalario)] as [string, string, string]] : []),
 ...(r.irrf13Rescisao > 0 ? [[`IRRF 13º a recolher (devido ${formatCurrency(r.irrf13DevidoTotal)}; já retido ${formatCurrency(r.irrf13JaPago)})`, '-', formatCurrency(r.irrf13Rescisao)] as [string, string, string]] : []),
 ...(r.descontoAviso > 0 ? [['Desconto Aviso Prévio Não Cumprido', '-', formatCurrency(r.descontoAviso)] as [string, string, string]] : []),
 ...(r.adiantamentos > 0 ? [['Adiantamentos / Vales', '-', formatCurrency(r.adiantamentos)] as [string, string, string]] : []),
 ['— RESUMO FISCAL —', '', ''],
 ['Total Tributável (salário + 13º)', formatCurrency(r.totalSalarial), ''],
 ['Total Indenizatório (férias + aviso)', formatCurrency(r.totalIndenizatorio), ''],
 ['FGTS devido ainda fora do saldo', formatCurrency(r.fgtsPendente), ''],
 ['FGTS sobre mês da rescisão', formatCurrency(r.fgtsMesRescisao), ''],
 ['FGTS sobre 13º pendente', formatCurrency(r.fgts13Rescisao), ''],
 ['FGTS sobre aviso indenizado', formatCurrency(r.fgtsAviso), ''],
 [`Multa FGTS ${r.dir.multa20 ? '20%' : r.dir.multa40 ? '40%' : '0%'}`, formatCurrency(r.multaFGTS), ''],
 ['LÍQUIDO RESCISÓRIO', formatCurrency(r.liquido), ''],
 ];
 return {
 title: 'Rescisão Trabalhista',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || '' },
 employee: { name: r.nome || 'Não informado', cpf: r.cpf || 'Não informado', role: r.cargo || 'Não informado' },
 reference: 'RES-' + new Date().getFullYear(),
 summary: { proventos: r.proventos, descontos: r.totalDescontos, saldo: r.liquido },
 summaryCards: [
 { title: 'Total Vencimentos', value: r.proventos, subtitle: 'Créditos totais', colorType: 'blue', icon: 'trending_up' },
 { title: 'Líquido Rescisório', value: r.liquido, subtitle: 'Saldo a receber', colorType: 'blue', icon: 'payments' },
 { title: 'Total Descontos', value: r.totalDescontos, subtitle: 'Débitos totais', colorType: 'blue', icon: 'trending_down' },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Descrição da Verba', 'Proventos (R$)', 'Descontos (R$)'],
 tableRows,
 notes: 'Nota: Simulação gerencial — não substitui o TRCT/eSocial. INSS mensal e do 13º calculados separadamente pela tabela progressiva 2026. IRRF pela tabela e redução do ano-calendário 2026. Aviso prévio e férias indenizadas são isentos de INSS/IRRF. O FGTS final pode variar pela atualização monetária do extrato.',
 customFooterCards: [
 { title: 'FGTS + Multa', value: r.totalFGTSSaque, subtitle: `Conta ${formatCurrency(r.totalFGTSConta)} + multa ${formatCurrency(r.multaFGTS)}`, colorType: 'blue', icon: 'account_balance_wallet' },
 { title: 'Seguro-Desemprego', value: r.temDireitoSeguro ? `${r.parcelasSeguro} parcelas` : 'Sem Direito', subtitle: r.temDireitoSeguro ? `≈ ${formatCurrency(r.totalSeguro)}` : r.motivoSemSeguro, colorType: 'blue', icon: 'history_edu' },
 ],
 };
 };

 const handleSave = () => {
 if (!resultado) return;
 logSimulation({ client: resultado.nome || nomeFuncionario || nomeEmpresa || 'Simulação Avulsa', type: 'Rescisão TRCT', module: 'pessoal', value: resultado.liquido, action: 'Simulação Salva', calculatorId: 'rescisao-sim', detalhesCalculo: buildReportData(false), inputData: { nomeEmpresa, cnpjEmpresa, nomeFuncionario, cpfFuncionario, cargoFuncionario, salario, comissoes, variaveisMes, salarioMesPago, dataAdmissao, dataDemissao, motivo, avisoPrevio, feriasVencidas, decimoTerceiroVencido, decimoTerceiroPago, inss13Pago, irrf13Pago, adiantamentos, saldoFGTS, fgtsPendente, numeroRequerimentos } });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => { if (!resultado) return; onNavigate('report', buildReportData(true)); };

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO SIMULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Rescisão Trabalhista</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">Pessoal & Folha</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Verbas Rescisórias</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SELETOR DE CLIENTE */}
 <section className="space-y-3">
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />
 </section>

 {/* SEÇÃO 1: IDENTIFICAÇÃO DA EMPRESA */}
 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: DADOS DO FUNCIONÁRIO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados do Funcionário</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nome Completo</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all placeholder:text-slate-400"
 value={nomeFuncionario}
 onChange={(e) => setNomeFuncionario(e.target.value)}
 placeholder="Ex.: João da Silva"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={cpfFuncionario}
 onChange={(e) => setCpfFuncionario(maskCPF(e.target.value))}
 placeholder="000.000.000-00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Cargo / Função</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all placeholder:text-slate-400"
 value={cargoFuncionario}
 onChange={(e) => setCargoFuncionario(e.target.value)}
 placeholder="Ex: Gerente de Vendas"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: HISTÓRICO CONTRATUAL E MOTIVO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados para Cálculo</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Salário Base (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={salario}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setSalario)}
 placeholder="R$ 0,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Média Variáveis (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={comissoes}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setComissoes)}
 placeholder="R$ 0,00"
 />
 <p className="text-[10px] text-slate-400">Informe a média mensal, não a soma de horas extras, comissões e adicionais do período.</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Variáveis devidas no mês da rescisão (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={variaveisMes}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setVariaveisMes)}
 placeholder="R$ 0,00"
 />
 <p className="text-[10px] text-slate-400">Entra somente no saldo salarial do mês; a média acima é usada em aviso, 13º e férias.</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Salário do mês da rescisão já foi pago?</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none"
 value={salarioMesPago}
 onChange={(e) => setSalarioMesPago(e.target.value)}
 >
 <option value="nao">Não — incluir no acerto</option>
 <option value="sim">Sim — não duplicar no TRCT</option>
 </select>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Data Admissão</label>
 <input
 type="date"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none"
 value={dataAdmissao}
 onChange={(e) => setDataAdmissao(e.target.value)}
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Data Demissão</label>
 <input
 type="date"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none"
 value={dataDemissao}
 onChange={(e) => setDataDemissao(e.target.value)}
 required
 />
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Motivo da Dispensa</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none appearance-none cursor-pointer"
 value={motivo}
 onChange={(e) => setMotivo(e.target.value)}
 >
 <option value="sem-justa-causa">Dispensa Sem Justa Causa</option>
 <option value="com-justa-causa">Dispensa Com Justa Causa</option>
 <option value="pedido-demissao">Pedido de Demissão</option>
 <option value="rescisao-indireta">Rescisão Indireta (CLT Art. 483)</option>
 <option value="termino-experiencia">Término de Contrato de Experiência</option>
 <option value="acordo-comum">Distrato — Acordo PDT (Lei 13.467/2017)</option>
 <option value="falecimento">Falecimento do Empregado</option>
 <option value="extincao-empresa">Extinção do Estabelecimento</option>
 </select>
 </div>
 {!['com-justa-causa', 'termino-experiencia', 'falecimento'].includes(motivo) && (
 <div className="space-y-2">
 <label className="block text-xs font-medium">
 {motivo === 'pedido-demissao' ? 'Aviso Prévio do Empregado' : 'Situação do Aviso Prévio'}
 </label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none appearance-none cursor-pointer"
 value={avisoPrevio}
 onChange={(e) => setAvisoPrevio(e.target.value)}
 >
 {motivo === 'pedido-demissao' ? (
 <>
 <option value="trabalhado">Trabalhado / Cumprido</option>
 <option value="nao-cumprido">Não Cumprido (será descontado)</option>
 </>
 ) : (
 <>
 <option value="indenizado">{motivo === 'acordo-comum' ? 'Indenizado — 50% (PDT)' : 'Indenizado pelo Empregador'}</option>
 <option value="trabalhado">Trabalhado / Cumprido</option>
 </>
 )}
 </select>
 </div>
 )}
 </div>

 {/* ALERTAS POR MOTIVO */}
 {RESC_ALERTAS[motivo] && (
 <div className="mt-4 p-4 bg-amber-50 rounded-xl border border-amber-200 space-y-2">
 <p className="text-[10px] font-bold text-amber-700 flex items-center gap-2">
 <span className="material-symbols-outlined text-[14px]">warning</span>Atenção Legal
 </p>
 {RESC_ALERTAS[motivo].map((alerta, i) => (
 <p key={i} className={`text-[11px] font-medium normal-case leading-relaxed ${alerta.startsWith('✅') ? 'text-emerald-700' : 'text-amber-700'}`}>{alerta}</p>
 ))}
 </div>
 )}
 </section>

 {/* SEÇÃO 4: OUTROS PARÂMETROS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-400">
 <span className="material-symbols-outlined font-bold">checklist</span>
 <h3 className="text-xs font-bold ">Parâmetros Adicionais</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Férias Vencidas?</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none"
 value={feriasVencidas}
 onChange={(e) => setFeriasVencidas(e.target.value)}
 >
 <option value="nao">Não</option>
 <option value="sim">Sim (1 Período)</option>
 </select>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">13º Vencido?</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none"
 value={decimoTerceiroVencido}
 onChange={(e) => setDecimoTerceiroVencido(e.target.value)}
 >
 <option value="nao">Não</option>
 <option value="sim">Sim (Ano Anterior)</option>
 </select>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">13º bruto já pago no ano (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={decimoTerceiroPago}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDecimoTerceiroPago)}
 placeholder="Inclua antecipações e quitação"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">INSS já retido no 13º (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={inss13Pago}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setInss13Pago)}
 placeholder="R$ 0,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">IRRF já retido no 13º (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={irrf13Pago}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setIrrf13Pago)}
 placeholder="R$ 0,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Saldo FGTS atualizado antes da rescisão (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={saldoFGTS}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setSaldoFGTS)}
 placeholder="Conforme extrato/FGTS Digital"
 />
 <p className="text-[10px] text-slate-400">A calculadora acrescentará FGTS do mês, 13º pendente e aviso indenizado.</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">FGTS devido ainda fora do saldo (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all"
 value={fgtsPendente}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFgtsPendente)}
 placeholder="Ex.: 13º ou mês anterior ainda não creditado"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Adiantamentos (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-500 focus:border-blue-500 transition-all placeholder:text-slate-300"
 value={adiantamentos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setAdiantamentos)}
 placeholder="Valores a descontar"
 />
 </div>
 {RESC_DIREITOS[motivo]?.seguro && (
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nº de Requerimentos ao Seguro-Desemprego</label>
 <select className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all outline-none" value={numeroRequerimentos} onChange={(e) => setNumeroRequerimentos(e.target.value)}>
 <option value="1">1º Requerimento</option>
 <option value="2">2º Requerimento</option>
 <option value="3">3º Requerimento ou mais</option>
 </select>
 </div>
 )}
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
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Valor Líquido a Receber</span>
 </div>
 <h2 className={`text-4xl md:text-5xl font-bold drop-shadow-sm leading-none text-blue-600`}>
 {formatCurrency(resultado.liquido)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-emerald-50 rounded-full text-[11px] font-bold text-emerald-600 border border-emerald-200 shadow-sm">
 Total Bruto: {formatCurrency(resultado.proventos)}
 </div>
 <div className="px-6 py-2 bg-slate-100 rounded-full text-[11px] font-bold text-slate-600 border border-slate-200 shadow-sm">
 Total Descontos: {formatCurrency(resultado.totalDescontos)}
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS */}
 <div className="flex flex-wrap gap-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 shadow-sm hover:border-blue-200:border-blue-500/50 transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>FGTS + Multa (Previsão)
 </p>
 <p className="text-xl font-bold text-blue-600">{formatCurrency(resultado.totalFGTSSaque)}</p>
 <p className="text-[10px] text-slate-400 mt-1 font-bold italic">
 Multa {resultado.dir.multa20 ? '20% — PDT' : resultado.dir.multa40 ? '40%' : 'não aplicável'}
 </p>
 </div>
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 shadow-sm hover:border-amber-200:border-amber-500/50 transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-3">Seguro-Desemprego</p>
 <p className="text-xl font-bold text-slate-900 group-hover:text-amber-600:text-amber-400 transition-colors">
 {resultado.temDireitoSeguro ? `${resultado.parcelasSeguro} Parcelas` : 'Sem Direito'}
 </p>
 <p className="text-[10px] text-slate-400 mt-1 font-bold italic">
 {resultado.temDireitoSeguro ? `≈ ${formatCurrency(resultado.totalSeguro)} total` : resultado.motivoSemSeguro}
 </p>
 </div>
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 shadow-sm hover:border-slate-300:border-slate-600 transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-3">Aviso Prévio</p>
 <p className="text-xl font-bold text-slate-900">{resultado.diasAviso} dias</p>
 <p className="text-[10px] text-slate-400 mt-1 font-bold italic">Lei 12.506/11</p>
 </div>
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 shadow-sm hover:border-emerald-200:border-emerald-600 transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-3">Total Indenizatório</p>
 <p className="text-xl font-bold text-emerald-600">{formatCurrency(resultado.totalIndenizatorio)}</p>
 <p className="text-[10px] text-slate-400 mt-1 font-bold italic">Isento INSS / IRRF</p>
 </div>
 </div>

 {/* ALERTAS LEGAIS */}
 {resultado.alertas.length > 0 && (
 <div className="mt-8 p-6 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
 <p className="text-[10px] font-bold text-amber-700 tracking-[0.3em] mb-3 flex items-center gap-2">
 <span className="material-symbols-outlined text-[16px]">warning</span>Atenção Legal — {resultado.motivo.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())}
 </p>
 {resultado.alertas.map((a: string, i: number) => (
 <p key={i} className={`text-[11px] font-medium normal-case leading-relaxed ${a.startsWith('✅') ? 'text-emerald-700' : 'text-amber-800'}`}>{a}</p>
 ))}
 </div>
 )}

 {/* EXPLICAÇÃO TÉCNICA */}
 <div className="p-10 bg-blue-50 border-2 border-blue-200 rounded-lg flex flex-col md:flex-row gap-8 items-start md:items-center shadow-sm">
 <div className="size-16 rounded-[22px] bg-blue-100 flex items-center justify-center shrink-0">
 <span className="material-symbols-outlined text-2xl font-bold text-blue-600">gavel</span>
 </div>
 <div className="space-y-2 text-blue-900">
 <h4 className="text-xs font-bold tracking-[0.2em] opacity-80 text-blue-600">Informativo Legal</h4>
 <p className="text-lg font-medium leading-relaxed italic Normal-case">
 Cálculos baseados na legislação vigente (2026). Os valores de FGTS e Seguro são estimativas externas que não transitam pelo caixa da empresa no ato da rescisão.
 </p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA DE CÁLCULO + RESUMO FISCAL */}
 <div className="w-full xl:w-[480px]">
 <div className="bg-slate-50 rounded-[40px] border border-slate-200 p-10 h-full space-y-8 shadow-sm">

 {/* MEMÓRIA DE CÁLCULO */}
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-emerald-600">receipt_long</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-3">
 {/* VERBAS SALARIAIS */}
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em] border-b border-slate-200 pb-1">Verbas Rescisórias</p>

 {resultado.valorSaldoSalario > 0 && <div className="flex justify-between items-center">
 <div>
 <span className="text-[10px] font-bold text-slate-500">Saldo de Salário ({resultado.diasTrabalhadosMes}d / {resultado.diasNoMes}d)</span>
 <span className="ml-2 text-[9px] font-bold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded-full ">Salarial</span>
 </div>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.valorSaldoSalario)}</span>
 </div>}

 {resultado.dir.decimo13 && (resultado.valor13Prop + resultado.valor13Vencido) > 0 && (
 <div className="flex justify-between items-center">
 <div>
 <span className="text-[10px] font-bold text-slate-500">13º a pagar ({resultado.avos13}/12; já pago {formatCurrency(resultado.valor13JaPago)})</span>
 <span className="ml-2 text-[9px] font-bold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded-full ">Tributação exclusiva</span>
 </div>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.valor13Prop + resultado.valor13Vencido)}</span>
 </div>
 )}

 {resultado.dir.feriasProp && resultado.valorFeriasProp > 0 && (
 <div className="flex justify-between items-center">
 <div>
 <span className="text-[10px] font-bold text-slate-500">Férias Prop. + 1/3 ({resultado.avosFerias}/12)</span>
 <span className="ml-2 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full ">Indenizatória</span>
 </div>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.valorFeriasProp)}</span>
 </div>
 )}

 {resultado.valorFeriasVencidas > 0 && (
 <div className="flex justify-between items-center">
 <div>
 <span className="text-[10px] font-bold text-slate-500">Férias Vencidas + 1/3</span>
 <span className="ml-2 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full ">Indenizatória</span>
 </div>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.valorFeriasVencidas)}</span>
 </div>
 )}

 {resultado.valorAviso > 0 && (
 <div className="flex justify-between items-center">
 <div>
 <span className="text-[10px] font-bold text-slate-500">Aviso Indenizado ({resultado.diasAviso}d){resultado.motivo === 'acordo-comum' ? ' 50%' : ''}</span>
 <span className="ml-2 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full ">Indenizatória</span>
 </div>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.valorAviso)}</span>
 </div>
 )}

 {/* DESCONTOS */}
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em] border-b border-slate-200 pb-1 pt-2">Descontos</p>

 {resultado.inssSalario > 0 && <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-500">(-) INSS mensal (base: {formatCurrency(resultado.baseINSSSalario)})</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(resultado.inssSalario)}</span>
 </div>}
 {resultado.inss13Rescisao > 0 && <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-500">(-) INSS 13º a recolher</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(resultado.inss13Rescisao)}</span>
 </div>}
 {resultado.irrfSalario > 0 && <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-500">(-) IRRF mensal (base: {formatCurrency(resultado.baseIRRFSalario)})</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(resultado.irrfSalario)}</span>
 </div>}
 {resultado.irrf13Rescisao > 0 && <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-500">(-) IRRF 13º a recolher</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(resultado.irrf13Rescisao)}</span>
 </div>}
 {resultado.irrf === 0 && <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-emerald-600">IRRF</span>
 <span className="text-sm font-bold text-emerald-600">Isento</span>
 </div>}
 {resultado.descontoAviso > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-red-500 ">(-) Aviso Não Cumprido</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(resultado.descontoAviso)}</span>
 </div>
 )}
 {resultado.adiantamentos > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-500">(-) Adiantamentos</span>
 <span className="text-sm font-bold text-rose-600">{formatCurrency(resultado.adiantamentos)}</span>
 </div>
 )}
 </div>

 {/* FGTS — EXTRAFÓLHA */}
 {resultado.multaFGTS > 0 && (
 <div className="pt-3 border-t border-slate-200 space-y-2">
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em]">FGTS — Extrafólha</p>
 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500"><span>Saldo informado</span><span>{formatCurrency(resultado.saldoFGTSInformado)}</span></div>
 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500"><span>FGTS devido fora do saldo</span><span>{formatCurrency(resultado.fgtsPendente)}</span></div>
 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500"><span>FGTS mês da rescisão</span><span>{formatCurrency(resultado.fgtsMesRescisao)}</span></div>
 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500"><span>FGTS 13º pendente</span><span>{formatCurrency(resultado.fgts13Rescisao)}</span></div>
 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500"><span>FGTS aviso indenizado</span><span>{formatCurrency(resultado.fgtsAviso)}</span></div>
 <div className="flex justify-between items-center">
 <div>
 <span className="text-[10px] font-bold text-slate-500">Multa FGTS {resultado.dir.multa20 ? '20%' : '40%'}</span>
 <span className="ml-2 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full ">Indenizatória</span>
 </div>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.multaFGTS)}</span>
 </div>
 <p className="text-[9px] text-slate-400 font-medium italic">Não integra a folha — depósito direto na conta FGTS</p>
 </div>
 )}

 {/* RESUMO FISCAL */}
 <div className="pt-4 border-t border-slate-200 space-y-3">
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em]">Resumo Fiscal</p>
 {([
 ['Total Tributável (salário + 13º)', resultado.totalSalarial, 'text-blue-600'],
 ['Total Indenizatório (férias + aviso)', resultado.totalIndenizatorio, 'text-emerald-600'],
 ['Base INSS mensal', resultado.baseINSSSalario, 'text-slate-700'],
 ['Base INSS 13º total', resultado.baseINSS13, 'text-slate-700'],
 ['INSS Retido', resultado.inssTotal, 'text-rose-600'],
 ['Base IRRF mensal', resultado.baseIRRFSalario, 'text-slate-700'],
 ['Base IRRF 13º', resultado.baseIRRF13, 'text-slate-700'],
 ['IRRF Retido', resultado.irrf, resultado.irrf === 0 ? 'text-emerald-600' : 'text-rose-600'],
 ] as [string, number, string][]).map(([lbl, val, cls]) => (
 <div key={lbl} className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-400 normal-case">{lbl}</span>
 <span className={`text-[11px] font-bold ${cls}`}>{formatCurrency(val)}</span>
 </div>
 ))}
 {resultado.irrf === 0 && (
 <p className="text-[9px] text-emerald-600 font-bold">✓ Sem IRRF após aplicação separada das bases e da redução de 2026.</p>
 )}
 </div>

 <div className="pt-2">
 <p className="text-[10px] text-blue-600 font-medium leading-relaxed italic normal-case">
 INSS mensal e do 13º calculados separadamente pela tabela progressiva 2026. IRRF pela tabela e redução de 2026. Aviso prévio e férias indenizadas são isentos de INSS e IRRF.
 </p>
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
 <span className="material-symbols-outlined text-7xl text-blue-600">person_off</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule a Rescisão Contratual<br />(Saldo de Verbas & Tributos)
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Custo de Funcionário
// ===========================================================
export function EmployeeCostCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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
 const [funcionario, setFuncionario] = useState(initialData?.funcionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [isSaved, setIsSaved] = useState(false);
 const [salario, setSalario] = useState<string>(initialData?.salario ?? '');
 const [comissao, setComissao] = useState<string>(initialData?.comissao ?? '');
 const [regime, setRegime] = useState<'simples' | 'patronal'>(initialData?.regime ?? 'simples');

 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };
 const [ratGrau, setRatGrau] = useState<'leve' | 'medio' | 'grave'>(initialData?.ratGrau ?? 'medio');
 const [insalubridade, setInsalubridade] = useState<'nao' | 'minimo' | 'medio' | 'maximo'>(initialData?.insalubridade ?? 'nao');
 const [periculosidade, setPericulosidade] = useState(initialData?.periculosidade ?? false);
 const [custoVT, setCustoVT] = useState<string>(initialData?.custoVT ?? '');
 const [custoVR, setCustoVR] = useState<string>(initialData?.custoVR ?? '');
 const [custoVA, setCustoVA] = useState<string>(initialData?.custoVA ?? '');
 const [incluirMulta, setIncluirMulta] = useState(initialData?.incluirMulta ?? false);
 const [incluirAviso, setIncluirAviso] = useState(initialData?.incluirAviso ?? false);
 const [anosCasa, setAnosCasa] = useState<string>(initialData?.anosCasa ?? '');

 const [resultado, setResultado] = useState<{
 salarioBase: number;
 comissao: number;
 adicInsalubridade: number;
 adicPericulosidade: number;
 baseCalculo: number;
 // encargos mensais
 fgtsMensal: number;
 inssPatronal: number;
 ratMensal: number;
 sistemaSMensal: number;
 totalEncargos: number;
 // provisões CLT
 decimoTerceiro: number;
 ferias: number;
 umTercoFerias: number;
 baseProvisoes: number;
 fgtsProvisoes: number;
 inssProvisoes: number;
 ratProvisoes: number;
 sistemaSProvisoes: number;
 totalProvisoes: number;
 // benefícios
 vtBruto: number;
 descontoVT: number;
 custoVTEmpresa: number;
 valorVR: number;
 valorVA: number;
 totalBeneficios: number;
 // rescisórias
 multaMensal: number;
 provisaoAviso: number;
 diasAviso: number;
 totalRescisorio: number;
 custoTotal: number;
 ratAliquota: number;
 } | null>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!salario) { setResultado(null); return; }

 const sal = parseCurrency(salario);
 const com = parseCurrency(comissao);
 const adicInsalubridade = Math.round(INSALUB_RATES[insalubridade] * SALARIO_MINIMO_2026 * 100) / 100;
 const adicPericulosidade = periculosidade ? Math.round(sal * 0.30 * 100) / 100 : 0;
 const baseCalculo = sal + com + adicInsalubridade + adicPericulosidade;
 const ratAliquota = RAT_ALQ[ratGrau];

 // ENCARGOS MENSAIS sobre salário
 const fgtsMensal = Math.round(baseCalculo * 0.08 * 100) / 100;
 const inssPatronal = regime === 'patronal' ? Math.round(baseCalculo * 0.20 * 100) / 100 : 0;
 const ratMensal = regime === 'patronal' ? Math.round(baseCalculo * ratAliquota * 100) / 100 : 0;
 const sistemaSMensal = regime === 'patronal' ? Math.round(baseCalculo * 0.058 * 100) / 100 : 0;

 // PROVISÕES CLT
 const decimoTerceiro = Math.round((baseCalculo / 12) * 100) / 100;
 const ferias = Math.round((baseCalculo / 12) * 100) / 100;
 const umTercoFerias = Math.round((ferias / 3) * 100) / 100;
 const baseProvisoes = decimoTerceiro + ferias + umTercoFerias;
 const fgtsProvisoes = Math.round(baseProvisoes * 0.08 * 100) / 100;
 const inssProvisoes = regime === 'patronal' ? Math.round(baseProvisoes * 0.20 * 100) / 100 : 0;
 const ratProvisoes = regime === 'patronal' ? Math.round(baseProvisoes * ratAliquota * 100) / 100 : 0;
 const sistemaSProvisoes = regime === 'patronal' ? Math.round(baseProvisoes * 0.058 * 100) / 100 : 0;
 const totalProvisoes = Math.round((baseProvisoes + fgtsProvisoes + inssProvisoes + ratProvisoes + sistemaSProvisoes) * 100) / 100;

 // Simples: totalEncargos = apenas FGTS mensal (fgtsProvisoes já está em totalProvisoes)
 // Patronal: encargos mensais sobre salário (provisão de encargos já está em totalProvisoes)
 const totalEncargos = regime === 'simples'
 ? fgtsMensal
 : Math.round((fgtsMensal + inssPatronal + ratMensal + sistemaSMensal) * 100) / 100;

 // BENEFÍCIOS
 const vtBruto = parseCurrency(custoVT);
 const descontoVT = Math.round(sal * 0.06 * 100) / 100;
 const custoVTEmpresa = Math.max(0, Math.round((vtBruto - descontoVT) * 100) / 100);
 const valorVR = parseCurrency(custoVR);
 const valorVA = parseCurrency(custoVA);
 const totalBeneficios = Math.round((custoVTEmpresa + valorVR + valorVA) * 100) / 100;

 // PROVISÕES RESCISÓRIAS
 const multaMensal = incluirMulta ? Math.round((sal + com) * 0.08 * 0.40 * 100) / 100 : 0;
 let provisaoAviso = 0, diasAviso = 0;
 if (incluirAviso) {
 const anos = Math.max(0, parseInt(anosCasa) || 0);
 diasAviso = Math.min(30 + anos * 3, 90);
 provisaoAviso = Math.round((baseCalculo / 30) * diasAviso / 12 * 100) / 100;
 }
 const totalRescisorio = multaMensal + provisaoAviso;

 const custoTotal = Math.round((baseCalculo + totalEncargos + totalProvisoes + totalBeneficios + totalRescisorio) * 100) / 100;

 setResultado({
 salarioBase: sal, comissao: com, adicInsalubridade, adicPericulosidade, baseCalculo,
 fgtsMensal, inssPatronal, ratMensal, sistemaSMensal, totalEncargos,
 decimoTerceiro, ferias, umTercoFerias, baseProvisoes, fgtsProvisoes,
 inssProvisoes, ratProvisoes, sistemaSProvisoes, totalProvisoes,
 vtBruto, descontoVT, custoVTEmpresa, valorVR, valorVA, totalBeneficios,
 multaMensal, provisaoAviso, diasAviso, totalRescisorio,
 custoTotal, ratAliquota
 });
 setIsSaved(false);
 };


 const buildTableRows = (r: NonNullable<typeof resultado>): [string, string, string][] => {
 const isSimples = regime === 'simples';
 const rows: [string, string, string][] = [];
 rows.push(["— BASE DE CÁLCULO —", "", ""]);
 rows.push(["Salário Base", "CLT", formatNumber(r.salarioBase)]);
 if (r.comissao > 0) rows.push(["Comissões / Bônus", "—", formatNumber(r.comissao)]);
 if (r.adicInsalubridade > 0) rows.push(["Adicional Insalubridade", `${(INSALUB_RATES[insalubridade] * 100).toFixed(0)}% s/ SM`, formatNumber(r.adicInsalubridade)]);
 if (r.adicPericulosidade > 0) rows.push(["Adicional Periculosidade", "30% s/ salário", formatNumber(r.adicPericulosidade)]);
 rows.push(["Base de Cálculo", "Total", formatNumber(r.baseCalculo)]);
 rows.push(["— ENCARGOS MENSAIS —", "", ""]);
 rows.push(["FGTS", "8%", formatNumber(r.fgtsMensal)]);
 if (!isSimples) {
 rows.push(["INSS Patronal", "20%", formatNumber(r.inssPatronal)]);
 rows.push(["RAT", `${(r.ratAliquota * 100).toFixed(0)}%`, formatNumber(r.ratMensal)]);
 rows.push(["Sistema S (Terceiros)", "5,8%", formatNumber(r.sistemaSMensal)]);
 }
 rows.push(["Total Encargos", "", formatNumber(r.totalEncargos)]);
 rows.push(["— PROVISÕES CLT —", "", ""]);
 rows.push(["13º Salário", "1/12 avos", formatNumber(r.decimoTerceiro)]);
 rows.push(["Férias", "1/12 avos", formatNumber(r.ferias)]);
 rows.push(["1/3 Constitucional", "sobre férias", formatNumber(r.umTercoFerias)]);
 rows.push(["FGTS s/ Provisões", "8%", formatNumber(r.fgtsProvisoes)]);
 if (!isSimples) {
 rows.push(["INSS s/ Provisões", "20%", formatNumber(r.inssProvisoes)]);
 rows.push(["RAT s/ Provisões", `${(r.ratAliquota * 100).toFixed(0)}%`, formatNumber(r.ratProvisoes)]);
 rows.push(["Sistema S s/ Provisões", "5,8%", formatNumber(r.sistemaSProvisoes)]);
 }
 rows.push(["Total Provisões", "", formatNumber(r.totalProvisoes)]);
 if (r.totalBeneficios > 0) {
 rows.push(["— BENEFÍCIOS —", "", ""]);
 if (r.vtBruto > 0) {
 rows.push(["VT Bruto (custo passagens)", "—", formatNumber(r.vtBruto)]);
 rows.push(["(-) Desconto VT", "6% s/ salário base", formatNumber(-r.descontoVT)]);
 rows.push(["Custo VT Empresa", "", formatNumber(r.custoVTEmpresa)]);
 }
 if (r.valorVR > 0) rows.push(["Vale Refeição", "custo empresa", formatNumber(r.valorVR)]);
 if (r.valorVA > 0) rows.push(["Vale Alimentação", "custo empresa", formatNumber(r.valorVA)]);
 rows.push(["Total Benefícios", "", formatNumber(r.totalBeneficios)]);
 }
 if (r.totalRescisorio > 0) {
 rows.push(["— PROVISÕES RESCISÓRIAS —", "", ""]);
 if (r.multaMensal > 0) rows.push(["Multa Rescisória FGTS", "40% × FGTS mensal", formatNumber(r.multaMensal)]);
 if (r.provisaoAviso > 0) rows.push(["Aviso Prévio Proporcional", `(base × ${r.diasAviso}d/30) ÷ 12`, formatNumber(r.provisaoAviso)]);
 rows.push(["Total Rescisório", "", formatNumber(r.totalRescisorio)]);
 }
 rows.push(["— CUSTO TOTAL MENSAL —", "", formatNumber(r.custoTotal)]);
 rows.push(["Fator de Custo", `${(r.custoTotal / r.salarioBase).toFixed(2)}x o salário base`, `+${((r.custoTotal / r.salarioBase - 1) * 100).toFixed(1)}% adicional`]);
 return rows;
 };

 const handleSave = () => {
 if (!resultado) return;
 const r = resultado;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 const detalhes: ReportData = {
 title: 'Custo de Funcionário',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || od?.companyName || 'Não Informado', cnpj: cnpj || od?.cnpj || 'Não Informado' },
 employee: { name: funcionario || 'Não Informado', cpf: cpf || 'Não Informado' },
 summary: { proventos: r.custoTotal, descontos: 0, saldo: r.custoTotal },
 summaryCards: [
 { title: 'Base de Cálculo', value: r.baseCalculo, colorType: 'neutral' },
 { title: 'Encargos + Provisões', value: r.totalEncargos + r.totalProvisoes, colorType: 'orange' },
 { title: 'Custo Total', value: r.custoTotal, colorType: 'red' }
 ],
 items: [
 { code: '001', description: 'Base de Cálculo', proventos: r.baseCalculo },
 { code: '002', description: 'Total Encargos Mensais', proventos: r.totalEncargos },
 { code: '003', description: 'Total Provisões CLT', proventos: r.totalProvisoes },
 { code: '004', description: 'Total Benefícios', proventos: r.totalBeneficios },
 { code: '005', description: 'Total Rescisório', proventos: r.totalRescisorio },
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO",
 tableHeaders: ["Descrição", "Referência", "Valor (R$)"],
 tableRows: buildTableRows(r),
 notes: "Atenção: Este é um simulador de custos operacionais. Valores exatos podem variar de acordo com a convenção coletiva (CCT) da categoria, alíquotas específicas de RAT/FAP da empresa e o Fator R do Simples Nacional.",
 reference: 'CF-SIM-2026'
 };
 logSimulation({
 client: funcionario || nomeEmpresa || 'Simulação Avulsa',
 type: 'Custo de Funcionário',
 module: 'pessoal',
 value: r.custoTotal,
 action: 'Simulação Salva',
 calculatorId: 'custo-funcionario',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpj, funcionario, cpf, salario, comissao, regime, ratGrau, insalubridade, periculosidade, custoVT, custoVR, custoVA, incluirMulta, incluirAviso, anosCasa }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const r = resultado;
 const data: ReportData = {
 title: 'Custo de Funcionário',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || officeData?.companyName || 'Não Informado', cnpj: cnpj || officeData?.cnpj || 'Não Informado' },
 employee: { name: funcionario || 'Não Informado', cpf: cpf || 'Não Informado' },
 summary: { proventos: r.custoTotal, descontos: 0, saldo: r.custoTotal },
 summaryCards: [
 { title: 'Base de Cálculo', value: r.baseCalculo, colorType: 'neutral' },
 { title: 'Encargos + Provisões', value: r.totalEncargos + r.totalProvisoes, colorType: 'orange' },
 { title: 'Custo Total', value: r.custoTotal, colorType: 'red' }
 ],
 items: [
 { code: '001', description: 'Base de Cálculo', proventos: r.baseCalculo },
 { code: '002', description: 'Total Encargos Mensais', proventos: r.totalEncargos },
 { code: '003', description: 'Total Provisões CLT', proventos: r.totalProvisoes },
 { code: '004', description: 'Total Benefícios', proventos: r.totalBeneficios },
 { code: '005', description: 'Total Rescisório', proventos: r.totalRescisorio },
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO - CUSTO DA CONTRATAÇÃO",
 tableHeaders: ["Descrição", "Referência", "Valor (R$)"],
 tableRows: buildTableRows(r),
 notes: "Atenção: Este é um simulador de custos operacionais. Valores exatos podem variar de acordo com a convenção coletiva (CCT) da categoria, alíquotas específicas de RAT/FAP da empresa e o Fator R do Simples Nacional.",
 reference: 'CF-SIM-2026',
 module: 'pessoal'
 };
 handleSave();
 onNavigate('report', data);
 };

 return (
 <div className="max-w-5xl mx-auto">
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
 <h1 className="heading-2">Custo de Funcionário</h1>
 <div className="flex items-center gap-2 mt-1">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">Pessoal & Folha</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Cálculo de Contratação</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
 {/* FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SELETOR DE CLIENTE */}
 <section className="space-y-3">
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />
 </section>

 {/* SEÇÃO 1: EMPRESA */}
 <section className="space-y-8">
 <h3 className="text-xs font-bold text-slate-700">Dados da Empresa</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400" placeholder="Ex.: Unic Construções LTDA" value={nomeEmpresa} onChange={(e) => setNomeEmpresa(e.target.value)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="00.000.000/0000-00" value={cnpj} onChange={(e) => setCnpj(maskCNPJ(e.target.value))} />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: FUNCIONÁRIO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Dados do Funcionário</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nome Completo</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all placeholder:text-slate-400" value={funcionario} onChange={(e) => setFuncionario(e.target.value)} placeholder="Ex.: João da Silva" />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} placeholder="000.000.000-00" />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: REMUNERAÇÃO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Remuneração</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Salário Base Bruto (CLT)</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={salario} onChange={(e) => handleCurrencyInputChange(e.target.value, setSalario)} placeholder="Ex: R$ 3.500,00" required />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Comissões e Bônus Estimados</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={comissao} onChange={(e) => handleCurrencyInputChange(e.target.value, setComissao)} placeholder="Ex: R$ 500,00" />
 </div>
 </div>
 </section>

 {/* SEÇÃO 4: REGIME TRIBUTÁRIO E ENCARGOS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Regime Tributário e Encargos</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Regime da Empresa</label>
 <select className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={regime} onChange={(e) => setRegime(e.target.value as 'simples' | 'patronal')}>
 <option value="simples">Simples Nacional</option>
 <option value="patronal">Lucro Presumido / Lucro Real</option>
 </select>
 </div>
 {regime === 'patronal' && (
 <div className="space-y-2">
 <label className="block text-xs font-medium">Grau de Risco (RAT)</label>
 <select className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={ratGrau} onChange={(e) => setRatGrau(e.target.value as 'leve' | 'medio' | 'grave')}>
 <option value="leve">Leve — 1%</option>
 <option value="medio">Médio — 2%</option>
 <option value="grave">Grave — 3%</option>
 </select>
 </div>
 )}
 </div>
 </section>

 {/* SEÇÃO 5: ADICIONAIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Adicionais</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Insalubridade</label>
 <select className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={insalubridade} onChange={(e) => setInsalubridade(e.target.value as 'nao' | 'minimo' | 'medio' | 'maximo')}>
 <option value="nao">Não se aplica</option>
 <option value="minimo">Mínimo — 10% s/ SM</option>
 <option value="medio">Médio — 20% s/ SM</option>
 <option value="maximo">Máximo — 40% s/ SM</option>
 </select>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Periculosidade (30% s/ salário)</label>
 <button
 type="button"
 onClick={() => setPericulosidade(p => !p)}
 className={`w-full flex items-center justify-between px-4 py-2 rounded-xl border text-sm font-medium transition-all ${periculosidade ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-white border-slate-200 text-slate-500'}`}
 >
 <span>{periculosidade ? 'Sim — Incluído' : 'Não — Excluído'}</span>
 <span className={`w-4 h-4 rounded-full border-2 transition-all ${periculosidade ? 'bg-amber-500 border-amber-500' : 'border-slate-300'}`} />
 </button>
 </div>
 </div>
 </section>

 {/* SEÇÃO 6: BENEFÍCIOS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Benefícios</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Vale Transporte — Custo Bruto Mensal</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="Ex: R$ 300,00" value={custoVT} onChange={(e) => handleCurrencyInputChange(e.target.value, setCustoVT)} />
 <p className="text-[10px] text-slate-400 ml-1">Desconto 6% sobre salário base deduzido automaticamente</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Vale Refeição — Custo Empresa</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="Ex: R$ 400,00" value={custoVR} onChange={(e) => handleCurrencyInputChange(e.target.value, setCustoVR)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Vale Alimentação — Custo Empresa</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="Ex: R$ 200,00" value={custoVA} onChange={(e) => handleCurrencyInputChange(e.target.value, setCustoVA)} />
 </div>
 </div>
 </section>

 {/* SEÇÃO 7: PROVISÕES RESCISÓRIAS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Provisões Rescisórias (Opcional)</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Multa Rescisória FGTS (40%)</label>
 <button
 type="button"
 onClick={() => setIncluirMulta(m => !m)}
 className={`w-full flex items-center justify-between px-4 py-2 rounded-xl border text-sm font-medium transition-all ${incluirMulta ? 'bg-red-50 border-red-300 text-red-700' : 'bg-white border-slate-200 text-slate-500'}`}
 >
 <span>{incluirMulta ? 'Sim — Provisionar' : 'Não — Excluir'}</span>
 <span className={`w-4 h-4 rounded-full border-2 transition-all ${incluirMulta ? 'bg-red-500 border-red-500' : 'border-slate-300'}`} />
 </button>
 <p className="text-[10px] text-slate-400 ml-1">40% × FGTS mensal (CLT Art. 18)</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Aviso Prévio Proporcional</label>
 <button
 type="button"
 onClick={() => setIncluirAviso(a => !a)}
 className={`w-full flex items-center justify-between px-4 py-2 rounded-xl border text-sm font-medium transition-all ${incluirAviso ? 'bg-orange-50 border-orange-300 text-orange-700' : 'bg-white border-slate-200 text-slate-500'}`}
 >
 <span>{incluirAviso ? 'Sim — Provisionar' : 'Não — Excluir'}</span>
 <span className={`w-4 h-4 rounded-full border-2 transition-all ${incluirAviso ? 'bg-orange-500 border-orange-500' : 'border-slate-300'}`} />
 </button>
 <p className="text-[10px] text-slate-400 ml-1">30 + (anos × 3) dias, máx. 90 (Lei 12.506/2011)</p>
 </div>
 {incluirAviso && (
 <div className="space-y-2">
 <label className="block text-xs font-medium">Anos de Empresa</label>
 <input type="number" min="0" max="30" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="Ex: 2" value={anosCasa} onChange={(e) => setAnosCasa(e.target.value)} />
 </div>
 )}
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

 {/* RESULTADOS */}
 <div className="lg:col-span-12">
 <AnimatePresence>
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/30 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 {/* ESQUERDA: INDICADORES PRINCIPAIS */}
 <div className="flex-1 space-y-12">
 <div className="space-y-4">
 <div className="flex items-center gap-3">
 <span className="w-8 h-px bg-blue-500"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-500">Custo Total Mensal</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.custoTotal)}
 <span className="text-2xl text-slate-400 ml-4 font-bold italic">/Mês</span>
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-blue-50 rounded-full text-[11px] font-bold text-blue-600 border border-blue-200 shadow-sm">
 Fator: {(resultado.custoTotal / resultado.salarioBase).toFixed(2)}x
 </div>
 <div className="px-6 py-2 bg-white rounded-full text-[11px] font-bold text-slate-500 border border-slate-200 shadow-sm">
 +{((resultado.custoTotal / resultado.salarioBase - 1) * 100).toFixed(1)}% Adicional
 </div>
 <div className="px-6 py-2 bg-slate-50 rounded-full text-[11px] font-bold text-slate-500 border border-slate-200 shadow-sm">
 {regime === 'simples' ? 'Simples Nacional' : 'Lucro Presumido/Real'}
 </div>
 </div>
 </div>

 {/* CARDS */}
 <div className="flex flex-wrap gap-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 hover:border-blue-200:border-blue-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>Base de Cálculo
 </p>
 <p className="text-base font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.baseCalculo)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold ">Salário + Adicionais</p>
 </div>
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 hover:border-blue-200:border-blue-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>Encargos + Prov.
 </p>
 <p className="text-base font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.totalEncargos + resultado.totalProvisoes)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold ">FGTS / INSS / 13º / Fér</p>
 </div>
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 hover:border-blue-200:border-blue-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Benefícios
 </p>
 <p className="text-base font-bold text-slate-900 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(resultado.totalBeneficios)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold ">VT + VR + VA (Empresa)</p>
 </div>
 {resultado.totalRescisorio > 0 && (
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 hover:border-red-200:border-red-500/50 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>Rescisório
 </p>
 <p className="text-base font-bold text-slate-900 group-hover:text-red-600:text-red-400 transition-colors">{formatCurrency(resultado.totalRescisorio)}</p>
 <p className="text-[10px] text-slate-400 mt-2 font-bold ">Multa + Aviso</p>
 </div>
 )}
 </div>
 </div>

 {/* DIREITA: MEMÓRIA DE CÁLCULO */}
 <div className="w-full xl:w-[480px]">
 <div className="bg-slate-50 rounded-[40px] border border-slate-200 p-10 h-full space-y-8 shadow-sm overflow-y-auto max-h-[700px]">
 <div className="flex items-center gap-3 sticky top-0 bg-slate-50 pb-4">
 <span className="material-symbols-outlined text-blue-600">data_object</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 {/* BASE DE CÁLCULO */}
 <div className="space-y-3">
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em] border-b border-slate-200 pb-2">Base de Cálculo</p>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Salário Base</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.salarioBase)}</span>
 </div>
 {resultado.comissao > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Comissões / Bônus</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.comissao)}</span>
 </div>
 )}
 {resultado.adicInsalubridade > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Adicional Insalubridade</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.adicInsalubridade)}</span>
 </div>
 )}
 {resultado.adicPericulosidade > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Adicional Periculosidade</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.adicPericulosidade)}</span>
 </div>
 )}
 <div className="flex justify-between items-center pt-1 border-t border-slate-200">
 <span className="text-[10px] font-bold text-slate-600 ">Base de Cálculo</span>
 <span className="text-[12px] font-bold text-slate-900">{formatCurrency(resultado.baseCalculo)}</span>
 </div>
 </div>

 {/* ENCARGOS MENSAIS */}
 <div className="space-y-3">
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em] border-b border-slate-200 pb-2">Encargos Mensais</p>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">FGTS (8%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.fgtsMensal)}</span>
 </div>
 {regime === 'patronal' && (
 <>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">INSS Patronal (20%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.inssPatronal)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">RAT ({(resultado.ratAliquota * 100).toFixed(0)}%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.ratMensal)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Sistema S — Terceiros (5,8%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.sistemaSMensal)}</span>
 </div>
 </>
 )}
 <div className="flex justify-between items-center pt-1 border-t border-slate-200">
 <span className="text-[10px] font-bold text-slate-600 ">Total Encargos</span>
 <span className="text-[12px] font-bold text-amber-600">{formatCurrency(resultado.totalEncargos)}</span>
 </div>
 </div>

 {/* PROVISÕES CLT */}
 <div className="space-y-3">
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em] border-b border-slate-200 pb-2">Provisões CLT</p>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">13º Salário (1/12)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.decimoTerceiro)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Férias (1/12)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.ferias)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">1/3 Constitucional</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.umTercoFerias)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">FGTS s/ Provisões (8%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.fgtsProvisoes)}</span>
 </div>
 {regime === 'patronal' && (
 <>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">INSS s/ Provisões (20%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.inssProvisoes)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">RAT s/ Provisões ({(resultado.ratAliquota * 100).toFixed(0)}%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.ratProvisoes)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Sistema S s/ Provisões (5,8%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.sistemaSProvisoes)}</span>
 </div>
 </>
 )}
 <div className="flex justify-between items-center pt-1 border-t border-slate-200">
 <span className="text-[10px] font-bold text-slate-600 ">Total Provisões</span>
 <span className="text-[12px] font-bold text-amber-600">{formatCurrency(resultado.totalProvisoes)}</span>
 </div>
 </div>

 {/* BENEFÍCIOS */}
 {resultado.totalBeneficios > 0 && (
 <div className="space-y-3">
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em] border-b border-slate-200 pb-2">Benefícios</p>
 {resultado.vtBruto > 0 && (
 <>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">VT Bruto</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.vtBruto)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">(-) Desconto VT (6% s/ salário)</span>
 <span className="text-[11px] font-bold text-red-500">−{formatCurrency(resultado.descontoVT)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Custo VT Empresa</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.custoVTEmpresa)}</span>
 </div>
 </>
 )}
 {resultado.valorVR > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Vale Refeição</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.valorVR)}</span>
 </div>
 )}
 {resultado.valorVA > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Vale Alimentação</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.valorVA)}</span>
 </div>
 )}
 <div className="flex justify-between items-center pt-1 border-t border-slate-200">
 <span className="text-[10px] font-bold text-slate-600 ">Total Benefícios</span>
 <span className="text-[12px] font-bold text-emerald-600">{formatCurrency(resultado.totalBeneficios)}</span>
 </div>
 </div>
 )}

 {/* PROVISÕES RESCISÓRIAS */}
 {resultado.totalRescisorio > 0 && (
 <div className="space-y-3">
 <p className="text-[9px] font-bold text-slate-400 tracking-[0.3em] border-b border-slate-200 pb-2">Provisões Rescisórias</p>
 {resultado.multaMensal > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Multa FGTS (40%)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.multaMensal)}</span>
 </div>
 )}
 {resultado.provisaoAviso > 0 && (
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-medium text-slate-500">Aviso Prévio ({resultado.diasAviso} dias ÷ 12)</span>
 <span className="text-[11px] font-bold text-slate-700">{formatCurrency(resultado.provisaoAviso)}</span>
 </div>
 )}
 <div className="flex justify-between items-center pt-1 border-t border-slate-200">
 <span className="text-[10px] font-bold text-slate-600 ">Total Rescisório</span>
 <span className="text-[12px] font-bold text-red-600">{formatCurrency(resultado.totalRescisorio)}</span>
 </div>
 </div>
 )}

 {/* TOTAL */}
 <div className="pt-6 border-t-2 border-blue-200 space-y-3">
 <div className="flex justify-between items-center">
 <span className="text-[11px] font-bold text-blue-600 ">Custo Total Mensal</span>
 <span className="text-2xl font-bold text-blue-600">{formatCurrency(resultado.custoTotal)}</span>
 </div>
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-slate-400 ">Fator de Custo</span>
 <span className="text-[11px] font-bold text-slate-600">{(resultado.custoTotal / resultado.salarioBase).toFixed(2)}x o salário base</span>
 </div>
 </div>

 {/* ANÁLISE FISCAL */}
 <div className="p-6 bg-blue-50 rounded-xl border border-blue-100 flex gap-4">
 <span className="material-symbols-outlined text-blue-500 text-[20px] shrink-0">info</span>
 <div>
 <span className="text-[10px] font-bold text-blue-600 block mb-2">Análise Fiscal</span>
 <p className="text-[10px] leading-relaxed text-blue-700 font-medium italic normal-case">
 {regime === 'simples'
 ? "Simples Nacional: apenas FGTS (8%) incide sobre a folha. A empresa economiza aprox. 27,8% de encargos patronais em relação ao Lucro Presumido."
 : "Lucro Presumido/Real: FGTS (8%) + INSS (20%) + RAT + Sistema S incidem sobre a folha. Verifique o FAP para ajuste do RAT efetivo."}
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!resultado && (
 <div className="mt-12 flex flex-col items-center justify-center p-24 bg-slate-50 rounded-[80px] border-4 border-dashed border-slate-200 opacity-40 transition-all hover:opacity-100">
 <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center shadow-xl mb-10 rotate-3 transition-transform hover:rotate-0">
 <span className="material-symbols-outlined text-6xl text-blue-500">group_add</span>
 </div>
 <p className="text-xs font-bold tracking-[0.5em] text-slate-400 text-center leading-loose">
 Insira os dados de remuneração<br />para simular o custo total mensal
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Férias e Abono
// ===========================================================
export function FeriasAbonoCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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
 const [funcionario, setFuncionario] = useState(initialData?.funcionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [isSaved, setIsSaved] = useState(false);
 const [salarioBase, setSalarioBase] = useState<string>(initialData?.salarioBase ?? '');

 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };
 const [mediaExtras, setMediaExtras] = useState<string>(initialData?.mediaExtras ?? '');
 const [mesesReferencia, setMesesReferencia] = useState<string>(initialData?.mesesReferencia ?? '3');
 const [incluirDsr, setIncluirDsr] = useState(initialData?.incluirDsr ?? false);
 const [venderFerias, setVenderFerias] = useState<string>(initialData?.venderFerias ?? 'Não');
 const [dependentes, setDependentes] = useState<string>(initialData?.dependentes ?? '');
 const [periodoAquisitivo, setPeriodoAquisitivo] = useState<string>(initialData?.periodoAquisitivo ?? '');
 const [inicioGozo, setInicioGozo] = useState<string>(initialData?.inicioGozo ?? '');
 const [feriasEmAtraso, setFeriasEmAtraso] = useState(initialData?.feriasEmAtraso ?? false);
 const [tipoFerias, setTipoFerias] = useState<'completas' | 'proporcionais'>(initialData?.tipoFerias ?? 'completas');
 const [mesesTrabalhados, setMesesTrabalhados] = useState<string>(initialData?.mesesTrabalhados ?? '');
 const [resultado, setResultado] = useState<{
 valorFerias: number;
 tercoFerias: number;
 abonoPecuniario: number;
 tercoAbono: number;
 dsr: number;
 baseCalculoFerias: number;
 baseInssIrrf: number;
 valorInss: number;
 valorIrrf: number;
 totalProventos: number;
 totalDescontos: number;
 liquido: number;
 acrescimoDobro: number;
 totalComDobro: number;
 diasDireito: number;
 habitualidadeOk: boolean;
 isentoIrrf: boolean;
 fimGozoStr?: string;
 limitePagamentoStr?: string;
 } | null>(null);

 const extrasVal = parseCurrency(mediaExtras);
 const mesesRef = parseInt(mesesReferencia) || 0;
 const habitualidadeOk = extrasVal === 0 || mesesRef >= 3;

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!salarioBase) { setResultado(null); return; }

 const sal = parseCurrency(salarioBase);
 const extras = parseCurrency(mediaExtras);

 // DSR sobre médias variáveis (dias úteis = 22, DSR = 8 por mês)
 const dsr = (incluirDsr && extras > 0) ? Math.round((extras / 22) * 8 * 100) / 100 : 0;
 const baseCalculoFerias = sal + extras + dsr;

 const isVenda = venderFerias === 'Sim' && tipoFerias === 'completas';
 const diasGozo = isVenda ? 20 : 30;

 let valorFerias: number;
 let diasDireito: number;

 if (tipoFerias === 'proporcionais') {
 const meses = Math.max(1, Math.min(11, parseInt(mesesTrabalhados) || 1));
 diasDireito = Math.floor(30 * meses / 12);
 valorFerias = Math.round(baseCalculoFerias * (meses / 12) * 100) / 100;
 } else {
 diasDireito = diasGozo;
 valorFerias = Math.round((baseCalculoFerias / 30) * diasGozo * 100) / 100;
 }

 const tercoFerias = Math.round((valorFerias / 3) * 100) / 100;
 const abonoPecuniario = isVenda ? Math.round((baseCalculoFerias / 30) * 10 * 100) / 100 : 0;
 const tercoAbono = Math.round((abonoPecuniario / 3) * 100) / 100;

 // INSS — tabela progressiva 2026 — base: férias + 1/3 (abono pecuniário é isento)
 const baseInssIrrf = valorFerias + tercoFerias;
 const inss = calcularINSSProgressivo(baseInssIrrf);

 // IRRF — isenção Lei 15.270/2025: base após INSS ≤ R$5.000 → isento
 const baseAposInss = baseInssIrrf - inss;
 const baseIrrf = Math.max(0, baseAposInss - ((parseInt(dependentes) || 0) * 189.59));
 const irrf = calcularIRRF2026Mensal(baseIrrf, baseAposInss);
 const isentoIrrf = baseAposInss <= 5000.00;

 const totalProventos = valorFerias + tercoFerias + abonoPecuniario + tercoAbono;
 const totalDescontos = inss + irrf;
 const liquido = totalProventos - totalDescontos;

 // Férias em atraso: acréscimo indenizatório (dobro) — incide apenas sobre férias gozadas e 1/3
 const acrescimoDobro = feriasEmAtraso ? Math.round((valorFerias + tercoFerias) * 100) / 100 : 0;
 const totalComDobro = liquido + acrescimoDobro;

 let fimGozoStr = '';
 let limitePagamentoStr = '';
 if (inicioGozo) {
 const [ano, mes, dia] = inicioGozo.split('-');
 if (ano && mes && dia) {
 const dtInicio = new Date(parseInt(ano), parseInt(mes) - 1, parseInt(dia));
 const dtFim = new Date(dtInicio);
 dtFim.setDate(dtInicio.getDate() + diasGozo - 1);
 fimGozoStr = dtFim.toLocaleDateString('pt-BR');

 const dtLimite = new Date(dtInicio);
 dtLimite.setDate(dtInicio.getDate() - 2);
 limitePagamentoStr = dtLimite.toLocaleDateString('pt-BR');
 }
 }

 setResultado({
 valorFerias, tercoFerias, abonoPecuniario, tercoAbono,
 dsr, baseCalculoFerias, baseInssIrrf,
 valorInss: inss, valorIrrf: irrf,
 totalProventos, totalDescontos, liquido,
 acrescimoDobro, totalComDobro, diasDireito,
 habitualidadeOk: extrasVal === 0 || mesesRef >= 3,
 isentoIrrf,
 fimGozoStr, limitePagamentoStr
 });
 setIsSaved(false);
 };


 const buildReportData = (): ReportData => {
 if (!resultado) return {} as ReportData;
 const rows: string[][] = [];
 
 if (periodoAquisitivo || inicioGozo) {
 rows.push(["▼ DADOS DO GOZO E PRAZOS", "-", "-"]);
 if (periodoAquisitivo) rows.push(["Período Aquisitivo", periodoAquisitivo, "-"]);
 if (inicioGozo) {
 const [a, m, d] = inicioGozo.split('-');
 const inicioBR = `${d}/${m}/${a}`;
 rows.push(["Período de Gozo", `De ${inicioBR} até ${resultado.fimGozoStr || '-'}`, "-"]);
 rows.push(["Data Limite Pagto (D-2)", resultado.limitePagamentoStr || "-", "-"]);
 }
 rows.push(["▼ DETALHAMENTO DE VERBAS", "-", "-"]);
 }

 rows.push(
 ...(resultado.dsr > 0 ? [["DSR sobre Variáveis", formatNumber(resultado.dsr), "-"] as string[]] : []),
 [`Férias Gozadas (${resultado.diasDireito} dias)`, formatNumber(resultado.valorFerias), "-"],
 ["1/3 Constitucional sobre Férias", formatNumber(resultado.tercoFerias), "-"],
 ...(resultado.abonoPecuniario > 0 ? [
 ["Abono Pecuniário (Isento INSS/IRRF)", formatNumber(resultado.abonoPecuniario), "-"],
 ["1/3 Constitucional sobre Abono", formatNumber(resultado.tercoAbono), "-"]
 ] : []),
 ["INSS (Tabela Progressiva 2026)", "-", formatNumber(resultado.valorInss)],
 ["IRRF" + (resultado.isentoIrrf ? " (Isento — Lei 15.270/2025)" : ""), "-", formatNumber(resultado.valorIrrf)],
 ...(resultado.acrescimoDobro > 0 ? [
 ["Acréscimo Dobro (Apenas Férias Gozadas + 1/3)", formatNumber(resultado.acrescimoDobro), "-"],
 ["TOTAL COM DOBRO (CLT Art. 137)", formatNumber(resultado.totalComDobro), "-"]
 ] : [])
 );
 return {
 title: 'FÉRIAS E ABONO',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: funcionario || 'Funcionário não informado', cpf: cpf || '000.000.000-00' },
 summary: { proventos: resultado.totalProventos, descontos: resultado.totalDescontos, saldo: resultado.liquido },
 summaryCards: [
 { title: 'Total de Vencimentos', value: resultado.totalProventos, colorType: 'green' },
 { title: 'Total de Descontos', value: resultado.totalDescontos, colorType: 'red' },
 { title: resultado.acrescimoDobro > 0 ? 'Total c/ Dobro' : 'Líquido a Receber', value: resultado.acrescimoDobro > 0 ? resultado.totalComDobro : resultado.liquido, colorType: 'neutral' }
 ],
 items: [
 { code: '101', description: 'Férias Gozadas', proventos: resultado.valorFerias },
 { code: '102', description: '1/3 Constitucional Férias', proventos: resultado.tercoFerias },
 { code: '103', description: 'Abono Pecuniário', proventos: resultado.abonoPecuniario },
 { code: '104', description: '1/3 Constitucional Abono', proventos: resultado.tercoAbono },
 { code: '501', description: 'INSS', descontos: resultado.valorInss },
 { code: '502', description: 'IRRF', descontos: resultado.valorIrrf }
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO",
 tableHeaders: ["Descrição da Verba", "Vencimentos (R$)", "Descontos (R$)"],
 tableRows: rows,
 notes: "CLT Art. 145: O pagamento das férias deve ser efetuado até 2 dias antes do início do descanso. O não cumprimento gera direito ao pagamento em dobro (Art. 137). Abono pecuniário isento de INSS e IRRF (Lei 8.212/91 e RIR/2018).",
 reference: 'FR-2026-001'
 };
 };

 const handleSave = () => {
 if (!resultado) return;
 logSimulation({
 client: funcionario || nomeEmpresa || 'Simulação Avulsa',
 type: 'Férias e Abono',
 module: 'pessoal',
 value: resultado.acrescimoDobro > 0 ? resultado.totalComDobro : resultado.liquido,
 action: 'Simulação Salva',
 calculatorId: 'ferias-abono',
 detalhesCalculo: buildReportData(),
 inputData: { nomeEmpresa, cnpj, funcionario, cpf, salarioBase, mediaExtras, mesesReferencia, incluirDsr, venderFerias, dependentes, feriasEmAtraso, tipoFerias, mesesTrabalhados, periodoAquisitivo, inicioGozo }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 onNavigate('report', buildReportData());
 };

 const inputCls = "w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all";
 const labelCls = "block text-xs font-medium";

 return (
 <div className="max-w-5xl mx-auto">
 {/* CABEÇALHO */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button onClick={() => onNavigate && onNavigate('dashboard')} className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95">
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Férias e Abono</h1>
 <div className="flex items-center gap-2 mt-1">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">Pessoal & Folha</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Férias CLT</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SELETOR DE CLIENTE */}
 <section className="space-y-3">
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />
 </section>

 {/* SEÇÃO 1: DADOS DA EMPRESA */}
 <section className="space-y-8">
 <h3 className="text-xs font-bold text-slate-700">Dados da Empresa</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div><label className={labelCls}>Razão Social</label><input type="text" className={inputCls} placeholder="Ex.: Unic Construções LTDA" value={nomeEmpresa} onChange={(e) => setNomeEmpresa(e.target.value)} /></div>
 <div><label className={labelCls}>CNPJ</label><input type="text" className={inputCls} placeholder="00.000.000/0000-00" value={cnpj} onChange={(e) => setCnpj(maskCNPJ(e.target.value))} /></div>
 </div>
 </section>

 {/* SEÇÃO 2: DADOS DO FUNCIONÁRIO */}
 <section className="space-y-8 pt-10 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Dados do Funcionário e Prazos</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
 <div className="lg:col-span-2"><label className={labelCls}>Nome Completo</label><input type="text" className={inputCls} placeholder="Ex.: João da Silva" value={funcionario} onChange={(e) => setFuncionario(e.target.value)} /></div>
 <div className="lg:col-span-2"><label className={labelCls}>CPF</label><input type="text" className={inputCls} placeholder="000.000.000-00" value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} /></div>
 <div className="lg:col-span-2"><label className={labelCls}>Período Aquisitivo</label><input type="text" className={inputCls} placeholder="Ex: 2025/2026" value={periodoAquisitivo} onChange={(e) => setPeriodoAquisitivo(e.target.value)} /></div>
 <div className="lg:col-span-2"><label className={labelCls}>Data de Início das Férias</label><input type="date" className={inputCls} value={inicioGozo} onChange={(e) => setInicioGozo(e.target.value)} /></div>
 </div>
 </section>

 {/* SEÇÃO 3: DADOS PARA CÁLCULO */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Dados para Cálculo</h3>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
 <div><label className={labelCls}>Salário Base</label><input type="text" required className={inputCls} placeholder="Ex: R$ 3.500,00" value={salarioBase} onChange={(e) => handleCurrencyInputChange(e.target.value, setSalarioBase)} /></div>
 <div>
 <label className={labelCls}>Média de Variáveis</label>
 <input type="text" className={inputCls} placeholder="Ex: R$ 500,00" value={mediaExtras} onChange={(e) => handleCurrencyInputChange(e.target.value, setMediaExtras)} />
 </div>
 <div><label className={labelCls}>Dependentes (IRRF)</label><input type="number" min="0" className={inputCls} placeholder="0" value={dependentes} onChange={(e) => setDependentes(e.target.value)} /></div>
 <div>
 <label className={labelCls}>Vender 1/3 (Abono)?</label>
 <div className="relative">
 <select className={"w-full bg-slate-50 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 outline-none border border-slate-200 focus:border-blue-500 transition-all appearance-none" + (tipoFerias === 'proporcionais' ? ' opacity-40 cursor-not-allowed' : '')} value={venderFerias} onChange={(e) => setVenderFerias(e.target.value)} disabled={tipoFerias === 'proporcionais'}>
 <option value="Não">Não (30 dias)</option>
 <option value="Sim">Sim (20 dias + Abono)</option>
 </select>
 <ArrowLeft size={14} className="absolute right-3 top-1/2 -translate-y-1/2 -rotate-90 text-slate-400 pointer-events-none" />
 </div>
 </div>
 </div>

 {/* Médias: meses de referência + DSR */}
 {extrasVal > 0 && (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start pt-2">
 <div>
 <label className={labelCls}>Período das Médias (meses)</label>
 <input type="number" min="1" max="24" className={inputCls} placeholder="3" value={mesesReferencia} onChange={(e) => setMesesReferencia(e.target.value)} />
 {!habitualidadeOk ? (
 <p className="mt-1.5 text-[10px] text-amber-600 font-medium flex items-center gap-1">
 <span className="material-symbols-outlined text-[12px]">warning</span>
 Mínimo 3 meses para habitualidade (Súmula TST 149 / CLT Art. 142)
 </p>
 ) : (
 <p className="mt-1.5 text-[10px] text-emerald-600 font-medium flex items-center gap-1">
 <span className="material-symbols-outlined text-[12px]">check_circle</span>
 Habitualidade verificada — médias integram férias
 </p>
 )}
 </div>
 <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200 self-start mt-6">
 <div>
 <div className="text-xs font-bold text-slate-700">Incluir DSR sobre Variáveis</div>
 <div className="text-[10px] text-slate-400 mt-0.5">(Médias ÷ 22) × 8 dias de DSR/mês</div>
 </div>
 <button type="button" onClick={() => setIncluirDsr(!incluirDsr)} className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors ${incluirDsr ? 'bg-blue-600' : 'bg-slate-200'}`}>
 <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${incluirDsr ? 'translate-x-5' : ''}`} />
 </button>
 </div>
 </div>
 )}
 </section>

 {/* SEÇÃO 4: CONFIGURAÇÕES ESPECIAIS */}
 <section className="space-y-4 pt-10 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Configurações Especiais</h3>

 {/* Tipo de férias */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 {(['completas', 'proporcionais'] as const).map((tipo) => {
 const labels = { completas: 'Férias Completas (30 dias)', proporcionais: 'Férias Proporcionais (rescisão)' };
 const isSelected = tipoFerias === tipo;
 return (
 <button key={tipo} type="button" onClick={() => setTipoFerias(tipo)} className={`p-3 rounded-xl border-2 text-left transition-all ${isSelected ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-slate-300'}`}>
 <div className={`text-xs font-bold ${isSelected ? 'text-blue-600' : 'text-slate-700'}`}>{labels[tipo]}</div>
 </button>
 );
 })}
 </div>

 {/* Meses trabalhados (proporcional) */}
 {tipoFerias === 'proporcionais' && (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start pt-2">
 <div>
 <label className={labelCls}>Meses Trabalhados no Período Aquisitivo (1–11)</label>
 <input type="number" min="1" max="11" className={inputCls} placeholder="Ex: 7" value={mesesTrabalhados} onChange={(e) => setMesesTrabalhados(e.target.value)} />
 {mesesTrabalhados && (
 <p className="mt-1.5 text-[10px] text-blue-600 font-medium">
 {Math.max(1, Math.min(11, parseInt(mesesTrabalhados) || 1))}/12 avos — {Math.floor(30 * Math.max(1, Math.min(11, parseInt(mesesTrabalhados) || 1)) / 12)} dias de direito
 </p>
 )}
 </div>
 </div>
 )}

 {/* Férias em atraso */}
 <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
 <div>
 <div className="text-xs font-bold text-slate-700">Férias em Atraso (Pagamento em Dobro)</div>
 <div className="text-[10px] text-slate-400 mt-0.5">CLT Art. 137 — acréscimo indenizatório, isento de INSS e IRRF</div>
 </div>
 <button type="button" onClick={() => setFeriasEmAtraso(!feriasEmAtraso)} className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors ${feriasEmAtraso ? 'bg-amber-500' : 'bg-slate-200'}`}>
 <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${feriasEmAtraso ? 'translate-x-5' : ''}`} />
 </button>
 </div>
 </section>

 <CalculatorActions canSave={resultado !== null} onSave={handleSave} isSaved={isSaved} canPrint={resultado !== null} onPrint={handlePrint} />
 </form>
 </div>
 </div>

 {/* DASHBOARD DE RESULTADOS */}
 <div className="lg:col-span-12">
 <AnimatePresence>
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3">
 <span className="w-8 h-px bg-blue-500"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-500">
 {resultado.acrescimoDobro > 0 ? 'Total c/ Dobro por Atraso' : 'Valor Líquido de Férias'}
 </span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 leading-none">
 {formatCurrency(resultado.acrescimoDobro > 0 ? resultado.totalComDobro : resultado.liquido)}
 </h2>
 <div className="flex flex-wrap items-center gap-3 mt-6">
 <div className="px-5 py-2 bg-blue-50 rounded-full text-[11px] font-bold text-blue-600 border border-blue-200 shadow-sm flex items-center gap-2">
 <span className="material-symbols-outlined text-[14px]">verified</span>
 {resultado.diasDireito} dias — {tipoFerias === 'proporcionais' ? 'Proporcional' : venderFerias === 'Sim' ? 'c/ Abono' : 'Completas'}
 </div>
 {resultado.isentoIrrf && (
 <div className="px-5 py-2 bg-emerald-50 rounded-full text-[11px] font-bold text-emerald-600 border border-emerald-200 shadow-sm">
 IRRF Isento — Lei 15.270/2025
 </div>
 )}
 {resultado.acrescimoDobro > 0 && (
 <div className="px-5 py-2 bg-amber-50 rounded-full text-[11px] font-bold text-amber-600 border border-amber-200 shadow-sm">
 Atraso — Dobro Aplicado
 </div>
 )}
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS */}
 <div className="flex flex-wrap gap-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 hover:border-blue-200 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>Total Proventos</p>
 <p className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{formatCurrency(resultado.totalProventos)}</p>
 <p className="text-[10px] text-slate-400 mt-1 font-bold ">Férias + 1/3 + Abono</p>
 </div>
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 hover:border-blue-200 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-rose-500"></span>Total Descontos</p>
 <p className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{formatCurrency(resultado.totalDescontos)}</p>
 <p className="text-[10px] text-slate-400 mt-1 font-bold ">INSS + IRRF</p>
 </div>
 {resultado.abonoPecuniario > 0 && (
 <div className="flex-1 min-w-[180px] p-6 bg-white rounded-lg border border-slate-100 hover:border-blue-200 transition-all shadow-sm group">
 <p className="text-[10px] font-bold text-slate-400 mb-3 flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Abono Pecuniário</p>
 <p className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{formatCurrency(resultado.abonoPecuniario + resultado.tercoAbono)}</p>
 <p className="text-[10px] text-slate-400 mt-1 font-bold ">10 dias — Isento</p>
 </div>
 )}
 </div>
 </div>

 {/* LATERAL: MEMÓRIA DE CÁLCULO */}
 <div className="w-full xl:w-[460px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-10 h-full space-y-6 shadow-sm">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">analytics</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-3">
 {resultado.dsr > 0 && (
 <div className="flex justify-between items-center border-b border-slate-200 pb-2">
 <span className="text-[10px] font-bold text-slate-400 ">DSR s/ Variáveis</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(resultado.dsr)}</span>
 </div>
 )}
 <div className="flex justify-between items-center border-b border-slate-200 pb-2">
 <span className="text-[10px] font-bold text-slate-400 ">Base de Cálculo</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(resultado.baseCalculoFerias)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-2">
 <span className="text-[10px] font-bold text-slate-400 ">Férias ({resultado.diasDireito} dias)</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(resultado.valorFerias)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-2">
 <span className="text-[10px] font-bold text-slate-400 ">1/3 Constitucional</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(resultado.tercoFerias)}</span>
 </div>
 {resultado.abonoPecuniario > 0 && (
 <div className="flex justify-between items-center border-b border-slate-200 pb-2">
 <span className="text-[10px] font-bold text-emerald-500 ">Abono (Isento)</span>
 <span className="text-sm font-bold text-emerald-600">{formatCurrency(resultado.abonoPecuniario + resultado.tercoAbono)}</span>
 </div>
 )}
 <div className="flex justify-between items-center border-b border-slate-200 pb-2">
 <span className="text-[10px] font-bold text-slate-400 ">INSS (Prog. 2026)</span>
 <span className="text-sm font-bold text-rose-600">-{formatCurrency(resultado.valorInss)}</span>
 </div>
 <div className="flex justify-between items-center border-b-2 border-slate-300 pb-2">
 <span className="text-[10px] font-bold text-slate-400 ">
 IRRF {resultado.isentoIrrf ? '(Isento)' : ''}
 </span>
 <span className={`text-sm font-bold ${resultado.isentoIrrf ? 'text-emerald-600' : 'text-rose-600'}`}>
 {resultado.valorIrrf > 0 ? `-${formatCurrency(resultado.valorIrrf)}` : 'R$ 0,00'}
 </span>
 </div>
 <div className="flex justify-between items-center pt-1">
 <span className="text-[11px] font-bold text-blue-500 ">Líquido</span>
 <span className="text-2xl font-bold text-blue-600">{formatCurrency(resultado.liquido)}</span>
 </div>
 {resultado.acrescimoDobro > 0 && (
 <>
 <div className="border-t-2 border-dashed border-amber-300 pt-2 mt-1" />
 <div className="flex justify-between items-center border-b border-amber-200 pb-2">
 <span className="text-[10px] font-bold text-amber-500 ">Dobro p/ Atraso (Indeniz.)</span>
 <span className="text-sm font-bold text-amber-600">{formatCurrency(resultado.acrescimoDobro)}</span>
 </div>
 <div className="flex justify-between items-center pt-1">
 <span className="text-[11px] font-bold text-amber-500 ">Total c/ Dobro</span>
 <span className="text-2xl font-bold text-amber-600">{formatCurrency(resultado.totalComDobro)}</span>
 </div>
 </>
 )}
 </div>

 <div className="p-5 bg-blue-50 rounded-xl border border-blue-100 flex gap-3">
 <span className="material-symbols-outlined text-blue-500 text-[18px] flex-shrink-0">info</span>
 <div className="space-y-1">
 <span className="text-[10px] font-bold text-blue-600 block">Base INSS/IRRF: Férias + 1/3</span>
 <p className="text-[10px] leading-relaxed text-blue-700 font-medium italic">
 {formatCurrency(resultado.baseInssIrrf)} — abono pecuniário excluído por ser isento.
 {resultado.isentoIrrf ? ' Base após INSS ≤ R$5.000 → IRRF zerado (Lei 15.270/2025).' : ''}
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {!resultado && (
 <div className="mt-12 flex flex-col items-center justify-center p-24 bg-slate-50 rounded-[80px] border-4 border-dashed border-slate-200 opacity-40 transition-all hover:opacity-100">
 <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center shadow-xl mb-10">
 <span className="material-symbols-outlined text-6xl text-blue-600">event_repeat</span>
 </div>
 <p className="text-xs font-bold tracking-[0.5em] text-slate-400 text-center leading-loose">
 Projete suas férias CLT<br />informando os rendimentos
 </p>
 </div>
 )}

 {/* ALERTAS LEGAIS — CLT Art. 145 + Isenção Abono */}
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-8">
 <div className="flex gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
 <span className="material-symbols-outlined text-amber-500 text-[18px] flex-shrink-0 mt-0.5">schedule</span>
 <div>
 <span className="text-[10px] font-bold text-amber-700 block mb-1">Prazo Legal de Pagamento — CLT Art. 145</span>
 <p className="text-[10px] leading-relaxed text-amber-700 font-medium">O pagamento das férias deve ser efetuado até <strong>2 dias antes</strong> do início do descanso. O não cumprimento gera direito ao <strong>pagamento em dobro</strong> (Art. 137).</p>
 </div>
 </div>
 <div className="flex gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
 <span className="material-symbols-outlined text-emerald-500 text-[18px] flex-shrink-0 mt-0.5">verified</span>
 <div>
 <span className="text-[10px] font-bold text-emerald-700 block mb-1">Abono Pecuniário — Isento de Encargos</span>
 <p className="text-[10px] leading-relaxed text-emerald-700 font-medium">O abono pecuniário (venda de 1/3 das férias) é <strong>isento de INSS e IRRF</strong>. (Lei 8.212/91 e RIR/2018)</p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: IRPF
// ===========================================================
export const IRPFCalculator = ({ onNavigate, userData, officeData, logSimulation, initialData }: { onNavigate?: (page: Page, data?: ReportData) => void, userData?: any, officeData?: any, logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) => {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <div className="size-16 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center mb-6"><span className="material-symbols-outlined text-amber-400 text-3xl">lock</span></div>
 <h2 className="text-2xl font-bold text-white mb-3">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 max-w-sm mb-8">Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.</p>
 <button onClick={() => onNavigate?.('pricing')} className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-8 rounded-xl transition-colors">Ver Planos →</button>
 </div>
 );
 }
 const [exercicio, setExercicio] = useState(initialData?.exercicio ?? '');

 // Identificação
 const [nome, setNome] = useState(initialData?.nome ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const statusResultado = resultado.saldoPagarOuRestituir > 0 ? 'Imposto a Pagar' : resultado.saldoPagarOuRestituir < 0 ? 'A Restituir' : 'Imposto Quitado';

 const detalhes: ReportData = {
 title: 'IRPF Anual 2026',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: 'Não informada',
 cnpj: 'Não informado'
 },
 employee: { name: nome || 'Contribuinte', cpf: cpf || '' },
 reference: 'IRPF-2026',
 summary: {
 proventos: resultado.rendimento,
 descontos: resultado.impostoApurado,
 saldo: Math.abs(resultado.saldoPagarOuRestituir),
 },
 items: [],
 summaryCards: [
 { title: 'Rendimentos Brutos', value: resultado.rendimento, colorType: 'neutral', icon: 'payments' },
 { title: 'Imposto Apurado', value: resultado.impostoApurado, colorType: 'blue', icon: 'fact_check' },
 { title: statusResultado, value: Math.abs(resultado.saldoPagarOuRestituir), colorType: resultado.saldoPagarOuRestituir > 0 ? 'red' : 'green', icon: 'account_balance_wallet' }
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO - IRPF (SIMULAÇÃO)",
 tableHeaders: ["Descrição do Lançamento", "Modelo Utilizado", "Valor (R$)"],
 tableRows: [
 ["Total de Rendimentos Tributáveis", "-", formatCurrency(resultado.rendimento)],
 ["Deduções Utilizadas (Legais/Simplificada)", resultado.modeloVantajoso, formatCurrency(resultado.totalDeducoesUtilizadas)],
 ["Redução Extra (Art. 15.270)", "-", formatCurrency(resultado.reducaoExtra)],
 ["Base de Cálculo Estimada", "-", formatCurrency(resultado.baseCalculoUtilizada)],
 ["Imposto Devido Apurado", "-", formatCurrency(resultado.impostoApurado)],
 ["Imposto Já Retido na Fonte (IRRF)", "-", formatCurrency(parseCurrency(irrfRetido))],
 [statusResultado.toUpperCase(), "-", formatCurrency(Math.abs(resultado.saldoPagarOuRestituir))]
 ],
 notes: "Nota: Este é um simulador gerencial para planejamento tributário. Base de cálculo e tabelas projetadas para o exercício de 2026.",
 };

 logSimulation({
 client: nome || 'Contribuinte',
 type: 'IRPF Anual',
 module: 'pessoal',
 value: Math.abs(resultado.saldoPagarOuRestituir),
 action: 'Simulação Salva',
 calculatorId: 'irpf',
 detalhesCalculo: detalhes,
 inputData: { nome, cpf, exercicio, rendimentos, previdencia, dependentes, alimentandos, instrucao, medica, pensao, outrasDeducoes, irrfRetido }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handleCpfChange = (value: string) => {
 let v = value.replace(/\D/g, '');
 if (v.length > 11) v = v.substring(0, 11);
 if (v.length > 9) {
 v = v.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4');
 } else if (v.length > 6) {
 v = v.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3');
 } else if (v.length > 3) {
 v = v.replace(/(\d{3})(\d{1,3})/, '$1.$2');
 }
 setCpf(v);
 };

 // 1. Rendimentos
 const [rendimentos, setRendimentos] = useState<string>(initialData?.rendimentos ?? '');

 // 2. Deduções
 const [deducoesAccordionOpen, setDeducoesAccordionOpen] = useState(false);
 const [previdencia, setPrevidencia] = useState<string>(initialData?.previdencia ?? '');
 const [dependentes, setDependentes] = useState<number>(initialData?.dependentes ?? 0);
 const [alimentandos, setAlimentandos] = useState<number>(initialData?.alimentandos ?? 0);
 const [instrucao, setInstrucao] = useState<string>(initialData?.instrucao ?? '');
 const [medica, setMedica] = useState<string>(initialData?.medica ?? '');
 const [pensao, setPensao] = useState<string>(initialData?.pensao ?? '');
 const [outrasDeducoes, setOutrasDeducoes] = useState<string>(initialData?.outrasDeducoes ?? '');

 // 4. Imposto já pago
 const [irrfRetido, setIrrfRetido] = useState<string>(initialData?.irrfRetido ?? '');

 // Computed values
 const rend = parseCurrency(rendimentos);
 const prev = parseCurrency(previdencia);
 const inst = parseCurrency(instrucao);
 const med = parseCurrency(medica);
 const pen = parseCurrency(pensao);
 const out = parseCurrency(outrasDeducoes);
 const ret = parseCurrency(irrfRetido);

 const valDependentes = dependentes * 2275.08; // R$ 2.275,08/dependente — AC 2025
 const limiteInstrucao = (1 + dependentes) * 3561.50; // R$ 3.561,50/pessoa (titular + dependentes) — AC 2025
 const valInstrucao = Math.min(inst, limiteInstrucao);

 const totalDeducoesLegais = prev + valDependentes + valInstrucao + med + pen + out;

 let descontoSimplificado = rend * 0.20;
 if (descontoSimplificado > 16754.34) descontoSimplificado = 16754.34; // Cap AC 2025

 const deducoesAplicadas = totalDeducoesLegais;
 const baseCalculoVisual = Math.max(0, rend - deducoesAplicadas);

 const [resultado, setResultado] = useState<any>(null);

 const calcularImpostoCompleto = (e?: React.FormEvent) => {
 if (e) e.preventDefault();
 if (!rendimentos) {
 setResultado(null);
 return;
 }
 let baseCompleta = rend - totalDeducoesLegais;
 if (baseCompleta < 0) baseCompleta = 0;

 let baseSimplificada = rend - descontoSimplificado;
 if (baseSimplificada < 0) baseSimplificada = 0;

 // Tabela IRPF — Ano Calendário 2025 / Exercício 2026 (Receita Federal)
 const calcImposto = (base: number, _rendaAnualBruta: number) => {
 let imposto = 0;
 if (base <= 28467.20) {
 imposto = 0;
 } else if (base <= 33919.80) {
 imposto = (base * 0.075) - 2135.04;
 } else if (base <= 45012.60) {
 imposto = (base * 0.15) - 4679.03;
 } else if (base <= 55976.16) {
 imposto = (base * 0.225) - 8054.97;
 } else {
 imposto = (base * 0.275) - 10853.78;
 }

 if (imposto < 0) imposto = 0;

 // Sem redução especial Lei 15.270 — aplica-se a partir de 2026, não ao AC 2025
 return { impostoFinal: Math.max(0, imposto), reducaoAplicada: 0, isentoLei: false };
 };

 const impCompleta = calcImposto(baseCompleta, rend);
 const impSimplificada = calcImposto(baseSimplificada, rend);

 let modeloVantajoso = 'Completa';
 let impDevido = impCompleta.impostoFinal;
 let baseFinal = baseCompleta;
 let dedFinal = totalDeducoesLegais;
 let redExtra = impCompleta.reducaoAplicada;

 if (impSimplificada.impostoFinal < impCompleta.impostoFinal) {
 modeloVantajoso = 'Simplificada';
 impDevido = impSimplificada.impostoFinal;
 baseFinal = baseSimplificada;
 dedFinal = descontoSimplificado;
 redExtra = impSimplificada.reducaoAplicada;
 }

 const saldo = impDevido - ret;

 setResultado({
 rendimento: rend,
 impostoApurado: impDevido,
 impostoApuradoOpcaoCompleta: impCompleta.impostoFinal,
 impostoApuradoOpcaoSimplificada: impSimplificada.impostoFinal,
 saldoPagarOuRestituir: saldo,
 baseCalculoUtilizada: baseFinal,
 modeloVantajoso,
 totalDeducoesUtilizadas: dedFinal,
 reducaoExtra: redExtra,
 isentoPorLei: impCompleta.isentoLei
 });
 setIsSaved(false);
 };

 const handlePrint = () => {
 if (!resultado || !onNavigate) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const statusResultado = resultado.saldoPagarOuRestituir > 0 ? 'Imposto a Pagar' : resultado.saldoPagarOuRestituir < 0 ? 'A Restituir' : 'Imposto Quitado';

 const data: ReportData = {
 title: 'IRPF Anual — AC 2025 / Exercício 2026',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: 'Não informada',
 cnpj: 'Não informado'
 },
 employee: { name: nome || 'Contribuinte', cpf: cpf || '' },
 reference: 'IRPF-AC2025',

 summary: {
 proventos: resultado.rendimento,
 descontos: resultado.impostoApurado,
 saldo: Math.abs(resultado.saldoPagarOuRestituir),
 },
 items: [],

 summaryCards: [
 { title: 'Rendimentos Brutos', value: resultado.rendimento, colorType: 'neutral', icon: 'payments' },
 { title: 'Imposto Apurado', value: resultado.impostoApurado, colorType: 'blue', icon: 'fact_check' },
 { title: statusResultado, value: Math.abs(resultado.saldoPagarOuRestituir), colorType: resultado.saldoPagarOuRestituir > 0 ? 'red' : 'green', icon: 'account_balance_wallet' }
 ],

 tableTitle: "MEMÓRIA DE CÁLCULO",
 tableHeaders: ["Descrição do Lançamento", "Modelo Utilizado", "Valor (R$)"],
 tableRows: [
 ["Total de Rendimentos Tributáveis", "-", formatCurrency(resultado.rendimento)],
 ["Deduções Utilizadas (Legais/Simplificada)", resultado.modeloVantajoso, formatCurrency(resultado.totalDeducoesUtilizadas)],
 ["Base de Cálculo Estimada", "-", formatCurrency(resultado.baseCalculoUtilizada)],
 ["Imposto Devido Apurado", "-", formatCurrency(resultado.impostoApurado)],
 ["Imposto Já Retido na Fonte (IRRF)", "-", formatCurrency(ret)],
 [statusResultado.toUpperCase(), "-", formatCurrency(Math.abs(resultado.saldoPagarOuRestituir))]
 ],
 notes: "Nota: Este é um simulador gerencial para planejamento tributário. Tabela ano calendário 2025 (exercício 2026) conforme Receita Federal.",
 };
 onNavigate('report', data);
 };

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO DO SIMULADOR */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate && onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">IRPF 2026 <span className="text-slate-400 font-normal text-2xl">(Ano-Calendário 2025)</span></h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">Pessoal & Folha</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Imposto de Renda Pessoa Física</span>
 </div>
 </div>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700">
 <form onSubmit={calcularImpostoCompleto} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 2: DADOS DO CONTRIBUINTE */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Dados do Contribuinte</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Contribuinte</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex.: João da Silva"
 value={nome}
 onChange={(e) => setNome(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="000.000.000-00"
 value={cpf}
 onChange={(e) => handleCpfChange(e.target.value)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: RENDIMENTOS E RETENÇÕES */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Rendimentos e Antecipações</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Rendimento Tributável Total (Anual)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={rendimentos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setRendimentos)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">IRRF Retido na Fonte Anual</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={irrfRetido}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setIrrfRetido)}
 placeholder="Ex: 1.500,00"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 4: DEDUÇÕES LEGAIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-4 text-slate-700">
 <span className="material-symbols-outlined font-bold">list_alt</span>
 <h3 className="text-xs font-bold ">Deduções Legais (Modelo Completo)</h3>
 </div>
 <button
 type="button"
 onClick={() => setDeducoesAccordionOpen(!deducoesAccordionOpen)}
 className="flex items-center gap-2 px-4 py-2 bg-slate-50 text-slate-700 rounded-xl text-[10px] font-bold hover:bg-slate-100 transition-all"
 >
 {deducoesAccordionOpen ? 'Recolher' : 'Expandir'} {deducoesAccordionOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
 </button>
 </div>

 <AnimatePresence>
 {deducoesAccordionOpen && (
 <motion.div
 initial={{ height: 0, opacity: 0 }}
 animate={{ height: 'auto', opacity: 1 }}
 exit={{ height: 0, opacity: 0 }}
 className="overflow-hidden space-y-8"
 >
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Previdência Oficial</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={previdencia} onChange={(e) => handleCurrencyInputChange(e.target.value, setPrevidencia)} placeholder="Ex: 1.500,00" />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Número de Dependentes</label>
 <input type="number" min="0" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={dependentes} onChange={(e) => setDependentes(parseInt(e.target.value) || 0)} placeholder="Ex: 10" />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Despesa Instrução</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={instrucao} onChange={(e) => handleCurrencyInputChange(e.target.value, setInstrucao)} placeholder="Ex: 1.500,00" />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Despesa Médica</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={medica} onChange={(e) => handleCurrencyInputChange(e.target.value, setMedica)} placeholder="Ex: 1.500,00" />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Pensão Alimentícia</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={pensao} onChange={(e) => handleCurrencyInputChange(e.target.value, setPensao)} placeholder="Ex: 1.500,00" />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Outras Deduções</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={outrasDeducoes} onChange={(e) => handleCurrencyInputChange(e.target.value, setOutrasDeducoes)} placeholder="Ex: 1.500,00" />
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 <div className="p-6 bg-slate-500/5 border-2 border-slate-500/10 rounded-xl flex items-center justify-between">
 <div className="flex items-center gap-4 text-slate-400">
 <span className="material-symbols-outlined">calculate</span>
 <p className="text-[10px] font-bold ">Saldo Atual de Deduções Legais:</p>
 </div>
 <p className="text-xl font-bold text-slate-700">{formatCurrency(totalDeducoesLegais)}</p>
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
 <div className="lg:col-span-12 mt-12 leading-none">
 <AnimatePresence mode="wait">
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-[60px] p-12 md:p-20 shadow-xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/30 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">Saldo {resultado.saldoPagarOuRestituir > 0 ? 'a Pagar' : 'a Restituir'}</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(Math.abs(resultado.saldoPagarOuRestituir))}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 Modelo Ótimo: {resultado.modeloVantajoso}
 </div>
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-blue-600 font-bold ">
 Base: {formatCurrency(resultado.baseCalculoUtilizada)}
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Imposto Apurado</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.impostoApurado)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Base Integral</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Imposto Retido</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(ret)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Antecipação Anual</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Deduções Totais</p>
 <p className="text-xl font-bold text-blue-600 transition-colors">{formatCurrency(resultado.totalDeducoesUtilizadas)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">{resultado.modeloVantajoso}</p>
 </div>
 </div>

 {/* EXPLICAÇÃO TÉCNICA */}
 <div className="p-8 bg-blue-50 rounded-lg border border-blue-100 flex flex-col md:flex-row gap-8 items-start md:items-center shadow-sm">
 <div className="size-16 rounded-[22px] bg-white border border-blue-100 flex items-center justify-center shrink-0">
 <span className="material-symbols-outlined text-2xl font-bold text-blue-600">info</span>
 </div>
 <div className="space-y-2 text-blue-900">
 <h4 className="text-xs font-bold tracking-[0.2em] text-blue-600 opacity-80 leading-none">Dica Contábil — Exercício 2026</h4>
 <p className="text-lg font-medium leading-relaxed italic Normal-case">
 O modelo {resultado.modeloVantajoso} apresentou uma economia de {formatCurrency(Math.abs(resultado.impostoApuradoOpcaoCompleta - resultado.impostoApuradoOpcaoSimplificada))} em relação ao outro modelo disponível.
 </p>
 </div>
 </div>
 </div>

 {/* LATERAL: COMPARATIVO DE MODELOS */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm transition-all group">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">compare_arrows</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Comparativo Anual</h4>
 </div>

 <div className="space-y-6">
 <div className="p-6 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
 <span className="text-[10px] font-bold text-slate-500 block leading-none">Modelo Completo</span>
 <p className={`text-xl font-bold ${resultado.modeloVantajoso === 'Completa' ? 'text-blue-600 underline underline-offset-4 decoration-2' : 'text-slate-400 font-medium'}`}>
 {formatCurrency(resultado.impostoApuradoOpcaoCompleta)}
 </p>
 </div>

 <div className="p-6 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
 <span className="text-[10px] font-bold text-slate-500 block leading-none">Modelo Simplificado</span>
 <p className={`text-xl font-bold ${resultado.modeloVantajoso === 'Simplificada' ? 'text-blue-600 underline underline-offset-4 decoration-2' : 'text-slate-400 font-medium'}`}>
 {formatCurrency(resultado.impostoApuradoOpcaoSimplificada)}
 </p>
 </div>

 <div className="py-2" />

 <div className="pt-6 border-t border-slate-100">
 <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic ">
 Tabela progressiva ano calendário 2025 (exercício 2026) conforme Receita Federal. Este simulador serve apenas como base para planejamento tributário.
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

 {!resultado && (
 <div className="mt-12 flex flex-col items-center justify-center p-32 bg-slate-50 rounded-[100px] border-4 border-dashed border-slate-200 opacity-40 hover:opacity-100 transition-all group">
 <div className="w-28 h-28 bg-white rounded-xl flex items-center justify-center shadow-xl mb-12 group-hover:rotate-12 transition-transform">
 <span className="material-symbols-outlined text-7xl text-blue-600">monitoring</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule o Imposto de Renda 2026<br />(Compare Completa vs Simplificada)
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
};

// ===========================================================
// CALCULADORA: Hora Trabalhada
// ===========================================================
export function HoraTrabalhadaCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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

 const [funcionario, setFuncionario] = useState(initialData?.funcionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [salario, setSalario] = useState(initialData?.salario ?? '');
 const [divisor, setDivisor] = useState(initialData?.divisor ?? '220');
 const [isSaved, setIsSaved] = useState(false);
 const [results, setResults] = useState<{
 normal: number;
 extra50: number;
 extra100: number;
 noturno: number;
 } | null>(null);

 const calculate = (e?: React.FormEvent) => {
 if (e) e.preventDefault();
 const s = parseCurrency(salario);
 if (!s) {
 setResults(null);
 return;
 }
 const d = parseFloat(divisor) || 1;
 const horaNormal = s / d;

 setResults({
 normal: horaNormal,
 extra50: horaNormal * 1.5,
 extra100: horaNormal * 2.0,
 noturno: horaNormal * 1.2
 });
 setIsSaved(false);
 };

 const getReportData = (): ReportData => {
 const s = parseCurrency(salario);
 return {
 title: 'Valor de Hora Trabalhada',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: nomeEmpresa || officeData?.companyName || 'Não Informado',
 cnpj: cnpj || officeData?.cnpj || 'Não Informado'
 },
 employee: {
 name: funcionario || 'Não Informado',
 cpf: cpf || 'Não Informado'
 },
 summary: {
 proventos: s,
 descontos: 0,
 saldo: s
 },
 items: [
 { code: 'SAL', description: 'Salário Base', proventos: s },
 { code: 'DIV', description: 'Divisor Mensal (Horas)', proventos: `${divisor}` as any },
 { code: 'HN', description: 'Hora Normal', proventos: results?.normal || 0 }
 ],
 summaryCards: [
 { title: 'Salário Base', value: s, colorType: 'neutral', formatType: 'moeda' },
 { title: 'Carga Horária', value: divisor, subtitle: 'HORAS/MÊS', colorType: 'neutral', formatType: 'numero' },
 { title: 'Valor da Hora Normal', value: results?.normal || 0, colorType: 'blue', formatType: 'moeda' }
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO",
 tableHeaders: ["Descrição da Verba", "Fator / Multiplicador", "Valor Unitário (R$)"],
 tableRows: [
 ["Hora Normal (Base)", "1.0x", formatNumber(results?.normal || 0)],
 ["Hora Extra (50%)", "1.5x", formatNumber(results?.extra50 || 0)],
 ["Hora Extra (100%)", "2.0x", formatNumber(results?.extra100 || 0)],
 ["Adicional Noturno Urbano (20%)", "1.2x", formatNumber(results?.noturno || 0)]
 ],
 notes: "Atenção: Esta é uma tabela de referência unitária. Para o cálculo do recibo de pagamento (holerite), multiplique estes valores unitários pela quantidade de horas efetivamente trabalhadas no mês, lembrando de calcular o DSR (Descanso Semanal Remunerado) sobre as horas extras.",
 reference: 'HOR-TRAB-REF'
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: funcionario || 'Simulação Avulsa',
 type: 'Valor da Hora',
 module: 'pessoal',
 value: results.normal,
 action: 'Simulação Salva',
 calculatorId: 'hora-trabalhada',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, funcionario, cpf, salario, divisor }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!results) return;
 onNavigate('report', getReportData());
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
 Valor da Hora Trabalhada
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">
 Pessoal & Folha
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Verbas Unitárias
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700">
 <form onSubmit={calculate} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: DADOS DA EMPRESA */}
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

 {/* SEÇÃO 2: DADOS DO FUNCIONÁRIO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados do Funcionário</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nome Completo</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all placeholder:text-slate-400"
 value={funcionario}
 onChange={(e) => setFuncionario(e.target.value)}
 placeholder="Ex.: João da Silva"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={cpf}
 onChange={(e) => setCpf(maskCPF(e.target.value))}
 placeholder="000.000.000-00"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: DADOS DE CÁLCULO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados para Cálculo</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Salário Base Mensal</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={salario}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setSalario)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Carga Horária / Divisor</label>
 <div className="relative">
 <select
 value={divisor}
 onChange={(e) => setDivisor(e.target.value)}
 className="w-full bg-white border-2 border-slate-200 rounded-xl px-4 py-4 text-xs font-bold text-slate-700 outline-none focus:border-blue-500 transition-all appearance-none shadow-sm cursor-pointer"
 required
 >
 <option value="220">220 (Padão CLT)</option>
 <option value="200">200 (40h/Semana)</option>
 <option value="180">180 (36h/Semana)</option>
 <option value="150">150 (30h/Semana)</option>
 </select>
 <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
 <ArrowLeft size={20} className="-rotate-90" />
 </div>
 </div>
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
 <span className="text-[10px] font-bold text-blue-600">Valor da Hora Normal</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-2xl leading-none">
 {formatCurrency(results.normal)}
 <span className="text-2xl text-slate-400 ml-4 font-bold italic">/Hora</span>
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-slate-100 backdrop-blur-md rounded-full text-[11px] font-bold text-slate-600 border border-slate-200 shadow-sm">
 Salário Base: {salario}
 </div>
 <div className="px-6 py-2 bg-blue-600/5 backdrop-blur-md rounded-full text-[11px] font-bold text-blue-600 border border-blue-600/10 shadow-sm font-bold">
 Divisor {divisor}h
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-100">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-slate-100/50 border border-slate-200 rounded-[30px] p-6 flex flex-col items-center justify-center text-center backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Extra (50%)
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(results.extra50)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic">Fator 1.5x</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-slate-100/50 border border-slate-200 rounded-[30px] p-6 flex flex-col items-center justify-center text-center backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Extra (100%)
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(results.extra100)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic">Fator 2.0x</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-slate-100/50 border border-slate-200 rounded-[30px] p-6 flex flex-col items-center justify-center text-center backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
 Noturno (20%)
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(results.noturno)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic">Fator 1.2x</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-12 backdrop-blur-xl transition-all">
 <div className="space-y-10">
 <h4 className="text-lg font-bold text-slate-800">Memória de Cálculo</h4>

 <div className="space-y-6">
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 leading-none block">Base de Cálculo</span>
 <span className="text-sm font-bold text-slate-800 leading-none">{salario}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-400 leading-none block">Divisor Mensal</span>
 <span className="text-sm font-bold text-slate-800 leading-none">{divisor} horas</span>
 </div>
 <div className="pt-6 border-t border-white/10">
 <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic ">
 Fórmula: Salário Base / Divisor = Valor Unitário da Hora. Os adicionais são aplicados sobre este valor base.
 </p>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-600/5 rounded-xl border border-blue-600/10 flex gap-4 shadow-sm transition-all group">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <p className="text-[10px] leading-relaxed text-blue-700 font-medium italic normal-case">
 O divisor 220 é o padrão para quem trabalha 44h semanais. Para jornadas de 40h ou 36h, utilize os divisores 200 ou 180 respectivamente.
 </p>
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
 <span className="material-symbols-outlined text-7xl text-blue-600">timer</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Insira o salário e o divisor<br />para calcular os valores unitários
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Provisão Mensal — Constantes
// ===========================================================
const PROVISAO_REGIMES = {
 simples: {
 label: "Simples Nacional",
 encargos: { fgts: 0.08, inssPatronal: 0, rat: 0, terceirosSistemaS: 0 }
 },
 presumidoReal: {
 label: "Lucro Presumido / Lucro Real",
 encargos: { fgts: 0.08, inssPatronal: 0.20, rat: 0.02, terceirosSistemaS: 0.058 }
 }
} as const;

type ProvisaoRegimeKey = keyof typeof PROVISAO_REGIMES;
type RatGrau = 'leve' | 'medio' | 'grave';
const RAT_VALUES: Record<RatGrau, number> = { leve: 0.01, medio: 0.02, grave: 0.03 };

export function ProvisaoCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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

 const [funcionario, setFuncionario] = useState(initialData?.funcionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [salario, setSalario] = useState(initialData?.salario ?? '');
 const [regime, setRegime] = useState<ProvisaoRegimeKey>(initialData?.regime ?? 'simples');
 const [ratGrau, setRatGrau] = useState<RatGrau>(initialData?.ratGrau ?? 'medio');
 const [incluirMulta, setIncluirMulta] = useState(initialData?.incluirMulta ?? false);
 const [results, setResults] = useState<{
 decimo: number;
 ferias: number;
 terco: number;
 baseProvisao: number;
 fgts: number;
 inssPatronal: number;
 rat: number;
 sistemaS: number;
 totalEncargos: number;
 reservaTotal: number;
 baseSalto: number;
 fgtsMensal: number;
 multaRescisoria: number;
 custoTotalComRescisao: number;
 } | null>(null);

 const isLucroReal = regime === 'presumidoReal';

 const calculate = (e?: React.FormEvent) => {
 if (e) e.preventDefault();
 if (!salario) { setResults(null); return; }

 const baseSalto = parseCurrency(salario);
 const regimeData = PROVISAO_REGIMES[regime];
 const ratValue = isLucroReal ? RAT_VALUES[ratGrau] : 0;

 const decimo = baseSalto / 12;
 const ferias = baseSalto / 12;
 const terco = ferias / 3;
 const baseProvisao = decimo + ferias + terco;

 const fgts = baseProvisao * regimeData.encargos.fgts;
 const inssPatronal = baseProvisao * regimeData.encargos.inssPatronal;
 const rat = baseProvisao * ratValue;
 const sistemaS = baseProvisao * regimeData.encargos.terceirosSistemaS;

 const totalEncargos = fgts + inssPatronal + rat + sistemaS;
 const reservaTotal = baseProvisao + totalEncargos;

 const fgtsMensal = baseSalto * 0.08;
 // Multa rescisória: 40% sobre FGTS total (salário + 13º + férias + 1/3)
 const multaRescisoria = (fgtsMensal + fgts) * 0.40;
 const custoTotalComRescisao = reservaTotal + multaRescisoria;

 setResults({
 decimo, ferias, terco, baseProvisao,
 fgts, inssPatronal, rat, sistemaS,
 totalEncargos, reservaTotal, baseSalto,
 fgtsMensal, multaRescisoria, custoTotalComRescisao
 });
 };

 const [isSaved, setIsSaved] = useState(false);
 const ratPercent = isLucroReal ? RAT_VALUES[ratGrau] * 100 : 0;

 const getReportData = (): ReportData => {
 const baseRows: string[][] = [
 ["Provisão de 13º Salário", "1/12 avos", formatNumber(results?.decimo || 0)],
 ["Provisão de Férias", "1/12 avos", formatNumber(results?.ferias || 0)],
 ["Provisão de 1/3 Constitucional", "1/3 sobre férias", formatNumber(results?.terco || 0)],
 ["Base de Provisão", "-", formatNumber(results?.baseProvisao || 0)],
 ["FGTS (8%)", "sobre base de provisão", formatNumber(results?.fgts || 0)],
 ];
 if (isLucroReal) {
 baseRows.push(["INSS Patronal (20%)", "sobre base de provisão", formatNumber(results?.inssPatronal || 0)]);
 baseRows.push([`RAT (${ratPercent}%)`, "sobre base de provisão", formatNumber(results?.rat || 0)]);
 baseRows.push(["Sistema S (5,8%)", "sobre base de provisão", formatNumber(results?.sistemaS || 0)]);
 }
 baseRows.push(["RESERVA MENSAL TOTAL", "-", formatNumber(results?.reservaTotal || 0)]);
 if (incluirMulta && results) {
 baseRows.push(["Provisão Multa Rescisória (40% FGTS)", "sobre FGTS total (salário + provisões)", formatNumber(results.multaRescisoria)]);
 baseRows.push(["CUSTO TOTAL C/ RESCISÃO", "-", formatNumber(results.custoTotalComRescisao)]);
 }
 return {
 title: 'Provisão Mensal',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: funcionario || 'Não Informado', cpf: cpf || 'Não Informado' },
 summary: {
 proventos: results?.baseSalto || 0,
 descontos: results?.reservaTotal || 0,
 saldo: (results?.baseSalto || 0) + (results?.reservaTotal || 0)
 },
 summaryCards: [
 { title: 'Salário Base', value: formatCurrency(results?.baseSalto || 0), colorType: 'neutral', icon: 'payments' },
 { title: 'Regime Tributário', value: PROVISAO_REGIMES[regime].label, colorType: 'orange', icon: 'analytics' },
 { title: 'Custo Mensal de Provisão', value: formatCurrency(results?.reservaTotal || 0), colorType: 'red', icon: 'trending_up' }
 ],
 tableTitle: "MEMÓRIA DE CÁLCULO",
 tableHeaders: ["Descrição da Provisão", "Fator / Referência", "Custo Mensal (R$)"],
 tableRows: baseRows,
 notes: `Regime: ${PROVISAO_REGIMES[regime].label}. Atenção ao Fluxo de Caixa: Este relatório demonstra o custo mensal invisível do funcionário. Recomenda-se que a empresa reserve este valor mensalmente para garantir o pagamento de férias e 13º salário no final do ano sem comprometer o capital de giro.${incluirMulta ? ' A multa de 40% incide sobre o saldo total do FGTS em caso de demissão sem justa causa. Esta é uma estimativa mensal proporcional.' : ''}`,
 reference: 'PROV-2026-REF'
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: funcionario || nomeEmpresa || 'Simulação Avulsa',
 type: 'Provisão Mensal',
 module: 'pessoal',
 value: incluirMulta ? results.custoTotalComRescisao : results.reservaTotal,
 action: 'Simulação Salva',
 calculatorId: 'provisao-mensal',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, funcionario, cpf, salario, regime, ratGrau, incluirMulta }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!results) return;
 onNavigate('report', getReportData());
 };

 useEffect(() => {
 if (salario) {
 calculate();
 } else {
 setResults(null);
 }
 }, [salario, regime, ratGrau]);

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
 Provisão de 13º e Férias
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">
 Pessoal & Folha
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Provisão Mensal Trabalhista
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700">
 <form onSubmit={calculate} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: DADOS DA EMPRESA */}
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

 {/* SEÇÃO 2: DADOS DO FUNCIONÁRIO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados do Funcionário</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nome Completo</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 focus:border-blue-500 transition-all placeholder:text-slate-400"
 value={funcionario}
 onChange={(e) => setFuncionario(e.target.value)}
 placeholder="Ex.: João da Silva"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={cpf}
 onChange={(e) => setCpf(maskCPF(e.target.value))}
 placeholder="000.000.000-00"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: DADOS DE CÁLCULO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados para Cálculo</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
 {/* Salário Base */}
 <div className="space-y-2">
 <label className="block text-xs font-medium">Salário Base (R$)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={salario}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setSalario)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>

 {/* Regime Tributário */}
 <div className="space-y-2">
 <label className="block text-xs font-medium">Regime Tributário</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={regime}
 onChange={(e) => setRegime(e.target.value as ProvisaoRegimeKey)}
 >
 <option value="simples">Simples Nacional</option>
 <option value="presumidoReal">Lucro Presumido / Lucro Real</option>
 </select>
 {/* Breakdown de encargos por regime */}
 <div className="mt-2 p-3 bg-slate-50 rounded-xl border border-slate-100 text-[10px] text-slate-500 space-y-1.5">
 {regime === 'simples' ? (
 <>
 <div className="flex justify-between"><span>FGTS</span><span className="font-bold text-slate-700">8%</span></div>
 <div className="flex justify-between text-green-600"><span>INSS Patronal</span><span className="font-bold ">Isento</span></div>
 <div className="flex justify-between text-green-600"><span>RAT</span><span className="font-bold ">Isento</span></div>
 <div className="flex justify-between text-green-600"><span>Sistema S</span><span className="font-bold ">Isento</span></div>
 <div className="border-t border-slate-200 pt-1 flex justify-between font-bold text-slate-700"><span>Total de Encargos</span><span>8%</span></div>
 </>
 ) : (
 <>
 <div className="flex justify-between"><span>FGTS</span><span className="font-bold text-slate-700">8%</span></div>
 <div className="flex justify-between"><span>INSS Patronal</span><span className="font-bold text-slate-700">20%</span></div>
 <div className="flex justify-between"><span>RAT (médio)</span><span className="font-bold text-slate-700">2%</span></div>
 <div className="flex justify-between"><span>Sistema S</span><span className="font-bold text-slate-700">5,8%</span></div>
 <div className="border-t border-slate-200 pt-1 flex justify-between font-bold text-slate-700"><span>Total de Encargos</span><span>35,8%</span></div>
 </>
 )}
 </div>
 </div>
 </div>

 {/* RAT ajustável — apenas Lucro Presumido/Real */}
 {isLucroReal && (
 <div className="space-y-3">
 <label className="block text-xs font-bold text-slate-600 ml-1">Grau de Risco (RAT)</label>
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
 {(['leve', 'medio', 'grave'] as RatGrau[]).map((grau) => {
 const labels: Record<RatGrau, string> = { leve: 'Leve — 1%', medio: 'Médio — 2%', grave: 'Grave — 3%' };
 const descs: Record<RatGrau, string> = { leve: 'escritório, comércio', medio: 'indústria leve, serviços gerais', grave: 'construção civil, mineração' };
 const isSelected = ratGrau === grau;
 return (
 <button
 key={grau}
 type="button"
 onClick={() => setRatGrau(grau)}
 className={`p-3 rounded-xl border-2 text-left transition-all ${isSelected ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-slate-300:border-slate-600'}`}
 >
 <div className={`text-xs font-bold ${isSelected ? 'text-blue-600' : 'text-slate-700'}`}>{labels[grau]}</div>
 <div className="text-[10px] text-slate-400 mt-0.5">{descs[grau]}</div>
 </button>
 );
 })}
 </div>
 </div>
 )}

 {/* Toggle Multa Rescisória */}
 <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
 <div>
 <div className="text-xs font-bold text-slate-700">Incluir Provisão de Multa Rescisória</div>
 <div className="text-[10px] text-slate-400 mt-0.5">40% sobre o FGTS total (salário + provisões de 13º, férias e 1/3)</div>
 </div>
 <button
 type="button"
 onClick={() => setIncluirMulta(!incluirMulta)}
 className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors ${incluirMulta ? 'bg-blue-600' : 'bg-slate-200'}`}
 >
 <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${incluirMulta ? 'translate-x-5' : 'translate-x-0'}`} />
 </button>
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
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Valor Custo de Provisão</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-2xl leading-none">
 {formatCurrency(incluirMulta ? results.custoTotalComRescisao : results.reservaTotal)}
 <span className="text-2xl text-slate-400 ml-4 font-bold italic">/Mês</span>
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-blue-600/5 backdrop-blur-md rounded-full text-[11px] font-bold text-blue-600 border border-blue-600/10 shadow-sm flex items-center gap-2">
 <span className="material-symbols-outlined text-[14px]">savings</span>
 Reserva Mensal Recomendada
 </div>
 <div className="px-6 py-2 bg-slate-100 backdrop-blur-md rounded-full text-[11px] font-bold text-slate-600 border border-slate-200 shadow-sm">
 Salário Base: {formatCurrency(results.baseSalto)}
 </div>
 <div className={`px-6 py-2 backdrop-blur-md rounded-full text-[11px] font-bold border shadow-sm ${regime === 'simples' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-orange-50 text-orange-700 border-orange-100'}`}>
 {PROVISAO_REGIMES[regime].label}
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS */}
 <div className="flex flex-wrap gap-4 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 13º Salário (1/12 avos)
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(results.decimo)}</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] p-6 bg-slate-50 rounded-xl border border-slate-200 backdrop-blur-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-4 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Férias (1/12 avos)
 </p>
 <p className="text-xl font-bold text-slate-800 group-hover:text-blue-600:text-blue-400 transition-colors">{formatCurrency(results.ferias)}</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[480px]">
 <div className="bg-slate-50 rounded-[50px] border border-slate-200 p-12 h-full space-y-10 backdrop-blur-xl transition-all">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">receipt_long</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-3">
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-500">13º Salário (1/12)</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.decimo)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-500">Férias (1/12)</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.ferias)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-500">1/3 sobre Férias</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.terco)}</span>
 </div>
 <div className="flex justify-between items-center border-b-2 border-slate-300 pb-3">
 <span className="text-[10px] font-bold text-slate-600 ">Base de Provisão</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(results.baseProvisao)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-500">FGTS (8%)</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.fgts)}</span>
 </div>
 {isLucroReal && (
 <>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-500">INSS Patronal (20%)</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.inssPatronal)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-500">RAT ({ratPercent}%)</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.rat)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-200 pb-3">
 <span className="text-[10px] font-bold text-slate-500">Sistema S (5,8%)</span>
 <span className="text-sm font-bold text-slate-700">{formatCurrency(results.sistemaS)}</span>
 </div>
 </>
 )}
 <div className="flex justify-between items-center pt-2">
 <span className="text-[11px] font-bold text-blue-500 ">Reserva Mensal Total</span>
 <span className="text-2xl font-bold text-blue-600">{formatCurrency(results.reservaTotal)}</span>
 </div>
 {incluirMulta && (
 <>
 <div className="border-t-2 border-dashed border-orange-300 pt-3 mt-2" />
 <div className="flex justify-between items-center border-b border-orange-200 pb-3">
 <span className="text-[10px] font-bold text-orange-500 ">Multa Rescisória (40% FGTS)</span>
 <span className="text-sm font-bold text-orange-600">{formatCurrency(results.multaRescisoria)}</span>
 </div>
 <div className="flex justify-between items-center pt-2">
 <span className="text-[11px] font-bold text-orange-500 ">Custo Total c/ Rescisão</span>
 <span className="text-2xl font-bold text-orange-600">{formatCurrency(results.custoTotalComRescisao)}</span>
 </div>
 </>
 )}
 </div>

 <div className="p-6 bg-blue-50 rounded-xl border border-blue-100 flex gap-4">
 <span className="material-symbols-outlined text-blue-500 text-[20px] flex-shrink-0">info</span>
 <div className="space-y-2">
 <span className="text-[10px] font-bold text-blue-600 block">Comentário Técnico</span>
 <p className="text-[10px] leading-relaxed text-blue-700 font-medium italic">
 {regime === 'simples'
 ? 'Simples Nacional: empresa isenta de INSS Patronal, RAT e Sistema S. Apenas FGTS (8%) incide sobre a base de provisão.'
 : 'Lucro Presumido/Real: encargos completos. RAT e Sistema S incidem apenas sobre 13º + férias (sem o 1/3 constitucional).'}
 </p>
 {incluirMulta && (
 <p className="text-[10px] leading-relaxed text-orange-600 font-medium italic">
 A multa de 40% incide sobre o saldo total do FGTS em caso de demissão sem justa causa. Esta é uma estimativa mensal proporcional.
 </p>
 )}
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
 <span className="material-symbols-outlined text-7xl text-blue-600">account_balance_wallet</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Insira o salário base e selecione o regime tributário<br />para calcular a reserva mensal
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Estabilidade Provisória — Constantes
// ===========================================================
const EST_TIPOS = {
 gestante: { label: 'Regra 1: Gestante (5 meses pós-parto)', campoData: 'Data do Parto (Fato Gerador)', base: 'Art. 10, II, "b" do ADCT da CF/88', descricao: 'Estabilidade desde a confirmação da gravidez até 5 meses após o parto.', periodo: '5 meses pós-parto' },
 acidente: { label: 'Regra 2: Acidente de Trabalho (12 meses pós-retorno)', campoData: 'Data de Retorno ao Trabalho', base: 'Art. 118 da Lei 8.213/91', descricao: 'Estabilidade por 12 meses após o retorno ao trabalho.', periodo: '12 meses pós-retorno' },
 cipaEleito: { label: 'Regra 3: CIPA — Membro Eleito', campoData: 'Data de Posse na CIPA', base: 'CLT Art. 165 e Súmula TST 339', descricao: 'Membro eleito da CIPA: estabilidade durante o mandato + 1 ano após o término.', periodo: 'Mandato + 12 meses', temMandato: true, labelMandato: 'Duração do mandato (meses)', padraoMandato: 12 },
 cipaCandidato: { label: 'Regra 4: CIPA — Candidato Não Eleito', campoData: 'Data do Registro da Candidatura', base: 'CLT Art. 165 e Súmula TST 339', descricao: 'Candidato não eleito: estabilidade por 1 ano a partir do registro da candidatura.', periodo: '12 meses' },
 dirigenteSindical: { label: 'Regra 5: Dirigente Sindical', campoData: 'Data de Eleição / Posse', base: 'CLT Art. 543 §3º', descricao: 'Estabilidade durante o mandato + 1 ano após o término. Inclui suplentes.', periodo: 'Mandato + 12 meses', temMandato: true, labelMandato: 'Duração do mandato (meses)', padraoMandato: 36 },
 reabilitadoINSS: { label: 'Regra 6: Reabilitado INSS', campoData: 'Data de Retorno após Reabilitação', base: 'Lei 8.213/91 Art. 93', descricao: 'Empregado reabilitado: estabilidade por 12 meses após o retorno ao trabalho.', periodo: '12 meses pós-retorno' },
 representanteEmpregados: { label: 'Regra 7: Representante dos Empregados', campoData: 'Data de Eleição', base: 'CLT Art. 510-D', descricao: 'Representante eleito: estabilidade durante o mandato + 1 ano após o término.', periodo: 'Mandato + 12 meses', temMandato: true, labelMandato: 'Duração do mandato (meses)', padraoMandato: 12 },
 doencaGrave: { label: 'Regra 8: Portador de Doença Grave', campoData: 'Data do Diagnóstico', base: 'Súmula TST 443', descricao: 'Estabilidade enquanto durar o tratamento. Prazo estimado conforme orientação médica.', periodo: 'Conforme tratamento', temMandato: true, labelMandato: 'Duração estimada do tratamento (meses)', padraoMandato: 12 },
 preAposentadoria: { label: 'Regra 9: Pré-aposentadoria (CCT/ACT)', campoData: 'Data Prevista de Aposentadoria', base: 'Convenção / Acordo Coletivo', descricao: 'Prazo conforme CCT/ACT aplicável. Geralmente 24 meses antes da aposentadoria.', periodo: 'Conforme CCT/ACT', temMandato: true, labelMandato: 'Meses de antecedência previstos na CCT', padraoMandato: 24, isPreAposen: true },
} as const;
type EstTipoKey = keyof typeof EST_TIPOS;

const EST_EXCECOES: Record<string, string[]> = {
 gestante: ["Falta grave comprovada mediante inquérito judicial", "Extinção do estabelecimento (encerramento total da empresa)", "Término de contrato de experiência anterior à confirmação da gravidez"],
 acidente: ["Falta grave comprovada mediante inquérito judicial", "Extinção total da empresa", "Pedido de demissão voluntário do empregado"],
 cipaEleito: ["Falta grave comprovada mediante inquérito judicial", "Extinção do estabelecimento", "Término do mandato + 1 ano (sem reeleição)"],
 cipaCandidato: ["Falta grave comprovada mediante inquérito judicial", "Extinção do estabelecimento", "Não eleição e término do período de 1 ano"],
 dirigenteSindical: ["Falta grave — apurada em inquérito judicial", "Extinção da empresa ou do estabelecimento", "Término do mandato + 1 ano (sem recondução)"],
 reabilitadoINSS: ["Falta grave comprovada", "Extinção total da empresa", "Pedido de demissão voluntário"],
 representanteEmpregados: ["Falta grave comprovada mediante inquérito judicial", "Extinção do estabelecimento", "Término do mandato + 1 ano (sem reeleição)"],
 doencaGrave: ["Alta médica definitiva comprovada", "Extinção total da empresa", "Pedido de demissão voluntário"],
 preAposentadoria: ["Falta grave comprovada", "Extinção da empresa", "Pedido de demissão voluntário", "Aposentadoria efetivada antes do prazo"],
};

export function EstabilidadeProvisoriaCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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

 const [nomeFuncionario, setNomeFuncionario] = useState(initialData?.nomeFuncionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [tipoEstabilidade, setTipoEstabilidade] = useState(initialData?.tipoEstabilidade ?? '');
 const [dataBase, setDataBase] = useState(initialData?.dataBase ?? '');
 const [campoAdicional, setCampoAdicional] = useState(initialData?.campoAdicional ?? '');
 const [tipoContrato, setTipoContrato] = useState<'indeterminado' | 'experiencia' | 'determinado'>(initialData?.tipoContrato ?? 'indeterminado');
 const [calcularIndenizacao, setCalcularIndenizacao] = useState(initialData?.calcularIndenizacao ?? false);
 const [salarioIndenizacao, setSalarioIndenizacao] = useState(initialData?.salarioIndenizacao ?? '');
 const [anosEmpresaInden, setAnosEmpresaInden] = useState(initialData?.anosEmpresaInden ?? '');
 const [exceecoesAberta, setExceecoesAberta] = useState(false);
 const [result, setResult] = useState<any>(null);
 const [isSaved, setIsSaved] = useState(false);

 const tipoConfig = tipoEstabilidade ? (EST_TIPOS[tipoEstabilidade as EstTipoKey] as any) : null;
 const valorAdicional = parseInt(campoAdicional) || tipoConfig?.padraoMandato || 12;

 const projetarEstabilidade = () => {
 if (!dataBase || !tipoEstabilidade || !tipoConfig) { setResult(null); return; }
 const dataOrigem = new Date(dataBase + 'T00:00:00');
 let dataFim: Date;
 let fimMandato: Date | undefined;
 let dataInicio: Date = dataOrigem;

 if (tipoConfig.isPreAposen) {
 dataInicio = estSubMeses(dataOrigem, valorAdicional);
 dataFim = dataOrigem;
 } else if (tipoEstabilidade === 'gestante') {
 dataFim = estAddMeses(dataOrigem, 5);
 } else if (tipoEstabilidade === 'acidente' || tipoEstabilidade === 'cipaCandidato' || tipoEstabilidade === 'reabilitadoINSS') {
 dataFim = estAddMeses(dataOrigem, 12);
 } else if (tipoEstabilidade === 'cipaEleito' || tipoEstabilidade === 'dirigenteSindical' || tipoEstabilidade === 'representanteEmpregados') {
 fimMandato = estAddMeses(dataOrigem, valorAdicional);
 dataFim = estAddMeses(fimMandato, 12);
 } else if (tipoEstabilidade === 'doencaGrave') {
 dataFim = estAddMeses(dataOrigem, valorAdicional);
 } else {
 dataFim = estAddMeses(dataOrigem, 12);
 }

 const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
 const diffDias = Math.ceil((dataFim.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
 const totalDias = Math.ceil((dataFim.getTime() - dataInicio.getTime()) / (1000 * 60 * 60 * 24));
 const diasDecorridos = Math.max(0, Math.ceil((hoje.getTime() - dataInicio.getTime()) / (1000 * 60 * 60 * 24)));
 const percentual = Math.min(100, Math.max(0, Math.round((diasDecorridos / totalDias) * 100)));

 let status: string, statusLabel: string;
 if (diffDias < 0) { status = 'encerrada'; statusLabel = `Estabilidade Encerrada há ${Math.abs(diffDias)} dia(s).`; }
 else if (diffDias <= 30) { status = 'critico'; statusLabel = `Atenção! Encerra em ${diffDias} dia(s).`; }
 else if (diffDias <= 60) { status = 'atencao'; statusLabel = `Encerra em ${diffDias} dias.`; }
 else if (diffDias <= 90) { status = 'proximo'; statusLabel = `Ativa. Encerra em ${diffDias} dias.`; }
 else { status = 'ativa'; statusLabel = 'Estabilidade Ativa. Demissão sem justa causa vedada.'; }

 setResult({ dataFim, dataInicio, fimMandato, ativa: diffDias >= 0, status, statusLabel, diasRestantes: Math.max(0, diffDias), diasDecorridos, totalDias, percentual, periodoGarantia: tipoConfig.periodo, baseLegal: tipoConfig.base, descricao: tipoConfig.descricao });
 setIsSaved(false);
 };

 const calcIndenizacao = () => {
 if (!result || !salarioIndenizacao) return null;
 const sal = parseCurrency(salarioIndenizacao);
 const anos = parseFloat(anosEmpresaInden) || 0;
 const mesesRestantes = result.diasRestantes / 30;
 const mesesAnoProp = Math.round((anos % 1) * 12) || 12;
 const salariosPeriodo = Math.round(sal * mesesRestantes * 100) / 100;
 const feriasProp = Math.round((sal / 12) * mesesAnoProp * 100) / 100;
 const umTercoFerias = Math.round(feriasProp / 3 * 100) / 100;
 const decimoTerceiro = Math.round((sal / 12) * mesesAnoProp * 100) / 100;
 const multaFGTS = Math.round(sal * 0.08 * (anos * 12) * 0.40 * 100) / 100;
 const diasAviso = Math.min(90, 30 + Math.floor(anos) * 3);
 const avisoPrevo = Math.round((sal / 30) * diasAviso * 100) / 100;
 const total = Math.round((salariosPeriodo + feriasProp + umTercoFerias + decimoTerceiro + multaFGTS + avisoPrevo) * 100) / 100;
 return { salariosPeriodo, feriasProp, umTercoFerias, decimoTerceiro, multaFGTS, avisoPrevo, total, diasAviso };
 };

 const getStatusColors = (status: string) => {
 switch (status) {
 case 'critico': return { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', icon: 'text-red-500', bar: 'bg-red-500' };
 case 'atencao': return { bg: 'bg-orange-50', border: 'border-orange-200', text: 'text-orange-700', icon: 'text-orange-500', bar: 'bg-orange-500' };
 case 'proximo': return { bg: 'bg-yellow-50', border: 'border-yellow-200', text: 'text-yellow-700', icon: 'text-yellow-500', bar: 'bg-yellow-500' };
 case 'encerrada': return { bg: 'bg-slate-100', border: 'border-slate-200', text: 'text-slate-600', icon: 'text-slate-400', bar: 'bg-slate-400' };
 default: return { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', icon: 'text-emerald-500', bar: 'bg-emerald-500' };
 }
 };

 const getReportData = (): ReportData => {
 const inden = calcularIndenizacao ? calcIndenizacao() : null;
 const excecoes = EST_EXCECOES[tipoEstabilidade] || [];
 const tableRows: [string, string, string][] = [
 ['Modalidade', tipoConfig?.base || '', tipoConfig?.label || ''],
 ['Fato Gerador', (tipoConfig?.campoData || '-'), dataBase ? new Date(dataBase + 'T00:00:00').toLocaleDateString('pt-BR') : '-'],
 ['Período de Garantia', '-', result?.periodoGarantia || ''],
 ...(result?.fimMandato ? [['Término do Mandato', '-', result.fimMandato.toLocaleDateString('pt-BR')] as [string, string, string]] : []),
 ['Término da Estabilidade', '-', result?.dataFim.toLocaleDateString('pt-BR') || ''],
 ['Dias Decorridos', `${result?.percentual || 0}% do período`, `${result?.diasDecorridos || 0} dias`],
 ['Dias Restantes', '-', `${result?.diasRestantes || 0} dias`],
 ['Status', '-', result?.statusLabel || ''],
 ...(excecoes.length ? [['— EXCEÇÕES LEGAIS —', '', ''] as [string, string, string], ...excecoes.map((e, i) => [`Exceção ${i + 1}`, tipoConfig?.base || '', e] as [string, string, string])] : []),
 ...(inden ? [
 ['— ESTIMATIVA DE RISCO — DEMISSÃO IRREGULAR —', '', ''] as [string, string, string],
 ['Salários do período estabilitário', `${(result.diasRestantes / 30).toFixed(1)} meses`, formatNumber(inden.salariosPeriodo)],
 ['Férias proporcionais + 1/3', '—', formatNumber(inden.feriasProp + inden.umTercoFerias)],
 ['13º proporcional', '—', formatNumber(inden.decimoTerceiro)],
 ['Multa FGTS 40%', '40% × fundo acumulado', formatNumber(inden.multaFGTS)],
 [`Aviso prévio (${inden.diasAviso}d)`, '—', formatNumber(inden.avisoPrevo)],
 ['PASSIVO ESTIMADO TOTAL', '', formatNumber(inden.total)],
 ] as [string, string, string][] : []),
 ];
 return {
 title: 'Estabilidade Provisória',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: razaoSocial || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: nomeFuncionario, cpf },
 summary: { proventos: inden?.total || 0, descontos: 0, saldo: inden?.total || 0 },
 summaryCards: [
 { title: 'Tipo de Estabilidade', value: tipoConfig?.label || tipoEstabilidade, colorType: 'neutral', icon: 'verified_user' },
 { title: 'Fato Gerador', value: dataBase ? new Date(dataBase + 'T00:00:00').toLocaleDateString('pt-BR') : '-', colorType: 'neutral', icon: 'event' },
 { title: 'Fim da Estabilidade', value: result?.dataFim.toLocaleDateString('pt-BR') || '', colorType: result?.ativa ? 'green' : 'neutral', icon: 'event_available' },
 ],
 tableTitle: 'Memória de Cálculo',
 tableHeaders: ['Parâmetro', 'Base Legal', 'Resultado'],
 tableRows,
 notes: 'Aviso Legal: A demissão sem justa causa de empregado em estabilidade sujeita a empresa à reintegração imediata ou pagamento de indenização substitutiva. Consulte o departamento jurídico antes de processar rescisões.',
 };
 };

 const handleSave = () => {
 if (!result) return;
 logSimulation({ client: nomeFuncionario || 'Não Informado', type: 'Estabilidade Provisória', module: 'pessoal', value: result.ativa ? 1 : 0, action: 'Simulação Salva', calculatorId: 'estabilidade-provisoria', detalhesCalculo: getReportData(), inputData: { razaoSocial, cnpj, nomeFuncionario, cpf, tipoEstabilidade, dataBase, campoAdicional, tipoContrato, calcularIndenizacao, salarioIndenizacao, anosEmpresaInden } });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => { if (!result) return; onNavigate('report', getReportData()); };

 useEffect(() => {
 if (dataBase && tipoEstabilidade) projetarEstabilidade();
 }, [dataBase, tipoEstabilidade, campoAdicional]);

 const indenizacao = calcularIndenizacao ? calcIndenizacao() : null;
 const colors = result ? getStatusColors(result.status) : null;
 const excecoes = tipoEstabilidade ? (EST_EXCECOES[tipoEstabilidade] || []) : [];

 return (
 <div className="max-w-6xl mx-auto">
 {/* CABEÇALHO */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button onClick={() => onNavigate && onNavigate('dashboard')} className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95">
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Estabilidade Provisória</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">Pessoal & Folha</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Garantia de Emprego CLT</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); projetarEstabilidade(); }} className="p-6 md:p-8 space-y-10">

 {/* SEÇÃO 1: EMPRESA */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-6">
 <h3 className="text-xs font-bold text-slate-700">Dados da Empresa</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400" placeholder="Ex.: Unic Construções LTDA" value={razaoSocial} onChange={(e) => setRazaoSocial(e.target.value)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" placeholder="00.000.000/0000-00" value={cnpj} onChange={(e) => setCnpj(maskCNPJ(e.target.value))} />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: FUNCIONÁRIO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Dados do Funcionário</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nome Completo</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400" placeholder="Ex.: João da Silva" value={nomeFuncionario} onChange={(e) => setNomeFuncionario(e.target.value)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} placeholder="000.000.000-00" />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: DADOS DO CÁLCULO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <h3 className="text-xs font-bold text-slate-700">Dados para Cálculo</h3>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">

 {/* TIPO DE ESTABILIDADE */}
 <div className="space-y-2 lg:col-span-2">
 <label className="block text-xs font-medium">Tipo de Estabilidade</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={tipoEstabilidade}
 onChange={(e) => {
 const novoTipo = e.target.value;
 setTipoEstabilidade(novoTipo);
 const cfg = EST_TIPOS[novoTipo as EstTipoKey] as any;
 setCampoAdicional(cfg?.padraoMandato ? String(cfg.padraoMandato) : '');
 setResult(null);
 }}
 >
 <option value="">Selecione a modalidade...</option>
 {(Object.keys(EST_TIPOS) as EstTipoKey[]).map(k => (
 <option key={k} value={k}>{EST_TIPOS[k].label}</option>
 ))}
 </select>
 </div>

 {/* TIPO DE CONTRATO */}
 <div className="space-y-2">
 <label className="block text-xs font-medium">Tipo de Contrato</label>
 <select className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={tipoContrato} onChange={(e) => setTipoContrato(e.target.value as any)}>
 <option value="indeterminado">Prazo Indeterminado</option>
 <option value="experiencia">Experiência</option>
 <option value="determinado">Prazo Determinado</option>
 </select>
 </div>

 {/* DATA BASE */}
 <div className="space-y-2">
 <label className="block text-xs font-medium">
 {tipoConfig?.campoData || 'Data do Fato Gerador'}
 </label>
 <input type="date" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={dataBase} onChange={(e) => setDataBase(e.target.value)} />
 </div>

 {/* CAMPO ADICIONAL: mandato / tratamento / antecedência */}
 {tipoConfig?.temMandato && (
 <div className="space-y-2">
 <label className="block text-xs font-medium">{tipoConfig.labelMandato}</label>
 <input type="number" min="1" max="120" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all" value={campoAdicional} onChange={(e) => setCampoAdicional(e.target.value)} placeholder={`Padrão: ${tipoConfig.padraoMandato}`} />
 </div>
 )}
 </div>

 {/* ALERTA: CONTRATO EXPERIÊNCIA / DETERMINADO */}
 {(tipoContrato === 'experiencia' || tipoContrato === 'determinado') && (
 <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 flex gap-3 mt-4">
 <span className="material-symbols-outlined text-amber-600 shrink-0">warning</span>
 <div>
 <p className="text-[11px] font-bold text-amber-700 mb-1">
 Estabilidade prevalece sobre contrato de {tipoContrato === 'experiencia' ? 'experiência' : 'prazo determinado'}
 </p>
 <p className="text-[11px] leading-relaxed text-amber-700 font-medium normal-case">
 Mesmo que o contrato vença durante o período de estabilidade, a empresa NÃO pode deixar de renovar ou efetivar o empregado. A estabilidade suspende o término natural do contrato.
 </p>
 <p className="text-[10px] text-amber-600 mt-2 font-bold">
 {tipoContrato === 'experiencia' ? 'Súmula TST 244 | OJ SDI-1 TST 173' : 'CLT Art. 472 aplicado analogicamente'}
 </p>
 </div>
 </div>
 )}
 </section>

 {/* AÇÕES */}
 <CalculatorActions canSave={result !== null} onSave={handleSave} isSaved={isSaved} canPrint={result !== null} onPrint={handlePrint} />
 </form>
 </div>

 {/* RESULTADOS */}
 <AnimatePresence mode="wait">
 {result && colors && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98 }}
 animate={{ opacity: 1, scale: 1 }}
 exit={{ opacity: 0, scale: 0.98 }}
 className="mt-8 space-y-4 text-slate-700"
 >
 {/* STATUS + DATA FIM */}
 <div className={`rounded-xl p-6 border ${colors.bg} ${colors.border}`}>
 <div className="flex flex-col md:flex-row items-start md:items-center gap-6 justify-between">
 <div className="shrink-0">
 <p className="text-[10px] font-bold tracking-[0.3em] text-slate-400 mb-2">Término da Estabilidade</p>
 <h2 className={`text-4xl md:text-5xl font-bold leading-none ${colors.text}`}>{result.dataFim.toLocaleDateString('pt-BR')}</h2>
 {result.fimMandato && <p className="text-[11px] text-slate-500 mt-2">Fim do mandato: {result.fimMandato.toLocaleDateString('pt-BR')}</p>}
 </div>
 <div className={`flex-1 p-5 rounded-xl border ${colors.bg} ${colors.border}`}>
 <div className="flex items-start gap-3">
 <span className={`material-symbols-outlined text-2xl shrink-0 ${colors.icon}`}>
 {result.status === 'encerrada' ? 'event_busy' : result.status === 'critico' ? 'warning' : result.status === 'atencao' ? 'alarm' : 'security'}
 </span>
 <div>
 <p className="text-[10px] font-bold text-slate-500 mb-1">Status do Contrato</p>
 <p className={`text-base font-bold leading-tight ${colors.text}`}>{result.statusLabel}</p>
 {result.ativa && <p className={`text-[11px] ${colors.text} mt-1 opacity-80`}>{result.diasRestantes} dias restantes · {result.percentual}% decorrido</p>}
 <p className="text-xs text-slate-400 mt-2">Base: {result.baseLegal}</p>
 </div>
 </div>
 </div>
 </div>
 </div>

 {/* LINHA DO TEMPO */}
 <div className="bg-white rounded-xl p-6 border border-slate-200">
 <p className="text-[10px] font-bold text-slate-400 tracking-[0.3em] mb-5">Linha do Tempo</p>
 <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden mb-4">
 <div className={`h-full rounded-full transition-all duration-700 ${colors.bar}`} style={{ width: `${result.percentual}%` }} />
 </div>
 <div className="flex justify-between text-[10px] mb-5">
 <div>
 <p className="font-bold text-slate-500 ">Início</p>
 <p className="font-bold text-slate-700">{result.dataInicio.toLocaleDateString('pt-BR')}</p>
 </div>
 <div className="text-center">
 <p className="font-bold text-blue-500 ">Hoje</p>
 <p className="font-bold text-blue-500">{new Date().toLocaleDateString('pt-BR')}</p>
 </div>
 <div className="text-right">
 <p className="font-bold text-slate-500 ">Término</p>
 <p className="font-bold text-slate-700">{result.dataFim.toLocaleDateString('pt-BR')}</p>
 </div>
 </div>
 <div className="grid grid-cols-4 gap-4 pt-4 border-t border-slate-100">
 {[['Decorridos', `${result.diasDecorridos}d`, 'text-slate-700'], ['Restantes', `${result.diasRestantes}d`, colors.text], ['Total', `${result.totalDias}d`, 'text-slate-700'], ['Progresso', `${result.percentual}%`, colors.text]].map(([lbl, val, cls]) => (
 <div key={lbl} className="text-center">
 <p className="text-[10px] text-slate-400 font-bold">{lbl}</p>
 <p className={`text-lg font-bold ${cls}`}>{val}</p>
 </div>
 ))}
 </div>
 </div>

 {/* BASE LEGAL */}
 <div className="bg-white rounded-xl p-6 border border-slate-200 flex items-start gap-4">
 <span className="material-symbols-outlined text-blue-500 shrink-0">gavel</span>
 <div>
 <p className="text-[10px] font-bold text-slate-400 mb-2">Base Legal</p>
 <p className="text-sm font-bold text-blue-600 mb-1">{result.baseLegal}</p>
 <p className="text-xs text-slate-500 leading-relaxed normal-case">{result.descricao}</p>
 </div>
 </div>

 {/* EXCEÇÕES LEGAIS */}
 {excecoes.length > 0 && (
 <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
 <button type="button" onClick={() => setExceecoesAberta(a => !a)} className="w-full flex items-center justify-between p-5 hover:bg-slate-50:bg-slate-800/50 transition-colors">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-amber-500">policy</span>
 <p className="text-[11px] font-bold text-slate-700 ">Exceções Legais — Quando a estabilidade pode ser rompida</p>
 </div>
 <span className={`material-symbols-outlined text-slate-400 transition-transform ${exceecoesAberta ? 'rotate-180' : ''}`}>expand_more</span>
 </button>
 {exceecoesAberta && (
 <div className="px-5 pb-5 space-y-2 border-t border-slate-100 pt-4">
 {excecoes.map((exc, i) => (
 <div key={i} className="flex items-start gap-3 p-3 bg-amber-50 rounded-xl">
 <span className="material-symbols-outlined text-amber-500 text-[16px] shrink-0 mt-0.5">warning_amber</span>
 <p className="text-[11px] text-amber-700 font-medium normal-case">{exc}</p>
 </div>
 ))}
 </div>
 )}
 </div>
 )}

 {/* ESTIMATIVA DE INDENIZAÇÃO */}
 <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
 <button type="button" onClick={() => setCalcularIndenizacao(c => !c)} className="w-full flex items-center justify-between p-5 hover:bg-slate-50:bg-slate-800/50 transition-colors">
 <div className="flex items-center gap-3">
 <span className={`material-symbols-outlined ${calcularIndenizacao ? 'text-red-500' : 'text-slate-400'}`}>calculate</span>
 <p className="text-[11px] font-bold text-slate-700 ">Estimativa de Risco — Demissão Irregular</p>
 </div>
 <span className={`w-4 h-4 rounded-full border-2 transition-all shrink-0 ${calcularIndenizacao ? 'bg-red-500 border-red-500' : 'border-slate-300'}`} />
 </button>
 {calcularIndenizacao && (
 <div className="px-5 pb-5 space-y-4 border-t border-slate-100 pt-4">
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Salário Mensal Bruto</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 outline-none transition-all" placeholder="Ex: R$ 5.000,00" value={salarioIndenizacao} onChange={(e) => handleCurrencyInputChange(e.target.value, setSalarioIndenizacao)} />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Tempo de Empresa (anos)</label>
 <input type="number" min="0" step="0.5" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 outline-none transition-all" placeholder="Ex: 3" value={anosEmpresaInden} onChange={(e) => setAnosEmpresaInden(e.target.value)} />
 </div>
 </div>
 {indenizacao && (
 <div className="p-4 bg-red-50 rounded-xl border border-red-200 space-y-2">
 <p className="text-[10px] font-bold text-red-600 mb-3">Passivo Estimado — Demissão Irregular</p>
 {([
 ['Salários do período estabilitário', formatCurrency(indenizacao.salariosPeriodo)],
 ['Férias proporcionais + 1/3', formatCurrency(indenizacao.feriasProp + indenizacao.umTercoFerias)],
 ['13º proporcional', formatCurrency(indenizacao.decimoTerceiro)],
 ['Multa FGTS 40%', formatCurrency(indenizacao.multaFGTS)],
 [`Aviso prévio (${indenizacao.diasAviso} dias)`, formatCurrency(indenizacao.avisoPrevo)],
 ] as [string, string][]).map(([lbl, val]) => (
 <div key={lbl} className="flex justify-between items-center">
 <span className="text-[11px] text-red-700 normal-case">{lbl}</span>
 <span className="text-[11px] font-bold text-red-700">{val}</span>
 </div>
 ))}
 <div className="pt-2 border-t border-red-200 flex justify-between items-center">
 <span className="text-[11px] font-bold text-red-800 ">Passivo Total Estimado</span>
 <span className="text-xl font-bold text-red-800">{formatCurrency(indenizacao.total)}</span>
 </div>
 <p className="text-[10px] text-red-500 italic normal-case mt-1">⚠️ Valores estimados. Consulte um advogado trabalhista antes de agir.</p>
 </div>
 )}
 </div>
 )}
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
// CALCULADORA: FGTS
// ===========================================================
export function CalculadoraFGTS({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void } & { initialData?: Record<string, any> }) {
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

 const [nomeFuncionario, setNomeFuncionario] = useState(initialData?.nomeFuncionario ?? '');
 const [cpf, setCpf] = useState(initialData?.cpf ?? '');
 const [salarioBase, setSalarioBase] = useState(initialData?.salarioBase ?? '');
 const [aliquota, setAliquota] = useState(initialData?.aliquota ?? '');
 const [mesesProjecao, setMesesProjecao] = useState(initialData?.mesesProjecao ?? '');
 const [result, setResult] = useState<any>(null);
 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!result) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'FGTS Mensal',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: razaoSocial || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: nomeFuncionario, cpf: cpf },
 summary: {
 proventos: result.base,
 descontos: result.depositoMensal,
 saldo: 0
 },
 summaryCards: [
 { title: 'Salário Base', value: formatCurrency(result.base), colorType: 'neutral', icon: 'payments' },
 { title: 'Alíquota Aplicada', value: result.aliqVal + '%', colorType: 'neutral', icon: 'percent' },
 { title: 'Guia Mensal', value: formatCurrency(result.depositoMensal), colorType: 'red', icon: 'request_quote' }
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Rubrica / Parâmetro', 'Referência', 'Valor (R$)'],
 tableRows: [
 ['Salário Base de Cálculo', '-', formatCurrency(result.base)],
 ['Alíquota FGTS', result.aliqVal + '%', formatCurrency(result.depositoMensal)],
 ['Valor do Depósito Mensal', 'Recolhimento', formatCurrency(result.depositoMensal)],
 ['Projeção de Acúmulo', result.meses + ' meses', formatCurrency(result.saldoAcumulado)],
 ...(result.isAprendiz
 ? [['Multa Rescisória (40%)', 'Não aplicável — Jovem Aprendiz (Lei 11.180/2005)', 'N/A']]
 : [
 ['Multa Rescisória Projetada (40%)', 'Demissão s/ justa causa', formatCurrency(result.multaProjetada)],
 ['Custo Total de Desligamento', 'Saldo + Multa', formatCurrency(result.custoTotal)]
 ]
 )
 ],
 notes: "Aviso Legal e Financeiro: Os valores projetados não consideram a rentabilidade mensal do fundo (TR + 3% a.a.) nem a distribuição de lucros anual do FGTS. O atraso no recolhimento gera multas e impede a emissão do CRF (Certificado de Regularidade do FGTS). Prazo legal de vencimento: Dia 20 do mês subsequente."
 };

 logSimulation({
 client: nomeFuncionario || razaoSocial || 'Não Informado',
 type: 'FGTS Mensal',
 module: 'pessoal',
 value: result.depositoMensal,
 action: 'Simulação Salva',
 calculatorId: 'fgts',
 detalhesCalculo: detalhes,
 inputData: { razaoSocial, cnpj, nomeFuncionario, cpf, salarioBase, aliquota, mesesProjecao }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handleCurrencyInput = (value: string) => {
 let v = value.replace(/\D/g, '');
 if (!v) return '';
 v = (parseInt(v, 10) / 100).toFixed(2);
 v = v.replace('.', ',');
 v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
 return v;
 };

 const calcular = () => {
 if (!salarioBase || !aliquota || !mesesProjecao) {
 setResult(null);
 return;
 }
 const base = parseCurrency(salarioBase);
 const aliqVal = parseFloat(aliquota) || 0;
 const meses = parseInt(mesesProjecao) || 0;

 const depositoMensal = base * (aliqVal / 100);
 const saldoAcumulado = depositoMensal * meses;
 const isAprendiz = aliqVal === 2;
 const multaMensal = isAprendiz ? 0 : depositoMensal * 0.40;
 const multaProjetada = isAprendiz ? 0 : saldoAcumulado * 0.40;
 const custoTotal = saldoAcumulado + multaProjetada;

 setResult({
 base,
 aliqVal,
 meses,
 depositoMensal,
 saldoAcumulado,
 multaMensal,
 multaProjetada,
 custoTotal,
 isAprendiz
 });
 setIsSaved(false);
 };

 const handlePrint = () => {
 if (!result) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'FGTS Mensal',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: razaoSocial || 'Não informada', cnpj: cnpj || 'Não informado' },
 employee: { name: nomeFuncionario, cpf: cpf },
 summary: {
 proventos: result.base,
 descontos: result.depositoMensal,
 saldo: 0
 },
 summaryCards: [
 { title: 'Salário Base', value: formatCurrency(result.base), colorType: 'neutral', icon: 'payments' },
 { title: 'Alíquota Aplicada', value: result.aliqVal + '%', colorType: 'neutral', icon: 'percent' },
 { title: 'Guia Mensal', value: formatCurrency(result.depositoMensal), colorType: 'red', icon: 'request_quote' }
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO - FGTS MENSAL E PROJEÇÃO',
 tableHeaders: ['Rubrica / Parâmetro', 'Referência', 'Valor (R$)'],
 tableRows: [
 ['Salário Base de Cálculo', '-', formatCurrency(result.base)],
 ['Alíquota FGTS', result.aliqVal + '%', formatCurrency(result.depositoMensal)],
 ['Valor do Depósito Mensal', 'Recolhimento', formatCurrency(result.depositoMensal)],
 ['Projeção de Acúmulo', result.meses + ' meses', formatCurrency(result.saldoAcumulado)],
 ...(result.isAprendiz
 ? [['Multa Rescisória (40%)', 'Não aplicável — Jovem Aprendiz (Lei 11.180/2005)', 'N/A']]
 : [
 ['Multa Rescisória Projetada (40%)', 'Demissão s/ justa causa', formatCurrency(result.multaProjetada)],
 ['Custo Total de Desligamento', 'Saldo + Multa', formatCurrency(result.custoTotal)]
 ]
 )
 ],
 notes: "Aviso Legal e Financeiro: Os valores projetados não consideram a rentabilidade mensal do fundo (TR + 3% a.a.) nem a distribuição de lucros anual do FGTS. O atraso no recolhimento gera multas e impede a emissão do CRF (Certificado de Regularidade do FGTS). Prazo legal de vencimento: Dia 20 do mês subsequente."
 };
 onNavigate('report', data);
 };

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
 FGTS
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">
 Pessoal & Folha
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Fundo de Garantia do Tempo de Serviço
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 <div className="lg:col-span-12">
 <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={(e) => { e.preventDefault(); calcular(); }} className="p-6 md:p-8 space-y-10">

 {/* SEÇÃO 1: EMPRESA */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-6">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex.: Unic Construções LTDA"
 value={razaoSocial}
 onChange={(e) => setRazaoSocial(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="00.000.000/0000-00"
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: FUNCIONÁRIO */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">Dados do Funcionário</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Nome Completo</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex.: João da Silva"
 value={nomeFuncionario}
 onChange={(e) => setNomeFuncionario(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CPF</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={cpf}
 onChange={(e) => setCpf(maskCPF(e.target.value))}
 placeholder="000.000.000-00"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: PARÂMETROS */}
 <section className="space-y-6 pt-10 border-t border-slate-100">
 <div className="flex items-center gap-2 mb-6 mt-10 first:mt-0">
 <h3 className="text-xs font-bold ">Dados para Cálculo</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Salário Base (R$)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 1.500,00"
 value={salarioBase}
 onChange={(e) => setSalarioBase(handleCurrencyInput(e.target.value))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Alíquota FGTS</label>
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={aliquota}
 onChange={(e) => setAliquota(e.target.value)}
 >
 <option value="">Selecione...</option>
 <option value="8">8% (Padrão/Doméstico)</option>
 <option value="2">2% (Jovem Aprendiz)</option>
 </select>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Meses para Projeção</label>
 <input
 type="number"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 placeholder="Ex: 12"
 value={mesesProjecao}
 onChange={(e) => setMesesProjecao(e.target.value)}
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

 {/* PAINEL DE RESULTADOS */}
 <AnimatePresence mode="wait">
 {result && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 20 }}
 className="mt-10 bg-slate-50 rounded-xl p-8 border border-slate-200 text-slate-700"
 >
 <div className="flex flex-col md:flex-row items-center gap-8 justify-between">
 {/* VALOR MENSAL */}
 <div className="text-center md:text-left flex-shrink-0">
 <p className="text-[10px] font-bold tracking-[0.3em] text-slate-400 mb-3">Valor do Depósito Mensal</p>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 leading-none">
 {formatCurrency(result.depositoMensal)}
 </h2>
 {result.meses > 0 && (
 <p className="mt-4 text-sm font-bold text-slate-800 ">
 Saldo Projetado ({result.meses} meses): {formatCurrency(result.saldoAcumulado)}
 </p>
 )}
 </div>

 {/* BOX DE ATENÇÃO */}
 <div className="flex-1 w-full p-6 rounded-xl bg-blue-50 border border-blue-100">
 <div className="flex items-start gap-4">
 <span className="material-symbols-outlined text-3xl text-blue-600">calendar_month</span>
 <div>
 <p className="text-[10px] font-bold text-blue-500 mb-1">FGTS Digital</p>
 <p className="text-lg font-bold leading-tight text-blue-700">
 Novo Prazo FGTS Digital: O recolhimento obrigatório deve ser efetuado via PIX até o dia 20 do mês seguinte à competência.
 </p>
 </div>
 </div>
 </div>
 </div>

 {/* NOVOS CARDS DE MULTA E CUSTO TOTAL */}
 <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
 {result.isAprendiz ? (
 /* Jovem Aprendiz — multa não se aplica */
 <div className="md:col-span-2 p-5 rounded-xl bg-blue-50 border border-blue-200">
 <div className="flex items-start gap-4">
 <span className="material-symbols-outlined text-[24px] text-blue-600">info</span>
 <div>
 <p className="text-xs font-bold text-blue-700 leading-tight">
 Multa rescisória de 40% não se aplica ao contrato de aprendizagem (Jovem Aprendiz).
 <span className="text-[10px] opacity-75 mt-1 block font-medium">Base: Lei 11.180/2005 — CLT Art. 428</span>
 </p>
 </div>
 </div>
 </div>
 ) : (
 <>
 {/* Multa Rescisória */}
 <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
 <p className="text-[10px] font-bold tracking-[0.3em] text-slate-400 mb-2">Multa Rescisória (40%)</p>
 <h2 className="text-3xl font-bold text-red-600 mb-4">{formatCurrency(result.multaMensal)} <span className="text-sm text-slate-400 font-medium whitespace-nowrap">(estimativa mensal)</span></h2>

 {result.meses > 0 && (
 <>
 <hr className="border-slate-100 my-4" />
 <p className="text-[10px] font-bold tracking-[0.3em] text-slate-400 mb-2">Multa Projetada ({result.meses} meses)</p>
 <p className="text-xl font-bold text-slate-800">{formatCurrency(result.multaProjetada)}</p>
 </>
 )}
 </div>

 <div className="flex flex-col gap-6">
 {/* Custo Total */}
 {result.meses > 0 && (
 <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 flex-1 flex flex-col justify-center">
 <div>
 <p className="text-[12px] font-bold tracking-[0.2em] text-emerald-600 mb-2">Custo Total de Desligamento <span className="text-[10px] font-medium opacity-80">(estimativa)</span></p>
 <p className="text-sm text-emerald-700/70 font-medium mb-3">Saldo FGTS + Multa 40%</p>
 <h2 className="text-4xl font-bold text-emerald-700">{formatCurrency(result.custoTotal)}</h2>
 </div>
 </div>
 )}
 {/* Nota Informativa */}
 <div className="p-4 rounded-xl bg-amber-50 border border-amber-100">
 <div className="flex items-start gap-4">
 <span className="material-symbols-outlined text-[24px] text-amber-600">info</span>
 <div>
 <p className="text-xs font-bold leading-tight text-amber-700">
 A multa de 40% incide sobre o saldo total do FGTS em caso de demissão sem justa causa ou rescisão indireta. Não se aplica em pedido de demissão ou justa causa.
 <span className="text-[10px] opacity-75 mt-1 block font-medium">Base: CLT Art. 18 §1º — Lei 8.036/90</span>
 </p>
 </div>
 </div>
 </div>
 </div>
 </>
 )}
 </div>

 {/* MEMÓRIA DE CÁLCULO */}
 <div className="mt-10 pt-8 border-t border-slate-200">
 <div className="flex items-center gap-3 mb-6">
 <span className="material-symbols-outlined text-blue-600">fact_check</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-12">
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500">Salário Base</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(result.base)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500">Alíquota FGTS</span>
 <span className="text-sm font-bold text-slate-800">{result.aliqVal}%</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500">Valor Mensal (Depósito)</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(result.depositoMensal)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500">Meses (Projeção)</span>
 <span className="text-sm font-bold text-slate-800">{result.meses} {result.meses === 1 ? 'mês' : 'meses'}</span>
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
