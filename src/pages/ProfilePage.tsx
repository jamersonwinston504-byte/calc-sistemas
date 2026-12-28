import React, { useState } from 'react';
import PageHelp from '../components/PageHelp';
import { 
  ArrowLeft, User, Briefcase, Lock, Camera, Check, Save, 
  ShieldCheck, HelpCircle, Mail, Send, Sparkles
} from 'lucide-react';
import { auth, db, functions } from '../services/firebase';
import { updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { useAuth } from '../contexts/AuthContext';
import { maskPhone, maskCPF, maskCNPJ } from '../calculadoras/utils';
import { Page, PersonalData, OfficeData, EmailNotificationConfig } from '../types';
import { toast } from 'react-hot-toast';
import { deleteUser } from 'firebase/auth';

interface ProfilePageProps {
  userPhoto: string | null;
  setUserPhoto: (img: string | null) => void;
  officeLogo: string | null;
  setOfficeLogo: (img: string | null) => void;
  personalData: PersonalData | null;
  setPersonalData: React.Dispatch<React.SetStateAction<PersonalData | null>>;
  officeData: OfficeData | null;
  setOfficeData: React.Dispatch<React.SetStateAction<OfficeData | null>>;
  onNavigate: (page: Page) => void;
  embedded?: boolean;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  userPhoto,
  setUserPhoto,
  officeLogo,
  setOfficeLogo,
  personalData,
  setPersonalData,
  officeData,
  setOfficeData,
  onNavigate,
  embedded = false,
}) => {
  const safePersonalData = personalData || { fullName: '', email: '', phone: '', officeName: '' };
  const safeOfficeData: OfficeData = officeData || { 
    companyName: '', 
    cnpj: '', 
    phone: '', 
    whatsapp: '', 
    logradouro: '', 
    numero: '', 
    bairro: '', 
    cidade: '', 
    uf: '', 
    cep: '', 
    complemento: '',
    regimeContabil: 'competencia'
  };

  const { currentUser, isModuloBloqueado } = useAuth();
  const [activeTab, setActiveTab] = useState('pessoais');
  const [showSavedFeedback, setShowSavedFeedback] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  const emailConfig: EmailNotificationConfig = {
    enabled: safeOfficeData.emailConfig?.enabled !== false,
    senderName: safeOfficeData.emailConfig?.senderName ?? '',
    replyToEmail: safeOfficeData.emailConfig?.replyToEmail ?? '',
    officeAlertEmail: safeOfficeData.emailConfig?.officeAlertEmail ?? '',
    customGreeting: safeOfficeData.emailConfig?.customGreeting ?? '',
    signature: safeOfficeData.emailConfig?.signature ?? '',
    notifyClientNewGuia: safeOfficeData.emailConfig?.notifyClientNewGuia !== false,
    notifyClientNewSolicitacao: safeOfficeData.emailConfig?.notifyClientNewSolicitacao !== false,
    notifyOfficeDocReceived: safeOfficeData.emailConfig?.notifyOfficeDocReceived === true,
    notifyOfficePaymentConfirmed: safeOfficeData.emailConfig?.notifyOfficePaymentConfirmed === true,
  };

  const updateEmailConfig = (patch: Partial<EmailNotificationConfig>) => {
    setOfficeData(prev => {
      const base = prev || safeOfficeData;
      return {
        ...base,
        emailConfig: {
          ...(base.emailConfig || {}),
          ...patch,
        },
      };
    });
  };

  const persistProfile = async (silent = false) => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return false;

    const updatedOfficeData = {
      ...safeOfficeData,
      ...officeData,
      logo: officeLogo || ''
    } as OfficeData;

    const payload: Record<string, any> = {
      officeData: updatedOfficeData,
      personalData,
      // Campos na raiz para compatibilidade com AuthContext e App.tsx
      nome: personalData?.fullName || '',
      telefone: personalData?.phone || '',
      cpf: personalData?.cpf || '',
      nomeEscritorio: personalData?.officeName || '',
      userPhoto: userPhoto || '',
      officeLogo: officeLogo || ''
    };

    try {
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), payload);
      setOfficeData(updatedOfficeData);
      setPersonalData(personalData);
      localStorage.setItem(`officeData_${firebaseUser.uid}`, JSON.stringify(updatedOfficeData));
      localStorage.setItem(`personalData_${firebaseUser.uid}`, JSON.stringify(personalData));
      if (!silent) toast.success('Perfil atualizado com sucesso!');
      return true;
    } catch (err) {
      console.error('Erro ao salvar perfil no Firestore:', err);
      if (!silent) toast.error('Erro ao salvar alterações.');
      return false;
    }
  };

  const handleSave = () => {
    setShowSavedFeedback(true);
    setTimeout(() => setShowSavedFeedback(false), 3000);
    void persistProfile(false);
  };

  const handleSendTestEmail = async () => {
    const destino = (testEmailTarget || emailConfig.replyToEmail || currentUser?.email || '').trim();
    if (!destino || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destino)) {
      toast.error('Informe um e-mail válido para receber o teste.');
      return;
    }
    setSendingTestEmail(true);
    try {
      await persistProfile(true);
      const callable = httpsCallable<{ toEmail: string }, { ok: boolean; toEmail: string }>(
        functions,
        'enviarEmailNotificacaoTeste'
      );
      const res = await callable({ toEmail: destino });
      toast.success(`E-mail de teste enviado para ${res.data.toEmail}!`);
    } catch (error: any) {
      const msg = error?.message || 'Não foi possível enviar o e-mail de teste.';
      toast.error(msg, { duration: 6000 });
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.toLowerCase() !== 'excluir') {
      toast.error('Você deve digitar "excluir" para confirmar.');
      return;
    }

    setIsDeleting(true);
    try {
      const user = auth.currentUser;
      if (user) {
        // 1. Remover documento do Firestore
        await deleteDoc(doc(db, 'usuarios', user.uid));
        
        // 2. Remover usuário do Auth
        await deleteUser(user);
        
        toast.success('Sua conta foi excluída permanentemente.');
        // O onAuthStateChanged no AuthContext cuidará do redirecionamento
      }
    } catch (err: any) {
      console.error('Erro ao excluir conta:', err);
      if (err.code === 'auth/requires-recent-login') {
        alert('Para excluir sua conta, você precisa ter feito login recentemente. Por favor, saia e entre novamente antes de tentar excluir.');
      } else {
        toast.error('Ocorreu um erro ao excluir sua conta. Tente novamente mais tarde.');
      }
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, setter: (img: string | null) => void) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setter(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className={embedded ? 'space-y-5' : 'max-w-5xl mx-auto space-y-6 pb-20'}>
      <div className={`flex flex-col sm:flex-row sm:items-center gap-3 ${embedded ? 'justify-start' : 'justify-between'}`}>
        {!embedded && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate('dashboard')}
              className="group p-2.5 hover:bg-[var(--m3-surface-container)] rounded-full transition-colors border border-[var(--m3-outline-variant)] bg-[var(--m3-surface-lowest)]"
            >
              <ArrowLeft size={18} className="text-[var(--m3-on-surface-variant)] group-hover:text-[var(--m3-on-surface)] transition-colors" />
            </button>
            <div className="flex items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Perfil</h1>
              <PageHelp title="Perfil do escritório" description="Mantenha os dados institucionais usados na identificação do escritório e na comunicação com os clientes." items={["Revise contatos, endereço e informações cadastrais.", "Esses dados podem aparecer no portal e em documentos gerados.", "Mantenha as informações atualizadas para facilitar o atendimento."]} />
            </div>
          </div>
        )}

        <div className="inline-flex items-center rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)] self-start sm:self-auto overflow-x-auto max-w-full">
          {[
            { id: 'pessoais', label: 'Dados pessoais', icon: <User size={14} />, restricted: false },
            { id: 'empresa', label: 'Dados do escritório', icon: <Briefcase size={14} />, restricted: false },
            { id: 'emails', label: 'E-mails automáticos', icon: <Mail size={14} />, restricted: false },
          ].map(tab => (
            <button
              key={tab.id}
              id={tab.id === 'empresa' ? 'step-tab-office' : undefined}
              onClick={() => !tab.restricted && setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${activeTab === tab.id
                ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                : tab.restricted
                ? 'text-slate-300 cursor-not-allowed'
                : 'text-[var(--m3-on-surface-variant)] hover:bg-[#F0F4F9] hover:text-[var(--m3-on-surface)]'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.restricted && <Lock size={12} className="text-slate-300" />}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl">
            {activeTab === 'pessoais' && (
              <div className="p-6 md:p-7 space-y-6">
                <div className="flex items-center gap-5 pb-5 border-b border-[var(--m3-outline-variant)]">
                  <div className="relative group/avatar">
                    <div className="h-20 w-20 rounded-full bg-[var(--m3-surface-low)] flex items-center justify-center text-[var(--m3-on-surface-variant)] border border-[var(--m3-outline-variant)] overflow-hidden group-hover/avatar:border-[var(--m3-primary)] transition-colors">
                      {userPhoto ? (
                        <img src={userPhoto} alt="Perfil" className="w-full h-full object-cover" />
                      ) : (
                        <User size={32} />
                      )}
                    </div>
                    <label className="absolute -bottom-1 -right-1 h-8 w-8 bg-[var(--m3-surface-lowest)] border border-[var(--m3-outline-variant)] text-[var(--m3-on-surface-variant)] rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--m3-surface-container)] transition-colors">
                      <Camera size={14} />
                      <input type="file" className="hidden" accept="image/*" onChange={(e) => handleFileChange(e, setUserPhoto)} />
                    </label>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Identidade visual</h3>
                    <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1">Sua foto profissional será exibida nos relatórios e no topo do sistema.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {[
                    { label: 'Nome Completo', value: safePersonalData.fullName || currentUser?.displayName || '', setter: (v: string) => setPersonalData(p => p ? ({ ...p, fullName: v }) : null), placeholder: 'Seu nome completo' },
                    { label: 'E-mail Profissional', value: currentUser?.email || safePersonalData.email || '', setter: null, placeholder: 'email@exemplo.com', readOnly: true },
                    { label: 'Telefone / WhatsApp', value: safePersonalData.phone || '', setter: (v: string) => setPersonalData(p => p ? ({ ...p, phone: maskPhone(v) }) : null), placeholder: '(00) 00000-0000' },
                    { label: 'CPF', value: safePersonalData.cpf || '', setter: (v: string) => setPersonalData(p => p ? ({ ...p, cpf: maskCPF(v) }) : null), placeholder: '000.000.000-00' }
                  ].map((field, i) => (
                    <div key={i} className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">{field.label}</label>
                      <input
                        type="text"
                        placeholder={field.placeholder}
                        value={field.value}
                        readOnly={field.readOnly}
                        onChange={(e) => field.setter && field.setter(e.target.value)}
                        className={`w-full border rounded-xl px-3.5 py-2 text-sm outline-none transition-all ${
                          field.readOnly 
                            ? 'bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] border-[var(--m3-outline-variant)] cursor-not-allowed' 
                            : 'bg-[var(--m3-surface-lowest)] text-[var(--m3-on-surface)] border-[var(--m3-outline-variant)] focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)]'
                        }`}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-3">
                  <button
                    onClick={handleSave}
                    className="m3-btn-filled h-10 px-6 text-xs"
                  >
                    {showSavedFeedback ? <Check size={16} /> : <Save size={16} />}
                    {showSavedFeedback ? 'Salvo com sucesso!' : 'Salvar alterações'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'empresa' && (
              <div className="p-6 md:p-8 space-y-8">
                <div className="flex items-center gap-6 pb-6 border-b border-slate-100">
                  <div className="relative group/logo">
                    <div className="h-20 w-20 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 border border-slate-200 overflow-hidden group-hover/logo:border-blue-500 transition-colors">
                      {officeLogo ? (
                        <img src={officeLogo} alt="Logo" className="w-full h-full object-contain p-2" />
                      ) : (
                        <Briefcase size={32} />
                      )}
                    </div>
                    <label 
                      className={`absolute -bottom-1 -right-1 h-8 w-8 rounded-full flex items-center justify-center shadow-sm transition-colors border ${
                        isModuloBloqueado('branding') 
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed' 
                          : 'bg-white text-slate-600 border-slate-200 cursor-pointer hover:bg-slate-50'
                      }`}
                      title={isModuloBloqueado('branding') ? 'Recurso exclusivo do Plano Escritório' : 'Alterar logo'}
                    >
                      {isModuloBloqueado('branding') ? <Lock size={12} /> : <Camera size={14} />}
                      <input 
                        type="file" 
                        className="hidden" 
                        accept="image/*" 
                        disabled={isModuloBloqueado('branding')}
                        onChange={(e) => handleFileChange(e, setOfficeLogo)} 
                      />
                    </label>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                      Identidade do Escritório
                      {isModuloBloqueado('branding') && (
                        <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Upgrade</span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {isModuloBloqueado('branding') 
                        ? 'O upload de logo personalizada está disponível a partir do Plano Escritório.' 
                        : 'Sua logo aparecerá nos relatórios e guias de entrega.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {[
                    { label: 'Nome da Empresa / Escritório', value: safeOfficeData.companyName || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, companyName: v }) : null), placeholder: 'Razão Social ou Nome Fantasia' },
                    { label: 'CNPJ', value: safeOfficeData.cnpj || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, cnpj: maskCNPJ(v) }) : null), placeholder: '00.000.000/0000-00' },
                    { label: 'Telefone Comercial', value: safeOfficeData.phone || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, phone: maskPhone(v) }) : null), placeholder: '(00) 0000-0000' },
                    { label: 'WhatsApp Atendimento', value: safeOfficeData.whatsapp || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, whatsapp: maskPhone(v) }) : null), placeholder: '(00) 00000-0000' },
                    { label: 'Logradouro', value: safeOfficeData.logradouro || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, logradouro: v }) : null), placeholder: 'Rua, Avenida, etc.' },
                    { label: 'Número', value: safeOfficeData.numero || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, numero: v }) : null), placeholder: '123' },
                    { label: 'Bairro', value: safeOfficeData.bairro || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, bairro: v }) : null), placeholder: 'Bairro' },
                    { label: 'Cidade', value: safeOfficeData.cidade || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, cidade: v }) : null), placeholder: 'Cidade' },
                    { label: 'UF', value: safeOfficeData.uf || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, uf: v.toUpperCase().slice(0, 2) }) : null), placeholder: 'SP' },
                    { label: 'CEP', value: safeOfficeData.cep || '', setter: (v: string) => setOfficeData(p => p ? ({ ...p, cep: v }) : null), placeholder: '00000-000' }
                  ].map((field, i) => (
                    <div key={i} className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-600">{field.label}</label>
                      <input
                        type="text"
                        placeholder={field.placeholder}
                        value={field.value}
                        onChange={(e) => field.setter && field.setter(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2 text-sm bg-white text-slate-800 border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={18} className="text-blue-600" />
                    <h3 className="text-sm font-semibold text-slate-800">Regime Gerencial (Financeiro)</h3>
                  </div>
                  <p className="text-xs text-slate-500">Escolha como o sistema deve calcular seus relatórios financeiros por padrão.</p>
                  
                  <div className="flex flex-wrap gap-4">
                    {[
                      { id: 'competencia', label: 'Competência', desc: 'Baseado na data de vencimento' },
                      { id: 'caixa', label: 'Caixa', desc: 'Baseado na data de pagamento' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setOfficeData(p => p ? ({ ...p, regimeContabil: opt.id as any }) : null)}
                        className={`flex-1 min-w-[200px] border rounded-xl p-4 text-left transition-all ${
                          safeOfficeData.regimeContabil === opt.id 
                            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500' 
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-sm font-bold ${safeOfficeData.regimeContabil === opt.id ? 'text-blue-700' : 'text-slate-700'}`}>
                            {opt.label}
                          </span>
                          <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${safeOfficeData.regimeContabil === opt.id ? 'border-blue-500 bg-blue-500' : 'border-slate-300'}`}>
                            {safeOfficeData.regimeContabil === opt.id && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end pt-3">
                  <button
                    onClick={handleSave}
                    className="m3-btn-filled h-10 px-6 text-xs"
                  >
                    {showSavedFeedback ? <Check size={16} /> : <Save size={16} />}
                    {showSavedFeedback ? 'Salvo com sucesso!' : 'Salvar alterações'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'emails' && (
              <div className="p-6 md:p-7 space-y-6">
                {/* Cabeçalho + Chave geral */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#eef2f6]">
                  <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
                      <Mail size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">E-mails automáticos personalizados</h3>
                      <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">
                        Envie avisos com o nome, cor do tema e assinatura do seu escritório sempre que publicar guias ou solicitar documentos.
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
                    <span className="text-xs font-semibold text-[var(--m3-on-surface)]">
                      {emailConfig.enabled ? 'Ativado' : 'Pausado'}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(emailConfig.enabled)}
                      onChange={(e) => updateEmailConfig({ enabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <span className="w-10 h-6 rounded-full bg-slate-200 peer-checked:bg-[var(--m3-primary)] relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4" />
                  </label>
                </div>

                {/* Identidade do remetente */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">
                      Nome exibido como remetente
                    </label>
                    <input
                      type="text"
                      value={emailConfig.senderName || ''}
                      onChange={(e) => updateEmailConfig({ senderName: e.target.value })}
                      placeholder={safeOfficeData.companyName || 'Ex: Unic Contabilidade'}
                      className="w-full border border-[var(--m3-outline-variant)] rounded-xl px-3.5 py-2 text-sm bg-[var(--m3-surface-lowest)] text-[var(--m3-on-surface)] focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">
                      E-mail para respostas (Reply-To)
                    </label>
                    <input
                      type="email"
                      value={emailConfig.replyToEmail || ''}
                      onChange={(e) => updateEmailConfig({ replyToEmail: e.target.value })}
                      placeholder={currentUser?.email || 'contato@seuescritorio.com.br'}
                      className="w-full border border-[var(--m3-outline-variant)] rounded-xl px-3.5 py-2 text-sm bg-[var(--m3-surface-lowest)] text-[var(--m3-on-surface)] focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">
                      Saudação personalizada (opcional)
                    </label>
                    <input
                      type="text"
                      value={emailConfig.customGreeting || ''}
                      onChange={(e) => updateEmailConfig({ customGreeting: e.target.value })}
                      placeholder="Deixe vazio para usar automaticamente: Olá, Nome da Empresa,"
                      className="w-full border border-[var(--m3-outline-variant)] rounded-xl px-3.5 py-2 text-sm bg-[var(--m3-surface-lowest)] text-[var(--m3-on-surface)] focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">
                      Assinatura no rodapé do e-mail
                    </label>
                    <input
                      type="text"
                      value={emailConfig.signature || ''}
                      onChange={(e) => updateEmailConfig({ signature: e.target.value })}
                      placeholder={`Atenciosamente, equipe ${safeOfficeData.companyName || 'do escritório'}`}
                      className="w-full border border-[var(--m3-outline-variant)] rounded-xl px-3.5 py-2 text-sm bg-[var(--m3-surface-lowest)] text-[var(--m3-on-surface)] focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] outline-none"
                    />
                  </div>
                </div>

                {/* Eventos disparados */}
                <div className="space-y-3 pt-2 border-t border-[#eef2f6]">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--m3-on-surface-variant)]">
                    Quando enviar e-mail
                  </h4>

                  <div className="divide-y divide-[#f1f5f9] rounded-2xl bg-[#F8FAFD] px-4">
                    {[
                      {
                        key: 'notifyClientNewGuia' as const,
                        title: 'Para o cliente · Nova guia ou certidão enviada',
                        desc: 'Dispara automaticamente quando você publica uma guia ou documento visível no Portal do Cliente.',
                      },
                      {
                        key: 'notifyClientNewSolicitacao' as const,
                        title: 'Para o cliente · Novo documento solicitado',
                        desc: 'Avisa o cliente por e-mail sempre que o escritório cria uma nova solicitação de documento.',
                      },
                      {
                        key: 'notifyOfficeDocReceived' as const,
                        title: 'Para o escritório · Cliente enviou documento solicitado',
                        desc: 'Opcional: envia um e-mail ao escritório quando o cliente anexa o arquivo ou informa sem movimento.',
                      },
                      {
                        key: 'notifyOfficePaymentConfirmed' as const,
                        title: 'Para o escritório · Cliente confirmou pagamento ou enviou comprovante',
                        desc: 'Opcional: envia um e-mail ao escritório quando o cliente marca uma guia como paga no portal.',
                      },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-4 py-3.5 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--m3-on-surface)]">{item.title}</p>
                          <p className="text-[11.5px] text-[var(--m3-on-surface-variant)] mt-0.5">{item.desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(emailConfig[item.key])}
                          onChange={(e) => updateEmailConfig({ [item.key]: e.target.checked })}
                          className="sr-only peer"
                        />
                        <span className="w-9 h-5 rounded-full bg-slate-200 peer-checked:bg-[var(--m3-primary)] relative shrink-0 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4" />
                      </label>
                    ))}
                  </div>

                  {(emailConfig.notifyOfficeDocReceived || emailConfig.notifyOfficePaymentConfirmed) && (
                    <div className="space-y-1.5 pt-1">
                      <label className="block text-xs font-semibold text-[var(--m3-on-surface-variant)]">
                        E-mail do escritório para receber avisos (pode separar vários por vírgula)
                      </label>
                      <input
                        type="text"
                        value={emailConfig.officeAlertEmail || ''}
                        onChange={(e) => updateEmailConfig({ officeAlertEmail: e.target.value })}
                        placeholder={currentUser?.email || 'fiscal@seuescritorio.com.br, atendimento@seuescritorio.com.br'}
                        className="w-full border border-[var(--m3-outline-variant)] rounded-xl px-3.5 py-2 text-sm bg-[var(--m3-surface-lowest)] text-[var(--m3-on-surface)] focus:border-[var(--m3-primary)] focus:ring-2 focus:ring-[var(--m3-primary-container)] outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Prévia compacta */}
                <div className="rounded-2xl bg-[#F8FAFD] p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--m3-on-surface-variant)]">
                    <Sparkles size={13} className="text-[var(--m3-primary)]" />
                    Prévia do e-mail enviado ao cliente
                  </div>
                  <div className="rounded-2xl bg-white border border-[#e5eaf2] overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#eef2f6] flex items-center gap-3">
                      {officeLogo && (
                        <img src={officeLogo} alt="Logo" className="h-7 max-w-[90px] object-contain rounded" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--m3-on-surface)] truncate">
                          {emailConfig.senderName || safeOfficeData.companyName || 'Seu Escritório Contábil'}
                        </p>
                        <p className="text-[11px] text-[var(--m3-on-surface-variant)] truncate">
                          Portal do Cliente · Respostas para {emailConfig.replyToEmail || currentUser?.email || 'contato@escritorio.com.br'}
                        </p>
                      </div>
                    </div>
                    <div className="px-4 py-3 space-y-1">
                      <p className="text-[11px] font-semibold text-[var(--m3-primary)]">Guia disponível</p>
                      <p className="text-xs font-semibold text-[var(--m3-on-surface)]">DAS — Simples Nacional</p>
                      <p className="text-[11px] text-[var(--m3-on-surface-variant)]">
                        {emailConfig.customGreeting || 'Olá, Nome da Empresa,'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Envio de teste + Salvar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#eef2f6]">
                  <div className="flex items-center gap-2 flex-1 max-w-md">
                    <input
                      type="email"
                      value={testEmailTarget}
                      onChange={(e) => setTestEmailTarget(e.target.value)}
                      placeholder={emailConfig.replyToEmail || currentUser?.email || 'seu@email.com'}
                      className="flex-1 min-w-0 rounded-full bg-[#F0F4F9] border-0 px-4 h-10 text-xs text-[var(--m3-on-surface)] placeholder:text-slate-400 focus:ring-2 focus:ring-[var(--m3-primary-container)] outline-none"
                    />
                    <button
                      type="button"
                      disabled={sendingTestEmail}
                      onClick={() => void handleSendTestEmail()}
                      className="m3-btn-outlined h-10 px-4 rounded-full text-xs shrink-0 disabled:opacity-50"
                    >
                      <Send size={13} />
                      {sendingTestEmail ? 'Enviando...' : 'Testar'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSave}
                    className="m3-btn-filled h-10 px-6 text-xs shrink-0"
                  >
                    {showSavedFeedback ? <Check size={16} /> : <Save size={16} />}
                    {showSavedFeedback ? 'Salvo com sucesso!' : 'Salvar alterações'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 space-y-4">
            <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">Recursos adicionais</h4>
            <button
              type="button"
              onClick={() => window.open('https://calcsistemas.com.br/privacidade', '_blank')}
              className="w-full m3-btn-outlined rounded-full h-10 text-xs"
            >
              <ShieldCheck size={14} className="text-emerald-600" />
              Política de privacidade
            </button>
          </div>

          <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 flex flex-col items-center text-center space-y-4">
            <div className="h-11 w-11 bg-[#F0F4F9] rounded-full flex items-center justify-center text-[var(--m3-primary)]">
              <HelpCircle size={20} />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">Precisa de suporte?</h4>
              <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1">Estamos aqui para ajudar com sua conta.</p>
            </div>
            <button
              type="button"
              onClick={() => window.location.href = 'mailto:suporte@calcsistemas.com.br?subject=Chamado%20de%20suporte%20-%20Calc'}
              className="w-full m3-btn-outlined rounded-full h-10 text-xs"
            >
              Abrir Chamado
            </button>
          </div>

          {/* DANGER ZONE */}
          <div className="bg-[#FCE8E6] border-0 rounded-2xl p-6 space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#B3261E]">Excluir Conta</h4>
            <p className="text-xs text-[#8C1D18] leading-relaxed">
              Ao excluir sua conta, todos os seus dados, clientes e históricos serão removidos permanentemente e não poderão ser recuperados.
            </p>

            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="w-full py-2.5 px-4 bg-white hover:bg-white/90 text-[#B3261E] text-xs font-semibold rounded-full transition-colors flex items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
              >
                Excluir Minha Conta
              </button>
            ) : (
              <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-[#8C1D18] uppercase">
                    Digite <span className="underline italic">excluir</span> para confirmar
                  </label>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="excluir"
                    className="w-full border-0 rounded-xl px-3.5 py-2.5 text-xs bg-white text-[#8C1D18] focus:ring-2 focus:ring-[#B3261E]/30 outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(false);
                      setDeleteConfirmText('');
                    }}
                    className="py-2 bg-white text-[var(--m3-on-surface-variant)] text-xs font-semibold rounded-full hover:bg-white/90 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={deleteConfirmText.toLowerCase() !== 'excluir' || isDeleting}
                    className="py-2 bg-[#B3261E] text-white text-xs font-semibold rounded-full hover:brightness-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isDeleting ? 'Excluindo...' : 'Confirmar'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
