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
  if (status === 'concluido') return { label: 'Concluído', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 };
  if (status === 'recebido' && tipoResposta === 'sem_movimento') return { label: 'Respondido', cls: 'bg-violet-50 text-violet-700 border-violet-200', icon: MessageSquareText };
  if (status === 'recebido') return { label: 'Enviado', cls: 'bg-blue-50 text-blue-700 border-blue-200', icon: CheckCircle2 };
  return { label: 'Pendente', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock };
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
      <div className="rounded-lg border border-slate-200 bg-white px-5 py-5 shadow-sm sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Solicitações de documentos</h3>
            <p className="mt-1 text-sm font-medium text-slate-500">Envie os arquivos solicitados pelo seu contador.</p>
          </div>
          <span className={`w-fit rounded-full border px-3 py-1 text-xs font-bold ${pendentes ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
            {pendentes ? `${pendentes} pendente${pendentes > 1 ? 's' : ''}` : 'Tudo em dia'}
          </span>
        </div>
      </div>

      {solicitacoes.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white py-20 text-center shadow-sm">
          <CheckCircle2 className="mx-auto mb-3 text-emerald-400" size={36} />
          <p className="font-bold text-slate-700">Nenhum documento solicitado</p>
          <p className="mt-1 text-sm text-slate-500">Quando o escritório solicitar um arquivo, ele aparecerá aqui.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {solicitacoes.map(item => {
            const status = statusInfo(item.status, item.tipoResposta);
            const StatusIcon = status.icon;
            return (
              <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <FileText size={21} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-900">{item.titulo}</h4>
                        {item.origem === 'recorrente' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                            <CalendarClock size={10} /> Recorrente
                          </span>
                        )}
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${status.cls}`}>
                          <StatusIcon size={11} /> {status.label}
                        </span>
                      </div>
                      {item.descricao && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.descricao}</p>}
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-400">
                        {item.categoria && <span>{item.categoria}</span>}
                        {item.dataLimite && <span>Prazo: {formatDataBR(item.dataLimite)}</span>}
                      </div>
                      {item.arquivoNome && (
                        <a href={item.arquivoUrl || '#'} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700">
                          <ExternalLink size={13} /> {item.arquivoNome}
                        </a>
                      )}
                      {item.tipoResposta === 'sem_movimento' && item.mensagemCliente && (
                        <div className="mt-3 rounded-lg border border-violet-100 bg-violet-50 px-3 py-2 text-xs text-violet-800">
                          <span className="font-bold">Sem movimento:</span> {item.mensagemCliente}
                        </div>
                      )}
                    </div>
                  </div>
                  {item.status !== 'concluido' && (
                    <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                      <button onClick={() => abrirEnvio(item, 'arquivo')} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700">
                        <Upload size={15} /> {item.status === 'recebido' && item.tipoResposta !== 'sem_movimento' ? 'Substituir arquivo' : 'Enviar documento'}
                      </button>
                      <button onClick={() => abrirEnvio(item, 'sem_movimento')} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                        <MessageSquareText size={14} /> Sem movimento
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selecionada && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm" onClick={event => event.target === event.currentTarget && !enviando && setSelecionada(null)}>
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-900">Responder solicitação</h3>
                <p className="mt-1 text-sm text-slate-500">{selecionada.titulo}</p>
              </div>
              <button disabled={enviando} onClick={() => setSelecionada(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button type="button" disabled={enviando} onClick={() => { setTipoResposta('arquivo'); setErro(''); }} className={`rounded-md px-3 py-2 text-xs font-bold transition ${tipoResposta === 'arquivo' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>Enviar arquivo</button>
              <button type="button" disabled={enviando} onClick={() => { setTipoResposta('sem_movimento'); setArquivo(null); setErro(''); }} className={`rounded-md px-3 py-2 text-xs font-bold transition ${tipoResposta === 'sem_movimento' ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-500'}`}>Sem movimento</button>
            </div>

            {tipoResposta === 'arquivo' ? (
              <button type="button" onClick={() => inputRef.current?.click()} disabled={enviando} className="mt-4 w-full rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center transition hover:border-blue-300 hover:bg-blue-50">
                <Upload className="mx-auto text-blue-500" size={25} />
                <p className="mt-2 text-sm font-bold text-slate-700">{arquivo?.name || 'Selecionar documento'}</p>
                <p className="mt-1 text-xs text-slate-400">PDF, JPG, PNG ou WEBP · máximo 10 MB</p>
              </button>
            ) : (
              <div className="mt-4 rounded-lg border border-violet-200 bg-violet-50 p-4 text-sm text-violet-800">
                <p className="font-bold">Nenhum documento para este período</p>
                <p className="mt-1 text-xs leading-relaxed text-violet-700">Escreva abaixo uma confirmação, por exemplo: “Não houve movimento nesta competência”.</p>
              </div>
            )}
            <input ref={inputRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={event => escolherArquivo(event.target.files?.[0])} />

            <label className="mt-4 block text-xs font-bold text-slate-600">Mensagem para o contador <span className="font-normal text-slate-400">{tipoResposta === 'sem_movimento' ? '(obrigatória)' : '(opcional)'}</span></label>
            <textarea value={mensagem} onChange={event => setMensagem(event.target.value)} disabled={enviando} rows={3} maxLength={500} className="mt-1.5 w-full resize-none rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-400" placeholder={tipoResposta === 'sem_movimento' ? 'Ex.: Não houve movimento nesta competência.' : 'Ex.: documento atualizado em dezembro.'} />

            {erro && <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-rose-600"><AlertCircle size={14} /> {erro}</p>}
            {enviando && (
              <div className="mt-4">
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600 transition-all" style={{ width: `${progresso}%` }} /></div>
                <p className="mt-1 text-right text-xs font-semibold text-slate-400">{progresso}%</p>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button disabled={enviando} onClick={() => setSelecionada(null)} className="rounded-lg px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100">Cancelar</button>
              <button disabled={enviando || (tipoResposta === 'arquivo' ? !arquivo : !mensagem.trim())} onClick={enviar} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                {tipoResposta === 'arquivo' ? <Upload size={14} /> : <MessageSquareText size={14} />} {enviando ? 'Enviando...' : tipoResposta === 'arquivo' ? 'Enviar documento' : 'Confirmar sem movimento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
