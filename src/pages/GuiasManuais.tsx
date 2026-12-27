import React, { useState, useMemo } from 'react';
import PageHelp from '../components/PageHelp';
import { ArrowLeft, Receipt, Users, BarChart3, ChevronDown, Clock, Search, X, BookOpen, Lightbulb, CheckCircle2, History, Briefcase, Contact2, Settings2, ShieldCheck, Zap } from 'lucide-react';
import { Page } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface GuiasManuaisProps {
  onNavigate: (page: Page) => void;
}

interface Artigo {
  titulo: string;
  resumo: string;
  leitura: string;
  conteudo: {
    intro: string;
    passos: string[];
    dica: string;
    resultado: string;
  };
}

const artigos: Record<string, Artigo[]> = {
  obrigacoes: [
    {
      titulo: 'Como usar a matriz de prazos (Obrigações)',
      resumo: 'Aprenda a monitorar todas as entregas do escritório em uma única tela inteligente.',
      leitura: '5 min',
      conteudo: {
        intro: 'A matriz de prazos é o coração do módulo de obrigações. Nela, você visualiza o que está pendente, em andamento ou atrasado em todos os departamentos.',
        passos: [
          'Acesse o menu "Obrigações" no painel lateral.',
          'Utilize os filtros de departamento (fiscal, pessoal, contábil) para isolar as demandas.',
          'Observe as cores: vermelho (atrasado), amarelo (vence hoje), azul (no prazo).',
          'Clique sobre uma célula para ver os detalhes da obrigação e o cliente vinculado.',
          'Ao concluir uma tarefa, altere o status para "concluído" — o sistema registrará a data e o usuário responsável.',
        ],
        dica: 'Use a aba "calendário" para uma visão mensal. Isso ajuda a identificar picos de trabalho e redistribuir tarefas entre a equipe antes que os prazos apertem.',
        resultado: 'Controle total sobre o fluxo de obrigações, eliminando multas por atraso e esquecimentos.',
      },
    },
    {
      titulo: 'Criando modelos de obrigações recorrentes',
      resumo: 'Automatize a geração de tarefas para impostos mensais, trimestrais ou anuais.',
      leitura: '4 min',
      conteudo: {
        intro: 'Não perca tempo criando a mesma tarefa todo mês. Com os modelos, o Calc gera as obrigações automaticamente para os clientes vinculados.',
        passos: [
          'Vá em "Obrigações" > aba "Modelos".',
          'Clique em "Novo Modelo" e defina o nome (ex: DAS, DCTF-web, GIA).',
          'Escolha a periodicidade (mensal, trimestral, anual) e o dia do vencimento.',
          'Selecione o departamento responsável.',
          'Salve o modelo e use o "vinculador" para associar este modelo a múltiplos clientes de uma só vez.',
        ],
        dica: 'Ao criar modelos para 2026, lembre-se de conferir se houve alteração nos prazos oficiais das prefeituras ou órgãos estaduais para atualizar o dia de vencimento no modelo.',
        resultado: 'Redução de 90% no trabalho manual de abertura de tarefas recorrentes no escritório.',
      },
    },
    {
      titulo: 'Vinculando modelos e processando competencias',
      resumo: 'Publique obrigacoes em lote e gere competencias sob demanda.',
      leitura: '6 min',
      conteudo: {
        intro: 'A aba de configuracoes conecta modelos, clientes e regras de vencimento. Depois do vinculo, voce pode processar uma competencia manualmente ou deixar a janela automatica cuidar da pre-geracao.',
        passos: [
          'Acesse "Obrigacoes" e entre em "Configuracoes".',
          'Selecione os modelos que devem entrar na rotina do escritorio.',
          'Escolha os clientes que receberao esses modelos.',
          'Informe a competencia inicial e clique em "Vincular obrigacoes".',
          'Use "Processar competencia" para gerar ou validar um mes especifico.',
        ],
        dica: 'Ao alterar vencimentos no modelo, marque a propagacao para atualizar obrigacoes em aberto sem mexer nas concluidas.',
        resultado: 'A equipe trabalha com obrigacoes padronizadas, atualizadas e alinhadas ao mes operacional correto.',
      },
    },
  ],
  processos: [
    {
      titulo: 'Gestão de processos de legalização',
      resumo: 'Como abrir, alterar e monitorar processos de empresas passo a passo.',
      leitura: '6 min',
      conteudo: {
        intro: 'O módulo de processos é ideal para o setor de paralegal/legalização. Ele permite rastrear desde o pedido de viabilidade até o alvará final.',
        passos: [
          'Acesse o menu "Processos".',
          'Clique em "Novo Processo" e descreva o serviço (ex: Abertura LTDA).',
          'Defina as etapas do fluxo (viabilidade, DBE, Junta Comercial, Inscrição Municipal).',
          'Anexe documentos e protocolos em cada etapa para manter o histórico centralizado.',
          'Compartilhe o "link de acompanhamento" com o cliente para que ele veja o status sem precisar ligar para o escritório.',
        ],
        dica: 'Utilize o campo de "observações internas" para registrar pendências de exigências da junta comercial. Isso evita que a informação se perca entre os membros da equipe.',
        resultado: 'Transparência total para o cliente e agilidade no trâmite burocrático de legalização.',
      },
    },
    {
      titulo: 'Acompanhamento publico de processos',
      resumo: 'Compartilhe andamento com o cliente sem expor dados internos.',
      leitura: '4 min',
      conteudo: {
        intro: 'Cada processo pode virar uma trilha de acompanhamento para o cliente consultar status, prazos e protocolos.',
        passos: [
          'Abra o processo desejado.',
          'Mantenha etapas, responsaveis e prazos atualizados.',
          'Anexe protocolos e documentos relevantes.',
          'Use o link de acompanhamento para enviar a visao externa ao cliente.',
        ],
        dica: 'Padronize nomes de etapas por departamento para comparar gargalos entre processos parecidos.',
        resultado: 'Menos solicitacoes repetidas e mais clareza para cliente e equipe.',
      },
    },
  ],
  crm: [
    {
      titulo: 'Gestão estratégica de clientes e CRM',
      resumo: 'Centralize contratos, documentos e contatos em um só lugar.',
      leitura: '4 min',
      conteudo: {
        intro: 'O CRM do Calc vai além do cadastro. É uma central de inteligência sobre sua carteira de clientes.',
        passos: [
          'No menu "Clientes", visualize sua lista completa de empresas.',
          'Entre no perfil de um cliente para ver: dados cadastrais, sócios, documentos e histórico.',
          'Use o campo "tags" para categorizar clientes (ex: "VIP", "Construtora", "Pendente Doc").',
          'Gerencie o status do cliente (Ativo, Suspenso, Em Implantação).',
        ],
        dica: 'Mantenha os e-mails de contato sempre atualizados. O sistema utiliza esses dados para disparar notificações automáticas de vencimento de obrigações em futuras atualizações.',
        resultado: 'Organização profissional da carteira, facilitando o acesso rápido a informações em momentos de fiscalização ou dúvida comercial.',
      },
    },
    {
      titulo: 'Documentos, contatos e status da carteira',
      resumo: 'Mantenha a base pronta para obrigacoes, processos e atendimento.',
      leitura: '4 min',
      conteudo: {
        intro: 'O cadastro do cliente alimenta varias areas do sistema. Dados completos ajudam na criacao de obrigacoes, portal do cliente e controle de processos.',
        passos: [
          'Revise CNPJ, regime tributario, atividade e contatos principais.',
          'Inclua documentos recorrentes e informacoes societarias.',
          'Use status para separar clientes ativos, suspensos e em implantacao.',
          'Atualize e-mails antes de ativar comunicacoes ou portal.',
        ],
        dica: 'Uma base bem preenchida reduz retrabalho ao vincular modelos de obrigacoes.',
        resultado: 'Carteira organizada e pronta para operacoes recorrentes.',
      },
    },
  ],
  fiscal: [
    {
      titulo: 'Comparativo Simples Nacional vs. Lucro Presumido',
      resumo: 'Recomende o regime mais econômico para 2026 com base em dados reais.',
      leitura: '4 min',
      conteudo: {
        intro: 'O comparativo automático é a ferramenta ideal para o planejamento tributário anual.',
        passos: [
          'Selecione a calculadora "Simples vs. Lucro Presumido".',
          'Informe o faturamento médio e a folha de pagamento (essencial para o fator r).',
          'O Calc processa os impostos em ambos os regimes simultaneamente.',
          'Analise o gráfico de economia anual.',
          'Exporte o parecer técnico em PDF com a sua logo.',
        ],
        dica: 'Para 2026, fique atento às novas alíquotas de ICMS de destino. O Calc já atualizou essas tabelas para garantir que o comparativo reflita o cenário real do próximo ano.',
        resultado: 'Uma consultoria tributária de alto valor entregue em menos de 5 minutos.',
      },
    },
    {
      titulo: 'Exportando memorias fiscais em PDF',
      resumo: 'Gere relatorios claros para enviar ao cliente ou arquivar internamente.',
      leitura: '3 min',
      conteudo: {
        intro: 'As calculadoras fiscais registram premissas, bases e resultados para que o calculo possa ser conferido depois.',
        passos: [
          'Preencha os campos da calculadora fiscal escolhida.',
          'Confira o resumo antes de salvar ou exportar.',
          'Use a exportacao em PDF para gerar uma memoria de calculo.',
          'Anexe o arquivo ao atendimento, processo ou dossie do cliente.',
        ],
        dica: 'Inclua a logo do escritorio no perfil para padronizar os documentos gerados.',
        resultado: 'Calculos mais auditaveis e apresentacoes mais profissionais.',
      },
    },
  ],
  pessoal: [
    {
      titulo: 'Cálculo de rescisão e custo do funcionário',
      resumo: 'Projete demissões e contratações com precisão cirúrgica.',
      leitura: '5 min',
      conteudo: {
        intro: 'Evite surpresas no caixa do cliente ao simular desligamentos ou novas vagas.',
        passos: [
          'Use a "calculadora de rescisão" informando todos os adicionais e saldo de FGTS.',
          'Para novas contratações, use o "custo de funcionário" para mostrar ao empresário o custo total (salário + encargos + provisões).',
          'Gere o relatório detalhado para que o cliente entenda o impacto financeiro.',
        ],
        dica: 'Sempre considere o "aviso prévio indenizado" na projeção de custo de rescisão, pois ele impacta o 13º e as férias proporcionais. O Calc faz esse ajuste automaticamente.',
        resultado: 'Segurança jurídica e financeira para as decisões de RH do seu cliente.',
      },
    },
    {
      titulo: 'Rotina DP: salario, ferias, FGTS e provisoes',
      resumo: 'Use as calculadoras pessoais para simular cenarios trabalhistas com rapidez.',
      leitura: '5 min',
      conteudo: {
        intro: 'O modulo pessoal concentra ferramentas para folha, encargos, provisoes e desligamentos.',
        passos: [
          'Escolha a calculadora adequada: salario, ferias, rescisao, FGTS ou provisao.',
          'Preencha salario, datas, dependentes, descontos e adicionais.',
          'Compare o resultado liquido com os encargos estimados.',
          'Exporte a memoria quando precisar justificar o calculo.',
        ],
        dica: 'Para analises gerenciais, use custo do funcionario para mostrar o impacto completo no caixa.',
        resultado: 'Simulacoes trabalhistas consistentes e faceis de explicar ao cliente.',
      },
    },
  ],
  administrativo: [
    {
      titulo: 'Gerenciamento de equipe e permissões',
      resumo: 'Como delegar acessos e monitorar a produtividade do seu time.',
      leitura: '3 min',
      conteudo: {
        intro: 'Controle quem vê o quê no seu escritório. O gestor tem visão total, enquanto o staff foca na operação.',
        passos: [
          'Acesse o menu "Equipe".',
          'Cadastre seus colaboradores informando nome e e-mail.',
          'Defina o cargo (Admin ou Staff).',
          'Vincule colaboradores aos departamentos específicos (ex: João no Fiscal, Maria no Pessoal).',
        ],
        dica: 'Membros com perfil "Staff" não têm acesso aos módulos financeiros e de faturamento do escritório, garantindo que dados sensíveis de gestão fiquem restritos aos sócios.',
        resultado: 'Ambiente de trabalho colaborativo, seguro e organizado.',
      },
    },
    {
      titulo: 'Departamentos e responsaveis nas rotinas',
      resumo: 'Distribua trabalho por area e acompanhe a operacao com mais precisao.',
      leitura: '4 min',
      conteudo: {
        intro: 'Departamentos e responsaveis aparecem em processos, obrigacoes e filtros operacionais.',
        passos: [
          'Cadastre os departamentos principais do escritorio.',
          'Associe colaboradores aos departamentos em "Equipe".',
          'Informe o departamento responsavel ao criar modelos de obrigacoes.',
          'Use filtros por departamento na matriz para acompanhar gargalos.',
        ],
        dica: 'Evite nomes duplicados para o mesmo setor. Padronizacao melhora filtros e relatorios.',
        resultado: 'Visao operacional mais limpa e cobranca de responsabilidades mais objetiva.',
      },
    },
  ],
};

const categorias = [
  { id: 'all', label: 'Todos', icon: <BookOpen size={18} />, color: 'slate' },
  { id: 'obrigacoes', label: 'Obrigações', icon: <History size={18} />, color: 'blue' },
  { id: 'processos', label: 'Processos', icon: <Briefcase size={18} />, color: 'amber' },
  { id: 'crm', label: 'Clientes/CRM', icon: <Contact2 size={18} />, color: 'emerald' },
  { id: 'fiscal', label: 'Fiscal', icon: <Receipt size={18} />, color: 'emerald' },
  { id: 'pessoal', label: 'Pessoal', icon: <Users size={18} />, color: 'rose' },
  { id: 'administrativo', label: 'Gestão Interna', icon: <Settings2 size={18} />, color: 'violet' },
];

const GuiasManuais: React.FC<GuiasManuaisProps> = ({ onNavigate }) => {
  const [aberto, setAberto] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('all');

  const toggle = (key: string) => setAberto(prev => prev === key ? null : key);

  const filteredArtigos = useMemo(() => {
    let result: { modId: string; artigo: Artigo; index: number }[] = [];
    Object.entries(artigos).forEach(([modId, list]) => {
      if (activeTab !== 'all' && activeTab !== modId) return;
      list.forEach((art, idx) => {
        if (
          searchTerm === '' ||
          art.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
          art.resumo.toLowerCase().includes(searchTerm.toLowerCase())
        ) {
          result.push({ modId, artigo: art, index: idx });
        }
      });
    });
    return result;
  }, [searchTerm, activeTab]);

  return (
    <div className="pb-16 selection:bg-[var(--m3-primary-container)] selection:text-[var(--m3-on-primary-container)]">
      {/* Header */}
      <div className="border-b border-[#eef2f6] sticky top-0 z-30 bg-[var(--m3-surface)]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <button
                onClick={() => onNavigate('central-ajuda' as Page)}
                className="w-9 h-9 flex items-center justify-center hover:bg-[#F0F4F9] rounded-full transition-colors text-[#444746]"
                title="Voltar para Central de Ajuda"
              >
                <ArrowLeft size={19} />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[22px] font-bold text-[var(--m3-on-surface)] tracking-tight flex items-center gap-2">
                    <BookOpen className="text-[var(--m3-primary)]" size={20} />
                    Guias e Manuais
                  </h1>
                  <PageHelp title="Guias e Manuais" description="Apresenta orientações práticas para configurar e usar os principais recursos do Calc." items={["Pesquise pelo assunto que deseja aprender.", "Siga as etapas do guia na ordem indicada.", "Consulte novamente quando houver dúvida durante uma operação."]} />
                </div>
                <p className="text-[#444746] text-xs font-medium">
                  Aprenda a potencializar sua operação com o Sistema Calc.
                </p>
              </div>
            </div>

            <div className="w-full md:w-80 relative">
              <input
                type="text"
                placeholder="O que você deseja aprender?"
                className="w-full pl-10 pr-9 py-2.5 rounded-full border-0 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-[#1F1F1F] placeholder:text-[#747775] font-medium outline-none focus:ring-2 focus:ring-[var(--m3-primary)]/20 transition-all text-sm"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775]" size={16} />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#747775] hover:text-[#1F1F1F]"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        {/* Categoria Tabs */}
        <div className="flex flex-wrap gap-2 mb-8 overflow-x-auto pb-1 scrollbar-hide">
          {categorias.map((cat) => {
            const active = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveTab(cat.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                    : 'bg-white text-[#444746] hover:bg-[#F0F4F9] hover:text-[#1F1F1F] shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                }`}
              >
                {cat.icon}
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {filteredArtigos.length > 0 ? (
              filteredArtigos.map((item, idx) => {
                const cat = categorias.find(c => c.id === item.modId) || categorias[0];
                const key = `${item.modId}-${item.index}`;
                const estaAberto = aberto === key;

                return (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: idx * 0.04 }}
                    key={key}
                    className={`bg-white rounded-2xl border-0 overflow-hidden transition-all duration-300 ${
                      estaAberto
                        ? 'shadow-[0_4px_16px_rgba(15,23,42,0.08)] ring-1 ring-[var(--m3-primary)]/20'
                        : 'shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_3px_10px_rgba(15,23,42,0.06)]'
                    }`}
                  >
                    <button
                      className="w-full text-left p-5 sm:p-6 flex items-start justify-between gap-4 outline-none"
                      onClick={() => toggle(key)}
                    >
                      <div className="flex-1 flex gap-4">
                        <div className="hidden sm:flex shrink-0 w-11 h-11 rounded-2xl items-center justify-center bg-[#F0F4F9] text-[var(--m3-primary)]">
                          {cat.icon}
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="text-[11px] font-semibold text-[var(--m3-on-primary-container)] bg-[var(--m3-primary-container)] px-2.5 py-0.5 rounded-full">
                              {cat.label}
                            </span>
                            <span className="flex items-center gap-1.5 text-[#747775] text-xs font-medium tabular-nums">
                              <Clock size={12} /> {item.artigo.leitura} leitura
                            </span>
                          </div>
                          <h3 className="text-base sm:text-lg font-semibold text-[#1F1F1F] tracking-tight">{item.artigo.titulo}</h3>
                          <p className="text-[#444746] text-sm leading-relaxed">{item.artigo.resumo}</p>
                        </div>
                      </div>
                      <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all ${estaAberto ? 'bg-[var(--m3-primary)] text-white rotate-180' : 'bg-[#F0F4F9] text-[#444746]'}`}>
                        <ChevronDown size={17} />
                      </div>
                    </button>

                    <AnimatePresence>
                      {estaAberto && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden border-t border-[#f1f5f9]"
                        >
                          <div className="p-6 sm:p-8 bg-[#F8FAFD]">
                            <p className="text-[15px] text-[#1F1F1F] mb-8 leading-relaxed border-l-3 border-[var(--m3-primary)] pl-4">
                              {item.artigo.conteudo.intro}
                            </p>

                            <div className="grid md:grid-cols-2 gap-8">
                              <div className="space-y-6">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-full bg-[var(--m3-primary-container)] flex items-center justify-center text-[var(--m3-on-primary-container)]">
                                    <CheckCircle2 size={17} />
                                  </div>
                                  <h4 className="text-base font-semibold text-[#1F1F1F]">Passo a passo</h4>
                                </div>
                                <div className="space-y-5">
                                  {item.artigo.conteudo.passos.map((passo, i) => (
                                    <div key={i} className="flex gap-3.5 relative">
                                      {i !== item.artigo.conteudo.passos.length - 1 && (
                                        <div className="absolute top-8 left-3.5 bottom-[-20px] w-px bg-[#e2e8f0]" />
                                      )}
                                      <span className="shrink-0 w-7 h-7 rounded-full bg-[var(--m3-primary)] text-white flex items-center justify-center text-xs font-semibold tabular-nums z-10">
                                        {i + 1}
                                      </span>
                                      <p className="text-[#444746] text-sm leading-relaxed pt-0.5">{passo}</p>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-4">
                                <div className="p-5 bg-[#FEF7E0] rounded-2xl border-0">
                                  <div className="flex items-center gap-2 mb-2">
                                    <Lightbulb className="text-[#7A4100]" size={18} />
                                    <p className="text-xs font-semibold text-[#7A4100]">Dica prática</p>
                                  </div>
                                  <p className="text-[#7A4100]/90 text-sm leading-relaxed">
                                    {item.artigo.conteudo.dica}
                                  </p>
                                </div>

                                <div className="p-5 bg-[var(--m3-primary-container)]/70 rounded-2xl border-0">
                                  <div className="flex items-center gap-2 mb-2">
                                    <ShieldCheck className="text-[var(--m3-on-primary-container)]" size={18} />
                                    <p className="text-xs font-semibold text-[var(--m3-on-primary-container)]">Resultado esperado</p>
                                  </div>
                                  <p className="text-[var(--m3-on-primary-container)]/85 text-sm leading-relaxed">
                                    {item.artigo.conteudo.resultado}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="mt-8 flex items-center justify-center">
                              <button
                                onClick={() => toggle(key)}
                                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#F0F4F9] text-[#444746] text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all"
                              >
                                Recolher guia <ChevronDown size={14} className="rotate-180" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })
            ) : (
              <div className="py-20 text-center bg-white rounded-2xl border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <Search size={36} className="text-[#C4C7C5] mx-auto mb-4" />
                <h3 className="text-base font-semibold text-[#1F1F1F]">Nenhum guia encontrado</h3>
                <p className="text-[#444746] text-sm mt-1">Tente buscar por termos mais genéricos.</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default GuiasManuais;
