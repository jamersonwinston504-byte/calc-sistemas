// ============================================================
// MÓDULO: FISCAL - Calculadoras do Módulo Fiscal
// ============================================================

import { useState, useEffect } from 'react';
import {
 ArrowLeft, ArrowRight, Calculator, Check, Database, Printer,
 CheckCircle2, XCircle, Info, AlertTriangle, ChevronDown, ChevronUp,
 ChevronLeft, ChevronRight, TrendingDown, TrendingUp, FileText, Calendar, Filter,
 Trash2, Download, ListFilter, Eye, Trophy, History
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../services/firebase';
import { Page, ReportData, SimulationHistoryItem, Cliente } from '../types';
import { CalculatorActions } from '../components/CalculatorActions';
import { ClienteSelector, BotaoNovoCliente } from '../components/ClienteSelector';
import EnviarParaPortalModal from '../components/EnviarParaPortalModal';
import { SmartUpload, ExtractedData } from '../components/SmartUpload';
import {
 parseCurrency, formatCurrency, formatNumber, formatPct,
 handleCurrencyInputChange, parseSignedCurrency, handleSignedCurrencyInputChange, maskCNPJ
} from './utils';
import {
 calcularDAS, calcularIRPJ_CSLL_Presumido, calcularPIS_COFINS_Presumido,
 calcularPIS_COFINS_Real, calcularICMS_ISS, calcularINSSPatronal, calcularFatorR, round2, gerarAlertasSimples
} from '../utils/calculosTributarios';
import { ComparativeBarChart } from '../components/ComparativeBarChart';

// Glossário de termos fiscais
const GLOSSARIO: Record<string, string> = {
 'RBT12': 'Receita Bruta Total dos últimos 12 meses — base para definir a faixa do Simples',
 'Fator R': 'Relação entre folha de pagamento e faturamento. Se >= 28%, empresa usa Anexo III',
 'Presunção': 'Percentual estimado de lucro usado como base para IRPJ',
 'Não Cumulativo': 'PIS/COFINS com alíquotas maiores mas direito a créditos sobre insumos',
 'DAS': 'Documento de Arrecadação do Simples',
 'INSS Patronal': 'Contribuição da empresa ao INSS: 20% + RAT + Sistema S',
 'RAT': 'Risco Ambiental do Trabalho (1% a 3%)',
 'Sistema S': 'Contribuições a SENAI, SESI etc (5,8%)'
};

// Tooltip helper
const Tooltip = ({ text }: { text: string }) => (
 <div className="group/tip relative inline-flex items-center ml-1 cursor-help">
 <Info size={14} className="text-slate-400 hover:text-blue-500 transition-colors" />
 <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 bg-slate-800 text-white text-[10px] p-2 rounded opacity-0 group-hover/tip:opacity-100 transition-opacity z-50 text-center leading-tight shadow-xl">
 {text}
 </span>
 </div>
);

// ===========================================================
// CALCULADORA: Simples Nacional
// ===========================================================
export function SimplesNacionalCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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

 const [rbt12, setRbt12] = useState<string>(initialData?.rbt12 ?? '');
 const [rpa, setRpa] = useState<string>(initialData?.rpa ?? '');
 const [fs12, setFs12] = useState<string>(initialData?.fs12 ?? '');
 const [anexo, setAnexo] = useState<string>(initialData?.anexo ?? 'Anexo I');
 const [isSaved, setIsSaved] = useState(false);
 const [fatorR, setFatorR] = useState<boolean>(initialData?.fatorR ?? false);
 const [showPortalModal, setShowPortalModal] = useState(false);

 // ── Deduções Tributárias ────────────────────────────────────
 const [possuiRetencao, setPossuiRetencao] = useState(initialData?.possuiRetencao ?? false);
 const [retencaoImpostos, setRetencaoImpostos] = useState(initialData?.retencaoImpostos ?? { iss: false, icms: false, pis: false, cofins: false });
 const [retencaoValores, setRetencaoValores] = useState(initialData?.retencaoValores ?? { iss: '', icms: '', pis: '', cofins: '' });

 const [possuiST, setPossuiST] = useState(initialData?.possuiST ?? false);
 const [receitaST, setReceitaST] = useState(initialData?.receitaST ?? '');
 const [stImpostos, setStImpostos] = useState(initialData?.stImpostos ?? { pis: false, cofins: false, icms: false });

 const [possuiAntecipacao, setPossuiAntecipacao] = useState(initialData?.possuiAntecipacao ?? false);
 const [valorAntecipado, setValorAntecipado] = useState(initialData?.valorAntecipado ?? '');

 const [resultado, setResultado] = useState<{
 aliquotaEfetiva: number;
 valorDevido: number;
 valorLiquido: number;
 totalDeducoes: number;
 deducoes: { nome: string; valor: number }[];
 reparticao: { nome: string; percentual: number; valor: number }[];
 anexoAplicado: string;
 } | null>(null);

 const excedeSublimite = parseCurrency(rbt12) > 3600000;

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!rpa) {
 setResultado(null);
 return;
 }
 const valRbt12 = parseCurrency(rbt12);
 const valRpa = parseCurrency(rpa);
 const valFs12 = parseCurrency(fs12);

 let anexoAplicado = anexo;
 if (fatorR) {
 const razao = valRbt12 > 0 ? (valFs12 / valRbt12) : (valFs12 > 0 ? 1 : 0);
 anexoAplicado = razao >= 0.28 ? 'Anexo III' : 'Anexo V';
 setAnexo(anexoAplicado);
 } else {
 anexoAplicado = anexo.split(' ')[0] + ' ' + anexo.split(' ')[1]; // ensure pure 'Anexo X'
 }

 const anexoKey = anexoAplicado.startsWith('Anexo I') && !anexoAplicado.startsWith('Anexo II') && !anexoAplicado.startsWith('Anexo IV')
 ? 'Anexo I' : anexoAplicado.startsWith('Anexo II') && !anexoAplicado.startsWith('Anexo III')
 ? 'Anexo II' : anexoAplicado.startsWith('Anexo III')
 ? 'Anexo III' : anexoAplicado.startsWith('Anexo IV')
 ? 'Anexo IV' : anexoAplicado.startsWith('Anexo V')
 ? 'Anexo V' : 'Anexo I';

 const tabelas: Record<string, any[]> = {
 'Anexo I': [
 { limite: 180000, aliquota: 0.04, deducao: 0 },
 { limite: 360000, aliquota: 0.073, deducao: 5940 },
 { limite: 720000, aliquota: 0.095, deducao: 13860 },
 { limite: 1800000, aliquota: 0.107, deducao: 22500 },
 { limite: 3600000, aliquota: 0.143, deducao: 87300 },
 { limite: 4800000, aliquota: 0.19, deducao: 378000 },
 ],
 'Anexo II': [
 { limite: 180000, aliquota: 0.045, deducao: 0 },
 { limite: 360000, aliquota: 0.078, deducao: 5940 },
 { limite: 720000, aliquota: 0.10, deducao: 13860 },
 { limite: 1800000, aliquota: 0.112, deducao: 22500 },
 { limite: 3600000, aliquota: 0.147, deducao: 85500 },
 { limite: 4800000, aliquota: 0.30, deducao: 720000 },
 ],
 'Anexo III': [
 { limite: 180000, aliquota: 0.06, deducao: 0 },
 { limite: 360000, aliquota: 0.112, deducao: 9360 },
 { limite: 720000, aliquota: 0.135, deducao: 17640 },
 { limite: 1800000, aliquota: 0.16, deducao: 35640 },
 { limite: 3600000, aliquota: 0.21, deducao: 125640 },
 { limite: 4800000, aliquota: 0.33, deducao: 648000 },
 ],
 'Anexo IV': [
 { limite: 180000, aliquota: 0.045, deducao: 0 },
 { limite: 360000, aliquota: 0.09, deducao: 8100 },
 { limite: 720000, aliquota: 0.102, deducao: 12420 },
 { limite: 1800000, aliquota: 0.14, deducao: 39780 },
 { limite: 3600000, aliquota: 0.22, deducao: 183780 },
 { limite: 4800000, aliquota: 0.33, deducao: 828000 },
 ],
 'Anexo V': [
 { limite: 180000, aliquota: 0.155, deducao: 0 },
 { limite: 360000, aliquota: 0.18, deducao: 4500 },
 { limite: 720000, aliquota: 0.195, deducao: 9900 },
 { limite: 1800000, aliquota: 0.205, deducao: 17100 },
 { limite: 3600000, aliquota: 0.23, deducao: 62100 },
 { limite: 4800000, aliquota: 0.305, deducao: 540000 },
 ],
 };

 const faixas = tabelas[anexoKey] || tabelas['Anexo I'];
 const faixaAplicavel = faixas.find(f => valRbt12 <= f.limite) || faixas[faixas.length - 1];
 const faixaIdx = faixas.indexOf(faixaAplicavel);

 let aliquotaEfetiva = valRbt12 > 0 ? ((valRbt12 * faixaAplicavel.aliquota) - faixaAplicavel.deducao) / valRbt12 : faixaAplicavel.aliquota;
 const valorDevido = valRpa * aliquotaEfetiva;

 // Repartição oficial dos tributos por Anexo e Faixa (LC 123/2006)
 // Cada array: [IRPJ, CSLL, COFINS, PIS, CPP, ICMS/ISS/IPI] — percentuais somam 100%
 const reparticaoTabela: Record<string, number[][]> = {
 'Anexo I': [
 [5.50, 3.50, 12.74, 2.76, 41.50, 34.00],
 [5.50, 3.50, 12.74, 2.76, 41.50, 34.00],
 [5.50, 3.50, 12.74, 2.76, 42.00, 33.50],
 [5.50, 3.50, 12.74, 2.76, 42.00, 33.50],
 [5.50, 3.50, 12.74, 2.76, 42.00, 33.50],
 [13.50, 10.00, 28.27, 6.13, 42.10, 0],
 ],
 'Anexo II': [
 [5.50, 3.50, 11.51, 2.49, 37.50, 39.50],
 [5.50, 3.50, 11.51, 2.49, 37.50, 39.50],
 [5.50, 3.50, 11.51, 2.49, 37.50, 39.50],
 [5.50, 3.50, 11.51, 2.49, 37.50, 39.50],
 [5.50, 3.50, 11.51, 2.49, 37.50, 39.50],
 [8.50, 7.50, 20.96, 4.54, 23.50, 35.00],
 ],
 'Anexo III': [
 [6.00, 3.50, 12.82, 2.78, 43.40, 31.50],
 [5.50, 3.50, 12.74, 2.76, 43.40, 32.10],
 [5.50, 3.50, 12.74, 2.76, 43.40, 32.10],
 [5.50, 3.50, 12.74, 2.76, 43.40, 32.10],
 [5.50, 3.50, 12.74, 2.76, 43.40, 32.10],
 [35.00, 15.00, 16.03, 3.47, 30.50, 0],
 ],
 'Anexo IV': [
 [18.80, 15.20, 17.67, 3.83, 0, 44.50],
 [19.80, 15.20, 20.55, 4.45, 0, 40.00],
 [20.80, 15.20, 19.73, 4.27, 0, 40.00],
 [17.80, 19.20, 18.90, 4.10, 0, 40.00],
 [18.80, 19.20, 18.08, 3.92, 0, 40.00],
 [53.50, 21.50, 20.55, 4.45, 0, 0],
 ],
 'Anexo V': [
 [14.00, 15.00, 16.03, 3.47, 28.85, 22.65],
 [14.00, 15.00, 16.03, 3.47, 28.85, 22.65],
 [14.00, 15.00, 16.03, 3.47, 28.85, 22.65],
 [14.00, 15.00, 16.03, 3.47, 28.85, 22.65],
 [14.00, 15.00, 16.03, 3.47, 28.85, 22.65],
 [16.00, 15.00, 16.03, 3.47, 30.50, 19.00],
 ],
 };

 const pcts = (reparticaoTabela[anexoKey] || reparticaoTabela['Anexo I'])[faixaIdx] || reparticaoTabela['Anexo I'][0];
 const tributoVenda = (anexoKey === 'Anexo I' || anexoKey === 'Anexo II') ? 'ICMS' : 'ISS';

 const reparticao = [
 { nome: 'IRPJ', percentual: pcts[0], valor: valorDevido * pcts[0] / 100 },
 { nome: 'CSLL', percentual: pcts[1], valor: valorDevido * pcts[1] / 100 },
 { nome: 'COFINS', percentual: pcts[2], valor: valorDevido * pcts[2] / 100 },
 { nome: 'PIS/Pasep', percentual: pcts[3], valor: valorDevido * pcts[3] / 100 },
 ...(pcts[4] > 0 ? [{ nome: 'CPP', percentual: pcts[4], valor: valorDevido * pcts[4] / 100 }] : []),
 ...(pcts[5] > 0 ? [{ nome: tributoVenda, percentual: pcts[5], valor: valorDevido * pcts[5] / 100 }] : []),
 ];

 // ── Cálculo das Deduções Tributárias ─────────────────────
 const deducoes: { nome: string; valor: number }[] = [];
 const mapaNome: Record<string, string> = { iss: 'ISS', icms: 'ICMS', pis: 'PIS/Pasep', cofins: 'COFINS' };

 if (possuiRetencao) {
 (['iss', 'icms', 'pis', 'cofins'] as const).forEach(key => {
 if (retencaoImpostos[key]) {
 const repItem = reparticao.find(r => r.nome === mapaNome[key]);
 const maxDeducao = repItem?.valor ?? 0;
 const val = Math.min(parseCurrency(retencaoValores[key]), maxDeducao);
 if (val > 0) deducoes.push({ nome: `Retenção ${mapaNome[key]}`, valor: val });
 }
 });
 }

 if (possuiST && parseCurrency(receitaST) > 0 && valRpa > 0) {
 const valSTNum = parseCurrency(receitaST);
 (['pis', 'cofins', 'icms'] as const).forEach(key => {
 if (stImpostos[key]) {
 const repItem = reparticao.find(r => r.nome === mapaNome[key]);
 if (repItem) {
 const aliqTributo = repItem.valor / valRpa;
 const val = Math.min(valSTNum * aliqTributo, repItem.valor);
 if (val > 0) deducoes.push({ nome: `ST/Monofásico – ${mapaNome[key]}`, valor: val });
 }
 }
 });
 }

 if (possuiAntecipacao && parseCurrency(valorAntecipado) > 0) {
 const icmsItem = reparticao.find(r => r.nome === 'ICMS');
 if (icmsItem) {
 const val = Math.min(parseCurrency(valorAntecipado), icmsItem.valor);
 if (val > 0) deducoes.push({ nome: 'Antecipação c/ Encerramento', valor: val });
 }
 }

 const totalDeducoes = deducoes.reduce((acc, d) => acc + d.valor, 0);
 const valorLiquido = Math.max(0, valorDevido - totalDeducoes);

 setResultado({ aliquotaEfetiva: aliquotaEfetiva * 100, valorDevido, valorLiquido, totalDeducoes, deducoes, reparticao, anexoAplicado: anexoKey });
 setIsSaved(false);
 };


 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'Simples Nacional',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: {
 proventos: parseCurrency(rpa),
 descontos: resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido,
 saldo: parseCurrency(rpa) - (resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido)
 },
 summaryCards: [
 { title: 'Faturamento Bruto (RPA)', value: formatCurrency(parseCurrency(rpa)), colorType: 'neutral', icon: 'point_of_sale' },
 { title: 'Alíquota Efetiva', value: resultado.aliquotaEfetiva.toFixed(2) + '%', colorType: 'neutral', icon: 'percent' },
 { title: resultado.totalDeducoes > 0 ? 'DAS Líquido a Recolher' : 'Simples Nacional (DAS)', value: formatCurrency(resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido), colorType: 'red', icon: 'request_quote' }
 ],
 tableTitle: 'COMPOSIÇÃO DO SIMPLES NACIONAL (DAS)',
 tableHeaders: ['Imposto / Contribuição', 'Alíquota de Repartição', 'Valor (R$)'],
 tableRows: resultado.reparticao.map(r => [
 r.nome,
 r.percentual.toFixed(2) + '%',
 formatCurrency(r.valor)
 ]),
 hideFinalResultCard: true,
 reference: 'SN-2026-001'
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Simples Nacional',
 module: 'fiscal',
 value: resultado.valorDevido,
 action: 'Simulação Salva',
 calculatorId: 'simples-nacional',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpj, rbt12, rpa, fs12, anexo, fatorR, possuiRetencao, retencaoImpostos, retencaoValores, possuiST, receitaST, stImpostos, possuiAntecipacao, valorAntecipado }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 const data: ReportData = {
 title: 'Simples Nacional',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: {
 proventos: parseCurrency(rpa),
 descontos: resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido,
 saldo: parseCurrency(rpa) - (resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido)
 },
 summaryCards: [
 { title: 'Faturamento Bruto (RPA)', value: formatCurrency(parseCurrency(rpa)), colorType: 'neutral', icon: 'point_of_sale' },
 { title: 'Alíquota Efetiva', value: resultado.aliquotaEfetiva.toFixed(2) + '%', colorType: 'neutral', icon: 'percent' },
 { title: resultado.totalDeducoes > 0 ? 'DAS Líquido a Recolher' : 'Simples Nacional (DAS)', value: formatCurrency(resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido), colorType: 'red', icon: 'request_quote' }
 ],
 tableTitle: 'COMPOSIÇÃO DO SIMPLES NACIONAL (DAS)',
 tableHeaders: ['Imposto / Contribuição', 'Alíquota de Repartição', 'Valor (R$)'],
 tableRows: resultado.reparticao.map(r => [
 r.nome,
 r.percentual.toFixed(2) + '%',
 formatCurrency(r.valor)
 ]),
 hideFinalResultCard: true,
 reference: 'SN-2026-001'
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
 <h1 className="heading-2">Simples Nacional</h1>
 <div className="flex items-center gap-2 mt-1">
 <span className="px-2 py-0.5 bg-emerald-100/50 text-emerald-600 text-[10px] font-bold rounded-full border border-emerald-100">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">DAS Estimado 2026</span>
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
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: MÉTRICAS DE FATURAMENTO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Métricas de Faturamento</h3>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">RBT12 (Acomulado 12m)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="R$ 0,00"
 value={rbt12}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setRbt12)}
 />
 {excedeSublimite && (
 <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-100 rounded-xl animate-in fade-in slide-in-from-top-1 duration-300">
 <AlertTriangle className="text-rose-500 shrink-0 mt-0.5" size={14} />
 <p className="text-[10px] text-rose-800 font-bold leading-tight">
 Atenção: ICMS/ISS devem ser calculados fora do DAS por excesso de sublimite.
 </p>
 </div>
 )}
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Receita Mensal (RPA)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="R$ 0,00"
 value={rpa}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setRpa)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Atividade Econômica</label>
 <div className="relative group">
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 appearance-none outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer disabled:opacity-50"
 value={anexo}
 onChange={(e) => setAnexo(e.target.value)}
 disabled={fatorR}
 >
 <option value="Anexo I">Anexo I (Comércio)</option>
 <option value="Anexo II">Anexo II (Indústria)</option>
 <option value="Anexo III">Anexo III (Serviços)</option>
 <option value="Anexo IV">Anexo IV (Serviços)</option>
 <option value="Anexo V">Anexo V (Serviços)</option>
 </select>
 <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 group-hover:text-blue-500 transition-colors">expand_more</span>
 </div>
 </div>
 </div>

 {/* OPÇÃO FATOR R */}
 <div className="pt-6">
 <div
 onClick={() => {
 setFatorR(!fatorR);
 if (!fatorR) setFs12('');
 }}
 className={`flex items-center gap-4 p-6 rounded-xl border transition-all cursor-pointer ${fatorR
 ? 'bg-blue-50 border-blue-200 shadow-lg shadow-blue-500/5'
 : 'bg-slate-50 border-slate-200'
 }`}
 >
 <div className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all ${fatorR ? 'bg-blue-600 text-white' : 'bg-slate-200 text-transparent'
 }`}>
 <span className="material-symbols-outlined text-[16px] font-bold">check</span>
 </div>
 <div className="flex-1">
 <div className="flex items-center gap-2">
 <span className="text-[10px] font-bold text-blue-600">Sujeito ao Fator R?</span>
 <span className="px-2 py-0.5 bg-blue-100/50 text-blue-700 text-[8px] font-bold rounded-md border border-blue-100">Inteligente</span>
 </div>
 <p className="text-[11px] text-slate-500 mt-1 font-medium">Auto-alterna entre Anexo III (6%) e Anexo V (15.5%) com base na folha</p>
 </div>
 {fatorR && (
 <div className="w-full max-w-[200px] animate-in slide-in-from-right-4 duration-500">
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 outline-none shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
 placeholder="FS12 (Folha)"
 value={fs12}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFs12)}
 onClick={(e) => e.stopPropagation()}
 />
 </div>
 )}
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: DEDUÇÕES E RETENÇÕES */}
 <section className="space-y-4 pt-12 border-t border-slate-100">
 <div>
 <h3 className="text-xs font-bold text-slate-700">Deduções e Retenções Tributárias</h3>
 <p className="text-xs text-slate-400 mt-1 font-medium">Marque apenas o que se aplica ao mês de competência.</p>
 </div>

 {/* Card: Retenção na Fonte */}
 <div
 onClick={() => setPossuiRetencao(!possuiRetencao)}
 className={`flex items-start gap-4 p-6 rounded-xl border transition-all cursor-pointer ${possuiRetencao ? 'bg-amber-50 border-amber-200 shadow-lg shadow-amber-500/5' : 'bg-slate-50 border-slate-200'}`}
 >
 <div className={`w-6 h-6 rounded-lg flex items-center justify-center mt-0.5 shrink-0 transition-all ${possuiRetencao ? 'bg-amber-500 text-white' : 'bg-slate-200 text-transparent'}`}>
 <span className="material-symbols-outlined text-[16px] font-bold">check</span>
 </div>
 <div className="flex-1">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="text-[10px] font-bold text-amber-600">Possui Retenção na Fonte?</span>
 <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[8px] font-bold rounded-md">ISS / ICMS / PIS / COFINS</span>
 </div>
 <p className="text-[11px] text-slate-500 mt-1 font-medium">Imposto já retido pelo tomador ou substituto tributário — evita bitributação no DAS.</p>
 {possuiRetencao && (
 <div className="mt-5 space-y-4 animate-in slide-in-from-top-2 duration-300" onClick={e => e.stopPropagation()}>
 <p className="text-[10px] font-bold text-slate-500 ">Selecione os impostos retidos e informe o valor de cada um:</p>
 <div className="grid grid-cols-2 gap-4">
 {(['iss', 'icms', 'pis', 'cofins'] as const).map(tax => {
 const labels: Record<string, string> = { iss: 'ISS', icms: 'ICMS', pis: 'PIS/Pasep', cofins: 'COFINS' };
 return (
 <div key={tax} className="space-y-2">
 <button
 type="button"
 onClick={() => setRetencaoImpostos((prev: any) => ({ ...prev, [tax]: !prev[tax] }))}
 className="flex items-center gap-2"
 >
 <div className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${retencaoImpostos[tax] ? 'bg-amber-500 text-white' : 'bg-slate-200'}`}>
 {retencaoImpostos[tax] && <span className="material-symbols-outlined text-[12px]">check</span>}
 </div>
 <span className="text-xs font-bold text-slate-600">{labels[tax]}</span>
 </button>
 {retencaoImpostos[tax] && (
 <input
 type="text"
 className="w-full bg-white border border-amber-200 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-300/20 transition-all placeholder:text-slate-400"
 placeholder="R$ 0,00"
 value={retencaoValores[tax]}
 onChange={e => handleCurrencyInputChange(e.target.value, v => setRetencaoValores((prev: any) => ({ ...prev, [tax]: v })))}
 />
 )}
 </div>
 );
 })}
 </div>
 </div>
 )}
 </div>
 </div>

 {/* Card: Substituição Tributária / Monofásica */}
 <div
 onClick={() => setPossuiST(!possuiST)}
 className={`flex items-start gap-4 p-6 rounded-xl border transition-all cursor-pointer ${possuiST ? 'bg-violet-50 border-violet-200 shadow-lg shadow-violet-500/5' : 'bg-slate-50 border-slate-200'}`}
 >
 <div className={`w-6 h-6 rounded-lg flex items-center justify-center mt-0.5 shrink-0 transition-all ${possuiST ? 'bg-violet-600 text-white' : 'bg-slate-200 text-transparent'}`}>
 <span className="material-symbols-outlined text-[16px] font-bold">check</span>
 </div>
 <div className="flex-1">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="text-[10px] font-bold text-violet-600">Substituição Tributária / Monofásico?</span>
 <span className="px-2 py-0.5 bg-violet-100 text-violet-700 text-[8px] font-bold rounded-md">Comércio</span>
 </div>
 <p className="text-[11px] text-slate-500 mt-1 font-medium">Farmácias, autopeças, bebidas e outros — PIS, COFINS e/ou ICMS já tributados na cadeia.</p>
 {possuiST && (
 <div className="mt-5 space-y-4 animate-in slide-in-from-top-2 duration-300" onClick={e => e.stopPropagation()}>
 <div>
 <label className="block text-[10px] font-bold text-slate-500 mb-2">Receita com ST / Monofásicos (R$)</label>
 <input
 type="text"
 className="w-full max-w-[280px] bg-white border border-violet-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-300/20 transition-all placeholder:text-slate-400"
 placeholder="R$ 0,00"
 value={receitaST}
 onChange={e => handleCurrencyInputChange(e.target.value, setReceitaST)}
 />
 </div>
 <div>
 <p className="text-[10px] font-bold text-slate-500 mb-3">Quais tributos estão excluídos do DAS para essa receita?</p>
 <div className="flex flex-wrap gap-3">
 {(['pis', 'cofins', 'icms'] as const).map(tax => {
 const labels: Record<string, string> = { pis: 'PIS/Pasep', cofins: 'COFINS', icms: 'ICMS' };
 return (
 <button
 key={tax}
 type="button"
 onClick={() => setStImpostos((prev: any) => ({ ...prev, [tax]: !prev[tax] }))}
 className={`flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-bold transition-all ${stImpostos[tax] ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-slate-600 border-slate-200 hover:border-violet-300'}`}
 >
 {stImpostos[tax] && <span className="material-symbols-outlined text-[13px]">check</span>}
 {labels[tax]}
 </button>
 );
 })}
 </div>
 </div>
 </div>
 )}
 </div>
 </div>

 {/* Card: Antecipação com Encerramento */}
 <div
 onClick={() => setPossuiAntecipacao(!possuiAntecipacao)}
 className={`flex items-start gap-4 p-6 rounded-xl border transition-all cursor-pointer ${possuiAntecipacao ? 'bg-rose-50 border-rose-200 shadow-lg shadow-rose-500/5' : 'bg-slate-50 border-slate-200'}`}
 >
 <div className={`w-6 h-6 rounded-lg flex items-center justify-center mt-0.5 shrink-0 transition-all ${possuiAntecipacao ? 'bg-rose-500 text-white' : 'bg-slate-200 text-transparent'}`}>
 <span className="material-symbols-outlined text-[16px] font-bold">check</span>
 </div>
 <div className="flex-1">
 <div className="flex items-center gap-2 flex-wrap">
 <span className="text-[10px] font-bold text-rose-600">Antecipação com Encerramento?</span>
 <span className="px-2 py-0.5 bg-rose-100 text-rose-700 text-[8px] font-bold rounded-md">ICMS Interestadual</span>
 </div>
 <p className="text-[11px] text-slate-500 mt-1 font-medium">Mercadoria já tributada na entrada do estado — evita recolhimento duplo de ICMS.</p>
 {possuiAntecipacao && (
 <div className="mt-4 animate-in slide-in-from-top-2 duration-300" onClick={e => e.stopPropagation()}>
 <label className="block text-[10px] font-bold text-slate-500 mb-2">Valor Antecipado (ICMS)</label>
 <input
 type="text"
 className="w-full max-w-[280px] bg-white border border-rose-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-300/20 transition-all placeholder:text-slate-400"
 placeholder="R$ 0,00"
 value={valorAntecipado}
 onChange={e => handleCurrencyInputChange(e.target.value, setValorAntecipado)}
 />
 </div>
 )}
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
 onEnviarPortal={() => setShowPortalModal(true)}
 canEnviarPortal={resultado !== null && clienteSelecionado !== null}
 />
 </form>
 </div>
 </div>

 {/* Modal Portal do Cliente */}
 {showPortalModal && resultado && (
 <EnviarParaPortalModal
 titulo="DAS — Simples Nacional"
 valorApurado={resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido}
 tipo="federal"
 origemCalculadora="simples-nacional"
 clienteSelecionado={clienteSelecionado}
 diaVencimentoPadrao={20}
 onClose={() => setShowPortalModal(false)}
 />
 )}

 {/* DASHBOARD DE RESULTADOS */}
 <div className="lg:col-span-12">
 <AnimatePresence mode="wait">
 {resultado ? (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Background Decorativo */}
 <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-blue-100/30 rounded-full blur-[100px] -mr-32 -mt-32 pointer-events-none" />

 <div className="relative z-10 space-y-16 flex flex-col xl:flex-row items-stretch gap-16">
 <div className="flex-1 space-y-12">
 {/* INDICADOR GERAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400 font-bold text-[10px] tracking-[0.4em]">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-slate-500">{resultado.totalDeducoes > 0 ? 'DAS Líquido a Recolher' : 'Guia de Imposto Estimada'}</span>
 </div>
 {resultado.totalDeducoes > 0 && (
 <p className="text-sm text-slate-400 font-medium line-through mb-1">{formatCurrency(resultado.valorDevido)}</p>
 )}
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.totalDeducoes > 0 ? resultado.valorLiquido : resultado.valorDevido)}
 </h2>
 {resultado.totalDeducoes > 0 && (
 <div className="mt-5 space-y-2">
 {resultado.deducoes.map((d, i) => (
 <div key={i} className="flex items-center justify-between text-xs bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2">
 <span className="font-semibold text-emerald-700">(-) {d.nome}</span>
 <span className="font-bold text-emerald-600">{formatCurrency(d.valor)}</span>
 </div>
 ))}
 <div className="flex items-center justify-between text-xs bg-slate-100 rounded-xl px-4 py-2 border border-slate-200 mt-1">
 <span className="font-bold text-slate-500 ">Total Deduções</span>
 <span className="font-bold text-slate-600">{formatCurrency(resultado.totalDeducoes)}</span>
 </div>
 </div>
 )}
 <div className="flex flex-wrap gap-4 mt-8">
 <div className="px-6 py-2 bg-white rounded-full text-[11px] font-bold text-slate-500 border border-slate-200 shadow-sm">
 Aliq. Efetiva: {resultado.aliquotaEfetiva.toFixed(2)}%
 </div>
 <div className="px-6 py-2 bg-slate-100 rounded-full text-[11px] font-bold text-slate-600 border border-slate-200 shadow-sm">
 Enquadrado no {resultado.anexoAplicado}
 </div>
 </div>
 </div>

 {/* DISTRIBUIÇÃO TRIBUTÁRIA - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 {resultado.reparticao.map((r, i) => (
 <div key={i} className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[9px] font-bold text-slate-400 mb-2 group-hover:text-blue-600 transition-colors">{r.nome}</p>
 <p className="text-lg font-bold text-slate-800 group-hover:text-blue-500 transition-colors">{formatCurrency(r.valor)}</p>
 <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
 <div
 className="bg-blue-600 h-full rounded-full transition-all duration-1000"
 style={{ width: `${r.percentual}%` }}
 />
 </div>
 <span className="text-[9px] text-slate-400 font-bold mt-2 block ">{r.percentual.toFixed(2)}%</span>
 </div>
 ))}
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[400px]">
 <div className="bg-white border border-slate-200 rounded-[50px] p-12 h-full space-y-12 shadow-sm backdrop-blur-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">analytics</span>
 <span className="text-[11px] font-bold text-slate-900 tracking-[0.3em]">Memória de Cálculo</span>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center text-xs group">
 <span className="font-bold text-slate-400 ">Base de Faturamento</span>
 <span className="font-bold text-slate-800">{formatCurrency(parseCurrency(rpa))}</span>
 </div>
 <div className="flex justify-between items-center text-xs group">
 <span className="font-bold text-slate-400 ">Acumulado RBT12</span>
 <span className="font-bold text-slate-800">{formatCurrency(parseCurrency(rbt12))}</span>
 </div>
 {fatorR && (
 <div className="flex justify-between items-center text-xs group border-t border-slate-100 pt-6">
 <span className="font-bold text-slate-400 ">Razão Fator R</span>
 <span className="font-bold text-blue-600">
 {parseCurrency(rbt12) > 0
 ? ((parseCurrency(fs12) / parseCurrency(rbt12)) * 100).toFixed(2)
 : (parseCurrency(fs12) > 0 ? 100 : 0).toFixed(2)}%
 </span>
 </div>
 )}
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100">
 <span className="text-[10px] font-bold text-blue-600 block mb-2 flex items-center gap-2"><span className="material-symbols-outlined text-xs">info</span>Aviso Legal</span>
 <p className="text-[10px] text-blue-900 font-medium italic leading-relaxed">
 {fatorR
 ? "Com a aplicação do Fator R, sua empresa utiliza a tabela mais vantajosa (Anexo III) se a folha representar 28% ou mais do faturamento."
 : "Simulação baseada na tabela progressiva vigente para 2026. Verifique o limite de sublimite de ICMS/ISS estadual."}
 </p>
 </div>

 {excedeSublimite && (
 <div className="p-8 bg-rose-50 rounded-xl border border-rose-100 flex items-start gap-4 shadow-sm border-dashed border-2">
 <AlertTriangle className="text-rose-500 shrink-0" size={20} />
 <div>
 <span className="text-[10px] font-bold text-rose-600 block mb-1">Alerta de Sublimite</span>
 <p className="text-[11px] text-rose-900 font-bold italic leading-relaxed">
 Atenção: ICMS/ISS devem ser calculados fora do DAS por excesso de sublimite.
 </p>
 </div>
 </div>
 )}
 </div>
 </div>
 </div>
 </motion.div>
 ) : (
 <div className="mt-12 flex flex-col items-center justify-center p-24 bg-slate-50 rounded-[80px] border-4 border-dashed border-slate-200 opacity-40 transition-all hover:opacity-100">
 <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center shadow-xl mb-10 rotate-3 transition-all hover:rotate-0">
 <span className="material-symbols-outlined text-6xl text-blue-600">receipt_long</span>
 </div>
 <p className="text-xs font-bold tracking-[0.5em] text-slate-400 text-center leading-loose">
 Insira o faturamento e atividade<br />para simular guia de imposto
 </p>
 </div>
 )}
 </AnimatePresence>
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: ISS
// ===========================================================
export function ISSCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData?: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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
 const [empresa, setEmpresa] = useState(initialData?.empresa ?? '');
 const [cnpj, setCnpj] = useState(initialData?.cnpj ?? '');
 const handleClienteSelect = (c: Cliente | null) => {
 setClienteSelecionado(c);
 if (c) {
 setEmpresa(c.nome_empresa);
 if (c.cnpj) setCnpj(c.cnpj);
 }
 };

 const [faturamento, setFaturamento] = useState(initialData?.faturamento ?? '');
 const [aliquota, setAliquota] = useState(initialData?.aliquota ?? '');
 const [results, setResults] = useState<any>(null);

 const calculate = (e?: React.FormEvent) => {
 if (e) e.preventDefault();
 if (!faturamento || !aliquota) {
 setResults(null);
 return;
 }

 const base = parseCurrency(faturamento);
 const taxa = parseFloat(aliquota.replace(',', '.')) || 0;

 if (taxa < 2 || taxa > 5) {
 alert('A alíquota de ISS deve estar entre 2% e 5% conforme a legislação vigente.');
 return;
 }

 const issDevido = base * (taxa / 100);

 setResults({ base, taxa, issDevido });
 };

 const [isSaved, setIsSaved] = useState(false);

 const getReportData = (): ReportData => {
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 return {
 title: 'Imposto Sobre Serviços',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: empresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: {
 proventos: results?.base || 0,
 descontos: results?.issDevido || 0,
 saldo: results?.issDevido || 0
 },
 summaryCards: [
 { title: 'Faturamento Bruto', value: results?.base || 0, colorType: 'neutral', icon: 'trending_up' },
 { title: 'Alíquota Aplicada', value: results?.taxa || 0, formatType: 'percentual' as const, colorType: 'blue', icon: 'analytics' },
 { title: 'ISS Devido a Recolher', value: results?.issDevido || 0, colorType: 'red', icon: 'payments' }
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Código', 'Descrição da Operação', 'Resultado'],
 items: [
 { code: 'FAT', description: 'Base de Cálculo (Faturamento)', resultado: results?.base || 0, formatType: 'moeda' as const },
 { code: 'ALIQ', description: `Alíquota ISS Aplicada`, resultado: results?.taxa || 0, formatType: 'percentual' as const },
 { code: 'ISS', description: 'ISS Devido a Recolher', resultado: results?.issDevido || 0, formatType: 'moeda' as const }
 ],
 module: 'fiscal',
 reference: 'ISS-2026-001',
 notes: 'ATENÇÃO: A INCIDÊNCIA DO ISS PODE VARIAR CONFORME A LC 116/2003 E AS LEIS MUNICIPAIS LOCAIS DE CADA PREFEITURA.'
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: empresa || 'Simulação Avulsa',
 type: 'ISS',
 module: 'fiscal',
 value: results.issDevido,
 action: 'Simulação Salva',
 calculatorId: 'iss',
 detalhesCalculo: getReportData(),
 inputData: { empresa, cnpj, faturamento, aliquota }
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
 Imposto Sobre Serviços (ISS)
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">
 Fiscal & Tributário
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Imposto Municipal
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
 <form onSubmit={calculate} className="p-6 md:p-8 space-y-10">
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
 value={empresa}
 onChange={(e) => setEmpresa(e.target.value)}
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

 {/* SEÇÃO 2: DADOS DE CÁLCULO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Dados para Cálculo</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Faturamento (Base de Cálculo)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={faturamento}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFaturamento)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Alíquota do ISS (%)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={aliquota}
 onChange={(e) => setAliquota(e.target.value)}
 placeholder="Ex: 5,00"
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
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/50 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/50 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">ISS Devido a Recolher</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(results.issDevido)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 Alíquota: {results.taxa}%
 </div>
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 Base: {formatCurrency(results.base)}
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
 Faturamento Bruto
 </p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(results.base)}</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2 flex items-center gap-2">
 <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
 Contribuinte
 </p>
 <p className="text-sm font-bold text-slate-800 transition-colors truncate max-w-full">
 {empresa || 'Não Identificado'}
 </p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm overflow-hidden backdrop-blur-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">fact_check</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">Alíquota ISS</span>
 <span className="text-sm font-bold text-slate-800">{results.taxa}%</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">Faturamento</span>
 <span className="text-sm font-bold text-slate-800">{formatCurrency(results.base)}</span>
 </div>
 <div className="pt-6">
 <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic Normal-case">
 Fórmula Aplicada: Faturamento Bruto x (Alíquota / 100). O ISS é um tributo de competência municipal.
 </p>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100 flex gap-4 shadow-sm">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <p className="text-[10px] leading-relaxed text-blue-900 font-medium italic Normal-case">
 Atenção: A incidência do ISS pode variar conforme a LC 116/2003 e as leis municipais locais de cada prefeitura.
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
 <span className="material-symbols-outlined text-7xl text-blue-600">receipt_long</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Insira o faturamento e a alíquota<br />para simular o ISS devido
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: ICMS-ST (Substituição Tributária)
// ===========================================================
export function IcmsStCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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

 const [chaveNfe, setChaveNfe] = useState(initialData?.chaveNfe ?? '');
 const [numeroNfe, setNumeroNfe] = useState(initialData?.numeroNfe ?? '');
 const [valorProdutos, setValorProdutos] = useState<string>(initialData?.valorProdutos ?? '');
 const [frete, setFrete] = useState<string>(initialData?.frete ?? '');
 const [descontos, setDescontos] = useState<string>(initialData?.descontos ?? '');
 const [ipi, setIpi] = useState<string>(initialData?.ipi ?? '');
 const [mva, setMva] = useState<string>(initialData?.mva ?? '');
 const [aliquotaOrigem, setAliquotaOrigem] = useState<string>(initialData?.aliquotaOrigem ?? '');
 const [aliquotaDestino, setAliquotaDestino] = useState<string>(initialData?.aliquotaDestino ?? '');
 const [aliquotaFcp, setAliquotaFcp] = useState<string>(initialData?.aliquotaFcp ?? '');
 const [resultado, setResultado] = useState<{
 valorOperacao: number;
 icmsProprio: number;
 baseSt: number;
 icmsDestino: number;
 valorSt: number;
 valorFcp: number;
 totalNfe: number;
 mvaAjustado: number;
 } | null>(null);

 const { currentUser } = useAuth();
 const [toastMessage, setToastMessage] = useState<{ texto: string, tipo: 'sucesso' | 'erro' } | null>(null);
 const [isSaved, setIsSaved] = useState(false);
 const [isSaving, setIsSaving] = useState(false);

 const showToast = (texto: string, tipo: 'sucesso' | 'erro') => {
 setToastMessage({ texto, tipo });
 setTimeout(() => setToastMessage(null), 3000);
 };

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!valorProdutos) {
 setResultado(null);
 return;
 }
 const valProd = parseCurrency(valorProdutos);
 const valFrete = parseCurrency(frete);
 const valDesc = parseCurrency(descontos);
 const valIpi = parseCurrency(ipi);
 const valMva = parseFloat(mva) || 0;
 const aliqOrig = parseFloat(aliquotaOrigem) || 0;
 const aliqDest = parseFloat(aliquotaDestino) || 0;
 const aliqFcp = parseFloat(aliquotaFcp) || 0;

 const valorOperacao = (valProd + valFrete) - valDesc;
 const icmsProprio = valorOperacao * (aliqOrig / 100);

 // MVA Ajustado: A Alíquota Interna Total considera o FCP também (ex: 19% + 1% = 20%)
 const aliqIntraTotal = aliqDest + aliqFcp;
 let mvaAplicado = valMva;

 if (aliqOrig > 0 && aliqIntraTotal > aliqOrig && valMva > 0) {
 const fatorOrigem = 1 - (aliqOrig / 100);
 const fatorDestino = 1 - (aliqIntraTotal / 100);
 mvaAplicado = (((1 + (valMva / 100)) * (fatorOrigem / fatorDestino)) - 1) * 100;
 }

 const baseSt = (valorOperacao + valIpi) * (1 + mvaAplicado / 100);
 const icmsDestino = baseSt * (aliqDest / 100);
 const valorSt = Math.max(0, icmsDestino - icmsProprio);
 const valorFcp = baseSt * (aliqFcp / 100);
 const totalNfe = valorOperacao + valIpi + valorSt + valorFcp;

 setResultado({
 valorOperacao,
 icmsProprio,
 baseSt,
 icmsDestino,
 valorSt,
 valorFcp,
 totalNfe,
 mvaAjustado: mvaAplicado
 });
 setIsSaved(false);
 };

 const handleSave = async () => {
 if (!resultado) return;

 if (!currentUser) {
 showToast("Inicie sessão para guardar as suas simulações.", 'erro');
 return;
 }

 try {
 setIsSaving(true);
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const dadosSimulacao = {
 userId: currentUser.uid,
 tipoCalculo: 'ICMS-ST',
 cliente: nomeEmpresa || cnpjEmpresa || 'Cliente não informado',
 data: serverTimestamp(),
 parametros: {
 valorProdutos,
 frete,
 descontos,
 ipi,
 mva,
 aliquotaOrigem,
 aliquotaDestino,
 aliquotaFcp
 },
 resultados: resultado
 };

 await addDoc(collection(db, 'simulacoes'), dadosSimulacao);

 const detalhes: ReportData = {
 title: 'Icms St',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'REL-2026-001',
 summary: { proventos: 0, descontos: 0, saldo: 0 },
 summaryCards: [
 { title: 'Total da Nota (NF-e)', value: resultado.totalNfe, colorType: 'neutral', icon: 'receipt' },
 { title: 'Base de Cálculo ST', value: resultado.baseSt, colorType: 'blue', icon: 'analytics' },
 { title: 'ICMS ST a Recolher', value: resultado.valorSt, colorType: 'red', icon: 'payments' }
 ],
 invoice: {
 number: numeroNfe,
 accessKey: chaveNfe,
 },
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Descrição', 'Alíquota / Info', 'Referência (R$)', 'Resultado'],
 tableRows: [
 ['Valor dos Produtos', '-', '-', formatCurrency(parseCurrency(valorProdutos))],
 ['(+) Frete / Despesas', '-', '-', formatCurrency(parseCurrency(frete))],
 ['(-) Descontos Incondicionais', '-', '-', formatCurrency(parseCurrency(descontos))],
 ['(=) Valor Líquido da Operação', '-', '-', formatCurrency(resultado.valorOperacao)],
 ['(+) IPI Repercutido', '-', '-', formatCurrency(parseCurrency(ipi))],
 ['(=) Base do ICMS Próprio', '-', '-', formatCurrency(resultado.valorOperacao)],
 ['(x) Alíquota ICMS (Origem/Interestadual)', `${aliquotaOrigem || '0'}%`, formatCurrency(resultado.valorOperacao), `-${formatCurrency(resultado.icmsProprio)}`],
 ['(+) MVA (Margem de Valor Agregado)', `${resultado.mvaAjustado > (parseFloat(mva) || 0) ? `Ajustado: ${resultado.mvaAjustado.toFixed(2)}%` : `${mva}%`}`, formatCurrency(resultado.valorOperacao + parseCurrency(ipi)), formatCurrency((resultado.valorOperacao + parseCurrency(ipi)) * (resultado.mvaAjustado / 100))],
 ['(=) Base de Cálculo do ICMS ST', '-', '-', formatCurrency(resultado.baseSt)],
 ['(x) Alíquota Interna (Destino + FCP)', `${(parseFloat(aliquotaDestino) || 0) + (parseFloat(aliquotaFcp) || 0)}%`, formatCurrency(resultado.baseSt), formatCurrency(resultado.icmsDestino)],
 ['(+) FCP a Recolher (Sobre Base ST)', `${aliquotaFcp || '0'}%`, formatCurrency(resultado.baseSt), formatCurrency(resultado.valorFcp)],
 ['(=) ICMS ST Final Devedor (Destino - Próprio)', '-', '-', formatCurrency(resultado.valorSt)]
 ],
 notes: `CÁLCULO EFETUADO SEGUNDO NORMATIVAS PADRÃO PARA SUBSTITUIÇÃO TRIBUTÁRIA (CONVÊNIOS/PROTOCOLOS). ${chaveNfe ? `Chave NFE da Operação: ${chaveNfe}. ` : ''}`
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'ICMS-ST',
 module: 'fiscal',
 value: resultado.valorSt,
 action: 'Simulação Salva',
 calculatorId: 'icms-st',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpjEmpresa, chaveNfe, numeroNfe, valorProdutos, frete, descontos, ipi, mva, aliquotaOrigem, aliquotaDestino, aliquotaFcp }
 });

 setIsSaved(true);
 showToast("Simulação guardada com sucesso!", 'sucesso');
 setTimeout(() => setIsSaved(false), 3000);
 } catch (err: any) {
 console.error('Erro ao guardar simulação:', err);
 showToast("Erro ao guardar simulação. Tente novamente.", 'erro');
 } finally {
 setIsSaving(false);
 }
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();
 const data: ReportData = {
 title: 'Icms St',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'REL-2026-001',
 summary: { proventos: 0, descontos: 0, saldo: 0 },
 summaryCards: [
 { title: 'Total da Nota (NF-e)', value: resultado.totalNfe, colorType: 'neutral', icon: 'receipt' },
 { title: 'Base de Cálculo ST', value: resultado.baseSt, colorType: 'blue', icon: 'analytics' },
 { title: 'ICMS ST a Recolher', value: resultado.valorSt, colorType: 'red', icon: 'payments' }
 ],
 invoice: {
 number: numeroNfe,
 accessKey: chaveNfe,
 },
 tableTitle: 'MEMÓRIA DE CÁLCULO - ICMS SUBSTITUIÇÃO TRIBUTÁRIA',
 tableHeaders: ['Descrição', 'Alíquota / Info', 'Referência (R$)', 'Resultado'],
 tableRows: [
 ['Valor dos Produtos', '-', '-', formatCurrency(parseCurrency(valorProdutos))],
 ['(+) Frete / Despesas', '-', '-', formatCurrency(parseCurrency(frete))],
 ['(-) Descontos Incondicionais', '-', '-', formatCurrency(parseCurrency(descontos))],
 ['(=) Valor Líquido da Operação', '-', '-', formatCurrency(resultado.valorOperacao)],
 ['(+) IPI Repercutido', '-', '-', formatCurrency(parseCurrency(ipi))],
 ['(=) Base do ICMS Próprio', '-', '-', formatCurrency(resultado.valorOperacao)],
 ['(x) Alíquota ICMS (Origem/Interestadual)', `${aliquotaOrigem || '0'}%`, formatCurrency(resultado.valorOperacao), `-${formatCurrency(resultado.icmsProprio)}`],
 ['(+) MVA (Margem de Valor Agregado)', `${resultado.mvaAjustado > (parseFloat(mva) || 0) ? `Ajustado: ${resultado.mvaAjustado.toFixed(2)}%` : `${mva}%`}`, formatCurrency(resultado.valorOperacao + parseCurrency(ipi)), formatCurrency((resultado.valorOperacao + parseCurrency(ipi)) * (resultado.mvaAjustado / 100))],
 ['(=) Base de Cálculo do ICMS ST', '-', '-', formatCurrency(resultado.baseSt)],
 ['(x) Alíquota Interna (Destino + FCP)', `${(parseFloat(aliquotaDestino) || 0) + (parseFloat(aliquotaFcp) || 0)}%`, formatCurrency(resultado.baseSt), formatCurrency(resultado.icmsDestino)],
 ['(+) FCP a Recolher (Sobre Base ST)', `${aliquotaFcp || '0'}%`, formatCurrency(resultado.baseSt), formatCurrency(resultado.valorFcp)],
 ['(=) ICMS ST Final Devedor (Destino - Próprio)', '-', '-', formatCurrency(resultado.valorSt)]
 ],
 notes: `CÁLCULO EFETUADO SEGUNDO NORMATIVAS PADRÃO PARA SUBSTITUIÇÃO TRIBUTÁRIA (CONVÊNIOS/PROTOCOLOS). ${chaveNfe ? `Chave NFE da Operação: ${chaveNfe}. ` : ''}`
 };
 onNavigate('report', data);
 };

 return (
 <div className="max-w-6xl mx-auto">
 {toastMessage && (
 <div className={`fixed bottom-8 right-8 z-[100] px-6 py-4 rounded-xl shadow-2xl font-bold flex items-center gap-3 animate-in fade-in slide-in-from-bottom-8 ${toastMessage.tipo === 'sucesso' ? 'bg-emerald-500 text-white shadow-emerald-500/20' : 'bg-rose-500 text-white shadow-rose-500/20'
 }`}>
 {toastMessage.tipo === 'sucesso' ? <CheckCircle2 size={24} /> : <XCircle size={24} />}
 {toastMessage.texto}
 </div>
 )}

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
 <h1 className="heading-2">ICMS - Substituição Tributária</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Cálculo ICMS Interestadual</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">

 <div className="p-6 md:p-8 border-b border-slate-100 bg-slate-50/50">
 <h3 className="text-sm font-semibold mb-4 text-slate-700 flex items-center gap-2">
 <span className="material-symbols-outlined text-blue-600">auto_awesome</span>
 Autopreenchimento com IA
 </h3>
 <SmartUpload
 onDataExtracted={(dados: ExtractedData) => {
 if (dados.valorProdutos) setValorProdutos(formatCurrency(Number(dados.valorProdutos)));
 else if (dados.valorTotal) setValorProdutos(formatCurrency(Number(dados.valorTotal)));

 if (dados.cnpj) setCnpjEmpresa(maskCNPJ(String(dados.cnpj)));
 if (dados.razaoSocial) setNomeEmpresa(String(dados.razaoSocial));
 if (dados.chaveAcesso) setChaveNfe(String(dados.chaveAcesso).replace(/\D/g, '').substring(0, 44));
 if (dados.numeroNfe) setNumeroNfe(String(dados.numeroNfe));

 if (dados.valorFrete) setFrete(formatCurrency(Number(dados.valorFrete)));
 if (dados.valorIpi) setIpi(formatCurrency(Number(dados.valorIpi)));
 if (dados.aliquotaIcmsOrigem) {
 const val = String(dados.aliquotaIcmsOrigem).replace('%', '').split('.')[0];
 setAliquotaOrigem(val);
 }
 if (dados.mva) {
 setMva(String(dados.mva).replace('%', ''));
 }
 if (dados.valorDesconto) {
 setDescontos(formatCurrency(Number(dados.valorDesconto)));
 }
 }}
 />
 </div>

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
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end mt-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Chave de Acesso (NF-e)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex: 3523 0112 3456 7890 1234 5500 1000..."
 value={chaveNfe}
 onChange={(e) => setChaveNfe(e.target.value.replace(/\D/g, '').substring(0, 44))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Número da NF-e</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 1540"
 value={numeroNfe}
 onChange={(e) => setNumeroNfe(e.target.value)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: DADOS DA MERCADORIA */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Itens e Mercadoria</h3>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Valor dos Prod.</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={valorProdutos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setValorProdutos)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Frete / Despesas</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={frete}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFrete)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Descontos (Inc.)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={descontos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDescontos)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Valor do IPI</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={ipi}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setIpi)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: ALÍQUOTAS E MVA */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Alíquotas e Margem ST</h3>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">MVA / IVA-ST (%)</label>
 <input
 type="number"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="Ex: 50"
 value={mva}
 onChange={(e) => setMva(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Interestadual</label>
 <div className="relative group">
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all appearance-none cursor-pointer"
 value={aliquotaOrigem}
 onChange={(e) => setAliquotaOrigem(e.target.value)}
 >
 <option value="" disabled>Selecione a Alíquota</option>
 <option value="4">4% - Importado</option>
 <option value="7">7% - Origem Sul/Sudeste</option>
 <option value="12">12% - Demais Casos</option>
 </select>
 <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">expand_more</span>
 </div>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Interna Destino (%)</label>
 <input
 type="number"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="Ex: 18"
 value={aliquotaDestino}
 onChange={(e) => setAliquotaDestino(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">FCP Destino (%)</label>
 <input
 type="number"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="Ex: 2"
 value={aliquotaFcp}
 onChange={(e) => setAliquotaFcp(e.target.value)}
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
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-orange-100/50 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">ICMS ST a Recolher</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.valorSt)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 Valor da Guia GARE / GNRE
 </div>
 <div className="flex items-center gap-2 text-slate-500 bg-white border border-slate-200 px-4 py-2 rounded-full text-[11px] font-bold shadow-sm">
 <span className="material-symbols-outlined text-[16px] text-blue-600">verified</span>
 Operação Interestadual
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Total da Nota (NF-e)</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.totalNfe)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Valor Operação</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">ICMS Próprio</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.icmsProprio)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Crédito p/ Destinatário</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Base de Calc. ST</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.baseSt)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">MVA {resultado.mvaAjustado > (parseFloat(mva) || 0) ? `Ajust. ${resultado.mvaAjustado.toFixed(2)}%` : `${mva}%`}</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-orange-600">fact_check</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">ICMS Destino Bruto</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.icmsDestino)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">ICMS FCP ST</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.valorFcp)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">Valor Operação</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.valorOperacao)}</span>
 </div>
 <div className="pt-6">
 <p className="text-[10px] text-slate-500 font-medium italic leading-relaxed Normal-case">
 * Cálculo efetuado segundo normativas federais para Substituição Tributária (Convênios/Protocolos).
 </p>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100 flex gap-4 shadow-sm">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <p className="text-[10px] leading-relaxed text-blue-900 font-medium italic Normal-case">
 Fórmula: Base ST = (Mercadoria + Adicionais) x (1 + MVA%). ICMS ST = (Base ST x Aliq. Interna) - ICMS Próprio. *MVA Ajustado aplicado se Op. Interestadual.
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
 <span className="material-symbols-outlined text-7xl text-orange-600">inventory_2</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule a Substituição Tributária (ST)<br />Interestadual de Mercadorias
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: ICMS Normal AL
// ===========================================================
export function IcmsNormalALCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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


 useEffect(() => {
 if (officeData?.companyName && !nomeEmpresa) setNomeEmpresa(officeData.companyName);
 if (officeData?.cnpj && !cnpj) setCnpj(officeData.cnpj);
 }, [officeData]);

 // Sessão 1: SAÍDAS
 const [saidasDebitos, setSaidasDebitos] = useState(initialData?.saidasDebitos ?? '');
 const [outrosDebitos, setOutrosDebitos] = useState(initialData?.outrosDebitos ?? '');
 const [estornoCreditos, setEstornoCreditos] = useState(initialData?.estornoCreditos ?? '');

 // Sessão 2: ENTRADAS
 const [entradasCreditos, setEntradasCreditos] = useState(initialData?.entradasCreditos ?? '');
 const [icmsAntecipado, setIcmsAntecipado] = useState(initialData?.icmsAntecipado ?? '');
 const [outrosCreditos, setOutrosCreditos] = useState(initialData?.outrosCreditos ?? '');
 const [estornoDebitos, setEstornoDebitos] = useState(initialData?.estornoDebitos ?? '');

 // Sessão 3: APURAÇÃO & FECOEP
 const [saldoCredorAnterior, setSaldoCredorAnterior] = useState(initialData?.saldoCredorAnterior ?? '');
 const [baseFecoep, setBaseFecoep] = useState(initialData?.baseFecoep ?? '');
 const [baseFecoepEntrada, setBaseFecoepEntrada] = useState(initialData?.baseFecoepEntrada ?? '');
 const [aliqFecoep, setAliqFecoep] = useState(initialData?.aliqFecoep ?? '');

 const [resultado, setResultado] = useState<{
 subtotalSaidas: number;
 subtotalEntradas: number;
 totalCreditos: number;
 valorApuracao: number;
 valorFecoep: number;
 icmsRecolher: number;
 saldoTransportar: number;
 } | null>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!saidasDebitos) {
 setResultado(null);
 return;
 }
 const v01 = parseCurrency(saidasDebitos);
 const v02 = parseCurrency(outrosDebitos);
 const v03 = parseCurrency(estornoCreditos);
 const v05 = parseCurrency(entradasCreditos);
 const v06 = parseCurrency(icmsAntecipado);
 const v106 = parseCurrency(outrosCreditos);
 const v07 = parseCurrency(estornoDebitos);
 const v09 = parseCurrency(saldoCredorAnterior);
 const baseFecSaida = parseCurrency(baseFecoep);
 const baseFecEntrada = parseCurrency(baseFecoepEntrada);
 const aliqFec = parseFloat(aliqFecoep.replace(',', '.')) || 0;

 const subtotalSaidas = v01 + v02 + v03; // Campo 04
 const subtotalEntradas = v05 + v06 + v106 + v07; // Campo 08
 const totalCreditos = subtotalEntradas + v09; // Campo 10

 const valorApuracao = totalCreditos - subtotalSaidas;
 const valorFecoep = Math.max(0, (baseFecSaida - baseFecEntrada) * (aliqFec / 100));

 let icmsRecolher = 0;
 let saldoTransportar = 0;

 if (valorApuracao >= 0) {
 saldoTransportar = valorApuracao;
 icmsRecolher = 0;
 } else {
 icmsRecolher = Math.abs(valorApuracao);
 saldoTransportar = 0;
 }

 setResultado({
 subtotalSaidas,
 subtotalEntradas,
 totalCreditos,
 valorApuracao,
 valorFecoep,
 icmsRecolher,
 saldoTransportar
 });
 setIsSaved(false);
 };

 const [isSaved, setIsSaved] = useState(false);

 const buildReportData = (): ReportData => {
 const r = resultado!;
 return {
 title: 'ICMS Normal',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: { proventos: r.subtotalSaidas, descontos: r.totalCreditos, saldo: r.valorApuracao },
 hideFinalResultCard: true,
 summaryCards: [
 { title: 'Total Débitos', value: r.subtotalSaidas, colorType: 'red', icon: 'trending_up' },
 { title: 'Total Créditos', value: r.totalCreditos, colorType: 'green', icon: 'trending_down' },
 { title: r.icmsRecolher > 0 ? 'ICMS a Recolher' : 'Saldo Credor', value: r.icmsRecolher > 0 ? r.icmsRecolher : r.saldoTransportar, colorType: 'blue', icon: 'receipt_long' },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Cód.', 'Descrição', 'Valor (R$)'],
 tableRows: [
 ['01', 'Saídas/Prestações com Débitos', formatNumber(parseCurrency(saidasDebitos))],
 ['02', 'Outros Débitos', formatNumber(parseCurrency(outrosDebitos))],
 ['03', 'Estorno de Créditos', formatNumber(parseCurrency(estornoCreditos))],
 ['04', 'Subtotal Débitos (Campo 04)', formatNumber(r.subtotalSaidas)],
 ['05', 'Entradas/Aquisições com Crédito', formatNumber(parseCurrency(entradasCreditos))],
 ['06', 'ICMS Antecipado', formatNumber(parseCurrency(icmsAntecipado))],
 ['106', 'Outros Créditos', formatNumber(parseCurrency(outrosCreditos))],
 ['07', 'Estorno de Débitos', formatNumber(parseCurrency(estornoDebitos))],
 ['08', 'Subtotal Créditos (Campo 08)', formatNumber(r.subtotalEntradas)],
 ['09', 'Saldo Credor Período Anterior', formatNumber(parseCurrency(saldoCredorAnterior))],
 ['10', 'Total Créditos (Campo 10)', formatNumber(r.totalCreditos)],
 ['—', 'Saldo do Período (Créd − Déb)', formatNumber(r.valorApuracao)],
 ['FEC', 'FECOEP — Alíq. ' + aliqFecoep + '%', formatNumber(r.valorFecoep)],
 ],
 notes: 'Simulação gerencial de apuração ICMS. Os valores dependem da inserção correta dos campos fiscais. Confira os dados no EFD/SPED antes de recolher.',
 };
 };

 const handleSave = () => {
 if (!resultado) return;
 const data = buildReportData();
 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Apuração ICMS Normal',
 module: 'fiscal',
 value: resultado.icmsRecolher > 0 ? resultado.icmsRecolher : resultado.saldoTransportar,
 action: 'Simulação Salva',
 calculatorId: 'icms-normal-al',
 detalhesCalculo: data,
 inputData: { nomeEmpresa, cnpj, saidasDebitos, outrosDebitos, estornoCreditos, entradasCreditos, icmsAntecipado, outrosCreditos, estornoDebitos, saldoCredorAnterior, baseFecoep, baseFecoepEntrada, aliqFecoep }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 onNavigate('report', buildReportData());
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
 <h1 className="heading-2">ICMS Normal</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Cálculo ICMS Mensal</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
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
 value={cnpj}
 onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: DÉBITOS E CRÉDITOS */}
 <div className="grid grid-cols-1 md:grid-cols-2 gap-12 pt-12 border-t border-slate-100">
 {/* SUBSEÇÃO: SAÍDAS */}
 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">01. Saídas (Débitos)</h3>
 </div>
 <div className="space-y-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">01 - Saídas com Débito</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={saidasDebitos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setSaidasDebitos)}
 />
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">02 - Outros Débitos</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={outrosDebitos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setOutrosDebitos)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">03 - Estorno de Créd.</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={estornoCreditos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setEstornoCreditos)}
 />
 </div>
 </div>
 </div>
 </section>

 {/* SUBSEÇÃO: ENTRADAS */}
 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">02. Entradas (Créditos)</h3>
 </div>
 <div className="space-y-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">05 - Entradas c/ Crédito</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={entradasCreditos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setEntradasCreditos)}
 />
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">06 - ICMS Antecipado</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={icmsAntecipado}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setIcmsAntecipado)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">106 - Outros Créditos</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={outrosCreditos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setOutrosCreditos)}
 />
 </div>
 </div>
 </div>
 </section>
 </div>

 {/* SEÇÃO 3: APURAÇÃO & FECOEP */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-900">
 <h3 className="text-xs font-bold ">03. Ajustes & FECOEP</h3>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">09 - Saldo Anterior</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={saldoCredorAnterior}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setSaldoCredorAnterior)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Aliq. Fecoep (%)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="Ex: 1,00"
 value={aliqFecoep}
 onChange={(e) => setAliqFecoep(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">BC Fecoep Saídas</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={baseFecoep}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setBaseFecoep)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">BC Fecoep Entr.</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={baseFecoepEntrada}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setBaseFecoepEntrada)}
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
 className="w-full bg-white border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-2xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-slate-100/30 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">Resultado da Apuração</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {resultado.icmsRecolher > 0 ? formatCurrency(resultado.icmsRecolher) : formatCurrency(resultado.saldoTransportar)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 {resultado.icmsRecolher > 0 ? 'DAS / ICMS a Recolher' : 'Saldo Credor a Transportar'}
 </div>
 <div className="flex items-center gap-2 text-slate-500 bg-white border border-slate-200 shadow-sm px-4 py-2 rounded-full text-[11px] font-bold ">
 <span className="material-symbols-outlined text-[16px] text-blue-600">verified</span>
 Período {new Date().toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' })}
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Débitos Totais</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.subtotalSaidas)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Campo 04 GIA-AL</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Créditos Totais</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.totalCreditos)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Campo 10 GIA-AL</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">FECOEP Recolher</p>
 <p className="text-xl font-bold text-blue-600 transition-colors">{formatCurrency(resultado.valorFecoep)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Alíq. {aliqFecoep}%</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">receipt_long</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">Saldo do Período</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.valorApuracao)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">Base de Cálculo FECOEP</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(parseCurrency(baseFecoep) - parseCurrency(baseFecoepEntrada))}</span>
 </div>
 <div className="pt-6">
 <p className="text-[10px] text-slate-500 font-medium italic leading-relaxed Normal-case">
 * Apuração pelo regime normal (Débito e Crédito). Confira os dados no EFD/SPED antes de recolher.
 </p>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-200 flex gap-4 shadow-sm">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <p className="text-[10px] leading-relaxed text-blue-900 font-medium Normal-case">
 Este relatório é uma ferramenta de apoio gerencial. A veracidade dos dados depende da inserção correta dos campos fiscais.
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
 <span className="material-symbols-outlined text-7xl text-blue-600">bar_chart</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule a apuração mensal<br />de ICMS e FECOEP
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: ICMS Antecipado Alagoas
// ===========================================================
export function IcmsAntecipadoAlagoasCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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
 const [chaveNfe, setChaveNfe] = useState(initialData?.chaveNfe ?? '');
 const [numeroNfe, setNumeroNfe] = useState(initialData?.numeroNfe ?? '');
 const [valorProdutos, setValorProdutos] = useState<string>(initialData?.valorProdutos ?? '');
 const [freteDespesas, setFreteDespesas] = useState<string>(initialData?.freteDespesas ?? '');
 const [ipi, setIpi] = useState<string>(initialData?.ipi ?? '');
 const [aliquotaOrigem, setAliquotaOrigem] = useState<string>(initialData?.aliquotaOrigem ?? '');
 const [aliquotaInterna, setAliquotaInterna] = useState<string>(initialData?.aliquotaInterna ?? '');
 const [aliquotaFecoep, setAliquotaFecoep] = useState<string>(initialData?.aliquotaFecoep ?? '');
 const [resultado, setResultado] = useState<any>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 const vProd = parseCurrency(valorProdutos);
 const vFrete = parseCurrency(freteDespesas);
 const vIpi = parseCurrency(ipi);

 // Passo 1: Valor da Operação
 const valorOperacao = vProd + vFrete + vIpi;
 if (valorOperacao === 0) {
 setResultado(null);
 return;
 }

 // Passo 2: Base de Cálculo
 const aliqInt = parseFloat(aliquotaInterna) || 0;
    const baseCalculo = valorOperacao / (1 - (21.5 / 100));
 const aliqOrig = parseFloat(aliquotaOrigem) || 0;
 const valorIcms = baseCalculo * ((aliqInt - aliqOrig) / 100);

 // Passo 4: FECOEP
 const aliqFecoepVal = parseFloat(aliquotaFecoep) || 0;
 const valorFecoep = baseCalculo * (aliqFecoepVal / 100);

 // Passo 5: Total
 const total = valorIcms + valorFecoep;

 setResultado({
 vProd, vFrete, vIpi,
 valorOperacao,
 baseCalculo,
 valorIcms: Math.max(0, valorIcms),
 valorFecoep: Math.max(0, valorFecoep),
 total: Math.max(0, total),
 aliqInt,
 aliqOrig,
 aliqFecoep: aliqFecoepVal
 });
 setIsSaved(false);
 };

 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'ICMS Antecipado — Alagoas',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'ICMS-ANT-AL-' + new Date().getFullYear(),
 summary: {
 proventos: resultado.valorOperacao,
 descontos: resultado.total,
 saldo: resultado.total,
 },
 items: [],
 summaryCards: [
 {
 title: 'Valor Total da Nota',
 value: resultado.valorOperacao,
 subtitle: 'Produtos + Frete + IPI',
 colorType: 'neutral',
 icon: 'receipt_long',
 },
 {
 title: 'Base de Cálculo (MVA)',
 value: resultado.baseCalculo,
 subtitle: 'Calculado por dentro (21,5%)',
 colorType: 'blue',
 icon: 'calculate',
 },
 {
 title: 'ICMS Antecipado a Recolher',
 value: resultado.total,
 subtitle: 'ICMS + FECOEP',
 colorType: 'orange',
 icon: 'account_balance',
 },
 ],
 invoice: {
 number: numeroNfe,
 accessKey: chaveNfe,
 },
 tableTitle: 'MEMÓRIA DE CÁLCULO — ICMS ANTECIPADO',
 tableHeaders: ['Descrição', 'Base de Cálculo (R$)', 'Alíquota (%)', 'Valor (R$)'],
 tableRows: [
 ['Valor dos Produtos (Nota Fiscal)', resultado.vProd, '-', resultado.vProd],
 ['Frete / Seguro / Outras Despesas', resultado.vFrete || 0, '-', resultado.vFrete || 0],
 ['IPI', resultado.vIpi || 0, '-', resultado.vIpi || 0],
 ['Valor Total da Operação', resultado.valorOperacao, '-', resultado.valorOperacao],
 ['Base de Cálculo ICMS (por dentro — MVA 21,5%)', resultado.baseCalculo, '21,5%', resultado.baseCalculo],
 ['ICMS Destacado na Origem (Crédito)', resultado.baseCalculo, `${resultado.aliqOrig}%`, -(resultado.baseCalculo * resultado.aliqOrig / 100)],
 ['ICMS Apurado no Destino (Débito)', resultado.baseCalculo, `${resultado.aliqInt}%`, resultado.baseCalculo * resultado.aliqInt / 100],
 ['ICMS Antecipado a Recolher (Débito − Crédito)', resultado.baseCalculo, `${resultado.aliqInt - resultado.aliqOrig}%`, resultado.valorIcms],
 ['FECOEP / FCP a Recolher', resultado.baseCalculo, `${resultado.aliqFecoep}%`, resultado.valorFecoep],
 ['TOTAL A RECOLHER (ICMS Ant. + FECOEP)', '-', '-', resultado.total],
 ],
 notes:
 'Atenção: O ICMS Antecipado em Alagoas deve ser recolhido por meio de Documento de Arrecadação (DAR) específico. ' +
 'Verifique o vencimento de acordo com o regime de tributação da empresa (Normal ou Simples Nacional) e a legislação vigente (RICMS/AL — Art. 591-D). ' +
 'Os valores calculados são estimativas com base nos dados informados. Consulte sempre o contador responsável. ' +
 (chaveNfe ? `Chave NFE da Operação: ${chaveNfe}.` : ''),
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'ICMS Antecipado (AL)',
 module: 'fiscal',
 value: resultado.total,
 action: 'Simulação Salva',
 calculatorId: 'icms-antecipado',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpjEmpresa, chaveNfe, numeroNfe, valorProdutos, freteDespesas, ipi, aliquotaOrigem, aliquotaInterna, aliquotaFecoep }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'ICMS Antecipado — Alagoas',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'ICMS-ANT-AL-' + new Date().getFullYear(),

 summary: {
 proventos: resultado.valorOperacao,
 descontos: resultado.total,
 saldo: resultado.total,
 },
 items: [],

 summaryCards: [
 {
 title: 'Valor Total da Nota',
 value: resultado.valorOperacao,
 subtitle: 'Produtos + Frete + IPI',
 colorType: 'neutral',
 icon: 'receipt_long',
 },
 {
 title: 'Base de Cálculo (MVA)',
 value: resultado.baseCalculo,
 subtitle: 'Calculado por dentro (21,5%)',
 colorType: 'blue',
 icon: 'calculate',
 },
 {
 title: 'ICMS Antecipado a Recolher',
 value: resultado.total,
 subtitle: 'ICMS + FECOEP',
 colorType: 'orange',
 icon: 'account_balance',
 },
 ],

 invoice: {
 number: numeroNfe,
 accessKey: chaveNfe,
 },
 tableTitle: 'MEMÓRIA DE CÁLCULO — ICMS ANTECIPADO',
 tableHeaders: ['Descrição', 'Base de Cálculo (R$)', 'Alíquota (%)', 'Valor (R$)'],
 tableRows: [
 ['Valor dos Produtos (Nota Fiscal)', resultado.vProd, '-', resultado.vProd],
 ['Frete / Seguro / Outras Despesas', resultado.vFrete || 0, '-', resultado.vFrete || 0],
 ['IPI', resultado.vIpi || 0, '-', resultado.vIpi || 0],
 ['Valor Total da Operação', resultado.valorOperacao, '-', resultado.valorOperacao],
 ['Base de Cálculo ICMS (por dentro — MVA 21,5%)', resultado.baseCalculo, '21,5%', resultado.baseCalculo],
 ['ICMS Destacado na Origem (Crédito)', resultado.baseCalculo, `${resultado.aliqOrig}%`, -(resultado.baseCalculo * resultado.aliqOrig / 100)],
 ['ICMS Apurado no Destino (Débito)', resultado.baseCalculo, `${resultado.aliqInt}%`, resultado.baseCalculo * resultado.aliqInt / 100],
 ['ICMS Antecipado a Recolher (Débito − Crédito)', resultado.baseCalculo, `${resultado.aliqInt - resultado.aliqOrig}%`, resultado.valorIcms],
 ['FECOEP / FCP a Recolher', resultado.baseCalculo, `${resultado.aliqFecoep}%`, resultado.valorFecoep],
 ['TOTAL A RECOLHER (ICMS Ant. + FECOEP)', '-', '-', resultado.total],
 ],

 notes:
 'Atenção: O ICMS Antecipado em Alagoas deve ser recolhido por meio de Documento de Arrecadação (DAR) específico. ' +
 'Verifique o vencimento de acordo com o regime de tributação da empresa (Normal ou Simples Nacional) e a legislação vigente (RICMS/AL — Art. 591-D). ' +
 'Os valores calculados são estimativas com base nos dados informados. Consulte sempre o contador responsável. ' +
 (chaveNfe ? `Chave NFE da Operação: ${chaveNfe}.` : ''),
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
 <h1 className="heading-2">ICMS Antecipado</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Art. 591-D (Por Dentro)</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
 <div className="p-6 md:p-8 border-b border-slate-100 bg-slate-50/50">
 <h3 className="text-sm font-semibold mb-4 text-slate-700 flex items-center gap-2">
 <span className="material-symbols-outlined text-blue-600">auto_awesome</span>
 Autopreenchimento com IA
 </h3>
 <SmartUpload
 onDataExtracted={(dados: ExtractedData) => {
 if (dados.valorProdutos) setValorProdutos(formatCurrency(Number(dados.valorProdutos)));
 else if (dados.valorTotal) setValorProdutos(formatCurrency(Number(dados.valorTotal)));

 if (dados.cnpj) setCnpjEmpresa(maskCNPJ(String(dados.cnpj)));
 if (dados.razaoSocial) setNomeEmpresa(String(dados.razaoSocial));
 if (dados.chaveAcesso) setChaveNfe(String(dados.chaveAcesso).replace(/\D/g, '').substring(0, 44));
 if (dados.numeroNfe) setNumeroNfe(String(dados.numeroNfe));

 if (dados.valorFrete) setFreteDespesas(formatCurrency(Number(dados.valorFrete)));
 if (dados.valorIpi) setIpi(formatCurrency(Number(dados.valorIpi)));
 if (dados.aliquotaIcmsOrigem) {
 const val = String(dados.aliquotaIcmsOrigem).replace('%', '').split('.')[0];
 setAliquotaOrigem(val);
 }
 }}
 />
 </div>
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: EMPRESA */}
 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-sm font-bold text-slate-800">Dados da Empresa</h3>
 </div>
 <div className="space-y-6">
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="md:col-span-2 lg:col-span-2">
 <ClienteSelector
 clienteSelecionado={clienteSelecionado}
 onClienteSelect={(c) => {
 setClienteSelecionado(c);
 if (c) {
 setNomeEmpresa(c.nome_empresa || '');
 setCnpjEmpresa(c.cnpj || '');
 if (c.estado === 'AL') setAliquotaInterna('19');
 }
 }}
 />
 </div>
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
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end mt-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Chave de Acesso (NF-e)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex: 3523 0112 3456 7890 1234 5500 1000..."
 value={chaveNfe}
 onChange={(e) => setChaveNfe(e.target.value.replace(/\D/g, '').substring(0, 44))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Número da NF-e</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 1540"
 value={numeroNfe}
 onChange={(e) => setNumeroNfe(e.target.value)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: DADOS DA NOTA */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Valores da Operação Origem</h3>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Valor dos Prod.</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={valorProdutos}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setValorProdutos)}
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Frete / Despesas</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={freteDespesas}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFreteDespesas)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Valor do IPI</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="R$ 0,00"
 value={ipi}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setIpi)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: ALÍQUOTAS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Alíquotas e FECOEP</h3>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Origem (%)</label>
 <div className="relative group">
 <select
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all appearance-none cursor-pointer"
 value={aliquotaOrigem}
 onChange={(e) => setAliquotaOrigem(e.target.value)}
 >
 <option value="" disabled>Selecione</option>
 <option value="4">4% - Importados</option>
 <option value="7">7% - Sul/Sudeste</option>
 <option value="12">12% - Demais</option>
 </select>
 <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">expand_more</span>
 </div>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Interna Destino (%)</label>
 <input
 type="number"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="Ex: 19"
 value={aliquotaInterna}
 onChange={(e) => setAliquotaInterna(e.target.value)}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Aliq. Fecoep (%)</label>
 <input
 type="number"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 placeholder="Ex: 1"
 value={aliquotaFecoep}
 onChange={(e) => setAliquotaFecoep(e.target.value)}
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
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-xl relative overflow-hidden text-slate-800 leading-none"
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
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">Total a Recolher (ICMS + FEC)</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.total)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 Guia DAR de Antecipação
 </div>
 <div className="flex items-center gap-2 text-slate-500 bg-white border border-slate-200 px-4 py-2 rounded-full text-[11px] font-bold shadow-sm">
 <span className="material-symbols-outlined text-[16px] text-blue-600">verified</span>
 Art. 591-D RICMS/AL
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - 2 LINHAS, 2 COLUNAS */}
 <div className="grid grid-cols-2 gap-4 mt-6 pt-10 border-t border-slate-200">
 {/* Linha 1: Base e Valor */}
 <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Base de Cálculo</p>
 <p className="text-lg font-bold text-slate-800 transition-colors">{formatCurrency(resultado.baseCalculo)}</p>
 <p className="text-[8px] text-slate-400 mt-2 font-medium">MVA 21,5%</p>
 </div>
 <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Valor Operação</p>
 <p className="text-lg font-bold text-slate-800 transition-colors">{formatCurrency(resultado.valorOperacao)}</p>
 <p className="text-[8px] text-slate-400 mt-2 font-medium">Total NF-e</p>
 </div>
 {/* Linha 2: ICMS e FECOEP */}
 <div className="bg-white border border-blue-200 rounded-xl p-5 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-blue-600 mb-2">ICMS Antecipado</p>
 <p className="text-lg font-bold text-blue-700 transition-colors">{formatCurrency(resultado.valorIcms)}</p>
 <p className="text-[8px] text-blue-500 mt-2 font-medium">Recolhimento</p>
 </div>
 <div className="bg-white border border-orange-200 rounded-xl p-5 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-orange-600 mb-2">FECOEP / FCP</p>
 <p className="text-lg font-bold text-orange-700 transition-colors">{formatCurrency(resultado.valorFecoep)}</p>
 <p className="text-[8px] text-orange-500 mt-2 font-medium">Adicional Fundo</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">fact_check</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">ICMS Antecipado Bruto</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.valorIcms)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-medium text-slate-500">FECOEP / FCP</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.valorFecoep)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group bg-blue-50/50 px-3 py-2 rounded-lg -mx-3">
 <span className="text-[10px] font-bold text-blue-700">Total a Recolher</span>
 <span className="text-sm font-bold text-blue-700">{formatCurrency(resultado.total)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-medium text-slate-500">Alíquota Efetiva</span>
 <span className="text-sm font-bold text-blue-600">{(resultado.aliqInt - resultado.aliqOrig).toFixed(2)}{'%'}</span>
 </div>
 <div className="pt-6">
 <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic ">
 Passo a passo: 1. Valor Nota {'->'} 2. Base p/ Dentro {'->'} 3. (Aliq AL - Aliq Orig) {'->'} 4. + FECOEP.
 </p>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100 flex gap-4 shadow-sm">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <p className="text-[10px] leading-relaxed text-blue-900 font-medium italic Normal-case">
 O cálculo segue o Art. 591-D do RICMS/AL, onde a base de cálculo é acrescida de 21,5%, simulando a carga tributária interna.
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
 <span className="material-symbols-outlined text-7xl text-blue-600">account_balance_wallet</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule o ICMS Antecipado<br />para compras interestaduais AL
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: DIFAL Não Contribuinte
// ===========================================================
export function DifalNaoContribuinteCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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

 const [chaveNfe, setChaveNfe] = useState(initialData?.chaveNfe ?? '');
 const [numeroNfe, setNumeroNfe] = useState(initialData?.numeroNfe ?? '');
 const [valorOperacao, setValorOperacao] = useState<string>(initialData?.valorOperacao ?? '');
 const [aliquotaOrigem, setAliquotaOrigem] = useState<string>(initialData?.aliquotaOrigem ?? '');
 const [aliquotaInterna, setAliquotaInterna] = useState<string>(initialData?.aliquotaInterna ?? '');
 const [aliquotaFcp, setAliquotaFcp] = useState<string>(initialData?.aliquotaFcp ?? '0');
 const [resultado, setResultado] = useState<any>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!valorOperacao) {
 setResultado(null);
 return;
 }
 const valOp = parseCurrency(valorOperacao);
 const aliqOrig = parseFloat(aliquotaOrigem) || 0;
 const aliqInt = parseFloat(aliquotaInterna) || 0;
 const aliqFcp = parseFloat(aliquotaFcp) || 0;

 // Base de cálculo com ICMS por dentro (alíquota interna do destino)
 const baseCalculo = valOp / (1 - (aliqInt / 100) - (aliqFcp / 100));
 const icmsOrigem = baseCalculo * (aliqOrig / 100);
 const icmsDestino = baseCalculo * (aliqInt / 100);
 const valorDifal = Math.max(0, icmsDestino - icmsOrigem);

 // FCP: mesma base por dentro, recolhido em guia separada
 const fcpValor = baseCalculo * (aliqFcp / 100);
 const totalRecolher = valorDifal + fcpValor;

 setResultado({
 valOp,
 baseCalculo,
 icmsOrigem,
 icmsDestino,
 valorDifal,
 fcpValor,
 totalRecolher,
 aliqOrig,
 aliqInt,
 aliqFcp
 });
 setIsSaved(false);
 };

 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'DIFAL Não Contribuinte (Geral)',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'DIFAL-G-' + new Date().getFullYear(),
 summary: {
 proventos: resultado.icmsDestino,
 descontos: resultado.icmsOrigem,
 saldo: resultado.totalRecolher,
 },
 invoice: {
 number: numeroNfe,
 accessKey: chaveNfe,
 },
 items: [],
 summaryCards: [
 { title: 'Valor da Operação', value: resultado.valOp, subtitle: 'Líquido de impostos', colorType: 'neutral', icon: 'receipt_long' },
 { title: 'Base de Cálculo', value: resultado.baseCalculo, subtitle: 'ICMS por dentro', colorType: 'blue', icon: 'calculate' },
 { title: 'DIFAL Líquido', value: resultado.valorDifal, subtitle: 'GNRE 10008-0', colorType: 'orange', icon: 'account_balance' },
 ...(resultado.aliqFcp > 0 ? [{ title: 'FCP Destino', value: resultado.fcpValor, subtitle: 'GNRE 10010-2', colorType: 'orange' as const, icon: 'savings' }] : []),
 { title: 'Total a Recolher', value: resultado.totalRecolher, subtitle: resultado.aliqFcp > 0 ? 'DIFAL + FCP' : 'DIFAL', colorType: 'red' as const, icon: 'payments' },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Descrição', 'Alíquota (%)', 'Valor (R$)'],
 tableRows: [
 ['Valor da Operação Líquida', '-', formatCurrency(resultado.valOp)],
 ['Base de Cálculo (ICMS por dentro)', `${resultado.aliqInt}%`, formatCurrency(resultado.baseCalculo)],
 ['Diferença de Alíquotas', `${(resultado.aliqInt - resultado.aliqOrig).toFixed(2)}%`, '-'],
 ['--- DIFAL ---', '', ''],
 [`ICMS Destino (${resultado.aliqInt}%)`, `${resultado.aliqInt}%`, formatCurrency(resultado.icmsDestino)],
 [`(−) ICMS Origem (${resultado.aliqOrig}%)`, `${resultado.aliqOrig}%`, formatCurrency(resultado.icmsOrigem)],
 ['DIFAL Líquido — GNRE 10008-0', '-', formatCurrency(resultado.valorDifal)],
 ...(resultado.aliqFcp > 0 ? [
 ['--- FCP ---', '', ''],
 ['BC FCP (mesma base)', '-', formatCurrency(resultado.baseCalculo)],
 [`FCP Destino — GNRE 10010-2`, `${resultado.aliqFcp}%`, formatCurrency(resultado.fcpValor)],
 ] : []),
 ['TOTAL A RECOLHER', '-', formatCurrency(resultado.totalRecolher)],
 ],
 notes: 'O Diferencial de Alíquota (DIFAL) nas operações interestaduais com destino a consumidor final não contribuinte segue as regras da EC 87/2015 e LC 190/2022. O FCP é recolhido em guia separada (GNRE 10010-2). Os cálculos são estimativas. ' +
 (chaveNfe ? `Chave NFE da Operação: ${chaveNfe}.` : '')
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'DIFAL Não Contribuinte ',
 module: 'fiscal',
 value: resultado.valorDifal,
 action: 'Simulação Salva',
 calculatorId: 'difal-geral',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpjEmpresa, chaveNfe, numeroNfe, valorOperacao, aliquotaOrigem, aliquotaInterna, aliquotaFcp }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'DIFAL Não Contribuinte',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'DIFAL-G-' + new Date().getFullYear(),
 summary: {
 proventos: resultado.icmsDestino,
 descontos: resultado.icmsOrigem,
 saldo: resultado.totalRecolher,
 },
 items: [],
 summaryCards: [
 { title: 'Valor da Operação', value: resultado.valOp, subtitle: 'Líquido de impostos', colorType: 'neutral', icon: 'receipt_long' },
 { title: 'Base de Cálculo', value: resultado.baseCalculo, subtitle: 'ICMS por dentro', colorType: 'blue', icon: 'calculate' },
 { title: 'DIFAL Líquido', value: resultado.valorDifal, subtitle: 'GNRE 10008-0', colorType: 'orange', icon: 'account_balance' },
 ...(resultado.aliqFcp > 0 ? [{ title: 'FCP Destino', value: resultado.fcpValor, subtitle: 'GNRE 10010-2', colorType: 'orange' as const, icon: 'savings' }] : []),
 { title: 'Total a Recolher', value: resultado.totalRecolher, subtitle: resultado.aliqFcp > 0 ? 'DIFAL + FCP' : 'DIFAL', colorType: 'red' as const, icon: 'payments' },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Descrição', 'Alíquota (%)', 'Valor (R$)'],
 tableRows: [
 ['Valor da Operação Líquida', '-', formatCurrency(resultado.valOp)],
 ['Base de Cálculo (ICMS por dentro)', `${resultado.aliqInt}%`, formatCurrency(resultado.baseCalculo)],
 ['Diferença de Alíquotas', `${(resultado.aliqInt - resultado.aliqOrig).toFixed(2)}%`, '-'],
 ['--- DIFAL ---', '', ''],
 [`ICMS Destino (${resultado.aliqInt}%)`, `${resultado.aliqInt}%`, formatCurrency(resultado.icmsDestino)],
 [`(−) ICMS Origem (${resultado.aliqOrig}%)`, `${resultado.aliqOrig}%`, formatCurrency(resultado.icmsOrigem)],
 ['DIFAL Líquido — GNRE 10008-0', '-', formatCurrency(resultado.valorDifal)],
 ...(resultado.aliqFcp > 0 ? [
 ['--- FCP ---', '', ''],
 ['BC FCP (mesma base)', '-', formatCurrency(resultado.baseCalculo)],
 [`FCP Destino — GNRE 10010-2`, `${resultado.aliqFcp}%`, formatCurrency(resultado.fcpValor)],
 ] : []),
 ['TOTAL A RECOLHER', '-', formatCurrency(resultado.totalRecolher)],
 ],
 notes: 'O Diferencial de Alíquota (DIFAL) nas operações interestaduais com destino a consumidor final não contribuinte segue as regras da EC 87/2015 e LC 190/2022. O FCP é recolhido em guia separada (GNRE 10010-2). Os cálculos são estimativas. ' +
 (chaveNfe ? `Chave NFE da Operação: ${chaveNfe}.` : '')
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
 <h1 className="heading-2">DIFAL Não Contribuinte</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">EC 87/15 & LC 190/22</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">

 <div className="p-6 md:p-8 border-b border-slate-100 bg-slate-50/50">
 <h3 className="text-sm font-semibold mb-4 text-slate-700 flex items-center gap-2">
 <span className="material-symbols-outlined text-blue-600">auto_awesome</span>
 Autopreenchimento com IA
 </h3>
 <SmartUpload
 onDataExtracted={(dados: ExtractedData) => {
 if (dados.valorTotal) setValorOperacao(formatCurrency(Number(dados.valorTotal)));
 else if (dados.valorProdutos) setValorOperacao(formatCurrency(Number(dados.valorProdutos)));

 if (dados.cnpj) setCnpjEmpresa(maskCNPJ(String(dados.cnpj)));
 if (dados.razaoSocial) setNomeEmpresa(String(dados.razaoSocial));
 if (dados.chaveAcesso) setChaveNfe(String(dados.chaveAcesso).replace(/\D/g, '').substring(0, 44));
 if (dados.numeroNfe) setNumeroNfe(String(dados.numeroNfe));

 if (dados.aliquotaIcmsOrigem) {
 const val = String(dados.aliquotaIcmsOrigem).replace('%', '').split('.')[0];
 setAliquotaOrigem(val);
 }
 }}
 />
 </div>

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
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end mt-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Chave de Acesso (NF-e)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 placeholder="Ex: 3523 0112 3456 7890 1234 5500 1000..."
 value={chaveNfe}
 onChange={(e) => setChaveNfe(e.target.value.replace(/\D/g, "").substring(0, 44))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Número da NF-e</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="Ex: 1540"
 value={numeroNfe}
 onChange={(e) => setNumeroNfe(e.target.value)}
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: VALORES DA OPERAÇÃO */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Base de Cálculo da Operação</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Valor Total da Operação (Líquido)</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={valorOperacao}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setValorOperacao)}
 placeholder="R$ 0,00"
 required
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: ALÍQUOTAS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Alíquotas Interestaduais</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Alíquota Origem (%)</label>
 <input
 type="number"
 step="0.01"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={aliquotaOrigem}
 onChange={(e) => setAliquotaOrigem(e.target.value)}
 placeholder="0,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Alíquota Destino (%)</label>
 <input
 type="number"
 step="0.01"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={aliquotaInterna}
 onChange={(e) => setAliquotaInterna(e.target.value)}
 placeholder="0,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Alíquota FCP Destino (%)</label>
 <input
 type="number"
 step="0.5"
 min="0"
 max="5"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={aliquotaFcp}
 onChange={(e) => setAliquotaFcp(e.target.value)}
 placeholder="0"
 />
 <p className="text-[10px] text-slate-400 font-medium mt-1 ml-1 lowercase italic ">AL=1% · BA/CE/MA/MT/PA/PB/PE/PI/RN/RO/SE/TO=2% · demais=0%</p>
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
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-xl relative overflow-hidden text-slate-800 leading-none"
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
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">
 {resultado.aliqFcp > 0 ? 'Total a Recolher (DIFAL + FCP)' : 'DIFAL Líquido a Recolher'}
 </span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.totalRecolher)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 {resultado.aliqFcp > 0 ? '2 Guias Separadas GNRE' : '1 Guia GNRE'}
 </div>
 <div className="flex items-center gap-2 text-slate-500 bg-white border border-slate-200 px-4 py-2 rounded-full text-[11px] font-bold shadow-sm">
 <span className="material-symbols-outlined text-[16px] text-blue-600">verified</span>
 Consumidor Final Não Contribuinte
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Base de Cálculo</p>
 <p className="text-xl font-bold text-slate-800">{formatCurrency(resultado.baseCalculo)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic">ICMS por Dentro</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm">
 <p className="text-[10px] font-bold text-slate-500 mb-2">ICMS Origem</p>
 <p className="text-xl font-bold text-slate-800">{formatCurrency(resultado.icmsOrigem)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic">Crédito Abatimento</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm">
 <p className="text-[10px] font-bold text-slate-500 mb-2">ICMS Destino</p>
 <p className="text-xl font-bold text-slate-800">{formatCurrency(resultado.icmsDestino)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic">Débito Interestadual</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm">
 <p className="text-[10px] font-bold text-blue-600 mb-2">DIFAL Líquido</p>
 <p className="text-xl font-bold text-blue-700">{formatCurrency(resultado.valorDifal)}</p>
 <p className="text-[9px] text-blue-500 mt-2 font-bold italic">GNRE 10008-0</p>
 </div>
 {resultado.aliqFcp > 0 && (
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm">
 <p className="text-[10px] font-bold text-amber-600 mb-2">FCP Destino</p>
 <p className="text-xl font-bold text-amber-700">{formatCurrency(resultado.fcpValor)}</p>
 <p className="text-[9px] text-amber-500 mt-2 font-bold italic">GNRE 10010-2</p>
 </div>
 )}
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">fact_check</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-4">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">Valor Operação</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.valOp)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">Base (por dentro)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.baseCalculo)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">Dif. Alíquotas</span>
 <span className="text-sm font-bold text-blue-600">{(resultado.aliqInt - resultado.aliqOrig).toFixed(2)}%</span>
 </div>
 <div className="pt-2 space-y-2 border-b border-slate-100 pb-3">
 <p className="text-[9px] font-bold text-slate-400 ">DIFAL — GNRE 10008-0</p>
 <div className="flex justify-between text-[10px]">
 <span className="text-slate-500">ICMS Destino ({resultado.aliqInt}%)</span>
 <span className="font-bold text-slate-800">{formatCurrency(resultado.icmsDestino)}</span>
 </div>
 <div className="flex justify-between text-[10px]">
 <span className="text-slate-500">(−) ICMS Origem ({resultado.aliqOrig}%)</span>
 <span className="font-bold text-slate-800">−{formatCurrency(resultado.icmsOrigem)}</span>
 </div>
 <div className="flex justify-between text-[10px] font-bold">
 <span className="text-blue-600">DIFAL Líquido</span>
 <span className="text-blue-600">{formatCurrency(resultado.valorDifal)}</span>
 </div>
 </div>
 {resultado.aliqFcp > 0 && (
 <div className="pt-2 space-y-2 border-b border-slate-100 pb-3">
 <p className="text-[9px] font-bold text-amber-500 ">FCP — GNRE 10010-2</p>
 <div className="flex justify-between text-[10px]">
 <span className="text-slate-500">BC FCP (mesma base)</span>
 <span className="font-bold text-slate-800">{formatCurrency(resultado.baseCalculo)}</span>
 </div>
 <div className="flex justify-between text-[10px] font-bold">
 <span className="text-amber-600">FCP ({resultado.aliqFcp}%)</span>
 <span className="text-amber-600">{formatCurrency(resultado.fcpValor)}</span>
 </div>
 </div>
 )}
 <div className="flex justify-between items-center pt-1">
 <span className="text-[10px] font-bold text-slate-700 ">Total a Recolher</span>
 <span className="text-base font-bold text-slate-900">{formatCurrency(resultado.totalRecolher)}</span>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100 flex gap-4 shadow-sm">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <p className="text-[10px] leading-relaxed text-blue-900 font-medium italic Normal-case">
 DIFAL nas operaçõesinterestaduais a consumidor final não contribuinte (EC 87/2015). A base de cálculo é bruta (ICMS por dentro).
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
 <span className="material-symbols-outlined text-7xl text-orange-600">account_balance</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule o DIFAL (EC 87/15)<br />para operações interestaduais
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Planejamento Tributário Anual
// ===========================================================
export function PlanejamentoTributarioCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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

 const [anexo, setAnexo] = useState<'anexo-i' | 'anexo-ii' | 'anexo-iii' | 'anexo-iv' | 'anexo-v'>(initialData?.anexo ?? 'anexo-i');
 const [receitaBruta, setReceitaBruta] = useState<string>(initialData?.receitaBruta ?? '');
 const [folhaAnual, setFolhaAnual] = useState<string>(initialData?.folhaAnual ?? '');
 const [despesasDedutiveis, setDespesasDedutiveis] = useState<string>(initialData?.despesasDedutiveis ?? '');
 const [crescimento, setCrescimento] = useState<number>(initialData?.crescimento ?? 0);
 const [expandedReal, setExpandedReal] = useState(false);
 const [expandedPresumido, setExpandedPresumido] = useState(false);
 const [expandedSimples, setExpandedSimples] = useState(false);
 const [lucroAcumuladoSim, setLucroAcumuladoSim] = useState('');

 // Parâmetros avançados
 const [creditosPISBase, setCreditosPISBase] = useState<string>(initialData?.creditosPISBase ?? '');
 const [ratPct, setRatPct] = useState<string>(initialData?.ratPct ?? '2,00');
 const [prejuizoFiscal, setPrejuizoFiscal] = useState<string>(initialData?.prejuizoFiscal ?? '');
 const [regimeApuracao, setRegimeApuracao] = useState<'anual' | 'trimestral'>(initialData?.regimeApuracao ?? 'anual');
 const [resultado, setResultado] = useState<{
 simples: { das: number; inssPatronal: number; total: number; elegivel: boolean };
 presumido: { irpj: number; csll: number; piscofins: number; icmsiss: number; inssPatronal: number; total: number };
 real: { irpj: number; csll: number; piscofins: number; icmsiss: number; inssPatronal: number; total: number };
 vencedor: string;
 economia: number;
 perfil: string;
 tributoVenda: string;
 infoFatorR: any;
 alertaSimples: any;
 fat: number;
 taxa: number;
 folha: number;
 desp: number;
 dasResult: any;
 presResultIrpjCsll: any;
 presResultPisCofins: any;
 inssPatronalPresumidoObj: any;
 realResultPisCofins: any;
 lucroFiscal: number;
 lucroTributavelReal: number;
 prejuizoCompensado: number;
 irpjRealBase: number;
 irpjRealAdicional: number;
 regimeApuracao: string;
 inssPatronalRealObj: any;
 creditosPISCOFINSBase: number;
 dividendosP: { total: number; isento: number; tributavel: number; irrf: number; liquido: number };
 dividendosR: { total: number; isento: number; tributavel: number; irrf: number; liquido: number };
 } | null>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 const receita = parseCurrency(receitaBruta);
 const folha = parseCurrency(folhaAnual);
 const despesas = parseCurrency(despesasDedutiveis);

 if (receita <= 0) {
 setResultado(null);
 return;
 }

 // Identificar perfil e tributo sobre venda
 let perfil = '';
 let tributoVenda = '';
 let atividadeCalculos = ''; // comercio, industria, servicosTransporte, servicosEspecificos

 if (anexo === 'anexo-i') {
 perfil = 'Comércio';
 tributoVenda = 'ICMS (18%)';
 atividadeCalculos = 'comercio';
 } else if (anexo === 'anexo-ii') {
 perfil = 'Indústria';
 tributoVenda = 'ICMS (18%)';
 atividadeCalculos = 'industria';
 } else if (anexo === 'anexo-iv') {
 perfil = 'Construção Civil (Anexo IV)';
 tributoVenda = 'ISS (5%)';
 atividadeCalculos = 'servicosEspecificos';
 } else {
 perfil = 'Serviços';
 tributoVenda = 'ISS (5%)';
 atividadeCalculos = 'servicos';
 }

 // Validar Fator R
 let anexoFinal = anexo.replace('anexo-', 'anexo'); // anexo1, anexo2...
 let infoFatorR = null;
 if (anexo === 'anexo-iii' || anexo === 'anexo-v') {
 infoFatorR = calcularFatorR(folha, receita);
 if (infoFatorR) {
 anexoFinal = infoFatorR.anexo === 'III' ? 'anexo3' : 'anexo5';
 perfil = `Serviços (Anexo ${infoFatorR.anexo})`;
 }
 }

 // Parâmetros avançados
 const rat = Math.min(0.06, Math.max(0.005, parseFloat(ratPct.replace(',', '.')) / 100 || 0.02));
 const prejuizo = parseCurrency(prejuizoFiscal);
 const creditosPIS = parseCurrency(creditosPISBase) || despesas; // fallback para despesasDedutiveis

 // ===== SIMPLES NACIONAL =====
 const dasResult = calcularDAS(receita, anexoFinal, folha);
 const inssPatronalSimplesObj = calcularINSSPatronal(folha, anexoFinal, rat);
 const inssPatronalSimples = inssPatronalSimplesObj.total;
 const simplesTotal = dasResult.elegivel ? dasResult.dasAnual + inssPatronalSimples : Infinity;

 // ===== LUCRO PRESUMIDO =====
 const presResultIrpjCsll = calcularIRPJ_CSLL_Presumido(receita, atividadeCalculos);
 const presResultPisCofins = calcularPIS_COFINS_Presumido(receita);
 const icmsiss = calcularICMS_ISS(receita, tributoVenda.includes('ICMS') ? 0.18 : 0.05);
 const inssPatronalPresumidoObj = calcularINSSPatronal(folha, 'lucro-presumido', rat);
 const inssPatronalPresumido = inssPatronalPresumidoObj.total;

 const presumidoTotal = presResultIrpjCsll.totalIRPJ_CSLL + presResultPisCofins.total + icmsiss + inssPatronalPresumido;

 // ===== LUCRO REAL =====
 const lucroFiscal = Math.max(receita - folha - despesas, 0);

 // Compensação de prejuízo fiscal (limite: 30% do lucro corrente — RIR/2018 art. 580)
 const compensacaoMaxima = round2(lucroFiscal * 0.30);
 const prejuizoCompensado = round2(Math.min(prejuizo, compensacaoMaxima));
 const lucroTributavelReal = Math.max(0, lucroFiscal - prejuizoCompensado);

 // Adicional IRPJ: trimestral usa threshold R$60k/trimestre; anual usa R$240k/ano
 const irpjRealBase = round2(lucroTributavelReal * 0.15);
 let irpjRealAdicional: number;
 if (regimeApuracao === 'trimestral') {
 const lucroTrim = lucroTributavelReal / 4;
 irpjRealAdicional = round2(Math.max(0, lucroTrim - 60000) * 0.10 * 4);
 } else {
 irpjRealAdicional = round2(Math.max(0, lucroTributavelReal - 240000) * 0.10);
 }
 const irpjReal = irpjRealBase + irpjRealAdicional;
 const csllReal = round2(lucroTributavelReal * 0.09);

 // PIS/COFINS não cumulativo — base de créditos separada
 const realResultPisCofins = calcularPIS_COFINS_Real(receita, creditosPIS);
 const inssPatronalRealObj = calcularINSSPatronal(folha, 'lucro-real', rat);
 const inssPatronalReal = inssPatronalRealObj.total;

 const realTotal = irpjReal + csllReal + realResultPisCofins.totalLiquido + icmsiss + inssPatronalReal;

 // Lucro disponível para distribuição isenta (estimativa s/ custos informados)
 const custosTotais = folha + despesas + icmsiss;
 const lucroDistribuidoPresumido = Math.max(0, receita - custosTotais - presumidoTotal + icmsiss);
 const lucroDistribuidoReal = Math.max(0, lucroFiscal - irpjReal - csllReal);

 // Determinar vencedor
 let vencedor = '';
 const menorValor = Math.min(simplesTotal, presumidoTotal, realTotal);

 if (menorValor === simplesTotal) vencedor = 'Simples Nacional';
 else if (menorValor === presumidoTotal) vencedor = 'Lucro Presumido';
 else vencedor = 'Lucro Real';

 const maxValorTotal = Math.max(simplesTotal !== Infinity ? simplesTotal : 0, presumidoTotal, realTotal);
 const economia = maxValorTotal - menorValor;

 setResultado({
 simples: { das: dasResult.dasAnual, inssPatronal: inssPatronalSimples, total: simplesTotal, elegivel: dasResult.elegivel },
 presumido: { irpj: presResultIrpjCsll.irpjBase + presResultIrpjCsll.irpjAdicional, csll: presResultIrpjCsll.csll, piscofins: presResultPisCofins.total, icmsiss, inssPatronal: inssPatronalPresumido, total: presumidoTotal },
 real: { irpj: irpjReal, csll: csllReal, piscofins: realResultPisCofins.totalLiquido, icmsiss, inssPatronal: inssPatronalReal, total: realTotal },
 vencedor,
 economia,
 perfil,
 tributoVenda,
 infoFatorR,
 alertaSimples: gerarAlertasSimples(receita),
 fat: receita,
 taxa: tributoVenda.includes('ICMS') ? 0.18 : 0.05,
 folha,
 desp: despesas,
 dasResult,
 presResultIrpjCsll,
 presResultPisCofins,
 inssPatronalPresumidoObj,
 inssPatronalRealObj,
 realResultPisCofins,
 lucroFiscal,
 lucroTributavelReal,
 prejuizoCompensado,
 irpjRealBase,
 irpjRealAdicional,
 regimeApuracao,
 creditosPISCOFINSBase: creditosPIS,
 dividendosP: {
 total: lucroDistribuidoPresumido,
 isento: Math.min(lucroDistribuidoPresumido, 600000),
 tributavel: Math.max(0, lucroDistribuidoPresumido - 600000),
 irrf: Math.max(0, lucroDistribuidoPresumido - 600000) * 0.10,
 liquido: lucroDistribuidoPresumido - (Math.max(0, lucroDistribuidoPresumido - 600000) * 0.10)
 },
 dividendosR: {
 total: lucroDistribuidoReal,
 isento: Math.min(lucroDistribuidoReal, 600000),
 tributavel: Math.max(0, lucroDistribuidoReal - 600000),
 irrf: Math.max(0, lucroDistribuidoReal - 600000) * 0.10,
 liquido: lucroDistribuidoReal - (Math.max(0, lucroDistribuidoReal - 600000) * 0.10)
 }
 });
 setIsSaved(false);
 };

 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'PLANEJAMENTO ANUAL',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: nomeEmpresa || 'Não informada',
 cnpj: cnpjEmpresa || 'Não informado'
 },
 summary: {
 proventos: parseCurrency(receitaBruta),
 descontos: resultado.economia,
 saldo: Math.min(resultado.simples.total, resultado.presumido.total, resultado.real.total)
 },
 summaryCards: [
 { title: 'Regime Recomendado', value: resultado.vencedor, colorType: 'blue', icon: 'verified' },
 { title: 'Economia Estimada', value: resultado.economia, formatType: 'moeda', colorType: 'green', icon: 'trending_up' },
 { title: 'Custo Tributário Anual', value: Math.min(resultado.simples.total, resultado.presumido.total, resultado.real.total), formatType: 'moeda', colorType: 'neutral', icon: 'payments' }
 ],
 tableTitle: "Memória de Cálculo",
 tableHeaders: ["Impostos / Encargos", "Simples Nacional", "Lucro Presumido", "Lucro Real"],
 tableRows: [
 ["DAS / IRPJ + CSLL", { valor: resultado.simples.das, format: 'moeda' }, { valor: resultado.presumido.irpj + resultado.presumido.csll, format: 'moeda' }, { valor: resultado.real.irpj + resultado.real.csll, format: 'moeda' }],
 ["PIS / COFINS", "-", { valor: resultado.presumido.piscofins, format: 'moeda' }, { valor: resultado.real.piscofins, format: 'moeda' }],
 [resultado.tributoVenda, "-", { valor: resultado.presumido.icmsiss, format: 'moeda' }, { valor: resultado.real.icmsiss, format: 'moeda' }],
 ["INSS Patronal (Anual)", { valor: resultado.simples.inssPatronal, format: 'moeda' }, { valor: resultado.presumido.inssPatronal, format: 'moeda' }, { valor: resultado.real.inssPatronal, format: 'moeda' }],
 ["CUSTO TOTAL ANUAL", { valor: resultado.simples.total, format: 'moeda' }, { valor: resultado.presumido.total, format: 'moeda' }, { valor: resultado.real.total, format: 'moeda' }]
 ],
 notes: `Análise Consultiva: Com base no faturamento de ${receitaBruta} e despesas informadas, o regime ${resultado.vencedor} apresenta a melhor eficiência tributária, gerando uma economia de ${formatCurrency(resultado.economia)} em relação ao cenário menos favorável.\n\nDistribuição de Lucros: Conforme Lei 15.270/2025, os dividendos líquidos estimados (após trava de isenção de R$ 600k e 10% IRRF sobre excesso) são de ${formatCurrency(resultado.dividendosP.liquido)} (Presumido) e ${formatCurrency(resultado.dividendosR.liquido)} (Real).`,
 reference: 'PT-2026-ALT'
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Planejamento Tributário',
 module: 'gestao',
 value: resultado.economia,
 action: 'Simulação Salva',
 calculatorId: 'planejamento-anual',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpjEmpresa, anexo, receitaBruta, folhaAnual, despesasDedutiveis, crescimento, creditosPISBase, ratPct, prejuizoFiscal, regimeApuracao }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'PLANEJAMENTO ANUAL',
 date: new Date().toLocaleDateString('pt-BR'),
 company: {
 name: nomeEmpresa || 'Não informada',
 cnpj: cnpjEmpresa || 'Não informado'
 },
 summary: {
 proventos: parseCurrency(receitaBruta),
 descontos: resultado.economia,
 saldo: Math.min(resultado.simples.total, resultado.presumido.total, resultado.real.total)
 },
 summaryCards: [
 { title: 'Regime Recomendado', value: resultado.vencedor, colorType: 'blue', icon: 'verified' },
 { title: 'Economia Estimada', value: resultado.economia, formatType: 'moeda', colorType: 'green', icon: 'trending_up' },
 { title: 'Custo Tributário Anual', value: Math.min(resultado.simples.total, resultado.presumido.total, resultado.real.total), formatType: 'moeda', colorType: 'neutral', icon: 'payments' }
 ],
 tableTitle: "Memória de Cálculo",
 tableHeaders: ["Impostos / Encargos", "Simples Nacional", "Lucro Presumido", "Lucro Real"],
 tableRows: [
 ["DAS / IRPJ + CSLL", { valor: resultado.simples.das, format: 'moeda' }, { valor: resultado.presumido.irpj + resultado.presumido.csll, format: 'moeda' }, { valor: resultado.real.irpj + resultado.real.csll, format: 'moeda' }],
 ["PIS / COFINS", "-", { valor: resultado.presumido.piscofins, format: 'moeda' }, { valor: resultado.real.piscofins, format: 'moeda' }],
 [resultado.tributoVenda, "-", { valor: resultado.presumido.icmsiss, format: 'moeda' }, { valor: resultado.real.icmsiss, format: 'moeda' }],
 ["INSS Patronal (Anual)", { valor: resultado.simples.inssPatronal, format: 'moeda' }, { valor: resultado.presumido.inssPatronal, format: 'moeda' }, { valor: resultado.real.inssPatronal, format: 'moeda' }],
 ["CUSTO TOTAL ANUAL", { valor: resultado.simples.total, format: 'moeda' }, { valor: resultado.presumido.total, format: 'moeda' }, { valor: resultado.real.total, format: 'moeda' }]
 ],
 notes: `Análise Consultiva: Com base no faturamento de ${receitaBruta} e despesas informadas, o regime ${resultado.vencedor} apresenta a melhor eficiência tributária, gerando uma economia de ${formatCurrency(resultado.economia)} em relação ao cenário menos favorável.\n\nDistribuição de Lucros: Conforme Lei 15.270/2025, os dividendos líquidos estimados (após trava de isenção de R$ 600k e 10% IRRF sobre excesso) são de ${formatCurrency(resultado.dividendosP.liquido)} (Presumido) e ${formatCurrency(resultado.dividendosR.liquido)} (Real).`,
 reference: 'PT-2026-ALT'
 };
 onNavigate('report', data);
 };

 const isMelhor = (regime: string) => {
 if (!resultado) return false;
 if (regime === 'simples') return resultado.vencedor === 'Simples Nacional';
 if (regime === 'presumido') return resultado.vencedor === 'Lucro Presumido';
 if (regime === 'real') return resultado.vencedor === 'Lucro Real';
 return false;
 };

 const cardBorder = (regime: string) => {
 if (!resultado) return 'border-2 border-slate-200';
 if (regime === 'simples' && (!resultado.simples.elegivel)) return 'border-2 border-rose-300 opacity-60';
 if (isMelhor(regime)) return 'border-2 border-blue-500 shadow-xl shadow-blue-500/10 scale-[1.01] z-10';
 return 'border-2 border-slate-200 opacity-90';
 };

 const BRow = ({ label, value, bold, color, tip }: { label: string; value: number | string; bold?: boolean; color?: string; tip?: string; }) => (
 <div className={`flex justify-between items-center text-[11px] py-1.5 ${bold ? 'font-bold text-slate-700 border-t border-slate-200 mt-2 pt-2' : 'text-slate-500'}`}>
 <span className="flex items-center gap-0.5 leading-tight">{label} {tip && <Tooltip text={tip} />}</span>
 <span className={`text-right whitespace-nowrap ml-2 ${color || 'text-slate-800'}`}>
 {typeof value === 'number' ? formatCurrency(value) : value}
 </span>
 </div>
 );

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
 <h1 className="heading-2">Planejamento Tributário</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Análise Comparativa Anual</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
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
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 placeholder="00.000.000/0000-00"
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Perfil de Atividade</label>
 <div className="relative">
 <select
 value={anexo}
 onChange={(e) => setAnexo(e.target.value as any)}
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all appearance-none cursor-pointer"
 >
 <option value="anexo-i">Anexo I - Comércio</option>
 <option value="anexo-ii">Anexo II - Indústria</option>
 <option value="anexo-iii">Anexo III - Serviços</option>
 <option value="anexo-iv">Anexo IV - Const. Civil</option>
 <option value="anexo-v">Anexo V - Intelectuais</option>
 </select>
 <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">expand_more</span>
 </div>
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: ESTIMATIVAS ANUAIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Estimativas Anuais</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Faturamento Bruto Anual <Tooltip text={GLOSSARIO['RBT12']} /></label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={receitaBruta}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setReceitaBruta)}
 placeholder="Ex: 1.500.000,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Folha de Pagamento Anual <Tooltip text="Soma de todos os salários + pró-labore x 12 meses" /></label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={folhaAnual}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFolhaAnual)}
 placeholder="Ex: 500.000,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Despesas Dedutíveis (Anual) <Tooltip text={GLOSSARIO['Não Cumulativo']} /></label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={despesasDedutiveis}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDespesasDedutiveis)}
 placeholder="Ex: 150.000,00"
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: PARÂMETROS AVANÇADOS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Parâmetros Avançados</h3>
 <span className="text-[10px] text-slate-400 font-normal">(opcional — aprimora o cálculo do Lucro Real)</span>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">
 Despesas c/ Crédito PIS/COFINS (Anual) <Tooltip text="Insumos, energia, aluguéis e demais itens que geram crédito no Lucro Real (regime não cumulativo). Se vazio, usa Despesas Dedutíveis." />
 </label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 value={creditosPISBase}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setCreditosPISBase)}
 placeholder="Ex: 120.000,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">
 RAT Ajustado — FAP (%) <Tooltip text="RAT × FAP efetivo da empresa. Varia de 0,5% a 6% conforme atividade e índice FAP. Padrão: 2% (médio)." />
 </label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 value={ratPct}
 onChange={(e) => setRatPct(e.target.value.replace(/[^0-9,]/g, ''))}
 placeholder="2,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">
 Prejuízo Fiscal Acumulado <Tooltip text="Saldo de prejuízo fiscal a compensar. Limite: 30% do lucro real do período (RIR/2018 art. 580)." />
 </label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 value={prejuizoFiscal}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setPrejuizoFiscal)}
 placeholder="Ex: 50.000,00"
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">
 Regime de Apuração (Lucro Real) <Tooltip text="Trimestral: adicional de IRPJ calculado por trimestre (threshold R$60k/tri). Anual: threshold R$240k/ano com estimativas mensais." />
 </label>
 <div className="relative">
 <select
 value={regimeApuracao}
 onChange={(e) => setRegimeApuracao(e.target.value as 'anual' | 'trimestral')}
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all appearance-none cursor-pointer"
 >
 <option value="anual">Anual (estimativas mensais)</option>
 <option value="trimestral">Trimestral</option>
 </select>
 <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">expand_more</span>
 </div>
 </div>
 </div>
 </section>

 {/* Fator R badge e Alerta Simples */}
 {resultado && (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
 {resultado.infoFatorR && (
 <div className={`flex items-start gap-3 rounded-xl p-4 text-sm border ${resultado.infoFatorR.vantajoso
 ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
 : 'bg-amber-50 border-amber-200 text-amber-800'
 }`}>
 <Info size={16} className="mt-0.5 shrink-0" />
 <div>
 <p className="font-bold flex items-center gap-1">
 {resultado.infoFatorR.label}
 <Tooltip text={GLOSSARIO['Fator R']} />
 </p>
 <p className="opacity-90 mt-1">{resultado.infoFatorR.dica}</p>
 </div>
 </div>
 )}

 {resultado.alertaSimples && resultado.alertaSimples.tipo !== 'ok' && (
 <div className={`flex items-start gap-3 rounded-xl p-4 text-sm border ${resultado.alertaSimples.tipo === 'erro'
 ? 'bg-rose-50 border-rose-200 text-rose-800'
 : resultado.alertaSimples.tipo === 'critico'
 ? 'bg-red-50 border-red-200 text-red-800'
 : 'bg-amber-50 border-amber-200 text-amber-800'
 }`}>
 <AlertTriangle size={16} className="mt-0.5 shrink-0" />
 <div className="text-sm font-medium">
 <p className="font-bold">{resultado.alertaSimples.mensagem}</p>
 <p className="opacity-90 mt-1">{resultado.alertaSimples.acao}</p>
 {/* Sublimite estadual: ICMS/ISS em estados com sublimite de R$3,6M */}
 {resultado.fat > 3600000 && resultado.fat <= 4800000 && (
 <p className="mt-2 text-[11px] font-bold opacity-80">
 ⚠️ Atenção ao sublimite estadual: alguns estados (ex.: SP, RJ, MG) aplicam sublimite de R$ 3.600.000 para recolhimento de ICMS/ISS pelo DAS — acima desse valor, o imposto estadual/municipal deve ser recolhido separadamente, mesmo com a empresa no Simples.
 </p>
 )}
 </div>
 </div>
 )}
 {/* Aviso preventivo de sublimite estadual mesmo quando abaixo do limite nacional */}
 {resultado.alertaSimples && resultado.alertaSimples.tipo === 'ok' && resultado.fat > 3600000 && (
 <div className="flex items-start gap-3 rounded-xl p-4 text-sm border bg-amber-50 border-amber-200 text-amber-800">
 <AlertTriangle size={16} className="mt-0.5 shrink-0" />
 <div className="text-sm font-medium">
 <p className="font-bold">⚠️ Sublimite estadual atingido (ICMS/ISS)</p>
 <p className="opacity-90 mt-1">Faturamento acima de R$ 3.600.000. Em vários estados, o ICMS/ISS sai do DAS e deve ser recolhido separadamente. Verifique a legislação do estado de atuação.</p>
 </div>
 </div>
 )}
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
 <div className="lg:col-span-12 mt-12 leading-none">
 <AnimatePresence mode="wait">
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="space-y-12 w-full leading-none"
 >
 {/* DESTAQUE PRINCIPAL - VENCEDOR */}
 <div className="bg-slate-50 border-2 border-slate-200 rounded-[60px] p-12 md:p-20 shadow-xl relative overflow-hidden text-slate-800 leading-none">
 <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-blue-100/50 rounded-full blur-[120px] -mr-80 -mt-80 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-blue-600">Regime Recomendado</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {resultado.vencedor}
 </h2>
 <div className="flex flex-wrap items-center gap-6 mt-8">
 <div className="px-8 py-4 bg-white rounded-xl border border-slate-200 shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-400 mb-1 leading-none text-center">Economia Estimada</p>
 <p className="text-3xl font-bold text-blue-600 text-center">{formatCurrency(resultado.economia)}</p>
 </div>
 <div className="flex flex-col gap-2">
 <span className="px-4 py-2 bg-white text-slate-500 text-[10px] font-bold rounded-full border border-slate-200 flex items-center gap-2 shadow-sm transition-all group">
 <span className="material-symbols-outlined text-sm text-blue-600">verified</span>
 Eficiência Máxima Identificada
 </span>
 <span className="text-[10px] font-bold text-slate-400 italic pl-2 Normal-case">Análise baseada no faturamento de {receitaBruta}</span>
 </div>
 </div>
 </div>
 </div>

 {/* MEMÓRIA TÉCNICA LATERAL */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">analytics</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Parâmetros de Análise</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">Perfil</span>
 <span className="text-sm font-bold text-slate-900">{resultado.perfil}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">Trib. Venda</span>
 <span className="text-sm font-bold text-slate-900">{resultado.tributoVenda}</span>
 </div>
 <div className="pt-6">
 <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic Normal-case">
 Simulação baseada nas leis complementares e RICMS vigentes para 2026.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 </div>
 </div>

 {/* GRID COMPARATIVO DETALHADO */}
 <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">

 {/* CARD: SIMPLES NACIONAL */}
 <div className={`bg-white rounded-[2rem] p-8 md:p-10 transition-all ${cardBorder('simples')}`}>
 <div className="flex items-center justify-between mb-8 leading-none">
 <div className={`size-12 rounded-xl flex items-center justify-center ${isMelhor('simples') ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
 {isMelhor('simples') ? <Trophy size={24} /> : <span className="material-symbols-outlined font-bold">account_balance_wallet</span>}
 </div>
 <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">Simples <Tooltip text="Anexo I a V LC 123/2006" /></span>
 </div>

 {!resultado.simples.elegivel ? (
 <div className="py-12 text-center text-rose-500">
 <AlertTriangle className="mx-auto mb-4 opacity-50" size={32} />
 <p className="text-xs font-bold ">Incompatível</p>
 <p className="text-[10px] mt-2 opacity-80">Receita Ultrapassa Limite</p>
 </div>
 ) : (
 <>
 <div className="mt-8 mb-8 pb-8 border-b border-slate-100">
 <p className="text-[10px] font-bold text-slate-400 mb-2 leading-none">Custo Total (Anual)</p>
 <p className={`text-4xl font-bold ${isMelhor('simples') ? 'text-blue-600' : 'text-slate-800'}`}>
 {formatCurrency(resultado.simples.total)}
 </p>
 <p className="text-xs text-slate-500 mt-2">Equivale a <b>{formatPct(resultado.simples.total / resultado.fat)}</b> sobre a receita</p>
 </div>

 <div className="space-y-1">
 <BRow label={`DAS anual`} value={resultado.simples.das} tip={GLOSSARIO['DAS']} />
 {resultado.dasResult.anexo === 'anexo4' && (
 <span className="text-slate-500 flex items-center gap-0.5 mt-2">INSS Patronal <Tooltip text={GLOSSARIO['INSS Patronal']} /></span>
 )}
 {(resultado.dasResult.anexo === 'anexo4' && resultado.simples.inssPatronal > 0) && (
 <>
 <BRow label="CPP (20%)" value={resultado.folha * 0.20} />
 <BRow label="RAT / SAT" value={resultado.folha * 0.02} tip={GLOSSARIO['RAT']} />
 <BRow label="Terceiros" value={resultado.folha * 0.058} tip="Sistema S" />
 </>
 )}
 </div>

 {/* Breakdown Accordion */}
 <div className="mt-6 pt-4 border-t border-slate-100">
 <button
 type="button"
 onClick={() => setExpandedSimples(!expandedSimples)}
 className="flex items-center justify-between w-full text-xs font-bold text-slate-500 hover:text-slate-800:text-slate-300 transition-colors "
 >
 <span>Memória de Cálculo</span>
 {expandedSimples ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
 </button>

 <AnimatePresence>
 {expandedSimples && (
 <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
 <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 bg-slate-50 p-4 rounded-xl">
 <BRow label="Alíquota Nominal" value={formatPct(resultado.dasResult.aliquotaNominal)} />
 <BRow label="Deduzir (PD)" value={resultado.dasResult.deducao} />
 <BRow label="Alíquota Efetiva" value={formatPct(resultado.dasResult.aliquotaEfetiva)} color="text-blue-600 font-bold" tip="[(RBT12 x Alíquota Nominal) - Deduzir] / RBT12" />
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 </>
 )}
 </div>

 {/* CARD: LUCRO PRESUMIDO */}
 <div className={`bg-white rounded-[2rem] p-8 md:p-10 transition-all ${cardBorder('presumido')}`}>
 <div className="flex items-center justify-between mb-8 leading-none">
 <div className={`size-12 rounded-xl flex items-center justify-center ${isMelhor('presumido') ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
 {isMelhor('presumido') ? <Trophy size={24} /> : <span className="material-symbols-outlined font-bold">receipt_long</span>}
 </div>
 <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">Presumido <Tooltip text="IRPJ/CSLL por presunção" /></span>
 </div>

 <div className="mt-8 mb-8 pb-8 border-b border-slate-100">
 <p className="text-[10px] font-bold text-slate-400 mb-2 leading-none">Custo Total (Anual)</p>
 <p className={`text-4xl font-bold ${isMelhor('presumido') ? 'text-blue-600' : 'text-slate-800'}`}>
 {formatCurrency(resultado.presumido.total)}
 </p>
 <p className="text-xs text-slate-500 mt-2">Equivale a <b>{formatPct(resultado.presumido.total / resultado.fat)}</b> sobre a receita</p>
 </div>

 <div className="space-y-1">
 <BRow label="IRPJ + CSLL" value={resultado.presumido.irpj + resultado.presumido.csll} tip="Impostos sobre lucro (presumido)" />
 <BRow label="PIS / COFINS" value={resultado.presumido.piscofins} tip="3% COFINS, 0.65% PIS" />
 <BRow label={resultado.tributoVenda} value={resultado.presumido.icmsiss} tip={resultado.tributoVenda.includes('ICMS') ? 'Imposto Estadual' : 'Imposto Municipal'} />
 <BRow label={`INSS Patronal (20% + RAT ${((resultado.inssPatronalPresumidoObj?.ratPct ?? 0.02) * 100).toFixed(2).replace('.', ',')}% + S.S)`} value={resultado.presumido.inssPatronal} tip={GLOSSARIO['INSS Patronal']} />
 </div>

 {/* Breakdown Accordion */}
 <div className="mt-6 pt-4 border-t border-slate-100">
 <button
 type="button"
 onClick={() => setExpandedPresumido(!expandedPresumido)}
 className="flex items-center justify-between w-full text-xs font-bold text-slate-500 hover:text-slate-800:text-slate-300 transition-colors "
 >
 <span>Memória de Cálculo</span>
 {expandedPresumido ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
 </button>

 <AnimatePresence>
 {expandedPresumido && (
 <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
 <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 bg-slate-50 p-4 rounded-xl">
 <BRow label="IRPJ Base (15%)" value={resultado.presResultIrpjCsll.irpjBase} />
 <BRow label="IRPJ Adicional (10%)" value={resultado.presResultIrpjCsll.irpjAdicional} tip="Sobre o que passar de 240k/ano" />
 <BRow label="CSLL (9%)" value={resultado.presumido.csll} />
 <BRow label="PIS (0.65%)" value={resultado.presResultPisCofins.pis} />
 <BRow label="COFINS (3.0%)" value={resultado.presResultPisCofins.cofins} />
 <div className="pt-2 mt-2 border-t border-slate-200">
 <BRow label="INSS (20%)" value={resultado.inssPatronalPresumidoObj.inssPatronal} />
 <BRow label="RAT — Risco Acidente" value={resultado.inssPatronalPresumidoObj.rat} tip={GLOSSARIO['RAT']} />
 <BRow label="Terceiros / Sistema S" value={resultado.inssPatronalPresumidoObj.sistemaS} tip={GLOSSARIO['Sistema S']} />
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 </div>

 {/* CARD: LUCRO REAL */}
 <div className={`bg-white rounded-[2rem] p-8 md:p-10 transition-all ${cardBorder('real')}`}>
 <div className="flex items-center justify-between mb-8 leading-none">
 <div className={`size-12 rounded-xl flex items-center justify-center ${isMelhor('real') ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
 {isMelhor('real') ? <Trophy size={24} /> : <span className="material-symbols-outlined font-bold">query_stats</span>}
 </div>
 <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">Real <Tooltip text="IRPJ/CSLL s/ Lucro Líquido" /></span>
 </div>

 <div className="mt-8 mb-8 pb-8 border-b border-slate-100">
 <p className="text-[10px] font-bold text-slate-400 mb-2 leading-none">Custo Total (Anual)</p>
 <p className={`text-4xl font-bold ${isMelhor('real') ? 'text-blue-600' : 'text-slate-800'}`}>
 {formatCurrency(resultado.real.total)}
 </p>
 <p className="text-xs text-slate-500 mt-2">Equivale a <b>{formatPct(resultado.real.total / resultado.fat)}</b> sobre a receita</p>
 </div>

 <div className="space-y-1">
 <BRow label="IRPJ + CSLL" value={resultado.real.irpj + resultado.real.csll} tip={`Lucro tributável: ${formatCurrency(resultado.lucroTributavelReal)}${resultado.prejuizoCompensado > 0 ? ` (compensou ${formatCurrency(resultado.prejuizoCompensado)} de prejuízo)` : ''}`} />
 <BRow label="PIS / COFINS (não cumulativo)" value={resultado.real.piscofins} tip="1,65% PIS + 7,60% COFINS sobre receita, menos créditos sobre insumos" />
 <BRow label={resultado.tributoVenda} value={resultado.real.icmsiss} />
 <BRow label={`INSS Patronal (${(0.278 + (resultado.inssPatronalRealObj?.ratPct ?? 0.02) - 0.02).toFixed(3).replace('.', ',')}%)`} value={resultado.real.inssPatronal} />
 </div>

 {/* Breakdown Accordion */}
 <div className="mt-6 pt-4 border-t border-slate-100">
 <button
 type="button"
 onClick={() => setExpandedReal(!expandedReal)}
 className="flex items-center justify-between w-full text-xs font-bold text-slate-500 hover:text-slate-800:text-slate-300 transition-colors "
 >
 <span>Memória de Cálculo</span>
 {expandedReal ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
 </button>

 <AnimatePresence>
 {expandedReal && (
 <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
 <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 bg-slate-50 p-4 rounded-xl">
 <BRow label="Lucro Fiscal Bruto" value={resultado.lucroFiscal} color="text-emerald-600 font-bold" />
 {resultado.prejuizoCompensado > 0 && (
 <BRow label="(-) Prejuízo Compensado (30% limite)" value={resultado.prejuizoCompensado} color="text-rose-500" />
 )}
 <BRow label="Lucro Tributável" value={resultado.lucroTributavelReal} color="text-blue-600 font-bold" />
 <div className="pt-2 mt-2 border-t border-slate-200">
 <BRow label="IRPJ Base (15%)" value={resultado.irpjRealBase} />
 <BRow label={`IRPJ Adicional (10%) — ${resultado.regimeApuracao === 'trimestral' ? 'trimestral' : 'anual'}`} value={resultado.irpjRealAdicional} tip={resultado.regimeApuracao === 'trimestral' ? 'Threshold R$60k/trimestre' : 'Threshold R$240k/ano'} />
 <BRow label="CSLL (9%)" value={resultado.real.csll} />
 </div>
 <div className="pt-2 mt-2 border-t border-slate-200">
 <BRow label="PIS 1,65% + COFINS 7,60% (débitos)" value={resultado.realResultPisCofins.totalBruto} />
 <BRow label="(-) Créditos PIS/COFINS" value={resultado.realResultPisCofins.totalCreditos} color="text-rose-500" />
 <BRow label="PIS/COFINS Líquido" value={resultado.realResultPisCofins.totalLiquido} color="text-blue-600 font-bold" />
 </div>
 <div className="pt-2 mt-2 border-t border-slate-200">
 <BRow label="INSS CPP (20%)" value={resultado.inssPatronalRealObj?.inssPatronal ?? 0} />
 <BRow label={`RAT Ajustado (${((resultado.inssPatronalRealObj?.ratPct ?? 0.02) * 100).toFixed(2).replace('.', ',')}% × FAP)`} value={resultado.inssPatronalRealObj?.rat ?? 0} tip={GLOSSARIO['RAT']} />
 <BRow label="Terceiros / Sistema S (5,8%)" value={resultado.inssPatronalRealObj?.sistemaS ?? 0} tip={GLOSSARIO['Sistema S']} />
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 </div>
 </div>

 {/* ESTIMATIVA DE DIVIDENDOS LÍQUIDOS — LEI 15.270/2025 */}
 {(resultado.dividendosP.total > 0 || resultado.dividendosR.total > 0) && (
 <div className="mt-8 space-y-8">
 <div className="p-8 bg-emerald-50 border border-emerald-200 rounded-[2.5rem] shadow-sm">
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
 <div className="flex items-center gap-3">
 <div className="size-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white">
 <span className="material-symbols-outlined">payments</span>
 </div>
 <div>
 <h4 className="text-[11px] font-bold text-emerald-900 leading-none">Dividendos Líquidos Estimados</h4>
 <p className="text-[10px] text-emerald-600 mt-1 font-bold">Projeção de disponibilidade financeira para o sócio</p>
 </div>
 </div>
 <div className="px-4 py-2 bg-white/50 border border-emerald-200 rounded-full flex items-center gap-2">
 <span className="material-symbols-outlined text-emerald-600 text-[18px]">verified_user</span>
 <span className="text-[9px] font-bold text-emerald-800 ">Lei 15.270/2025 Aplicada</span>
 </div>
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
 {/* CARD PRESUMIDO */}
 {resultado.dividendosP.total > 0 && (
 <div className="bg-white rounded-xl p-6 border border-emerald-100 shadow-sm space-y-6">
 <div className="flex items-center justify-between border-b border-slate-50 pb-4">
 <span className="text-[10px] font-bold text-slate-400 ">Lucro Presumido</span>
 <span className="px-2 py-1 bg-emerald-50 text-emerald-600 text-[9px] font-bold rounded-lg">DISPONÍVEL</span>
 </div>
 
 <div className="grid grid-cols-2 gap-4">
 <div className="space-y-1">
 <p className="text-[9px] font-bold text-slate-400 ">Isento (Até 600k)</p>
 <p className="text-sm font-bold text-slate-800">{formatCurrency(resultado.dividendosP.isento)}</p>
 </div>
 <div className="space-y-1 text-right">
 <p className="text-[9px] font-bold text-slate-400 ">Tributável</p>
 <p className={`text-sm font-bold ${resultado.dividendosP.tributavel > 0 ? 'text-rose-500' : 'text-slate-800'}`}>
 {formatCurrency(resultado.dividendosP.tributavel)}
 </p>
 </div>
 {resultado.dividendosP.irrf > 0 && (
 <div className="col-span-2 p-3 bg-rose-50 rounded-xl border border-rose-100 flex justify-between items-center mt-2">
 <span className="text-[10px] font-bold text-rose-700 ">IRRF s/ Excesso (10%)</span>
 <span className="text-sm font-bold text-rose-700">− {formatCurrency(resultado.dividendosP.irrf)}</span>
 </div>
 )}
 </div>

 <div className="pt-6 border-t border-slate-100">
 <p className="text-[9px] font-bold text-slate-400 mb-1">Valor Líquido no Bolso</p>
 <p className="text-3xl font-bold text-emerald-600 ">{formatCurrency(resultado.dividendosP.liquido)}</p>
 </div>
 </div>
 )}

 {/* CARD REAL */}
 {resultado.dividendosR.total > 0 && (
 <div className="bg-white rounded-xl p-6 border border-emerald-100 shadow-sm space-y-6">
 <div className="flex items-center justify-between border-b border-slate-50 pb-4">
 <span className="text-[10px] font-bold text-slate-400 ">Lucro Real</span>
 <span className="px-2 py-1 bg-blue-50 text-blue-600 text-[9px] font-bold rounded-lg">DISPONÍVEL</span>
 </div>
 
 <div className="grid grid-cols-2 gap-4">
 <div className="space-y-1">
 <p className="text-[9px] font-bold text-slate-400 ">Isento (Até 600k)</p>
 <p className="text-sm font-bold text-slate-800">{formatCurrency(resultado.dividendosR.isento)}</p>
 </div>
 <div className="space-y-1 text-right">
 <p className="text-[9px] font-bold text-slate-400 ">Tributável</p>
 <p className={`text-sm font-bold ${resultado.dividendosR.tributavel > 0 ? 'text-rose-500' : 'text-slate-800'}`}>
 {formatCurrency(resultado.dividendosR.tributavel)}
 </p>
 </div>
 {resultado.dividendosR.irrf > 0 && (
 <div className="col-span-2 p-3 bg-rose-50 rounded-xl border border-rose-100 flex justify-between items-center mt-2">
 <span className="text-[10px] font-bold text-rose-700 ">IRRF s/ Excesso (10%)</span>
 <span className="text-sm font-bold text-rose-700">− {formatCurrency(resultado.dividendosR.irrf)}</span>
 </div>
 )}
 </div>

 <div className="pt-6 border-t border-slate-100">
 <p className="text-[9px] font-bold text-slate-400 mb-1">Valor Líquido no Bolso</p>
 <p className="text-3xl font-bold text-emerald-600 ">{formatCurrency(resultado.dividendosR.liquido)}</p>
 </div>
 </div>
 )}
 </div>

 <div className="mt-8 p-4 bg-white/60 rounded-xl flex gap-4 text-emerald-900 border border-emerald-200/50">
 <AlertTriangle size={18} className="shrink-0 mt-0.5 text-emerald-600" />
 <p className="text-[10px] font-medium leading-relaxed italic Normal-case">
 <b>Regra 2026:</b> A isenção de IRPF para o sócio está limitada a R$ 50.000 mensais (R$ 600.000 anuais). Sobre o lucro que exceder este teto, incide retenção de 10% de IRRF, tornando a distribuição parcialmente tributável conforme a Lei 15.270/2025.
 </p>
 </div>
 </div>

 {/* SIMULADOR DE LUCROS ACUMULADOS (SALDO HISTÓRICO) */}
 <div className="p-8 bg-white border border-slate-200 rounded-[2.5rem] shadow-sm relative overflow-hidden group">
 <div className="absolute top-0 right-0 w-64 h-64 bg-blue-50 rounded-full blur-3xl -mr-32 -mt-32 transition-all group-hover:bg-blue-100/50" />
 
 <div className="relative z-10 flex flex-col xl:flex-row gap-10 items-center">
 <div className="flex-1 space-y-4">
 <div className="flex items-center gap-3">
 <div className="size-8 bg-blue-100 rounded-lg flex items-center justify-center">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">history_edu</span>
 </div>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.3em]">Distribuição de Saldo Acumulado (Estoque)</h4>
 </div>
 <p className="text-xs text-slate-500 normal-case leading-relaxed max-w-xl">
 Simule a distribuição de lucros de anos anteriores. De acordo com a Lei 15.270/2025 (já em vigor), distribuições desse saldo que excederem o teto anual de R$ 600.000 estão sujeitas à retenção de 10% de IRRF.
 </p>
 
 <div className="flex flex-col sm:flex-row gap-4 pt-2">
 <div className="flex-1 space-y-2">
 <label className="text-[10px] font-bold text-slate-400 leading-none">Valor do Lucro Acumulado para Distribuição</label>
 <div className="relative">
 <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">R$</span>
 <input
 type="text"
 value={lucroAcumuladoSim}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setLucroAcumuladoSim)}
 className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-6 py-4 text-xl font-bold text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-slate-300"
 placeholder="0,00"
 />
 </div>
 </div>
 </div>
 </div>

 <div className="w-full xl:w-80 space-y-4">
 {parseCurrency(lucroAcumuladoSim) > 0 ? (
 <div className="space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500">
 <div className="p-4 bg-rose-50 border border-rose-100 rounded-xl">
 <p className="text-[9px] font-bold text-rose-600 mb-1 leading-none text-center">Imposto Estimado (IRRF 10%)</p>
 <p className="text-2xl font-bold text-rose-600 text-center">
 {formatCurrency(Math.max(0, parseCurrency(lucroAcumuladoSim) - 600000) * 0.10)}
 </p>
 </div>
 <p className="text-[9px] text-slate-400 text-center font-bold px-4 Normal-case italic">
 * Valor calculado sobre o excedente da isenção anual de R$ 600.000,00.
 </p>
 </div>
 ) : (
 <div className="h-28 flex items-center justify-center border-2 border-dashed border-slate-100 rounded-xl">
 <p className="text-[10px] font-bold text-slate-300 text-center px-8">Informe um valor para simular a tributação</p>
 </div>
 )}
 </div>
 </div>
 </div>
 </div>
 )}


 {/* GRAPH & GROWTH SIMULATION CAROUSEL */}
 <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-stretch pt-12">
 <div className="bg-white border border-slate-200 rounded-[2rem] p-8 shadow-sm flex flex-col justify-between overflow-hidden">
 <div className="mb-4">
 <h3 className="heading-4 flex items-center gap-2">Representação Gráfica</h3>
 <p className="text-xs text-slate-500 mt-2 lowercase normal-case">Comparativo da carga tributária anual total por regime, focado em ilustrar a diferença final entre os três regimes no cenário estático.</p>
 </div>
 <div className="mt-auto pointer-events-none">
 <ComparativeBarChart results={{
 simples: {
 das: resultado.simples.das,
 inssPatronal: resultado.simples.inssPatronal,
 total: resultado.simples.elegivel ? resultado.simples.total : Infinity
 },
 presumido: {
 irpj: resultado.presResultIrpjCsll.irpjTotal,
 csll: resultado.presumido.csll,
 piscofins: resultado.presumido.piscofins,
 icmsiss: resultado.presumido.icmsiss,
 inssPatronal: resultado.presumido.inssPatronal,
 total: resultado.presumido.total
 },
 real: {
 irpj: resultado.real.irpj,
 csll: resultado.real.csll,
 piscofins: resultado.real.piscofins,
 icmsiss: resultado.real.icmsiss,
 inssPatronal: resultado.real.inssPatronal,
 total: resultado.real.total
 },
 vencedor: resultado.vencedor
 }} />
 </div>
 </div>

 {/* GROWTH SIMULATION */}
 <div className="bg-white border border-slate-200 rounded-[2rem] p-8 shadow-sm">
 <div className="flex justify-between items-center mb-6">
 <h3 className="heading-4 line-clamp-1">Simulação de Crescimento</h3>
 <div className="px-3 py-1 bg-blue-50 text-blue-600 rounded-lg text-[10px] font-bold ">+ {crescimento}% ANO</div>
 </div>
 <p className="text-xs text-slate-500 mb-8 lowercase normal-case">Arraste para estimar como um aumento na receita bruta altera seu enquadramento nos próximos 12 meses.</p>

 <div className="space-y-6">
 <input
 type="range"
 min="0"
 max="100"
 step="10"
 value={crescimento}
 onChange={(e) => setCrescimento(Number(e.target.value))}
 className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
 />
 <div className="flex justify-between text-[10px] font-bold text-slate-400">
 <span>Cenário Atual</span>
 <span>Dobra (100%)</span>
 </div>

 <div className="mt-8 pt-8 border-t border-slate-100 space-y-4">
 <BRow label="Faturamento Projetado" value={resultado.fat * (1 + (crescimento / 100))} bold color="text-slate-800" tip="O simulador de crescimento afeta o teto do Simples Nacional." />

 {(resultado.fat * (1 + (crescimento / 100)) > 4800000) && (
 <div className="mt-4 p-4 rounded-xl bg-orange-50 border border-orange-200 flex gap-3 text-orange-800">
 <AlertTriangle size={16} className="mt-0.5 shrink-0" />
 <div className="text-sm font-medium">
 <p className="font-bold">Atenção ao Teto!</p>
 <p className="opacity-90 normal-case mt-1 text-xs">Com esse crescimento você perde a condição de empresa elegível para o Simples Nacional (limite 4.8M).</p>
 </div>
 </div>
 )}
 {(resultado.fat * (1 + (crescimento / 100)) <= 4800000 && crescimento > 0) && (
 <div className="mt-4 p-4 rounded-xl bg-blue-50 border border-blue-200 flex gap-3 text-blue-800">
 <Info size={16} className="mt-0.5 shrink-0" />
 <div className="text-sm font-medium">
 <p className="font-bold">Dentro do Teto</p>
 <p className="opacity-90 normal-case mt-1 text-xs">Ao aumentar a receita, a Alíquota Efetiva do Simples tende a ser recalculada na próxima faixa progressiva. Verifique o Simulador Mensal.</p>
 </div>
 </div>
 )}
 </div>
 </div>
 </div>
 </div>

 {/* PARECER TÉCNICO */}
 <div className="bg-white border border-slate-200 p-8 rounded-xl flex gap-6 shadow-sm transition-all group">
 <span className="material-symbols-outlined text-blue-600 size-8">clinical_notes</span>
 <div className="space-y-1">
 <p className="text-xs font-bold text-slate-900 leading-none">Considerações Estratégicas</p>
 <p className="text-sm font-medium text-slate-600 leading-relaxed italic Normal-case">
 A recomendação ao {resultado.vencedor} baseia-se na projeção de receita e despesas informada. Oscilações superiores a 15% nas margens ou na folha exigem revisão imediata do planejamento.
 </p>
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
 Simule o Planejamento Tributário<br />Compara Simples, Presumido e Real
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Lucro Presumido
// ===========================================================
export function LucroPresumidoCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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

 const [faturamentoMes1, setFaturamentoMes1] = useState<string>(initialData?.faturamentoMes1 ?? '');
 const [faturamentoMes2, setFaturamentoMes2] = useState<string>(initialData?.faturamentoMes2 ?? '');
 const [faturamentoMes3, setFaturamentoMes3] = useState<string>(initialData?.faturamentoMes3 ?? '');
 const [atividade, setAtividade] = useState<string>(initialData?.atividade ?? 'comercio');
 const [outrasReceitas, setOutrasReceitas] = useState<string>(initialData?.outrasReceitas ?? '');
 const [resultado, setResultado] = useState<any>(null);

 const ATIVIDADES_LP: Record<string, { label: string; irpj: number; csll: number }> = {
 comercio: { label: 'Comércio (8%/12%)', irpj: 0.08, csll: 0.12 },
 industria: { label: 'Indústria (8%/12%)', irpj: 0.08, csll: 0.12 },
 transporteCargas: { label: 'Transporte de Cargas (8%/12%)', irpj: 0.08, csll: 0.12 },
 hospitalares: { label: 'Serv. Hospitalares / Constr. Civil c/ material (8%/12%)', irpj: 0.08, csll: 0.12 },
 transportePassageiros: { label: 'Transporte de Passageiros (16%/12%)', irpj: 0.16, csll: 0.12 },
 servicosGeral: { label: 'Serviços em Geral (32%/32%)', irpj: 0.32, csll: 0.32 },
 intermediacao: { label: 'Intermediação de Negócios (32%/32%)', irpj: 0.32, csll: 0.32 },
 profissoesReg: { label: 'Profissões Regulamentadas (32%/32%)', irpj: 0.32, csll: 0.32 },
 };

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!faturamentoMes1 && !faturamentoMes2 && !faturamentoMes3) {
 setResultado(null);
 return;
 }
 const mes1 = parseCurrency(faturamentoMes1);
 const mes2 = parseCurrency(faturamentoMes2);
 const mes3 = parseCurrency(faturamentoMes3);
 const outras = parseCurrency(outrasReceitas);

 const faturamentoTotal = mes1 + mes2 + mes3;

 const atividadeInfo = ATIVIDADES_LP[atividade] || ATIVIDADES_LP['comercio'];
 let presuncaoIrpj = atividadeInfo.irpj;
 let presuncaoCsll = atividadeInfo.csll;

 const baseIrpj = (faturamentoTotal * presuncaoIrpj) + outras;
 const baseCsll = (faturamentoTotal * presuncaoCsll) + outras;

 const pis = faturamentoTotal * 0.0065;
 const cofins = faturamentoTotal * 0.03;
 const csll = baseCsll * 0.09;
 const irpjNormal = baseIrpj * 0.15;
 const irpjAdicional = baseIrpj > 60000 ? (baseIrpj - 60000) * 0.10 : 0;
 const irpjTotal = irpjNormal + irpjAdicional;

 const totalImpostos = pis + cofins + csll + irpjTotal;
 const cargaEfetiva = faturamentoTotal > 0 ? (totalImpostos / faturamentoTotal) * 100 : 0;

 setResultado({
 mes1, mes2, mes3, outras,
 faturamentoTotal,
 baseIrpj,
 baseCsll,
 pis,
 cofins,
 csll,
 irpjNormal,
 irpjAdicional,
 irpjTotal,
 totalImpostos,
 cargaEfetiva,
 presuncaoIrpj: presuncaoIrpj * 100,
 presuncaoCsll: presuncaoCsll * 100
 });
 setIsSaved(false);
 };

 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'Lucro Presumido',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'LP-' + new Date().getFullYear(),
 summary: {
 proventos: 0,
 descontos: resultado.totalImpostos,
 saldo: resultado.faturamentoTotal - resultado.totalImpostos,
 },
 items: [],
 summaryCards: [
 {
 title: 'Total de Impostos',
 value: resultado.totalImpostos,
 subtitle: 'Trimestre consolidado',
 colorType: 'orange',
 icon: 'account_balance',
 },
 {
 title: 'Carga Efetiva',
 value: resultado.cargaEfetiva,
 subtitle: 'Sobre o faturamento bruto',
 colorType: 'blue',
 icon: 'trending_up',
 },
 {
 title: 'Faturamento Total',
 value: resultado.faturamentoTotal,
 subtitle: 'Base para PIS/COFINS',
 colorType: 'neutral',
 icon: 'receipt_long',
 },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Tributo', 'Base de Cálculo', 'Alíquota', 'Valor'],
 tableRows: [
 ['PIS', formatCurrency(resultado.faturamentoTotal), '0.65%', formatCurrency(resultado.pis)],
 ['COFINS', formatCurrency(resultado.faturamentoTotal), '3.00%', formatCurrency(resultado.cofins)],
 [`CSLL (${resultado.presuncaoCsll}% pres.)`, formatCurrency(resultado.baseCsll), '9.00%', formatCurrency(resultado.csll)],
 [`IRPJ Normal (${resultado.presuncaoIrpj}% pres.)`, formatCurrency(resultado.baseIrpj), '15.00%', formatCurrency(resultado.irpjNormal)],
 ['IRPJ Adicional (Excesso R$ 60k)', formatCurrency(Math.max(0, resultado.baseIrpj - 60000)), '10.00%', formatCurrency(resultado.irpjAdicional)],
 ['TOTAL CONSOLIDADO', '-', '-', formatCurrency(resultado.totalImpostos)],
 ],
 notes: 'O Lucro Presumido é uma forma de tributação simplificada para determinação da base de cálculo do IRPJ e da CSLL, utilizando percentuais fixos sobre a receita bruta conforme a atividade.'
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Lucro Presumido',
 module: 'fiscal',
 value: resultado.totalImpostos,
 action: 'Simulação Salva',
 calculatorId: 'lucro-presumido',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpjEmpresa, faturamentoMes1, faturamentoMes2, faturamentoMes3, atividade, outrasReceitas }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'Lucro Presumido',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'LP-' + new Date().getFullYear(),

 summary: {
 proventos: 0,
 descontos: resultado.totalImpostos,
 saldo: resultado.faturamentoTotal - resultado.totalImpostos,
 },
 items: [],

 summaryCards: [
 {
 title: 'Total de Impostos',
 value: resultado.totalImpostos,
 subtitle: 'Trimestre consolidado',
 colorType: 'orange',
 icon: 'account_balance',
 },
 {
 title: 'Carga Efetiva',
 value: resultado.cargaEfetiva,
 subtitle: 'Sobre o faturamento bruto',
 colorType: 'blue',
 icon: 'trending_up',
 },
 {
 title: 'Faturamento Total',
 value: resultado.faturamentoTotal,
 subtitle: 'Base para PIS/COFINS',
 colorType: 'neutral',
 icon: 'receipt_long',
 },
 ],

 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Tributo', 'Base de Cálculo', 'Alíquota', 'Valor'],
 tableRows: [
 ['PIS', formatCurrency(resultado.faturamentoTotal), '0.65%', formatCurrency(resultado.pis)],
 ['COFINS', formatCurrency(resultado.faturamentoTotal), '3.00%', formatCurrency(resultado.cofins)],
 [`CSLL (${resultado.presuncaoCsll}% pres.)`, formatCurrency(resultado.baseCsll), '9.00%', formatCurrency(resultado.csll)],
 [`IRPJ Normal (${resultado.presuncaoIrpj}% pres.)`, formatCurrency(resultado.baseIrpj), '15.00%', formatCurrency(resultado.irpjNormal)],
 ['IRPJ Adicional (Excesso R$ 60k)', formatCurrency(Math.max(0, resultado.baseIrpj - 60000)), '10.00%', formatCurrency(resultado.irpjAdicional)],
 ['TOTAL CONSOLIDADO', '-', '-', formatCurrency(resultado.totalImpostos)],
 ],

 notes: 'O Lucro Presumido é uma forma de tributação simplificada para determinação da base de cálculo do IRPJ e da CSLL, utilizando percentuais fixos sobre a receita bruta conforme a atividade.'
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
 <h1 className="heading-2">Lucro Presumido</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Apuração Trimestral Consolidada</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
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
 value={cnpjEmpresa}
 onChange={(e) => setCnpjEmpresa(maskCNPJ(e.target.value))}
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Atividade</label>
 <div className="relative">
 <select
 value={atividade}
 onChange={(e) => setAtividade(e.target.value)}
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all appearance-none cursor-pointer"
 >
 {Object.entries(ATIVIDADES_LP).map(([key, { label }]) => (
 <option key={key} value={key}>{label}</option>
 ))}
 </select>
 <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">expand_more</span>
 </div>
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: FATURAMENTO MENSAL */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Faturamento do Trimestre</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">1º Mês do Período</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={faturamentoMes1}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFaturamentoMes1)}
 placeholder="R$ 0,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">2º Mês do Período</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={faturamentoMes2}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFaturamentoMes2)}
 placeholder="R$ 0,00"
 required
 />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">3º Mês do Período</label>
 <input
 type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400:text-slate-600"
 value={faturamentoMes3}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setFaturamentoMes3)}
 placeholder="R$ 0,00"
 required
 />
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: OUTRAS RECEITAS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Ganhos / Outras Receitas</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Receitas Adicionais no Trimestre</label>
 <input
 type="text"
 className="w-full bg-white border-2 border-slate-100 rounded-xl px-5 py-4 text-sm font-bold text-slate-700 outline-none focus:border-blue-500 transition-all"
 value={outrasReceitas}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setOutrasReceitas)}
 placeholder="R$ 0,00"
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

 <div className="lg:col-span-12 mt-12">
 <AnimatePresence mode="wait">
 {resultado && (
 <motion.div
 initial={{ opacity: 0, scale: 0.98, y: 30 }}
 animate={{ opacity: 1, scale: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.98, y: 30 }}
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-100/30 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">Tributos Federais Totais</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.totalImpostos)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 {resultado.cargaEfetiva.toFixed(2)}% Carga Efetiva
 </div>
 <div className="px-6 py-2 bg-blue-50 border border-blue-100 shadow-sm rounded-full text-[11px] font-bold text-blue-600">
 Consolidação Trimestral
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Faturamento Bruto</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.faturamentoTotal)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Base PIS/COFINS</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Base IRPJ</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.baseIrpj)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Presunção: {resultado.presuncaoIrpj}%</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-2">Base CSLL</p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.baseCsll)}</p>
 <p className="text-[9px] text-slate-400 mt-2 font-bold italic Normal-case">Presunção: {resultado.presuncaoCsll}%</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-blue-600">visibility</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">IRPJ Total</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.irpjTotal)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">CSLL Devida</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.csll)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">PIS (0.65%)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.pis)}</span>
 </div>
 <div className="flex justify-between items-center border-b border-slate-100 pb-3 group">
 <span className="text-[10px] font-bold text-slate-500 ">COFINS (3.00%)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.cofins)}</span>
 </div>
 <div className="pt-6">
 <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic Normal-case">
 IRPJ e CSLL no Lucro Presumido são apurados por períodos trimestrais (Mar, Jun, Set, Dez).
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
 <span className="material-symbols-outlined text-7xl text-blue-600">calculate</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Simule o Lucro Presumido<br />(PIS, COFINS, CSLL e IRPJ Consolidado)
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Lucro Real Trimestral
// ===========================================================
export function LucroRealTrimestralCalculator({ onNavigate, officeData, logSimulation, initialData }: { onNavigate: (page: Page, data?: ReportData) => void; officeData: any; logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void; initialData?: Record<string, any> }) {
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

 const [segmento, setSegmento] = useState<'geral' | 'financeiro'>(initialData?.segmento ?? 'geral');
 const [receitaBruta, setReceitaBruta] = useState<string>(initialData?.receitaBruta ?? '');
 const [despesasDedutiveis, setDespesasDedutiveis] = useState<string>(initialData?.despesasDedutiveis ?? '');
 const [despesasCreditaveis, setDespesasCreditaveis] = useState<string>(initialData?.despesasCreditaveis ?? '');
 const [ajustesLalur, setAjustesLalur] = useState<string>(initialData?.ajustesLalur ?? '');
 const [ajustesLacs, setAjustesLacs] = useState<string>(initialData?.ajustesLacs ?? '');
 const [prejuizoFiscalAcumulado, setPrejuizoFiscalAcumulado] = useState<string>(initialData?.prejuizoFiscalAcumulado ?? '');
 const [baseNegativaCSLL, setBaseNegativaCSLL] = useState<string>(initialData?.baseNegativaCSLL ?? '');
 const [resultado, setResultado] = useState<any>(null);

 const calcular = (e: React.FormEvent) => {
 e.preventDefault();
 if (!receitaBruta) {
 setResultado(null);
 return;
 }
 const receita = parseCurrency(receitaBruta);
 const despesas = parseCurrency(despesasDedutiveis);
 const despesasCred = parseCurrency(despesasCreditaveis) || despesas;
 const ajustes = parseSignedCurrency(ajustesLalur);
 const ajustesLacsVal = ajustesLacs ? parseSignedCurrency(ajustesLacs) : ajustes;

 const lucroContabil = receita - despesas;

 // IRPJ → LALUR
 const lucroFiscalIrpj = lucroContabil + ajustes;
 const baseIrpjBruta = Math.max(lucroFiscalIrpj, 0);
 const prejuizoAcum = parseCurrency(prejuizoFiscalAcumulado);
 const compensacaoPrejuizo = Math.min(prejuizoAcum, baseIrpjBruta * 0.30);
 const baseIrpj = Math.max(baseIrpjBruta - compensacaoPrejuizo, 0);

 // CSLL → LACS (base pode diferir do IRPJ)
 const csllAliquota = segmento === 'financeiro' ? 0.15 : 0.09;
 const lucroFiscalCsll = lucroContabil + ajustesLacsVal;
 const baseCSLLBruta = Math.max(lucroFiscalCsll, 0);
 const baseNegAcum = parseCurrency(baseNegativaCSLL);
 const compensacaoBaseNeg = Math.min(baseNegAcum, baseCSLLBruta * 0.30);
 const baseCSLL = Math.max(baseCSLLBruta - compensacaoBaseNeg, 0);

 // PIS/COFINS não-cumulativo — créditos apenas sobre despesas creditáveis
 const pisBruto = receita * 0.0165;
 const cofinsBruto = receita * 0.076;
 const creditosPisCofins = despesasCred * 0.0925;
 const pis = Math.max(pisBruto - despesasCred * 0.0165, 0);
 const cofins = Math.max(cofinsBruto - despesasCred * 0.076, 0);

 // IRPJ sobre base compensada
 const irpjNormal = baseIrpj * 0.15;
 const irpjAdicional = baseIrpj > 60000 ? (baseIrpj - 60000) * 0.10 : 0;
 const irpj = irpjNormal + irpjAdicional;

 // CSLL sobre base compensada com alíquota por segmento
 const csll = baseCSLL * csllAliquota;

 const totalImpostos = pis + cofins + irpj + csll;
 const cargaEfetiva = receita > 0 ? (totalImpostos / receita) * 100 : 0;

 setResultado({
 receitaBruta: receita,
 despesasDedutiveis: despesas,
 despesasCreditaveis: despesasCred,
 ajustesLalur: ajustes,
 ajustesLacs: ajustesLacsVal,
 lucroContabil,
 lucroFiscalIrpj,
 lucroFiscalCsll,
 baseIrpjBruta,
 compensacaoPrejuizo,
 baseIrpj,
 baseCSLLBruta,
 compensacaoBaseNeg,
 baseCSLL,
 csllAliquota,
 pisBruto,
 cofinsBruto,
 creditosPisCofins,
 pis,
 cofins,
 irpj,
 irpjNormal,
 irpjAdicional,
 csll,
 totalImpostos,
 cargaEfetiva
 });
 setIsSaved(false);
 };

 const [isSaved, setIsSaved] = useState(false);

 const handleSave = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const detalhes: ReportData = {
 title: 'Lucro Real',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'LR-' + new Date().getFullYear(),
 summary: {
 proventos: 0,
 descontos: resultado.totalImpostos,
 saldo: resultado.receitaBruta - resultado.totalImpostos,
 },
 items: [],
 summaryCards: [
 {
 title: 'Total de Impostos',
 value: resultado.totalImpostos,
 subtitle: 'Trimestre consolidado',
 colorType: 'orange',
 icon: 'account_balance',
 },
 {
 title: 'Carga Efetiva',
 value: resultado.cargaEfetiva,
 subtitle: 'Sobre a receita bruta',
 formatType: 'percentual' as const,
 colorType: 'blue',
 icon: 'trending_up',
 },
 {
 title: 'Lucro Fiscal (IRPJ)',
 value: resultado.lucroFiscalIrpj,
 subtitle: 'Base bruta IRPJ (LALUR)',
 colorType: 'green',
 icon: 'payments',
 },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 tableHeaders: ['Descrição', 'Base de Cálculo', 'Alíquota', 'Valor'],
 tableRows: [
 ['Receita Bruta do Trimestre', '-', '-', formatCurrency(resultado.receitaBruta)],
 ['(-) Despesas Dedutíveis', '-', '-', formatCurrency(resultado.despesasDedutiveis)],
 ['(=) Lucro Contábil', '-', '-', formatCurrency(resultado.lucroContabil)],
 ['(+/-) Ajustes LALUR (IRPJ)', '-', '-', formatCurrency(resultado.ajustesLalur)],
 ['(=) Lucro Fiscal IRPJ (base bruta)', '-', '-', formatCurrency(resultado.baseIrpjBruta)],
 ...(resultado.compensacaoPrejuizo > 0 ? [['(-) Compensação Prejuízo Fiscal (30%)', '-', '-', formatCurrency(resultado.compensacaoPrejuizo)] as [string, string, string, string]] : []),
 ['(=) Base de Cálculo IRPJ', '-', '-', formatCurrency(resultado.baseIrpj)],
 ...(resultado.ajustesLacs !== resultado.ajustesLalur ? [['(+/-) Ajustes LACS (CSLL)', '-', '-', formatCurrency(resultado.ajustesLacs)] as [string, string, string, string]] : []),
 ...(resultado.compensacaoBaseNeg > 0 ? [['(-) Compensação Base Negativa CSLL (30%)', '-', '-', formatCurrency(resultado.compensacaoBaseNeg)] as [string, string, string, string]] : []),
 ['(=) Base de Cálculo CSLL', '-', '-', formatCurrency(resultado.baseCSLL)],
 ['PIS bruto (não-cumulativo)', formatCurrency(resultado.receitaBruta), '1.65%', formatCurrency(resultado.pisBruto)],
 ['COFINS bruto (não-cumulativo)', formatCurrency(resultado.receitaBruta), '7.60%', formatCurrency(resultado.cofinsBruto)],
 ['(-) Créditos PIS/COFINS (insumos específicos)', formatCurrency(resultado.despesasCreditaveis), '9.25%', formatCurrency(resultado.creditosPisCofins)],
 ['PIS líquido', '-', '-', formatCurrency(resultado.pis)],
 ['COFINS líquido', '-', '-', formatCurrency(resultado.cofins)],
 ['IRPJ Normal', formatCurrency(resultado.baseIrpj), '15.00%', formatCurrency(resultado.irpjNormal)],
 ['IRPJ Adicional (Base > 60k)', formatCurrency(Math.max(0, resultado.baseIrpj - 60000)), '10.00%', formatCurrency(resultado.irpjAdicional)],
 [`CSLL (${(resultado.csllAliquota * 100).toFixed(0)}%)`, formatCurrency(resultado.baseCSLL), `${(resultado.csllAliquota * 100).toFixed(2)}%`, formatCurrency(resultado.csll)],
 ['TOTAL DE IMPOSTOS DEVIDOS', '-', '-', formatCurrency(resultado.totalImpostos)],
 ],
 notes: 'Apuração Trimestral — Lucro Real. IRPJ apurado via LALUR (base efetiva); CSLL apurada via LACS (pode diferir). Créditos de PIS/COFINS restritos a insumos, energia, fretes e aluguéis (art. 3º das Leis 10.637/02 e 10.833/03). Compensações de prejuízo fiscal e base negativa de CSLL limitadas a 30% por período.'
 };

 logSimulation({
 client: nomeEmpresa || 'Simulação Avulsa',
 type: 'Lucro Real',
 module: 'fiscal',
 value: resultado.totalImpostos,
 action: 'Simulação Salva',
 calculatorId: 'lucro-real',
 detalhesCalculo: detalhes,
 inputData: { nomeEmpresa, cnpjEmpresa, segmento, receitaBruta, despesasDedutiveis, despesasCreditaveis, ajustesLalur, ajustesLacs, prejuizoFiscalAcumulado, baseNegativaCSLL }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => {
 if (!resultado) return;
 const od = (() => { try { return JSON.parse(localStorage.getItem('officeData') || '{}'); } catch { return {}; } })();

 const data: ReportData = {
 title: 'Lucro Real',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpjEmpresa || 'Não informado' },
 reference: 'LR-' + new Date().getFullYear(),

 summary: {
 proventos: 0,
 descontos: resultado.totalImpostos,
 saldo: resultado.receitaBruta - resultado.totalImpostos,
 },
 items: [],

 summaryCards: [
 {
 title: 'Total de Impostos',
 value: resultado.totalImpostos,
 subtitle: 'Trimestre consolidado',
 colorType: 'orange',
 icon: 'account_balance',
 },
 {
 title: 'Carga Efetiva',
 value: resultado.cargaEfetiva,
 subtitle: 'Sobre a receita bruta',
 formatType: 'percentual' as const,
 colorType: 'blue',
 icon: 'trending_up',
 },
 {
 title: 'Lucro Fiscal (IRPJ)',
 value: resultado.lucroFiscalIrpj,
 subtitle: 'Base bruta IRPJ (LALUR)',
 colorType: 'green',
 icon: 'payments',
 },
 ],

 tableTitle: 'MEMÓRIA DE CÁLCULO — LUCRO REAL TRIMESTRAL',
 tableHeaders: ['Descrição', 'Base de Cálculo', 'Alíquota', 'Valor'],
 tableRows: [
 ['Receita Bruta do Trimestre', '-', '-', formatCurrency(resultado.receitaBruta)],
 ['(-) Despesas Dedutíveis', '-', '-', formatCurrency(resultado.despesasDedutiveis)],
 ['(=) Lucro Contábil', '-', '-', formatCurrency(resultado.lucroContabil)],
 ['(+/-) Ajustes LALUR (IRPJ)', '-', '-', formatCurrency(resultado.ajustesLalur)],
 ['(=) Lucro Fiscal IRPJ (base bruta)', '-', '-', formatCurrency(resultado.baseIrpjBruta)],
 ...(resultado.compensacaoPrejuizo > 0 ? [['(-) Compensação Prejuízo Fiscal (30%)', '-', '-', formatCurrency(resultado.compensacaoPrejuizo)] as [string, string, string, string]] : []),
 ['(=) Base de Cálculo IRPJ', '-', '-', formatCurrency(resultado.baseIrpj)],
 ...(resultado.ajustesLacs !== resultado.ajustesLalur ? [['(+/-) Ajustes LACS (CSLL)', '-', '-', formatCurrency(resultado.ajustesLacs)] as [string, string, string, string]] : []),
 ...(resultado.compensacaoBaseNeg > 0 ? [['(-) Compensação Base Negativa CSLL (30%)', '-', '-', formatCurrency(resultado.compensacaoBaseNeg)] as [string, string, string, string]] : []),
 ['(=) Base de Cálculo CSLL', '-', '-', formatCurrency(resultado.baseCSLL)],
 ['PIS bruto (não-cumulativo)', formatCurrency(resultado.receitaBruta), '1.65%', formatCurrency(resultado.pisBruto)],
 ['COFINS bruto (não-cumulativo)', formatCurrency(resultado.receitaBruta), '7.60%', formatCurrency(resultado.cofinsBruto)],
 ['(-) Créditos PIS/COFINS (insumos específicos)', formatCurrency(resultado.despesasCreditaveis), '9.25%', formatCurrency(resultado.creditosPisCofins)],
 ['PIS líquido', '-', '-', formatCurrency(resultado.pis)],
 ['COFINS líquido', '-', '-', formatCurrency(resultado.cofins)],
 ['IRPJ Normal', formatCurrency(resultado.baseIrpj), '15.00%', formatCurrency(resultado.irpjNormal)],
 ['IRPJ Adicional (Base > 60k)', formatCurrency(Math.max(0, resultado.baseIrpj - 60000)), '10.00%', formatCurrency(resultado.irpjAdicional)],
 [`CSLL (${(resultado.csllAliquota * 100).toFixed(0)}%)`, formatCurrency(resultado.baseCSLL), `${(resultado.csllAliquota * 100).toFixed(2)}%`, formatCurrency(resultado.csll)],
 ['TOTAL DE IMPOSTOS DEVIDOS', '-', '-', formatCurrency(resultado.totalImpostos)],
 ],

 notes: 'Apuração Trimestral — Lucro Real. IRPJ apurado via LALUR (base efetiva); CSLL apurada via LACS (pode diferir). Créditos de PIS/COFINS restritos a insumos, energia, fretes e aluguéis (art. 3º das Leis 10.637/02 e 10.833/03). Compensações de prejuízo fiscal e base negativa de CSLL limitadas a 30% por período.'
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
 Lucro Real
 </h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">
 Fiscal & Tributário
 </span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">
 Apuração Trimestral por Lucro Efetivo
 </span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
 {/* COLUNA DO FORMULÁRIO */}
 <div className="lg:col-span-12">
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={calcular} className="p-6 md:p-8 space-y-10">
 {/* SEÇÃO 1: IDENTIFICAÇÃO FISCAL */}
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
 <label className="block text-xs font-medium">Segmento (alíquota CSLL)</label>
 <div className="flex gap-2">
 {([{ value: 'geral', label: 'Geral (9%)' }, { value: 'financeiro', label: 'Financeiro (15%)' }] as const).map(opt => (
 <button type="button" key={opt.value}
 onClick={() => setSegmento(opt.value)}
 className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${segmento === opt.value ? 'bg-green-600 text-white border-green-600' : 'bg-white text-slate-500 border-slate-200 hover:border-green-300'}`}
 >{opt.label}</button>
 ))}
 </div>
 </div>
 </div>
 </section>

 {/* SEÇÃO 2: VALORES OPERACIONAIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Receitas e Despesas do Trimestre</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2 group">
 <label className="block text-xs font-medium">Receita Bruta Total</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={receitaBruta}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setReceitaBruta)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2 group">
 <label className="block text-xs font-medium">Despesas Dedutíveis (IRPJ/CSLL)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={despesasDedutiveis}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDespesasDedutiveis)}
 placeholder="Ex: 1.500,00"
 required
 />
 </div>
 <div className="space-y-2 group">
 <label className="block text-xs font-medium">Despesas com Crédito PIS/COFINS</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={despesasCreditaveis}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setDespesasCreditaveis)}
 placeholder="Ex: 800,00"
 />
 <p className="text-[10px] text-slate-400 mt-3 font-medium italic lowercase ">Insumos, energia, fretes (art. 3º Leis 10.637/02 e 10.833/03). Se em branco, usa o total de despesas.</p>
 </div>
 </div>
 </section>

 {/* SEÇÃO 3: AJUSTES FISCAIS */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Ajustes Fiscais</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Adições / Exclusões LALUR (IRPJ)</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={ajustesLalur}
 onChange={(e) => handleSignedCurrencyInputChange(e.target.value, setAjustesLalur)}
 placeholder="Ex: 1.500,00"
 />
 <p className="text-[10px] text-slate-400 mt-3 font-medium italic lowercase ">Positivos para adições, negativos para exclusões no LALUR.</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Adições / Exclusões LACS (CSLL) — opcional</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={ajustesLacs}
 onChange={(e) => handleSignedCurrencyInputChange(e.target.value, setAjustesLacs)}
 placeholder="Ex: 1.500,00"
 />
 <p className="text-[10px] text-slate-400 mt-3 font-medium italic lowercase ">Ajustes específicos para CSLL (LACS). Se em branco, usa os mesmos do LALUR.</p>
 </div>
 </div>
 </section>

 {/* SEÇÃO 4: COMPENSAÇÕES DE PERÍODOS ANTERIORES */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Compensações de Períodos Anteriores</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Prejuízo Fiscal Acumulado</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={prejuizoFiscalAcumulado}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setPrejuizoFiscalAcumulado)}
 placeholder="Ex: 50.000,00"
 />
 <p className="text-[10px] text-slate-400 mt-3 font-medium italic lowercase ">Compensação limitada a 30% do lucro fiscal do período.</p>
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">Base Negativa de CSLL Acumulada</label>
 <input type="text"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
 value={baseNegativaCSLL}
 onChange={(e) => handleCurrencyInputChange(e.target.value, setBaseNegativaCSLL)}
 placeholder="Ex: 30.000,00"
 />
 <p className="text-[10px] text-slate-400 mt-3 font-medium italic lowercase ">Compensação limitada a 30% da base de CSLL do período.</p>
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
 className="w-full bg-slate-50 border-2 border-slate-200 rounded-lg p-8 md:p-12 shadow-xl relative overflow-hidden text-slate-800 leading-none"
 >
 {/* Decorative Pattern */}
 <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-green-100/50 rounded-full blur-[120px] -mr-64 -mt-64 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-blue-100/50 rounded-full blur-[120px] -ml-64 -mb-64 pointer-events-none" />

 <div className="relative z-10 flex flex-col xl:flex-row gap-20 items-stretch">
 <div className="flex-1 space-y-12">
 {/* INDICADOR PRINCIPAL */}
 <div className="space-y-4">
 <div className="flex items-center gap-3 text-slate-400">
 <span className="w-8 h-px bg-slate-200"></span>
 <span className="text-[10px] font-bold tracking-[0.5em] text-slate-500">Tributos Federais Totais</span>
 </div>
 <h2 className="text-4xl md:text-5xl font-bold text-blue-600 drop-shadow-sm leading-none">
 {formatCurrency(resultado.totalImpostos)}
 </h2>
 <div className="flex flex-wrap items-center gap-4 mt-6">
 <div className="px-6 py-2 bg-white border border-slate-200 shadow-sm rounded-full text-[11px] font-bold text-slate-500">
 {resultado.cargaEfetiva.toFixed(2)}% Carga Efetiva
 </div>
 <div className="px-6 py-2 bg-blue-50 border border-blue-100 shadow-sm rounded-full text-[11px] font-bold text-blue-600">
 Lucro Fiscal (IRPJ): {formatCurrency(resultado.lucroFiscalIrpj)}
 </div>
 </div>
 </div>

 {/* CARDS SECUNDÁRIOS - PADRÃO FLEX WRAP RESPONSIVO */}
 <div className="flex flex-wrap gap-4 mt-6 pt-10 border-t border-slate-200">
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-4 flex items-center gap-2">
 Receita Bruta
 </p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.receitaBruta)}</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-4 flex items-center gap-2">
 Lucro Fiscal (IRPJ)
 </p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.lucroFiscalIrpj)}</p>
 </div>
 <div className="flex-1 min-w-[130px] sm:min-w-[150px] bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center shadow-sm transition-all group">
 <p className="text-[10px] font-bold text-slate-500 mb-4 flex items-center gap-2">
 Despesas
 </p>
 <p className="text-xl font-bold text-slate-800 transition-colors">{formatCurrency(resultado.despesasDedutiveis)}</p>
 </div>
 </div>
 </div>

 {/* LATERAL: MEMÓRIA TÉCNICA */}
 <div className="w-full xl:w-[450px]">
 <div className="bg-white rounded-[50px] border border-slate-200 p-12 h-full space-y-12 shadow-sm overflow-hidden">
 <div className="space-y-10">
 <div className="flex items-center gap-3">
 <span className="material-symbols-outlined text-green-600">visibility</span>
 <h4 className="text-[11px] font-bold text-slate-900 tracking-[0.4em]">Memória de Cálculo</h4>
 </div>

 <div className="space-y-6">
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">IRPJ Normal (15%)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.irpjNormal)}</span>
 </div>
 {resultado.irpjAdicional > 0 && (
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">IRPJ Adicional (10%)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.irpjAdicional)}</span>
 </div>
 )}
 {resultado.compensacaoPrejuizo > 0 && (
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-green-600 ">(−) Comp. Prejuízo (30%)</span>
 <span className="text-sm font-bold text-green-600">−{formatCurrency(resultado.compensacaoPrejuizo)}</span>
 </div>
 )}
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">CSLL ({(resultado.csllAliquota * 100).toFixed(0)}%)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.csll)}</span>
 </div>
 {resultado.compensacaoBaseNeg > 0 && (
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-green-600 ">(−) Comp. Base Neg. CSLL (30%)</span>
 <span className="text-sm font-bold text-green-600">−{formatCurrency(resultado.compensacaoBaseNeg)}</span>
 </div>
 )}
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">PIS bruto (1,65%)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.pisBruto)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-slate-500 ">COFINS bruto (7,60%)</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.cofinsBruto)}</span>
 </div>
 <div className="flex justify-between items-center group border-b border-slate-100 pb-3">
 <span className="text-[10px] font-bold text-green-600 ">(−) Créditos (9,25%)</span>
 <span className="text-sm font-bold text-green-600">−{formatCurrency(resultado.creditosPisCofins)}</span>
 </div>
 <div className="flex justify-between items-center group">
 <span className="text-[10px] font-bold text-slate-500 ">PIS/COFINS líquido</span>
 <span className="text-sm font-bold text-slate-900">{formatCurrency(resultado.pis + resultado.cofins)}</span>
 </div>
 </div>
 </div>

 <div className="p-8 bg-blue-50 rounded-xl border border-blue-100 flex gap-4 shadow-sm">
 <span className="material-symbols-outlined text-blue-600 text-[20px]">info</span>
 <p className="text-[10px] leading-relaxed text-blue-900 font-medium italic Normal-case">
 Apuração Trimestral. IRPJ via LALUR; CSLL via LACS. Créditos PIS/COFINS restritos a insumos específicos (art. 3º). Compensações de prejuízo e base negativa limitadas a 30% por período.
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
 <span className="material-symbols-outlined text-7xl text-green-600">account_balance</span>
 </div>
 <p className="text-xs font-bold tracking-[0.6em] text-slate-400 text-center leading-loose">
 Insira os dados do trimestre para<br />apurar os tributos federais
 </p>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}

// ===========================================================
// CALCULADORA: Simples Nacional vs Lucro Presumido
// ===========================================================

const _handleCurrencyInputSVP = (value: string) => {
 let val = value.replace(/\D/g, '');
 if (val.length === 0) return '';
 val = (parseInt(val, 10) / 100).toFixed(2);
 val = val.replace('.', ',');
 val = val.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
 return val;
};

interface SimplesVsPresumidoProps {
 onNavigate: (page: Page, data?: ReportData) => void;
 officeData: any;
 logSimulation: (item: Omit<SimulationHistoryItem, 'id' | 'date' | 'status'>) => void;
 initialData?: Record<string, any>;
}

export function SimplesVsPresumido({ onNavigate, officeData, logSimulation, initialData }: SimplesVsPresumidoProps) {
 const { isPremium } = useAuth();
 if (!isPremium) {
 return (
 <div className="max-w-4xl mx-auto flex flex-col items-center justify-center p-12 mt-10 bg-slate-900 border-2 border-slate-800 rounded-xl text-center shadow-xl">
 <div className="size-16 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center mb-6"><span className="material-symbols-outlined text-amber-400 text-3xl">lock</span></div>
 <h2 className="text-2xl font-bold text-white mb-3">Ferramenta Exclusiva Premium</h2>
 <p className="text-slate-400 max-w-sm mb-8">Esta ferramenta é uma exclusividade Premium. Assine o plano Escritório ou Consultor para liberar cálculos avançados e relatórios executivos para seus clientes.</p>
 <button onClick={() => onNavigate('pricing')} className="bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 px-8 rounded-xl transition-colors">Ver Planos →</button>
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

 const [faturamentoAnual, setFaturamentoAnual] = useState(initialData?.faturamentoAnual ?? '');
 const [folhaAnual, setFolhaAnual] = useState(initialData?.folhaAnual ?? '');
 const [atividade, setAtividade] = useState(initialData?.atividade ?? 'servicos');
 const [aliquotaIssIcms, setAliquotaIssIcms] = useState(initialData?.aliquotaIssIcms ?? '2.00');

 const [results, setResults] = useState<any>(null);
 const [isSaved, setIsSaved] = useState(false);
 const [expandedSimples, setExpandedSimples] = useState(false);
 const [expandedReal, setExpandedReal] = useState(false);
 const [crescimento, setCrescimento] = useState(0);

 const calculate = () => {
 if (!faturamentoAnual) { setResults(null); return; }

 const fat = parseCurrency(faturamentoAnual);
 const folha = parseCurrency(folhaAnual);
 const taxa = parseFloat(aliquotaIssIcms.replace(',', '.')) / 100 || 0;

 let anexoKey = 'anexo3';
 let fatorRInfo = null;

 if (atividade === 'comercio') anexoKey = 'anexo1';
 else if (atividade === 'industria') anexoKey = 'anexo2';
 else if (atividade === 'servicosEspecificos') anexoKey = 'anexo4';
 else if (atividade === 'servicos') {
 fatorRInfo = calcularFatorR(folha, fat);
 anexoKey = fatorRInfo?.anexo === 'III' ? 'anexo3' : 'anexo5';
 } else {
 anexoKey = 'anexo3';
 }

 const dasResult = calcularDAS(fat, anexoKey, folha);
 const finalAnexo = dasResult.anexo;

 const presIRPJ = calcularIRPJ_CSLL_Presumido(fat, atividade);
 const presPIS = calcularPIS_COFINS_Presumido(fat);
 const presISS = calcularICMS_ISS(fat, taxa);
 const presINSS = calcularINSSPatronal(folha, atividade);
 const totalPresumido = round2(presIRPJ.totalIRPJ_CSLL + presPIS.total + presISS + presINSS.total);

 const inssSimples = calcularINSSPatronal(folha, finalAnexo);
 let totalSimples = Infinity;
 if (dasResult.elegivel) {
 totalSimples = round2(dasResult.dasAnual + inssSimples.total);
 }

 const alertaSimples = gerarAlertasSimples(fat);

 const vals = [
 { regime: 'simples', total: totalSimples },
 { regime: 'presumido', total: totalPresumido },
 ].filter(v => v.total !== Infinity);

 const melhorRegime = vals.reduce((a, b) => a.total <= b.total ? a : b).regime;

 let crescimentoData: any = null;
 if (crescimento > 0) {
 const novoFat = fat * (1 + crescimento / 100);
 const novasDas = calcularDAS(novoFat, anexoKey, folha);
 const novoInssSimples = calcularINSSPatronal(folha, novasDas.anexo);
 const simplesFut = novasDas.elegivel ? round2(novasDas.dasAnual + novoInssSimples.total) : Infinity;
 const nPresIRPJ = calcularIRPJ_CSLL_Presumido(novoFat, atividade);
 const nPresPIS = calcularPIS_COFINS_Presumido(novoFat);
 const nPresISS = calcularICMS_ISS(novoFat, taxa);
 const novoTotalPres = round2(nPresIRPJ.totalIRPJ_CSLL + nPresPIS.total + nPresISS + presINSS.total);
 const futVals = [
 { regime: 'Simples Nacional', total: simplesFut },
 { regime: 'Lucro Presumido', total: novoTotalPres },
 ].filter(v => v.total !== Infinity);
 const melhorFut = futVals.reduce((a, b) => a.total <= b.total ? a : b);
 const melhorNomes: Record<string, string> = { simples: 'Simples Nacional', presumido: 'Lucro Presumido' };
 const melhorAtualNome = melhorNomes[melhorRegime];
 const valsAsc = vals.sort((a, b) => a.total - b.total);
 crescimentoData = {
 novoFaturamento: novoFat,
 totalAtual: valsAsc.find(v => v.regime === melhorRegime)!.total,
 totalFuturo: melhorFut.total,
 aumento: melhorFut.total - valsAsc.find(v => v.regime === melhorRegime)!.total,
 mudancaRegime: melhorFut.regime !== melhorAtualNome,
 melhorAtual: melhorAtualNome,
 melhorFuturo: melhorFut.regime,
 inelegivelFuturo: !novasDas.elegivel,
 };
 }

 setResults({
 fat, folha, taxa,
 das: dasResult,
 inssSimples,
 totalSimples: dasResult.elegivel ? totalSimples : null,
 pres: { irpj: presIRPJ, pis: presPIS, iss: presISS, inss: presINSS, total: totalPresumido },
 fatorRInfo,
 alertaSimples,
 melhorRegime,
 crescimentoData,
 });
 };

 useEffect(() => {
 if (faturamentoAnual) calculate();
 else setResults(null);
 }, [faturamentoAnual, folhaAnual, atividade, aliquotaIssIcms, crescimento]);

 const getReportData = (): ReportData => {
 const melhorNomes: Record<string, string> = { simples: 'Simples Nacional', presumido: 'Lucro Presumido' };
 return {
 title: 'SIMPLES VS LUCRO PRESUMIDO',
 date: new Date().toLocaleDateString('pt-BR'),
 company: { name: nomeEmpresa || 'Não informada', cnpj: cnpj || 'Não informado' },
 summary: { proventos: results?.totalSimples || 0, descontos: results?.pres?.total || 0, saldo: 0 },
 module: 'fiscal',
 resumoCards: [
 { title: 'Regime Recomendado', value: melhorNomes[results?.melhorRegime] || '-', colorType: 'green', icon: 'emoji_events' },
 { title: 'Simples Nacional (Anual)', value: results?.totalSimples || 0, formatType: 'moeda', colorType: results?.melhorRegime === 'simples' ? 'green' : 'red', icon: 'check_circle' },
 { title: 'Lucro Presumido (Anual)', value: results?.pres?.total || 0, formatType: 'moeda', colorType: results?.melhorRegime === 'presumido' ? 'green' : 'red', icon: 'business' },
 ],
 tableTitle: 'MEMÓRIA DE CÁLCULO',
 items: [
 { code: 'FAT', description: 'Faturamento Bruto Anual (RBT12)', resultado: results?.fat || 0, formatType: 'moeda' },
 { code: 'FOLHA', description: 'Folha de Pagamento Anual', resultado: results?.folha || 0, formatType: 'moeda' },
 ...(results?.das?.elegivel ? [
 { code: 'SN-ANX', description: `Simples — Anexo: ${results?.das?.anexo} | Faixa ${results?.das?.faixaNumero}ª | Nominal ${formatPct(results?.das?.aliquotaNominal)}`, resultado: results?.das?.aliquotaEfetiva || 0, formatType: 'percentual' as const },
 { code: 'SN-DAS', description: '** DAS Anual (Simples Nacional) **', resultado: results?.das?.dasAnual || 0, formatType: 'moeda' as const },
 ...(results?.inssSimples?.inssPatronal > 0 ? [{ code: 'SN-INSS', description: 'Simples Anexo IV — INSS Patronal + RAT + Sistema S', resultado: results?.inssSimples?.total || 0, formatType: 'moeda' as const }] : []),
 { code: 'SN-TOT', description: '** TOTAL SIMPLES NACIONAL (Anual) **', resultado: results?.totalSimples || 0, formatType: 'moeda' as const },
 ] : []),
 { code: 'LP-TOT', description: '** TOTAL LUCRO PRESUMIDO (Anual) **', resultado: results?.pres?.total || 0, formatType: 'moeda' }
 ],
 reference: 'SIMPLES-PRESUMIDO-2026',
 };
 };

 const handleSave = () => {
 if (!results) return;
 logSimulation({
 client: nomeEmpresa || 'Planejamento Tributário',
 type: 'Comparativo 3 Regimes',
 module: 'fiscal',
 value: results.pres.total - (results.totalSimples ?? 0),
 action: 'Consulta Salva',
 calculatorId: 'simples-vs-presumido',
 detalhesCalculo: getReportData(),
 inputData: { nomeEmpresa, cnpj, faturamentoAnual, folhaAnual, atividade, aliquotaIssIcms }
 });
 setIsSaved(true);
 setTimeout(() => setIsSaved(false), 2000);
 };

 const handlePrint = () => { if (results) onNavigate('report', getReportData()); };

 const isMelhor = (regime: string) => results?.melhorRegime === regime;

 const cardBorder = (regime: string) => {
 if (!results) return 'border-2 border-slate-200';
 if (regime === 'simples' && (!results.das.elegivel)) return 'border-2 border-rose-300 opacity-60';
 if (isMelhor(regime)) return 'border-2 border-emerald-500 shadow-xl shadow-emerald-500/10 scale-[1.01] z-10';
 return 'border-2 border-slate-200 opacity-90';
 };

 const BRow = ({ label, value, bold, color, tip }: {
 label: string; value: number | string; bold?: boolean; color?: string; tip?: string;
 }) => (
 <div className={`flex justify-between items-center text-xs py-1 ${bold ? 'font-bold text-slate-700 border-t border-slate-200 mt-1 pt-2' : 'text-slate-500'}`}>
 <span className="flex items-center gap-0.5">
 {label}
 {tip && <Tooltip text={tip} />}
 </span>
 <span className={color ?? (bold ? 'font-bold text-slate-800' : 'text-slate-600')}>
 {typeof value === 'number' ? formatCurrency(value) : value}
 </span>
 </div>
 );

 return (
 <div className="max-w-6xl mx-auto anim-fade in">

 {/* HEADER */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
 <div className="flex items-center gap-4">
 <button
 onClick={() => onNavigate('dashboard')}
 className="group p-3 hover:bg-slate-100:bg-slate-800 rounded-xl transition-all active:scale-95"
 >
 <ArrowLeft size={20} className="text-slate-400 group-hover:text-slate-900:text-white transition-colors" />
 </button>
 <div>
 <h1 className="heading-2">Simples Nacional vs Lucro Presumido</h1>
 <div className="flex items-center gap-2 mt-2">
 <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[10px] font-bold rounded-full">Fiscal & Tributário</span>
 <span className="w-1 h-1 rounded-full bg-slate-300" />
 <span className="text-slate-500 text-[10px] font-medium">Simples Nacional · Lucro Presumido</span>
 </div>
 </div>
 </div>
 <BotaoNovoCliente />
 </div>

 <div className="grid grid-cols-1 gap-8">

 {/* FORM */}
 <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden text-slate-700 leading-none">
 <form onSubmit={e => { e.preventDefault(); calculate(); }} className="p-6 md:p-8 space-y-10">

 {/* Empresa */}
 <ClienteSelector
 onClienteSelect={handleClienteSelect}
 clienteSelecionado={clienteSelecionado}
 label="Selecionar Cliente"
 />

 <section className="space-y-8">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Dados da Empresa</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
 <div className="space-y-2">
 <label className="block text-xs font-medium">Razão Social</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400" value={nomeEmpresa}
 onChange={e => setNomeEmpresa(e.target.value)} placeholder="Ex.: Empresa LTDA" />
 </div>
 <div className="space-y-2">
 <label className="block text-xs font-medium">CNPJ</label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400" value={cnpj}
 onChange={e => setCnpj(maskCNPJ(e.target.value))} placeholder="00.000.000/0000-00" maxLength={18} />
 </div>
 </div>
 </section>

 {/* Parâmetros */}
 <section className="space-y-8 pt-12 border-t border-slate-100">
 <div className="flex items-center gap-4 text-slate-700">
 <h3 className="text-xs font-bold ">Parâmetros Anuais</h3>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

 <div className="space-y-2">
 <label className="block text-xs font-medium flex items-center">
 Faturamento Bruto Anual (R$) <Tooltip text={GLOSSARIO['RBT12']} />
 </label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 value={faturamentoAnual} onChange={e => setFaturamentoAnual(_handleCurrencyInputSVP(e.target.value))}
 placeholder="R$ 0,00" required />
 </div>

 <div className="space-y-2">
 <label className="block text-xs font-medium flex items-center">
 Folha de Pagamento Anual (R$) <Tooltip text="Soma de todos os salários + pró-labore × 12 meses" />
 </label>
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-400"
 value={folhaAnual} onChange={e => setFolhaAnual(_handleCurrencyInputSVP(e.target.value))} placeholder="R$ 0,00" />
 </div>

 <div className="space-y-2">
 <label className="block text-xs font-medium">Atividade Principal</label>
 <select className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all appearance-none" value={atividade} onChange={e => setAtividade(e.target.value)}>
 <option value="comercio">Comércio (Anexo I) - Presunção 8%</option>
 <option value="industria">Indústria (Anexo II) - Presunção 8%</option>
 <option value="servicos">Serviços Regulamentados — Eng/Med/Adv (Fator R)</option>
 <option value="servicosTransporte">Serviços de Transporte (Presunção 16%)</option>
 <option value="intermediacao">Intermediação de Negócios (Presunção 32%)</option>
 <option value="servicosEspecificos">Construção, Limpeza, Vigilância (Anexo IV)</option>
 </select>
 </div>

 <div className="space-y-2">
 <label className="block text-xs font-medium">Alíquota ICMS / ISS local</label>
 <div className="relative">
 <input type="text" className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-right placeholder:text-slate-400" style={{ paddingRight: '2.5rem' }}
 value={aliquotaIssIcms} onChange={e => setAliquotaIssIcms(e.target.value.replace(/[^0-9,.]/g, ''))}
 placeholder="2,00" />
 <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">%</span>
 </div>
 </div>

 </div>
 </section>

 {/* Fator R badge */}
 {results?.fatorRInfo && (
 <div className={`flex items-start gap-3 rounded-xl p-4 text-sm border ${results.fatorRInfo.vantajoso
 ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
 : 'bg-amber-50 border-amber-200 text-amber-800'
 }`}>
 <Info size={16} className="mt-0.5 shrink-0" />
 <div>
 <span className="font-bold flex items-center gap-1">
 Fator R: {Number(results.fatorRInfo.fatorR).toFixed(1)}% → {results.fatorRInfo.anexo}
 <Tooltip text={GLOSSARIO['Fator R']} />
 </span>
 <p className="text-xs mt-1 opacity-80">{results.fatorRInfo.dica}</p>
 </div>
 </div>
 )}

 {/* Simples limit alert */}
 {results?.alertaSimples && results.alertaSimples.tipo !== 'ok' && (
 <div className={`flex items-start gap-3 rounded-xl p-4 text-sm border ${results.alertaSimples.tipo === 'erro'
 ? 'bg-rose-50 border-rose-200 text-rose-800'
 : results.alertaSimples.tipo === 'critico'
 ? 'bg-red-50 border-red-200 text-red-800'
 : 'bg-amber-50 border-amber-200 text-amber-800'
 }`}>
 <AlertTriangle size={16} className="mt-0.5 shrink-0" />
 <div className="text-sm font-medium">
 {results.alertaSimples.tipo === 'erro'
 ? 'Faturamento acima do limite do Simples Nacional (R$ 4.800.000/ano)'
 : results.alertaSimples.tipo === 'critico'
 ? `${results.alertaSimples.pct.toFixed(0)}% do limite Simples utilizado — restam ${formatCurrency(results.alertaSimples.restante)}/ano. Planeje migração.`
 : `Faturamento em ${results.alertaSimples.pct.toFixed(0)}% do limite do Simples Nacional — monitore mensalmente`
 }
 </div>
 </div>
 )}

 <CalculatorActions
 canSave={results !== null} onSave={handleSave} isSaved={isSaved}
 canPrint={results !== null} onPrint={handlePrint}
 />
 </form>
 </div>

 {/* RESULTS */}
 <AnimatePresence mode="wait">
 {results && (
 <motion.div
 initial={{ opacity: 0, y: 30 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 30 }}
 className="space-y-6"
 >
 {/* Two regime cards */}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-4xl mx-auto">

 {/* ── SIMPLES NACIONAL ── */}
 <div className={`card overflow-hidden p-0 transition-all duration-500 ${cardBorder('simples')}`}>
 <div className={`p-5 border-b flex justify-between items-center ${!results.das.elegivel
 ? 'bg-rose-50 border-rose-100'
 : isMelhor('simples')
 ? 'bg-emerald-50 border-emerald-100'
 : 'bg-slate-50 border-slate-200'
 }`}>
 <div>
 <h4 className={`heading-4 ${!results.das.elegivel ? 'text-rose-700' : isMelhor('simples') ? 'text-emerald-700' : 'text-slate-700'}`}>
 Simples Nacional
 </h4>
 <p className="label mt-1 text-xs leading-relaxed">
 {!results.das.elegivel
 ? 'Inelegível — RBT12 > R$ 4.800.000'
 : `DAS Unificado · ${results.das.anexo} · Faixa ${results.das.faixaNumero}ª`}
 </p>
 </div>
 {isMelhor('simples') && results.das.elegivel && <Trophy size={22} className="text-emerald-500 shrink-0" />}
 </div>

 <div className="p-5 bg-white">
 {!results.das.elegivel ? (
 <div className="flex flex-col items-center justify-center py-6 text-center gap-3">
 <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center">
 <span className="text-rose-600 font-bold text-xl">✕</span>
 </div>
 <p className="text-sm font-semibold text-rose-700">Empresa inelegível ao Simples Nacional</p>
 <p className="text-xs text-slate-500">RBT12 supera o limite de R$ 4.800.000/ano</p>
 </div>
 ) : (
 <div className="space-y-2">
 <BRow label="Alíquota nominal" value={formatPct(results.das.aliquotaNominal)} tip="Alíquota da tabela antes da dedução progressiva" />
 <BRow label={`Dedução (faixa ${results.das.faixaNumero}ª)`} value={results.das.deducao} />
 <div className="flex justify-between items-center text-xs py-1 pb-3 border-b border-dashed border-slate-200">
 <span className="text-slate-500 flex items-center gap-0.5">
 Alíquota efetiva <Tooltip text="(RBT12 × alíq. nominal − dedução) ÷ RBT12" />
 </span>
 <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
 {formatPct(results.das.aliquotaEfetiva)}
 </span>
 </div>

 <BRow label="DAS anual" value={results.das.dasAnual} tip={GLOSSARIO['DAS']} />
 
 {/* Alerta de Sublimite (ICMS/ISS) */}
 <div className="flex justify-between items-center text-xs py-1">
 <span className="text-slate-500 flex items-center gap-0.5">
 ICMS / ISS
 {results.alertaSimples.sublimiteAtingido && <Tooltip text="Sublimite de R$ 3,6M atingido. Recolhimento por fora." />}
 </span>
 {results.alertaSimples.sublimiteAtingido ? (
 <span className="flex items-center gap-1 text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded animate-pulse">
 Separado <AlertTriangle size={12} />
 </span>
 ) : (
 <span className="text-slate-400 italic text-[11px]">Incluso no DAS</span>
 )}
 </div>

 {results.inssSimples.inssPatronal === 0 ? (
 <div className="flex justify-between items-center text-xs py-1">
 <span className="text-slate-500 flex items-center gap-0.5">INSS Patronal <Tooltip text={GLOSSARIO['INSS Patronal']} /></span>
 <span className="text-slate-400 italic text-[11px]">Incluso no DAS</span>
 </div>
 ) : (
 <BRow label="INSS Patronal (27,8% — separado)" value={results.inssSimples.total}
 color="text-amber-600 font-semibold"
 tip="Anexo IV: INSS não está incluso no DAS e deve ser pago separadamente" />
 )}

 <button onClick={() => setExpandedSimples(v => !v)} className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-600:text-slate-300 pt-2">
 <span>Ver breakdown completo</span>
 {expandedSimples ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
 </button>
 {expandedSimples && (
 <div className="border-t border-slate-100 pt-2 space-y-0.5">
 <BRow label="DAS (tributos unificados)" value={results.das.dasAnual} />
 <BRow label="INSS Patronal" value={results.inssSimples.inssPatronal === 0 ? 'Incluso no DAS' : results.inssSimples.total} />
 <BRow label="TOTAL ANUAL" value={results.totalSimples} bold />
 <p className="text-[10px] text-slate-400 pt-1">
 Alíquota efetiva s/ faturamento: {formatPct(results.totalSimples / results.fat * 100)}
 </p>
 </div>
 )}

 <div className="pt-3 border-t border-slate-100">
 <p className="text-[10px] font-bold text-slate-400 mb-1">Total Anual</p>
 <p className={`text-3xl font-bold ${isMelhor('simples') ? 'text-emerald-600' : 'text-slate-700'}`}>
 {formatCurrency(results.totalSimples)}
 </p>
 <p className="text-xs text-slate-400 mt-0.5">{formatCurrency(results.totalSimples / 12)}/mês</p>
 </div>
 </div>
 )}
 </div>
 </div>

 {/* ── LUCRO PRESUMIDO ── */}
 <div className={`card overflow-hidden p-0 transition-all duration-500 ${cardBorder('presumido')}`}>
 <div className={`p-5 border-b flex justify-between items-center ${isMelhor('presumido')
 ? 'bg-emerald-50 border-emerald-100'
 : 'bg-slate-50 border-slate-200'
 }`}>
 <div>
 <h4 className={`heading-4 ${isMelhor('presumido') ? 'text-emerald-700' : 'text-slate-700'}`}>
 Lucro Presumido
 </h4>
 <p className="label mt-1 text-xs leading-relaxed">
 Presunção {formatPct(results.pres.irpj.percentualPresuncao)} · PIS/COFINS Cumulativo
 </p>
 </div>
 {isMelhor('presumido') && <Trophy size={22} className="text-emerald-500 shrink-0" />}
 </div>

 <div className="p-5 bg-white space-y-2 text-xs">
 <BRow label={`Base de presunção (${formatPct(results.pres.irpj.percentualPresuncao)})`}
 value={results.pres.irpj.basePresuncao} tip={GLOSSARIO['Presunção']} />
 <BRow label="IRPJ base (15%)" value={results.pres.irpj.irpjBase} />
 <BRow label="IRPJ adicional 10%" value={results.pres.irpj.irpjAdicional}
 color={results.pres.irpj.irpjAdicional > 0 ? "text-amber-600 font-semibold" : undefined}
 tip="Incide sobre base de presunção acima de R$ 240.000/ano" />
 <BRow label="CSLL (9%)" value={results.pres.irpj.csll} />
 <BRow label="PIS (0,65%)" value={results.pres.pis.pis} />
 <BRow label="COFINS (3%)" value={results.pres.pis.cofins} />
 <BRow label={`ICMS/ISS (${formatPct(results.taxa * 100)})`} value={results.pres.iss}
 tip="Calculado separadamente do PIS/COFINS" />
 <div className="border-t border-dashed border-slate-200 mt-1 pt-1" />
 <BRow label="INSS Patronal (20%)" value={results.pres.inss.inssPatronal} tip={GLOSSARIO['INSS Patronal']} />
 <BRow label="RAT — Risco Acidente (2%)" value={results.pres.inss.rat} tip={GLOSSARIO['RAT']} />
 <BRow label="Terceiros / Sistema S (5,8%)" value={results.pres.inss.sistemaS} tip={GLOSSARIO['Sistema S']} />
 <BRow label={`INSS Total s/ folha (${results.pres.inss.percentualTotal}%)`} value={results.pres.inss.total} bold />

 <div className="pt-3 border-t border-slate-100">
 <p className="text-[10px] font-bold text-slate-400 mb-1">Total Anual</p>
 <p className={`text-3xl font-bold ${isMelhor('presumido') ? 'text-emerald-600' : 'text-slate-700'}`}>
 {formatCurrency(results.pres.total)}
 </p>
 <p className="text-xs text-slate-400 mt-0.5">{formatCurrency(results.pres.total / 12)}/mês</p>
 <p className="text-[10px] text-slate-400 mt-0.5">
 Alíquota efetiva s/ faturamento: {formatPct(results.pres.total / results.fat * 100)}
 </p>
 </div>
 </div>
 </div>

 </div>{/* end grid */}

 {/* COMPARATIVE BAR CHART */}
 <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
 <h3 className="heading-4 mb-5">Comparativo Visual — Carga Tributária Anual</h3>
 <ComparativeBarChart results={{
 simples: {
 das: results.das.dasAnual,
 inssPatronal: results.inssSimples.total,
 total: results.das.elegivel ? results.totalSimples : Infinity
 },
 presumido: {
 irpj: results.pres.irpj.irpjBase + results.pres.irpj.irpjAdicional,
 csll: results.pres.irpj.csll,
 piscofins: results.pres.pis.total,
 icmsiss: results.pres.iss,
 inssPatronal: results.pres.inss.total,
 total: results.pres.total
 },
 vencedor: results.melhorRegime === 'simples' ? 'Simples Nacional' : 'Lucro Presumido'
 }} />
 </div>

 {/* GROWTH SIMULATION */}
 <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
 <div className="flex items-center gap-2 mb-4">
 <TrendingUp size={16} className="text-slate-500 shrink-0" />
 <h3 className="heading-4">Simulação de Crescimento de Faturamento</h3>
 </div>
 <div className="flex flex-wrap gap-2 mb-4">
 {[0, 10, 20, 30, 50].map(pct => (
 <button key={pct} onClick={() => setCrescimento(pct)}
 className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${crescimento === pct ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200:bg-slate-700'}`}>
 {pct === 0 ? 'Desativar' : `+${pct}%`}
 </button>
 ))}
 </div>
 {crescimento > 0 && results.crescimentoData && (
 <div className={`rounded-xl p-4 border text-sm ${results.crescimentoData.mudancaRegime
 ? 'bg-amber-50 border-amber-200'
 : 'bg-slate-50 border-slate-200'
 }`}>
 <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
 <div>
 <p className="text-xs text-slate-500 mb-1">Novo Faturamento</p>
 <p className="font-bold text-slate-700">{formatCurrency(results.crescimentoData.novoFaturamento)}</p>
 </div>
 <div>
 <p className="text-xs text-slate-500 mb-1">Regime Atual</p>
 <p className="font-bold text-slate-700">{results.crescimentoData.melhorAtual}</p>
 </div>
 <div>
 <p className="text-xs text-slate-500 mb-1">Regime Futuro</p>
 <p className={`font-bold ${results.crescimentoData.mudancaRegime ? 'text-amber-600' : 'text-slate-700'}`}>
 {results.crescimentoData.inelegivelFuturo ? 'Simples inelegível' : results.crescimentoData.melhorFuturo}
 </p>
 </div>
 <div>
 <p className="text-xs text-slate-500 mb-1">Aumento Tributário</p>
 <p className="font-bold text-rose-600">{formatCurrency(results.crescimentoData.aumento)}</p>
 </div>
 </div>
 {results.crescimentoData.mudancaRegime && (
 <p className="mt-3 text-xs font-medium text-amber-700">
 ⚠️ Com crescimento de {crescimento}%, o melhor regime muda para {results.crescimentoData.melhorFuturo}
 </p>
 )}
 </div>
 )}
 </div>

 {/* VERDICT BANNER */}
 {(() => {
 const nomes: Record<string, string> = { simples: 'Simples Nacional', presumido: 'Lucro Presumido' };
 const melhorNome = nomes[results.melhorRegime];
 const totals: number[] = [
 ...(results.das.elegivel ? [results.totalSimples as number] : []),
 results.pres.total,
 ].sort((a, b) => a - b);
 const economia = totals.length > 1 ? totals[1] - totals[0] : 0;

 return (
 <div className="rounded-xl p-8 text-white shadow-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-emerald-600/20 relative overflow-hidden text-center">
 <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
 <Trophy size={180} />
 </div>
 <span className="bg-black/20 text-white/80 text-[10px] font-bold tracking-[0.3em] px-4 py-1.5 rounded-full mb-5 inline-block ring-1 ring-white/20">
 REGIME RECOMENDADO
 </span>
 <h2 className="text-4xl font-bold mb-2">{melhorNome}</h2>
 <p className="text-white/80 text-sm mb-6">
 Menor carga tributária com base nos parâmetros informados. Consulte seu contador para validação.
 </p>
 {economia > 0 && (
 <div className="bg-white/10 backdrop-blur-md rounded-xl p-5 max-w-sm mx-auto border border-white/20">
 <p className="text-white/70 text-xs font-bold mb-1">Economia vs 2º colocado</p>
 <p className="text-4xl font-bold">{formatCurrency(economia)}</p>
 <p className="text-white/60 text-xs mt-1">por ano</p>
 </div>
 )}
 </div>
 );
 })()}

 </motion.div>
 )}
 </AnimatePresence>

 </div>
 </div>
 );
}
