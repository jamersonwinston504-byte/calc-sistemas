import React from 'react';
import { Eye, ShieldCheck, Database, Lock } from 'lucide-react';

interface AppPrivacyPolicyProps {
  onNavigate: (page: any) => void;
}

export default function AppPrivacyPolicy({ onNavigate }: AppPrivacyPolicyProps) {
  const sections = [
    {
      title: "1. Coleta e Uso de Informações",
      icon: <Eye size={20} className="text-emerald-500" />,
      content: [
        { subtitle: "Informações Pessoais", text: "Coletamos dados como nome, e-mail e pagamento apenas via fornecimento voluntário para melhorar nossos serviços." },
        { subtitle: "Dados de Uso", text: "Registramos como os usuários interagem com o sistema para aprimorar a experiência e segurança." },
        { subtitle: "Cálculos e Dados", text: "Os valores inseridos são processados em tempo real apenas para gerar relatórios, sem armazenamento nominal sensível." }
      ]
    },
    {
      title: "2. Compartilhamento e Segurança",
      icon: <ShieldCheck size={20} className="text-emerald-500" />,
      content: [
        { subtitle: "Sem Venda de Dados", text: "Não vendemos ou alugamos seus dados. Exceções apenas para infraestrutura técnica essencial ou exigência legal." },
        { subtitle: "Segurança Robusta", text: "Implementamos criptografia e medidas de segurança de ponta para proteger seus dados contra acesso não autorizado." }
      ]
    },
    {
      title: "3. Seus Direitos e LGPD",
      icon: <Database size={20} className="text-emerald-500" />,
      content: "Trabalhamos em total conformidade com a LGPD. Você tem o direito de acessar, corrigir ou excluir seus dados cadastrados a qualquer momento através do seu perfil."
    }
  ];

  return (
    <div className="max-w-4xl space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-slate-400 text-[10px] font-medium">
            <span className="text-emerald-500">Privacidade & Segurança</span>
          </div>
          <h1 className="text-4xl font-bold text-slate-900">Política de Privacidade</h1>
        </div>
        <div className="px-6 py-3 bg-emerald-50 rounded-xl border border-emerald-100 flex items-center gap-3">
          <div className="size-2 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
          <p className="text-[10px] font-bold text-emerald-600 ">Compliance LGPD 2026</p>
        </div>
      </div>

      <div className="bg-white border border-slate-100 rounded-lg p-10 md:p-14 shadow-xl shadow-slate-200/50 space-y-14 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-50 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none"></div>

        <p className="text-lg font-medium text-slate-600 leading-relaxed italic border-l-4 border-emerald-500 pl-8 py-2 relative z-10">
          "Sua privacidade é nossa prioridade absoluta. O Calc opera sob os mais rigorosos padrões da Lei Geral de Proteção de Dados, garantindo que suas simulações e dados corporativos permaneçam sob seu total controle."
        </p>

        <div className="grid grid-cols-1 gap-14 relative z-10">
          {sections.map((section, idx) => (
            <div key={idx} className="group">
              <div className="flex items-center gap-6 mb-8 text-slate-900">
                <div className="size-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 border border-emerald-100 group-hover:scale-110 group-hover:rotate-3 transition-all duration-500 shadow-sm">
                  {section.icon}
                </div>
                <div>
                  <h3 className="text-xl font-bold leading-none mb-1">{section.title}</h3>
                  <div className="h-1 w-12 bg-emerald-500/20 rounded-full group-hover:w-20 transition-all duration-500"></div>
                </div>
              </div>

              <div className="pl-0 md:pl-18 space-y-8">
                {Array.isArray(section.content) ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {section.content.map((item, i) => (
                      <div key={i} className="bg-slate-50 p-8 rounded-xl border border-slate-100 transition-all hover:bg-white hover:shadow-2xl hover:shadow-emerald-500/10 hover:-translate-y-1">
                        <div className="flex items-center gap-2 mb-3">
                          <div className="size-1.5 bg-emerald-500 rounded-full"></div>
                          <h4 className="text-[11px] font-bold text-emerald-600 tracking-[0.2em]">{item.subtitle}</h4>
                        </div>
                        <p className="text-sm text-slate-500 font-medium leading-[1.6]">{item.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-emerald-50/30 p-10 rounded-[32px] border border-emerald-100/50 relative overflow-hidden group/box">
                    <div className="absolute top-0 left-0 w-2 h-full bg-emerald-500/20 group-hover/box:bg-emerald-500 transition-all"></div>
                    <p className="text-base text-slate-600 font-medium leading-relaxed max-w-3xl">
                      {section.content}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-12 border-t border-slate-100 text-center">
          <div className="inline-flex items-center gap-3 px-6 py-2 bg-slate-50 rounded-full border border-slate-100">
            <span className="size-2 bg-emerald-500 rounded-full"></span>
            <p className="text-[10px] font-bold text-slate-400 tracking-[0.3em]">Calc © 2026 • Auditoria Digital Garantida</p>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 rounded-[32px] p-10 text-white flex flex-col md:flex-row items-center justify-between gap-8 group overflow-hidden relative shadow-2xl">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full blur-3xl -mr-32 -mt-32 transition-colors group-hover:bg-white/10"></div>
        <div className="relative z-10 flex items-center gap-6">
          <div className="size-14 bg-white/10 rounded-xl flex items-center justify-center backdrop-blur-md">
            <Lock size={24} />
          </div>
          <div>
            <h4 className="text-lg font-bold mb-1">Dúvidas sobre seus dados?</h4>
            <p className="text-blue-100/70 text-sm font-medium">Contate nosso DPO especializado em LGPD.</p>
          </div>
        </div>
        <button className="relative z-10 bg-white text-slate-900 px-8 py-4 rounded-xl font-bold text-[11px] hover:scale-105 transition-all shadow-xl active:scale-95">
          Consultar Segurança
        </button>
      </div>
    </div>
  );
}
