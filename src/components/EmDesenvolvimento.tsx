import { ArrowLeft, Wrench } from 'lucide-react';
import { Page } from '../types';

interface EmDesenvolvimentoProps {
 titulo: string;
 onNavigate: (page: Page) => void;
}

export default function EmDesenvolvimento({ titulo, onNavigate }: EmDesenvolvimentoProps) {
 return (
 <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-8">
 <div className="w-20 h-20 bg-blue-50 rounded-xl flex items-center justify-center mb-6">
 <Wrench size={36} className="text-blue-500" strokeWidth={1.5} />
 </div>

 <h2 className="text-2xl font-bold text-slate-900 mb-3">
 Estamos preparando algo incrível para você!
 </h2>

 <p className="text-slate-500 text-sm font-medium max-w-md leading-relaxed mb-8">
 O módulo <span className="font-bold text-slate-700">{titulo}</span> está em fase final de
 desenvolvimento e estará disponível em breve para assinantes do{' '}
 <span className="font-bold text-blue-600">Plano Consultor</span> ou{' '}
 <span className="font-bold text-blue-600">Escritório</span>.
 </p>

 <button
 onClick={() => onNavigate('dashboard')}
 className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-3 rounded-xl transition-all text-sm shadow-sm shadow-blue-500/20"
 >
 <ArrowLeft size={16} />
 Voltar para o Painel
 </button>
 </div>
 );
}
