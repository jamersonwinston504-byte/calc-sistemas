import type { Timestamp } from 'firebase/firestore';

export interface TributoCalendario {
  id: string;
  clienteId: string;
  titulo: string;
  valorApurado: number;
  dataVencimento: string; // YYYY-MM-DD
  competencia?: string;    // ex: "2025-04" (opcional se usar dataVencimento)
  status: 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'concluido' | 'pago' | 'atrasado';
  pagoPeloCliente?: boolean;
  dataPagamentoCliente?: any;
  comprovanteUrl: string | null;
  comprovantePath: string | null;
  linkDocumento?: string | null;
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

export interface ClientePortalData {
  clienteId: string;
  contadorUserId: string;
  email: string;
  nomeEmpresa: string;
  cnpj: string;
  primeiroAcesso: boolean;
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
  concluidoEm?: string;
  ordem: number;
}

export interface Processo {
  id: string;
  userId: string;
  titulo: string;
  clienteId: string;
  etapas: Etapa[];
  status: 'em_andamento' | 'concluido' | 'suspenso';
  exibirPortalCliente?: boolean;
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
