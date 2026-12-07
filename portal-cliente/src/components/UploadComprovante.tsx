import { useRef, useState } from 'react';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { doc, updateDoc, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { Paperclip, X, Loader2 } from 'lucide-react';
import { storage, db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';

interface UploadComprovanteProps {
  tributoId: string;
  comprovanteUrl: string | null;
  onDone?: (url: string) => void;
}

export default function UploadComprovante({ tributoId, comprovanteUrl, onDone }: UploadComprovanteProps) {
  const { currentUser } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [erro, setErro] = useState('');

  const handleFile = (file: File) => {
    if (!currentUser) return;
    if (file.size > 10 * 1024 * 1024) { setErro('Arquivo muito grande (máx. 10 MB).'); return; }
    if (!file.type.match(/image\/.*|application\/pdf/)) { setErro('Apenas imagens ou PDF.'); return; }

    setErro('');
    const path = `comprovantes/${currentUser.uid}/${tributoId}/${file.name}`;
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file);

    task.on(
      'state_changed',
      (snap) => setProgresso(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
      (err) => { setErro(err.message); setProgresso(null); },
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        const agora = new Date().toLocaleString('pt-BR');
        await updateDoc(doc(db, 'obrigacoes', tributoId), {
          comprovanteUrl: url,
          comprovantePath: path,
          updatedAt: serverTimestamp(),
          historico: arrayUnion({
            texto: `Comprovante anexado pelo cliente em ${agora}`,
            data: new Date().toISOString(),
            autor: 'Cliente (Portal)'
          })
        });
        setProgresso(null);
        onDone?.(url);
      }
    );
  };

  return (
    <div className="space-y-1">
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
          className="inline-flex items-center gap-2 px-3 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-[10px] font-semibold hover:bg-emerald-100 transition-all border border-emerald-100/50"
        >
          <Paperclip size={12} />
          Comprovante anexado
        </a>
      ) : (
        <button
          onClick={() => inputRef.current?.click()}
          disabled={progresso !== null}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white rounded-xl text-[10px] font-semibold hover:bg-blue-600 transition-all shadow-lg shadow-slate-200 disabled:opacity-60 group"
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
              Anexar recibo
            </>
          )}
        </button>
      )}

      {erro && (
        <div className="flex items-center gap-2 mt-2 px-2 py-1.5 bg-rose-50 rounded-lg border border-rose-100">
           <X size={12} className="text-rose-600" />
           <p className="text-[10px] text-rose-600 font-semibold">{erro}</p>
        </div>
      )}
    </div>
  );
}
