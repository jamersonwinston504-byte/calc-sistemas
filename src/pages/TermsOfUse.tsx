import { Lock, ArrowLeft, ShieldCheck, Database, Gavel, UserPlus, FileText, CheckCircle2 } from 'lucide-react';
import { Page } from '../types';

export default function TermsOfUse({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const sections = [
    {
      title: "1. Natureza do Serviço",
      icon: <Database size={20} className="text-blue-500" />,
      content: "O Calc é uma plataforma digital (Software as a Service - SaaS) que fornece calculadoras e ferramentas de automação para auxiliar em apurações fiscais, trabalhistas e de gestão. O sistema é desenvolvido para otimizar a rotina de escritórios e consultores, fornecendo estimativas e memórias de cálculo baseadas nos dados inseridos pelo próprio usuário."
    },
    {
      title: "2. Isenção de Responsabilidade Técnica",
      icon: <ShieldCheck size={20} className="text-emerald-500" />,
      content: [
        { subtitle: "Ferramenta de Apoio", text: "O Calc atua exclusivamente como uma ferramenta facilitadora. Os resultados gerados dependem inteiramente da precisão dos dados, alíquotas e variáveis inseridas pelo usuário." },
        { subtitle: "Validação Profissional", text: "O sistema não substitui o julgamento profissional, a consultoria jurídica ou a responsabilidade técnica do contador responsável. É dever do usuário conferir e validar todas as memórias de cálculo antes de utilizá-las para tomadas de decisão." },
        { subtitle: "Danos e Prejuízos", text: "O Calc não se responsabiliza por quaisquer danos diretos, indiretos, multas ou prejuízos decorrentes do uso inadequado das calculadoras ou de interpretações equivocadas da legislação." }
      ]
    },
    {
      title: "3. Cadastro, Assinaturas e Acesso",
      icon: <UserPlus size={20} className="text-indigo-500" />,
      content: [
        { subtitle: "Uso Pessoal", text: "As credenciais de acesso são de uso exclusivo do titular da conta e não devem ser compartilhadas." },
        { subtitle: "Período de Teste", text: "Oferecemos 7 dias gratuitos. Após isso, a continuidade depende da contratação de um plano." },
        { subtitle: "Cancelamento", text: "Pode ser feito a qualquer momento pelo painel. Interrompe cobranças futuras, sem reembolso de períodos já pagos." }
      ]
    },
    {
      title: "4. Propriedade Intelectual",
      icon: <Gavel size={20} className="text-amber-500" />,
      content: "Todo o conteúdo, incluindo logotipos, design, códigos e algoritmos, são de propriedade exclusiva do Calc. Nos planos Whitelabel, o usuário declara ter direitos sobre as imagens inseridas."
    },
    {
      title: "5. Disponibilidade e Alterações",
      icon: <CheckCircle2 size={20} className="text-slate-500" />,
      content: "Buscamos 24h de disponibilidade, mas suspensões podem ocorrer para manutenção. Reservamo-nos o direito de modificar estes Termos a qualquer momento, com efeito imediato após publicação."
    }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-4xl font-bold text-slate-900 mb-2 tracking-tight">Termos e Condições</h1>
          <p className="text-slate-500 text-sm font-medium leading-none">Contrato de Uso e Responsabilidade - Calc</p>
        </div>
        <button
          onClick={() => onNavigate('dashboard')}
          className="group flex items-center gap-2 text-[10px] font-bold text-slate-400 hover:text-blue-600 transition-all bg-white px-4 py-2.5 rounded-lg border border-slate-100 hover:border-blue-100 hover:shadow-sm"
        >
          <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
          Voltar ao Painel
        </button>
      </div>

      <div className="space-y-6">
        {sections.map((section, idx) => (
          <div key={idx} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
            <div className="p-8 space-y-6">
              <div className="flex items-center gap-4">
                <div className="size-10 bg-slate-50 rounded-lg flex items-center justify-center border border-slate-100/50">
                  {section.icon}
                </div>
                <h3 className="text-lg font-bold text-slate-900 tracking-tight">{section.title}</h3>
              </div>
              
              <div className="pl-14">
                {Array.isArray(section.content) ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {section.content.map((item, i) => (
                      <div key={i} className="p-6 bg-slate-50 border border-slate-100 rounded-xl space-y-2 hover:bg-white hover:border-blue-100 transition-all group">
                        <div className="flex items-center gap-2">
                           <div className="size-1.5 rounded-full bg-blue-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                           <h4 className="text-xs font-bold text-slate-800">{item.subtitle}</h4>
                        </div>
                        <p className="text-xs text-slate-500 font-medium leading-relaxed">{item.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 bg-slate-50/50 border border-slate-100 rounded-xl border-dashed">
                    <p className="text-sm text-slate-600 font-medium leading-relaxed">
                      {section.content}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-slate-900 rounded-2xl p-10 text-white flex flex-col md:flex-row items-center justify-between gap-8 group overflow-hidden relative shadow-xl">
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
        <button className="relative z-10 bg-white text-slate-900 px-8 py-3.5 rounded-lg font-bold text-[11px] hover:scale-105 transition-all shadow-xl active:scale-95">
          Consultar Segurança
        </button>
      </div>

      <div className="text-center pt-8 border-t border-slate-100 mt-10">
        <p className="text-[10px] font-bold text-slate-400 tracking-[0.2em]">© 2026 CALC • Todos os direitos reservados</p>
      </div>
    </div>
  );
}
