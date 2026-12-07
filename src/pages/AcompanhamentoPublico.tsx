import { useState, useEffect } from 'react';
import { db } from '../services/firebase';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { Processo } from '../types';
import { motion } from 'motion/react';
import { 
 CheckCircle2, Circle, User, Building2, 
 Phone, Mail, ArrowRight, ShieldCheck, Zap, Calendar
} from 'lucide-react';

export default function AcompanhamentoPublico() {
 const [loading, setLoading] = useState(true);
 const [processo, setProcesso] = useState<Processo | null>(null);
 const [cliente, setCliente] = useState<any>(null);
 const [officeData, setOfficeData] = useState<any>(null);
 const [officeLogo, setOfficeLogo] = useState<string | null>(null);
 const [error, setError] = useState<string | null>(null);

 useEffect(() => {
 const fetchFullData = async () => {
 const token = window.location.pathname.split('/').filter(Boolean).pop();

 console.log('[Depuração] Iniciando busca. Token extraído:', token);

 if (!token || token === 'processo') {
 setError('Token inválido ou não fornecido.');
 setLoading(false);
 return;
 }

 try {
 // 1. Buscar o processo pelo Token
 console.log('[Depuração] Consultando Firestore por publicToken ==', token);
 const q = query(collection(db, 'processos'), where('publicToken', '==', token));
 const querySnap = await getDocs(q);

 if (querySnap.empty) {
 console.warn('[Depuração] Nenhum documento encontrado com este token no Firestore.');
 setError('Processo não encontrado ou link expirado (Erro: 404).');
 setLoading(false);
 return;
 }

 const docSnap = querySnap.docs[0];
 console.log('[Depuração] Sucesso! Processo encontrado no Firestore. ID:', docSnap.id);
 const procData = { id: docSnap.id, ...docSnap.data() } as Processo;
 
 // 1.5. Verificar Expiração
 if (procData.publicExpiresAt) {
 const expireDate = new Date(procData.publicExpiresAt);
 if (new Date() > expireDate) {
 console.warn('[Depuração] O link expirou em:', procData.publicExpiresAt);
 setError('Este link de acompanhamento expirou (prazo de 60 dias após a conclusão).');
 setLoading(false);
 return;
 }
 }

 setProcesso(procData);

 // 2. Buscar dados do Cliente
 if (procData.clienteId) {
 try {
 const cliSnap = await getDoc(doc(db, 'clientes', procData.clienteId));
 if (cliSnap.exists()) {
 setCliente(cliSnap.data());
 console.log('[Depuração] Cliente carregado:', cliSnap.data().nome_empresa);
 }
 } catch (e: any) {
 console.warn('[Depuração] Falha de permissão ao buscar dados do cliente vinculado:', e.code);
 }
 }

 // 3. Buscar o Office Data (Whitelabel)
 if (procData.userId) {
 try {
 const userSnap = await getDoc(doc(db, 'usuarios', procData.userId));
 if (userSnap.exists()) {
 const userData = userSnap.data();
 setOfficeData(userData.officeData);
 setOfficeLogo(userData.officeLogo || null);
 console.log('[Depuração] Whitelabel carregado:', userData.officeData?.companyName);
 }
 } catch (e: any) {
 console.warn('[Depuração] Falha de permissão ao buscar dados do escritório/whitelabel:', e.code);
 }
 }

 setLoading(false);
 } catch (err: any) {
 console.error('[Depuração] ERRO CRÍTICO NA BUSCA:', err);
 if (err.code === 'permission-denied') {
 setError('Acesso negado pelo servidor (Erro: 403). Entre em contato com seu contador.');
 } else {
 setError(`Erro técnico na sincronização: ${err.message || 'Verifique sua conexão.'}`);
 }
 setLoading(false);
 }
 };

 fetchFullData();
 }, []);

 if (loading) {
 return (
 <div className="min-h-screen flex items-center justify-center bg-white">
 <div className="flex flex-col items-center gap-4">
 <div className="size-12 border-4 border-blue-600/20 border-t-blue-600 rounded-full animate-spin"></div>
 <p className="text-sm font-bold text-slate-400 animate-pulse">Sincronizando Dados...</p>
 </div>
 </div>
 );
 }

 if (error || !processo) {
 return (
 <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
 <motion.div 
 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
 className="max-w-md w-full bg-white rounded-xl p-10 shadow-2xl shadow-slate-200 border border-slate-100 text-center"
 >
 <div className="size-20 bg-rose-50 rounded-xl flex items-center justify-center mx-auto mb-8 text-rose-500">
 <ShieldCheck size={40} />
 </div>
 <h1 className="text-2xl font-bold text-slate-900 mb-3 ">Link Indisponível</h1>
 <p className="text-slate-500 text-sm leading-relaxed mb-6 font-medium">
 {error || 'O link pode ter expirado ou o processo foi arquivado pelo seu contador.'}
 </p>
 <div className="p-4 bg-slate-50 rounded-xl mb-8 text-[10px] text-slate-400 font-bold leading-relaxed">
 Dica: Se você acabou de receber o link, peça ao seu contador para salvar as alterações do processo no sistema.
 </div>
 <button 
 onClick={() => window.location.href = 'https://calcsistemas.com.br'}
 className="w-full bg-slate-950 text-white font-bold py-5 rounded-lg hover:bg-slate-800 transition-all shadow-lg active:scale-95"
 >
 Saber mais sobre o Calc
 </button>
 </motion.div>
 </div>
 );
 }

 const etapasConcluidas = processo.etapas?.filter(e => e.concluido).length || 0;
 const totalEtapas = processo.etapas?.length || 1;
 const percentual = Math.round((etapasConcluidas / totalEtapas) * 100);

 return (
 <div className="min-h-screen bg-[#FDFDFD] text-slate-900 font-sans pb-24 selection:bg-blue-100">
 <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-slate-100 px-6 py-4">
 <div className="max-w-2xl mx-auto flex items-center justify-between">
 <div className="flex items-center gap-3">
 {officeLogo ? (
 <img src={officeLogo} alt={officeData?.companyName} className="h-9 w-auto object-contain" />
 ) : (
 <div className="size-9 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-lg">
 {officeData?.companyName?.charAt(0) || 'C'}
 </div>
 )}
 <div>
 <h3 className="text-sm font-bold text-slate-900 leading-tight ">
 {officeData?.companyName || 'Escritório Contábil'}
 </h3>
 <p className="text-[10px] font-bold text-blue-600 ">Portal do Cliente</p>
 </div>
 </div>
 <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-600 px-3 py-1.5 rounded-lg text-[10px] font-bold border border-emerald-100/50">
 <Zap size={12} fill="currentColor" /> Online
 </div>
 </div>
 </header>

 <main className="px-6 py-8 max-w-2xl mx-auto space-y-8">
 <motion.section 
 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
 className="relative overflow-hidden bg-white rounded-xl p-8 border border-slate-200 shadow-sm"
 >
 <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
 <div className="space-y-4">
 <div className="space-y-1">
 <p className="text-slate-400 text-[9px] font-bold leading-none">
 Acompanhamento vinculado a {cliente?.nome_empresa || cliente?.nome || 'Cliente'}
 </p>
 <h1 className="text-2xl font-bold leading-tight text-slate-900 ">
 {processo.titulo}
 </h1>
 </div>
 <div className="flex items-center gap-4 text-slate-400 text-[10px] font-bold ">
 <div className="flex items-center gap-1.5"><Calendar size={12} className="text-blue-500" /> Atualizado {new Date().toLocaleDateString('pt-BR')}</div>
 <div className="flex items-center gap-1.5 text-emerald-500"><ShieldCheck size={12} /> Link Seguro</div>
 </div>
 </div>
 <div className="relative size-24 shrink-0 flex items-center justify-center">
 <svg className="size-full transform -rotate-90">
 <circle cx="48" cy="48" r="40" stroke="currentColor" strokeWidth="8" fill="transparent" className="text-slate-100" />
 <motion.circle
 cx="48" cy="48" r="40" stroke="currentColor" strokeWidth="8" fill="transparent"
 strokeDasharray="251" initial={{ strokeDashoffset: 251 }}
 animate={{ strokeDashoffset: 251 - (251 * percentual) / 100 }}
 transition={{ duration: 1.5, ease: "easeOut" }} className="text-blue-600"
 />
 </svg>
 <div className="absolute inset-0 flex flex-col items-center justify-center">
 <span className="text-lg font-bold text-slate-900">{percentual}%</span>
 </div>
 </div>
 </div>
 </motion.section>

 <section className="space-y-6">
 <div className="flex items-center justify-between">
 <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
 Linha do Tempo <span className="text-slate-300">/</span> {totalEtapas} Etapas
 </h2>
 </div>
 <div className="space-y-4 relative">
 <div className="absolute left-6 top-8 bottom-8 w-0.5 bg-slate-100"></div>
 {processo.etapas?.map((etapa, idx) => {
 const prevDone = idx === 0 || processo.etapas![idx-1].concluido;
 const isCurrent = !etapa.concluido && prevDone;
 return (
 <motion.div 
 key={idx} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.1 }}
 className={`relative pl-14 p-6 rounded-xl border transition-all ${
 etapa.concluido ? 'bg-white border-slate-100' : isCurrent ? 'bg-slate-50 border-blue-200 shadow-sm ring-1 ring-blue-100/20' : 'bg-transparent border-transparent grayscale opacity-50'
 }`}
 >
 <div className={`absolute left-4 top-6 size-5 rounded-full z-10 flex items-center justify-center transition-colors ${
 etapa.concluido ? 'bg-emerald-500 text-white' : isCurrent ? 'bg-blue-600 text-white animate-pulse' : 'bg-slate-200 text-white'
 }`}>
 {etapa.concluido ? <CheckCircle2 size={14} /> : <Circle size={10} fill="currentColor" />}
 </div>
 <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
 <div className="space-y-1">
 <h3 className={`text-sm font-bold leading-tight ${etapa.concluido ? 'text-slate-400 line-through decoration-2' : 'text-slate-900'}`}>{etapa.titulo}</h3>
 <p className="text-xs text-slate-500 font-medium leading-relaxed max-w-sm">{etapa.instrucoes || 'Processo em execução conforme cronograma técnico.'}</p>
 </div>
 </div>
 </motion.div>
 );
 })}
 </div>
 </section>

 <footer className="pt-10 border-t border-slate-100">
 <div className="bg-white rounded-xl p-8 border border-slate-200 text-center space-y-4 shadow-sm">
 <p className="text-xs text-slate-500 font-bold italic">Dúvidas sobre o seu processo? Entre em contato.</p>
 <div className="grid grid-cols-2 gap-3">
 <a 
 href={`tel:${(officeData?.phone || officeData?.telefone || '').replace(/\D/g, '')}`} 
 className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-900 text-xs font-bold transition-all ${!(officeData?.phone || officeData?.telefone) && 'opacity-50 pointer-events-none'}`}
 >
 <Phone size={14} /> Ligar
 </a>
 <a 
 href={`https://wa.me/${((officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '').startsWith('55') ? '' : '55')}${(officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '')}?text=${encodeURIComponent('Olá! Gostaria de falar sobre o acompanhamento do meu processo.')}`} 
 target="_blank" 
 className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-all shadow-sm ${!(officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '') && 'opacity-50 pointer-events-none'}`}
 >
 <Mail size={14} /> WhatsApp
 </a>
 </div>
 </div>
 </footer>
 </main>

 <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-48px)] max-w-2xl bg-white/95 backdrop-blur-md p-3 rounded-xl shadow-lg flex items-center justify-between border border-slate-200 no-print">
 <div className="pl-2">
 <p className="text-[8px] font-bold text-blue-600 mb-0.5">Tecnologia por</p>
 <h5 className="text-slate-900 font-bold text-xs ">Calc Sistemas <span className="text-[10px] font-medium opacity-30">/ v21</span></h5>
 </div>
 <button onClick={() => window.print()} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg text-[10px] font-bold transition-all flex items-center gap-2 shadow-sm">
 Imprimir <ArrowRight size={14} />
 </button>
 </div>
 </div>
 );
}
