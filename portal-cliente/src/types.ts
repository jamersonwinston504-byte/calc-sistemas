import type { Timestamp } from 'firebase/firestore';

export interface AnexoObrigacaoPortal {
  id: string;
  nome: string;
  rotulo: string;
  url: string;
  path?: string;
  tipoDocumento?: 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
  tamanho?: number;
  principal?: boolean;
  dataUpload?: string;
  autor?: string;
}

export interface TributoCalendario {
  id: string;
  origemColecao?: 'obrigacoes' | 'tributos_calendario';
  clienteId: string;
  titulo: string;
  valorApurado: number;
  valorPrincipal?: number;
  valorMulta?: number;
  valorJuros?: number;
  dataVencimento: string; // YYYY-MM-DD
  competencia?: string;    // ex: "2025-04" (opcional se usar dataVencimento)
  status: 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'concluido' | 'pago' | 'atrasado';
  pagoPeloCliente?: boolean;
  dataPagamentoCliente?: any;
  lidoEm?: string;
  lidoPor?: string;
  ipLeitura?: string;
  comprovanteUrl: string | null;
  comprovantePath: string | null;
  comprovanteNome?: string | null;
  comprovanteEnviadoEm?: string | null;
  linkDocumento?: string | null;
  anexos?: AnexoObrigacaoPortal[];
  observacaoCliente?: string | null;
  tipoEnvioPortal?: 'original' | 'correcao' | 'complementar' | 'multa_juros';
  guiasComplementares?: {
    url: string;
    path?: string;
    valor?: number;
    vencimento?: string;
    dataUpload?: string;
    autor?: string;
    observacao?: string;
  }[];
  aguardandoCliente?: boolean;
  tipoDocumento?: 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
  tipoObrigacao?: string;
  geraGuiaPagamento?: boolean;
  mesCompetencia?: string; // Algumas tarefas podem usar este nome
  foiReemitida?: boolean;
  solicitacaoAtualizacaoGuia?: {
    status: 'pendente' | 'atendida';
    solicitadoEm: string;
    solicitadoPor?: string;
    novaDataPagamento?: string;
    observacao?: string;
    atendidoEm?: string;
    atendidoPor?: string;
  } | null;
  createdAt: any;
  updatedAt: any;
  historico?: any[];
}

export interface MemoriaCalculoPortal {
  id: string;
  clienteId: string;
  contadorUserId: string;
  titulo: string;
  calculatorId?: string;
  modulo?: string;
  competencia?: string;
  dataCalculo?: string;
  pdfUrl: string;
  observacaoCliente?: string | null;
  createdAt?: any;
  updatedAt?: any;
}

export interface SolicitacaoDocumento {
  id: string;
  clienteId: string;
  contadorUserId: string;
  userId: string;
  titulo: string;
  descricao?: string;
  categoria?: string;
  dataLimite?: string | null;
  competencia?: string | null;
  recorrenciaId?: string | null;
  origem?: 'manual' | 'recorrente' | string;
  status: 'pendente' | 'recebido' | 'concluido';
  arquivoNome?: string | null;
  arquivoUrl?: string | null;
  arquivoPath?: string | null;
  tipoResposta?: 'arquivo' | 'sem_movimento' | null;
  mensagemCliente?: string | null;
  respondidoEm?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface ClientePortalData {
  clienteId: string;
  contadorUserId: string;
  email: string;
  nomeEmpresa: string;
  cnpj: string;
  primeiroAcesso: boolean;
  clienteIds?: string[];
  empresas?: {
    clienteId: string;
    contadorUserId?: string;
    nomeEmpresa: string;
    cnpj?: string;
  }[];
}

export interface Etapa {
  id: string;
  titulo: string;
  concluido: boolean;
  concluidoEm?: any;
  ordem: number;
  dataPrevista?: string;
  dataLimite?: string;
  diasEstimados?: number;
  responsavelNome?: string;
}

export interface Processo {
  id: string;
  userId: string;
  titulo: string;
  clienteId: string;
  etapas: Etapa[];
  status: 'em_andamento' | 'concluido' | 'suspenso';
  exibirPortalCliente?: boolean;
  categoria?: string;
  dataInicio?: any;
  dataEntregaEstimada?: any;
  parecerRelatorio?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type PageName = 'login' | 'dashboard' | 'historico' | 'meu-contador' | 'calculadoras';

export interface FuncionarioPortal {
  id: string;
  nome: string;
  cargo?: string;
  departamento?: string;
  email?: string;
  whatsapp?: string;
  telefone?: string;
  fotoUrl?: string;
  clientesVinculados?: string[];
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
  dataEmissao?: string;
  editadoManualmente?: boolean;
}

export interface IndicadorEmpresaMensal {
  id: string;
  userId: string;
  clienteId: string;
  competencia: string; // YYYY-MM

  faturamentoBruto?: number;
  rba?: number;
  rbaa?: number;
  rbt12?: number;
  limiteSimples?: number;
  sublimiteSimples?: number;

  fatorR?: number;
  anexoSimples?: string;
  folha12m?: number;
  regimeTributario?: string;

  impostosReceitaTotal?: number;
  impostosReceitaItens?: TributoReceitaItem[];

  folhaBruta?: number;
  folhaLiquida?: number;
  proLabore?: number;
  salarios?: number;
  inssFolha?: number;
  fgtsFolha?: number;
  irrfFolha?: number;
  qtdEmpregados?: number;
  qtdSocios?: number;

  nfseQuantidade?: number;
  nfseValor?: number;
  nfeQuantidade?: number;
  nfeValor?: number;

  nfeEntradaQuantidade?: number;
  nfeEntradaValor?: number;
  nfseEntradaQuantidade?: number;
  nfseEntradaValor?: number;

  custosDiretosTotal?: number;
  despesasOperacionaisTotal?: number;
  outrasReceitasTotal?: number;
  outrasDeducoesTotal?: number;
  lancamentosDre?: LancamentoDreItem[];

  historicoMensal?: SerieMensalIndicador[];
  fontesAtualizacao?: string[];
  updatedAt?: any;
  createdAt?: any;
}


