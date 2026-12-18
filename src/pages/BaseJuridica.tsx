import React, { useState, useMemo } from 'react';
import PageHelp from '../components/PageHelp';
import { ArrowLeft, Receipt, Users, BarChart3, ChevronDown, ExternalLink, Search, X, Gavel, CheckCircle2, Link as LinkIcon, Info, BookOpen, ShieldCheck, ClipboardCheck } from 'lucide-react';
import { Page } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface BaseJuridicaProps {
  onNavigate: (page: Page) => void;
}

interface Norma {
  codigo: string;
  titulo: string;
  descricao: string;
  aplicacao: string;
  calculadoras: string[];
  vigente: boolean;
  link: string;
}

const normas: Record<string, Norma[]> = {
  pessoal: [
    {
      codigo: 'decreto-lei nº 5.452/1943',
      titulo: 'CLT — Consolidação das Leis do Trabalho',
      descricao: 'Principal diploma legal do direito do trabalho brasileiro. Rege o contrato de emprego, jornada, rescisão, férias, 13º salário, aviso prévio e todas as verbas rescisórias.',
      aplicacao: 'Base de todos os cálculos trabalhistas. Define os percentuais de aviso prévio proporcional, os limites do abono pecuniário, as regras de férias proporcionais e os motivos de rescisão.',
      calculadoras: ['rescisão trabalhista', 'férias e abono', 'custo do funcionário', 'estabilidade provisória'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452.htm',
    },
    {
      codigo: 'Lei nº 8.036/1990',
      titulo: 'Lei do FGTS',
      descricao: 'Regula o Fundo de Garantia do Tempo de Serviço. Define a alíquota de 8% sobre a remuneração mensal, a multa rescisória de 40% (ou 20% em rescisão por acordo) e os casos de saque.',
      aplicacao: 'Cálculo da multa de 40% do FGTS nas rescisões sem justa causa e na rescisão por acordo mútuo (Lei nº 13.467/2017). Base para a provisão mensal de FGTS no custo do funcionário.',
      calculadoras: ['rescisão trabalhista', 'custo do funcionário', 'fgts e multa'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/leis/l8036consol.htm',
    },
    {
      codigo: 'Lei nº 8.212/1991',
      titulo: 'Lei de Custeio da Seguridade Social — INSS',
      descricao: 'Institui o plano de custeio da seguridade social. Define as alíquotas de contribuição previdenciária do empregado e do empregador (patronal) sobre a folha de pagamento.',
      aplicacao: 'Cálculo do INSS descontado do empregado (tabela progressiva 2026) e da contribuição patronal (20% sobre folha para regime geral). Também regula o pró-labore de sócios.',
      calculadoras: ['rescisão trabalhista', 'férias e abono', 'irrf mensal', 'custo do funcionário', 'pró-labore e inss'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/leis/l8212cons.htm',
    },
    {
      codigo: 'Lei nº 7.713/1988 e RIR/2018',
      titulo: 'Imposto de Renda Retido na Fonte — IRRF',
      descricao: 'Define as regras de incidência do IRRF sobre rendimentos do trabalho assalariado. A tabela progressiva é atualizada anualmente por portaria do Ministério da Fazenda.',
      aplicacao: 'Tabela progressiva de IRRF (2026): isenção até R$ 2.824,00, alíquotas de 7,5%, 15%, 22,5% e 27,5%. Deduções por dependente (R$ 189,59/mês) e pensão alimentícia.',
      calculadoras: ['irrf mensal', 'rescisão trabalhista', 'férias e abono', 'pró-labore e inss'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/leis/l7713.htm',
    },
  ],
  fiscal: [
    {
      codigo: 'Lei Complementar nº 123/2006',
      titulo: 'Estatuto Nacional da ME e EPP — Simples Nacional',
      descricao: 'Cria o Regime Unificado de Arrecadação de Tributos do Simples Nacional. Define os anexos (I a V), as faixas de receita bruta e as tabelas de alíquotas para cada tipo de atividade.',
      aplicacao: 'Base do DAS e da comparação de regimes. Fórmula: Alíquota Efetiva = (RBT12 × Alíquota Nominal − Parcela a Deduzir) ÷ RBT12. Atualizada pela Resolução CGSN nº 140/2018.',
      calculadoras: ['simples nacional', 'simples vs. lucro presumido'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm',
    },
    {
      codigo: 'Lei nº 9.249/1995',
      titulo: 'IRPJ e CSLL — Lucro Presumido',
      descricao: 'Regulam a apuração do Imposto de Renda Pessoa Jurídica e da CSLL pelo Lucro Presumido. Definem as bases de cálculo presumidas por atividade.',
      aplicacao: 'Presunção de lucro: 8% para comércio/indústria, 32% para serviços em geral. IRPJ: 15% + adicional de 10% sobre lucro acima de R$ 20.000/mês. CSLL: 9%.',
      calculadoras: ['lucro presumido', 'simples vs. lucro presumido'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/leis/l9249.htm',
    },
    {
      codigo: 'Lei nº 10.637/2002',
      titulo: 'PIS e Cofins — Regime Não Cumulativo',
      descricao: 'Regulam o PIS (0,65% ou 1,65%) e a Cofins (3% ou 7,6%) no regime cumulativo e não cumulativo.',
      aplicacao: 'No Lucro Presumido: PIS 0,65% + Cofins 3% sobre receita bruta. No Lucro Real: PIS 1,65% + Cofins 7,6% com direito a créditos.',
      calculadoras: ['lucro presumido', 'lucro real trimestral'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/leis/2002/l10637.htm',
    },
  ],
  compliance: [
    {
      codigo: 'Lei nº 13.709/2018',
      titulo: 'LGPD — Lei Geral de Proteção de Dados',
      descricao: 'Dispõe sobre o tratamento de dados pessoais, inclusive nos meios digitais, por pessoa natural ou por pessoa jurídica de direito público ou privado.',
      aplicacao: 'Fundamental para o módulo CRM e clientes. O Calc garante que todos os dados de clientes e leads sejam processados seguindo os princípios de finalidade, adequação e necessidade.',
      calculadoras: ['crm de clientes', 'gestão de leads'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm',
    },
    {
      codigo: 'Decreto nº 8.539/2015',
      titulo: 'Processo Eletrônico e Assinatura Digital',
      descricao: 'Dispõe sobre o uso do meio eletrônico para a realização do processo administrativo no âmbito da administração pública federal direta, autárquica e fundacional.',
      aplicacao: 'Base legal para o módulo de processos e obrigações digitais do Calc, garantindo a validade jurídica dos protocolos e fluxos digitais.',
      calculadoras: ['módulo processos', 'obrigações'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/decreto/d8539.htm',
    },
    {
      codigo: 'Lei nº 14.063/2020',
      titulo: 'Assinaturas Eletrônicas em Interações com Entes Públicos',
      descricao: 'Dispõe sobre o uso de assinaturas eletrônicas em interações com entes públicos e em questões de saúde e sobre licenças de softwares desenvolvidos por entes públicos.',
      aplicacao: 'Regulamenta o uso de assinaturas simples, avançadas e qualificadas (e-CNPJ/e-CPF) dentro do sistema para entrega de declarações e obrigações.',
      calculadoras: ['obrigações fiscais', 'certificados digitais'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2020/lei/l14063.htm',
    },
  ],
  gestao: [
    {
      codigo: 'Lei nº 6.404/1976',
      titulo: 'Lei das Sociedades Anônimas — Normas Contábeis',
      descricao: 'Principal lei societária brasileira. Define as normas de escrituração contábil e a estrutura das demonstrações financeiras.',
      aplicacao: 'Base estrutural do DRE gerencial e do Balanço Patrimonial. Define as rubricas e a classificação de receitas e despesas.',
      calculadoras: ['dre gerencial', 'índices de liquidez', 'ciclo financeiro'],
      vigente: true,
      link: 'https://www.planalto.gov.br/ccivil_03/leis/l6404consol.htm',
    },
    {
      codigo: 'CPC 27 / NBC TG 27',
      titulo: 'Ativo Imobilizado e Depreciação',
      descricao: 'Pronunciamento do CPC que regula o reconhecimento, mensuração e depreciação do ativo imobilizado.',
      aplicacao: 'Cálculo da depreciação pelo método linear (valor ÷ vida útil em anos). Taxas anuais da RFB: imóveis 4%, veículos 20%, máquinas 10%.',
      calculadoras: ['depreciação'],
      vigente: true,
      link: 'https://www.cpc.org.br/CPC/Documentos-Emitidos/Pronunciamentos/Pronunciamento?Id=58',
    },
  ],
};

const modulos = [
  { id: 'all', label: 'Todos', icon: <BookOpen size={18} />, cor: 'slate', descricao: 'Toda a base jurídica do calc.' },
  { id: 'pessoal', label: 'Pessoal', icon: <Users size={18} />, cor: 'red', descricao: 'CLT, INSS, IRRF e FGTS.' },
  { id: 'fiscal', label: 'Fiscal', icon: <Receipt size={18} />, cor: 'green', descricao: 'Simples, Lucro Presumido e ICMS.' },
  { id: 'compliance', label: 'Compliance', icon: <ShieldCheck size={18} />, cor: 'blue', descricao: 'LGPD, Processos e Obrigações.' },
  { id: 'gestao', label: 'Gestão', icon: <BarChart3 size={18} />, cor: 'violet', descricao: 'Lei das S.A. e Normas Contábeis.' },
];

const corMap: Record<string, { icon: string; badge: string; border: string; bg: string; text: string }> = {
  green: { icon: 'bg-emerald-500/10 text-emerald-600', badge: 'bg-emerald-50 text-emerald-700', border: 'border-emerald-100', bg: 'bg-emerald-600', text: 'text-emerald-700' },
  red: { icon: 'bg-rose-500/10 text-rose-600', badge: 'bg-rose-50 text-rose-700', border: 'border-rose-100', bg: 'bg-rose-600', text: 'text-rose-700' },
  blue: { icon: 'bg-blue-500/10 text-blue-600', badge: 'bg-blue-50 text-blue-700', border: 'border-blue-100', bg: 'bg-blue-600', text: 'text-blue-700' },
  violet: { icon: 'bg-indigo-500/10 text-indigo-600', badge: 'bg-indigo-50 text-indigo-700', border: 'border-indigo-100', bg: 'bg-indigo-600', text: 'text-indigo-700' },
  slate: { icon: 'bg-slate-500/10 text-slate-600', badge: 'bg-slate-50 text-slate-700', border: 'border-slate-100', bg: 'bg-slate-600', text: 'text-slate-700' }
};

const BaseJuridica: React.FC<BaseJuridicaProps> = ({ onNavigate }) => {
  const [aberto, setAberto] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('all');

  const toggle = (key: string) => setAberto(prev => prev === key ? null : key);

  const filteredNormas = useMemo(() => {
    let result: { modId: string; norma: Norma; index: number }[] = [];

    Object.entries(normas).forEach(([modId, list]) => {
      if (activeTab !== 'all' && activeTab !== modId) return;

      list.forEach((norma, idx) => {
        if (
          searchTerm === '' ||
          norma.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
          norma.codigo.toLowerCase().includes(searchTerm.toLowerCase()) ||
          norma.descricao.toLowerCase().includes(searchTerm.toLowerCase())
        ) {
          result.push({ modId, norma, index: idx });
        }
      });
    });

    return result;
  }, [searchTerm, activeTab]);

  return (
    <div className="min-h-screen bg-slate-50/50 pb-20 selection:bg-slate-900 selection:text-white">
      {/* Header Premium */}
      <div className="bg-white border-b border-slate-200/60 sticky top-0 z-50 backdrop-blur-md bg-white/80">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => onNavigate('central-ajuda')}
                className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-500"
              >
                <ArrowLeft size={20} />
              </button>
              <div>
                <div className="flex items-center gap-2"><h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Gavel size={22} className="text-slate-900" />
                  Base Jurídica
                </h1><PageHelp title="Base Jurídica" description="Reúne referências legais para apoiar a consulta das regras usadas nas rotinas e calculadoras do Calc." items={["Pesquise normas por assunto ou identificação.", "Abra a fonte oficial para conferir o texto vigente.", "A base é informativa e não substitui análise profissional específica."]} /></div>
                <p className="text-slate-500 text-xs font-medium">Fundamentação legal atualizada para 2026</p>
              </div>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Pesquisar norma ou lei..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-slate-900/10 transition-all outline-none"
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
        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 mb-10 overflow-x-auto pb-2 scrollbar-hide">
          {modulos.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all ${active
                  ? 'bg-slate-900 text-white shadow-xl shadow-slate-900/10 scale-105'
                  : 'bg-white text-slate-500 hover:bg-slate-100 border border-slate-200'
                  }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 gap-6">
          <AnimatePresence mode="popLayout">
            {filteredNormas.length > 0 ? (
              filteredNormas.map((item, idx) => {
                const mod = modulos.find(m => m.id === item.modId)!;
                const cores = corMap[mod.cor];
                const key = `${item.modId}-${item.index}`;
                const estaAberto = aberto === key;

                return (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.03 }}
                    key={key}
                    className={`bg-white rounded-xl border transition-all duration-300 ${estaAberto
                      ? 'border-slate-900 shadow-2xl scale-[1.01]'
                      : 'border-slate-200 shadow-sm hover:border-slate-400'
                      }`}
                  >
                    <button
                      className="w-full text-left p-6 flex items-start justify-between gap-6"
                      onClick={() => toggle(key)}
                    >
                      <div className="flex gap-4">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${cores.icon}`}>
                          {mod.icon}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-slate-400">
                              {item.norma.codigo}
                            </span>
                            {item.norma.vigente && (
                              <span className="flex items-center gap-1 bg-emerald-50 text-emerald-600 text-[10px] font-bold px-2 py-0.5 rounded-lg border border-emerald-100">
                                <CheckCircle2 size={10} /> Vigente 2026
                              </span>
                            )}
                          </div>
                          <h3 className="text-lg font-bold text-slate-900">{item.norma.titulo}</h3>
                          <p className="text-slate-500 text-sm line-clamp-2 max-w-2xl">{item.norma.descricao}</p>
                        </div>
                      </div>
                      <div className={`mt-2 p-1 rounded-full transition-transform ${estaAberto ? 'bg-slate-900 text-white rotate-180' : 'bg-slate-100 text-slate-400'}`}>
                        <ChevronDown size={18} />
                      </div>
                    </button>

                    <AnimatePresence>
                      {estaAberto && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden border-t border-slate-100"
                        >
                          <div className="p-8 bg-slate-50/50">
                            <div className="grid md:grid-cols-2 gap-8">
                              <div className="space-y-6">
                                <div className="p-6 bg-white rounded-xl border border-slate-200 shadow-sm">
                                  <div className="flex items-center gap-2 mb-4 text-slate-900">
                                    <ClipboardCheck size={18} />
                                    <span className="text-xs font-bold">Aplicação no Sistema</span>
                                  </div>
                                  <p className="text-slate-600 text-sm leading-relaxed font-medium">
                                    {item.norma.aplicacao}
                                  </p>
                                </div>

                                <div className="space-y-3">
                                  <span className="text-[10px] font-bold text-slate-400 px-1">Módulos Conectados</span>
                                  <div className="flex flex-wrap gap-2">
                                    {item.norma.calculadoras.map((calc, i) => (
                                      <span key={i} className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700">
                                        {calc}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-6 flex flex-col justify-between">
                                <div className="p-6 bg-slate-900 rounded-xl text-white">
                                  <div className="flex items-center gap-2 mb-3 text-emerald-400">
                                    <Info size={16} />
                                    <span className="text-[10px] font-bold">Nota técnica</span>
                                  </div>
                                  <p className="text-slate-300 text-xs leading-relaxed italic">
                                    Esta fundamentação é revisada por nossos especialistas contábeis e jurídicos a cada novo Diário Oficial, garantindo que o Calc 2026 esteja sempre em compliance.
                                  </p>
                                </div>

                                <a
                                  href={item.norma.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center justify-center gap-3 w-full py-4 bg-white hover:bg-slate-50 text-slate-900 border-2 border-slate-900 rounded-xl font-bold text-sm transition-all hover:shadow-xl active:scale-95"
                                >
                                  <ExternalLink size={18} />
                                  Ver texto oficial no Planalto
                                </a>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })
            ) : (
              <div className="py-20 text-center">
                <div className="w-20 h-20 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-6">
                  <Search className="text-slate-300" size={32} />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Nenhuma norma encontrada</h3>
                <p className="text-slate-500 text-sm max-w-xs mx-auto mt-2">
                  Não encontramos resultados para "<span className="font-bold">{searchTerm}</span>". Tente outros termos.
                </p>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* Informational Footer Card */}
        <div className="mt-20 p-8 rounded-xl bg-slate-900 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl -mr-32 -mt-32" />
          <div className="flex flex-col md:flex-row gap-8 items-center relative z-10">
            <div className="w-16 h-16 bg-white/10 rounded-xl flex items-center justify-center text-3xl">
              ⚖️
            </div>
            <div className="flex-1 text-center md:text-left">
              <h4 className="text-xl font-bold mb-2">Segurança e Compliance 2026</h4>
              <p className="text-slate-400 text-sm leading-relaxed max-w-3xl">
                O Calc utiliza motores de cálculo baseados em inteligência artificial que cruzam estas normas em tempo real. Nossa base de dados legislativa é espelhada nas fontes oficiais, garantindo que sua gestão esteja sempre protegida contra multas e inconsistências fiscais.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BaseJuridica;
