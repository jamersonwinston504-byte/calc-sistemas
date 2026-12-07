import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Cookie, X } from 'lucide-react';

export type CookieConsent = 'accepted' | 'declined' | null;

export function getCookieConsent(): CookieConsent {
 return localStorage.getItem('cookieConsent') as CookieConsent;
}

export function CookieNotice() {
 const [isVisible, setIsVisible] = useState(false);

 useEffect(() => {
 const consent = getCookieConsent();
 if (!consent) {
 const timer = setTimeout(() => setIsVisible(true), 1000);
 return () => clearTimeout(timer);
 }
 }, []);

 const handleConsent = (accepted: boolean) => {
 localStorage.setItem('cookieConsent', accepted ? 'accepted' : 'declined');

 // Desabilita Google Analytics se o usuário recusou
 if (!accepted && typeof window !== 'undefined') {
 (window as any)['ga-disable-G-DKS2MLWZ8V'] = true;
 }

 setIsVisible(false);
 };

 return (
 <AnimatePresence>
 {isVisible && (
 <motion.div
 initial={{ opacity: 0, y: 50 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 50 }}
 transition={{ type: "spring", damping: 25, stiffness: 200 }}
 className="fixed bottom-0 left-0 right-0 z-[100] p-4 pointer-events-none md:p-6"
 >
 <div className="max-w-4xl mx-auto bg-white border border-slate-200 p-5 md:p-6 rounded-xl shadow-2xl pointer-events-auto flex flex-col md:flex-row items-start md:items-center gap-4 md:gap-6 relative overflow-hidden">
 <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none" />

 <div className="bg-blue-50 p-3 rounded-xl shrink-0">
 <Cookie className="w-6 h-6 text-blue-600" />
 </div>

 <div className="flex-1">
 <h3 className="text-sm font-bold text-slate-900 mb-1">
 Aviso de Cookies e Privacidade
 </h3>
 <p className="text-xs text-slate-500 leading-relaxed md:pr-10">
 Utilizamos cookies essenciais para o funcionamento do site e cookies analíticos para melhorar sua experiência.
 Você pode aceitar ou recusar os cookies não essenciais. Consulte nossa Política de Privacidade para mais detalhes.
 </p>
 </div>

 <div className="flex w-full md:w-auto mt-2 md:mt-0 gap-3 shrink-0">
 <button
 onClick={() => handleConsent(false)}
 className="w-full md:w-auto flex items-center justify-center gap-2 border border-slate-300 hover:bg-slate-50 text-slate-700 py-2.5 px-5 rounded-lg font-bold text-xs transition-colors"
 >
 Recusar
 </button>
 <button
 onClick={() => handleConsent(true)}
 className="w-full md:w-auto flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-6 rounded-lg font-bold text-xs transition-colors shadow-sm"
 >
 Aceitar Todos
 </button>
 <button
 onClick={() => setIsVisible(false)}
 className="absolute top-4 right-4 md:static md:p-2 text-slate-400 hover:text-slate-600 transition-colors"
 aria-label="Fechar"
 >
 <X size={16} className="md:w-5 md:h-5" />
 </button>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 );
}
