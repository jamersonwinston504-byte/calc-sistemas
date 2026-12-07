import React, { useState } from 'react';
import { Search, ChevronDown, ChevronUp, MessageCircle, HelpCircle, Mail, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface HelpFaqItem {
  question: string;
  answer: string;
  category: string;
}

const helpItems: HelpFaqItem[] = [
  {
    category: 'Geral',
    question: 'O sistema CALC é um software contábil completo?',
    answer: 'Não, o CALC é uma plataforma de inteligência e suporte à decisão. Ele não substitui o seu sistema de ERP Contábil (como Domínio, Alterdata, Questor, etc), mas sim o complementa com simuladores avançados, gestão de processos e portal do cliente moderno.'
  },
  {
    category: 'Relatórios',
    question: 'Como faço para imprimir os relatórios com a minha logomarca?',
    answer: 'Para que sua logomarca apareça nos relatórios em PDF, você deve estar no Plano Escritório. Basta acessar "Perfil Escritório", fazer o upload da sua logo e ela será aplicada automaticamente em todas as memórias de cálculo.'
  },
  {
    category: 'Stripe',
    question: 'Como funciona o cancelamento da assinatura?',
    answer: 'Você pode cancelar sua assinatura a qualquer momento através do Portal de Faturamento do Stripe (link no rodapé da página de Assinaturas). Após o cancelamento, seu acesso permanecerá ativo até o final do período já pago.'
  },
  {
    category: 'Segurança',
    question: 'Meus dados e de meus clientes estão seguros?',
    answer: 'Sim! Utilizamos a infraestrutura do Google Cloud (Firebase) com criptografia de ponta a ponta. Não compartilhamos seus dados com terceiros e seguimos rigorosamente a LGPD.'
  },
  {
    category: 'Calculadoras',
    question: 'As calculadoras são atualizadas de acordo com a legislação?',
    answer: 'Nossa equipe jurídica e contábil revisa os cálculos mensalmente. Sempre que há uma mudança em tabelas de INSS, IRPF ou alíquotas de impostos federais/estaduais, o sistema é atualizado automaticamente sem custo adicional.'
  }
];

export const HelpPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filteredFaqs = helpItems.filter(item => 
    item.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.answer.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="text-center space-y-6">
        <div className="inline-flex items-center justify-center p-3 bg-blue-50 text-blue-600 rounded-2xl mb-4 group-hover:scale-110 transition-transform">
          <HelpCircle size={40} />
        </div>
        <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight">Como podemos ajudar?</h2>
        <p className="text-slate-500 text-lg max-w-2xl mx-auto leading-relaxed">
          Encontre respostas rápidas para suas dúvidas ou entre em contato com nosso time de especialistas.
        </p>

        <div className="max-w-xl mx-auto relative group mt-8">
          <div className="absolute inset-y-0 left-6 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
            <Search size={22} />
          </div>
          <input
            type="text"
            placeholder="Pesquise por palavras-chave (ex: logo, assinatura, ST)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-16 pr-8 py-5 bg-white border border-slate-200 rounded-3xl text-slate-800 text-lg shadow-xl shadow-slate-100/50 outline-none focus:ring-4 focus:ring-blue-100/50 focus:border-blue-600 transition-all font-medium"
          />
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <a href="https://wa.me/5582999999999" target="_blank" rel="noopener noreferrer" className="bg-white p-8 rounded-3xl border border-slate-200 hover:border-blue-600 hover:shadow-2xl hover:shadow-blue-100/50 transition-all group">
          <div className="p-4 bg-emerald-50 text-emerald-600 rounded-2xl w-fit mb-6 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
            <MessageCircle size={32} />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-2">WhatsApp</h3>
          <p className="text-slate-500 text-sm leading-relaxed mb-4">Suporte instantâneo para dúvidas técnicas e comerciais.</p>
          <div className="flex items-center text-emerald-600 font-bold text-sm tracking-wide gap-2 group-hover:gap-3 transition-all">
            Falar agora <ExternalLink size={14} />
          </div>
        </a>

        <div className="bg-white p-8 rounded-3xl border border-slate-200 hover:border-blue-600 hover:shadow-2xl hover:shadow-blue-100/50 transition-all group cursor-pointer">
          <div className="p-4 bg-blue-50 text-blue-600 rounded-2xl w-fit mb-6 group-hover:bg-blue-600 group-hover:text-white transition-colors">
            <Mail size={32} />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-2">E-mail</h3>
          <p className="text-slate-500 text-sm leading-relaxed mb-4">Envie sua dúvida ou sugestão para nossa equipe.</p>
          <div className="flex items-center text-blue-600 font-bold text-sm tracking-wide gap-2 group-hover:gap-3 transition-all">
            suporte@calc.com.br <ExternalLink size={14} />
          </div>
        </div>

        <div className="bg-slate-900 p-8 rounded-3xl border border-slate-800 shadow-2xl shadow-slate-200 transition-all group">
          <div className="p-4 bg-white/10 text-white rounded-2xl w-fit mb-6">
            <HelpCircle size={32} />
          </div>
          <h3 className="text-xl font-bold text-white mb-2">Base de Conhecimento</h3>
          <p className="text-slate-400 text-sm leading-relaxed mb-4">Tutoriais detalhados e guias de uso avançado do CALC.</p>
          <div className="flex items-center text-blue-400 font-bold text-sm tracking-wide gap-2">
            Em Breve
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-2xl font-bold text-slate-900 px-4">Perguntas Frequentes (FAQ)</h3>
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden divide-y divide-slate-100 shadow-xl shadow-slate-100/50">
          {filteredFaqs.map((faq, index) => (
            <div key={index} className="transition-all hover:bg-slate-50/50">
              <button 
                onClick={() => setOpenIndex(openIndex === index ? null : index)}
                className="w-full flex items-center justify-between p-7 text-left group"
              >
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">{faq.category}</span>
                  <h4 className="text-lg font-bold text-slate-800 transition-colors group-hover:text-blue-700">{faq.question}</h4>
                </div>
                <div className={`p-2 rounded-xl transition-all ${openIndex === index ? 'bg-blue-600 text-white rotate-180' : 'bg-slate-100 text-slate-500'}`}>
                  {openIndex === index ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                </div>
              </button>
              <AnimatePresence>
                {openIndex === index && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden bg-slate-50/50"
                  >
                    <div className="px-7 pb-8 pt-0">
                      <p className="text-slate-600 text-lg leading-relaxed font-medium">
                        {faq.answer}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
          {filteredFaqs.length === 0 && (
            <div className="p-16 text-center">
              <p className="text-slate-500 font-bold text-lg">Nenhum resultado encontrado para sua busca.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
