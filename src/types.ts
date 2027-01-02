

export interface PersonalData {
  fullName: string;
  email: string;
  phone: string;
  officeName: string;
  cpf?: string;
}

export interface EmailNotificationConfig {
  enabled?: boolean;
  senderName?: string;
  replyToEmail?: string;
  officeAlertEmail?: string;
  customGreeting?: string;
  signature?: string;
  notifyClientNewGuia?: boolean;
  notifyClientNewSolicitacao?: boolean;
  notifyOfficeDocReceived?: boolean;
  notifyOfficePaymentConfirmed?: boolean;
}

export interface OfficeData {
  companyName: string;
  cnpj: string;
  phone: string;
  whatsapp: string;
  logradouro: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  complemento: string;
  regimeContabil?: 'competencia' | 'caixa';
  logo?: string;
  emailConfig?: EmailNotificationConfig;
}

export type FormatType = 'moeda' | 'dias' | 'percentual' | 'indice' | 'numero';

export interface ReportItem {
 code: string;
 description: string;
 formatType?: FormatType;
 proventos?: number;
 descontos?: number;
 resultado?: number;
}

export type SummaryCardColorType = 'green' | 'red' | 'blue' | 'orange' | 'neutral';

export interface SummaryCard {
 title: string;
 value: number | string;
 formatType?: FormatType;
 subtitle?: string;
 colorType: SummaryCardColorType;
 icon?: string;
}

export interface ReportData {
 title: string;
 date: string;
 company: {
 name: string;
 cnpj: string;
 };
 employee?: {
 name: string;
 cpf: string;
 role?: string;
 };
 summary: {
 proventos: number;
 descontos: number;
 saldo: number;
 };
 items?: ReportItem[];
 reference?: string;
 module?: 'pessoal' | 'gestao' | 'fiscal';
 invoice?: {
 number: string;
 accessKey: string;
 };
 // Campos dinâmicos opcionais (quando fornecidos, substituem os padrões)
 resumoCards?: SummaryCard[];
 summaryCards?: SummaryCard[];
 tableTitle?: string;
 tableHeaders?: string[];
 tableRows?: (string | number | { valor: string | number; format: FormatType })[][];
 notes?: string;
 hideFinalResultCard?: boolean;
 customFooterCards?: SummaryCard[];
  hidePortalButton?: boolean;
}


export interface Cliente {
  id: string;
  userId: string;
  nome_empresa: string;
  tipoPessoa?: 'juridica' | 'fisica';
  cnpj?: string;
  cpf?: string;
  inscricao_estadual?: string;
  inscricao_municipal?: string;
  regime_tributario?: 'Simples Nacional' | 'Lucro Presumido' | 'Lucro Real' | 'MEI' | 'Pessoa Física' | 'Isento/Imune';
  atividade?: 'Comércio' | 'Serviço' | 'Indústria' | 'Misto' | 'Rural' | 'Transporte' | 'Profissão Regulamentada';
  estado?: string;
  contato?: string;
  email?: string;
    telefone?: string;
      observacoes?: string;
      status?: 'ativo' | 'inativo';
      statusVigenciaInicio?: string;
      codigo?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type CategoriaDocumento =
 | 'Contrato Social'
 | 'Alteração Contratual'
 | 'Cartão CNPJ'
 | 'Inscrição Estadual'
 | 'Inscrição Municipal'
 | 'Alvará de Funcionamento'
 | 'Vigilância Sanitária'
 | 'Certidão Negativa (CND)'
 | 'Certificado Digital'
 | 'Outro';

export interface Documento {
 id: string;
 clienteId: string;
 userId: string;
 nome: string;
 categoria: CategoriaDocumento;
 url: string;
 storagePath: string;
 tamanho: number;
 tipo: string;
 dataVencimento?: string; // ISO date string YYYY-MM-DD
 createdAt?: any;
}

export type CategoriaFinanceira = string;

export type DREGrupo =
 | 'receita_bruta'
 | 'impostos_receita'
 | 'despesas_pessoal'
 | 'despesas_operacionais'
 | 'outros';

export interface CategoriaConfig {
 id: string;
 nome: string;
 tipo: 'receita' | 'despesa';
 grupoDRE: DREGrupo;
}

export interface CentroCusto {
 id: string;
 nome: string;
}

export interface FinanceiroConfig {
 userId: string;
 categorias: CategoriaConfig[];
 centrosCusto: CentroCusto[];
 regime?: 'competencia' | 'caixa';
}

export const PLANO_DE_CONTAS_RECEITA: { grupo: string; itens: CategoriaFinanceira[] }[] = [
 { grupo: 'Receitas de Serviços', itens: ['Honorários Contábeis', 'Consultoria', 'Assessoria Fiscal', 'Outros Serviços'] },
 { grupo: 'Outras Receitas', itens: ['Juros Recebidos', 'Reembolsos', 'Outros'] },
];

export const PLANO_DE_CONTAS_DESPESA: { grupo: string; itens: CategoriaFinanceira[] }[] = [
 { grupo: 'Despesas Operacionais', itens: ['Aluguel', 'Internet / Telefone', 'Software / Sistemas', 'Material de Escritório', 'Energia / Água'] },
 { grupo: 'Despesas com Pessoal', itens: ['Salários', 'Pró-labore', 'Estagiários', 'FGTS / Encargos'] },
 { grupo: 'Impostos e Tributos', itens: ['DAS (Simples Nacional)', 'ICMS', 'ISS', 'IRPJ / CSLL', 'INSS'] },
 { grupo: 'Outros', itens: ['Investimentos', 'Fornecedores', 'Outros'] },
];

export const CONFIG_PADRAO_CONTABILIDADE: CategoriaConfig[] = [
 // Receitas
 { id: 'cat_rec_1', nome: 'Honorários Contábeis', tipo: 'receita', grupoDRE: 'receita_bruta' },
 { id: 'cat_rec_2', nome: 'Consultoria Financeira/Tributária', tipo: 'receita', grupoDRE: 'receita_bruta' },
 { id: 'cat_rec_3', nome: 'Serviços Avulsos (Abertura/Alteração)', tipo: 'receita', grupoDRE: 'receita_bruta' },
 { id: 'cat_rec_4', nome: 'BPO Financeiro', tipo: 'receita', grupoDRE: 'receita_bruta' },
 { id: 'cat_rec_5', nome: 'Certificado Digital (Comissão)', tipo: 'receita', grupoDRE: 'receita_bruta' },

 // Impostos sobre Receita
 { id: 'cat_imp_1', nome: 'DAS - Simples Nacional', tipo: 'despesa', grupoDRE: 'impostos_receita' },
 { id: 'cat_imp_2', nome: 'ISSQN', tipo: 'despesa', grupoDRE: 'impostos_receita' },
 { id: 'cat_imp_3', nome: 'PIS/COFINS', tipo: 'despesa', grupoDRE: 'impostos_receita' },

 // Despesas com Pessoal
 { id: 'cat_pes_1', nome: 'Salários e Ordenados', tipo: 'despesa', grupoDRE: 'despesas_pessoal' },
 { id: 'cat_pes_2', nome: 'Pró-labore Sócios', tipo: 'despesa', grupoDRE: 'despesas_pessoal' },
 { id: 'cat_pes_3', nome: 'Encargos (FGTS/INSS)', tipo: 'despesa', grupoDRE: 'despesas_pessoal' },
 { id: 'cat_pes_4', nome: 'Benefícios (VA/VT/Saúde)', tipo: 'despesa', grupoDRE: 'despesas_pessoal' },
 { id: 'cat_pes_5', nome: 'Cursos e Treinamentos', tipo: 'despesa', grupoDRE: 'despesas_pessoal' },

 // Despesas Operacionais
 { id: 'cat_op_1', nome: 'Aluguel e Condomínio', tipo: 'despesa', grupoDRE: 'despesas_operacionais' },
 { id: 'cat_op_2', nome: 'Softwares de Gestão (ERP/Contábil)', tipo: 'despesa', grupoDRE: 'despesas_operacionais' },
 { id: 'cat_op_3', nome: 'Internet e Nuvem', tipo: 'despesa', grupoDRE: 'despesas_operacionais' },
 { id: 'cat_op_4', nome: 'Marketing e Tráfego Pago', tipo: 'despesa', grupoDRE: 'despesas_operacionais' },
 { id: 'cat_op_5', nome: 'Energia, Água e Limpeza', tipo: 'despesa', grupoDRE: 'despesas_operacionais' },
 { id: 'cat_op_6', nome: 'Material de Escritório/Copa', tipo: 'despesa', grupoDRE: 'despesas_operacionais' },
 { id: 'cat_op_7', nome: 'Taxas e Licenças', tipo: 'despesa', grupoDRE: 'despesas_operacionais' },

 // Outros
 { id: 'cat_out_1', nome: 'Investimentos em Equipamentos', tipo: 'despesa', grupoDRE: 'outros' },
 { id: 'cat_out_2', nome: 'Manutenção Predial', tipo: 'despesa', grupoDRE: 'outros' },
 { id: 'cat_out_3', nome: 'Despesas Bancárias', tipo: 'despesa', grupoDRE: 'outros' },
];

export interface ContaBancaria {
 id: string;
 userId: string;
 nome: string;
 tipo: 'corrente' | 'poupanca' | 'caixa' | 'investimento';
 saldoInicial: number;
 cor: string; // hex color
 createdAt?: any;
}

export interface MovimentacaoFinanceira {
 id: string;
 userId: string;
 contaId?: string;
 tipo: 'receita' | 'despesa';
 descricao: string;
 valor: number;
 categoria: string;
 dataVencimento: string; // YYYY-MM-DD
 dataPagamento?: string; // YYYY-MM-DD
 centroCusto?: string;
 status: 'pendente' | 'pago';
 isRecorrente?: boolean;
 recorrenciaId?: string;
 parcela?: number;
 totalParcelas?: number;
 createdAt?: any;
}

export type ObrigacaoStatus = 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'concluido';
export type ObrigacaoPrioridade = 'baixa' | 'media' | 'alta' | 'critico';
export type ObrigacaoRecorrencia =
 | 'nenhuma'
 | 'decendial'
 | 'quinzenal'
 | 'mensal'
 | 'bimestral'
 | 'trimestral'
 | 'quadrimestral'
 | 'semestral'
 | 'anual';
export type TipoObrigacao =
 | 'Pagamento'
 | 'Cadastral'
 | 'Declaração'
 | 'Entrega'
 | 'Outros'
 | 'pagamento'
 | 'cadastral'
 | 'declaracao'
 | 'entrega';
export type RegraExecucao = 'mes_atual' | 'mes_subsequente' | 'segundo_mes_subsequente' | 'ultimo_dia_mes_atual' | 'ultimo_dia_mes_subsequente';
export type AjusteFDS = 'antecipar' | 'postergar' | 'manter';
export type RegraDiaNaoUtil = 'corridos_nao_altera' | 'corridos_antecipa' | 'corridos_atrasa' | 'dias_uteis';

export interface ConfigVencimento {
 diaBase: number;
 regra: RegraExecucao;
 ajusteFDS: AjusteFDS;
 marginDays?: number; // Folga para meta interna
 mesesOffset?: number; // Meses entre o fato gerador e o vencimento
 mesVencimentoAnual?: number; // 1-12, quando a obrigação anual vence em mês fixo
 regraDiaNaoUtil?: RegraDiaNaoUtil;
}

export interface ModeloObrigacao {
 id: string;
 userId: string;
 titulo: string;
 apelido?: string; // Sigla para matriz de vínculos (ex: DAS, IRPJ)
 descricao?: string;
 prioridade: ObrigacaoPrioridade;
 recorrencia?: ObrigacaoRecorrencia;
 checklist: ChecklistItem[];
 
 // Novos campos Inteligência Nibo/Gestta
 tipoObrigacao?: TipoObrigacao; 
 departamentoPrincipal?: string; // Fiscal, DP, Contábil
 exibirPortalCliente?: boolean;
 geraGuiaPagamento?: boolean;
 configVencimento?: ConfigVencimento;
 excecoesVencimento?: Record<number, number>; // Mês (1-12) -> Dia Base novo
 observacaoCliente?: string; // Nota que aparecerá no portal do cliente
 autoGenerateNext?: boolean; // Gerar automaticamente o próximo mês ao concluir
 entregaFisica?: boolean;
 controleVencimento?: boolean;
 sabadoUtil?: boolean;
 recalculo?: boolean;
 permissaoAcesso?: boolean;

 // Categorização
 regimes?: ('Simples Nacional' | 'Lucro Presumido' | 'Lucro Real' | 'MEI' | 'Pessoa Física' | 'Isento/Imune')[];
 atividades?: ('Comércio' | 'Serviço' | 'Indústria' | 'Misto' | 'Rural' | 'Transporte' | 'Profissão Regulamentada')[];
 aguardandoCliente?: boolean;
 responsavelPadraoId?: string;
 createdAt?: any;
 updatedAt?: any;
}

export interface GrupoObrigacoes {
 id: string;
 userId: string;
 nome: string; // ex: "Simples Nacional Serviços"
 apelido: string; // ex: "SNC"
 descricao?: string;
 modeloIds: string[]; // IDs de ModeloObrigacao que compõem este grupo
 createdAt?: any;
 updatedAt?: any;
}

export interface TagObrigacao {
 id: string;
 userId: string;
 nome: string;
 cor: string;
}

export interface AnexoObrigacao {
  id: string;
  nome: string;
  rotulo: string;
  url: string;
  path?: string;
  tipoDocumento?: 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
  tamanho?: number;
  principal?: boolean;
  dataUpload: string;
  autor?: string;
}

export interface Obrigacao {
 id: string;
 userId: string;
  vinculoId?: string;
  modeloId?: string; // ID do modelo na Biblioteca Central
  titulo: string;
 apelido?: string;
 descricao?: string;
 clienteId?: string;
 status: ObrigacaoStatus;
 prioridade: ObrigacaoPrioridade;
 dataVencimento?: string; 
 dataMeta?: string; 
 mesCompetencia?: string;
 responsavelId?: string;
 recorrencia?: ObrigacaoRecorrencia;
 checklist?: ChecklistItem[];
 tagIds?: string[];
 concluidoEm?: string;
 concluidoPor?: string;
 recorrenciaOrigemId?: string;
 proximaGerada?: boolean;
 autoGenerateNext?: boolean;
 configVencimento?: ConfigVencimento;
 
 // Metadados da Instância (herdado do modelo)
 tipoObrigacao?: TipoObrigacao;
 departamentoPrincipal?: string;
 observacaoCliente?: string;
 exibirPortalCliente?: boolean;
 geraGuiaPagamento?: boolean;
 linkDocumento?: string; // Link para download da guia principal
 anexos?: AnexoObrigacao[]; // Pacote completo de arquivos da obrigação (ex: DAS + Declaração + Recibo)
 valorApurado?: number;
 valorPrincipal?: number;
 valorMulta?: number;
 valorJuros?: number;
 
 // Novos campos das Imagens 2, 3 e 4
 entregaFisica?: boolean;
 controleVencimento?: boolean;
 sabadoUtil?: boolean;
 recalculo?: boolean;
 permissaoAcesso?: boolean;
 
 // Confirmação de Pagamento pelo Cliente
 pagoPeloCliente?: boolean;
 dataPagamentoCliente?: any;
 comprovanteUrl?: string;
 comprovantePath?: string;
 comprovanteNome?: string;
 comprovanteEnviadoEm?: string;
 aguardandoCliente?: boolean; // Flag para status semáforo vermelho
 semMovimento?: boolean;
 justificativaSemMovimento?: string;
 
 // Protocolo Nibo-Style
 idProtocolo?: string;
 tipoDocumento?: 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
 infoAdicionalPortal?: string;
 competencia?: string;
 responsavelNome?: string;
 lidoEm?: string;
 lidoPor?: string;
 ipLeitura?: string;
 
 // Registro de Auditoria e Reemissão
 historico?: { texto: string; data: string; autor: string; tipo?: string; novaDataPagamento?: string; observacao?: string }[];
 foiReemitida?: boolean;
 tipoEnvioPortal?: 'original' | 'correcao' | 'complementar' | 'multa_juros';
 solicitacaoAtualizacaoGuia?: {
  status: 'pendente' | 'atendida';
  solicitadoEm: string;
  solicitadoPor?: string;
  novaDataPagamento?: string;
  observacao?: string;
  atendidoEm?: string;
  atendidoPor?: string;
 } | null;
 historicoGuias?: {
 url: string;
 path: string;
 valor: number;
 vencimento: string;
 dataUpload: string;
 autor: string;
 }[];
 guiasComplementares?: {
 url: string;
 path: string;
 valor: number;
 vencimento: string;
 dataUpload: string;
 autor: string;
 observacao?: string;
 }[];
 
  createdAt?: any;
  updatedAt?: any;
  geradoPor?: string;
  migradoEm?: any;
}

export interface VinculoObrigacao {
 id: string; // ${clienteId}_${modeloId}
 modeloId: string;
 clienteId: string;
 userId: string; // contador
 status: 'ativo' | 'inativo';
 dataVinculo: any;
 responsavelEspecificoId?: string;
 autoGenerate?: boolean;
 recorrencia?: ObrigacaoRecorrencia;
  startMonth?: string; // YYYY-MM
 lastGeneratedMonth?: string; // YYYY-MM
}

export interface Departamento {
 id: string;
 userId: string;
 nome: string;
 descricao?: string;
 observacoes?: string;
 cor?: string;
 liderId?: string;
 createdAt?: any;
 updatedAt?: any;
}

export interface Funcionario {
 id: string;
 userId: string;
 nome: string;
 cargo?: string;
 departamentoId?: string;
 cpf?: string;
 email?: string;
 telefone?: string;
 dataAdmissao?: string; // YYYY-MM-DD
 dataAniversario?: string; // YYYY-MM-DD
 salario?: number;
 observacoes?: string;
 observacoesInternas?: string;
 createdAt?: any;
 updatedAt?: any;
}

export type TarefaEscritorioStatus = 'pendente' | 'em_andamento' | 'concluido';
export type TarefaClienteStatus = 'pendente' | 'em_andamento' | 'concluido' | 'nao_aplica' | 'bloqueado';
export type TarefaPrioridade = 'baixa' | 'media' | 'alta' | 'urgente';

export interface TarefaEscritorioCliente {
  clienteId: string;
  nomeCliente: string;
  status: TarefaClienteStatus;
  observacao?: string;
  atualizadoEm?: any;
  concluidoEm?: any;
}

export interface TarefaEscritorio {
  id: string;
  userId: string;
  titulo: string;
  descricao?: string;
  prazo?: string;
  prioridade: TarefaPrioridade;
  status: TarefaEscritorioStatus;
  escopo: 'escritorio' | 'clientes';
  departamentoId?: string;
  departamentoNome?: string;
  responsavelId?: string;
  responsavelNome?: string;
  clientes: TarefaEscritorioCliente[];
  createdBy?: string;
  createdByNome?: string;
  createdAt?: any;
  updatedAt?: any;
  concluidoEm?: any;
}

export type UserStatus = 'ativo' | 'inativo' | 'pendente' | 'pagamento_falhou';
export type UserRole = 'admin' | 'manager' | 'leader' | 'staff' | 'viewer';
export type AppThemeId = 'blue' | 'red' | 'purple' | 'green' | 'pink' | 'orange' | 'gray';

export interface UserProfile {
 uid: string;
 email: string;
 nome: string;
 role: UserRole;
 departmentId?: string;
 status: UserStatus;
 officeId?: string;
 userPhoto?: string;
 officeLogo?: string;
 telefone?: string;
 nomeEscritorio?: string;
 appTheme?: AppThemeId;
 billingOverride?: boolean;
 billingOverridePlan?: 'essencial' | 'consultor' | 'escritorio';
 billingOverrideReason?: string;
 officeData?: OfficeData;
 clientesVinculados?: string[]; // IDs dos clientes vinculados à carteira
 createdAt: any;
 updatedAt: any;
 invitedBy?: string;
}

// --- Gestão de Processos (Workflows) ---

export interface ChecklistItem {
 id: string;
 texto: string;
 concluido: boolean;
}

export interface ComentarioProcesso {
 id: string;
 autorId: string;
 autorNome: string;
 texto: string;
 data: any;
}

export interface AuditoriaProcesso {
 id: string;
 acao: string;
 detalhes?: string;
 data: string;
 autorId?: string;
 autorNome: string;
}

export interface Etapa {
 id: string;
 titulo: string;
 concluido: boolean;
 concluidoEm?: string;
 responsavelId?: string;
 dependeDeId?: string; // Trava para Plano Escritório
 ordem: number;
 diasEstimados?: number;
 dataPrevista?: string; // Calculada a partir do início e do prazo estimado
 dataLimite?: string; // Ajuste manual que prevalece sobre a previsão
 instrucoes?: string;
 checklist?: ChecklistItem[];
 iniciadaEm?: any; // Para cálculo de SLA individual
 responsavelNome?: string; // Nome cacheado para exibição pública/histórica
}

export interface Processo {
 id: string;
 userId: string;
 titulo: string;
 clienteId: string;
 etapas: Etapa[];
 status: 'em_andamento' | 'concluido' | 'suspenso';
 responsavelId?: string;
 templateId?: string;
 categoria?: string; // Para filtro na Central
 dataEntregaEstimada?: any;
 dataInicio?: any;
 parecerRelatorio?: string; // Observações para o PDF de entrega
 publicToken?: string; // Para link público de acompanhamento
 publicExpiresAt?: any; // Data de expiração do link (conclusão + 60 dias)
 exibirPortalCliente?: boolean;
 comentarios?: ComentarioProcesso[];
 createdBy?: string;
 closedBy?: string;
 createdAt?: any;
 updatedAt?: any;
 arquivado?: boolean;
 arquivadoEm?: any;
 arquivadoPor?: string;
 auditoria?: AuditoriaProcesso[];
}

export interface TemplateEtapa {
 titulo: string;
 diasEstimados?: number;
 instrucoes?: string;
 checklist?: string[];
}

export interface TemplateProcesso {
 id: string;
 userId?: string; // se for global, userId é null
 titulo: string;
 descricao?: string;
 etapasPadrao: TemplateEtapa[];
 categoria?: string;
}

export type Page =
  | 'dashboard'
  | 'central-trabalho'
  | 'monitor-fiscal'
  | 'auditoria-icms-st-al'
  | 'clientes'
  | 'equipe'
  | 'departamentos'
  | 'irpf'
  | 'depreciacao'
  | 'pricing'
  | 'settings'
  | 'report'
  | 'calc'
  | 'reports'
  | 'profile'
  | 'minha-assinatura'
  | 'central-ajuda'
  | 'guias-manuais'
  | 'base-juridica'
  | 'termos'
  | 'privacidade'
  | 'fgts'
  | 'hora-trabalhada'
  | 'custo-funcionario'
  | 'ferias-abono'
  | 'rescisao'
  | 'salario-liquido'
  | 'irrf-mensal'
  | 'provisao-mensal'
  | 'estabilidade-provisoria'
  | 'simples-nacional'
  | 'icms-antecipado'
  | 'difal'
  | 'icms-st'
  | 'icms-normal-al'
  | 'lucro-presumido'
  | 'lucro-real-trimestral'
  | 'break-even'
  | 'markup'
  | 'dre-gerencial'
  | 'ciclo-financeiro'
  | 'liquidez-curto'
  | 'liquidez-corrente'
  | 'liquidez-seca'
  | 'liquidez-imediata'
  | 'liquidez-geral'
  | 'custo-capital'
  | 'planejamento-anual'
  | 'financeiro'
  | 'obrigacoes'
  | 'processos'
  | 'tarefas-escritorio'
  | 'solicitacoes-documentos'
  | 'ferramentas-pdf'
  | 'calculadoraFiscal'
  | 'calculadoraPessoal'
  | 'gestaoAvancada'
  | 'portal-cliente'
 | 'capital-giro'
 | 'simples-vs-presumido'
 | 'iss'
 | 'financeiro'
 | 'processos'
 | 'ferramentas-pdf'
 | 'login'
 | 'funcionalidades'
 | 'contato'
 | 'como-funciona'
 | 'acompanhamento-publico'
 | 'calculadoras'
 | 'calculadoraFiscal'
 | 'calculadoraPessoal'
 | 'gestaoAvancada'
 | 'portal-cliente';

export interface CalculatorCard {
 id: string;
 title: string;
 description: string;
 icon: string;
 category: 'fiscal' | 'pessoal' | 'gestao';
}

export interface PricingFeature {
 text: string;
 isNew?: boolean;
}

export interface PricingPlan {
 name: string;
 price: string;
 description?: string;
 isPopular?: boolean;
 planKey?: string;
 features: PricingFeature[];
 buttonText: string;
 isActive?: boolean;
}
export interface SimulationHistoryItem {
 id: string;
 client: string;
 type: string;
 module: 'pessoal' | 'fiscal' | 'gestao';
 date: string; // ISO format or formatted string
 value: number;
 status: string;
 action: string;
 calculatorId: string;
 detalhesCalculo?: ReportData;
 inputData?: Record<string, any>;
 data?: any; // Timestamp do Firestore para filtragem precisa
}

export type NotificacaoTipo = 'info' | 'success' | 'warning' | 'error' | 'obrigacao' | 'finance';

export interface Notificacao {
 id: string;
 userId: string;
 titulo: string;
 mensagem: string;
 tipo: NotificacaoTipo;
 lida: boolean;
 link?: string; // Para onde navegar ao clicar
 obrigacaoId?: string;
 clienteId?: string;
 solicitacaoId?: string;
 eventType?: string;
 data: any; // serverTimestamp
}

export interface TributoReceitaItem {
 nome: string;
 valor: number;
}

export interface SerieMensalIndicador {
 competencia: string; // YYYY-MM
 faturamento: number;
 folha?: number;
}

export type NaturezaDreLancamento = 'receita_extra' | 'deducao' | 'custo' | 'despesa';

export type OrigemDreLancamento = 'nfe_entrada' | 'nfse_entrada' | 'planilha' | 'pdf' | 'manual';

export interface LancamentoDreItem {
 id: string;
 chaveNota?: string;
 descricao: string;
 categoria: string;
 natureza: NaturezaDreLancamento;
 valor: number;
 origem: OrigemDreLancamento;
 numeroNota?: string;
 cfop?: string;
 dataEmissao?: string; // YYYY-MM-DD
 editadoManualmente?: boolean;
}

export interface IndicadorEmpresaMensal {
 id: string; // `${clienteId}_${competencia}`
 userId: string;
 clienteId: string;
 competencia: string; // YYYY-MM

 // Faturamento e acumulados
 faturamentoBruto?: number;
 rba?: number;
 rbaa?: number;
 rbt12?: number;
 limiteSimples?: number;
 sublimiteSimples?: number;

 // Simples Nacional / Fator R
 fatorR?: number; // percentual, ex: 31.0
 anexoSimples?: string;
 folha12m?: number;
 regimeTributario?: string;

 // Impostos sobre receita
 impostosReceitaTotal?: number;
 impostosReceitaItens?: TributoReceitaItem[];

 // Folha e encargos
 folhaBruta?: number;
 folhaLiquida?: number;
 proLabore?: number;
 salarios?: number;
 inssFolha?: number;
 fgtsFolha?: number;
 irrfFolha?: number;
 qtdEmpregados?: number;
 qtdSocios?: number;

 // Notas fiscais emitidas (saídas e serviços prestados)
 nfseQuantidade?: number;
 nfseValor?: number;
 nfeQuantidade?: number;
 nfeValor?: number;

 // Notas fiscais recebidas (entradas e serviços tomados)
 nfeEntradaQuantidade?: number;
 nfeEntradaValor?: number;
 nfseEntradaQuantidade?: number;
 nfseEntradaValor?: number;

 // Mini DRE gerencial (conciliação de entradas + ajustes manuais)
 custosDiretosTotal?: number;
 despesasOperacionaisTotal?: number;
 outrasReceitasTotal?: number;
 outrasDeducoesTotal?: number;
 lancamentosDre?: LancamentoDreItem[];

 // Histórico mensal extraído (ex: PGDAS-D)
 historicoMensal?: SerieMensalIndicador[];

 // Metadados
 fontesAtualizacao?: string[];
 updatedAt?: any;
 createdAt?: any;
}


