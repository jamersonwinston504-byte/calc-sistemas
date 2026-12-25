import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Globe,
  Loader2,
  Lock,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, storage } from '../services/firebase';
import type { Cliente, Funcionario, Obrigacao } from '../types';
import { formatBytes } from '../utils/pdfToolsHelper';
import {
  analisarTextoDocumentoContabil,
  extrairTextoPdfLocal,
  vincularDocumentoNaCarteira,
  type DocumentoExtraidoRobo,
  type StatusConfiancaRobo,
  type TipoDocumentoRobo,
} from '../services/roboObrigacoesParser';

interface RoboObrigacoesViewProps {
  obrigacoes: Obrigacao[];
  clientes: Cliente[];
  funcionarios: Funcionario[];
  currentUser: FirebaseUser | null;
  userData?: any;
}

type StatusEnvioItem = 'aguardando' | 'enviando' | 'enviado' | 'erro';

interface ItemFilaRobo {
  id: string;
  file: File;
  extracao: DocumentoExtraidoRobo;
  clienteId: string;
  obrigacaoId: string;
  tipoDocumento: TipoDocumentoRobo;
  competencia: string; // MM/YYYY para exibição e gravação
  valorTexto: string; // ex: "1250,00" ou ""
  enviarAoPortal: boolean;
  confianca: StatusConfiancaRobo;
  motivo: string;
  selecionado: boolean;
  statusEnvio: StatusEnvioItem;
  progressoUpload: number;
  protocoloGerado?: string;
  erroEnvio?: string;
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

function numeroParaValorTexto(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '';
  return valor.toFixed(2).replace('.', ',');
}

function valorTextoParaNumero(texto: string): number | undefined {
  const limpo = texto.trim().replace(/[R$\s]/g, '');
  if (!limpo) return undefined;
  const normalizado = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : limpo;
  const num = Number(normalizado);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function sanitizarNomeArquivo(nome: string): string {
  return nome.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140) || 'documento.pdf';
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const clientesOrdenados = useMemo(
    () => [...clientes].sort((a, b) => a.nome_empresa.localeCompare(b.nome_empresa)),
    [clientes],
  );

  const processarArquivos = useCallback(
    async (fileList: FileList | File[]) => {
      const arquivos = Array.from(fileList).filter(file => {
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

      if (arquivos.length === 0) {
        toast.error('Envie arquivos em PDF, PNG ou JPG.');
        return;
      }

      setLendoArquivos({ atual: 0, total: arquivos.length });
      const novosItens: ItemFilaRobo[] = [];

      for (let i = 0; i < arquivos.length; i += 1) {
        const file = arquivos[i];
        setLendoArquivos({ atual: i + 1, total: arquivos.length });

        let texto = '';
        try {
          texto = await extrairTextoPdfLocal(file, 5);
        } catch (err) {
          console.warn(`Não foi possível extrair texto de ${file.name}:`, err);
        }

        const extracao = analisarTextoDocumentoContabil(texto, file.name);
        const vinculo = vincularDocumentoNaCarteira(extracao, texto, file.name, clientes, obrigacoes);
        const obrigacaoVinculada = vinculo.obrigacaoId
          ? obrigacoes.find(o => o.id === vinculo.obrigacaoId)
          : undefined;

        const competenciaInicial =
          isoCompetenciaParaBr(extracao.competencia) ||
          isoCompetenciaParaBr(obrigacaoVinculada?.mesCompetencia || obrigacaoVinculada?.competencia);

        const enviarAoPortalInicial = obrigacaoVinculada
          ? obrigacaoVinculada.exibirPortalCliente !== false
          : true;

        novosItens.push({
          id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`,
          file,
          extracao,
          clienteId: vinculo.clienteId,
          obrigacaoId: vinculo.obrigacaoId,
          tipoDocumento: extracao.tipoDocumento,
          competencia: competenciaInicial,
          valorTexto: numeroParaValorTexto(extracao.valor),
          enviarAoPortal: enviarAoPortalInicial,
          confianca: vinculo.confianca,
          motivo: vinculo.motivo,
          selecionado: vinculo.confianca === 'pronto',
          statusEnvio: 'aguardando',
          progressoUpload: 0,
        });
      }

      setItens(prev => [...novosItens, ...prev]);
      setLendoArquivos(null);

      const prontos = novosItens.filter(item => item.confianca === 'pronto').length;
      const pendentes = novosItens.length - prontos;
      toast.success(
        `${novosItens.length} arquivo(s) lido(s): ${prontos} pronto(s) e ${pendentes} para revisar/completar.`,
      );
    },
    [clientes, obrigacoes],
  );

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

  const handleSelecionarCliente = (itemId: string, novoClienteId: string) => {
    atualizarItem(itemId, {
      clienteId: novoClienteId,
      obrigacaoId: '',
      selecionado: false,
      confianca: novoClienteId ? 'revisar' : 'pendente',
      motivo: novoClienteId
        ? 'Empresa selecionada manualmente. Escolha agora a obrigação correspondente.'
        : 'Selecione a empresa e a obrigação.',
    });
  };

  const handleSelecionarObrigacao = (itemId: string, novaObrigacaoId: string) => {
    const obrig = obrigacoes.find(o => o.id === novaObrigacaoId);
    setItens(prev =>
      prev.map(item => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          obrigacaoId: novaObrigacaoId,
          competencia:
            item.competencia ||
            isoCompetenciaParaBr(obrig?.mesCompetencia || obrig?.competencia),
          enviarAoPortal: obrig ? obrig.exibirPortalCliente !== false : item.enviarAoPortal,
          confianca: novaObrigacaoId && item.clienteId ? 'pronto' : 'revisar',
          selecionado: Boolean(novaObrigacaoId && item.clienteId),
          motivo: novaObrigacaoId
            ? 'Pronto para validar e enviar.'
            : 'Selecione a obrigação correspondente.',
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

  const enviarItem = async (item: ItemFilaRobo): Promise<boolean> => {
    if (!currentUser) {
      toast.error('Usuário não autenticado.');
      return false;
    }
    if (!item.clienteId || !item.obrigacaoId) {
      toast.error(`Selecione a empresa e a obrigação para "${item.file.name}".`);
      return false;
    }

    const obrigacao = obrigacoes.find(o => o.id === item.obrigacaoId);
    if (!obrigacao) {
      atualizarItem(item.id, { statusEnvio: 'erro', erroEnvio: 'Obrigação não encontrada.' });
      return false;
    }

    atualizarItem(item.id, { statusEnvio: 'enviando', progressoUpload: 5, erroEnvio: undefined });

    try {
      const safeName = sanitizarNomeArquivo(item.file.name);
      const storagePath = `documentos/${currentUser.uid}/obrigacoes/${obrigacao.id}/${Date.now()}_${safeName}`;
      const fileRef = ref(storage, storagePath);
      const uploadTask = uploadBytesResumable(fileRef, item.file);

      await new Promise<void>((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          snap => {
            const pct = snap.totalBytes > 0
              ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100)
              : 50;
            atualizarItem(item.id, { progressoUpload: pct });
          },
          reject,
          () => resolve(),
        );
      });

      const downloadUrl = await getDownloadURL(fileRef);
      const agora = new Date().toISOString();
      const idProtocolo = `PROT-ROBO-${Date.now()}-${obrigacao.id.substring(0, 4).toUpperCase()}`;
      const responsavel = funcionarios.find(f => f.id === obrigacao.responsavelId);
      const responsavelNome = responsavel ? responsavel.nome : (userData?.nome || 'Equipe Calc');
      const autorNome = userData?.nome || currentUser.displayName || currentUser.email || 'Equipe Calc';
      const valorNumerico = valorTextoParaNumero(item.valorTexto);

      const historicoAtual = Array.isArray(obrigacao.historico) ? obrigacao.historico : [];
      const destinoTexto = item.enviarAoPortal ? 'publicado no Portal do Cliente' : 'salvo somente no sistema';

      const payload: Record<string, unknown> = {
        status: 'concluido',
        concluidoEm: agora,
        concluidoPor: autorNome,
        responsavelNome,
        idProtocolo,
        linkDocumento: downloadUrl,
        tipoDocumento: item.tipoDocumento,
        exibirPortalCliente: item.enviarAoPortal,
        semMovimento: false,
        historico: [
          ...historicoAtual,
          {
            texto: `Anexado via Robô de Guias (${item.file.name}) · ${destinoTexto} · Protocolo ${idProtocolo}`,
            data: agora,
            autor: autorNome,
          },
        ],
        updatedAt: serverTimestamp(),
      };

      if (valorNumerico !== undefined) payload.valorApurado = valorNumerico;
      if (item.competencia.trim()) payload.competencia = item.competencia.trim();

      await updateDoc(doc(db, 'obrigacoes', obrigacao.id), payload);

      atualizarItem(item.id, {
        statusEnvio: 'enviado',
        progressoUpload: 100,
        protocoloGerado: idProtocolo,
        selecionado: false,
        confianca: 'pronto',
        motivo: item.enviarAoPortal
          ? `Protocolo ${idProtocolo} enviado ao Portal do Cliente.`
          : `Protocolo ${idProtocolo} concluído somente no sistema.`,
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
    const elegiveis = itens.filter(
      item =>
        item.selecionado &&
        item.statusEnvio !== 'enviado' &&
        Boolean(item.clienteId && item.obrigacaoId),
    );
    if (elegiveis.length === 0) {
      toast.error('Selecione ao menos um arquivo com empresa e obrigação definidas.');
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
      toast.error('Não foi possível enviar os arquivos selecionados.');
    }
  };

  const resumo = useMemo(() => {
    const enviados = itens.filter(i => i.statusEnvio === 'enviado').length;
    const prontos = itens.filter(
      i => i.statusEnvio !== 'enviado' && Boolean(i.clienteId && i.obrigacaoId) && i.confianca === 'pronto',
    ).length;
    const pendentes = itens.filter(
      i => i.statusEnvio !== 'enviado' && !(Boolean(i.clienteId && i.obrigacaoId) && i.confianca === 'pronto'),
    ).length;
    const selecionadosProntos = itens.filter(
      i => i.selecionado && i.statusEnvio !== 'enviado' && Boolean(i.clienteId && i.obrigacaoId),
    ).length;
    return { total: itens.length, prontos, pendentes, enviados, selecionadosProntos };
  }, [itens]);

  const itensVisiveis = useMemo(() => {
    return itens.filter(item => {
      if (filtroFila === 'enviados') return item.statusEnvio === 'enviado';
      if (filtroFila === 'prontos') {
        return item.statusEnvio !== 'enviado' && Boolean(item.clienteId && item.obrigacaoId) && item.confianca === 'pronto';
      }
      if (filtroFila === 'pendentes') {
        return item.statusEnvio !== 'enviado' && !(Boolean(item.clienteId && item.obrigacaoId) && item.confianca === 'pronto');
      }
      return true;
    });
  }, [itens, filtroFila]);

  const marcarTodosProntos = () => {
    setItens(prev =>
      prev.map(item =>
        item.statusEnvio !== 'enviado' && item.clienteId && item.obrigacaoId
          ? { ...item, selecionado: true }
          : item,
      ),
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
        className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 shadow-inner'
            : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/70'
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

        <div className={`mb-3 rounded-2xl p-3.5 ${isDragging ? 'bg-blue-100 text-blue-600' : 'bg-blue-50 text-blue-600'}`}>
          {lendoArquivos ? <Loader2 className="h-7 w-7 animate-spin" /> : <UploadCloud className="h-7 w-7" />}
        </div>

        <h3 className="text-base font-bold text-slate-900">
          {lendoArquivos
            ? `Lendo arquivos (${lendoArquivos.atual} de ${lendoArquivos.total})...`
            : 'Solte aqui todas as guias, recibos, declarações e certidões'}
        </h3>
        <p className="mt-1 max-w-2xl text-xs text-slate-500">
          O Robô lê cada PDF automaticamente no seu navegador (CNPJ, tipo de documento, competência, vencimento e valor) e cruza com sua carteira de obrigações. O que não for identificado fica pendente abaixo para você completar antes de enviar.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1">
            <Sparkles size={12} className="text-blue-600" /> DAS · PGDAS-D · DARF · FGTS · DCTFWeb · Certidões · Folha
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-3 py-1">
            Leitura local instantânea (LGPD)
          </span>
        </div>
      </div>

      {/* Resumo e Ações em Lote */}
      {itens.length > 0 && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { id: 'todos', label: 'Na fila', valor: resumo.total, cor: 'text-slate-800' },
              { id: 'prontos', label: 'Prontos para enviar', valor: resumo.prontos, cor: 'text-emerald-600' },
              { id: 'pendentes', label: 'Pendentes / Revisar', valor: resumo.pendentes, cor: 'text-amber-600' },
              { id: 'enviados', label: 'Concluídos', valor: resumo.enviados, cor: 'text-blue-600' },
            ].map(card => (
              <button
                key={card.id}
                type="button"
                onClick={() => setFiltroFila(card.id as any)}
                className={`rounded-xl border p-4 text-left transition-all bg-white ${
                  filtroFila === card.id
                    ? 'border-blue-500 ring-4 ring-blue-50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className="text-[11px] font-semibold text-slate-500">{card.label}</p>
                <p className={`mt-1 text-2xl font-bold ${card.cor}`}>{card.valor}</p>
              </button>
            ))}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={marcarTodosProntos}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-blue-300 hover:text-blue-600 transition-all"
              >
                Selecionar prontos
              </button>
              <button
                type="button"
                onClick={() => definirDestinoEmLote(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:border-blue-300 hover:text-blue-600 transition-all"
              >
                <Globe size={13} /> Todos → Portal
              </button>
              <button
                type="button"
                onClick={() => definirDestinoEmLote(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:border-slate-400 hover:text-slate-800 transition-all"
              >
                <Lock size={13} /> Todos → Só sistema
              </button>
              {resumo.enviados > 0 && (
                <button
                  type="button"
                  onClick={() => setItens(prev => prev.filter(item => item.statusEnvio !== 'enviado'))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500 hover:border-rose-200 hover:text-rose-600 transition-all"
                >
                  Limpar concluídos
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={enviandoLote || resumo.selecionadosProntos === 0}
              onClick={() => void handleEnviarSelecionados()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 transition-all"
            >
              {enviandoLote ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              Validar e Enviar ({resumo.selecionadosProntos})
            </button>
          </div>

          {/* Lista de Validação */}
          <div className="space-y-3">
            {itensVisiveis.map(item => {
              const obrigacoesCliente = item.clienteId
                ? obrigacoes.filter(o => o.clienteId === item.clienteId)
                : [];
              const abertasCliente = obrigacoesCliente
                .filter(o => o.status !== 'concluido')
                .sort((a, b) => (a.dataVencimento || '').localeCompare(b.dataVencimento || ''));
              const concluidasCliente = obrigacoesCliente
                .filter(o => o.status === 'concluido')
                .sort((a, b) => (b.dataVencimento || '').localeCompare(a.dataVencimento || ''))
                .slice(0, 20);

              const enviado = item.statusEnvio === 'enviado';
              const enviando = item.statusEnvio === 'enviando';
              const podeEnviar = Boolean(item.clienteId && item.obrigacaoId) && !enviado && !enviando;

              const badgeStatus = enviado
                ? { cls: 'bg-blue-50 text-blue-700 border-blue-200', label: 'Enviado' }
                : item.statusEnvio === 'erro'
                  ? { cls: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Erro no envio' }
                  : item.confianca === 'pronto' && item.clienteId && item.obrigacaoId
                    ? { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Pronto' }
                    : { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Pendente / Revisar' };

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border bg-white p-4 shadow-sm transition-all ${
                    enviado
                      ? 'border-blue-200 bg-blue-50/20'
                      : item.statusEnvio === 'erro'
                        ? 'border-rose-300'
                        : item.selecionado
                          ? 'border-blue-400 ring-2 ring-blue-50'
                          : 'border-slate-200'
                  }`}
                >
                  {/* Cabeçalho da linha */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={item.selecionado}
                        disabled={!podeEnviar}
                        onChange={e => atualizarItem(item.id, { selecionado: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 accent-blue-600 cursor-pointer disabled:cursor-not-allowed"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileText size={15} className="shrink-0 text-blue-600" />
                          <span className="truncate text-sm font-bold text-slate-800 max-w-md" title={item.file.name}>
                            {item.file.name}
                          </span>
                          <span className="text-[11px] text-slate-400">{formatBytes(item.file.size)}</span>
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeStatus.cls}`}>
                            {badgeStatus.label}
                          </span>
                          {item.extracao.categoriaDetectada && (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {item.extracao.categoriaDetectada}
                            </span>
                          )}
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

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => abrirPreviewArquivo(item.file)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:border-blue-300 hover:text-blue-600 transition-all"
                        title="Abrir arquivo em nova aba"
                      >
                        <Eye size={13} /> Ver
                      </button>

                      {!enviado && (
                        <button
                          type="button"
                          disabled={!podeEnviar}
                          onClick={() => void enviarItem(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 transition-all"
                        >
                          {enviando ? (
                            <>
                              <Loader2 size={13} className="animate-spin" /> {item.progressoUpload}%
                            </>
                          ) : (
                            <>
                              <Send size={13} /> Enviar
                            </>
                          )}
                        </button>
                      )}

                      {enviado && item.protocoloGerado && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={13} /> {item.protocoloGerado}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={enviando}
                        onClick={() => removerItem(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-all disabled:opacity-40"
                        title="Remover da fila"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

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
                        {concluidasCliente.length > 0 && (
                          <optgroup label="Concluídas (atualizar arquivo)">
                            {concluidasCliente.map(o => (
                              <option key={o.id} value={o.id}>
                                [Concluída] {o.titulo} · {isoCompetenciaParaBr(o.mesCompetencia || o.competencia) || '--'}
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
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* Valor */}
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">Valor (R$)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={item.valorTexto}
                        disabled={enviado || enviando}
                        placeholder="Opcional (ex: 450,00)"
                        onChange={e => atualizarItem(item.id, { valorTexto: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                      />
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
                          title="Enviar arquivo para o Portal do Cliente"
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
    </div>
  );
}
