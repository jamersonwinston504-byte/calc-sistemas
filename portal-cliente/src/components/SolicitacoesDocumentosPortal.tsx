import { useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { AlertCircle, CalendarClock, CheckCircle2, Clock, ExternalLink, FileText, MessageSquareText, Upload, X } from 'lucide-react';
import { db, storage } from '../services/firebase';
import type { SolicitacaoDocumento } from '../types';
import { formatDataBR } from '../utils/portalFormatters';

interface Props {
  solicitacoes: SolicitacaoDocumento[];
  clienteAuthUid: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

function statusInfo(status: SolicitacaoDocumento['status'], tipoResposta?: SolicitacaoDocumento['tipoResposta']) {
  if (status === 'concluido') return { label: 'Concluído', cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]', icon: CheckCircle2 };
  if (status === 'recebido' && tipoResposta === 'sem_movimento') return { label: 'Respondido', cls: 'bg-violet-100 text-violet-700', icon: MessageSquareText };
  if (status === 'recebido') return { label: 'Enviado', cls: 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]', icon: CheckCircle2 };
  return { label: 'Pendente', cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]', icon: Clock };
}

export default function SolicitacoesDocumentosPortal({ solicitacoes, clienteAuthUid }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selecionada, setSelecionada] = useState<SolicitacaoDocumento | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [tipoResposta, setTipoResposta] = useState<'arquivo' | 'sem_movimento'>('arquivo');
  const [mensagem, setMensagem] = useState('');
  const [progresso, setProgresso] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  const escolherArquivo = (file?: File) => {
    setErro('');
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErro('Envie um arquivo PDF, JPG, PNG ou WEBP.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setErro('O arquivo deve ter no máximo 10 MB.');
      return;
    }
    setArquivo(file);
  };

  const abrirEnvio = (solicitacao: SolicitacaoDocumento, tipo: 'arquivo' | 'sem_movimento' = 'arquivo') => {
    setSelecionada(solicitacao);
    setArquivo(null);
    setTipoResposta(tipo);
    setMensagem(solicitacao.mensagemCliente || '');
    setErro('');
    setProgresso(0);
  };

  const enviar = async () => {
    if (!selecionada) return;
    if (tipoResposta === 'sem_movimento') {
      if (!mensagem.trim()) {
        setErro('Informe ao contador que não houve movimento no período.');
        return;
      }
      setEnviando(true);
      setErro('');
      try {
        await updateDoc(doc(db, 'solicitacoes_documentos', selecionada.id), {
          status: 'recebido',
          tipoResposta: 'sem_movimento',
          arquivoNome: null,
          arquivoUrl: null,
          arquivoPath: null,
          mensagemCliente: mensagem.trim(),
          respondidoEm: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSelecionada(null);
        setMensagem('');
      } catch (error) {
        console.error('Erro ao informar ausência de movimento:', error);
        setErro('Não foi possível enviar a informação. Tente novamente.');
      } finally {
        setEnviando(false);
      }
      return;
    }

    if (!arquivo) {
      setErro('Selecione o documento que será enviado.');
      return;
    }

    setEnviando(true);
    setErro('');
    try {
      const nomeSeguro = arquivo.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `solicitacoes-documentos/${clienteAuthUid}/${selecionada.id}/${Date.now()}_${nomeSeguro}`;
      const storageRef = ref(storage, path);
      const task = uploadBytesResumable(storageRef, arquivo);

      await new Promise<void>((resolve, reject) => {
        task.on('state_changed', snapshot => {
          setProgresso(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }, reject, resolve);
      });

      const arquivoUrl = await getDownloadURL(storageRef);
      await updateDoc(doc(db, 'solicitacoes_documentos', selecionada.id), {
        status: 'recebido',
        arquivoNome: arquivo.name,
        arquivoUrl,
        arquivoPath: path,
        tipoResposta: 'arquivo',
        mensagemCliente: mensagem.trim() || null,
        respondidoEm: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelecionada(null);
      setArquivo(null);
      setMensagem('');
    } catch (error) {
      console.error('Erro ao enviar documento solicitado:', error);
      setErro('Não foi possível enviar o documento. Tente novamente.');
    } finally {
      setEnviando(false);
      setProgresso(0);
    }
  };

  const pendentes = solicitacoes.filter(item => item.status === 'pendente').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Solicitações de documentos</h2>
        <span className={`w-fit rounded-full px-3.5 py-1.5 text-xs font-semibold tabular-nums ${
          pendentes
            ? 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]'
            : 'bg-[var(--m3-success-container)] text-[var(--m3-success)]'
        }`}>
          {pendentes ? `${pendentes} pendente${pendentes > 1 ? 's' : ''}` : 'Tudo em dia'}
        </span>
      </div>

      {solicitacoes.length === 0 ? (
        <div className="m3-card py-16 px-6 text-center">
          <div className="w-12 h-12 rounded-full bg-[var(--m3-success-container)] text-[var(--m3-success)] flex items-center justify-center mx-auto mb-3">
            <CheckCircle2 size={22} />
          </div>
          <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhum documento solicitado</p>
          <p className="mt-1 text-xs text-[#747775]">Quando o escritório solicitar um arquivo, ele aparecerá aqui.</p>
        </div>
      ) : (
        <div className="m3-card divide-y divide-[#f1f5f9] overflow-hidden">
          {solicitacoes.map(item => {
            const status = statusInfo(item.status, item.tipoResposta);
            const StatusIcon = status.icon;
            return (
              <div key={item.id} className="p-5 sm:p-6 hover:bg-[var(--m3-surface)]/50 transition-colors">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
                      <FileText size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">{item.titulo}</h4>
                        {item.origem === 'recorrente' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-medium text-violet-700">
                            <CalendarClock size={11} /> Recorrente
                          </span>
                        )}
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${status.cls}`}>
                          <StatusIcon size={11} /> {status.label}
                        </span>
                      </div>
                      {item.descricao && <p className="mt-1.5 text-xs leading-relaxed text-[var(--m3-on-surface-variant)]">{item.descricao}</p>}
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#747775] tabular-nums">
                        {item.categoria && <span>{item.categoria}</span>}
                        {item.dataLimite && <span>Prazo: {formatDataBR(item.dataLimite)}</span>}
                      </div>
                      {item.arquivoNome && (
                        <a href={item.arquivoUrl || '#'} target="_blank" rel="noreferrer" className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--m3-primary)] hover:underline">
                          <ExternalLink size={13} /> {item.arquivoNome}
                        </a>
                      )}
                      {item.tipoResposta === 'sem_movimento' && item.mensagemCliente && (
                        <div className="mt-3 rounded-2xl bg-violet-50 px-3.5 py-2.5 text-xs text-violet-800">
                          <span className="font-semibold">Sem movimento:</span> {item.mensagemCliente}
                        </div>
                      )}
                    </div>
                  </div>

                  {item.status !== 'concluido' && (
                    <div className="flex shrink-0 flex-wrap sm:flex-col gap-2 sm:items-end">
                      <button onClick={() => abrirEnvio(item, 'arquivo')} className="m3-btn-filled h-9 px-4 text-xs">
                        <Upload size={14} /> {item.status === 'recebido' && item.tipoResposta !== 'sem_movimento' ? 'Substituir arquivo' : 'Enviar documento'}
                      </button>
                      <button onClick={() => abrirEnvio(item, 'sem_movimento')} className="m3-btn-outlined h-9 px-4 text-xs">
                        <MessageSquareText size={13} /> Sem movimento
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de resposta */}
      {selecionada && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={event => event.target === event.currentTarget && !enviando && setSelecionada(null)}
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[var(--m3-on-surface)]">Responder solicitação</h3>
                <p className="mt-0.5 text-xs text-[#747775]">{selecionada.titulo}</p>
              </div>
              <button
                disabled={enviando}
                onClick={() => setSelecionada(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#747775] hover:bg-[var(--m3-surface-low)]"
              >
                <X size={17} />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-[var(--m3-surface-low)] p-1">
              <button
                type="button"
                disabled={enviando}
                onClick={() => { setTipoResposta('arquivo'); setErro(''); }}
                className={`rounded-full px-3 py-2 text-xs transition-all ${
                  tipoResposta === 'arquivo'
                    ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-[var(--m3-on-surface-variant)] font-medium'
                }`}
              >
                Enviar arquivo
              </button>
              <button
                type="button"
                disabled={enviando}
                onClick={() => { setTipoResposta('sem_movimento'); setArquivo(null); setErro(''); }}
                className={`rounded-full px-3 py-2 text-xs transition-all ${
                  tipoResposta === 'sem_movimento'
                    ? 'bg-white text-violet-700 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-[var(--m3-on-surface-variant)] font-medium'
                }`}
              >
                Sem movimento
              </button>
            </div>

            {tipoResposta === 'arquivo' ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={enviando}
                className="mt-4 w-full rounded-2xl border border-dashed border-[#C4C7C5] bg-[var(--m3-surface)] px-5 py-8 text-center transition-colors hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/40"
              >
                <div className="mx-auto w-11 h-11 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center">
                  <Upload size={20} />
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--m3-on-surface)]">{arquivo?.name || 'Selecionar documento'}</p>
                <p className="mt-1 text-xs text-[#747775]">PDF, JPG, PNG ou WEBP · máximo 10 MB</p>
              </button>
            ) : (
              <div className="mt-4 rounded-2xl bg-violet-50 p-4 text-xs text-violet-800">
                <p className="font-semibold">Nenhum documento para este período</p>
                <p className="mt-1 leading-relaxed opacity-90">Escreva abaixo uma confirmação, por exemplo: “Não houve movimento nesta competência”.</p>
              </div>
            )}
            <input ref={inputRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={event => escolherArquivo(event.target.files?.[0])} />

            <label className="mt-4 block text-xs font-semibold text-[var(--m3-on-surface-variant)]">
              Mensagem para o contador <span className="font-normal text-[#747775]">{tipoResposta === 'sem_movimento' ? '(obrigatória)' : '(opcional)'}</span>
            </label>
            <textarea
              value={mensagem}
              onChange={event => setMensagem(event.target.value)}
              disabled={enviando}
              rows={3}
              maxLength={500}
              className="app-input mt-1.5 resize-none"
              placeholder={tipoResposta === 'sem_movimento' ? 'Ex.: Não houve movimento nesta competência.' : 'Ex.: documento atualizado em dezembro.'}
            />

            {erro && (
              <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[var(--m3-error)]">
                <AlertCircle size={14} /> {erro}
              </p>
            )}
            {enviando && (
              <div className="mt-4">
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--m3-surface-low)]">
                  <div className="h-full bg-[var(--m3-primary)] transition-all" style={{ width: `${progresso}%` }} />
                </div>
                <p className="mt-1 text-right text-xs font-medium text-[#747775] tabular-nums">{progresso}%</p>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button disabled={enviando} onClick={() => setSelecionada(null)} className="m3-btn-outlined h-9 px-4 text-xs">
                Cancelar
              </button>
              <button
                disabled={enviando || (tipoResposta === 'arquivo' ? !arquivo : !mensagem.trim())}
                onClick={enviar}
                className="m3-btn-filled h-9 px-5 text-xs"
              >
                {tipoResposta === 'arquivo' ? <Upload size={14} /> : <MessageSquareText size={14} />}
                {enviando ? 'Enviando...' : tipoResposta === 'arquivo' ? 'Enviar documento' : 'Confirmar sem movimento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
