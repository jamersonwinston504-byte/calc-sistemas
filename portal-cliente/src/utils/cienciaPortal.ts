import { arrayUnion, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import type { TributoCalendario } from '../types';
import { getDataCienciaCliente } from './obrigacaoStatus';

export async function registrarCienciaDocumento(
  tributo: Pick<TributoCalendario, 'id' | 'origemColecao' | 'lidoEm' | 'historico' | 'pagoPeloCliente' | 'tipoDocumento' | 'tipoObrigacao' | 'geraGuiaPagamento' | 'titulo'>,
  nomeEmpresa?: string,
): Promise<string | null> {
  if (!tributo?.id) return null;
  const cienciaExistente = getDataCienciaCliente(tributo);
  if (cienciaExistente && cienciaExistente !== 'confirmado') return cienciaExistente;

  const colecao = tributo.origemColecao || 'obrigacoes';
  const agora = new Date();
  const agoraIso = agora.toISOString();
  const agoraBr = agora.toLocaleString('pt-BR');
  const historicoEntry = {
    tipo: 'ciencia_portal',
    texto: `Documento visualizado pelo cliente no portal em ${agoraBr}`,
    data: agoraIso,
    autor: nomeEmpresa ? `${nomeEmpresa} (Portal)` : 'Cliente (Portal)',
  };

  try {
    if (colecao === 'obrigacoes') {
      await updateDoc(doc(db, colecao, tributo.id), {
        lidoEm: agoraIso,
        lidoPor: nomeEmpresa || 'Cliente',
        updatedAt: serverTimestamp(),
        historico: arrayUnion(historicoEntry),
      });
    } else {
      await updateDoc(doc(db, colecao, tributo.id), {
        lidoEm: agoraIso,
        lidoPor: nomeEmpresa || 'Cliente',
        updatedAt: serverTimestamp(),
      });
    }
    return agoraIso;
  } catch {
    // Fallback compatível caso as regras do Firestore ainda estejam em propagação
    if (colecao === 'obrigacoes') {
      try {
        await updateDoc(doc(db, colecao, tributo.id), {
          updatedAt: serverTimestamp(),
          historico: arrayUnion(historicoEntry),
        });
        return agoraIso;
      } catch (err) {
        console.error('Erro ao registrar ciência de visualização:', err);
      }
    }
    return null;
  }
}
