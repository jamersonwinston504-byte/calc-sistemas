import { 
  collection, writeBatch, doc, serverTimestamp, 
  getDocs, query, where, limit 
} from 'firebase/firestore';
import { db } from './firebase';
import { toast } from 'react-hot-toast';

export const DEFAULT_PROCESS_TEMPLATES = [
  {
    titulo: 'Abertura de Empresa (LTDA/SLU)',
    categoria: 'Legal / Societário',
    etapasPadrao: [
      { titulo: 'Viabilidade', instrucoes: 'Consulta prévia de nome e endereço na Prefeitura/Junta Comercial.', diasEstimados: 2, checklist: ['Consulta Deferida'] },
      { titulo: 'DBE (Redesim)', instrucoes: 'Preenchimento do Documento Básico de Entrada no CNPJ.', diasEstimados: 2, checklist: ['DBE Transmitido'] },
      { titulo: 'Contrato Social', instrucoes: 'Elaboração e coleta de assinaturas (físicas ou digitais).', diasEstimados: 2, checklist: ['Contrato Assinado'] },
      { titulo: 'Protocolo na Junta', instrucoes: 'Envio da documentação para registro e obtenção do NIRE/CNPJ.', diasEstimados: 5, checklist: ['Registro Efetuado', 'CNPJ Gerado'] },
      { titulo: 'Inscrição Municipal/Alvará', instrucoes: 'Protocolo na prefeitura para liberação de notas fiscais.', diasEstimados: 3, checklist: ['Alvará Liberado', 'Inscrição Municipal'] },
      { titulo: 'Configuração no Calc', instrucoes: 'Cadastrar a nova empresa no sistema e definir a Matriz de Obrigações.', diasEstimados: 1, checklist: ['Empresa Cadastrada', 'Obrigações Definidas'] }
    ]
  },
  {
    titulo: 'Alteração Contratual',
    categoria: 'Legal / Societário',
    etapasPadrao: [
      { titulo: 'Viabilidade de Local', instrucoes: 'Verificar se a nova atividade é permitida no endereço pretendido.', diasEstimados: 2, checklist: ['Viabilidade Aprovada'] },
      { titulo: 'Protocolo Web (Junta)', instrucoes: 'Gerar FCN/REMP e pagar taxas da Junta Comercial.', diasEstimados: 1, checklist: ['Taxas Pagas', 'FCN Gerada'] },
      { titulo: 'Alteração Contratual', instrucoes: 'Elaborar o aditivo ao contrato social.', diasEstimados: 2, checklist: ['Aditivo Pronto'] },
      { titulo: 'Registro na Junta', instrucoes: 'Protocolar o aditivo assinado digitalmente.', diasEstimados: 4, checklist: ['Alteração Registrada'] },
      { titulo: 'Atualização Cadastral', instrucoes: 'Atualizar Receita Federal, Estado e Prefeitura.', diasEstimados: 3, checklist: ['RFB Atualizada', 'SEFAZ/Prefeitura'] }
    ]
  },
  {
    titulo: 'Processo de Admissão',
    categoria: 'Pessoal (DP)',
    etapasPadrao: [
      { titulo: 'Documentação do Funcionário', instrucoes: 'Coleta de RG, CPF, Carteira de Trabalho e comprovantes.', diasEstimados: 2, checklist: ['Documentos Recebidos'] },
      { titulo: 'Exame Admissional', instrucoes: 'Encaminhar o colaborador para a clínica de medicina do trabalho.', diasEstimados: 2, checklist: ['ASO Recebido'] },
      { titulo: 'Cadastro no eSocial', instrucoes: 'Enviar o evento S-2200 relativo ao vínculo empregatício.', diasEstimados: 1, checklist: ['Evento Transmitido'] },
      { titulo: 'Contrato de Trabalho', instrucoes: 'Impressão e coleta de assinatura no contrato e declarações.', diasEstimados: 1, checklist: ['Contrato Assinado'] },
      { titulo: 'Configuração na Folha', instrucoes: 'Lançar os dados no sistema de folha de pagamento.', diasEstimados: 1, checklist: ['Cadastro no Sistema'] }
    ]
  },
  {
    titulo: 'Baixa/Encerramento',
    categoria: 'Legal / Societário',
    etapasPadrao: [
      { titulo: 'Distrato Social', instrucoes: 'Elaborar e registrar o distrato social na Junta Comercial.', diasEstimados: 3, checklist: ['Distrato Registrado'] },
      { titulo: 'Baixa no CNPJ', instrucoes: 'Solicitar o DBE de extinção via Redesim.', diasEstimados: 2, checklist: ['CNPJ Baixado'] },
      { titulo: 'Baixa Estadual/Municipal', instrucoes: 'Encerrar as inscrições nos órgãos fazendários locais.', diasEstimados: 3, checklist: ['Inscrições Baixadas'] },
      { titulo: 'Certidões Negativas', instrucoes: 'Extrair CNDs finais para comprovar a inexistência de pendências.', diasEstimados: 2, checklist: ['CND RFB', 'CND FGTS', 'CND Trabalhista'] },
      { titulo: 'Arquivamento Digital', instrucoes: 'Organizar e salvar todos os documentos no GED por 5 anos.', diasEstimados: 1, checklist: ['Scanner Completo', 'Backup Realizado'] }
    ]
  }
];

export async function seedProcessosPadrao(effectiveId: string, force = false) {
  const seedKey = `processos_seeded_${effectiveId}`;
  
  // Se não for forçado e já tiver o flag local, aborta rápido
  if (!force && localStorage.getItem(seedKey)) return;

  const loadingToast = force ? toast.loading('Gerando modelos de processos padrão...') : null;

  try {
    // Se não for forçado, verifica no Firestore se já existem templates
    if (!force) {
      const q = query(
        collection(db, 'templates_processos'), 
        where('userId', '==', effectiveId), 
        limit(1)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        localStorage.setItem(seedKey, 'true');
        return;
      }
    }

    const batch = writeBatch(db);
    
    DEFAULT_PROCESS_TEMPLATES.forEach(tpl => {
      const newDocRef = doc(collection(db, 'templates_processos'));
      batch.set(newDocRef, {
        ...tpl,
        userId: effectiveId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    });

    await batch.commit();
    localStorage.setItem(seedKey, 'true');
    
    if (loadingToast) {
      toast.success('Modelos de processos gerados com sucesso!', { id: loadingToast });
    } else {
      // Toast discreto para automação
      toast.success('Modelos de processos padrão configurados.');
    }
    
  } catch (error) {
    console.error('Erro ao seedar processos:', error);
    if (loadingToast) {
      toast.error('Falha ao gerar modelos.', { id: loadingToast });
    }
  }
}
