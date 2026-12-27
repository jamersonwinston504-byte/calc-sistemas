import React, { useState } from 'react';
import PageHelp from '../components/PageHelp';
import { maskCNPJ, maskCEP } from '../calculadoras/utils';

interface SettingsPageProps {
  companyInfo: any;
  setCompanyInfo: any;
  onSave?: () => void;
}

export default function SettingsPage({ companyInfo, setCompanyInfo, onSave }: SettingsPageProps) {
  const [savedFeedback, setSavedFeedback] = useState(false);

  const handleChange = (field: string, value: string) => {
    let formattedValue = value;
    if (field === 'cnpj') formattedValue = maskCNPJ(value);
    if (field === 'cep') formattedValue = maskCEP(value);

    setCompanyInfo((prev: any) => ({ ...prev, [field]: formattedValue }));
  };

  const handleSave = () => {
    onSave?.();
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 3000);
  };

  return (
    <div className="max-w-5xl space-y-8 pb-16">
      <div>
        <div className="mb-1 flex items-center gap-2">
          <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Configurações</h2>
          <PageHelp title="Configurações" description="Ajuste preferências e parâmetros gerais usados pelo sistema e pela conta do escritório." items={["Revise cada opção antes de salvar.", "Algumas mudanças afetam todos os usuários do escritório.", "Configurações operacionais específicas continuam dentro de cada módulo."]} />
        </div>
        <p className="text-sm text-[#444746]">Gerencie sua conta e as preferências da plataforma.</p>
      </div>

      <div className="space-y-6">
        <section className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 sm:p-8">
          <h3 className="text-xs font-semibold text-[#747775] uppercase tracking-wider mb-6">Identidade visual</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-3">
              <p className="text-sm font-semibold text-[#1F1F1F]">Logomarca</p>
              <div
                className="aspect-video w-full rounded-2xl border border-dashed border-[#C4C7C5] flex flex-col items-center justify-center bg-[#F8FAFD] hover:bg-[#D3E3FD]/40 hover:border-[var(--m3-primary)] transition-all cursor-pointer group"
              >
                <span className="material-symbols-outlined text-[42px] text-[#747775] group-hover:text-[var(--m3-primary)] transition-all">add_photo_alternate</span>
                <span className="text-xs font-medium text-[#444746] mt-2">Clique para enviar</span>
              </div>
            </div>
            <div className="space-y-3">
              <p className="text-sm font-semibold text-[#1F1F1F]">Cor de destaque</p>
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-2xl bg-[var(--m3-primary)] shrink-0 shadow-[0_1px_3px_rgba(15,23,42,0.12)]"></div>
                <div className="flex-1">
                  <input
                    className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1F1F1F] outline-none transition-all"
                    type="text"
                    defaultValue="#0B57D0"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 sm:p-8">
          <h3 className="text-xs font-semibold text-[#747775] uppercase tracking-wider mb-6">Informações da empresa</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#444746]">Razão social</label>
              <input
                className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] outline-none transition-all"
                placeholder="Minha Empresa LTDA"
                type="text"
                value={companyInfo.companyName}
                onChange={(e) => handleChange('companyName', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#444746]">CNPJ</label>
              <input
                className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] tabular-nums outline-none transition-all"
                placeholder="00.000.000/0000-00"
                type="text"
                value={companyInfo.cnpj}
                onChange={(e) => handleChange('cnpj', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#444746]">E-mail de contato</label>
              <input
                className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] outline-none transition-all"
                placeholder="contato@empresa.com"
                type="email"
                value={companyInfo.email}
                onChange={(e) => handleChange('email', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#444746]">Telefone</label>
              <input
                className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] tabular-nums outline-none transition-all"
                placeholder="(00) 00000-0000"
                type="text"
                value={companyInfo.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
              />
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#eef2f6]">
            <h4 className="text-xs font-semibold text-[#747775] uppercase tracking-wider mb-5">Endereço</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#444746]">CEP</label>
                <input
                  className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] tabular-nums outline-none transition-all"
                  placeholder="00000-000"
                  type="text"
                  value={companyInfo.cep}
                  onChange={(e) => handleChange('cep', e.target.value)}
                />
              </div>
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-medium text-[#444746]">Rua</label>
                <input
                  className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] outline-none transition-all"
                  placeholder="Nome da rua"
                  type="text"
                  value={companyInfo.logradouro}
                  onChange={(e) => handleChange('logradouro', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#444746]">Número</label>
                <input
                  className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] tabular-nums outline-none transition-all"
                  placeholder="123"
                  type="text"
                  value={companyInfo.numero}
                  onChange={(e) => handleChange('numero', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#444746]">Complemento</label>
                <input
                  className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] outline-none transition-all"
                  placeholder="Apto, Sala, etc"
                  type="text"
                  value={companyInfo.complemento}
                  onChange={(e) => handleChange('complemento', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#444746]">Bairro</label>
                <input
                  className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] outline-none transition-all"
                  placeholder="Bairro"
                  type="text"
                  value={companyInfo.bairro}
                  onChange={(e) => handleChange('bairro', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#444746]">Cidade</label>
                <input
                  className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] outline-none transition-all"
                  placeholder="Cidade"
                  type="text"
                  value={companyInfo.cidade}
                  onChange={(e) => handleChange('cidade', e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#444746]">UF</label>
                <input
                  className="w-full bg-[#F0F4F9] border border-transparent focus:bg-white focus:border-[var(--m3-primary)] rounded-xl px-4 py-2.5 text-sm text-[#1F1F1F] outline-none transition-all"
                  placeholder="AL"
                  type="text"
                  maxLength={2}
                  value={companyInfo.uf}
                  onChange={(e) => handleChange('uf', e.target.value.toUpperCase())}
                />
              </div>
            </div>
          </div>
        </section>

        <div className="flex justify-end items-center gap-3 pt-2">
          <button className="px-5 py-2.5 rounded-full text-xs font-medium text-[#444746] hover:bg-[#F0F4F9] hover:text-[#1F1F1F] transition-all">Descartar</button>
          <button onClick={handleSave} className="px-7 py-2.5 bg-[var(--m3-primary)] text-white font-medium text-xs rounded-full hover:opacity-95 transition-all">
            {savedFeedback ? 'Salvo!' : 'Salvar alterações'}
          </button>
        </div>
      </div>
    </div>
  );
}
