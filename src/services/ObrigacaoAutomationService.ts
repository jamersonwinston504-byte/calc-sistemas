import { db } from './firebase';
import { 
  collection, doc, getDocs, query, where, writeBatch, serverTimestamp 
} from 'firebase/firestore';
import { 
  VinculoObrigacao, ModeloObrigacao, ConfigVencimento, AjusteFDS, ObrigacaoStatus 
} from '../types';

function monthIndexFromRef(ref: string) {
  const [year, month] = ref.split('-').map(Number);
  return year * 12 + (month - 1);
}

function recurrenceInterval(recorrencia?: string) {
  switch (recorrencia) {
    case 'bimestral': return 2;
    case 'trimestral': return 3;
    case 'quadrimestral': return 4;
    case 'semestral': return 6;
    case 'anual': return 12;
    default: return 1;
  }
}

export function shouldGenerateForCompetencia(recorrencia: string | undefined, competencia: string, anchorCompetencia?: string | null) {
  if (!recorrencia || ['nenhuma', 'mensal', 'quinzenal', 'decendial'].includes(recorrencia)) {
    return true;
  }

  if (!anchorCompetencia) {
    return true;
  }

  const diff = monthIndexFromRef(competencia) - monthIndexFromRef(anchorCompetencia);
  if (diff < 0) return false;
  return diff % recurrenceInterval(recorrencia) === 0;
}

function competenciaRefOf(obrigacao: any) {
  if (typeof obrigacao.mesCompetencia === 'string' && /^\d{4}-\d{2}$/.test(obrigacao.mesCompetencia)) {
    return obrigacao.mesCompetencia;
  }
  if (typeof obrigacao.dataVencimento === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obrigacao.dataVencimento)) {
    return obrigacao.dataVencimento.slice(0, 7);
  }
  return null;
}

function scoreObrigacaoForSlot(item: any, anchor: string, interval: number) {
  const competencia = competenciaRefOf(item) || anchor;
  const diff = monthIndexFromRef(competencia) - monthIndexFromRef(anchor);
  const alignmentScore = diff >= 0 && diff % interval === 0 ? 0 : 1;
  const statusScore = item.status === 'concluido' ? 0 : 1;
  return [alignmentScore, statusScore, monthIndexFromRef(competencia)];
}

export async function cleanupRecurringDuplicateObrigacoes(officeId: string) {
  if (!officeId) return 0;

  const [modelosSnap, vinculosSnap, obrigacoesSnap] = await Promise.all([
    getDocs(query(collection(db, 'modelos_obrigacoes'), where('userId', '==', officeId))),
    getDocs(query(collection(db, 'vinculos_obrigacoes'), where('userId', '==', officeId))),
    getDocs(query(collection(db, 'obrigacoes'), where('userId', '==', officeId))),
  ]);

  const intervalosPorModelo = new Map<string, number>();
  modelosSnap.docs.forEach(snapshot => {
    const modelo = snapshot.data() as ModeloObrigacao;
    const interval = recurrenceInterval(modelo.recorrencia);
    if (interval > 1) {
      intervalosPorModelo.set(snapshot.id, interval);
    }
  });

  if (intervalosPorModelo.size === 0) return 0;

  const anchorPorVinculo = new Map<string, string>();
  vinculosSnap.docs.forEach(snapshot => {
    const vinculo = snapshot.data() as VinculoObrigacao & { startMonth?: string; lastGeneratedMonth?: string };
    const anchor = vinculo.startMonth || vinculo.lastGeneratedMonth;
    if (anchor) {
      anchorPorVinculo.set(`${vinculo.clienteId}_${vinculo.modeloId}`, anchor);
    }
  });

  const grupos = new Map<string, Array<{ id: string; ref: any; data: any }>>();
  obrigacoesSnap.docs.forEach(snapshot => {
    const data = snapshot.data();
    if (!data.modeloId || !intervalosPorModelo.has(data.modeloId)) return;
    const key = `${data.clienteId}_${data.modeloId}`;
    const bucket = grupos.get(key) || [];
    bucket.push({ id: snapshot.id, ref: snapshot.ref, data });
    grupos.set(key, bucket);
  });

  const batch = writeBatch(db);
  let removidas = 0;

  grupos.forEach((items, key) => {
    const [clienteId, modeloId] = key.split('_');
    const interval = intervalosPorModelo.get(modeloId);
    if (!interval || items.length <= 1) return;

    const sorted = [...items].sort((a, b) => {
      const refA = competenciaRefOf(a.data) || '9999-12';
      const refB = competenciaRefOf(b.data) || '9999-12';
      return refA.localeCompare(refB);
    });

    const anchor = anchorPorVinculo.get(`${clienteId}_${modeloId}`) || competenciaRefOf(sorted[0].data);
    if (!anchor) return;

    const bestBySlot = new Map<number, { id: string; ref: any; data: any }>();

    sorted.forEach(item => {
      const competencia = competenciaRefOf(item.data);
      if (!competencia) return;
      const diff = monthIndexFromRef(competencia) - monthIndexFromRef(anchor);
      const slot = Math.floor(Math.max(diff, 0) / interval);
      const currentBest = bestBySlot.get(slot);
      if (!currentBest) {
        bestBySlot.set(slot, item);
        return;
      }

      const currentScore = scoreObrigacaoForSlot(currentBest.data, anchor, interval);
      const nextScore = scoreObrigacaoForSlot(item.data, anchor, interval);
      const isBetter = nextScore[0] < currentScore[0]
        || (nextScore[0] === currentScore[0] && nextScore[1] < currentScore[1])
        || (nextScore[0] === currentScore[0] && nextScore[1] === currentScore[1] && nextScore[2] < currentScore[2]);

      if (isBetter) {
        bestBySlot.set(slot, item);
      }
    });

    const keepIds = new Set([...bestBySlot.values()].map(item => item.id));
    sorted.forEach(item => {
      if (!keepIds.has(item.id)) {
        batch.delete(item.ref);
        removidas++;
      }
    });
  });

  if (removidas > 0) {
    await batch.commit();
  }

  return removidas;
}

// Feriados e fallback
const FERIADOS_2026 = [
  '2026-01-01', '2026-02-16', '2026-02-17', '2026-04-03', '2026-04-21',
  '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02',
  '2026-11-15', '2026-12-25'
];

function isFeriadoOuFDS(date: Date) {
  const ds = date.getDay();
  if (ds === 0 || ds === 6) return true;
  const iso = date.toISOString().split('T')[0];
  const feriadosCacheStr = localStorage.getItem('feriados_cache');
  const feriadosCache = feriadosCacheStr ? JSON.parse(feriadosCacheStr) : [];
  const lista = feriadosCache.length > 0 ? feriadosCache : FERIADOS_2026;
  return lista.includes(iso);
}

function isDiaNaoUtil(date: Date, sabadoUtil?: boolean) {
  const ds = date.getDay();
  if (ds === 0) return true;
  if (ds === 6 && !sabadoUtil) return true;
  const iso = date.toISOString().split('T')[0];
  const feriadosCacheStr = localStorage.getItem('feriados_cache');
  const feriadosCache = feriadosCacheStr ? JSON.parse(feriadosCacheStr) : [];
  const lista = feriadosCache.length > 0 ? feriadosCache : FERIADOS_2026;
  return lista.includes(iso);
}

function ajustarDataFDS(data: Date, ajuste: AjusteFDS) {
  let dataAjustada = new Date(data);
  // Garante que a data está no fuso local para evitar saltos de dia no ISO
  dataAjustada.setHours(12, 0, 0, 0);

  if (ajuste === 'antecipar') {
    while (isFeriadoOuFDS(dataAjustada)) {
      dataAjustada.setDate(dataAjustada.getDate() - 1);
    }
  } else if (ajuste === 'postergar') {
    while (isFeriadoOuFDS(dataAjustada)) {
      dataAjustada.setDate(dataAjustada.getDate() + 1);
    }
  }
  return dataAjustada;
}

function ajustarDataNaoUtil(data: Date, config: ConfigVencimento, sabadoUtil?: boolean) {
  const regra = config.regraDiaNaoUtil
    || (config.ajusteFDS === 'antecipar'
      ? 'corridos_antecipa'
      : config.ajusteFDS === 'postergar'
        ? 'corridos_atrasa'
        : 'corridos_nao_altera');

  if (regra === 'corridos_nao_altera') {
    const normalizada = new Date(data);
    normalizada.setHours(12, 0, 0, 0);
    return normalizada;
  }

  if (regra === 'corridos_antecipa') {
    return ajustarDataFDS(data, 'antecipar');
  }

  let dataAjustada = new Date(data);
  dataAjustada.setHours(12, 0, 0, 0);
  while (isDiaNaoUtil(dataAjustada, sabadoUtil)) {
    dataAjustada.setDate(dataAjustada.getDate() + 1);
  }
  return dataAjustada;
}

export function calcularVencimentoInteligente(config: ConfigVencimento, mesReferencia: string, excecoes?: Record<number, number>, sabadoUtil?: boolean): string {
  const [ano, mes] = mesReferencia.split('-').map(Number); // mesReferencia is YYYY-MM
  const diaBase = excecoes?.[mes] || config.diaBase || 20;
  const mesesOffset = Number.isFinite(config.mesesOffset as number) ? Number(config.mesesOffset) : null;
  const criarData = (year: number, monthIndex: number, day: number) => {
    const ultimoDia = new Date(year, monthIndex + 1, 0).getDate();
    return new Date(year, monthIndex, Math.min(day, ultimoDia));
  };

  if (mesesOffset !== null) {
    const dataBase = criarData(ano, (mes - 1) + mesesOffset, diaBase);
    return ajustarDataNaoUtil(dataBase, config, sabadoUtil).toISOString().split('T')[0];
  }

  // Regra de mês: atual ou subsequente
  let mesAlvo = mes - 1; // 0-indexed
  if (config.regra === 'mes_subsequente') mesAlvo = mes;
  else if (config.regra === 'segundo_mes_subsequente') mesAlvo = mes + 1;

  // Se for último dia do mês
  if (config.regra === 'ultimo_dia_mes_atual') {
    const dataFim = new Date(ano, mes, 0);
    return ajustarDataNaoUtil(dataFim, config, sabadoUtil).toISOString().split('T')[0];
  }
  if (config.regra === 'ultimo_dia_mes_subsequente') {
    const dataFim = new Date(ano, mes + 1, 0);
    return ajustarDataNaoUtil(dataFim, config, sabadoUtil).toISOString().split('T')[0];
  }

  const dateObj = criarData(ano, mesAlvo, diaBase);
  return ajustarDataNaoUtil(dateObj, config, sabadoUtil).toISOString().split('T')[0];
}

export const ObrigacaoAutomationService = {
  /**
   * Verifica vínculos ativos e gera obrigações para o próximo mês 
   * se estivermos na janela de 5 dias antes do início do mês.
   */
  async provisionNextMonthObrigacoes(officeId: string) {
    if (!officeId) return;

    console.log(`ObrigacaoAutomation: Verificando provisões para o escritório ${officeId}...`);

    // Fetch models (templates)
    const modelosRef = collection(db, 'modelos_obrigacoes');
    const qM = query(modelosRef, where('userId', '==', officeId));
    const modelosSnap = await getDocs(qM);
    const modelos = modelosSnap.docs.map(d => ({ id: d.id, ...d.data() } as ModeloObrigacao));

    if (modelos.length === 0) {
      console.log('ObrigacaoAutomation: Nenhum modelo de obrigação encontrado.');
      return;
    }

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonthIndex = today.getMonth(); // 0-11

    // Target Month is next month
    let targetMonth = currentMonthIndex + 2; // 1-indexed (Mês atual + 1)
    let targetYear = currentYear;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear++;
    }
    const targetRef = `${targetYear}-${targetMonth.toString().padStart(2, '0')}`;

    // Janela de 5 dias: hoje >= (último dia do mês - 5)
    const lastDayOfCurrentMonth = new Date(currentYear, currentMonthIndex + 1, 0).getDate();
    const dayOfMonth = today.getDate();
    const isWithinWindow = (lastDayOfCurrentMonth - dayOfMonth) <= 5;

    // Log para depuração
    console.log(`Hoje: ${dayOfMonth}/${currentMonthIndex + 1}, Janela: ${lastDayOfCurrentMonth - 5}. Dentro da janela? ${isWithinWindow}`);

    if (!isWithinWindow) {
      console.log('ObrigacaoAutomation: Fora da janela de 5 dias para automação.');
      // return; // Se quiser testar forçadamente, comente esta linha
    }

    try {
      // 1. Buscar Vínculos do Escritório
      const vinculosRef = collection(db, 'vinculos_obrigacoes');
      const qV = query(
        vinculosRef, 
        where('userId', '==', officeId), 
        where('status', '==', 'ativo'),
        where('autoGenerate', '==', true)
      );
      const vinculosSnap = await getDocs(qV);

      if (vinculosSnap.empty) {
        console.log('ObrigacaoAutomation: Nenhum vínculo ativo com auto-geração encontrado.');
        return;
      }

      console.log(`ObrigacaoAutomation: Processando ${vinculosSnap.size} vínculos para ${targetRef}...`);

      const batch = writeBatch(db);
      let count = 0;

      for (const vDoc of vinculosSnap.docs) {
        const v = vDoc.data() as VinculoObrigacao;

        // Já geramos este mês para este vínculo?
        if (v.lastGeneratedMonth === targetRef) {
          console.log(`  - Pular ${v.id}: Já gerado para ${targetRef}`);
          continue;
        }

        const modelo = modelos.find(m => m.id === v.modeloId);
        if (!modelo) {
          console.warn(`  - Pular ${v.id}: Modelo ${v.modeloId} não encontrado.`);
          continue;
        }

        const anchorCompetencia = (v as any).startMonth || v.lastGeneratedMonth || null;
        if (!shouldGenerateForCompetencia(modelo.recorrencia, targetRef, anchorCompetencia)) {
          console.log(`  - Pular ${v.id}: recorrência ${modelo.recorrencia} não gera em ${targetRef}`);
          continue;
        }

        // 2. Verificar se a obrigação já existe (Prevenção de duplicatas)
        const obrigacaoQuery = query(
          collection(db, 'obrigacoes'),
          where('clienteId', '==', v.clienteId),
          where('modeloId', '==', v.modeloId),
          where('mesCompetencia', '==', targetRef)
        );
        const existingObrigacoes = await getDocs(obrigacaoQuery);
        
        if (!existingObrigacoes.empty) {
          console.log(`  - Pular ${v.id}: Obrigação já existente na coleção 'obrigacoes' para ${targetRef}`);
          batch.update(vDoc.ref, { lastGeneratedMonth: targetRef });
          continue;
        }

        // 3. Gerar a obrigação
        const config = modelo.configVencimento || { diaBase: 20, regra: 'mes_subsequente', ajusteFDS: 'antecipar' };
        const dataVenc = calcularVencimentoInteligente(config as any, targetRef, modelo.excecoesVencimento, modelo.sabadoUtil);
        
        const marginDays = (modelo.configVencimento as any)?.marginDays || 0;
        const dMeta = new Date(dataVenc + 'T12:00:00');
        dMeta.setDate(dMeta.getDate() - marginDays);
        const dataMeta = dMeta.toISOString().split('T')[0];

        const tRef = doc(collection(db, 'obrigacoes'));
        batch.set(tRef, {
          userId: officeId,
          clienteId: v.clienteId,
          modeloId: v.modeloId,
          titulo: modelo.titulo,
          apelido: modelo.apelido || null,
          departamentoPrincipal: modelo.departamentoPrincipal || null,
          status: 'pendente' as ObrigacaoStatus,
          prioridade: modelo.prioridade,
          recorrencia: modelo.recorrencia || 'mensal',
          checklist: (modelo.checklist || []).map(c => ({ ...c, concluido: false })),
          dataVencimento: dataVenc,
          dataMeta: dataMeta,
          mesCompetencia: targetRef,
          exibirPortalCliente: modelo.exibirPortalCliente || false,
          geraGuiaPagamento: modelo.geraGuiaPagamento || false,
          tipoObrigacao: modelo.tipoObrigacao || 'entrega',
          configVencimento: modelo.configVencimento || null,
          sabadoUtil: modelo.sabadoUtil || false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // 4. Atualizar o vínculo com o último mês gerado
        batch.update(vDoc.ref, { 
          lastGeneratedMonth: targetRef, 
          updatedAt: serverTimestamp(),
          recorrencia: modelo.recorrencia || 'mensal'
        });

        count++;
      }

      if (count > 0) {
        await batch.commit();
        console.log(`ObrigacaoAutomation: Sucesso! ${count} obrigações novas geradas para ${targetRef}.`);
      } else {
        console.log('ObrigacaoAutomation: Tudo em dia. Nenhuma obrigação nova necessária.');
      }
    } catch (error) {
      console.error('ObrigacaoAutomation: Erro ao processar automação:', error);
    }
  },

  // Alias para retrocompatibilidade rápida se necessário
  async provisionNextMonthTasks(officeId: string) {
    return this.provisionNextMonthObrigacoes(officeId);
  }
};
