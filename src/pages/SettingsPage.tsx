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
    <div className="max-w-5xl space-y-12 pb-20">
      <div>
        <div className="mb-2 flex items-center gap-2"><h2 className="text-3xl font-bold text-slate-900">Configurações</h2><PageHelp title="Configurações" description="Ajuste preferências e parâmetros gerais usados pelo sistema e pela conta do escritório." items={["Revise cada opção antes de salvar.", "Algumas mudanças afetam todos os usuários do escritório.", "Configurações operacionais específicas continuam dentro de cada módulo."]} /></div>
        <p className="text-slate-400">Gerencie sua conta e as preferências da plataforma.</p>
      </div>

      <div className="space-y-10">
        <section className="bg-white border border-slate-200 rounded-lg p-10">
          <h3 className="text-sm font-bold text-slate-400 mb-8 font-bold">Identidade Visual</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div className="space-y-4">
              <p className="text-sm font-bold text-slate-900">Logomarca</p>
              <div
                className="aspect-video w-full rounded-lg border-2 border-dashed border-slate-200 flex flex-col items-center justify-center bg-slate-50 hover:border-blue-600 transition-all cursor-pointer group"
              >
                <span className="material-symbols-outlined text-[48px] text-slate-300 group-hover:text-blue-600 transition-all">add_photo_alternate</span>
                <span className="text-[10px] font-semibold text-slate-400 mt-2">Clique para Upload</span>
              </div>
            </div>
            <div className="space-y-4">
              <p className="text-sm font-bold text-slate-900">Cor de Destaque</p>
              <div className="flex items-center gap-4">
                <div className="size-14 rounded-lg bg-blue-600 shadow-inner border border-slate-200"></div>
                <div className="flex-1">
                  <input
                    className="w-full border-b-2 border-slate-200 focus:border-blue-600 transition-all py-2 text-lg font-bold bg-transparent outline-none"
                    type="text"
                    defaultValue="#1c304F"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-10">
          <h3 className="text-sm font-bold text-slate-400 mb-8 font-bold">Informações da Empresa</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
            <div className="space-y-2">
              <label className="block text-xs font-normal text-slate-500 mb-2 ml-1">Razão Social</label>
              <input
                className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                placeholder="Minha Empresa LTDA"
                type="text"
                value={companyInfo.companyName}
                onChange={(e) => handleChange('companyName', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-normal text-slate-500 mb-2 ml-1">CNPJ</label>
              <input
                className="w-full bg-white border border-slate-200 rounded-lg px-4 py-2 text-sm md:text-base text-slate-700 font-medium focus:border-blue-500 focus:ring-4 focus:ring-blue-50 outline-none transition-all shadow-sm shadow-slate-200/50"
                placeholder="00.000.000/0000-00"
                type="text"
                value={companyInfo.cnpj}
                onChange={(e) => handleChange('cnpj', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-semibold text-slate-400">Email de Contato</label>
              <input
                className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                placeholder="contato@empresa.com"
                type="email"
                value={companyInfo.email}
                onChange={(e) => handleChange('email', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-semibold text-slate-400">Telefone</label>
              <input
                className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                placeholder="(00) 00000-0000"
                type="text"
                value={companyInfo.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
              />
            </div>
          </div>

          <div className="mt-12">
            <h4 className="text-[10px] font-semibold text-slate-400 mb-6">Endereço</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-x-8 gap-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-semibold text-slate-400">CEP</label>
                <input
                  className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                  placeholder="00000-000"
                  type="text"
                  value={companyInfo.cep}
                  onChange={(e) => handleChange('cep', e.target.value)}
                />
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="text-[10px] font-semibold text-slate-400">Rua</label>
                <input
                  className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                  placeholder="Nome da rua"
                  type="text"
                  value={companyInfo.logradouro}
                  onChange={(e) => handleChange('logradouro', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-semibold text-slate-400">Número</label>
                <input
                  className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                  placeholder="123"
                  type="text"
                  value={companyInfo.numero}
                  onChange={(e) => handleChange('numero', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-semibold text-slate-400">Complemento</label>
                <input
                  className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                  placeholder="Apto, Sala, etc"
                  type="text"
                  value={companyInfo.complemento}
                  onChange={(e) => handleChange('complemento', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-semibold text-slate-400">Bairro</label>
                <input
                  className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                  placeholder="Bairro"
                  type="text"
                  value={companyInfo.bairro}
                  onChange={(e) => handleChange('bairro', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-semibold text-slate-400">Cidade</label>
                <input
                  className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
                  placeholder="Cidade"
                  type="text"
                  value={companyInfo.cidade}
                  onChange={(e) => handleChange('cidade', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-semibold text-slate-400">UF</label>
                <input
                  className="w-full border-b border-slate-200 focus:border-blue-600 transition-all py-2 text-sm font-medium bg-transparent outline-none"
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

        <div className="flex justify-end gap-6 pt-6">
          <button className="text-[10px] font-bold text-slate-400 hover:text-slate-900 transition-all">Descartar</button>
          <button onClick={handleSave} className="px-10 py-3.5 bg-blue-600 text-white font-bold text-[11px] rounded-lg hover:bg-blue-700 transition-all shadow-sm shadow-blue-600/10">
            {savedFeedback ? 'Salvo!' : 'Salvar Alterações'}
          </button>
        </div>
      </div>
    </div>
  );
}
