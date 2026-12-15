import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

const db = admin.firestore();

type FrequenciaRecorrencia = 'mensal' | 'trimestral' | 'semestral' | 'anual';

interface RecorrenciaSolicitacao {
  userId: string;
  contadorUserId: string;
  clienteId: string;
  clienteNome?: string;
  titulo: string;
  descricao?: string | null;
  categoria?: string;
  frequencia: FrequenciaRecorrencia;
  competenciaInicial: string;
  mesGeracaoOffset: number;
  diaGeracao: number;
  diaLimite: number;
  ativo: boolean;
}

const PASSO_MESES: Record<FrequenciaRecorrencia, number> = {
  mensal: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

function competenciaParaIndice(competencia: string) {
  const [ano, mes] = competencia.split('-').map(Number);
  return (ano * 12) + (mes - 1);
}

function indiceParaCompetencia(indice: number) {
  const ano = Math.floor(indice / 12);
  const mes = (indice % 12) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}`;
}

function dataNoMes(indiceMes: number, dia: number) {
  const ano = Math.floor(indiceMes / 12);
  const mesZeroBased = indiceMes % 12;
  const ultimoDia = new Date(Date.UTC(ano, mesZeroBased + 1, 0)).getUTCDate();
  return `${ano}-${String(mesZeroBased + 1).padStart(2, '0')}-${String(Math.min(Math.max(dia, 1), ultimoDia)).padStart(2, '0')}`;
}

function hojeEmSaoPaulo() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valor = (tipo: Intl.DateTimeFormatPartTypes) => partes.find(parte => parte.type === tipo)?.value || '';
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

function competenciaFormatada(competencia: string) {
  const [ano, mes] = competencia.split('-');
  return `${mes}/${ano}`;
}

async function processarRecorrencia(
  recorrenciaId: string,
  recorrencia: RecorrenciaSolicitacao,
  hoje: string,
  forcarCompetencia?: string,
) {
  if (!recorrencia.ativo && !forcarCompetencia) return { geradas: 0, ignoradas: 0 };
  if (!/^\d{4}-\d{2}$/.test(recorrencia.competenciaInicial || '')) return { geradas: 0, ignoradas: 0 };

  const inicio = competenciaParaIndice(recorrencia.competenciaInicial);
  const hojeMes = competenciaParaIndice(hoje.slice(0, 7));
  const passo = PASSO_MESES[recorrencia.frequencia] || 1;
  const offset = Math.max(0, Math.min(2, Number(recorrencia.mesGeracaoOffset) || 0));
  const competencias: string[] = [];

  if (forcarCompetencia) {
    if (!/^\d{4}-\d{2}$/.test(forcarCompetencia)) {
      throw new HttpsError('invalid-argument', 'Competência inválida.');
    }
    competencias.push(forcarCompetencia);
  } else {
    // Recupera no máximo as 36 ocorrências mais recentes, mantendo a sequência da recorrência.
    const totalOcorrencias = hojeMes >= inicio ? Math.floor((hojeMes - inicio) / passo) + 1 : 0;
    const primeiraOcorrencia = Math.max(0, totalOcorrencias - 36);
    for (let numero = primeiraOcorrencia; numero < totalOcorrencias; numero += 1) {
      const indice = inicio + (numero * passo);
      const dataGeracao = dataNoMes(indice + offset, recorrencia.diaGeracao || 1);
      if (dataGeracao <= hoje) competencias.push(indiceParaCompetencia(indice));
    }
  }

  let geradas = 0;
  let ignoradas = 0;

  for (const competencia of competencias) {
    const indiceCompetencia = competenciaParaIndice(competencia);
    const dataLimite = dataNoMes(indiceCompetencia + offset, recorrencia.diaLimite || 5);
    const solicitacaoId = `${recorrenciaId}_${competencia}`;
    const solicitacaoRef = db.collection('solicitacoes_documentos').doc(solicitacaoId);

    try {
      await solicitacaoRef.create({
        clienteId: recorrencia.clienteId,
        contadorUserId: recorrencia.contadorUserId,
        userId: recorrencia.userId,
        criadoPor: 'automacao_recorrente',
        titulo: `${recorrencia.titulo} — ${competenciaFormatada(competencia)}`,
        descricao: recorrencia.descricao || null,
        categoria: recorrencia.categoria || 'Contábil',
        competencia,
        dataLimite,
        status: 'pendente',
        recorrenciaId,
        origem: 'recorrente',
        arquivoNome: null,
        arquivoUrl: null,
        arquivoPath: null,
        mensagemCliente: null,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      geradas += 1;
    } catch (error: any) {
      if (error?.code === 6 || error?.code === 'already-exists') {
        ignoradas += 1;
      } else {
        throw error;
      }
    }
  }

  if (geradas > 0 || ignoradas > 0) {
    await db.collection('recorrencias_solicitacoes_documentos').doc(recorrenciaId).set({
      ultimaExecucaoEm: admin.firestore.FieldValue.serverTimestamp(),
      ultimaCompetenciaProcessada: competencias.at(-1) || null,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
  }

  return { geradas, ignoradas };
}

export const gerarSolicitacoesRecorrentes = onCall(async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Usuário não autenticado.');
  const recorrenciaId = String(request.data?.recorrenciaId || '');
  const competencia = request.data?.competencia ? String(request.data.competencia) : undefined;
  if (!recorrenciaId) throw new HttpsError('invalid-argument', 'Recorrência não informada.');

  const recorrenciaRef = db.collection('recorrencias_solicitacoes_documentos').doc(recorrenciaId);
  const snapshot = await recorrenciaRef.get();
  if (!snapshot.exists) throw new HttpsError('not-found', 'Recorrência não encontrada.');
  const recorrencia = snapshot.data() as RecorrenciaSolicitacao;

  const usuario = await db.collection('usuarios').doc(request.auth.uid).get();
  const officeId = usuario.data()?.officeId || request.auth.uid;
  if (recorrencia.userId !== officeId) {
    throw new HttpsError('permission-denied', 'Você não pode processar esta recorrência.');
  }

  return processarRecorrencia(recorrenciaId, recorrencia, hojeEmSaoPaulo(), competencia);
});

export const gerarSolicitacoesRecorrentesAgendado = onSchedule({
  schedule: 'every day 06:00',
  timeZone: 'America/Sao_Paulo',
  region: 'us-central1',
  timeoutSeconds: 540,
}, async () => {
  const snapshot = await db.collection('recorrencias_solicitacoes_documentos').where('ativo', '==', true).get();
  const hoje = hojeEmSaoPaulo();
  let geradas = 0;
  let ignoradas = 0;

  for (const documento of snapshot.docs) {
    try {
      const resultado = await processarRecorrencia(documento.id, documento.data() as RecorrenciaSolicitacao, hoje);
      geradas += resultado.geradas;
      ignoradas += resultado.ignoradas;
    } catch (error) {
      console.error(`Erro ao processar recorrência ${documento.id}:`, error);
    }
  }

  console.log('Solicitações recorrentes processadas.', { recorrencias: snapshot.size, geradas, ignoradas, hoje });
});
