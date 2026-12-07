import {
  collection, getDocs, query, serverTimestamp, where, writeBatch,
} from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import { db } from './firebase';

export async function pausarVinculosCliente(clienteId: string, effectiveId: string, startMonth?: string): Promise<void> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'vinculos_obrigacoes'),
        where('clienteId', '==', clienteId),
        where('userId', '==', effectiveId),
        where('status', '==', 'ativo'),
      ),
    );

    if (snap.empty) return;

    const batch = writeBatch(db);
    snap.docs.forEach((snapshot) => {
      batch.update(snapshot.ref, {
        status: 'inativo',
        autoGenerate: false,
        pausedFromMonth: startMonth || null,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    toast.success(`${snap.size} vínculo(s) pausado(s).`);
  } catch (error) {
    console.error('Erro ao pausar vínculos do cliente:', error);
    toast.error('Erro ao pausar vínculos do cliente.');
  }
}

export async function reativarVinculosCliente(clienteId: string, effectiveId: string, startMonth?: string): Promise<void> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'vinculos_obrigacoes'),
        where('clienteId', '==', clienteId),
        where('userId', '==', effectiveId),
        where('status', '==', 'inativo'),
      ),
    );

    if (snap.empty) return;

    const batch = writeBatch(db);
    snap.docs.forEach((snapshot) => {
      batch.update(snapshot.ref, {
        status: 'ativo',
        autoGenerate: true,
        startMonth: startMonth || snapshot.get('startMonth') || null,
        resumedFromMonth: startMonth || null,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    toast.success(`${snap.size} vínculo(s) reativado(s).`);
  } catch (error) {
    console.error('Erro ao reativar vínculos do cliente:', error);
    toast.error('Erro ao reativar vínculos do cliente.');
  }
}
