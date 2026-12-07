import { CalculatorCard, PricingPlan } from './types';

export const COLORS = {
 primary: '#2564eb8f',
 background: '#ffffff',
 border: '#e5e7eb',
 text: '#1e293b',
 textMuted: '#64748b',
};

export const CALCULATORS: CalculatorCard[] = [
 // Pessoal
 {
 id: 'rescisao',
 title: 'Rescisão Trabalhista',
 description: 'Simule o cálculo de rescisão por diferentes motivos de desligamento.',
 icon: 'person_remove',
 category: 'pessoal'
 },
 {
 id: 'irpf',
 title: 'IRPF Anual',
 description: 'Cálculo completo do Imposto de Renda Pessoa Física com diagnóstico.',
 icon: 'account_balance_wallet',
 category: 'pessoal'
 },
 {
 id: 'irrf-mensal',
 title: 'IRRF Mensal',
 description: 'Cálculo do Imposto de Renda Retido na Fonte sobre a folha mensal.',
 icon: 'receipt_long',
 category: 'pessoal'
 },
 {
 id: 'provisao-mensal',
 title: 'Provisão de 13º e Férias',
 description: 'Calcule a provisão mensal de 13º salário e férias com encargos.',
 icon: 'event_note',
 category: 'pessoal'
 },
 {
 id: 'custo-funcionario',
 title: 'Custo Real de Funcionário',
 description: 'Calcule o custo total de um colaborador incluindo encargos e provisões.',
 icon: 'group_add',
 category: 'pessoal'
 },
 {
 id: 'fgts',
 title: 'FGTS Mensal e Projeção',
 description: 'Calcule o depósito mensal e projete o saldo acumulado por período.',
 icon: 'savings',
 category: 'pessoal'
 },
 {
 id: 'ferias-abono',
 title: 'Férias e Abono',
 description: 'Cálculo de férias proporcionais, terço constitucional e abono pecuniário.',
 icon: 'beach_access',
 category: 'pessoal'
 },
 {
 id: 'salario-liquido',
 title: 'Salário Líquido',
 description: 'Cálculo de descontos de INSS e IRRF para chegar ao valor líquido.',
 icon: 'payments',
 category: 'pessoal'
 },
 {
 id: 'estabilidade-provisoria',
 title: 'Estabilidade Provisória',
 description: 'Projete o fim da garantia de emprego para gestantes e acidentados.',
 icon: 'verified_user',
 category: 'pessoal'
 },
 {
 id: 'hora-trabalhada',
 title: 'Valor da Hora Trabalhada',
 description: 'Calcule o valor da hora normal, extras e adicional noturno.',
 icon: 'schedule',
 category: 'pessoal'
 },
 // Fiscal
 {
 id: 'icms-st',
 title: 'ICMS-ST (Subst. Tributária)',
 description: 'Cálculo do ICMS-ST com MVA e alíquotas internas/externas.',
 icon: 'layers',
 category: 'fiscal'
 },
 {
 id: 'icms-antecipado',
 title: 'ICMS Antecipado',
 description: 'Cálculo de antecipação do ICMS para o estado de Alagoas.',
 icon: 'location_on',
 category: 'fiscal'
 },
 {
 id: 'difal',
 title: 'DIFAL Não Contribuinte',
 description: 'Cálculo do Diferencial de Alíquota para operações interestaduais.',
 icon: 'swap_horiz',
 category: 'fiscal'
 },
 {
 id: 'simples',
 title: 'Simples Nacional',
 description: 'Verifique o enquadramento e calcule as alíquotas do regime Simples Nacional.',
 icon: 'calculate',
 category: 'fiscal'
 },
 {
 id: 'simples-vs-presumido',
 title: 'Simples vs. Lucro Presumido',
 description: 'Compare seu cenário entre os dois regimes e descubra a melhor opção tributária.',
 icon: 'scale',
 category: 'fiscal'
 },
 {
 id: 'iss',
 title: 'Imposto Sobre Serviços (ISS)',
 description: 'Calcule o valor do ISS a recolher sobre a prestação de serviços.',
 icon: 'receipt',
 category: 'fiscal'
 },
 {
 id: 'icms-normal-al',
 title: 'Apuração de ICMS Normal',
 description: 'Demonstrativo mensal de apuração do ICMS Normal para o estado de Alagoas.',
 icon: 'account_balance_wallet',
 category: 'fiscal'
 },
 {
 id: 'lucro-real-trimestral',
 title: 'Lucro Real (Federal)',
 description: 'Apuração de tributos federais no regime de Lucro Real (não cumulativo).',
 icon: 'calculate',
 category: 'fiscal'
 },
 {
 id: 'lucro-presumido',
 title: 'Lucro Presumido (Federal)',
 description: 'Cálculo de IRPJ, CSLL, PIS e COFINS no regime de Lucro Presumido.',
 icon: 'business',
 category: 'fiscal'
 },

 {
 id: 'planejamento-anual',
 title: 'Planejamento Tributário Anual',
 description: 'Análise anual para escolha do melhor regime tributário.',
 icon: 'calendar_today',
 category: 'fiscal'
 },

 // Gestão & Contábil
 {
 id: 'dre-gerencial',
 title: 'Lucratividade (DRE Gerencial)',
 description: 'Análise de lucratividade através de um DRE gerencial simplificado.',
 icon: 'bar_chart',
 category: 'gestao'
 },
 {
 id: 'break-even',
 title: 'Ponto de Equilíbrio (Break-even)',
 description: 'Identifique o volume de vendas necessário para cobrir todos os custos.',
 icon: 'balance',
 category: 'gestao'
 },
 {
 id: 'markup',
 title: 'Precificação Ideal (Markup)',
 description: 'Defina o preço de venda ideal com base em custos e margem desejada.',
 icon: 'sell',
 category: 'gestao'
 },
 {
 id: 'liquidez-corrente',
 title: 'Liquidez Corrente',
 description: 'Calcule a liquidez corrente e avalie a saúde financeira de curto prazo.',
 icon: 'trending_up',
 category: 'gestao'
 },
 {
 id: 'liquidez-seca',
 title: 'Liquidez Seca',
 description: 'Avalie a liquidez sem considerar estoques e dependências de vendas.',
 icon: 'water_drop',
 category: 'gestao'
 },
 {
 id: 'liquidez-geral',
 title: 'Liquidez Geral',
 description: 'Avalie a solvência global da empresa considerando ativos e passivos de longo prazo.',
 icon: 'account_balance',
 category: 'gestao'
 },
 {
 id: 'liquidez-imediata',
 title: 'Liquidez Imediata',
 description: 'Mede a capacidade de honrar dívidas de curtíssimo prazo usando apenas disponibilidades (Caixa e Bancos).',
 icon: 'bolt',
 category: 'gestao'
 },
 {
 id: 'depreciacao',
 title: 'Depreciação de Ativos',
 description: 'Calcule a depreciação anual e mensal de bens do ativo imobilizado.',
 icon: 'trending_down',
 category: 'gestao'
 },
 {
 id: 'capital-giro',
 title: 'Análise de Capital de Giro',
 description: 'Calcule a Necessidade de Capital e o Saldo livre de Tesouraria.',
 icon: 'pie_chart',
 category: 'gestao'
 },
 {
 id: 'ciclo-financeiro',
 title: 'Ciclo Financeiro',
 description: 'Análise do ciclo operacional e financeiro da empresa.',
 icon: 'sync',
 category: 'gestao'
 },
 {
 id: 'custo-capital',
 title: 'Custo de Capital (Ki x Ke)',
 description: 'Compare o custo da dívida com o retorno exigido pelos sócios.',
 icon: 'monetization_on',
 category: 'gestao'
 }
];

export const PRICING_PLANS: PricingPlan[] = [
  {
    name: 'Plano Essencial',
    price: '59,90',
 description: 'Para o contador individual que quer organizar sua rotina.',
 planKey: 'essencial',
 features: [
 { text: 'Até 15 clientes cadastrados' },
 { text: 'Acesso total às Calculadoras' },
 { text: 'Agenda de Obrigações (criar e dar baixas)' },
 { text: 'Ferramentas PDF ilimitadas' },
 { text: 'Exportação: PDF' },
 { text: 'Suporte: E-mail' },
 ],
 buttonText: 'Assinar',
 },
 {
 name: 'Plano Consultor',
 price: '129,90',
 description: 'A escolha definitiva para o contador consultivo de alto valor.',
 planKey: 'consultor',
 isPopular: true,
 features: [
 { text: 'Tudo do Essencial +' },
 { text: 'Até 50 clientes cadastrados' },
 { text: 'Portal do Cliente completo' },
 { text: 'Obrigações com envio ao Portal' },
 { text: 'Gestão de Processos' },
 { text: 'Matriz de Pendências' },
 { text: 'GED — Arquivos da Empresa' },
 { text: 'Suporte: E-mail' },
 ],
 buttonText: 'Assinar',
 },
 {
 name: 'Plano Escritório',
 price: '199,90',
 description: 'A solução completa para o crescimento da sua equipe.',
 planKey: 'escritorio',
 features: [
 { text: 'Tudo do Consultor +' },
 { text: 'Até 150 clientes cadastrados' },
 { text: 'Módulo Financeiro (Caixa + DRE)' },
 { text: 'Gestão de Processos' },
 { text: 'GED Avançado (comprovantes)' },
 { text: 'Branding Total — sua logo no sistema' },
 { text: 'Suporte: E-mail' },
 ],
 buttonText: 'Assinar',
 },
];
