import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FilePlus2,
  FileText,
  Globe,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, storage } from '../services/firebase';
import type { AnexoObrigacao, Cliente, Funcionario, Obrigacao } from '../types';
import { formatBytes } from '../utils/pdfToolsHelper';
import {
  analisarTextoDocumentoContabil,
  extrairTextoPdfLocal,
  obrigacaoJaFoiEnviada,
  vincularDocumentoNaCarteira,
  type DocumentoExtraidoRobo,
  type StatusConfiancaRobo,
  type TipoDocumentoRobo,
} from '../services/roboObrigacoesParser';
import {
  ROTULOS_ANEXO_PADRAO,
  normalizarListaAnexos,
  obterAnexosObrigacao,
} from '../utils/anexosObrigacao';
import {
  gerarMensagemWhatsAppObrigacao,
  obrigacaoTemValorAPagar,
  obterNomeCurtoCliente,
  type DadosMensagemWhatsAppObrigacao,
} from '../utils/whatsappObrigacao';
import WhatsAppResumoModal from './WhatsAppResumoModal';
import { processarArquivosParaIndicadores } from '../services/indicadoresEmpresaService';

interface RoboObrigacoesViewProps {
  obrigacoes: Obrigacao[];
  clientes: Cliente[];
  funcionarios: Funcionario[];
  currentUser: FirebaseUser | null;
  userData?: any;
}

type StatusEnvioItem = 'aguardando' | 'enviando' | 'enviado' | 'erro';
type ModoReenvioObrigacao = 'substituicao' | 'complemento' | 'anexar_extras' | null;

interface ArquivoPacoteRobo {
  id: string;
  file: File;
  extracao: DocumentoExtraidoRobo;
  rotulo: string;
  principal: boolean;
}

interface ItemFilaRobo {
  id: string;
  arquivos: ArquivoPacoteRobo[];
  clienteId: string;
  obrigacaoId: string;
  tipoDocumento: TipoDocumentoRobo;
  competencia: string; // MM/YYYY para exibição e gravação
  valorTexto: string; // formatado pt-BR sem prefixo (ex: "9.217,43")
  enviarAoPortal: boolean;
  modoReenvio: ModoReenvioObrigacao;
  confianca: StatusConfiancaRobo;
  motivo: string;
  selecionado: boolean;
  statusEnvio: StatusEnvioItem;
  progressoUpload: number;
  protocoloGerado?: string;
  erroEnvio?: string;
  whatsAppDados?: DadosMensagemWhatsAppObrigacao;
}

function isoCompetenciaParaBr(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})/);
  if (m) return `${m[2]}/${m[1]}`;
  return iso;
}

function formatDateBr(iso: string | undefined): string {
  if (!iso) return 'Sem venc.';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function formatarNumeroEmReais(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '';
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatarMoedaCompleta(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return 'R$ 0,00';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function valorTextoParaNumero(texto: string): number | undefined {
  const limpo = texto.trim().replace(/[R$\s]/g, '');
  if (!limpo) return undefined;
  const normalizado = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(limpo)
      ? limpo.replace(/\./g, '')
      : limpo;
  const num = Number(normalizado);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function normalizarValorAoSair(texto: string): string {
  const num = valorTextoParaNumero(texto);
  if (num === undefined) return '';
  return formatarNumeroEmReais(num);
}

function sanitizarNomeArquivo(nome: string): string {
  return nome.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140) || 'documento.pdf';
}

function escolherPrincipalNoPacote(arquivos: ArquivoPacoteRobo[]): ArquivoPacoteRobo[] {
  if (arquivos.length === 0) return [];
  let melhorIdx = 0;
  let melhorScore = -1;
  arquivos.forEach((arq, idx) => {
    const score = arq.extracao.prioridadePrincipal + (arq.extracao.valor ? 20 : 0);
    if (score > melhorScore) {
      melhorScore = score;
      melhorIdx = idx;
    }
  });
  return arquivos.map((arq, idx) => ({ ...arq, principal: idx === melhorIdx }));
}

function obterArquivoPrincipal(item: ItemFilaRobo): ArquivoPacoteRobo {
  return item.arquivos.find(a => a.principal) || item.arquivos[0];
}

function filtrarArquivosValidos(fileList: FileList | File[]): File[] {
  return Array.from(fileList).filter(file => {
    const nomeLower = file.name.toLowerCase();
    return (
      file.type === 'application/pdf' ||
      file.type.startsWith('image/') ||
      nomeLower.endsWith('.pdf') ||
      nomeLower.endsWith('.png') ||
      nomeLower.endsWith('.jpg') ||
      nomeLower.endsWith('.jpeg')
    );
  });
}

export default function RoboObrigacoesView({
  obrigacoes,
  clientes,
  funcionarios,
  currentUser,
  userData,
}: RoboObrigacoesViewProps) {
  const [itens, setItens] = useState<ItemFilaRobo[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [lendoArquivos, setLendoArquivos] = useState<{ atual: number; total: number } | null>(null);
  const [enviandoLote, setEnviandoLote] = useState(false);
  const [filtroFila, setFiltroFila] = useState<'todos' | 'prontos' | 'pendentes' | 'enviados'>('todos');
  const [whatsAppModalDados, setWhatsAppModalDados] = useState<DadosMensagemWhatsAppObrigacao | null>(null);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const clientesOrdenados = useMemo(
    () => [...clientes].sort((a, b) => a.nome_empresa.localeCompare(b.nome_empresa)),
    [clientes],
  );

  const clientesPorId = useMemo(
    () => new Map(clientes.map(c => [c.id, c])),
    [clientes],
  );

  const obrigacoesPorId = useMemo(
    () => new Map(obrigacoes.map(o => [o.id, o])),
    [obrigacoes],
  );

  const nomeEscritorio = useMemo(() => {
    return (
      userData?.officeData?.companyName ||
      userData?.nomeEscritorio ||
      ''
    );
  }, [userData]);

  const itemEstaProntoParaEnvio = useCallback(
    (item: ItemFilaRobo): boolean => {
      if (item.statusEnvio === 'enviado' || item.statusEnvio === 'enviando') return false;
      if (!item.clienteId || !item.obrigacaoId || item.arquivos.length === 0) return false;
      const obrig = obrigacoesPorId.get(item.obrigacaoId);
      if (obrig && obrigacaoJaFoiEnviada(obrig) && !item.modoReenvio) return false;
      return true;
    },
    [obrigacoesPorId],
  );

  const lerArquivoIndividual = useCallback(async (file: File, idx: number) => {
    let texto = '';
    try {
      texto = await extrairTextoPdfLocal(file, 5);
    } catch (err) {
      console.warn(`Não foi possível extrair texto de ${file.name}:`, err);
    }
    const extracao = analisarTextoDocumentoContabil(texto, file.name);
    const vinculo = vincularDocumentoNaCarteira(extracao, texto, file.name, clientes, obrigacoes);
    const arquivoPacote: ArquivoPacoteRobo = {
      id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 8)}`,
      file,
      extracao,
      rotulo: extracao.rotuloAnexo || 'Documento',
      principal: true,
    };
    return { arquivoPacote, extracao, vinculo };
  }, [clientes, obrigacoes]);

  const processarArquivos = useCallback(
    async (fileList: FileList | File[]) => {
      const arquivos = filtrarArquivosValidos(fileList);

      if (arquivos.length === 0) {
        toast.error('Envie arquivos em PDF, PNG ou JPG.');
        return;
      }

      setLendoArquivos({ atual: 0, total: arquivos.length });
      const lidos: Array<Awaited<ReturnType<typeof lerArquivoIndividual>>> = [];

      for (let i = 0; i < arquivos.length; i += 1) {
        setLendoArquivos({ atual: i + 1, total: arquivos.length });
        lidos.push(await lerArquivoIndividual(arquivos[i], i));
      }

      let pacotesCriados = 0;
      let arquivosAgrupados = 0;

      setItens(prev => {
        const atualizados = [...prev];

        for (const lido of lidos) {
          const { arquivoPacote, extracao, vinculo } = lido;
          const obrigacaoVinculada = vinculo.obrigacaoId
            ? obrigacoes.find(o => o.id === vinculo.obrigacaoId)
            : undefined;

          // Tenta agrupar automaticamente em um pacote pendente da mesma obrigação
          const idxExistente = vinculo.obrigacaoId
            ? atualizados.findIndex(
                it => it.statusEnvio !== 'enviado' && it.obrigacaoId === vinculo.obrigacaoId,
              )
            : -1;

          if (idxExistente >= 0) {
            const existente = atualizados[idxExistente];
            const novosArquivos = escolherPrincipalNoPacote([
              ...existente.arquivos,
              arquivoPacote,
            ]);
            const principal = novosArquivos.find(a => a.principal) || novosArquivos[0];
            const valorExistente = valorTextoParaNumero(existente.valorTexto);
            const valorMelhor =
              valorExistente !== undefined && valorExistente > 0
                ? existente.valorTexto
                : formatarNumeroEmReais(
                    principal.extracao.valor ?? extracao.valor,
                  );

            const jaEnviada = Boolean(
              obrigacaoVinculada && obrigacaoJaFoiEnviada(obrigacaoVinculada),
            );
            const novaConfianca: StatusConfiancaRobo = jaEnviada
              ? 'revisar'
              : existente.confianca === 'pronto' || vinculo.confianca === 'pronto'
                ? 'pronto'
                : 'revisar';

            atualizados[idxExistente] = {
              ...existente,
              arquivos: novosArquivos,
              tipoDocumento: principal.extracao.tipoDocumento,
              competencia:
                existente.competencia ||
                isoCompetenciaParaBr(extracao.competencia) ||
                isoCompetenciaParaBr(obrigacaoVinculada?.mesCompetencia || obrigacaoVinculada?.competencia),
              valorTexto: valorMelhor,
              confianca: novaConfianca,
              selecionado: !jaEnviada && novaConfianca === 'pronto',
              motivo: jaEnviada
                ? `Pacote com ${novosArquivos.length} arquivos agrupados para obrigação já enviada. Escolha a ação abaixo.`
                : `${novosArquivos.length} arquivos agrupados automaticamente na mesma obrigação (${novosArquivos.map(a => a.rotulo).join(' + ')}).`,
            };
            arquivosAgrupados += 1;
            continue;
          }

          const competenciaInicial =
            isoCompetenciaParaBr(extracao.competencia) ||
            isoCompetenciaParaBr(obrigacaoVinculada?.mesCompetencia || obrigacaoVinculada?.competencia);

          const enviarAoPortalInicial = obrigacaoVinculada
            ? obrigacaoVinculada.exibirPortalCliente !== false
            : true;

          const jaEnviada = Boolean(
            vinculo.obrigacaoJaEnviada ||
            (obrigacaoVinculada && obrigacaoJaFoiEnviada(obrigacaoVinculada)),
          );

          atualizados.unshift({
            id: `${Date.now()}_${pacotesCriados}_${Math.random().toString(36).slice(2, 8)}`,
            arquivos: [{ ...arquivoPacote, principal: true }],
            clienteId: vinculo.clienteId,
            obrigacaoId: vinculo.obrigacaoId,
            tipoDocumento: extracao.tipoDocumento,
            competencia: competenciaInicial,
            valorTexto: formatarNumeroEmReais(extracao.valor),
            enviarAoPortal: enviarAoPortalInicial,
            modoReenvio: null,
            confianca: jaEnviada ? 'revisar' : vinculo.confianca,
            motivo: vinculo.motivo,
            selecionado: !jaEnviada && vinculo.confianca === 'pronto',
            statusEnvio: 'aguardando',
            progressoUpload: 0,
          });
          pacotesCriados += 1;
        }

        return atualizados;
      });

      setLendoArquivos(null);

      if (arquivosAgrupados > 0) {
        toast.success(
          `${arquivos.length} arquivo(s) lido(s) e agrupado(s) automaticamente em ${pacotesCriados} pacote(s) de obrigação!`,
        );
      } else {
        toast.success(`${arquivos.length} arquivo(s) lido(s) e pronto(s) para validação.`);
      }
    },
    [lerArquivoIndividual, obrigacoes],
  );

  const adicionarArquivosNoPacote = async (itemId: string, fileList: FileList | File[]) => {
    const arquivos = filtrarArquivosValidos(fileList);
    if (arquivos.length === 0) {
      toast.error('Envie arquivos em PDF, PNG ou JPG.');
      return;
    }

    setLendoArquivos({ atual: 0, total: arquivos.length });
    const novosAnexos: ArquivoPacoteRobo[] = [];
    for (let i = 0; i < arquivos.length; i += 1) {
      setLendoArquivos({ atual: i + 1, total: arquivos.length });
      const { arquivoPacote } = await lerArquivoIndividual(arquivos[i], i);
      novosAnexos.push(arquivoPacote);
    }
    setLendoArquivos(null);

    setItens(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        const combinados = escolherPrincipalNoPacote([...item.arquivos, ...novosAnexos]);
        const principal = combinados.find(a => a.principal) || combinados[0];
        const valorAtual = valorTextoParaNumero(item.valorTexto);
        const valorNovo =
          valorAtual !== undefined && valorAtual > 0
            ? item.valorTexto
            : formatarNumeroEmReais(
                principal.extracao.valor ??
                novosAnexos.find(a => a.extracao.valor)?.extracao.valor,
              );

        return {
          ...item,
          arquivos: combinados,
          tipoDocumento: principal.extracao.tipoDocumento,
          valorTexto: valorNovo,
          motivo: `${combinados.length} arquivos no pacote (${combinados.map(a => a.rotulo).join(' + ')}).`,
        };
      }),
    );

    toast.success(`${arquivos.length} arquivo(s) adicionado(s) ao pacote da obrigação.`);
  };

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files?.length) {
        void processarArquivos(e.dataTransfer.files);
      }
    },
    [processarArquivos],
  );

  const atualizarItem = (id: string, patch: Partial<ItemFilaRobo>) => {
    setItens(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const atualizado = { ...item, ...patch };
        if (atualizado.statusEnvio !== 'enviado') {
          const temObrigatorios = Boolean(atualizado.clienteId && atualizado.obrigacaoId);
          if (temObrigatorios && atualizado.confianca === 'pendente') {
            atualizado.confianca = 'revisar';
          }
        }
        return atualizado;
      }),
    );
  };

  const atualizarRotuloArquivo = (itemId: string, arquivoId: string, rotulo: string) => {
    setItens(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          arquivos: item.arquivos.map(a => (a.id === arquivoId ? { ...a, rotulo } : a)),
        };
      }),
    );
  };

  const definirArquivoPrincipal = (itemId: string, arquivoId: string) => {
    setItens(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        const novos = item.arquivos.map(a => ({ ...a, principal: a.id === arquivoId }));
        const principal = novos.find(a => a.principal) || novos[0];
        return {
          ...item,
          arquivos: novos,
          tipoDocumento: principal.extracao.tipoDocumento,
        };
      }),
    );
  };

  const removerArquivoDoPacote = (itemId: string, arquivoId: string) => {
    setItens(prev => {
      const result: ItemFilaRobo[] = [];
      for (const item of prev) {
        if (item.id !== itemId) {
          result.push(item);
          continue;
        }
        const restantes = item.arquivos.filter(a => a.id !== arquivoId);
        if (restantes.length === 0) continue; // remove o card inteiro se era o último arquivo
        const normalizados = restantes.some(a => a.principal)
          ? restantes
          : restantes.map((a, idx) => ({ ...a, principal: idx === 0 }));
        const principal = normalizados.find(a => a.principal) || normalizados[0];
        result.push({
          ...item,
          arquivos: normalizados,
          tipoDocumento: principal.extracao.tipoDocumento,
        });
      }
      return result;
    });
  };

  const desagruparArquivo = (itemId: string, arquivoId: string) => {
    setItens(prev => {
      const alvo = prev.find(i => i.id === itemId);
      if (!alvo || alvo.arquivos.length <= 1) return prev;
      const arquivo = alvo.arquivos.find(a => a.id === arquivoId);
      if (!arquivo) return prev;

      const restantes = alvo.arquivos.filter(a => a.id !== arquivoId);
      const restantesNorm = restantes.some(a => a.principal)
        ? restantes
        : restantes.map((a, idx) => ({ ...a, principal: idx === 0 }));

      const novoCard: ItemFilaRobo = {
        id: `${Date.now()}_split_${Math.random().toString(36).slice(2, 7)}`,
        arquivos: [{ ...arquivo, principal: true }],
        clienteId: alvo.clienteId,
        obrigacaoId: '',
        tipoDocumento: arquivo.extracao.tipoDocumento,
        competencia: isoCompetenciaParaBr(arquivo.extracao.competencia) || alvo.competencia,
        valorTexto: formatarNumeroEmReais(arquivo.extracao.valor),
        enviarAoPortal: alvo.enviarAoPortal,
        modoReenvio: null,
        confianca: 'revisar',
        motivo: 'Arquivo separado do pacote. Escolha a obrigação correspondente.',
        selecionado: false,
        statusEnvio: 'aguardando',
        progressoUpload: 0,
      };

      return prev.flatMap(item =>
        item.id === itemId
          ? [{ ...item, arquivos: restantesNorm }, novoCard]
          : [item],
      );
    });
  };

  const mesclarItensDaMesmaObrigacao = (obrigacaoId: string) => {
    setItens(prev => {
      const candidatos = prev.filter(
        i => i.statusEnvio !== 'enviado' && i.obrigacaoId === obrigacaoId,
      );
      if (candidatos.length < 2) return prev;
      const [primeiro, ...demais] = candidatos;
      const todosArquivos = escolherPrincipalNoPacote([
        ...primeiro.arquivos,
        ...demais.flatMap(d => d.arquivos),
      ]);
      const principal = todosArquivos.find(a => a.principal) || todosArquivos[0];
      const valorEncontrado =
        [primeiro, ...demais].find(i => (valorTextoParaNumero(i.valorTexto) || 0) > 0)?.valorTexto ||
        formatarNumeroEmReais(principal.extracao.valor);
      const idsRemover = new Set(demais.map(d => d.id));

      return prev
        .filter(i => !idsRemover.has(i.id))
        .map(i =>
          i.id === primeiro.id
            ? {
                ...i,
                arquivos: todosArquivos,
                tipoDocumento: principal.extracao.tipoDocumento,
                valorTexto: valorEncontrado,
                motivo: `${todosArquivos.length} arquivos agrupados no mesmo envio (${todosArquivos.map(a => a.rotulo).join(' + ')}).`,
              }
            : i,
        );
    });
    toast.success('Arquivos agrupados no mesmo pacote da obrigação!');
  };

  const handleSelecionarCliente = (itemId: string, novoClienteId: string) => {
    atualizarItem(itemId, {
      clienteId: novoClienteId,
      obrigacaoId: '',
      modoReenvio: null,
      selecionado: false,
      confianca: novoClienteId ? 'revisar' : 'pendente',
      motivo: novoClienteId
        ? 'Empresa selecionada manualmente. Escolha agora a obrigação correspondente.'
        : 'Selecione a empresa e a obrigação.',
    });
  };

  const handleSelecionarObrigacao = (itemId: string, novaObrigacaoId: string) => {
    const obrig = obrigacoesPorId.get(novaObrigacaoId);
    const jaEnviada = Boolean(obrig && obrigacaoJaFoiEnviada(obrig));

    setItens(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          obrigacaoId: novaObrigacaoId,
          modoReenvio: null,
          competencia:
            item.competencia ||
            isoCompetenciaParaBr(obrig?.mesCompetencia || obrig?.competencia),
          enviarAoPortal: obrig ? obrig.exibirPortalCliente !== false : item.enviarAoPortal,
          confianca: novaObrigacaoId && item.clienteId && !jaEnviada ? 'pronto' : 'revisar',
          selecionado: Boolean(novaObrigacaoId && item.clienteId && !jaEnviada),
          motivo: !novaObrigacaoId
            ? 'Selecione a obrigação correspondente.'
            : jaEnviada
              ? 'Esta obrigação já foi enviada anteriormente. Escolha se deseja anexar junto, substituir ou enviar como complemento.'
              : 'Pronto para validar e enviar.',
        };
      }),
    );
  };

  const handleEscolherModoReenvio = (
    itemId: string,
    modo: 'substituicao' | 'complemento' | 'anexar_extras',
  ) => {
    setItens(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          modoReenvio: modo,
          confianca: 'pronto',
          selecionado: true,
          motivo:
            modo === 'anexar_extras'
              ? 'Marcado para anexar junto aos documentos já enviados nesta obrigação.'
              : modo === 'substituicao'
                ? 'Marcado para substituir o envio anterior (o antigo ficará salvo no histórico de guias).'
                : 'Marcado para enviar como guia complementar (o arquivo anterior permanece intacto).',
        };
      }),
    );
  };

  const removerItem = (id: string) => {
    setItens(prev => prev.filter(item => item.id !== id));
  };

  const abrirPreviewArquivo = (file: File) => {
    const blobUrl = URL.createObjectURL(file);
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  };

  const copiarMensagemWhatsApp = async (id: string, dados: DadosMensagemWhatsAppObrigacao) => {
    try {
      const texto = gerarMensagemWhatsAppObrigacao(dados);
      await navigator.clipboard.writeText(texto);
      setCopiadoId(id);
      toast.success('Mensagem de WhatsApp copiada!');
      setTimeout(() => setCopiadoId(curr => (curr === id ? null : curr)), 2000);
    } catch {
      toast.error('Não foi possível copiar a mensagem.');
    }
  };

  const enviarItem = async (item: ItemFilaRobo): Promise<boolean> => {
    if (!currentUser) {
      toast.error('Usuário não autenticado.');
      return false;
    }
    if (!item.clienteId || !item.obrigacaoId || item.arquivos.length === 0) {
      toast.error('Selecione a empresa, a obrigação e ao menos um arquivo.');
      return false;
    }

    const obrigacao = obrigacoesPorId.get(item.obrigacaoId);
    if (!obrigacao) {
      atualizarItem(item.id, { statusEnvio: 'erro', erroEnvio: 'Obrigação não encontrada.' });
      return false;
    }

    const jaEnviada = obrigacaoJaFoiEnviada(obrigacao);
    if (jaEnviada && !item.modoReenvio) {
      toast.error('Informe se os novos arquivos serão anexados junto, substituição ou complemento.');
      return false;
    }

    atualizarItem(item.id, { statusEnvio: 'enviando', progressoUpload: 5, erroEnvio: undefined });

    try {
      const agora = new Date().toISOString();
      const autorNome = userData?.nome || currentUser.displayName || currentUser.email || 'Equipe Calc';
      const prefixo = jaEnviada
        ? (item.modoReenvio === 'complemento'
          ? 'complemento'
          : item.modoReenvio === 'anexar_extras'
            ? 'anexo'
            : 'substituicao')
        : 'envio';

      // Garante que o arquivo principal fique primeiro na lista de upload
      const ordenados = [...item.arquivos].sort((a, b) => Number(b.principal) - Number(a.principal));
      const anexosEnviados: AnexoObrigacao[] = [];

      for (let idx = 0; idx < ordenados.length; idx += 1) {
        const arq = ordenados[idx];
        const safeName = sanitizarNomeArquivo(arq.file.name);
        const storagePath = `documentos/${currentUser.uid}/obrigacoes/${obrigacao.id}/${prefixo}_${Date.now()}_${idx}_${safeName}`;
        const fileRef = ref(storage, storagePath);
        const uploadTask = uploadBytesResumable(fileRef, arq.file);

        await new Promise<void>((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            snap => {
              const fracArq = snap.totalBytes > 0 ? snap.bytesTransferred / snap.totalBytes : 0.5;
              const pctTotal = Math.round(((idx + fracArq) / ordenados.length) * 100);
              atualizarItem(item.id, { progressoUpload: Math.max(5, Math.min(99, pctTotal)) });
            },
            reject,
            () => resolve(),
          );
        });

        const downloadUrl = await getDownloadURL(fileRef);
        anexosEnviados.push({
          id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
          nome: arq.file.name,
          rotulo: arq.rotulo.trim() || 'Documento',
          url: downloadUrl,
          path: storagePath,
          tipoDocumento: arq.extracao.tipoDocumento,
          tamanho: arq.file.size,
          principal: idx === 0,
          dataUpload: agora,
          autor: autorNome,
        });
      }

      const anexoPrincipal = anexosEnviados[0];
      const nomesResumo = anexosEnviados.map(a => `${a.rotulo} (${a.nome})`).join(', ');
      const idProtocolo = obrigacao.idProtocolo && (item.modoReenvio === 'complemento' || item.modoReenvio === 'anexar_extras')
        ? obrigacao.idProtocolo
        : `PROT-ROBO-${Date.now()}-${obrigacao.id.substring(0, 4).toUpperCase()}`;
      const responsavel = funcionarios.find(f => f.id === obrigacao.responsavelId);
      const responsavelNome = responsavel ? responsavel.nome : (userData?.nome || 'Equipe Calc');
      const valorNumerico = valorTextoParaNumero(item.valorTexto);
      const valorFormatadoLog = valorNumerico !== undefined && valorNumerico > 0
        ? ` · Valor: ${formatarMoedaCompleta(valorNumerico)}`
        : '';

      const historicoAtual = Array.isArray(obrigacao.historico) ? obrigacao.historico : [];
      const destinoTexto = item.enviarAoPortal ? 'publicado no Portal do Cliente' : 'salvo somente no sistema';
      const vencimentoExtraido = ordenados.find(a => a.extracao.dataVencimento)?.extracao.dataVencimento;

      let payload: Record<string, unknown>;
      let anexosFinaisParaMensagem: AnexoObrigacao[] = anexosEnviados;

      if (jaEnviada && item.modoReenvio === 'anexar_extras') {
        const existentes = obterAnexosObrigacao(obrigacao);
        const extrasSemPrincipal = anexosEnviados.map(a => ({ ...a, principal: false }));
        const combinados = normalizarListaAnexos([...existentes, ...extrasSemPrincipal]);
        anexosFinaisParaMensagem = combinados;

        payload = {
          status: 'concluido',
          anexos: combinados,
          linkDocumento: obrigacao.linkDocumento || anexoPrincipal.url,
          exibirPortalCliente: item.enviarAoPortal || obrigacao.exibirPortalCliente === true,
          historico: [
            ...historicoAtual,
            {
              texto: `${anexosEnviados.length} anexo(s) adicionado(s) via Robô de Guias (${nomesResumo}) · ${destinoTexto}`,
              data: agora,
              autor: autorNome,
            },
          ],
          updatedAt: serverTimestamp(),
        };
      } else if (jaEnviada && item.modoReenvio === 'complemento') {
        const complementaresAtuais = Array.isArray(obrigacao.guiasComplementares)
          ? obrigacao.guiasComplementares
          : [];
        const novasComplementares = anexosEnviados.map((anexo, i) => ({
          url: anexo.url,
          path: anexo.path || '',
          valor: i === 0 ? (valorNumerico || 0) : 0,
          vencimento: vencimentoExtraido || obrigacao.dataVencimento || '',
          dataUpload: agora,
          autor: autorNome,
          observacao: `${anexo.rotulo} complementar via Robô de Guias (${anexo.nome}).`,
        }));

        payload = {
          status: 'concluido',
          tipoEnvioPortal: 'complementar',
          guiasComplementares: [...complementaresAtuais, ...novasComplementares],
          exibirPortalCliente: item.enviarAoPortal || obrigacao.exibirPortalCliente === true,
          historico: [
            ...historicoAtual,
            {
              texto: `Complemento anexado via Robô de Guias (${nomesResumo})${valorFormatadoLog} · ${destinoTexto}`,
              data: agora,
              autor: autorNome,
            },
          ],
          updatedAt: serverTimestamp(),
        };
      } else if (jaEnviada && item.modoReenvio === 'substituicao') {
        const historicoGuiasAtual = Array.isArray(obrigacao.historicoGuias)
          ? obrigacao.historicoGuias
          : [];
        const entradaAnterior = {
          url: obrigacao.linkDocumento || '',
          path: obrigacao.linkDocumento || '',
          valor: obrigacao.valorApurado || 0,
          vencimento: obrigacao.dataVencimento || '',
          dataUpload: obrigacao.concluidoEm || agora,
          autor: obrigacao.concluidoPor || autorNome,
        };

        payload = {
          status: 'concluido',
          concluidoEm: agora,
          concluidoPor: autorNome,
          responsavelNome,
          idProtocolo,
          linkDocumento: anexoPrincipal.url,
          anexos: anexosEnviados,
          tipoDocumento: item.tipoDocumento,
          exibirPortalCliente: item.enviarAoPortal,
          tipoEnvioPortal: 'correcao',
          foiReemitida: true,
          lidoEm: '',
          historicoGuias: [...historicoGuiasAtual, entradaAnterior],
          historico: [
            ...historicoAtual,
            {
              texto: `Substituição via Robô de Guias (${nomesResumo})${valorFormatadoLog} · ${destinoTexto} · Novo protocolo ${idProtocolo}`,
              data: agora,
              autor: autorNome,
            },
          ],
          updatedAt: serverTimestamp(),
        };
        if (valorNumerico !== undefined) payload.valorApurado = valorNumerico;
        if (item.competencia.trim()) payload.competencia = item.competencia.trim();
        if (vencimentoExtraido) payload.dataVencimento = vencimentoExtraido;
      } else {
        payload = {
          status: 'concluido',
          concluidoEm: agora,
          concluidoPor: autorNome,
          responsavelNome,
          idProtocolo,
          linkDocumento: anexoPrincipal.url,
          anexos: anexosEnviados,
          tipoDocumento: item.tipoDocumento,
          exibirPortalCliente: item.enviarAoPortal,
          tipoEnvioPortal: 'original',
          semMovimento: false,
          historico: [
            ...historicoAtual,
            {
              texto: `Anexado via Robô de Guias (${nomesResumo})${valorFormatadoLog} · ${destinoTexto} · Protocolo ${idProtocolo}`,
              data: agora,
              autor: autorNome,
            },
          ],
          updatedAt: serverTimestamp(),
        };
        if (valorNumerico !== undefined) payload.valorApurado = valorNumerico;
        if (item.competencia.trim()) payload.competencia = item.competencia.trim();
        if (vencimentoExtraido && !obrigacao.dataVencimento) payload.dataVencimento = vencimentoExtraido;
      }

      await updateDoc(doc(db, 'obrigacoes', obrigacao.id), payload);

      const clienteObj = clientesPorId.get(item.clienteId);
      if (item.clienteId && obrigacao.userId) {
        void processarArquivosParaIndicadores({
          userId: obrigacao.userId,
          clienteId: item.clienteId,
          files: ordenados.map(a => a.file),
          competenciaFallback: item.competencia || obrigacao.mesCompetencia || obrigacao.competencia,
          regimeTributario: clienteObj?.regime_tributario || undefined,
          cnpjEmpresa: clienteObj?.cnpj || clienteObj?.cpf || undefined,
        });
      }
      const valorParaWhatsApp = valorNumerico ?? obrigacao.valorApurado ?? 0;
      const gerarWhatsApp = obrigacaoTemValorAPagar({
        exibirPortalCliente: item.enviarAoPortal,
        semMovimento: false,
        valorTotal: valorParaWhatsApp,
        tipoDocumento: item.tipoDocumento,
      });

      const whatsAppDados: DadosMensagemWhatsAppObrigacao | undefined = gerarWhatsApp
        ? {
            clienteNome: obterNomeCurtoCliente(clienteObj, obrigacao.titulo),
            clienteTelefone: clienteObj?.telefone,
            tituloObrigacao: obrigacao.titulo,
            competencia: item.competencia || obrigacao.mesCompetencia || obrigacao.competencia,
            dataVencimento: vencimentoExtraido || obrigacao.dataVencimento,
            valorTotal: valorParaWhatsApp,
            anexos: anexosFinaisParaMensagem,
            nomeEscritorio,
            ehAtualizacao: jaEnviada && item.modoReenvio === 'substituicao',
          }
        : undefined;

      const acaoTexto = jaEnviada
        ? (item.modoReenvio === 'complemento'
          ? 'Complemento registrado'
          : item.modoReenvio === 'anexar_extras'
            ? 'Anexos adicionados'
            : 'Substituição concluída')
        : `Protocolo ${idProtocolo}`;

      atualizarItem(item.id, {
        statusEnvio: 'enviado',
        progressoUpload: 100,
        protocoloGerado: idProtocolo,
        selecionado: false,
        confianca: 'pronto',
        whatsAppDados,
        motivo: `${acaoTexto} · ${anexosEnviados.length} arquivo(s) · ${item.enviarAoPortal ? 'enviado ao Portal do Cliente.' : 'salvo somente no sistema.'}`,
      });
      return true;
    } catch (err: any) {
      console.error('Erro ao enviar item via Robô de Guias:', err);
      atualizarItem(item.id, {
        statusEnvio: 'erro',
        erroEnvio: err?.message || 'Falha ao enviar o arquivo.',
      });
      return false;
    }
  };

  const handleEnviarSelecionados = async () => {
    const elegiveis = itens.filter(item => item.selecionado && itemEstaProntoParaEnvio(item));
    if (elegiveis.length === 0) {
      toast.error('Selecione ao menos um pacote pronto (com empresa, obrigação e ação definidos).');
      return;
    }

    setEnviandoLote(true);
    let sucesso = 0;
    let falhas = 0;

    for (const item of elegiveis) {
      const ok = await enviarItem(item);
      if (ok) sucesso += 1;
      else falhas += 1;
    }

    setEnviandoLote(false);
    if (sucesso > 0 && falhas === 0) {
      toast.success(`${sucesso} obrigação(ões) validada(s) e concluída(s) com sucesso!`);
    } else if (sucesso > 0) {
      toast(`${sucesso} enviada(s) e ${falhas} com erro. Verifique os itens em vermelho.`);
    } else {
      toast.error('Não foi possível enviar os pacotes selecionados.');
    }
  };

  const resumo = useMemo(() => {
    const enviados = itens.filter(i => i.statusEnvio === 'enviado').length;
    const prontos = itens.filter(
      i => itemEstaProntoParaEnvio(i) && i.confianca === 'pronto',
    ).length;
    const pendentes = itens.filter(
      i => i.statusEnvio !== 'enviado' && !(itemEstaProntoParaEnvio(i) && i.confianca === 'pronto'),
    ).length;
    const selecionadosProntos = itens.filter(
      i => i.selecionado && itemEstaProntoParaEnvio(i),
    ).length;
    const totalArquivos = itens.reduce((acc, i) => acc + i.arquivos.length, 0);
    const prontosWhatsApp = itens.filter(i => i.statusEnvio === 'enviado' && Boolean(i.whatsAppDados));
    return { total: itens.length, totalArquivos, prontos, pendentes, enviados, selecionadosProntos, prontosWhatsApp };
  }, [itens, itemEstaProntoParaEnvio]);

  const itensVisiveis = useMemo(() => {
    return itens.filter(item => {
      if (filtroFila === 'enviados') return item.statusEnvio === 'enviado';
      if (filtroFila === 'prontos') {
        return itemEstaProntoParaEnvio(item) && item.confianca === 'pronto';
      }
      if (filtroFila === 'pendentes') {
        return item.statusEnvio !== 'enviado' && !(itemEstaProntoParaEnvio(item) && item.confianca === 'pronto');
      }
      return true;
    });
  }, [itens, filtroFila, itemEstaProntoParaEnvio]);

  const contagemObrigacaoNaFila = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of itens) {
      if (item.obrigacaoId && item.statusEnvio !== 'enviado') {
        map.set(item.obrigacaoId, (map.get(item.obrigacaoId) || 0) + 1);
      }
    }
    return map;
  }, [itens]);

  const marcarTodosProntos = () => {
    setItens(prev =>
      prev.map(item => (itemEstaProntoParaEnvio(item) ? { ...item, selecionado: true } : item)),
    );
  };

  const definirDestinoEmLote = (enviarAoPortal: boolean) => {
    setItens(prev =>
      prev.map(item =>
        item.statusEnvio !== 'enviado' ? { ...item, enviarAoPortal } : item,
      ),
    );
    toast.success(
      enviarAoPortal
        ? 'Todos os itens pendentes marcados para enviar ao Portal do Cliente.'
        : 'Todos os itens pendentes marcados para salvar somente no sistema.',
    );
  };

  return (
    <div className="space-y-6">
      {/* Zona de Drop / Upload em Lote */}
      <div
        onDragOver={e => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative flex flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-[#0B57D0] bg-[#D3E3FD]'
            : 'border-[#C4C7C5] bg-[var(--m3-surface-lowest)] hover:border-[#0B57D0]/60 hover:bg-[var(--m3-surface-low)]/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,image/png,image/jpeg,image/jpg"
          className="hidden"
          onChange={e => {
            if (e.target.files?.length) {
              void processarArquivos(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div
          className={`mb-3 rounded-2xl p-3.5 transition-colors ${
            isDragging
              ? 'bg-white/80 text-[#0B57D0]'
              : 'bg-[var(--m3-primary-container)]/70 text-[var(--m3-primary)]'
          }`}
        >
          {lendoArquivos ? <Loader2 className="h-7 w-7 animate-spin" /> : <UploadCloud className="h-7 w-7" />}
        </div>

        <h3 className="text-base font-semibold text-[var(--m3-on-surface)]">
          {lendoArquivos
            ? `Lendo arquivos (${lendoArquivos.atual} de ${lendoArquivos.total})...`
            : 'Solte aqui todas as guias, recibos, declarações, resumos e extratos'}
        </h3>
        <p className="mt-1 max-w-2xl text-xs text-[var(--m3-on-surface-variant)]">
          Arquivos da mesma obrigação e competência (como DAS + Declaração + Recibo do Simples ou Recibos + Resumo + Extrato da Folha) são <strong>agrupados automaticamente em um único envio</strong>.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-[var(--m3-on-surface-variant)]">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-surface-low)] px-3 py-1">
            <Sparkles size={12} className="text-[var(--m3-primary)]" /> Simples (DAS + Declaração + Recibo) · Folha (Recibos + Resumo + Extrato) · DARF · FGTS · Certidões
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-success-container)] text-[var(--m3-success)] px-3 py-1 font-semibold">
            Agrupamento automático + WhatsApp pronto
          </span>
        </div>
      </div>

      {/* Resumo e Ações em Lote — Google Material 3 */}
      {itens.length > 0 && (
        <>
          <div className="m3-kpi-strip">
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
              {[
                { id: 'todos', label: `Pacotes (${resumo.totalArquivos} arq.)`, valor: resumo.total, cor: 'text-[var(--m3-on-surface)]' },
                { id: 'prontos', label: 'Prontos para enviar', valor: resumo.prontos, cor: 'text-[var(--m3-success)]' },
                { id: 'pendentes', label: 'Pendentes / Revisar', valor: resumo.pendentes, cor: 'text-[var(--m3-warning)]' },
                { id: 'enviados', label: 'Concluídos', valor: resumo.enviados, cor: 'text-[var(--m3-primary)]' },
              ].map(card => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setFiltroFila(card.id as any)}
                  className={`p-5 text-left transition-colors ${
                    filtroFila === card.id
                      ? 'bg-[var(--m3-primary-container)]/40'
                      : 'hover:bg-[var(--m3-surface-low)]/60'
                  }`}
                >
                  <p className="text-xs font-medium text-slate-500">{card.label}</p>
                  <p className={`mt-1.5 text-[24px] font-bold tabular-nums ${card.cor}`}>{card.valor}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Barra rápida de avisos WhatsApp para guias a pagar recém-enviadas */}
          {resumo.prontosWhatsApp.length > 0 && (
            <div className="rounded-2xl bg-[#E6F4EA] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#137333]">
                  <MessageCircle size={18} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#137333]">
                    {resumo.prontosWhatsApp.length === 1
                      ? '1 obrigação com valor a pagar pronta para avisar no WhatsApp'
                      : `${resumo.prontosWhatsApp.length} obrigações com valor a pagar prontas para avisar no WhatsApp`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#137333]/85">
                    Clique no botão verde de cada obrigação concluída abaixo para enviar o resumo pronto ao cliente.
                  </p>
                </div>
              </div>
              {resumo.prontosWhatsApp.length === 1 && resumo.prontosWhatsApp[0].whatsAppDados && (
                <button
                  type="button"
                  onClick={() => setWhatsAppModalDados(resumo.prontosWhatsApp[0].whatsAppDados!)}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#188038] px-4 text-xs font-semibold text-white hover:bg-[#137333] transition-colors"
                >
                  <MessageCircle size={14} />
                  Enviar no WhatsApp
                </button>
              )}
            </div>
          )}

          <div className="m3-card flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={marcarTodosProntos}
                className="m3-pill"
              >
                Selecionar prontos
              </button>
              <button
                type="button"
                onClick={() => definirDestinoEmLote(true)}
                className="m3-btn-outlined !py-1.5 !px-3.5 !text-xs"
              >
                <Globe size={13} /> Todos → Portal
              </button>
              <button
                type="button"
                onClick={() => definirDestinoEmLote(false)}
                className="m3-btn-outlined !py-1.5 !px-3.5 !text-xs"
              >
                <Lock size={13} /> Todos → Só sistema
              </button>
              {resumo.enviados > 0 && (
                <button
                  type="button"
                  onClick={() => setItens(prev => prev.filter(item => item.statusEnvio !== 'enviado'))}
                  className="m3-btn-outlined !py-1.5 !px-3.5 !text-xs hover:!text-[var(--m3-error)]"
                >
                  Limpar concluídos
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={enviandoLote || resumo.selecionadosProntos === 0}
              onClick={() => void handleEnviarSelecionados()}
              className="m3-btn-filled disabled:cursor-not-allowed disabled:opacity-50"
            >
              {enviandoLote ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              Validar e Enviar ({resumo.selecionadosProntos})
            </button>
          </div>

          {/* Lista de Validação (Pacotes por Obrigação) */}
          <div className="space-y-3">
            {itensVisiveis.map(item => {
              const principal = obterArquivoPrincipal(item);
              const obrigacoesCliente = item.clienteId
                ? obrigacoes.filter(o => o.clienteId === item.clienteId)
                : [];
              const abertasCliente = obrigacoesCliente
                .filter(o => !obrigacaoJaFoiEnviada(o))
                .sort((a, b) => (a.dataVencimento || '').localeCompare(b.dataVencimento || ''));
              const jaEnviadasCliente = obrigacoesCliente
                .filter(o => obrigacaoJaFoiEnviada(o))
                .sort((a, b) => (b.dataVencimento || '').localeCompare(a.dataVencimento || ''))
                .slice(0, 30);

              const obrigacaoSelecionada = item.obrigacaoId ? obrigacoesPorId.get(item.obrigacaoId) : undefined;
              const jaEnviada = Boolean(obrigacaoSelecionada && obrigacaoJaFoiEnviada(obrigacaoSelecionada));
              const precisaDecisaoReenvio = jaEnviada && item.statusEnvio !== 'enviado' && !item.modoReenvio;
              const duplicadaNaFila = Boolean(
                item.obrigacaoId &&
                item.statusEnvio !== 'enviado' &&
                (contagemObrigacaoNaFila.get(item.obrigacaoId) || 0) > 1,
              );

              const enviado = item.statusEnvio === 'enviado';
              const enviando = item.statusEnvio === 'enviando';
              const podeEnviar = itemEstaProntoParaEnvio(item);
              const tamanhoTotal = item.arquivos.reduce((acc, a) => acc + a.file.size, 0);

              const badgeStatus = enviado
                ? { cls: 'bg-blue-50 text-blue-700 border-blue-200', label: 'Enviado' }
                : item.statusEnvio === 'erro'
                  ? { cls: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Erro no envio' }
                  : precisaDecisaoReenvio
                    ? { cls: 'bg-amber-100 text-amber-800 border-amber-300', label: 'Já enviada · Escolha ação' }
                    : podeEnviar && item.confianca === 'pronto'
                      ? {
                          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                          label: item.modoReenvio === 'substituicao'
                            ? 'Pronto (Substituição)'
                            : item.modoReenvio === 'complemento'
                              ? 'Pronto (Complemento)'
                              : item.modoReenvio === 'anexar_extras'
                                ? 'Pronto (Anexar junto)'
                                : 'Pronto',
                        }
                      : { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Pendente / Revisar' };

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all ${
                    enviado
                      ? 'border-blue-200 bg-blue-50/15'
                      : item.statusEnvio === 'erro'
                        ? 'border-rose-300'
                        : precisaDecisaoReenvio
                          ? 'border-amber-400 ring-2 ring-amber-50'
                          : item.selecionado
                            ? 'border-blue-300 ring-2 ring-blue-50'
                            : 'border-[#eef2f6]'
                  }`}
                >
                  {/* Cabeçalho do pacote */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={item.selecionado && podeEnviar}
                        disabled={!podeEnviar}
                        onChange={e => atualizarItem(item.id, { selecionado: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 accent-blue-600 cursor-pointer disabled:cursor-not-allowed"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.arquivos.length > 1 ? (
                            <Layers size={15} className="shrink-0 text-[var(--m3-primary)]" />
                          ) : (
                            <FileText size={15} className="shrink-0 text-[var(--m3-primary)]" />
                          )}
                          <span className="truncate text-sm font-bold text-slate-800 max-w-md" title={principal.file.name}>
                            {obrigacaoSelecionada?.titulo || principal.extracao.categoriaDetectada || principal.file.name}
                          </span>
                          {item.arquivos.length > 1 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-primary-container)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--m3-on-primary-container)] tabular-nums">
                              <Paperclip size={10} /> {item.arquivos.length} arquivos agrupados
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 tabular-nums">{formatBytes(tamanhoTotal)}</span>
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeStatus.cls}`}>
                            {badgeStatus.label}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {item.erroEnvio ? (
                            <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                              <AlertCircle size={12} /> {item.erroEnvio}
                            </span>
                          ) : (
                            item.motivo
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!enviado && !enviando && (
                        <label
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)] cursor-pointer transition-all"
                          title="Adicionar outro arquivo nesta mesma obrigação"
                        >
                          <Plus size={13} /> Arquivo
                          <input
                            type="file"
                            multiple
                            accept="application/pdf,image/png,image/jpeg,image/jpg"
                            className="hidden"
                            onChange={e => {
                              if (e.target.files?.length) {
                                void adicionarArquivosNoPacote(item.id, e.target.files);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                      )}

                      {!enviado && (
                        <button
                          type="button"
                          disabled={!podeEnviar}
                          onClick={() => void enviarItem(item)}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-primary)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--m3-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40 transition-all"
                        >
                          {enviando ? (
                            <>
                              <Loader2 size={13} className="animate-spin" /> {item.progressoUpload}%
                            </>
                          ) : (
                            <>
                              <Send size={13} /> Enviar {item.arquivos.length > 1 ? `(${item.arquivos.length})` : ''}
                            </>
                          )}
                        </button>
                      )}

                      {enviado && item.whatsAppDados && (
                        <>
                          <button
                            type="button"
                            onClick={() => setWhatsAppModalDados(item.whatsAppDados!)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#188038] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#137333] transition-colors"
                          >
                            <MessageCircle size={13} /> Avisar no WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() => void copiarMensagemWhatsApp(item.id, item.whatsAppDados!)}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-surface-low)] px-3 py-1.5 text-xs font-semibold text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)] transition-colors"
                            title="Copiar mensagem pronta"
                          >
                            {copiadoId === item.id ? <Check size={12} className="text-[#188038]" /> : <Copy size={12} />}
                            {copiadoId === item.id ? 'Copiada' : 'Copiar'}
                          </button>
                        </>
                      )}

                      {enviado && item.protocoloGerado && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={13} /> {item.protocoloGerado}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={enviando}
                        onClick={() => removerItem(item.id)}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-all disabled:opacity-40"
                        title="Remover pacote da fila"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Lista de arquivos dentro deste pacote */}
                  <div className="mt-3 rounded-xl bg-[var(--m3-surface)] p-2.5 space-y-1.5">
                    {item.arquivos.map(arq => (
                      <div
                        key={arq.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {arq.principal ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-primary-container)] px-2 py-0.5 text-[10px] font-bold text-[var(--m3-on-primary-container)] shrink-0"
                              title="Arquivo principal da obrigação"
                            >
                              <Star size={10} className="fill-current" /> Principal
                            </span>
                          ) : (
                            !enviado && !enviando && (
                              <button
                                type="button"
                                onClick={() => definirArquivoPrincipal(item.id, arq.id)}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-surface-low)] px-2 py-0.5 text-[10px] font-medium text-[#5F6368] hover:bg-[var(--m3-primary-container)]/60 hover:text-[var(--m3-primary)] shrink-0 transition-colors"
                                title="Definir como arquivo principal"
                              >
                                Anexo
                              </button>
                            )
                          )}

                          <select
                            value={
                              (ROTULOS_ANEXO_PADRAO as readonly string[]).includes(arq.rotulo)
                                ? arq.rotulo
                                : 'Documento'
                            }
                            disabled={enviado || enviando}
                            onChange={e => atualizarRotuloArquivo(item.id, arq.id, e.target.value)}
                            className="rounded-full bg-[var(--m3-surface-low)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-on-surface)] outline-none shrink-0"
                            title="Tipo/rótulo exibido ao cliente"
                          >
                            {ROTULOS_ANEXO_PADRAO.map(r => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>

                          <span className="truncate font-medium text-slate-700" title={arq.file.name}>
                            {arq.file.name}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                            {formatBytes(arq.file.size)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => abrirPreviewArquivo(arq.file)}
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-primary)] transition-colors"
                          >
                            <Eye size={12} /> Ver
                          </button>
                          {item.arquivos.length > 1 && !enviado && !enviando && (
                            <button
                              type="button"
                              onClick={() => desagruparArquivo(item.id, arq.id)}
                              className="rounded-full px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-amber-50 hover:text-amber-700 transition-colors"
                              title="Separar em outra obrigação"
                            >
                              Separar
                            </button>
                          )}
                          {!enviado && !enviando && (
                            <button
                              type="button"
                              onClick={() => removerArquivoDoPacote(item.id, arq.id)}
                              className="rounded-full p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                              title="Remover este arquivo"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Alerta de obrigação já enviada anteriormente */}
                  {jaEnviada && !enviado && obrigacaoSelecionada && (
                    <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                        <div className="text-xs">
                          <p className="font-bold text-amber-900">
                            Esta obrigação já foi enviada anteriormente no sistema.
                          </p>
                          <p className="text-[11px] text-amber-800/85 mt-0.5">
                            {obrigacaoSelecionada.idProtocolo ? `Protocolo anterior: ${obrigacaoSelecionada.idProtocolo}` : 'Já possui arquivo/conclusão registrada'}
                            {obrigacaoSelecionada.concluidoEm ? ` · Enviada em ${formatDateBr(obrigacaoSelecionada.concluidoEm.slice(0, 10))}` : ''}
                            {typeof obrigacaoSelecionada.valorApurado === 'number' && obrigacaoSelecionada.valorApurado > 0
                              ? ` · Valor anterior: ${formatarMoedaCompleta(obrigacaoSelecionada.valorApurado)}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={enviando}
                          onClick={() => handleEscolherModoReenvio(item.id, 'anexar_extras')}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-all ${
                            item.modoReenvio === 'anexar_extras'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                          }`}
                        >
                          <Paperclip size={12} /> Anexar junto
                        </button>
                        <button
                          type="button"
                          disabled={enviando}
                          onClick={() => handleEscolherModoReenvio(item.id, 'substituicao')}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-all ${
                            item.modoReenvio === 'substituicao'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                              : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          <RefreshCw size={12} /> Substituir
                        </button>
                        <button
                          type="button"
                          disabled={enviando}
                          onClick={() => handleEscolherModoReenvio(item.id, 'complemento')}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-all ${
                            item.modoReenvio === 'complemento'
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-white text-blue-900 border-blue-200 hover:bg-blue-50'
                          }`}
                        >
                          <FilePlus2 size={12} /> Complemento
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Sugestão de mesclagem se o usuário selecionou manualmente a mesma obrigação em 2 cards */}
                  {duplicadaNaFila && !jaEnviada && !enviado && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-[11px] font-medium text-blue-800">
                      <span className="inline-flex items-center gap-2">
                        <Layers size={14} className="shrink-0 text-blue-600" />
                        Há outro card nesta fila apontando para a mesma obrigação.
                      </span>
                      <button
                        type="button"
                        onClick={() => mesclarItensDaMesmaObrigacao(item.obrigacaoId)}
                        className="rounded-full bg-[var(--m3-primary)] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[var(--m3-primary-hover)] transition-colors"
                      >
                        Agrupar no mesmo pacote
                      </button>
                    </div>
                  )}

                  {/* Campos editáveis da obrigação */}
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-3">
                    {/* Empresa */}
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">Empresa (Cliente) *</label>
                      <select
                        value={item.clienteId}
                        disabled={enviado || enviando}
                        onChange={e => handleSelecionarCliente(item.id, e.target.value)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-xs font-semibold outline-none transition-all bg-white ${
                          !item.clienteId ? 'border-amber-300 bg-amber-50/40 text-slate-700' : 'border-slate-200 text-slate-700 focus:border-blue-500'
                        }`}
                      >
                        <option value="">Selecionar empresa...</option>
                        {clientesOrdenados.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.nome_empresa}{c.cnpj ? ` (${c.cnpj})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Obrigação */}
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">Obrigação *</label>
                      <select
                        value={item.obrigacaoId}
                        disabled={enviado || enviando || !item.clienteId}
                        onChange={e => handleSelecionarObrigacao(item.id, e.target.value)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-xs font-semibold outline-none transition-all bg-white ${
                          item.clienteId && !item.obrigacaoId
                            ? 'border-amber-300 bg-amber-50/40 text-slate-700'
                            : 'border-slate-200 text-slate-700 focus:border-blue-500'
                        }`}
                      >
                        <option value="">
                          {item.clienteId ? 'Selecionar obrigação...' : 'Escolha a empresa primeiro'}
                        </option>
                        {abertasCliente.length > 0 && (
                          <optgroup label="Em aberto">
                            {abertasCliente.map(o => (
                              <option key={o.id} value={o.id}>
                                {o.titulo} · {isoCompetenciaParaBr(o.mesCompetencia || o.competencia) || '--'} · Venc. {formatDateBr(o.dataVencimento)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {jaEnviadasCliente.length > 0 && (
                          <optgroup label="Já enviadas (anexar, substituir ou complementar)">
                            {jaEnviadasCliente.map(o => (
                              <option key={o.id} value={o.id}>
                                [Já enviada] {o.titulo} · {isoCompetenciaParaBr(o.mesCompetencia || o.competencia) || '--'}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>

                    {/* Tipo */}
                    <div className="md:col-span-1">
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">Tipo</label>
                      <select
                        value={item.tipoDocumento}
                        disabled={enviado || enviando}
                        onChange={e => atualizarItem(item.id, { tipoDocumento: e.target.value as TipoDocumentoRobo })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                      >
                        <option value="guia">Guia</option>
                        <option value="declaracao">Declaração</option>
                        <option value="recibo">Recibo</option>
                        <option value="folha">Folha</option>
                        <option value="outros">Certidão/Outros</option>
                      </select>
                    </div>

                    {/* Competência */}
                    <div className="md:col-span-1">
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">Comp.</label>
                      <input
                        type="text"
                        value={item.competencia}
                        disabled={enviado || enviando}
                        placeholder="MM/AAAA"
                        onChange={e => atualizarItem(item.id, { competencia: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 tabular-nums"
                      />
                    </div>

                    {/* Valor em Reais (R$) */}
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">Valor (R$)</label>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-2.5 text-xs font-bold text-slate-400">
                          R$
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.valorTexto}
                          disabled={enviado || enviando}
                          placeholder="0,00"
                          onChange={e => atualizarItem(item.id, { valorTexto: e.target.value })}
                          onBlur={e => atualizarItem(item.id, { valorTexto: normalizarValorAoSair(e.target.value) })}
                          className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 tabular-nums"
                        />
                      </div>
                    </div>

                    {/* Destino: Portal do Cliente vs Só Sistema */}
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">Destino</label>
                      <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                        <button
                          type="button"
                          disabled={enviado || enviando}
                          onClick={() => atualizarItem(item.id, { enviarAoPortal: true })}
                          className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[10px] font-bold transition-all ${
                            item.enviarAoPortal
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                          title="Enviar pacote para o Portal do Cliente"
                        >
                          <Globe size={11} /> Cliente
                        </button>
                        <button
                          type="button"
                          disabled={enviado || enviando}
                          onClick={() => atualizarItem(item.id, { enviarAoPortal: false })}
                          className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[10px] font-bold transition-all ${
                            !item.enviarAoPortal
                              ? 'bg-slate-800 text-white shadow-sm'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                          title="Salvar somente no sistema interno (não exibir no Portal do Cliente)"
                        >
                          <Lock size={11} /> Sistema
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {whatsAppModalDados && (
        <WhatsAppResumoModal
          dados={whatsAppModalDados}
          onClose={() => setWhatsAppModalDados(null)}
        />
      )}
    </div>
  );
}
