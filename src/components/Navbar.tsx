import React, { useEffect, useState } from 'react';
import { Page } from '../types';

interface NavbarProps {
 onLogin: () => void;
 onStart: () => void;
 onNavigate: (page: Page) => void;
 onNavigateToModules: () => void;
}

const Navbar: React.FC<NavbarProps> = ({
 onLogin,
 onStart,
 onNavigate,
 onNavigateToModules
}) => {
 const [scrolled, setScrolled] = useState(false);

 useEffect(() => {
 const handleScroll = () => setScrolled(window.pageYOffset > 10);
 window.addEventListener('scroll', handleScroll, { passive: true });
 return () => window.removeEventListener('scroll', handleScroll);
 }, []);

 return (
 <nav className={`fixed top-0 inset-x-0 z-[100] h-16 flex items-center justify-between px-6 lg:px-10 bg-white/90 backdrop-blur-md border-b border-slate-200 transition-all ${scrolled ? 'shadow-sm' : ''}`}>
 {/* Logo */}
 <button
 onClick={() => onNavigate('login')}
 className="bg-transparent border-none cursor-pointer p-0 leading-none text-left flex items-center"
 >
 <img src="/logo.svg?v=2" alt="Calc" className="h-[32px] md:h-[38px] w-auto" />
 </button>

 {/* Links Centro */}
 <div className="hidden md:flex items-center gap-8">
 {[
 { label: 'Início', action: () => { onNavigate('login'); window.scrollTo({ top: 0, behavior: 'smooth' }); } },
 { label: 'Módulos', action: onNavigateToModules },
 { label: 'Como funciona', action: () => onNavigate('como-funciona') },
 { label: 'Planos', action: () => { onNavigate('login'); setTimeout(() => document.getElementById('planos')?.scrollIntoView({ behavior: 'smooth' }), 100); } },
 { label: 'Contato', action: () => onNavigate('contato') },
 ].map(({ label, action }) => (
 <button
 key={label}
 onClick={action}
 className="bg-transparent border-none cursor-pointer text-sm font-bold text-slate-600 py-1 transition-colors hover:text-slate-900"
 >
 {label}
 </button>
 ))}
 </div>

 {/* Ações Direita */}
 <div className="flex items-center gap-3">
 <button
 onClick={onLogin}
 className="hidden sm:block btn btn-ghost"
 >
 Entrar
 </button>
 <button
 onClick={onStart}
 className="btn btn-primary"
 >
 Testar Grátis &rarr;
 </button>
 </div>
 </nav>
 );
};

export default Navbar;

