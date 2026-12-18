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
    <div className="min-h-screen bg-slate-50/50 pb-20 selection:bg-blue-100 selection:text-blue-900">
      {/* Header Premium - Sticky & Compacto */}
      <div className="bg-white border-b border-slate-200/60 sticky top-0 z-50 backdrop-blur-md bg-white/80">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => onNavigateBack ? onNavigateBack() : onNavigate('dashboard')}
                className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-500"
              >
                <ArrowLeft size={20} />
              </button>
              <div>
                <div className="flex items-center gap-2"><h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <HelpCircle size={22} className="text-blue-600" />
                  Central de Ajuda
                </h1><PageHelp title="Central de Ajuda" description="Encontre respostas rápidas sobre os módulos, cálculos e rotinas disponíveis no Sistema Calc." items={["Pesquise pelo nome do recurso ou pela sua dúvida.", "Consulte as perguntas frequentes por categoria.", "Use os guias para aprender os fluxos passo a passo."]} /></div>
                <p className="text-slate-500 text-xs font-medium">Tudo o que você precisa para dominar o Sistema Calc</p>
              </div>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Buscar por 'Rescisão', 'DAS', 'Obrigação'..."
                className="w-full pl-10 pr-4 py-2 bg-slate-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-blue-500/10 transition-all outline-none font-medium placeholder:text-slate-400"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 pt-10">
        {/* Quick Access Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          <motion.div
            whileHover={{ y: -5 }}
            className="bg-white p-8 rounded-2xl border border-slate-200/60 shadow-sm hover:shadow-xl hover:border-blue-200 transition-all group cursor-pointer"
            onClick={() => onNavigate('guias-manuais')}
          >
            <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <BookOpen size={28} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Guias e Manuais</h3>
            <p className="text-slate-500 text-sm font-medium leading-relaxed">
              Tutoriais passo a passo para dominar cada funcionalidade e calculadora do sistema.
            </p>
          </motion.div>

          <motion.div
            whileHover={{ y: -5 }}
            className="bg-white p-8 rounded-2xl border border-slate-200/60 shadow-sm hover:shadow-xl hover:border-emerald-200 transition-all group cursor-pointer"
            onClick={() => onNavigate('base-juridica')}
          >
            <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <FileText size={28} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Base Jurídica</h3>
            <p className="text-slate-500 text-sm font-medium leading-relaxed">
              Consulte as legislações, súmulas e tabelas que fundamentam nossos motores de cálculo.
            </p>
          </motion.div>

          <motion.div
            whileHover={{ y: -5 }}
            className="bg-slate-900 p-8 rounded-2xl border border-slate-800 shadow-2xl transition-all group relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -mr-16 -mt-16"></div>
            <div className="w-14 h-14 bg-white/10 text-white rounded-2xl flex items-center justify-center mb-6 group-hover:bg-blue-600 transition-colors">
              <ShieldCheck size={28} />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Segurança de Dados</h3>
            <p className="text-slate-400 text-sm font-medium leading-relaxed">
              Saiba como protegemos as informações transacionais e respeitamos a LGPD em todos os módulos.
            </p>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* FAQ Engine */}
          <div className="lg:col-span-8">
            <h2 className="text-xl font-bold text-slate-900 mb-8 flex items-center gap-3">
              <HelpCircle className="text-blue-600" size={24} />
              Perguntas Frequentes
            </h2>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-2 mb-10 overflow-x-auto pb-2 scrollbar-hide">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab.id
                    ? 'bg-blue-600 text-white shadow-xl shadow-blue-200/40 scale-105'
                    : 'bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                    }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              <AnimatePresence mode="wait">
                {filteredFaq.length > 0 ? (
                  filteredFaq.map((item, idx) => (
                    <motion.div
                      key={`${activeTab}-${idx}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      className={`bg-white rounded-xl border transition-all ${openItems.includes(`${activeTab}-${idx}`)
                        ? 'border-blue-600 shadow-xl shadow-blue-900/5 ring-4 ring-blue-500/5'
                        : 'border-slate-200 hover:border-slate-300 shadow-sm'
                        }`}
                    >
                      <button
                        onClick={() => toggleItem(`${activeTab}-${idx}`)}
                        className="w-full flex items-center justify-between p-6 text-left outline-none"
                      >
                        <span className="text-slate-900 font-bold pr-8">{item.q}</span>
                        <ChevronDown
                          size={20}
                          className={`text-slate-400 transition-transform duration-300 ${openItems.includes(`${activeTab}-${idx}`) ? 'rotate-180 text-blue-600' : ''
                            }`}
                        />
                      </button>

                      <div className={`transition-all duration-300 overflow-hidden ${openItems.includes(`${activeTab}-${idx}`) ? 'max-h-96' : 'max-h-0'
                        }`}>
                        <div className="p-6 pt-0 text-slate-600 text-sm font-medium leading-relaxed border-t border-slate-50 bg-slate-50/50">
                          {item.r}
                        </div>
                      </div>
                    </motion.div>
                  ))
                ) : (
                  <div className="py-20 text-center">
                    <p className="text-slate-400 font-bold">Nenhum resultado para sua busca.</p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Contact & Support Panel */}
          <div className="lg:col-span-4">
            <div className="sticky top-24">
              <div className="bg-slate-900 rounded-2xl p-8 text-white shadow-2xl shadow-slate-900/30 relative overflow-hidden border border-slate-800">
                <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full blur-3xl -mr-24 -mt-24"></div>
                <div className="absolute bottom-0 left-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl -ml-16 -mb-16"></div>

                <div className="relative z-10">
                  <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center mb-8">
                    <MessageSquare size={28} />
                  </div>
                  <h3 className="text-xl font-bold mb-4">Ainda precisa de ajuda personalizada?</h3>
                  <p className="text-slate-300 text-sm font-medium mb-10 leading-relaxed">
                    Nossa equipe de especialistas de suporte está disponível para resolver sua dúvida técnica ou comercial em tempo recorde.
                  </p>

                  <div className="space-y-4 mb-8">
                    <a
                      href="mailto:contato@calcsistemas.com.br"
                      className="flex items-center gap-3 p-4 rounded-xl bg-white/10 hover:bg-white/20 transition-all font-bold group"
                    >
                      <Mail size={18} className="text-slate-300" />
                      <span className="truncate text-sm">contato@calcsistemas.com.br</span>
                    </a>
                  </div>

                  <div className="flex items-center gap-3 text-[10px] font-bold text-slate-300">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
                    Suporte operacional: Seg a Sex, 08h-18h
                  </div>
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
