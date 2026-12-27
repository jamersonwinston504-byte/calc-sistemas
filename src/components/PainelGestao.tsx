import React from 'react';
import {
 BarChart3,
 LineChart,
 Target,
 Activity,
 Tags,
 RotateCcw,
 Briefcase,
 ArrowRight,
 TrendingDown,
 Droplets,
 Zap,
 Building2,
 PieChart,
 Calculator,
 Lock
} from 'lucide-react';

interface PainelGestaoProps {
 onNavigate: (page: string) => void;
 locked?: boolean;
 onBloqueado?: () => void;
 embedded?: boolean;
}

export function PainelGestao({ onNavigate, locked, onBloqueado, embedded = false }: PainelGestaoProps) {
 const cards = [
 {
 id: 'dre-gerencial',
 icon: <LineChart className="w-6 h-6" />,
 title: 'Lucratividade (DRE Gerencial)',
 description: 'Demonstração de Resultados detalhada mapeando desde receita operacional até margem da linha final.'
 },
 {
 id: 'break-even',
 icon: <Target className="w-6 h-6" />,
 title: 'Ponto de Equilíbrio (Break-even)',
 description: 'Identifique o exato volume de vendas para zerar prejuízo contábil, financeiro e econômico.'
 },
 {
 id: 'markup',
 icon: <Tags className="w-6 h-6" />,
 title: 'Precificação Ideal (Markup)',
 description: 'Gere o preço de venda perfeito com base na decomposição de custos, taxas fixas e margem certa.'
 },
 {
 id: 'liquidez-corrente',
 icon: <Activity className="w-6 h-6" />,
 title: 'Liquidez Corrente',
 description: 'Calcule a liquidez corrente e avalie a saúde financeira de curto prazo da empresa.'
 },
 {
 id: 'liquidez-seca',
 icon: <Droplets className="w-6 h-6" />,
 title: 'Liquidez Seca',
 description: 'Avalie a liquidez bloqueando considerações de estoques e focando na liquidez real.'
 },
 {
 id: 'liquidez-geral',
 icon: <Building2 className="w-6 h-6" />,
 title: 'Liquidez Geral',
 description: 'Avalie a solvência sistêmica da empresa considerando dívidas e direitos de longo prazo.'
 },
 {
 id: 'liquidez-imediata',
 icon: <Zap className="w-6 h-6" />,
 title: 'Liquidez Imediata',
 description: 'Mede a capacidade de honrar dívidas urgentes somando apenas o que há em caixa e bancos.'
 },
 {
 id: 'depreciacao',
 icon: <TrendingDown className="w-6 h-6" />,
 title: 'Depreciação de Ativos',
 description: 'Calcule o desgaste, vida útil e a quota de depreciação mensal de bens do imobilizado.'
 },
 {
 id: 'capital-giro',
 icon: <PieChart className="w-6 h-6" />,
 title: 'Análise de Capital de Giro',
 description: 'Calcule a Necessidade de Capital e o Saldo livre de Tesouraria.'
 },
 {
 id: 'ciclo-financeiro',
 icon: <RotateCcw className="w-6 h-6" />,
 title: 'Ciclo Financeiro',
 description: 'Análise avançada do ciclo operacional e financeiro e os prazos médios de recebimento e estoque.'
 },
 {
 id: 'custo-capital',
 icon: <PieChart className="w-6 h-6" />,
 title: 'Custo de Capital (Ki x Ke)',
 description: 'Estresse cenários e compare o custo da dívida frente ao retorno exigido pelos sócios (WACC).'
 }
 ];

 return (
 <div className={embedded ? 'w-full pb-4' : 'max-w-6xl mx-auto w-full pb-8'}>
 {!embedded && (
 <div className="flex items-center gap-4 py-6 mb-5 border-b border-[#eef2f6]">
 <div className="card-icon card-icon-violet" style={{ width: 48, height: 48 }}>
 <BarChart3 className="w-6 h-6" />
 </div>
 <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Gestão &amp; Contábil</h2>
 </div>
 )}

 {/* 2. Grid de Cartões */}
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
 {cards.map((card, index) => (
 <div
 key={index}
 onClick={() => locked ? onBloqueado?.() : onNavigate(card.id)}
 className={`relative bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 h-full flex flex-col text-left group transition-all ${!locked ? 'cursor-pointer hover:shadow-[0_4px_12px_rgba(15,23,42,0.07)]' : ''}`}
 >
 {locked && (
 <div className="absolute inset-0 bg-white/80 backdrop-blur-[2px] rounded-2xl flex flex-col items-center justify-center z-10 gap-2">
 <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
 <Lock className="w-5 h-5 text-slate-400" />
 </div>
 <span className="label text-slate-400">Assine para acessar</span>
 </div>
 )}
 {/* Ícone Interno */}
 <div className="card-icon card-icon-violet mb-4">
 {card.icon}
 </div>

 {/* Título e Descrição */}
 <h4 className="text-[15px] font-semibold text-[var(--m3-on-surface)] mb-1.5 group-hover:text-violet-700 transition-colors">{card.title}</h4>
 <p className="text-xs text-[var(--m3-on-surface-variant)] leading-relaxed line-clamp-2 mb-5">{card.description}</p>

 {/* Rodapé do Cartão */}
 <div className="mt-auto pt-4 border-t border-[#f1f5f9] flex items-center justify-between">
 <span className="text-xs font-semibold text-[var(--m3-on-surface-variant)] transition-colors group-hover:text-violet-700">
 Acessar
 </span>
 <ArrowRight className="w-4 h-4 text-violet-600 transform transition-transform duration-200 group-hover:translate-x-1" />
 </div>
 </div>
 ))}
 </div>
 </div>
 );
}
