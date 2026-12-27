import React, { useState } from 'react';
import PageHelp from '../components/PageHelp';
import { 
  ArrowLeft, User, Briefcase, Lock, Camera, Check, Save, 
  ShieldCheck, HelpCircle 
} from 'lucide-react';
import { auth, db } from '../services/firebase';
import { updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { maskPhone, maskCPF, maskCNPJ } from '../calculadoras/utils';
import { Page, PersonalData, OfficeData } from '../types';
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
  const safeOfficeData = officeData || { 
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

  const handleSave = () => {
    setShowSavedFeedback(true);
    setTimeout(() => setShowSavedFeedback(false), 3000);
    const firebaseUser = auth.currentUser;
    if (firebaseUser) {
      const updatedOfficeData = {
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

      updateDoc(doc(db, 'usuarios', firebaseUser.uid), payload)
        .then(() => {
          setOfficeData(updatedOfficeData);
          setPersonalData(personalData);
          localStorage.setItem(`officeData_${firebaseUser.uid}`, JSON.stringify(updatedOfficeData));
          localStorage.setItem(`personalData_${firebaseUser.uid}`, JSON.stringify(personalData));
          toast.success('Perfil atualizado com sucesso!');
        })
        .catch(err => {
          console.error('Erro ao salvar perfil no Firestore:', err);
          toast.error('Erro ao salvar alterações.');
        });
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {embedded ? (
          <p className="text-[var(--m3-on-surface-variant)] text-[13px]">
            Gerencie suas informações pessoais e os dados institucionais do escritório.
          </p>
        ) : (
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate('dashboard')}
              className="group p-2.5 hover:bg-[var(--m3-surface-container)] rounded-full transition-colors border border-[var(--m3-outline-variant)] bg-[var(--m3-surface-lowest)]"
            >
              <ArrowLeft size={18} className="text-[var(--m3-on-surface-variant)] group-hover:text-[var(--m3-on-surface)] transition-colors" />
            </button>
            <div>
              <div className="flex items-center gap-2"><h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Perfil</h1><PageHelp title="Perfil do escritório" description="Mantenha os dados institucionais usados na identificação do escritório e na comunicação com os clientes." items={["Revise contatos, endereço e informações cadastrais.", "Esses dados podem aparecer no portal e em documentos gerados.", "Mantenha as informações atualizadas para facilitar o atendimento."]} /></div>
              <p className="text-[var(--m3-on-surface-variant)] text-[13px] mt-0.5">Gerencie suas informações e as do seu escritório</p>
            </div>
          </div>
        )}

        <div className="inline-flex items-center rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)] self-start sm:self-auto">
          {[
            { id: 'pessoais', label: 'Dados pessoais', icon: <User size={14} />, restricted: false },
            { id: 'empresa', label: 'Dados do escritório', icon: <Briefcase size={14} />, restricted: false }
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
