import { db } from './firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { NotificacaoTipo } from '../types';

export const sendNotification = async (
 userId: string,
 titulo: string,
 mensagem: string,
 tipo: NotificacaoTipo = 'info',
 link?: string
) => {
 try {
 await addDoc(collection(db, 'notificacoes'), {
 userId,
 titulo,
 mensagem,
 tipo,
 link,
 lida: false,
 data: serverTimestamp()
 });
 } catch (error) {
 console.error('Erro ao enviar notificação:', error);
 }
};

export const NOTIFICATION_TITLES = {
 TASK_DUE: 'Obrigação Próxima do Vencimento',
 FINANCE_LATE: 'Pagamento em Atraso',
 SYSTEM_UPDATE: 'Atualização do Sistema',
 NEW_CLIENT: 'Novo Cliente Cadastrado',
 REPORT_READY: 'Relatório Disponível'
};
