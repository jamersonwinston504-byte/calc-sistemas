import React, { useState, useMemo } from 'react';
import { ArrowRight, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, createUserWithEmailAndPassword, updateProfile, sendPasswordResetEmail } from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, getDocs, collection, query, where, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { STRIPE_PRICES } from '../config/stripe';

type SessionEntry = { token: string; loginAt: number };

const ESCRITORIO_PRICE_ID = STRIPE_PRICES.escritorio;

const generateSessionToken = () =>
 (typeof crypto !== 'undefined' && crypto.randomUUID)
 ? crypto.randomUUID()
 : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Determina o limite de sessões simultâneas do usuário */
const getMaxSessions = async (uid: string, planoAtual: string): Promise<number> => {
 if (planoAtual === 'escritorio') return 3;
 try {
 const subsSnap = await getDocs(
 query(collection(db, `customers/${uid}/subscriptions`), where('status', '==', 'active'))
 );
 if (!subsSnap.empty) {
 const sub = subsSnap.docs[0].data();
 const priceId = sub.items?.data?.[0]?.price?.id || sub.price?.id || '';
 if (sub.role === 'escritorio' || priceId === ESCRITORIO_PRICE_ID) return 3;
 }
 } catch (err) { console.error('Erro ao consultar assinatura para limite de sessões:', err); }
 return 1;
};

/** Grava a nova sessão no Firestore e no localStorage, respeitando o limite do plano */
const writeSessionEntry = async (uid: string) => {
 const token = generateSessionToken();
 // Atualiza local ANTES do Firestore para o listener do AuthContext não ejetar a sessão
 localStorage.setItem(`calc_session_${uid}`, token);

 const userRef = doc(db, 'usuarios', uid);
 const snap = await getDoc(userRef);
 const data = snap.data() || {};
 const maxSessions = await getMaxSessions(uid, data.planoAtual || '');
 const current: SessionEntry[] = Array.isArray(data.sessions) ? data.sessions : [];

 const updated = [...current, { token, loginAt: Date.now() }].slice(-maxSessions);
 await setDoc(userRef, { sessions: updated }, { merge: true });
};

interface LoginProps {
 onLogin: () => void;
 onBack?: () => void;
 isClientPortal?: boolean;
}

/* ── SVG Google ── */
const GoogleIcon = () => (
 <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
 <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
 <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
 <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
 <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
 </svg>
);

const Login: React.FC<LoginProps> = ({ onLogin, onBack, isClientPortal }) => {
 const [email, setEmail] = useState('');
 const [password, setPassword] = useState('');
 const [name, setName] = useState('');
 const [isRegistering, setIsRegistering] = useState(false);
 const [error, setError] = useState('');
 const [isLoading, setIsLoading] = useState(false);
 const [resetSent, setResetSent] = useState(false);
 const [showPassword, setShowPassword] = useState(false);

 const handleResetPassword = async () => {
 if (!email.trim()) {
 setError('Digite seu e-mail acima para receber o link de redefinição.');
 return;
 }
 try {
 await sendPasswordResetEmail(auth, email.trim());
 setResetSent(true);
 setError('');
 setTimeout(() => setResetSent(false), 5000);
 } catch {
 setError('Não foi possível enviar o e-mail. Verifique o endereço e tente novamente.');
 }
 };

 const depoimentos = useMemo(() => [
 {
 texto: "Desde que adotei o Calc, consigo entregar relatórios profissionais em minutos. Meus clientes perceberam a diferença — e aceitaram o reajuste de honorários sem objeção.",
 nome: "Rafael Moreira",
 iniciais: "RM",
 cargo: "Contador Consultivo · São Paulo, SP",
 gradient: "from-blue-600 to-blue-800"
 },
 {
 texto: "O comparativo Simples vs. Lucro Presumido que eu fazia em 2 horas numa planilha, agora sai em 30 segundos. O cliente recebe na hora e fecha o contrato no mesmo dia.",
 nome: "Carla Mendonça",
 iniciais: "CM",
 cargo: "Contadora Tributarista · Belo Horizonte, MG",
 gradient: "from-emerald-600 to-teal-600"
 },
 {
 texto: "A rescisão trabalhista era meu maior medo de errar. Com o Calc, calculo tudo com segurança jurídica e ainda gero o relatório white-label com a logo do escritório.",
 nome: "Fernando Alves",
 iniciais: "FA",
 cargo: "Contador Trabalhista · Curitiba, PR",
 gradient: "from-violet-600 to-purple-600"
 },
 {
 texto: "Minha equipe de 3 pessoas usa o Calc simultaneamente. Cada um no seu módulo, sem conflito. A produtividade do escritório dobrou em dois meses.",
 nome: "Juliana Costa",
 iniciais: "JC",
 cargo: "Sócia-Gerente · Recife, PE",
 gradient: "from-orange-600 to-amber-600"
 },
 {
 texto: "O DRE Gerencial do Calc é absurdamente bom. Entrego análises de gestão que meus clientes nunca tiveram — e cobro honorários consultivos por isso.",
 nome: "Marcos Tavares",
 iniciais: "MT",
 cargo: "Contador Gerencial · Porto Alegre, RS",
 gradient: "from-rose-600 to-pink-600"
 },
 {
 texto: "Cheguei a perder clientes por demora na entrega. Hoje, com o Calc, faço em minutos o que levava dias. Recuperei a confiança e a carteira de clientes cresceu 40%.",
 nome: "Patrícia Lima",
 iniciais: "PL",
 cargo: "Contadora Autônoma · Fortaleza, CE",
 gradient: "from-cyan-600 to-blue-600"
 }
 ], []);

 const depoimentoAtual = useMemo(() => depoimentos[Math.floor(Math.random() * depoimentos.length)], [depoimentos]);

 const handleSubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 setError('');
 setIsLoading(true);
 if (isRegistering) {
 try {
 if (!name.trim()) throw new Error('O nome é obrigatório para o cadastro.');
 const userCredential = await createUserWithEmailAndPassword(auth, email, password);
 await updateProfile(userCredential.user, { displayName: name });

 // Criar documento do usuário no Firestore
 await setDoc(doc(db, 'usuarios', userCredential.user.uid), {
 nome: name, email,
 role: 'admin',
 dataCriacao: serverTimestamp(),
 sessions: [],
 });

 // Verificação de e-mail desativada — conta ativada imediatamente
 } catch (err: any) {
 if (err.code === 'auth/email-already-in-use') {
 setError('Este e-mail já está cadastrado. Faça login ou recupere sua senha.');
 } else {
 setError(err.message || 'Falha ao criar a conta. Verifique os dados.');
 }
 }
 } else {
 try {
 const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
 await writeSessionEntry(cred.user.uid);
 onLogin();
 } catch (err: any) {
 console.error('Login error detail:', err);
 if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
 setError('E-mail ou senha incorretos. Verifique os dados e tente novamente.');
 } else if (err.code === 'auth/too-many-requests') {
 setError('Muitas tentativas sem sucesso. Sua conta foi temporariamente bloqueada. Tente novamente em alguns minutos.');
 } else if (err.code === 'auth/network-request-failed') {
 setError('Falha de conexão. Verifique sua internet.');
 } else {
 setError(`Ocorreu um erro inesperado (${err.code || 'erro de rede'}). Por favor, recarregue a página.`);
 }
 }
 }
 setIsLoading(false);
 };

 const handleGoogleLogin = async () => {
 if (isLoading) return;
 try {
 setIsLoading(true);
 setError('');
 const result = await signInWithPopup(auth, new GoogleAuthProvider());
 const user = result.user;
 // Cria o documento do usuário se ainda não existir (ex: primeiro login com Google)
 const userRef = doc(db, 'usuarios', user.uid);
 const userSnap = await getDoc(userRef);
 if (!userSnap.exists()) {
 const newToken = generateSessionToken();
 // Local manual set antes do Firestore
 localStorage.setItem(`calc_session_${user.uid}`, newToken);

 await setDoc(userRef, {
 nome: user.displayName ?? '',
 email: user.email ?? '',
 role: 'admin',
 dataCriacao: serverTimestamp(),
 sessions: [{ token: newToken, loginAt: Date.now() }],
 });
 } else {
 await writeSessionEntry(user.uid);
 }
 onLogin();
 } catch (err: any) {
 console.error('Google auth error:', err?.code, err?.message);
 if (
 err?.code === 'auth/cancelled-popup-request' ||
 err?.code === 'auth/popup-closed-by-user'
 ) {
 // Popup cancelado ou fechado antes de concluir — sem mensagem de erro
 return;
 } else if (err?.code === 'auth/popup-blocked') {
 setError('Popup bloqueado pelo navegador. Permita popups para este site e tente novamente.');
 } else if (err?.code === 'auth/unauthorized-domain') {
 setError('Domínio não autorizado no Firebase. Contate o suporte.');
 } else {
 setError(`Falha ao autenticar com o Google. (${err?.code || 'erro desconhecido'})`);
 }
 } finally {
 setIsLoading(false);
 }
 };

 return (
 <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 font-sans bg-white">
 {/* ── PAINEL ESQUERDO: FORMULÁRIO ── */}
 <div className="flex flex-col justify-between p-8 md:p-12 lg:p-16 overflow-y-auto">
 <div className="w-full max-w-[420px] mx-auto">
 {/* Logo Badge – desktop */}
 <div className="hidden lg:flex items-center gap-4 mb-8">
 <img src="/logo.svg?v=2" alt="Calc" className="h-11 w-auto" />
 <span className="bg-blue-600 text-white px-3 py-1 rounded-lg text-[10px] font-bold shadow-lg shadow-blue-500/20 whitespace-nowrap">
 {isClientPortal ? 'Portal do Cliente' : 'Portal do Contador'}
 </span>
 </div>

 {/* Logo Mobile */}
 <div className="mb-10 lg:hidden flex justify-center">
 <img src="/logo.svg?v=2" alt="Calc" className="h-10 w-auto" />
 </div>

 {/* Tabs Entrar / Criar conta */}
 <div className="inline-grid grid-cols-2 bg-slate-100 rounded-xl p-1 mb-10 w-full">
 {['login', 'signup'].map(tab => (
 <button
 key={tab}
 onClick={() => setIsRegistering(tab === 'signup')}
 className={`py-2.5 px-4 rounded-lg text-sm font-bold transition-all ${(!isRegistering && tab === 'login') || (isRegistering && tab === 'signup') ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
 >
 {tab === 'login' ? 'Entrar' : 'Criar conta'}
 </button>
 ))}
 </div>

 {/* Título */}
 <div className="mb-10">
 <h1 className="text-3xl font-bold text-slate-900 mb-3">
 {isClientPortal
 ? 'Portal do Cliente'
 : isRegistering ? 'Comece seu teste grátis' : 'Bem-vindo de volta'}
 </h1>
 <p className="text-base text-slate-500 font-medium">
 {isClientPortal
 ? 'Acesse seus impostos, guias e documentos com facilidade.'
 : isRegistering
 ? ''
 : 'Acesse sua conta do Calc'}
 </p>
 </div>

 {/* Erro */}
 {error && (
 <p className="text-rose-600 text-sm font-bold mb-6 animate-in fade-in slide-in-from-top-2">
 {error}
 </p>
 )}

 <form onSubmit={handleSubmit} className="flex flex-col gap-5">
 {isRegistering && (
 <div className="space-y-1.5">
 <label className="text-xs font-bold text-slate-400 ml-1">Nome completo</label>
 <input
 type="text"
 value={name}
 onChange={e => setName(e.target.value)}
 className="app-input w-full !py-3.5"
 placeholder="Seu nome"
 required
 />
 </div>
 )}

 <div className="space-y-1.5">
 <label className="text-xs font-bold text-slate-400 ml-1">E-mail</label>
 <input
 type="email"
 value={email}
 onChange={e => setEmail(e.target.value)}
 className="app-input w-full !py-3.5"
 placeholder={isClientPortal ? "seuemail@empresa.com" : "seuemail@escritorio.com"}
 required
 />
 </div>

 <div className="space-y-1.5">
 <div className="flex justify-between items-center px-1">
 <label className="text-xs font-bold text-slate-400 ">Senha</label>
 {!isRegistering && (
 <button type="button" onClick={handleResetPassword} className="text-[10px] font-bold text-blue-600 hover:underline ">
 {resetSent ? 'E-mail enviado!' : 'Redefinir Senha'}
 </button>
 )}
 </div>
 <div className="relative">
 <input
 type={showPassword ? 'text' : 'password'}
 value={password}
 onChange={e => setPassword(e.target.value)}
 className="app-input w-full !py-3.5 pr-12"
 placeholder="••••••••"
 required
 />
 <button
 type="button"
 onClick={() => setShowPassword(v => !v)}
 className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 hover:text-blue-600 transition-colors"
 title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
 >
 {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
 </button>
 </div>
 </div>

 {/* Botões Entrar Google lado a lado */}
 <div className="flex gap-3 mt-4">
 <button
 type="submit"
 disabled={isLoading}
 className={`flex-1 py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-100 transition-all active:scale-[0.98] flex items-center justify-center gap-2 ${isLoading ? 'opacity-70 cursor-not-allowed' : ''}`}
 >
 <span className="text-sm ">{isLoading ? 'Entrando...' : isRegistering ? 'Criar conta' : 'Entrar'}</span>
 {!isLoading && <ArrowRight size={16} />}
 </button>
 <button
 type="button"
 onClick={handleGoogleLogin}
 disabled={isLoading}
 title={isRegistering ? 'Criar conta com Google' : 'Entrar com Google'}
 className={`flex-1 py-4 border border-slate-200 hover:border-blue-300 hover:bg-slate-50 bg-white rounded-xl transition-all active:scale-[0.98] flex items-center justify-center gap-2 ${isLoading ? 'opacity-70 cursor-not-allowed' : ''}`}
 >
 <GoogleIcon />
 <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">Google</span>
 </button>
 </div>
 </form>
 </div>

 {/* Rodapé Mobile */}
 <p className="text-[10px] text-slate-400 font-medium text-center mt-auto pt-10 lg:hidden leading-loose">
 &copy; 2026 Calc &middot; Todos os direitos reservados
 </p>
 </div>

 {/* ── PAINEL DIREITO: BRAND ── */}
 <div className="hidden lg:flex flex-col justify-between p-10 relative overflow-hidden bg-slate-900 border-l border-slate-800">
 {/* Blobs decorativos */}
 <div className="absolute rounded-full pointer-events-none blur-[80px] w-[500px] h-[500px]" style={{
 background: 'radial-gradient(circle, rgba(37,99,235,0.22) 0%, transparent 65%)',
 top: '-150px', right: '-100px',
 }} />
 <div className="absolute rounded-full pointer-events-none blur-[80px] w-[350px] h-[350px]" style={{
 background: 'radial-gradient(circle, rgba(99,102,241,0.14) 0%, transparent 65%)',
 bottom: '-80px', left: '-60px',
 }} />

 {/* Alinhamento topo – sem espaçador */}

 {/* Conteúdo central */}
 <div className="relative z-10 mt-16">
 <h2 className="heading-2" style={{ fontSize: 'clamp(1.75rem,2.5vw,2.5rem)', color: 'white', marginBottom: '0.75rem' }}>
 {isClientPortal ? (
 <>
 Agilidade e <span className="text-blue-400">segurança</span><br />
 para sua empresa.
 </>
 ) : (
 <>
 Gerencie seu escritório.<br />
 <span className="text-blue-400">Multiplique</span> seus<br />honorários.
 </>
 )}
 </h2>
 <p className="text-base text-slate-400 leading-relaxed max-w-[380px] mb-5">
 {isClientPortal
 ? 'Tenha acesso instantâneo a todas as obrigações e processos da sua empresa em um só lugar.'
 : 'Plataforma completa de Pessoal, Fiscal e Gestão para contadores que querem escalar sem contratar mais.'}
 </p>

 {/* Depoimento rotativo - Oculto no portal do cliente */}
 {!isClientPortal && (
 <div className="bg-white/5 border border-white/10 rounded-xl p-4 max-w-[380px] backdrop-blur-sm">
 <p className="text-sm text-slate-300 leading-relaxed italic mb-4">
 "{depoimentoAtual.texto}"
 </p>
 <div className="flex items-center gap-3">
 <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${depoimentoAtual.gradient} flex items-center justify-center text-xs font-bold text-white shrink-0`}>
 {depoimentoAtual.iniciais}
 </div>
 <div>
 <div className="text-sm font-bold text-white">{depoimentoAtual.nome}</div>
 <div className="text-xs text-slate-400">{depoimentoAtual.cargo}</div>
 </div>
 </div>
 </div>
 )}

 {/* Rodapé */}
 <div className="text-[11px] text-slate-400 font-medium relative z-10 mt-8">
 &copy; 2026 Calc &middot; Todos os direitos reservados
 </div>
 </div>
 </div>
 </div>
 );
};

export default Login;
