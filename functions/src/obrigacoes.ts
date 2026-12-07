import * as admin from 'firebase-admin';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import dayjs from 'dayjs';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

export type RegraDiaNaoUtil =
  | 'corridos_nao_altera'
  | 'corridos_antecipa'
  | 'corridos_atrasa'
  | 'dias_uteis';

export interface ConfigVencimento {
  diaBase?: number;
  mesesOffset?: number;
  regraDiaNaoUtil?: RegraDiaNaoUtil | string;
  marginDays?: number;
  ajusteFDS?: 'antecipar' | 'postergar' | 'manter';
  regra?: string;
}

export interface VinculoData {
  clienteId: string;
  modeloId: string;
  userId: string;
  startMonth?: string | null;
  lastGeneratedMonth?: string | null;
  status?: string;
  autoGenerate?: boolean;
  recorrencia?: string;
  responsavelEspecificoId?: string | null;
}

export interface ModeloData {
  titulo?: string;
  apelido?: string | null;
  prioridade?: string;
  departamentoPrincipal?: string | null;
  exibirPortalCliente?: boolean;
  geraGuiaPagamento?: boolean;
  checklist?: Array<{ id?: string; texto?: string }>;
  configVencimento?: ConfigVencimento;
  sabadoUtil?: boolean;
  excecoesVencimento?: Record<string, number>;
  recorrencia?: string;
  tipoObrigacao?: string;
  observacaoCliente?: string | null;
  descricao?: string | null;
}

export function isCompetencia(value: unknown): value is string {
  return /^\d{4}-\d{2}$/.test(String(value || ''));
}

function isDateYmd(value: unknown): value is string {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

export function toCompetenciaDate(competencia: string) {
  if (!isCompetencia(competencia)) {
    throw new Error(`Competência inválida: ${competencia}`);
  }
  return dayjs(`${competencia}-01`);
}

export function monthDiff(fromCompetencia: string, toCompetencia: string) {
  const from = toCompetenciaDate(fromCompetencia);
  const to = toCompetenciaDate(toCompetencia);
  return (to.year() - from.year()) * 12 + (to.month() - from.month());
}

export function normalizeRecorrencia(value: unknown) {
  return String(value || 'mensal').trim().toLowerCase();
}

export function normalizeRegraDiaNaoUtil(value: unknown, ajusteFDS?: ConfigVencimento['ajusteFDS']) {
  const raw = String(value || '').trim().toLowerCase();

  if (raw.includes('dias_uteis') || raw.includes('dias úteis') || raw.includes('dias uteis')) {
    return 'dias_uteis';
  }

  if (
    raw.includes('corridos_atrasa')
    || raw.includes('corridos_posterga')
    || raw.includes('postergar')
    || raw.includes('posterga')
    || raw.includes('atrasa')
    || ajusteFDS === 'postergar'
  ) {
    return 'postergar';
  }

  if (raw.includes('nao_altera') || raw.includes('não_altera') || raw.includes('manter')) {
    return 'manter';
  }

  return 'antecipar';
}

export function isDiaUtil(data: dayjs.Dayjs, sabadoUtil: boolean, feriados: Set<string>) {
  const day = data.day();
  if (day === 0) return false;
  if (day === 6 && !sabadoUtil) return false;
  return !feriados.has(data.format('YYYY-MM-DD'));
}

export function ajustarParaDiaUtil(
  data: dayjs.Dayjs,
  regraDiaNaoUtil: unknown,
  sabadoUtil: boolean,
  feriados: Set<string>,
  ajusteFDS?: ConfigVencimento['ajusteFDS'],
) {
  const regra = normalizeRegraDiaNaoUtil(regraDiaNaoUtil, ajusteFDS);
  if (regra === 'manter' || regra === 'dias_uteis') return data;

  let atual = data;
  const direcao = regra === 'postergar' ? 1 : -1;

  while (!isDiaUtil(atual, sabadoUtil, feriados)) {
    atual = atual.add(direcao, 'day');
  }

  return atual;
}

export function calcularDiaUtilDoMes(
  competenciaBase: dayjs.Dayjs,
  posicao: number,
  sabadoUtil: boolean,
  feriados: Set<string>,
) {
  const alvo = Math.max(1, Number(posicao || 1));
  let atual = competenciaBase.startOf('month');
  let encontrados = 0;

  while (atual.month() === competenciaBase.month()) {
    if (isDiaUtil(atual, sabadoUtil, feriados)) {
      encontrados += 1;
      if (encontrados === alvo) return atual;
    }
    atual = atual.add(1, 'day');
  }

  return ajustarParaDiaUtil(competenciaBase.endOf('month'), 'corridos_atrasa', sabadoUtil, feriados, 'postergar');
}

export function subtrairDiasUteis(
  data: dayjs.Dayjs,
  dias: number,
  sabadoUtil: boolean,
  feriados: Set<string>,
) {
  let atual = data;
  let restante = Math.max(0, Number(dias || 0));

  while (restante > 0) {
    atual = atual.subtract(1, 'day');
    if (isDiaUtil(atual, sabadoUtil, feriados)) {
      restante -= 1;
    }
  }

  return atual;
}

function mergeHolidayValues(target: Set<string>, data: FirebaseFirestore.DocumentData | undefined, ano: number) {
  if (!data) return;

  const diretos = [
    data.data,
    data.date,
    data.dia,
  ].filter((value): value is string => typeof value === 'string' && isDateYmd(value) && value.startsWith(`${ano}-`));

  diretos.forEach((value) => target.add(value));

  const nacionais = Array.isArray(data.feriadosNacionais) ? data.feriadosNacionais : [];
  nacionais
    .filter((value): value is string => typeof value === 'string' && isDateYmd(value) && value.startsWith(`${ano}-`))
    .forEach((value) => target.add(value));

  if (data.feriadosPorEstado && typeof data.feriadosPorEstado === 'object') {
    Object.values(data.feriadosPorEstado)
      .flat()
      .filter((value): value is string => typeof value === 'string' && isDateYmd(value) && value.startsWith(`${ano}-`))
      .forEach((value) => target.add(value));
  }
}

async function carregarFeriados(ano: number) {
  const feriados = new Set<string>();

  const directDoc = await db.collection('tributos_calendario').doc(String(ano)).get();
  if (directDoc.exists) {
    mergeHolidayValues(feriados, directDoc.data(), ano);
  }

  const querySnap = await db
    .collection('tributos_calendario')
    .where('ano', '==', ano)
    .limit(5)
    .get();

  querySnap.docs.forEach((doc) => mergeHolidayValues(feriados, doc.data(), ano));

  if (feriados.size > 0) {
    return feriados;
  }

  const allDocs = await db.collection('tributos_calendario').get();
  allDocs.docs.forEach((doc) => mergeHolidayValues(feriados, doc.data(), ano));
  return feriados;
}

export function getChecklistModelo(raw: ModeloData['checklist']) {
  return (raw ?? [])
    .map((item, index) => ({
      id: item.id || `item_${index + 1}`,
      texto: item.texto || '',
      concluido: false,
    }))
    .filter((item) => item.texto.trim().length > 0);
}

export function getSubPeriodos(recorrencia: string) {
  if (recorrencia === 'quinzenal') return [1, 2];
  if (recorrencia === 'decendial') return [1, 2, 3];
  return [null];
}

export function buildInstanciaId(vinculoId: string, competencia: string, subPeriodo: number | null) {
  return subPeriodo ? `${vinculoId}_${competencia}_${subPeriodo}` : `${vinculoId}_${competencia}`;
}

export function shouldGenerateForCompetencia(
  vinculo: VinculoData,
  modelo: ModeloData,
  competencia: string,
) {
  const recorrencia = normalizeRecorrencia(modelo.recorrencia || vinculo.recorrencia);
  const competenciaBase = isCompetencia(vinculo.startMonth)
    ? vinculo.startMonth
    : isCompetencia(vinculo.lastGeneratedMonth)
      ? vinculo.lastGeneratedMonth
      : null;

  if (!competenciaBase) {
    throw new Error('Vínculo sem startMonth/lastGeneratedMonth válido');
  }

  const diff = monthDiff(competenciaBase, competencia);
  if (diff < 0) return false;

  if (recorrencia === 'nenhuma') {
    return diff === 0;
  }

  if (recorrencia === 'quinzenal' || recorrencia === 'decendial' || recorrencia === 'mensal') {
    return true;
  }

  if (recorrencia === 'anual') {
    const baseMonth = Number(competenciaBase.split('-')[1]);
    const currentMonth = Number(competencia.split('-')[1]);
    return currentMonth === baseMonth && diff % 12 === 0;
  }

  const intervalMap: Record<string, number> = {
    bimestral: 2,
    trimestral: 3,
    quadrimestral: 4,
    semestral: 6,
  };

  const intervalo = intervalMap[recorrencia];
  return intervalo ? diff % intervalo === 0 : false;
}

export function calculateDatasComFeriados(
  modelo: ModeloData,
  competencia: string,
  feriados: Set<string>,
) {
  const config = modelo.configVencimento || {};
  const diaBase = Number(config.diaBase ?? 20);
  const mesesOffset = Number(config.mesesOffset ?? 0);
  const sabadoUtil = modelo.sabadoUtil === true;
  const marginDays = Number(config.marginDays ?? 0);

  if (!Number.isInteger(diaBase) || diaBase < 1 || diaBase > 31) {
    throw new Error('Modelo com diaBase inválido');
  }

  let vencimentoBase = toCompetenciaDate(competencia).add(mesesOffset, 'month');
  const ultimoDia = vencimentoBase.daysInMonth();
  const chaveMes = String(Number(competencia.slice(5, 7)));
  const diaExcecao = modelo.excecoesVencimento?.[chaveMes];
  const diaCalculado = Number(diaExcecao ?? diaBase);

  const regraDiaNaoUtil = normalizeRegraDiaNaoUtil(config.regraDiaNaoUtil, config.ajusteFDS);
  const vencimento = regraDiaNaoUtil === 'dias_uteis'
    ? calcularDiaUtilDoMes(vencimentoBase, diaCalculado, sabadoUtil, feriados)
    : ajustarParaDiaUtil(
      vencimentoBase.date(Math.min(diaCalculado, ultimoDia)),
      config.regraDiaNaoUtil,
      sabadoUtil,
      feriados,
      config.ajusteFDS,
    );

  const meta = subtrairDiasUteis(vencimento, marginDays, sabadoUtil, feriados);

  return {
    dataVencimento: vencimento.format('YYYY-MM-DD'),
    dataMeta: meta.format('YYYY-MM-DD'),
  };
}

async function calcularDatas(
  modelo: ModeloData,
  competencia: string,
) {
  const ano = toCompetenciaDate(competencia)
    .add(Number(modelo.configVencimento?.mesesOffset ?? 0), 'month')
    .year();
  const feriados = await carregarFeriados(ano);
  return calculateDatasComFeriados(modelo, competencia, feriados);
}

async function createObrigacaoIfMissing(
  ref: FirebaseFirestore.DocumentReference<FirebaseFirestore.DocumentData>,
  payload: FirebaseFirestore.DocumentData,
) {
  try {
    await ref.create(payload);
    return { created: true, skipped: false };
  } catch (error: any) {
    const message = String(error?.message || '');
    if (error?.code === 6 || message.includes('Already exists')) {
      return { created: false, skipped: true };
    }
    throw error;
  }
}

async function resolveEffectiveUserId(uid: string) {
  const userDoc = await db.collection('usuarios').doc(uid).get();
  const data = userDoc.data();
  return typeof data?.officeId === 'string' && data.officeId ? data.officeId : uid;
}

export function getCompetenciaPreGeracao(
  referencia: dayjs.Dayjs = dayjs(),
  antecedenciaDias = 10,
) {
  const inicioProximoMes = referencia.startOf('month').add(1, 'month');
  const diasRestantes = inicioProximoMes.diff(referencia.startOf('day'), 'day');

  if (diasRestantes > antecedenciaDias) {
    return null;
  }

  return inicioProximoMes.format('YYYY-MM');
}

async function executarGeracao(
  competencia: string,
  effectiveUserId: string,
  vinculoIdsFiltro: string[] = [],
) {
  if (!isCompetencia(competencia)) {
    throw new Error('Competência inválida. Use YYYY-MM.');
  }

  const vinculosSnap = await db
    .collection('vinculos_obrigacoes')
    .where('status', '==', 'ativo')
    .where('autoGenerate', '==', true)
    .where('userId', '==', effectiveUserId)
    .get();

  const vinculosDocs = vinculoIdsFiltro.length > 0
    ? vinculosSnap.docs.filter((snapshot) => vinculoIdsFiltro.includes(snapshot.id))
    : vinculosSnap.docs;

  if (vinculosDocs.length === 0) {
    return {
      competencia,
      userId: effectiveUserId,
      vinculosProcessados: 0,
      criadas: 0,
      ignoradas: 0,
      geradas: 0,
      puladas: 0,
      erros: [] as Array<Record<string, string>>,
    };
  }

  const modeloIds = [...new Set(vinculosDocs.map((snapshot) => String(snapshot.get('modeloId') || '')))].filter(Boolean);
  const clienteIds = [...new Set(vinculosDocs.map((snapshot) => String(snapshot.get('clienteId') || '')))].filter(Boolean);
  const modelosMap = new Map<string, ModeloData>();
  const clientesAtivosMap = new Map<string, boolean>();

  await Promise.all([
    ...modeloIds.map(async (modeloId) => {
      const snap = await db.collection('modelos_obrigacoes').doc(modeloId).get();
      if (snap.exists) {
        modelosMap.set(modeloId, snap.data() as ModeloData);
      }
    }),
    ...clienteIds.map(async (clienteId) => {
      const snap = await db.collection('clientes').doc(clienteId).get();
      clientesAtivosMap.set(clienteId, snap.exists ? snap.get('status') !== 'inativo' : true);
    }),
  ]);

  let criadas = 0;
  let ignoradas = 0;
  const erros: Array<Record<string, string>> = [];

  for (const vinculoDoc of vinculosDocs) {
    const vinculo = { id: vinculoDoc.id, ...vinculoDoc.data() } as VinculoData & { id: string };
    const modelo = modelosMap.get(vinculo.modeloId);

    if (clientesAtivosMap.get(vinculo.clienteId) === false) {
      ignoradas += 1;
      continue;
    }

    if (!modelo) {
      erros.push({
        vinculoId: vinculo.id,
        modeloId: vinculo.modeloId,
        erro: `Modelo ${vinculo.modeloId} não encontrado`,
      });
      continue;
    }

    try {
      if (!shouldGenerateForCompetencia(vinculo, modelo, competencia)) {
        ignoradas += 1;
        continue;
      }

      const recorrencia = normalizeRecorrencia(modelo.recorrencia || vinculo.recorrencia);
      const subPeriodos = getSubPeriodos(recorrencia);
      const { dataVencimento, dataMeta } = await calcularDatas(modelo, competencia);
      const checklist = getChecklistModelo(modelo.checklist);

      let houveProcessamento = false;

      for (const subPeriodo of subPeriodos) {
        const obrigacaoId = buildInstanciaId(vinculo.id, competencia, subPeriodo);
        const obrigacaoRef = db.collection('obrigacoes').doc(obrigacaoId);
        const payload = {
          id: obrigacaoId,
          vinculoId: vinculo.id,
          modeloId: vinculo.modeloId,
          clienteId: vinculo.clienteId,
          userId: effectiveUserId,
          titulo: modelo.titulo || modelo.apelido || 'Obrigação',
          apelido: modelo.apelido || modelo.titulo || '',
          mesCompetencia: competencia,
          dataVencimento,
          dataMeta,
          status: 'pendente',
          prioridade: modelo.prioridade || 'media',
          departamentoPrincipal: modelo.departamentoPrincipal || '',
          exibirPortalCliente: modelo.exibirPortalCliente ?? true,
          geraGuiaPagamento: modelo.geraGuiaPagamento ?? false,
          tipoObrigacao: modelo.tipoObrigacao || 'Pagamento',
          observacaoCliente: modelo.observacaoCliente || null,
          descricao: modelo.descricao || null,
          responsavelId: vinculo.responsavelEspecificoId || null,
          recorrencia,
          checklist,
          ...(subPeriodo ? { subPeriodo } : {}),
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          geradoPor: 'cloud_function',
        };

        const result = await createObrigacaoIfMissing(obrigacaoRef, payload);
        if (result.created) {
          criadas += 1;
          houveProcessamento = true;
        } else if (result.skipped) {
          ignoradas += 1;
          houveProcessamento = true;
        }
      }

      if (houveProcessamento) {
        await vinculoDoc.ref.set({
          lastGeneratedMonth: competencia,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
      }
    } catch (error: any) {
      erros.push({
        vinculoId: vinculo.id,
        modeloId: vinculo.modeloId,
        competencia,
        erro: error instanceof Error ? error.message : 'Erro desconhecido',
      });
    }
  }

  return {
    competencia,
    userId: effectiveUserId,
    vinculosProcessados: vinculosDocs.length,
    criadas,
    ignoradas,
    geradas: criadas,
    puladas: ignoradas,
    erros,
  };
}

export const gerarObrigacoes = onCall(
  {
    region: 'us-central1',
    timeoutSeconds: 540,
    memory: '1GiB',
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Usuário não autenticado.');
    }

    const { competencia, vinculoIds = [] } = request.data as {
      competencia?: string;
      userId?: string;
      vinculoIds?: string[];
    };

    if (!competencia || !isCompetencia(competencia)) {
      throw new HttpsError('invalid-argument', 'Competência inválida. Use o formato YYYY-MM.');
    }

    const effectiveUserId = await resolveEffectiveUserId(request.auth.uid);
    const vinculosFiltrados = Array.isArray(vinculoIds)
      ? vinculoIds.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      : [];

    return executarGeracao(competencia, effectiveUserId, vinculosFiltrados);
  },
);

export const gerarObrigacoesAgendado = onSchedule(
  {
    schedule: '0 7 * * *',
    timeZone: 'America/Sao_Paulo',
    region: 'us-central1',
    timeoutSeconds: 540,
    memory: '1GiB',
  },
  async () => {
    const competencia = getCompetenciaPreGeracao(dayjs(), 10);
    if (!competencia) {
      console.log('Pre-geracao ignorada: fora da janela global de 10 dias antes do proximo mes.');
      return;
    }
    const vinculosSnap = await db
      .collection('vinculos_obrigacoes')
      .where('status', '==', 'ativo')
      .where('autoGenerate', '==', true)
      .get();

    const effectiveUserIds = [
      ...new Set(
        vinculosSnap.docs
          .map((snapshot) => snapshot.get('userId'))
          .filter((value): value is string => typeof value === 'string' && value.length > 0),
      ),
    ];

    const resultados = [];
    for (const effectiveUserId of effectiveUserIds) {
      try {
        const resultado = await executarGeracao(competencia, effectiveUserId);
        resultados.push(resultado);
      } catch (error: any) {
        resultados.push({
          competencia,
          userId: effectiveUserId,
          erro: error instanceof Error ? error.message : 'Erro desconhecido',
        });
      }
    }

    console.log('Pre-geracao global concluida:', JSON.stringify(resultados));
  },
);
