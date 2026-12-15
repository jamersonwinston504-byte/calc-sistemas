import { useRef, useState } from 'react';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { doc, updateDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { CheckCircle2, ExternalLink, Paperclip, X, Loader2 } from 'lucide-react';
import { storage, db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';

interface UploadComprovanteProps {
  tributoId: string;
  comprovanteUrl: string | null;
  collectionName?: 'obrigacoes' | 'tributos_calendario';
  onDone?: (url: string) => void;
}

export default function UploadComprovante({ tributoId, comprovanteUrl, collectionName = 'obrigacoes', onDone }: UploadComprovanteProps) {
  const { currentUser } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState(false);

  const handleFile = (file: File) => {
    if (!currentUser) return;
    if (file.size > 10 * 1024 * 1024) { setErro('Arquivo muito grande (máx. 10 MB).'); return; }
    if (!file.type.match(/image\/.*|application\/pdf/)) { setErro('Apenas imagens ou PDF.'); return; }

    setErro('');
    setSucesso(false);
    const nomeSeguro = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `comprovantes/${currentUser.uid}/${tributoId}/${Date.now()}-${nomeSeguro}`;
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file, { contentType: file.type });

    task.on(
      'state_changed',
      (snap) => setProgresso(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
      () => { setErro('Não foi possível enviar o arquivo. Tente novamente.'); setProgresso(null); },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          const agora = new Date();
          const dados = collectionName === 'tributos_calendario'
            ? {
              comprovanteUrl: url,
              comprovantePath: path,
              updatedAt: serverTimestamp(),
            }
            : {
              comprovanteUrl: url,
              comprovantePath: path,
              comprovanteNome: file.name,
              comprovanteEnviadoEm: agora.toISOString(),
              updatedAt: serverTimestamp(),
              historico: arrayUnion({
                texto: `Comprovante anexado pelo cliente em ${agora.toLocaleString('pt-BR')}`,
                data: agora.toISOString(),
                autor: 'Cliente (Portal)'
              })
            };
          await updateDoc(doc(db, collectionName, tributoId), dados);
          setSucesso(true);
          onDone?.(url);
        } catch {
          setErro('O arquivo foi enviado, mas não foi possível vinculá-lo à obrigação. Contate o escritório.');
        } finally {
          setProgresso(null);
          if (inputRef.current) inputRef.current.value = '';
        }
      }
    );
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
      />

      {comprovanteUrl ? (
        <a
          href={comprovanteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3 py-2 bg-white text-emerald-700 rounded-lg text-xs font-bold hover:bg-emerald-50 transition-all border border-emerald-200"
        >
          <ExternalLink size={14} />
          Ver comprovante
        </a>
      ) : (
        <button
          onClick={() => inputRef.current?.click()}
          disabled={progresso !== null}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-blue-600 transition-all shadow-sm disabled:opacity-60 group"
        >
          {progresso !== null ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span className="animate-pulse">Fazendo Upload ({progresso}%)</span>
            </>
          ) : (
            <>
              <div className="p-1 bg-white/20 rounded-md group-hover:scale-110 transition-transform">
                <Paperclip size={12} />
              </div>
              Anexar comprovante
            </>
          )}
        </button>
      )}

      {progresso !== null && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200" aria-label={`Envio em ${progresso}%`}>
          <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${progresso}%` }} />
        </div>
      )}

      {sucesso && !comprovanteUrl && (
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700" aria-live="polite">
          <CheckCircle2 size={14} /> Comprovante enviado com sucesso.
        </div>
      )}

      {erro && (
        <div className="flex items-center gap-2 mt-2 px-3 py-2 bg-rose-50 rounded-lg border border-rose-100" role="alert">
           <X size={14} className="text-rose-600 shrink-0" />
           <p className="text-xs text-rose-700 font-semibold">{erro}</p>
        </div>
      )}
    </div>
  );
}
