import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle, FileText, BarChart3, Users, Receipt, Download } from 'lucide-react';
import { Page } from '../types';
import Navbar from '../components/Navbar';

interface ComoFuncionaProps {
 onNavigate: (page: Page) => void;
 onNavigateBack?: () => void;
 onLogin: () => void;
 onStart: () => void;
}

const steps = [
 {
 number: '01',
 title: 'Escolha o módulo',
 description: 'Selecione entre Pessoal & Folha, Fiscal & Tributário ou Gestão & Contábil. Cada módulo reúne as calculadoras mais usadas da sua área.',
 image: '/passo1.png',
 imageAlt: 'Painel do Calc com os módulos disponíveis',
 color: 'blue',
 icon: <BarChart3 size={22} />,
 highlights: ['Pessoal & Folha', 'Fiscal & Tributário', 'Gestão & Contábil'],
 },
 {
 number: '02',
 title: 'Preencha os dados',
 description: 'Insira as informações do cliente diretamente na calculadora. Os campos são simples e diretos — sem fórmulas, sem planilhas.',
 image: '/passo2.png',
 imageAlt: 'Formulário de cálculo da Rescisão Trabalhista',
 color: 'violet',
 icon: <Users size={22} />,
 highlights: ['Dados da empresa', 'Dados do funcionário', 'Dados para cálculo'],
 },
 {
 number: '03',
 title: 'Veja o resultado instantaneamente',
 description: 'O Calc processa o cálculo em tempo real e exibe os resultados completos com memória de cálculo e base legal aplicada.',
 image: '/passo3.png',
 imageAlt: 'Resultado de cálculo com memória detalhada',
 color: 'emerald',
 icon: <Receipt size={22} />,
 highlights: ['Resultado instantâneo', 'Memória de cálculo', 'Base legal aplicada'],
 },
 {
 number: '04',
 title: 'Exporte o relatório PDF',
 description: 'Com um clique, gere um PDF profissional com a logomarca do seu escritório para entregar diretamente ao cliente.',
 image: '/passo4.png',
 imageAlt: 'Relatório PDF gerado com a marca do escritório',
 color: 'orange',
 icon: <Download size={22} />,
 highlights: ['PDF com sua marca', 'Entrega imediata', 'Histórico salvo'],
 },
];

const colorMap: Record<string, { bg: string; text: string; badge: string; border: string; iconBg: string }> = {
 blue: { bg: 'bg-blue-50', text: 'text-blue-700', badge: 'bg-blue-100 text-blue-700', border: 'border-blue-200', iconBg: 'bg-blue-600' },
 violet: { bg: 'bg-violet-50', text: 'text-violet-700', badge: 'bg-violet-100 text-violet-700', border: 'border-violet-200', iconBg: 'bg-violet-600' },
 emerald: { bg: 'bg-emerald-50', text: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-700', border: 'border-emerald-200', iconBg: 'bg-emerald-600' },
 orange: { bg: 'bg-orange-50', text: 'text-orange-700', badge: 'bg-orange-100 text-orange-700', border: 'border-orange-200', iconBg: 'bg-orange-500' },
};

const ComoFunciona: React.FC<ComoFuncionaProps> = ({ onNavigate, onNavigateBack, onLogin, onStart }) => {
 return (
 <div className="min-h-screen bg-white font-sans">
 <Navbar
 onLogin={onLogin}
 onStart={onStart}
 onNavigate={onNavigate}
 onNavigateToModules={() => onNavigate('funcionalidades')}
 />

 {/* Header */}
 <div className="bg-slate-900 text-white pt-28 pb-20 relative overflow-hidden">
 <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-blue-600/20 rounded-full blur-[120px] -ml-48 -mt-48 pointer-events-none" />
 <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-violet-600/15 rounded-full blur-[100px] -mr-32 -mb-32 pointer-events-none" />
 <div className="max-w-4xl mx-auto px-6 relative z-10 text-center">
 <button
 onClick={() => onNavigateBack ? onNavigateBack() : onNavigate('login')}
 className="inline-flex items-center gap-2 text-slate-400 hover:text-white mb-10 transition-colors bg-slate-800/50 px-4 py-2 rounded-full text-sm font-medium"
 >
 <ArrowLeft size={15} /> Voltar
 </button>
 <div className="inline-flex items-center gap-2 bg-blue-600/20 border border-blue-500/30 text-blue-300 text-xs font-bold px-4 py-1.5 rounded-full mb-6">
 Como funciona
 </div>
 <h1 className="text-4xl md:text-5xl font-bold text-white mb-5 leading-tight">
 Do dado ao relatório<br />
 <span className="text-blue-400">em minutos.</span>
 </h1>
 <p className="text-slate-400 text-lg max-w-2xl mx-auto">
 Veja como o Calc transforma dados brutos em relatórios profissionais que seus clientes valorizam — sem planilhas, sem fórmulas manuais.
 </p>
 </div>
 </div>

 {/* Indicador de progresso */}
 <div className="bg-white border-b border-slate-100 sticky top-0 z-30 shadow-sm">
 <div className="max-w-4xl mx-auto px-6">
 <div className="flex items-center justify-center gap-0 py-4">
 {steps.map((step, i) => (
 <React.Fragment key={step.number}>
 <div className="flex items-center gap-2">
 <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${colorMap[step.color].iconBg} text-white`}>
 {step.number}
 </div>
 <span className="hidden sm:block text-xs font-semibold text-slate-600">{step.title}</span>
 </div>
 {i < steps.length - 1 && (
 <div className="w-8 md:w-16 h-px bg-slate-200 mx-2" />
 )}
 </React.Fragment>
 ))}
 </div>
 </div>
 </div>

 {/* Steps */}
 <div className="max-w-5xl mx-auto px-6 py-16 space-y-24">
 {steps.map((step, index) => {
 const c = colorMap[step.color];
 const isEven = index % 2 === 1;
 return (
 <div
 key={step.number}
 className={`flex flex-col ${isEven ? 'md:flex-row-reverse' : 'md:flex-row'} items-center gap-10 md:gap-16`}
 >
 {/* Texto */}
 <div className="flex-1 min-w-0">
 <div className={`inline-flex items-center gap-2 ${c.badge} text-xs font-bold px-3 py-1 rounded-full mb-4`}>
 {step.icon}
 Passo {step.number}
 </div>
 <h2 className="text-2xl md:text-3xl font-bold text-slate-900 mb-4">{step.title}</h2>
 <p className="text-slate-500 text-base leading-relaxed mb-6">{step.description}</p>
 <ul className="space-y-2">
 {step.highlights.map(h => (
 <li key={h} className="flex items-center gap-2 text-sm font-medium text-slate-700">
 <CheckCircle size={16} className={c.text} />
 {h}
 </li>
 ))}
 </ul>
 </div>

 {/* Imagem */}
 <div className="flex-1 min-w-0 w-full">
 <div className={`rounded-xl overflow-hidden border ${c.border} shadow-xl ${c.bg}`}>
 <img
 src={step.image}
 alt={step.imageAlt}
 className="w-full h-auto object-cover"
 loading="lazy"
 />
 </div>
 </div>
 </div>
 );
 })}
 </div>

 {/* CTA Final */}
 <div className="bg-slate-900 py-20 px-6 text-center relative overflow-hidden">
 <div className="absolute inset-0 bg-gradient-to-br from-blue-900/30 to-violet-900/20 pointer-events-none" />
 <div className="relative z-10 max-w-2xl mx-auto">
 <FileText size={40} className="text-blue-400 mx-auto mb-4" />
 <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
 Pronto para começar?
 </h2>
 <p className="text-slate-400 text-base mb-8">
 Crie sua conta grátis e faça seu primeiro cálculo agora mesmo. Sem cartão de crédito.
 </p>
 <div className="flex flex-col sm:flex-row gap-3 justify-center">
 <button
 onClick={onStart}
 className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold px-8 py-3 rounded-xl transition-colors"
 >
 Começar grátis <ArrowRight size={18} />
 </button>
 <button
 onClick={() => onNavigate('funcionalidades')}
 className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-bold px-8 py-3 rounded-xl transition-colors border border-white/20"
 >
 Ver todos os módulos
 </button>
 </div>
 </div>
 </div>
 </div>
 );
};

export default ComoFunciona;

