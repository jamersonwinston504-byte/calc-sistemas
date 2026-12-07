import React from 'react';
import { formatCurrency } from '../utils/calculosTributarios';

interface BarChartProps {
 results: any;
}

export function ComparativeBarChart({ results }: BarChartProps) {
 if (!results) return null;

 const validRegimes = [
 { key: 'simples', label: 'Simples Nacional', hide: results.simples.total === Infinity },
 { key: 'presumido', label: 'Lucro Presumido', hide: false },
 { key: 'real', label: 'Lucro Real', hide: !results.real }
 ].filter(r => !r.hide);

 const maxTotal = Math.max(...validRegimes.map(r => results[r.key].total));
 const heightStr = "280px";

 const renderBlocks = (regimeResult: any, regimeKey: string) => {
 if (regimeKey === 'simples') {
 return (
 <>
 <div
 className="w-full bg-blue-500 rounded-b-md tooltip-trigger group/block relative transition-all"
 style={{ height: `${(regimeResult.das / regimeResult.total) * 100}%` }}
 >
 <div className="tooltip opacity-0 group-hover/block:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
 DAS: {formatCurrency(regimeResult.das)} ({((regimeResult.das / regimeResult.total) * 100).toFixed(1)}%)
 </div>
 </div>
 {regimeResult.inssPatronal > 0 && (
 <div
 className="w-full bg-indigo-500 tooltip-trigger group/block relative transition-all"
 style={{ height: `${(regimeResult.inssPatronal / regimeResult.total) * 100}%` }}
 >
 <div className="tooltip opacity-0 group-hover/block:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
 INSS Patr: {formatCurrency(regimeResult.inssPatronal)} ({((regimeResult.inssPatronal / regimeResult.total) * 100).toFixed(1)}%)
 </div>
 </div>
 )}
 </>
 );
 }

 // Lucro Presumido e Real
 return (
 <>
 <div
 className="w-full bg-blue-600 rounded-b-md tooltip-trigger group/block relative transition-all"
 style={{ height: `${((regimeResult.irpj + regimeResult.csll) / regimeResult.total) * 100}%` }}
 >
 <div className="tooltip opacity-0 group-hover/block:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
 IRPJ/CSLL: {formatCurrency(regimeResult.irpj + regimeResult.csll)} ({(((regimeResult.irpj + regimeResult.csll) / regimeResult.total) * 100).toFixed(1)}%)
 </div>
 </div>
 <div
 className="w-full bg-cyan-500 tooltip-trigger group/block relative transition-all"
 style={{ height: `${(regimeResult.piscofins / regimeResult.total) * 100}%` }}
 >
 <div className="tooltip opacity-0 group-hover/block:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
 PIS/COFINS: {formatCurrency(regimeResult.piscofins)} ({((regimeResult.piscofins / regimeResult.total) * 100).toFixed(1)}%)
 </div>
 </div>
 <div
 className="w-full bg-teal-400 tooltip-trigger group/block relative transition-all"
 style={{ height: `${(regimeResult.icmsiss / regimeResult.total) * 100}%` }}
 >
 <div className="tooltip opacity-0 group-hover/block:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
 ICMS/ISS: {formatCurrency(regimeResult.icmsiss)} ({((regimeResult.icmsiss / regimeResult.total) * 100).toFixed(1)}%)
 </div>
 </div>
 {regimeResult.inssPatronal > 0 && (
 <div
 className="w-full bg-indigo-500 tooltip-trigger group/block relative transition-all"
 style={{ height: `${(regimeResult.inssPatronal / regimeResult.total) * 100}%` }}
 >
 <div className="tooltip opacity-0 group-hover/block:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
 INSS Patr: {formatCurrency(regimeResult.inssPatronal)} ({((regimeResult.inssPatronal / regimeResult.total) * 100).toFixed(1)}%)
 </div>
 </div>
 )}
 </>
 );
 };

 return (
 <div className="mt-6 flex justify-around items-end" style={{ height: heightStr }}>
 {validRegimes.map((regime) => {
 const hPct = (results[regime.key].total / maxTotal) * 100;
 const isWinner = results.vencedor === regime.label;

 return (
 <div key={regime.key} className="flex flex-col items-center w-1/4 h-full">
 <div className="text-[10px] font-bold text-slate-500 mb-2 truncate max-w-full px-1">{formatCurrency(results[regime.key].total)}</div>
 <div className="w-16 relative flex flex-col justify-end" style={{ height: '100%' }}>
 <div 
 className={`w-full flex w-full relative flex-col-reverse rounded-t-lg transition-all border-b-0
 ${isWinner ? 'border-2 border-blue-500 shadow-xl' : 'opacity-70 grayscale-[20%] hover:grayscale-0'}`}
 style={{ height: `${hPct}%` }}
 >
 {renderBlocks(results[regime.key], regime.key)}
 </div>
 </div>
 <div className="mt-4 text-center">
 <span className={`text-[10px] font-bold whitespace-nowrap ${isWinner ? 'text-blue-600' : 'text-slate-500'}`}>
 {regime.label}
 </span>
 </div>
 </div>
 );
 })}
 </div>
 );
}
