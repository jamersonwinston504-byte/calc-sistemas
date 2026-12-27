import React from 'react';
import {
 Receipt,
 Calculator,
 MapPin,
 ArrowLeftRight,
 Layers,
 Building2,
 TrendingUp,
 FileSpreadsheet,
 ArrowRight,
 Lock,
 Landmark
} from 'lucide-react';

interface PainelFiscalProps {
 onNavigate: (page: string) => void;
 locked?: boolean;
 onBloqueado?: () => void;
 embedded?: boolean;
}

export function PainelFiscal({ onNavigate, locked, onBloqueado, embedded = false }: PainelFiscalProps) {
 const cards = [
 {
 id: 'icms-st',
 icon: <Layers className="w-6 h-6" />,
 title: 'ICMS-ST (Subst. Tributária)',
 description: 'Cálculo do ICMS-ST com MVA e alíquotas internas/externas.'
 },
 {
 id: 'icms-antecipado',
 icon: <MapPin className="w-6 h-6" />,
 title: 'ICMS Antecipado',
 description: 'Cálculo de antecipação do ICMS para o estado de Alagoas.'
 },
 {
 id: 'difal',
 icon: <ArrowLeftRight className="w-6 h-6" />,
 title: 'DIFAL Não Contribuinte',
 description: 'Cálculo do Diferencial de Alíquota para operações interestaduais.'
 },
 {
 id: 'simples-nacional',
 icon: <Calculator className="w-6 h-6" />,
 title: 'Simples Nacional',
 description: 'Verifique o enquadramento e calcule as alíquotas do regime Simples Nacional.'
 },
 {
 id: 'simples-vs-presumido',
 icon: <ArrowLeftRight className="w-6 h-6" />,
 title: 'Simples vs. Lucro Presumido',
 description: 'Compare seu cenário entre os dois regimes e descubra a melhor opção tributária.'
 },
 {
 id: 'iss',
 icon: <Receipt className="w-6 h-6" />,
 title: 'Imposto Sobre Serviços (ISS)',
 description: 'Calcule o valor do ISS a recolher sobre a prestação de serviços.'
 },
 {
 id: 'icms-normal-al',
 icon: <FileSpreadsheet className="w-6 h-6" />,
 title: 'Apuração de ICMS Normal',
 description: 'Demonstrativo mensal de apuração do ICMS Normal para o estado de Alagoas.'
 },
 {
 id: 'lucro-real-trimestral',
 icon: <TrendingUp className="w-6 h-6" />,
 title: 'Lucro Real (Federal)',
 description: 'Apuração de tributos federais no regime de Lucro Real (não cumulativo).'
 },
 {
 id: 'lucro-presumido',
 icon: <Building2 className="w-6 h-6" />,
 title: 'Lucro Presumido (Federal)',
 description: 'Cálculo de IRPJ, CSLL, PIS e COFINS no regime de Lucro Presumido.'
 },
 {
 id: 'planejamento-anual',
 icon: <Landmark className="w-6 h-6" />,
 title: 'Planejamento Tributário Anual',
 description: 'Compare e decida frente a Receita Bruta acumulada os impostos reais entre SN, Presumido e Real.'
 }
 ];

 return (
 <div className={embedded ? 'w-full pb-4' : 'max-w-6xl mx-auto w-full pb-8'}>
 {!embedded && (
 <div className="flex items-center gap-4 py-6 mb-5 border-b border-[#eef2f6]">
 <div className="card-icon card-icon-green" style={{ width: 48, height: 48 }}>
 <Receipt className="w-6 h-6" />
 </div>
 <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Fiscal &amp; Tributário</h2>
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
 <div className="card-icon card-icon-green mb-4">
 {card.icon}
 </div>

 {/* Título e Descrição */}
 <h4 className="text-[15px] font-semibold text-[var(--m3-on-surface)] mb-1.5 group-hover:text-emerald-700 transition-colors">{card.title}</h4>
 <p className="text-xs text-[var(--m3-on-surface-variant)] leading-relaxed line-clamp-2 mb-5">{card.description}</p>

 {/* Rodapé do Cartão */}
 <div className="mt-auto pt-4 border-t border-[#f1f5f9] flex items-center justify-between">
 <span className="text-xs font-semibold text-[var(--m3-on-surface-variant)] transition-colors group-hover:text-emerald-700">
 Acessar
 </span>
 <ArrowRight className="w-4 h-4 text-emerald-600 transform transition-transform duration-200 group-hover:translate-x-1" />
 </div>
 </div>
 ))}
 </div>
 </div>
 );
}
