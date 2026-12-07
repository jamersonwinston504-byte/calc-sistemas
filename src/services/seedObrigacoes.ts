import {
  collection, writeBatch, doc, serverTimestamp,
  getDocs, query, where, limit,
} from 'firebase/firestore';
import { db } from './firebase';
import { toast } from 'react-hot-toast';
import {
  ObrigacaoPrioridade,
  ObrigacaoRecorrencia,
  TipoObrigacao,
  RegraExecucao,
  AjusteFDS,
  RegraDiaNaoUtil,
} from '../types';

interface SeedModelo {
  titulo: string;
  apelido: string;
  descricao: string;
  prioridade: ObrigacaoPrioridade;
  recorrencia: ObrigacaoRecorrencia;
  tipoObrigacao: TipoObrigacao;
  departamentoPrincipal: string;
  regimes: ('MEI' | 'Simples Nacional' | 'Lucro Presumido' | 'Lucro Real')[];
  atividades: ('Comércio' | 'Serviço' | 'Indústria' | 'Misto')[];
  configVencimento: {
    diaBase: number;
    regra: RegraExecucao;
    ajusteFDS: AjusteFDS;
    marginDays: number;
    mesesOffset: number;
    regraDiaNaoUtil: RegraDiaNaoUtil;
  };
  checklist: { id: string; texto: string; concluido: boolean }[];
  exibirPortalCliente: boolean;
  observacaoCliente?: string;
  sabadoUtil: boolean;
  geraGuiaPagamento?: boolean;
}

interface RawModeloPlanilha {
  titulo: string;
  tipo: string;
  departamento: string;
  meta: number;
  frequencia: ObrigacaoRecorrencia;
  meses: number;
  vencimento: string;
  naoUtil: string;
  sabadoUtil: boolean;
  observacao: string;
}

interface GrupoSeed {
  nome: string;
  apelido: string;
  descricao: string;
  titulos: string[];
}

export const OBRIGACOES_SEED_VERSION = '2026-04-21-planilha-v2';

const PLANILHA_MODELOS_BASE: RawModeloPlanilha[] = [
  { titulo: 'Alvará / Taxas Municipais', tipo: 'Pagamento', departamento: 'Legalização', meta: 3, frequencia: 'anual', meses: 0, vencimento: 'Varia (Conforme Município)', naoUtil: 'Geralmente Posterga', sabadoUtil: false, observacao: 'Código Tributário Municipal' },
  { titulo: 'Antecipação ICMS / Difal', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Varia (Geralmente 10 ou 15)', naoUtil: 'Geralmente Antecipa', sabadoUtil: false, observacao: 'Legislação Estadual / Convênio ICMS' },
  { titulo: 'DAS-MEI', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 20', naoUtil: 'Posterga', sabadoUtil: false, observacao: 'Resolução CGSN' },
  { titulo: 'DASN-SIMEI', tipo: 'Acessória', departamento: 'Fiscal', meta: 3, frequencia: 'anual', meses: 0, vencimento: 'Último dia de Maio', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'Resolução CGSN' },
  { titulo: 'DCTFWeb', tipo: 'Declaração', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 15', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Instrução Normativa RFB' },
  { titulo: 'DEFIS', tipo: 'Declaração', departamento: 'Fiscal', meta: 3, frequencia: 'anual', meses: 17, vencimento: 'Último dia de Março', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'Resolução CGSN' },
  { titulo: 'DMED — Declaração de Serviços Médicos', tipo: 'Declaração', departamento: 'Fiscal', meta: 3, frequencia: 'anual', meses: 14, vencimento: 'Último dia de Fevereiro', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'Instrução Normativa RFB' },
  { titulo: 'ECD — Escrituração Contábil Digital', tipo: 'Declaração', departamento: 'Contábil', meta: 3, frequencia: 'anual', meses: 17, vencimento: 'Último dia de Maio', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'Instrução Normativa RFB' },
  { titulo: 'ECF — Escrituração Contábil Fiscal', tipo: 'Declaração', departamento: 'Contábil', meta: 3, frequencia: 'anual', meses: 15, vencimento: 'Último dia de Julho', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'Instrução Normativa RFB' },
  { titulo: 'EFD ICMS/IPI — Sped Fiscal', tipo: 'Declaração', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Varia (Geralmente dia 15)', naoUtil: 'Geralmente Antecipa', sabadoUtil: false, observacao: 'Legislação Estadual' },
  { titulo: 'EFD-Contribuições (PIS/COFINS)', tipo: 'Declaração', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: '10º dia útil do 2º mês subs.', naoUtil: 'Posterga', sabadoUtil: false, observacao: 'Instrução Normativa RFB' },
  { titulo: 'EFD-Reinf', tipo: 'Declaração', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 15', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Instrução Normativa RFB' },
  { titulo: 'eSocial', tipo: 'Declaração', departamento: 'Pessoal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 15', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Instrução Normativa RFB' },
  { titulo: 'FGTS Digital', tipo: 'Pagamento', departamento: 'Pessoal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 20', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Lei 14.438/2022' },
  { titulo: 'ICMS Normal', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Varia conforme Estado', naoUtil: 'Geralmente Antecipa', sabadoUtil: false, observacao: 'RICMS do Estado' },
  { titulo: 'ICMS Substituição Tributária', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Varia (Geralmente dia 09)', naoUtil: 'Geralmente Antecipa', sabadoUtil: false, observacao: 'Convênio ICMS' },
  { titulo: 'DARF IPI', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 25', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Decreto 7.212/2010' },
  { titulo: 'DARF PIS NÃO CUMULATIVO', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 25', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Lei 10.637/2002' },
  { titulo: 'DARF PIS CUMULATIVO', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 25', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Lei 9.715/1998' },
  { titulo: 'DARF COFINS CUMULATIVO', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 25', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Lei 9.718/1998' },
  { titulo: 'DARF COFINS NÃO CUMULATIVO', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 25', naoUtil: 'Antecipa', sabadoUtil: false, observacao: 'Lei 10.833/2003' },
  { titulo: 'DARF IRPJ (Lucro Presumido)', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Último dia do mês subs. ao Trimestre', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'RIR/18' },
  { titulo: 'DARF CSLL (Lucro Presumido)', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Último dia do mês subs. ao Trimestre', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'Lei 9.249/95' },
  { titulo: 'DARF IRPJ (Lucro Real)', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Último dia do mês subsequente', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'RIR/18' },
  { titulo: 'DARF CSLL (Lucro Real)', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Último dia do mês subsequente', naoUtil: 'Antecipa (Último dia útil)', sabadoUtil: false, observacao: 'Lei 9.249/95' },
  { titulo: 'ISSQN', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Varia (Geralmente 10 ou 20)', naoUtil: 'Geralmente Posterga', sabadoUtil: false, observacao: 'Código Tributário Municipal' },
  { titulo: 'PGDAS-D', tipo: 'Declaração', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 20', naoUtil: 'Posterga', sabadoUtil: false, observacao: 'Resolução CGSN' },
  { titulo: 'DAS', tipo: 'Pagamento', departamento: 'Fiscal', meta: 3, frequencia: 'mensal', meses: 1, vencimento: 'Dia 20', naoUtil: 'Posterga', sabadoUtil: false, observacao: 'Resolução CGSN' },
  { titulo: 'Taxas de Vigilância', tipo: 'Pagamento', departamento: 'Legalização', meta: 3, frequencia: 'anual', meses: 12, vencimento: 'Varia (Conforme Município)', naoUtil: 'Geralmente Posterga', sabadoUtil: false, observacao: 'Vigilância Sanitária Local' },
  { titulo: 'Conselho de Classe', tipo: 'Pagamento', departamento: 'Legalização', meta: 3, frequencia: 'anual', meses: 12, vencimento: 'Varia (Geralmente Março)', naoUtil: 'Geralmente Antecipa', sabadoUtil: false, observacao: 'Estatuto do Conselho Profissional' },
];

const GRUPOS_SEED: GrupoSeed[] = [
  {
    nome: 'MEI — Microempreendedor Individual',
    apelido: 'MEI',
    descricao: 'Pacote base para clientes MEI.',
    titulos: ['DAS-MEI', 'DASN-SIMEI', 'eSocial', 'FGTS Digital', 'Alvará / Taxas Municipais'],
  },
  {
    nome: 'Simples Nacional — Serviços',
    apelido: 'SN-SERV',
    descricao: 'Pacote base para prestadores de serviço no Simples Nacional.',
    titulos: ['PGDAS-D', 'DAS', 'DCTFWeb', 'ISSQN', 'DEFIS', 'DMED — Declaração de Serviços Médicos', 'eSocial', 'FGTS Digital', 'Taxas de Vigilância'],
  },
  {
    nome: 'Simples Nacional — Comércio / Indústria',
    apelido: 'SN-COM',
    descricao: 'Pacote base para comércio e indústria no Simples Nacional.',
    titulos: ['PGDAS-D', 'DAS', 'Antecipação ICMS / Difal', 'DCTFWeb', 'EFD ICMS/IPI — Sped Fiscal', 'eSocial', 'FGTS Digital', 'Alvará / Taxas Municipais'],
  },
  {
    nome: 'Lucro Presumido — Serviços / Clínicas',
    apelido: 'LP-SERV',
    descricao: 'Pacote base para serviços e clínicas no Lucro Presumido.',
    titulos: ['DCTFWeb', 'EFD-Reinf', 'EFD-Contribuições (PIS/COFINS)', 'DARF IRPJ (Lucro Presumido)', 'DARF CSLL (Lucro Presumido)', 'ISSQN', 'ECD — Escrituração Contábil Digital', 'ECF — Escrituração Contábil Fiscal', 'DMED — Declaração de Serviços Médicos', 'Conselho de Classe'],
  },
  {
    nome: 'Lucro Real — Indústria / Comércio',
    apelido: 'LR-IND',
    descricao: 'Pacote base para operações de maior complexidade no Lucro Real.',
    titulos: ['DCTFWeb', 'EFD-Reinf', 'EFD-Contribuições (PIS/COFINS)', 'EFD ICMS/IPI — Sped Fiscal', 'DARF IPI', 'DARF IRPJ (Lucro Real)', 'DARF CSLL (Lucro Real)', 'ICMS Normal', 'ICMS Substituição Tributária', 'ECD — Escrituração Contábil Digital', 'ECF — Escrituração Contábil Fiscal', 'FGTS Digital', 'eSocial'],
  },
];

const LEGACY_MODELO_TITLES = [
  'PGDAS-D / DAS',
  'Taxas de Vigilância / Conselho de Classe',
  'IRPJ / CSLL (Lucro Presumido)',
  'IRPJ / CSLL (Lucro Real)',
  'ICMS Normal / Substituição Tributária',
  'IPI (DARF)',
];

const LEGACY_GRUPO_NAMES = [
  'MEI — Microempreendedor Individual',
  'Simples Nacional — Serviços',
  'Simples Nacional — Comércio / Indústria',
  'Lucro Presumido — Serviços / Clínicas',
  'Lucro Real — Indústria / Comércio',
];

const seedingInProgress = new Set<string>();

function gerarApelido(titulo: string) {
  const tokens = titulo
    .replace(/[()]/g, '')
    .split(/[\s/—-]+/)
    .filter(Boolean)
    .slice(0, 3);
  return tokens.join(' ').slice(0, 24).toUpperCase();
}

function mapearTipo(tipo: string): TipoObrigacao {
  const valor = tipo.toLowerCase();
  if (valor === 'pagamento') return 'Pagamento';
  if (valor === 'declaração') return 'Declaração';
  if (valor === 'acessória') return 'Entrega';
  return 'Outros';
}

function mapearRegraDiaNaoUtil(texto: string): RegraDiaNaoUtil {
  const valor = texto.toLowerCase();
  if (valor.includes('antecipa')) return 'corridos_antecipa';
  if (valor.includes('posterga')) return 'corridos_atrasa';
  return 'corridos_nao_altera';
}

function mapearAjusteFds(texto: string): AjusteFDS {
  const valor = texto.toLowerCase();
  if (valor.includes('antecipa')) return 'antecipar';
  if (valor.includes('posterga')) return 'postergar';
  return 'manter';
}

function extrairDiaBase(texto: string) {
  const valor = texto.toLowerCase();
  const numeros = [...valor.matchAll(/\d+/g)].map(match => Number(match[0]));

  if (valor.includes('fevereiro') && valor.includes('último dia')) return 28;
  if ((valor.includes('março') || valor.includes('maio') || valor.includes('julho')) && valor.includes('último dia')) return 31;
  if (valor.includes('último dia')) return 31;
  if (numeros.length > 0) return Math.max(...numeros);
  return 20;
}

function mapearRegraExecucao(item: RawModeloPlanilha): RegraExecucao {
  const vencimento = item.vencimento.toLowerCase();
  if (vencimento.includes('último dia do mês subsequente')) return 'ultimo_dia_mes_subsequente';
  if (vencimento.includes('último dia')) return item.meses > 0 ? 'ultimo_dia_mes_subsequente' : 'ultimo_dia_mes_atual';
  if (item.meses <= 0) return 'mes_atual';
  if (item.meses === 1) return 'mes_subsequente';
  if (item.meses === 2) return 'segundo_mes_subsequente';
  return 'mes_subsequente';
}

function mapearRegimes(titulo: string): SeedModelo['regimes'] {
  if (titulo === 'DAS-MEI' || titulo === 'DASN-SIMEI') return ['MEI'];
  if (titulo === 'PGDAS-D' || titulo === 'DAS' || titulo === 'DEFIS' || titulo === 'Antecipação ICMS / Difal') return ['Simples Nacional'];
  if (titulo.includes('(Lucro Presumido)')) return ['Lucro Presumido'];
  if (titulo.includes('(Lucro Real)')) return ['Lucro Real'];
  if (titulo === 'EFD-Reinf' || titulo === 'EFD-Contribuições (PIS/COFINS)' || titulo === 'ECD — Escrituração Contábil Digital' || titulo === 'ECF — Escrituração Contábil Fiscal') {
    return ['Lucro Presumido', 'Lucro Real'];
  }
  if (titulo === 'ICMS Normal' || titulo === 'ICMS Substituição Tributária' || titulo === 'DARF IPI') {
    return ['Simples Nacional', 'Lucro Presumido', 'Lucro Real'];
  }
  return ['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real'];
}

function mapearAtividades(titulo: string): SeedModelo['atividades'] {
  if (titulo === 'ISSQN') return ['Serviço', 'Misto'];
  if (titulo === 'ICMS Normal' || titulo === 'ICMS Substituição Tributária' || titulo === 'Antecipação ICMS / Difal' || titulo === 'DARF IPI') {
    return ['Comércio', 'Indústria', 'Misto'];
  }
  return ['Comércio', 'Serviço', 'Indústria', 'Misto'];
}

function mapearPrioridade(item: RawModeloPlanilha): ObrigacaoPrioridade {
  if (item.titulo === 'DAS-MEI' || item.titulo === 'DCTFWeb' || item.titulo === 'FGTS Digital' || item.titulo === 'eSocial' || item.titulo === 'PGDAS-D' || item.titulo === 'DAS') {
    return 'alta';
  }
  return item.frequencia === 'anual' ? 'media' : 'alta';
}

function gerarChecklist(item: RawModeloPlanilha) {
  if (item.tipo.toLowerCase() === 'pagamento') {
    return [
      { id: '1', texto: `Conferir informações da obrigação ${item.titulo}`, concluido: false },
      { id: '2', texto: 'Emitir guia ou documento de pagamento', concluido: false },
      { id: '3', texto: 'Enviar ao cliente quando aplicável', concluido: false },
      { id: '4', texto: 'Arquivar comprovante de quitação', concluido: false },
    ];
  }

  return [
    { id: '1', texto: `Conferir dados-base para ${item.titulo}`, concluido: false },
    { id: '2', texto: 'Preencher e validar a declaração / entrega', concluido: false },
    { id: '3', texto: 'Transmitir no ambiente oficial', concluido: false },
    { id: '4', texto: 'Arquivar recibo ou protocolo', concluido: false },
  ];
}

const TODOS_MODELOS_SEED: SeedModelo[] = PLANILHA_MODELOS_BASE.map(item => ({
  titulo: item.titulo,
  apelido: gerarApelido(item.titulo),
  descricao: `${item.tipo} ${item.frequencia} com vencimento em ${item.vencimento}. Base legal / observação: ${item.observacao}.`,
  prioridade: mapearPrioridade(item),
  recorrencia: item.frequencia,
  tipoObrigacao: mapearTipo(item.tipo),
  departamentoPrincipal: item.departamento,
  regimes: mapearRegimes(item.titulo),
  atividades: mapearAtividades(item.titulo),
  configVencimento: {
    diaBase: extrairDiaBase(item.vencimento),
    regra: mapearRegraExecucao(item),
    ajusteFDS: mapearAjusteFds(item.naoUtil),
    marginDays: item.meta,
    mesesOffset: item.meses,
    regraDiaNaoUtil: mapearRegraDiaNaoUtil(item.naoUtil),
  },
  checklist: gerarChecklist(item),
  exibirPortalCliente: item.tipo.toLowerCase() === 'pagamento',
  observacaoCliente: `${item.vencimento}. ${item.observacao}.`,
  sabadoUtil: item.sabadoUtil,
  geraGuiaPagamento: item.tipo.toLowerCase() === 'pagamento',
}));

export async function seedObrigacoesPadrao(userId: string, force = false): Promise<void> {
  if (!userId) return;
  if (seedingInProgress.has(userId)) return;
  seedingInProgress.add(userId);

  const loading = toast.loading('Gerando biblioteca de obrigações padrão...');

  try {
    if (!force && localStorage.getItem(`modelos_seeded_${userId}`) && localStorage.getItem(`modelos_seeded_version_${userId}`) === OBRIGACOES_SEED_VERSION) {
      toast.dismiss(loading);
      return;
    }

    if (!force) {
      const existingSnap = await getDocs(
        query(collection(db, 'modelos_obrigacoes'), where('userId', '==', userId), limit(1))
      );
      if (!existingSnap.empty) {
        localStorage.setItem(`modelos_seeded_${userId}`, '1');
        localStorage.setItem(`modelos_seeded_version_${userId}`, OBRIGACOES_SEED_VERSION);
        toast.dismiss(loading);
        return;
      }
    }

    const batch = writeBatch(db);

    if (force) {
      const [modelosExistentes, gruposExistentes] = await Promise.all([
        getDocs(query(collection(db, 'modelos_obrigacoes'), where('userId', '==', userId))),
        getDocs(query(collection(db, 'grupos_obrigacoes'), where('userId', '==', userId))),
      ]);

      const titulosSeed = new Set([
        ...TODOS_MODELOS_SEED.map(modelo => modelo.titulo),
        ...LEGACY_MODELO_TITLES,
      ]);
      const gruposSeed = new Set([
        ...GRUPOS_SEED.map(grupo => grupo.nome),
        ...LEGACY_GRUPO_NAMES,
      ]);

      modelosExistentes.forEach(snapshot => {
        const titulo = String(snapshot.data().titulo || '');
        if (titulosSeed.has(titulo)) batch.delete(snapshot.ref);
      });
      gruposExistentes.forEach(snapshot => {
        const nome = String(snapshot.data().nome || '');
        if (gruposSeed.has(nome)) batch.delete(snapshot.ref);
      });
    }

    const modelRefs = TODOS_MODELOS_SEED.map(() => doc(collection(db, 'modelos_obrigacoes')));
    const tituloParaIndex = new Map(TODOS_MODELOS_SEED.map((modelo, index) => [modelo.titulo, index]));

    TODOS_MODELOS_SEED.forEach((modelo, index) => {
      batch.set(modelRefs[index], {
        ...modelo,
        userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    GRUPOS_SEED.forEach(grupo => {
      const groupRef = doc(collection(db, 'grupos_obrigacoes'));
      const modeloIds = grupo.titulos
        .map(titulo => tituloParaIndex.get(titulo))
        .filter((index): index is number => index !== undefined)
        .map(index => modelRefs[index].id);

      batch.set(groupRef, {
        userId,
        nome: grupo.nome,
        apelido: grupo.apelido,
        descricao: grupo.descricao,
        modeloIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    localStorage.setItem(`modelos_seeded_${userId}`, '1');
    localStorage.setItem(`modelos_seeded_version_${userId}`, OBRIGACOES_SEED_VERSION);

    toast.success('Sua biblioteca de obrigações está pronta!', { id: loading });
    console.info(
      `[Calc Seed] ✅ ${TODOS_MODELOS_SEED.length} modelos e ${GRUPOS_SEED.length} grupos criados para ${userId}.`
    );
  } catch (error: any) {
    console.error('Erro no seed de obrigações:', error);
    toast.error(`Erro ao gerar biblioteca: ${error.message || 'Falha na conexão'}`, { id: loading });
    throw error;
  } finally {
    seedingInProgress.delete(userId);
  }
}
