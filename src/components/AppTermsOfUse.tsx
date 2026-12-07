import React from 'react';

interface AppTermsOfUseProps {
  onNavigate: (page: any) => void;
}

export default function AppTermsOfUse({ onNavigate }: AppTermsOfUseProps) {
  const sections = [
    {
      title: "1. Natureza do Serviço",
      content: "O Calc é uma plataforma digital (Software as a Service - SaaS) que fornece calculadoras e ferramentas de automação para auxiliar em apurações fiscais, trabalhistas e de gestão. O sistema é desenvolvido para otimizar a rotina de escritórios e consultores, fornecendo estimativas e memórias de cálculo baseadas nos dados inseridos pelo próprio usuário."
    },
    {
      title: "2. Isenção de Responsabilidade Técnica",
      content: [
        { subtitle: "Ferramenta de Apoio", text: "O Calc atua exclusivamente como uma ferramenta facilitadora. Os resultados gerados dependem inteiramente da precisão dos dados, alíquotas e variáveis inseridas pelo usuário." },
        { subtitle: "Validação Profissional", text: "O sistema não substitui o julgamento profissional, a consultoria jurídica ou a responsabilidade técnica do contador responsável. É dever do usuário conferir e validar todas as memórias de cálculo antes de utilizá-las para tomadas de decisão." },
        { subtitle: "Danos e Prejuízos", text: "O Calc não se responsabiliza por quaisquer danos diretos, indiretos, multas ou prejuízos decorrentes do uso inadequado das calculadoras ou de interpretações equivocadas da legislação." }
      ]
    },
    {
      title: "3. Cadastro, Assinaturas e Acesso",
      content: [
        { subtitle: "Uso Pessoal", text: "As credenciais de acesso são de uso exclusivo do titular da conta e não devem ser compartilhadas." },
        { subtitle: "Período de Teste", text: "Oferecemos 7 dias gratuitos. Após isso, a continuidade depende da contratação de um plano." },
        { subtitle: "Cancelamento", text: "Pode ser feito a qualquer momento pelo painel. Interrompe cobranças futuras, sem reembolso de períodos já pagos." }
      ]
    },
    {
      title: "4. Propriedade Intelectual",
      content: "Todo o conteúdo, incluindo logotipos, design, códigos e algoritmos, são de propriedade exclusiva do Calc. Nos planos Whitelabel, o usuário declara ter direitos sobre as imagens inseridas."
    },
    {
      title: "5. Disponibilidade e Alterações",
      content: "Buscamos 24h de disponibilidade, mas suspensões podem ocorrer para manutenção. Reservamo-nos o direito de modificar estes Termos a qualquer momento, com efeito imediato após publicação."
    }
  ];

  return (
    <div className="max-w-4xl space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-4xl font-bold text-slate-900 mb-2">Termos e Condições</h1>
          <p className="text-slate-500 text-sm font-medium leading-none">Contrato de Uso - Calc</p>
        </div>
        <div className="px-4 py-2 bg-blue-50 rounded-xl border border-blue-100">
          <p className="text-[10px] font-bold text-blue-600 ">Última Atualização: Março 2026</p>
        </div>
      </div>

      <div className="bg-white border border-slate-100 rounded-xl p-10 shadow-sm space-y-12">
        <p className="text-base font-medium text-slate-600 leading-relaxed italic border-l-4 border-blue-500 pl-6">
          "Ao acessar e utilizar o nosso sistema, você concorda em cumprir e ficar vinculado aos seguintes Termos e Condições de Uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nossos serviços."
        </p>

        <div className="grid grid-cols-1 gap-12">
          {sections.map((section, idx) => (
            <div key={idx} className="group">
              <div className="flex items-center gap-4 mb-6">
                <div className="size-8 bg-blue-600 text-white rounded-lg flex items-center justify-center text-xs font-bold">
                  0{idx + 1}
                </div>
                <h3 className="text-lg font-bold text-slate-900 ">{section.title}</h3>
              </div>

              <div className="pl-12 space-y-6">
                {Array.isArray(section.content) ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {section.content.map((item, i) => (
                      <div key={i} className="bg-slate-50 p-6 rounded-xl border border-slate-100 transition-all hover:shadow-md">
                        <h4 className="text-[11px] font-bold text-blue-600 mb-2">{item.subtitle}</h4>
                        <p className="text-sm text-slate-600 font-medium leading-relaxed">{item.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-600 font-medium leading-relaxed max-w-3xl">
                    {section.content}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-10 border-t border-slate-100 text-center">
          <p className="text-xs font-bold text-slate-400">© 2026 Calc · Todos os direitos reservados</p>
        </div>
      </div>
    </div>
  );
}
