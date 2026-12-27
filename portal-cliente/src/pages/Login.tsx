import React, { useState } from 'react';
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  ArrowRight, ArrowLeft, KeyRound,
  Eye, EyeOff, ShieldCheck, Clock,
  Lock, Smartphone, FileCheck, CheckCircle2,
} from 'lucide-react';
import { auth, db, isFirebaseEmulatorMode } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';

type Tela = 'login' | 'primeiro-acesso' | 'esqueci-senha';

const LoginLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 font-sans bg-[var(--m3-surface)]">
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
      setError('Não foi possível enviar o link de recuperação. Verifique o e-mail.');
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
        <div className="flex flex-col justify-center bg-white p-8 md:p-12 lg:p-16">
          <div className="w-full max-w-[400px] mx-auto space-y-7">
            <div className="space-y-4">
              <div className="w-12 h-12 bg-[var(--m3-primary-container)] rounded-2xl flex items-center justify-center text-[var(--m3-on-primary-container)]">
                <KeyRound size={24} />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-[var(--m3-on-surface)] tracking-tight">Defina sua senha pessoal</h1>
                <p className="text-sm text-[var(--m3-on-surface-variant)] mt-1.5 leading-relaxed">
                  Este é seu primeiro acesso. Para sua proteção, crie uma nova senha.
                </p>
              </div>
            </div>

            <form onSubmit={handleTrocarSenha} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">Nova senha</label>
                <div className="relative">
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    value={novaSenha}
                    onChange={e => setNovaSenha(e.target.value)}
                    className="app-input h-12 pr-12"
                    placeholder="Mínimo 6 caracteres"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(!mostrarSenha)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#747775] hover:text-[var(--m3-primary)] transition-colors"
                  >
                    {mostrarSenha ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">Confirmar nova senha</label>
                <input
                  type={mostrarSenha ? 'text' : 'password'}
                  value={confirmaSenha}
                  onChange={e => setConfirmaSenha(e.target.value)}
                  className="app-input h-12"
                  placeholder="Repita a nova senha"
                  required
                />
              </div>

              {error && (
                <div className="rounded-xl bg-[var(--m3-error-container)] px-4 py-3 text-xs font-medium text-[var(--m3-error)]">
                  {error}
                </div>
              )}

              <button type="submit" disabled={isLoading} className="m3-btn-filled w-full h-11 text-sm mt-2">
                {isLoading ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Lock size={16} />}
                <span>{isLoading ? 'Salvando...' : 'Ativar minha conta'}</span>
              </button>
            </form>
          </div>
        </div>

        <div className="hidden lg:flex flex-col justify-between p-16 bg-[var(--m3-surface)] border-l border-[#eef2f6]">
          <div />
          <div className="max-w-md space-y-6">
            <div className="w-14 h-14 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-2xl flex items-center justify-center">
              <ShieldCheck size={28} />
            </div>
            <h2 className="text-3xl font-bold text-[var(--m3-on-surface)] tracking-tight leading-tight">
              Privacidade e segurança para sua empresa.
            </h2>
            <p className="text-sm text-[var(--m3-on-surface-variant)] leading-relaxed">
              Seus documentos, guias e protocolos ficam protegidos em ambiente autenticado e exclusivo do seu escritório contábil.
            </p>
            <div className="space-y-3 pt-2">
              {['Histórico organizado por competência', 'Acesso individual e auditado'].map(item => (
                <div key={item} className="flex items-center gap-3 text-sm font-medium text-[var(--m3-on-surface)]">
                  <CheckCircle2 size={17} className="text-[var(--m3-primary)] shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-[#747775]">© 2026 Calc Sistemas</p>
        </div>
      </LoginLayout>
    );
  }

  return (
    <LoginLayout>
      {/* LADO DO FORMULÁRIO */}
      <div className="flex flex-col justify-center bg-white p-8 md:p-12 lg:p-16">
        <div className="w-full max-w-[400px] mx-auto">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-7">
              <img src="/logo.svg" alt="Calc Logo" className="h-9 w-auto" />
              <span className="inline-flex items-center rounded-full bg-[var(--m3-primary-container)] px-3 py-1 text-[11px] font-semibold text-[var(--m3-on-primary-container)] whitespace-nowrap">
                Portal do Cliente
              </span>
            </div>

            <h1 className="text-2xl font-bold text-[var(--m3-on-surface)] tracking-tight">
              {tela === 'esqueci-senha' ? 'Recuperar senha' : 'Acesse sua conta'}
            </h1>
            <p className="text-sm text-[var(--m3-on-surface-variant)] mt-1.5">
              {tela === 'esqueci-senha'
                ? 'Enviaremos um link de redefinição para seu e-mail cadastrado.'
                : 'Acompanhe guias, documentos e processos da sua empresa.'}
            </p>
            {isFirebaseEmulatorMode && (
              <div className="mt-4 rounded-2xl bg-[var(--m3-warning-container)] px-4 py-3 text-xs text-[var(--m3-warning)]">
                <p className="font-semibold">Ambiente local de demonstração</p>
                <p className="mt-0.5 leading-relaxed opacity-90">Os dados desta tela são fictícios e ficam somente nos emuladores deste computador.</p>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-[var(--m3-error-container)] px-4 py-3 text-xs font-medium text-[var(--m3-error)] mb-5">
              {error}
            </div>
          )}
          {sucesso && (
            <div className="rounded-xl bg-[var(--m3-success-container)] text-[var(--m3-success)] px-4 py-3 text-xs font-medium mb-5 flex items-center gap-2.5">
              <ShieldCheck size={16} className="shrink-0" />
              <span>{sucesso}</span>
            </div>
          )}

          {tela === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="app-input h-12"
                  placeholder="seuemail@empresa.com"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">Senha</label>
                  <button
                    type="button"
                    onClick={() => { setError(''); setTela('esqueci-senha'); }}
                    className="text-xs font-semibold text-[var(--m3-primary)] hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    value={senha}
                    onChange={e => setSenha(e.target.value)}
                    className="app-input h-12 pr-12"
                    placeholder="Digite sua senha"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(!mostrarSenha)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#747775] hover:text-[var(--m3-primary)] transition-colors"
                  >
                    {mostrarSenha ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="m3-btn-filled w-full h-11 text-sm mt-3"
              >
                <span>{isLoading ? 'Verificando...' : 'Entrar no portal'}</span>
                {!isLoading && <ArrowRight size={16} />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">E-mail cadastrado</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="app-input h-12"
                  placeholder="seuemail@empresa.com"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="m3-btn-filled w-full h-11 text-sm"
              >
                {isLoading ? 'Enviando...' : 'Enviar link de recuperação'}
              </button>
              <button
                type="button"
                onClick={() => { setError(''); setTela('login'); }}
                className="m3-btn-outlined w-full h-10 text-xs"
              >
                <ArrowLeft size={14} /> Voltar para o login
              </button>
            </form>
          )}

          <div className="mt-8 pt-6 border-t border-[#eef2f6]">
            <p className="text-center text-xs text-[#747775]">
              Ambiente exclusivo para clientes do escritório contábil.
            </p>
          </div>
        </div>
      </div>

      {/* LADO DO BRAND — SUPERFÍCIE TONAL GOOGLE M3 */}
      <div className="hidden lg:flex flex-col justify-between p-16 bg-[var(--m3-surface)] border-l border-[#eef2f6]">
        <div />
        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--m3-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <ShieldCheck size={14} />
            Gestão contábil transparente
          </div>
          <h2 className="text-3xl font-bold text-[var(--m3-on-surface)] leading-tight tracking-tight">
            Sua empresa organizada em um só lugar.
          </h2>
          <p className="text-sm text-[var(--m3-on-surface-variant)] leading-relaxed">
            Consulte guias de pagamento, baixe documentos fiscais, responda solicitações e acompanhe processos em tempo real.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {[
              { icon: FileCheck, title: 'Guias e recibos em um clique', desc: 'Baixe PDFs e anexe comprovantes direto no portal.' },
              { icon: Clock, title: 'Prazos sempre sob controle', desc: 'Calendário mensal com alertas de vencimentos próximos.' },
              { icon: Smartphone, title: 'Acesso em qualquer tela', desc: 'Experiência otimizada para computador e celular.' },
            ].map((item) => (
              <div key={item.title} className="m3-card p-4 flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
                  <item.icon size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--m3-on-surface)]">{item.title}</p>
                  <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-[#747775]">
          © 2026 Calc Sistemas · Todos os direitos reservados
        </div>
      </div>
    </LoginLayout>
  );
};

export default Login;
