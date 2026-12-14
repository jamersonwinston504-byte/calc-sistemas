import React, { useState } from 'react';
import {
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    updatePassword
} from 'firebase/auth';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
    ArrowRight, ArrowLeft, KeyRound,
    Eye, EyeOff, ShieldCheck, Download, Clock,
    Lock, Smartphone, FileCheck, CheckCircle2, Building2
} from 'lucide-react';
import { auth, db, isFirebaseEmulatorMode } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';

type Tela = 'login' | 'primeiro-acesso' | 'esqueci-senha';

const LoginLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 font-sans bg-white">
        {children}
    </div>
);

const Login: React.FC = () => {
    const { clienteData, currentUser } = useAuth();
    const [tela, setTela] = useState<Tela>('login');

    const [email, setEmail] = useState(isFirebaseEmulatorMode ? 'cliente@demo.calc' : '');
    const [senha, setSenha] = useState(isFirebaseEmulatorMode ? 'PortalDemo123!' : '');
    const [novaSenha, setNovaSenha] = useState('');
    const [confirmaSenha, setConfirmaSenha] = useState('');
    const [mostrarSenha, setMostrarSenha] = useState(false);

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [sucesso, setSucesso] = useState('');


    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), senha.trim());
        } catch (err: any) {
            const map: Record<string, string> = {
                'auth/user-not-found': 'Usuário não encontrado.',
                'auth/wrong-password': 'Senha incorreta.',
                'auth/invalid-email': 'E-mail inválido.',
                'auth/invalid-credential': 'E-mail ou senha incorretos.',
                'auth/too-many-requests': 'Muitas tentativas. Tente novamente em alguns minutos.',
            };
            setError(map[err.code] || 'Falha ao autenticar. Verifique sua conta.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim()) { setError('Digite seu e-mail acima.'); return; }
        setIsLoading(true);
        setError('');
        try {
            await sendPasswordResetEmail(auth, email.trim());
            setSucesso('E-mail enviado! Verifique sua caixa de entrada.');
            setTimeout(() => setSucesso(''), 5000);
        } catch {
            setError('Não foi possível enviar o reset. Verifique o e-mail.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleTrocarSenha = async (e: React.FormEvent) => {
        e.preventDefault();
        if (novaSenha.length < 6) { setError('A nova senha deve ter pelo menos 6 caracteres.'); return; }
        if (novaSenha !== confirmaSenha) { setError('As senhas não coincidem.'); return; }
        if (!currentUser) return;

        setIsLoading(true);
        setError('');
        try {
            await updatePassword(currentUser, novaSenha);
            await updateDoc(doc(db, 'clientes_portal', currentUser.uid), {
                primeiroAcesso: false,
                updatedAt: serverTimestamp(),
            });
        } catch (err: any) {
            setError(err.code === 'auth/requires-recent-login'
                ? 'Por segurança, faça login novamente antes de trocar a senha.'
                : 'Erro ao trocar a senha. Tente novamente.');
        } finally {
            setIsLoading(false);
        }
    };

    // Primeiro Acesso
    if (clienteData?.primeiroAcesso && currentUser) {
        return (
            <LoginLayout>
                <div className="flex flex-col justify-center p-8 md:p-12 lg:p-16">
                    <div className="w-full max-w-[400px] mx-auto space-y-8">
                        <div className="space-y-4">
                            <div className="w-16 h-16 bg-blue-100 rounded-lg flex items-center justify-center">
                                <KeyRound size={28} className="text-blue-600" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Sua segurança importa</h1>
                                <p className="text-sm text-slate-500 font-medium">Este é seu primeiro acesso. Para sua proteção, defina uma nova senha pessoal.</p>
                            </div>
                        </div>

                        <form onSubmit={handleTrocarSenha} className="space-y-5">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Nova senha</label>
                                <div className="relative">
                                    <input
                                        type={mostrarSenha ? 'text' : 'password'}
                                        value={novaSenha}
                                        onChange={e => setNovaSenha(e.target.value)}
                                        className="w-full border border-slate-200 focus:border-blue-500 rounded-xl px-5 py-4 text-sm font-bold outline-none transition-all focus:ring-4 focus:ring-blue-50"
                                        placeholder="Mínimo 6 caracteres"
                                        required
                                    />
                                    <button type="button" onClick={() => setMostrarSenha(!mostrarSenha)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 hover:text-blue-600 transition-colors">
                                        {mostrarSenha ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Confirmar nova senha</label>
                                <input
                                    type={mostrarSenha ? 'text' : 'password'}
                                    value={confirmaSenha}
                                    onChange={e => setConfirmaSenha(e.target.value)}
                                    className="w-full border border-slate-200 focus:border-blue-500 rounded-xl px-5 py-4 text-sm font-bold outline-none transition-all focus:ring-4 focus:ring-blue-50"
                                    placeholder="Repita a nova senha"
                                    required
                                />
                            </div>

                            {error && <p className="text-rose-600 text-xs font-bold">{error}</p>}

                            <button type="submit" disabled={isLoading} className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-500/20 transition-all active:scale-[0.98] flex items-center justify-center gap-3">
                                {isLoading ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Lock size={18} />}
                                <span className="uppercase tracking-widest">{isLoading ? 'Salvando...' : 'Ativar Minha Conta'}</span>
                            </button>
                        </form>
                    </div>
                </div>
                <div className="hidden lg:flex flex-col justify-center p-16 bg-slate-900 text-white relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-full h-full opacity-20" style={{ background: 'radial-gradient(circle at top right, #3b82f6, transparent 65%)' }} />
                    <div className="relative z-10 space-y-8">
                        <div className="w-16 h-16 bg-blue-600 rounded-xl flex items-center justify-center shadow-2xl">
                            <ShieldCheck size={32} />
                        </div>
                        <h2 className="text-4xl font-bold tracking-tight">Privacidade e<br />Segurança Total.</h2>
                        <p className="text-lg text-slate-400 max-w-sm font-medium">Seus dados fiscais são protegidos com criptografia de banco e acessíveis apenas via autenticação segura.</p>

                        <div className="grid grid-cols-1 gap-4 pt-4">
                            <div className="flex items-center gap-3 text-slate-300">
                                <CheckCircle2 size={18} className="text-blue-400" />
                                <span className="text-sm font-bold uppercase tracking-wider">Histórico Imutável</span>
                            </div>
                            <div className="flex items-center gap-3 text-slate-300">
                                <CheckCircle2 size={18} className="text-blue-400" />
                                <span className="text-sm font-bold uppercase tracking-wider">Acesso Auditorado</span>
                            </div>
                        </div>
                    </div>
                </div>
            </LoginLayout>
        );
    }

    const isClientPortal = true;

    return (
        <LoginLayout>
            {/* LADO DO FORMULÁRIO */}
            <div className="flex flex-col justify-center p-8 md:p-12 lg:p-16">
                <div className="w-full max-w-[400px] mx-auto">
                    {/* Header login */}
                    <div className="mb-8">
                        <div className="flex items-center gap-6 mb-8">
                            <img src="/logo.svg" alt="Calc Logo" className="h-10 w-auto" />
                            <span className="bg-blue-600 text-white px-3 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase shadow-lg shadow-blue-500/20 whitespace-nowrap">
                                Portal do Cliente
                            </span>
                        </div>

                        <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
                            {tela === 'esqueci-senha' ? 'Recupere sua senha' : 'Bem-vindo ao Portal'}
                        </h1>
                        <p className="text-slate-500 mt-2 font-medium">
                            {tela === 'esqueci-senha'
                                ? 'Enviaremos um link de recuperação para seu e-mail.'
                                : 'Gerencie os impostos e documentos da sua empresa.'}
                        </p>
                        {isFirebaseEmulatorMode && (
                            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                                <p className="font-bold">Ambiente local de demonstração</p>
                                <p className="mt-1 text-xs leading-relaxed">Os dados desta tela são fictícios e ficam somente nos emuladores deste computador.</p>
                            </div>
                        )}
                    </div>

                    {/* Feedbacks */}
                    {error && (
                        <p className="text-rose-600 text-sm font-bold mb-6 animate-in fade-in slide-in-from-top-2">
                            {error}
                        </p>
                    )}
                    {sucesso && (
                        <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 px-5 py-4 rounded-xl text-sm font-bold mb-6 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                            <ShieldCheck size={18} />
                            {sucesso}
                        </div>
                    )}

                    {tela === 'login' ? (
                        <form onSubmit={handleLogin} className="space-y-6">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">E-mail</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    className="w-full border border-slate-200 focus:border-blue-500 rounded-xl px-5 py-4 text-sm font-bold outline-none transition-all focus:ring-4 focus:ring-blue-50"
                                    placeholder="seuemail@empresa.com"
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Senha</label>
                                    <button type="button" onClick={() => setTela('esqueci-senha')} className="text-[10px] font-bold text-blue-600 hover:underline uppercase tracking-widest">
                                        Redefinir Senha
                                    </button>
                                </div>
                                <div className="relative">
                                    <input
                                        type={mostrarSenha ? 'text' : 'password'}
                                        value={senha}
                                        onChange={e => setSenha(e.target.value)}
                                        className="w-full border border-slate-200 focus:border-blue-500 rounded-xl px-5 py-4 text-sm font-bold outline-none transition-all focus:ring-4 focus:ring-blue-50 pr-12"
                                        placeholder="Sua senha secreta"
                                        required
                                    />
                                    <button type="button" onClick={() => setMostrarSenha(!mostrarSenha)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 hover:text-blue-600 transition-colors">
                                        {mostrarSenha ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-3 mt-4"
                            >
                                <span className="text-sm uppercase tracking-widest">{isLoading ? 'Verificando...' : 'Acessar'}</span>
                                {!isLoading && <ArrowRight size={18} />}
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handleResetPassword} className="space-y-6">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">E-mail cadastrado</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    className="w-full border border-slate-200 focus:border-blue-500 rounded-xl px-5 py-4 text-sm font-bold outline-none transition-all focus:ring-4 focus:ring-blue-50"
                                    placeholder="seuemail@empresa.com"
                                    required
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg transition-all active:scale-[0.98] uppercase tracking-widest"
                            >
                                {isLoading ? 'Enviando...' : 'Pedir Nova Senha'}
                            </button>
                            <button type="button" onClick={() => setTela('login')} className="flex items-center justify-center gap-2 text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors uppercase tracking-widest w-full">
                                <ArrowLeft size={14} /> Voltar para o Login
                            </button>
                        </form>
                    )}

                    <div className="mt-8 pt-6 border-t border-slate-100">
                        <p className="text-center text-xs text-slate-400 font-medium leading-relaxed">
                            Seu parceiro na jornada da contabilidade consultiva.
                        </p>
                    </div>
                </div>
            </div>

            {/* LADO DO BRAND */}
            <div className="hidden lg:flex flex-col justify-between p-16 relative overflow-hidden bg-slate-900 border-l border-slate-800">
                {/* Glows */}
                <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-blue-600/10 rounded-full blur-[120px] -mr-300 -mt-300 pointer-events-none" />
                <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-indigo-600/10 rounded-full blur-[100px] -ml-200 -mb-200 pointer-events-none" />

                <div className="relative z-10">


                    <h2 className="text-2xl font-bold text-white leading-tight tracking-tight">
                        Sua empresa,<br />
                        <span className="text-blue-400">na palma da mão.</span>
                    </h2>
                    <p className="text-base text-slate-400 mt-6 max-w-sm font-medium leading-relaxed">
                        Acesse guias, documentos e relatórios de onde estiver, com a segurança de uma gestão contábil digital.
                    </p>

                    <div className="grid grid-cols-1 gap-4 mt-12 max-w-xs">
                        {[
                            { icon: FileCheck, text: 'Baixe seus impostos em um clique' },
                            { icon: Clock, text: 'Prazos sempre sob controle' },
                            { icon: Smartphone, text: 'Acesse de qualquer celular' }
                        ].map((f, i) => (
                            <div key={i} className="flex items-center gap-4 bg-white/5 border border-white/10 p-4 rounded-xl backdrop-blur-md hover:bg-white/10 transition-colors">
                                <f.icon size={20} className="text-blue-400" />
                                <span className="text-sm font-medium text-slate-300">{f.text}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="relative z-10 flex flex-col gap-8">


                    <div className="text-xs text-slate-500">
                        © 2026 Calc · Todos os direitos reservados
                    </div>
                </div>
            </div>
        </LoginLayout>
    );
};

export default Login;
