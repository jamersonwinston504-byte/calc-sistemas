import { Page } from '../types';

interface FooterProps {
 onNavigate?: (page: Page) => void;
}

const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
 return (
 <footer className="bg-slate-900 pt-16 pb-10 px-6 lg:px-10 border-t border-white/5 font-inter">
 <div className="max-w-[1200px] mx-auto">
 {/* Grid Principal */}
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr] gap-8 lg:gap-12 pb-12 border-b border-white/5">
 {/* Coluna 1: Marca */}
 <div>
 <img src="/logo1.svg?v=2" alt="Calc" className="h-8 w-auto mb-4" />
 <p className="text-sm text-slate-400 leading-relaxed max-w-[260px] mt-3">
 A plataforma de cálculos contábeis que multiplica os honorários dos escritórios modernos.
 </p>
 </div>

 {/* Coluna 2: Navegação */}
 <div>
 <div className="text-[11px] font-bold text-white mb-5">
 Navegação
 </div>
 <ul className="flex flex-col gap-2.5">
 {[
 { label: 'Início', action: () => { onNavigate?.('login'); window.scrollTo({ top: 0, behavior: 'smooth' }); } },
 { label: 'Módulos', action: () => onNavigate?.('funcionalidades') },
 { label: 'Como funciona', action: () => onNavigate?.('como-funciona') },
 { label: 'Planos', action: () => { onNavigate?.('login'); setTimeout(() => document.getElementById('planos')?.scrollIntoView({ behavior: 'smooth' }), 100); } },
 { label: 'Contato', action: () => onNavigate?.('contato') },
 ].map(({ label, action }) => (
 <li key={label}>
 <button
 onClick={action}
 className="text-sm text-slate-400 hover:text-slate-300 transition-colors bg-transparent border-none p-0 cursor-pointer text-left"
 >
 {label}
 </button>
 </li>
 ))}
 </ul>
 </div>

 {/* Coluna 3: Suporte */}
 <div>
 <div className="text-[11px] font-bold text-white mb-5">
 Suporte
 </div>
 <ul className="flex flex-col gap-2.5">
 {[
 { label: 'Central de Ajuda', action: () => onNavigate?.('central-ajuda') },
 { label: 'Guias e Manuais', action: () => onNavigate?.('guias-manuais') },
 { label: 'Base Jurídica', action: () => onNavigate?.('base-juridica') },
 ].map(({ label, action }) => (
 <li key={label}>
 <button
 onClick={action}
 className="text-sm text-slate-400 hover:text-slate-300 transition-colors bg-transparent border-none p-0 cursor-pointer text-left"
 >
 {label}
 </button>
 </li>
 ))}
 </ul>
 </div>

 {/* Coluna 4: Jurídico */}
 <div>
 <div className="text-[11px] font-bold text-white mb-5">
 Jurídico
 </div>
 <ul className="flex flex-col gap-2.5">
 {[
 { label: 'Termos de Uso', action: () => onNavigate?.('termos') },
 { label: 'Política de Privacidade', action: () => onNavigate?.('privacidade') },
 { label: 'LGPD', action: () => onNavigate?.('privacidade') },
 ].map(({ label, action }) => (
 <li key={label}>
 <button
 onClick={action}
 className="text-sm text-slate-400 hover:text-slate-300 transition-colors bg-transparent border-none p-0 cursor-pointer text-left"
 >
 {label}
 </button>
 </li>
 ))}
 </ul>
 </div>
 </div>

 {/* Rodapé: copyright */}
 <div className="flex flex-col md:flex-row justify-between items-center pt-8 gap-4">
 <div className="text-xs text-slate-700">
 © 2026 Calc. Todos os direitos reservados.
 </div>
 <div className="text-xs text-slate-700">
 Feito com ❤️ para contadores brasileiros
 </div>
 </div>
 </div>
 </footer>
 );
};

export default Footer;

