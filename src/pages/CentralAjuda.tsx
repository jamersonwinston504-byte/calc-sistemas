import React, { useState } from 'react';
import PageHelp from '../components/PageHelp';
import { ArrowLeft, Search, BookOpen, HelpCircle, FileText, Mail, Sparkles, Receipt, Users, BarChart3, ChevronDown, MessageSquare, ShieldCheck, Zap, X } from 'lucide-react';
import { Page } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface CentralAjudaProps {
  onNavigate: (page: Page) => void;
  onNavigateBack?: () => void;
}

const faqData = {
  geral: [
    { q: 'Como o Calc garante a precisão dos cálculos jurídicos e trabalhistas?', r: 'Nossa base de conhecimento é atualizada automaticamente com as legislações vigentes para 2026 (CLT, INSS, IRRF) e súmulas do TST. Os cálculos possuem tripla checagem contra tabelas fiscais oficiais.' },
    { q: 'Posso colocar a logo do meu escritório nos relatórios?', r: 'Sim! Nos planos Consultor e Escritório, você pode importar sua logo em Configurações > Perfil. Todos os PDFs gerados carregarão automaticamente sua marca.' },
    { q: 'O Calc é seguro para dados sensíveis?', r: 'Totalmente. Utilizamos criptografia AES-256 e estamos em total conformidade com a LGPD. Não armazenamos dados nominais sensíveis que possam identificar pessoas físicas sem necessidade.' },
    { q: 'Como funciona o suporte técnico?', r: 'Oferecemos suporte via ticket e e-mail com tempo de resposta prioritário de até 24 horas úteis para assinantes ativos.' },
    { q: 'Cálculos de 2026 já estão disponíveis?', r: 'Sim! Todas as nossas ferramentas já operam com o novo teto do INSS e as faixas atualizadas do IRRF para o ano-calendário de 2026.' }
  ],
  modulos: [
    { q: 'Como funciona o novo módulo de obrigações?', r: 'O módulo de obrigações (tarefas) permite gerenciar todos os prazos do escritório. Você pode criar modelos de obrigações, vincular a clientes e acompanhar o status de entrega em tempo real na matriz de prazos.' },
    { q: 'O que é a matriz de prazos?', r: 'É uma visão consolidada onde você enxerga todas as obrigações (federais, estaduais, municipais) de todos os clientes, separadas por departamento e status.' },
    { q: 'Posso gerenciar processos de abertura/alteração?', r: 'Sim, o módulo de processos foi desenhado especificamente para trâmites de legalização, permitindo o acompanhamento passo a passo de protocolos em juntas comerciais e órgãos públicos.' },
    { q: 'Como usar o crm de clientes?', r: 'No menu clientes, você pode centralizar toda a documentação, gerenciar contatos, sócios e históricos de atendimento de cada empresa da sua carteira.' }
  ],
  fiscal: [
    { q: 'As calculadoras suportam o Simples Nacional?', r: 'Sim. Temos módulos especializados para cálculo do DAS, segregando receitas por anexos (I a V) e considerando variações de alíquotas progressivas.' },
    { q: 'O cálculo de ICMS ST está atualizado?', r: 'Sim, nossas ferramentas de ICMS Substituição Tributária consideram MVA, alíquotas interestaduais e o FCP conforme a unidade federativa.' },
    { q: 'Posso exportar memórias de cálculo de ISS?', r: 'Com certeza. Todas as apurações fiscais geram relatórios detalhados com as alíquotas e bases utilizadas, prontos para anexo em e-mails.' },
  ],
  pessoal: [
    { q: 'O cálculo de rescisão segue a nova jurisprudência?', r: 'Sim. Nossos cálculos consideram aviso prévio indenizado, férias proporcionais e as multas do FGTS conforme a legislação trabalhista de 2026.' },
    { q: 'As férias consideram o abono pecuniário?', r: 'Sim. A calculadora de férias permite simular tanto o período integral quanto a venda de 1/3 das férias com cálculo automático do terço constitucional.' },
    { q: 'A ferramenta de custo de funcionário projeta provisões?', r: 'Sim. Ela projeta o custo total anual incluindo FGTS, férias, 13º e as respectivas provisões mensais para o caixa da empresa.' },
  ],
  gestao: [
    { q: 'O que são os índices de liquidez calculados?', r: 'Fornecemos cálculos automatizados de liquidez corrente, seca, imediata e geral para análise profunda da saúde financeira das empresas.' },
    { q: 'Como funciona a calculadora de markup?', r: 'Ela define o preço de venda ideal considerando custos unitários, despesas variáveis, impostos e a margem de lucro líquida desejada pelo cliente.' },
    { q: 'Posso usar as análises gerenciais em reuniões?', r: 'Sim. Os relatórios de DRE gerencial e índices foram desenhados com o padrão premium para serem apresentados diretamente a diretores e clientes.' },
  ]
};

const tabs = [
  { id: 'geral', label: 'Dúvidas Gerais', icon: <Sparkles size={16} /> },
  { id: 'modulos', label: 'Novos Módulos', icon: <Zap size={16} /> },
  { id: 'fiscal', label: 'Fiscal', icon: <Receipt size={16} /> },
  { id: 'pessoal', label: 'Pessoal', icon: <Users size={16} /> },
  { id: 'gestao', label: 'Gestão/Financeiro', icon: <BarChart3 size={16} /> },
];

const CentralAjuda: React.FC<CentralAjudaProps> = ({ onNavigate, onNavigateBack }) => {
  const [activeTab, setActiveTab] = useState<keyof typeof faqData>('geral');
  const [searchTerm, setSearchTerm] = useState('');
  const [openItems, setOpenItems] = useState<string[]>([]);

  const toggleItem = (id: string) => {
    setOpenItems(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const filteredFaq = faqData[activeTab].filter(item =>
    item.q.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.r.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="pb-16 selection:bg-[var(--m3-primary-container)] selection:text-[var(--m3-on-primary-container)]">
      {/* Header */}
      <div className="border-b border-[#eef2f6] sticky top-0 z-30 bg-[var(--m3-surface)]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <button
                onClick={() => onNavigateBack ? onNavigateBack() : onNavigate('dashboard')}
                className="w-9 h-9 flex items-center justify-center hover:bg-[#F0F4F9] rounded-full transition-colors text-[#444746]"
                title="Voltar"
              >
                <ArrowLeft size={19} />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[22px] font-bold text-[var(--m3-on-surface)] tracking-tight flex items-center gap-2">
                    <HelpCircle size={20} className="text-[var(--m3-primary)]" />
                    Central de Ajuda
                  </h1>
                  <PageHelp title="Central de Ajuda" description="Encontre respostas rápidas sobre os módulos, cálculos e rotinas disponíveis no Sistema Calc." items={["Pesquise pelo nome do recurso ou pela sua dúvida.", "Consulte as perguntas frequentes por categoria.", "Use os guias para aprender os fluxos passo a passo."]} />
                </div>
                <p className="text-[#444746] text-xs font-medium">Tudo o que você precisa para dominar o Sistema Calc</p>
              </div>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775]" size={16} />
              <input
                type="text"
                placeholder="Buscar por 'Rescisão', 'DAS', 'Obrigação'..."
                className="w-full pl-10 pr-9 py-2.5 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] border-0 rounded-full text-sm text-[#1F1F1F] focus:ring-2 focus:ring-[var(--m3-primary)]/20 transition-all outline-none font-medium placeholder:text-[#747775]"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#747775] hover:text-[#1F1F1F]">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
        {/* Quick Access Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-12">
          <motion.div
            whileHover={{ y: -2 }}
            className="bg-white p-6 rounded-2xl border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_14px_rgba(15,23,42,0.07)] transition-all group cursor-pointer"
            onClick={() => onNavigate('guias-manuais')}
          >
            <div className="w-12 h-12 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-2xl flex items-center justify-center mb-5 group-hover:bg-[var(--m3-primary)] group-hover:text-white transition-colors">
              <BookOpen size={24} />
            </div>
            <h3 className="text-base font-semibold text-[#1F1F1F] mb-1.5">Guias e Manuais</h3>
            <p className="text-[#444746] text-sm leading-relaxed">
              Tutoriais passo a passo para dominar cada funcionalidade e calculadora do sistema.
            </p>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            className="bg-white p-6 rounded-2xl border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_14px_rgba(15,23,42,0.07)] transition-all group cursor-pointer"
            onClick={() => onNavigate('base-juridica')}
          >
            <div className="w-12 h-12 bg-[#E6F4EA] text-[#137333] rounded-2xl flex items-center justify-center mb-5 group-hover:bg-[#137333] group-hover:text-white transition-colors">
              <FileText size={24} />
            </div>
            <h3 className="text-base font-semibold text-[#1F1F1F] mb-1.5">Base Jurídica</h3>
            <p className="text-[#444746] text-sm leading-relaxed">
              Consulte as legislações, súmulas e tabelas que fundamentam nossos motores de cálculo.
            </p>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            className="bg-[var(--m3-primary-container)] p-6 rounded-2xl border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all group relative overflow-hidden"
          >
            <div className="w-12 h-12 bg-white/80 text-[var(--m3-primary)] rounded-2xl flex items-center justify-center mb-5">
              <ShieldCheck size={24} />
            </div>
            <h3 className="text-base font-semibold text-[var(--m3-on-primary-container)] mb-1.5">Segurança de Dados</h3>
            <p className="text-[var(--m3-on-primary-container)]/80 text-sm leading-relaxed">
              Saiba como protegemos as informações transacionais e respeitamos a LGPD em todos os módulos.
            </p>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* FAQ Engine */}
          <div className="lg:col-span-8">
            <h2 className="text-lg font-semibold text-[#1F1F1F] mb-5 flex items-center gap-2.5">
              <HelpCircle className="text-[var(--m3-primary)]" size={20} />
              Perguntas frequentes
            </h2>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-2 mb-6 overflow-x-auto pb-1 scrollbar-hide">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id
                    ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                    : 'bg-white text-[#444746] hover:bg-[#F0F4F9] hover:text-[#1F1F1F] shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                    }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <AnimatePresence mode="wait">
                {filteredFaq.length > 0 ? (
                  filteredFaq.map((item, idx) => (
                    <motion.div
                      key={`${activeTab}-${idx}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.04 }}
                      className={`bg-white rounded-2xl border-0 transition-all overflow-hidden ${openItems.includes(`${activeTab}-${idx}`)
                        ? 'shadow-[0_4px_14px_rgba(15,23,42,0.07)] ring-1 ring-[var(--m3-primary)]/20'
                        : 'shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_3px_10px_rgba(15,23,42,0.06)]'
                        }`}
                    >
                      <button
                        onClick={() => toggleItem(`${activeTab}-${idx}`)}
                        className="w-full flex items-center justify-between px-6 py-5 text-left outline-none"
                      >
                        <span className="text-[#1F1F1F] font-semibold text-[15px] pr-6">{item.q}</span>
                        <ChevronDown
                          size={18}
                          className={`text-[#747775] shrink-0 transition-transform duration-300 ${openItems.includes(`${activeTab}-${idx}`) ? 'rotate-180 text-[var(--m3-primary)]' : ''
                            }`}
                        />
                      </button>

                      <div className={`transition-all duration-300 overflow-hidden ${openItems.includes(`${activeTab}-${idx}`) ? 'max-h-96' : 'max-h-0'
                        }`}>
                        <div className="px-6 pb-5 pt-4 text-[#444746] text-sm leading-relaxed border-t border-[#f1f5f9] bg-[#F8FAFD]">
                          {item.r}
                        </div>
                      </div>
                    </motion.div>
                  ))
                ) : (
                  <div className="py-16 text-center bg-white rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                    <p className="text-[#747775] font-medium">Nenhum resultado para sua busca.</p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Contact & Support Panel */}
          <div className="lg:col-span-4">
            <div className="sticky top-24">
              <div className="bg-white rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] border-0">
                <div className="w-12 h-12 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-2xl flex items-center justify-center mb-5">
                  <MessageSquare size={22} />
                </div>
                <h3 className="text-lg font-semibold text-[#1F1F1F] mb-2">Ainda precisa de ajuda personalizada?</h3>
                <p className="text-[#444746] text-sm mb-6 leading-relaxed">
                  Nossa equipe de especialistas de suporte está disponível para resolver sua dúvida técnica ou comercial em tempo recorde.
                </p>

                <div className="space-y-3 mb-6">
                  <a
                    href="mailto:contato@calcsistemas.com.br"
                    className="flex items-center justify-center gap-2.5 px-5 py-3 rounded-full bg-[var(--m3-primary)] hover:opacity-95 text-white transition-all font-medium text-sm"
                  >
                    <Mail size={16} />
                    <span className="truncate">contato@calcsistemas.com.br</span>
                  </a>
                </div>

                <div className="flex items-center gap-2.5 pt-4 border-t border-[#f1f5f9] text-xs font-medium text-[#444746]">
                  <div className="w-2 h-2 rounded-full bg-[#137333] animate-pulse shrink-0"></div>
                  Suporte operacional: Seg a Sex, 08h–18h
                </div>
              </div>

              <div className="hidden">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-amber-200 rounded-xl flex items-center justify-center shrink-0">
                    <Zap size={20} className="text-amber-700" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-amber-900 mb-1">Dica de produtividade</h4>
                    <p className="text-[11px] text-amber-800 font-medium leading-relaxed">
                      Utilize os <span className="font-extrabold tracking-tight">atalhos de teclado</span> para navegar rapidamente entre os módulos. Digite <kbd className="px-1 py-0.5 rounded bg-amber-100 border border-amber-300">Ctrl + K</kbd> para abrir a busca global.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CentralAjuda;
