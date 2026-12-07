import React from 'react';
import {
 Users,
 FileMinus,
 CalendarHeart,
 Landmark,
 Timer,
 TrendingUp,
 Scale,
 ArrowRight,
 Wallet,
 ReceiptText,
 PiggyBank,
 Lock
} from 'lucide-react';

interface PainelPessoalProps {
 onNavigate: (page: string) => void;
 locked?: boolean;
 onBloqueado?: () => void;
}

export function PainelPessoal({ onNavigate, locked, onBloqueado }: PainelPessoalProps) {
 const cards = [
 {
 id: 'rescisao',
 icon: <FileMinus className="w-6 h-6" />,
 title: 'Rescisão Trabalhista',
 description: 'Simule rescisões completas (CLT) com multa do FGTS incluindo saldo de salário e 13º proporcionais.'
 },
 {
 id: 'irpf',
 icon: <Landmark className="w-6 h-6" />,
 title: 'IRPF Anual',
 description: 'Demonstrativo e simulação macro do IRPF anual em vigência com teto legal atualizado.'
 },
 {
 id: 'irrf-mensal',
 icon: <ReceiptText className="w-6 h-6" />,
 title: 'IRRF Mensal',
 description: 'Cálculo minucioso do Imposto de Renda Retido na Fonte mitigável sobre o rendimento de pessoa física.'
 },
 {
 id: 'provisao-mensal',
 icon: <PiggyBank className="w-6 h-6" />,
 title: 'Provisão de 13º e Férias',
 description: 'Calcule a amortização do provisionamento mensal de 13º salário e férias deduzindo os encargos.'
 },
 {
 id: 'custo-funcionario',
 icon: <TrendingUp className="w-6 h-6" />,
 title: 'Custo Real de Funcionário',
 description: 'Descubra o custo real total de um colaborador para a empresa (encargos, benefícios, provisões).'
 },
 {
 id: 'fgts',
 icon: <Landmark className="w-6 h-6" />,
 title: 'FGTS Mensal e Projeção',
 description: 'Calcule o fundo compensatório de depósito do FGTS retroativo e projete rentabilidade dos saques.'
 },
 {
 id: 'ferias-abono',
 icon: <CalendarHeart className="w-6 h-6" />,
 title: 'Férias e Abono',
 description: 'Cálculo e parcelamento do valor bruto e líquido de férias, terço constitucional e abono (venda).'
 },
 {
 id: 'salario-liquido',
 icon: <Wallet className="w-6 h-6" />,
 title: 'Salário Líquido',
 description: 'Cálculo limpo de proventos e descontos em folha (INSS e IRRF) para chegar ao recebimento final.'
 },
 {
 id: 'estabilidade-provisoria',
 icon: <Scale className="w-6 h-6" />,
 title: 'Estabilidade Provisória',
 description: 'Verifique o enquadramento de estabilidade legal (gestante, CIPA, acidente) e indenização mitigada.'
 },
 {
 id: 'hora-trabalhada',
 icon: <Timer className="w-6 h-6" />,
 title: 'Valor da Hora Trabalhada',
 description: 'Calcule o valor da hora normal, adicional noturno e horas extras (50%, 100%).'
 }
 ];

 return (
 <div className="max-w-6xl mx-auto w-full">
 {/* 1. Cabeçalho da Seção */}
 <div className="flex items-center gap-4 py-8 mb-6 border-b border-slate-100">
 <div className="card-icon card-icon-red" style={{ width: 48, height: 48 }}>
 <Users className="w-6 h-6" />
 </div>
 <h2 className="heading-2 text-slate-900">Pessoal & Folha</h2>
 </div>

 {/* 2. Grid de Cartões */}
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
 {cards.map((card, index) => (
 <div
 key={index}
 onClick={() => locked ? onBloqueado?.() : onNavigate(card.id)}
 className={`card h-full flex flex-col text-left group ${!locked ? 'card-hover' : ''}`}
 >
 {locked && (
 <div className="absolute inset-0 bg-white/80 backdrop-blur-[2px] rounded-xl flex flex-col items-center justify-center z-10 gap-2">
 <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
 <Lock className="w-5 h-5 text-slate-400" />
 </div>
 <span className="label text-slate-400">Assine para acessar</span>
 </div>
 )}
 {/* Ícone Interno */}
 <div className="card-icon card-icon-red mb-5">
 {card.icon}
 </div>

 {/* Título e Descrição */}
 <h4 className="heading-4 mb-2">{card.title}</h4>
 <p className="body-md text-slate-500 line-clamp-2">{card.description}</p>

 {/* Rodapé do Cartão */}
 <div className="mt-auto pt-5 border-t border-slate-100 flex items-center justify-between">
 <span className="body-sm font-semibold text-slate-600 transition-colors group-hover:text-red-700">
 Acessar
 </span>
 <ArrowRight className="w-4 h-4 text-red-600 transform transition-transform duration-300 group-hover:translate-x-1" />
 </div>
 </div>
 ))}
 </div>
 </div>
 );
}
