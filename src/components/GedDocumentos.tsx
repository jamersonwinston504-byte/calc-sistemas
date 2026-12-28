import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
 Upload, FileText, Trash2, Download, Eye, AlertTriangle,
 CheckCircle2, Clock, Plus, X, FolderOpen
} from 'lucide-react';
import {
 collection, addDoc, getDocs, deleteDoc, doc, serverTimestamp, query, orderBy, where, onSnapshot
} from 'firebase/firestore';
import {
 ref, uploadBytesResumable, getDownloadURL, deleteObject
} from 'firebase/storage';
import { db, storage, auth } from '../services/firebase';
import { Documento, CategoriaDocumento } from '../types';

const CATEGORIAS: CategoriaDocumento[] = [
 'Contrato Social',
 'Alteração Contratual',
 'Cartão CNPJ',
 'Inscrição Estadual',
 'Inscrição Municipal',
 'Alvará de Funcionamento',
 'Vigilância Sanitária',
 'Certidão Negativa (CND)',
 'Certificado Digital',
 'Outro',
];

const CATEGORIA_GRUPOS: { label: string; itens: CategoriaDocumento[] }[] = [
 {
 label: 'Constituição',
 itens: ['Contrato Social', 'Alteração Contratual', 'Cartão CNPJ'],
 },
 {
 label: 'Inscrições e Alvarás',
 itens: ['Inscrição Estadual', 'Inscrição Municipal', 'Alvará de Funcionamento', 'Vigilância Sanitária'],
 },
 {
 label: 'Certidões',
 itens: ['Certidão Negativa (CND)', 'Certificado Digital', 'Outro'],
 },
];

function diasParaVencer(dataVencimento?: string): number | null {
 if (!dataVencimento) return null;
 const hoje = new Date();
 hoje.setHours(0, 0, 0, 0);
 const venc = new Date(dataVencimento + 'T00:00:00');
 return Math.round((venc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
}

function formatarTamanho(bytes: number): string {
 if (bytes < 1024) return `${bytes} B`;
 if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
 return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface Props {
 clienteId: string;
 clienteNome: string;
}

export default function GedDocumentos({ clienteId, clienteNome }: Props) {
 const [documentos, setDocumentos] = useState<Documento[]>([]);
 const [carregando, setCarregando] = useState(true);
 const [showForm, setShowForm] = useState(false);
 const [uploading, setUploading] = useState(false);
 const [uploadProgress, setUploadProgress] = useState(0);
 const [erroLista, setErroLista] = useState('');
 const [erroUpload, setErroUpload] = useState('');
 const [excluindo, setExcluindo] = useState<string | null>(null);

 const fileInputRef = useRef<HTMLInputElement>(null);
 const [arquivo, setArquivo] = useState<File | null>(null);
 const [categoria, setCategoria] = useState<CategoriaDocumento>('Contrato Social');
 const [dataVencimento, setDataVencimento] = useState('');
 const [isDragging, setIsDragging] = useState(false);

 // Carrega documentos do Firestore com atualização em tempo real
 useEffect(() => {
 const user = auth.currentUser;
 if (!clienteId || !user) return;

 const q = query(
 collection(db, 'clientes', clienteId, 'documentos'),
 where('userId', '==', user.uid)
 );

 const unsubscribe = onSnapshot(q, (snap) => {
 const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Documento));
 // Ordenação manual para evitar necessidade de índice composto no Firebase
 docs.sort((a, b) => {
 const dateA = a.createdAt?.toDate?.() || new Date(0);
 const dateB = b.createdAt?.toDate?.() || new Date(0);
 return dateB.getTime() - dateA.getTime();
 });
 setDocumentos(docs);
 setCarregando(false);
 setErroLista('');
 }, (error) => {
 console.error("Erro ao carregar documentos:", error);
 setCarregando(false);
 setErroLista("Ocorreu um problema ao sincronizar os documentos.");
 });

 return () => unsubscribe();
 }, [clienteId]);

 const handleDrop = (e: React.DragEvent) => {
 e.preventDefault();
 setIsDragging(false);
 const file = e.dataTransfer.files[0];
 if (file) { setArquivo(file); setShowForm(true); }
 };

 const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (file) { setArquivo(file); setShowForm(true); }
 };

 const handleUpload = async () => {
 if (!arquivo) return;
 const user = auth.currentUser;
 if (!user) return;

 setUploading(true);
 setErroUpload('');
 setUploadProgress(0);

 try {
 // Caminho: documentos/{userId}/{clienteId}/{timestamp}_{nomeArquivo}
 const path = `documentos/${user.uid}/${clienteId}/${Date.now()}_${arquivo.name}`;
 const storageRef = ref(storage, path);
 const task = uploadBytesResumable(storageRef, arquivo);

 await new Promise<void>((resolve, reject) => {
 task.on(
 'state_changed',
 (snap) => {
 setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
 },
 reject,
 resolve
 );
 });

 const url = await getDownloadURL(storageRef);

 const novoDoc: Omit<Documento, 'id'> = {
 clienteId,
 userId: user.uid,
 nome: arquivo.name,
 categoria,
 url,
 storagePath: path,
 tamanho: arquivo.size,
 tipo: arquivo.type,
 dataVencimento: dataVencimento || null,
 createdAt: serverTimestamp(),
 };

 await addDoc(
 collection(db, 'clientes', clienteId, 'documentos'),
 novoDoc
 );

 // O onSnapshot se encarregará de atualizar a lista documentos
 setShowForm(false);
 setArquivo(null);
 setCategoria('Contrato Social');
 setDataVencimento('');
 } catch (e) {
 setErroUpload('Erro ao fazer upload. Tente novamente.');
 } finally {
 setUploading(false);
 setUploadProgress(0);
 }
 };

 const handleExcluir = async (documento: Documento) => {
 if (!confirm(`Excluir "${documento.nome}"?`)) return;
 setExcluindo(documento.id);
 try {
 await deleteDoc(doc(db, 'clientes', clienteId, 'documentos', documento.id));
 try { await deleteObject(ref(storage, documento.storagePath)); } catch { /* arquivo já deletado */ }
 setDocumentos(prev => prev.filter(d => d.id !== documento.id));
 } catch {
 alert('Erro ao excluir o documento.');
 } finally {
 setExcluindo(null);
 }
 };

 const statusVencimento = (doc: Documento) => {
 const dias = diasParaVencer(doc.dataVencimento);
 if (dias === null) return null;
 if (dias < 0) return { cor: 'text-red-600 bg-red-50 border-red-100', texto: 'Vencido', icon: <X size={10} /> };
 if (dias <= 15) return { cor: 'text-red-600 bg-red-50 border-red-100', texto: `${dias}d`, icon: <AlertTriangle size={10} /> };
 if (dias <= 30) return { cor: 'text-amber-600 bg-amber-50 border-amber-100', texto: `${dias}d`, icon: <Clock size={10} /> };
 return { cor: 'text-emerald-600 bg-emerald-50 border-emerald-100', texto: `${dias}d`, icon: <CheckCircle2 size={10} /> };
 };

 if (carregando) {
 return (
 <div className="flex items-center justify-center py-16 text-slate-400 text-sm">
 <div className="size-5 rounded-full border-2 border-slate-200 border-t-blue-600 animate-spin mr-2" />
 Carregando documentos...
 </div>
 );
 }

 return (
 <div className="space-y-4">
 {/* Área de Drop / Upload */}
 {!showForm && (
 <div
 onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
 onDragLeave={() => setIsDragging(false)}
 onDrop={handleDrop}
 onClick={() => fileInputRef.current?.click()}
 className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
 isDragging
 ? 'border-blue-400 bg-blue-50'
 : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
 }`}
 >
 <Upload size={20} className="text-slate-400 mx-auto mb-2" />
 <p className="text-sm font-semibold text-slate-600">
 Arraste o documento aqui
 </p>
 <p className="text-xs text-slate-400 mt-0.5">ou clique para selecionar • PDF, JPG, PNG</p>
 <input
 ref={fileInputRef}
 type="file"
 accept=".pdf,.jpg,.jpeg,.png,.webp"
 className="hidden"
 onChange={handleFileChange}
 />
 </div>
 )}

 {/* Formulário de Upload */}
 <AnimatePresence>
 {showForm && arquivo && (
 <motion.div
 initial={{ opacity: 0, y: -8 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: -8 }}
 className="border border-blue-200 bg-blue-50 rounded-xl p-4 space-y-3"
 >
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2">
 <FileText size={16} className="text-blue-600 shrink-0" />
 <span className="text-sm font-bold text-slate-800 truncate max-w-[200px]">{arquivo.name}</span>
 <span className="text-xs text-slate-400">{formatarTamanho(arquivo.size)}</span>
 </div>
 <button onClick={() => { setShowForm(false); setArquivo(null); }} className="text-slate-400 hover:text-slate-600">
 <X size={16} />
 </button>
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-[10px] font-bold text-slate-500 block mb-1">Categoria</label>
 <select
 value={categoria}
 onChange={e => setCategoria(e.target.value as CategoriaDocumento)}
 className="w-full text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white outline-none focus:border-blue-500"
 >
 {CATEGORIA_GRUPOS.map(grupo => (
 <optgroup key={grupo.label} label={grupo.label}>
 {grupo.itens.map(cat => (
 <option key={cat} value={cat}>{cat}</option>
 ))}
 </optgroup>
 ))}
 </select>
 </div>
 <div>
 <label className="text-[10px] font-bold text-slate-500 block mb-1">
 Data de Vencimento <span className="font-normal">(opcional)</span>
 </label>
 <input
 type="date"
 value={dataVencimento}
 onChange={e => setDataVencimento(e.target.value)}
 className="w-full text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white outline-none focus:border-blue-500"
 />
 </div>
 </div>

 {erroUpload && <p className="text-xs text-red-600 font-medium">{erroUpload}</p>}

 {uploading && (
 <div className="space-y-1">
 <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
 <div
 className="h-full bg-blue-600 transition-all duration-200"
 style={{ width: `${uploadProgress}%` }}
 />
 </div>
 <p className="text-xs text-slate-500 text-right">{uploadProgress}%</p>
 </div>
 )}

 <div className="flex gap-2 justify-end">
 <button
 onClick={() => { setShowForm(false); setArquivo(null); }}
 disabled={uploading}
 className="text-xs font-bold text-slate-500 hover:text-slate-700 px-3 py-1.5 rounded-lg transition-colors"
 >
 Cancelar
 </button>
 <button
 onClick={handleUpload}
 disabled={uploading}
 className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold px-4 py-1.5 rounded-lg transition-all"
 >
 {uploading ? (
 <div className="size-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
 ) : (
 <Upload size={12} />
 )}
 {uploading ? 'Enviando...' : 'Salvar Documento'}
 </button>
 </div>
 </motion.div>
 )}
 </AnimatePresence>

 {/* Lista de Documentos */}
 {documentos.length === 0 ? (
 <div className="flex flex-col items-center justify-center py-10 text-slate-400">
 <FolderOpen size={32} strokeWidth={1.5} className="mb-2" />
 <p className="text-sm font-medium">Nenhum documento cadastrado</p>
 <p className="text-xs mt-0.5">Use a área acima para adicionar o primeiro</p>
 {erroLista && <p className="text-xs text-amber-600 mt-2 font-medium">{erroLista}</p>}
 </div>
 ) : (
 <div className="space-y-2">
 {CATEGORIAS.filter(cat => documentos.some(d => d.categoria === cat)).map(cat => (
 <div key={cat}>
 <p className="text-[9px] font-bold text-slate-400 px-1 mb-1">{cat}</p>
 {documentos.filter(d => d.categoria === cat).map(documento => {
 const status = statusVencimento(documento);
 return (
 <div
 key={documento.id}
 className="flex items-center gap-3 bg-white border border-slate-100 rounded-xl px-3 py-2.5 hover:border-slate-200 transition-colors"
 >
 <FileText size={16} className="text-blue-500 shrink-0" />
 <div className="flex-1 min-w-0">
 <p className="text-sm font-bold text-slate-800 truncate">{documento.nome}</p>
 <p className="text-[10px] text-slate-400">{formatarTamanho(documento.tamanho)}</p>
 </div>

 {documento.dataVencimento && (
 <span className="text-[10px] font-medium text-slate-500 tabular-nums shrink-0">
 Venc. {new Date(documento.dataVencimento + 'T00:00:00').toLocaleDateString('pt-BR')}
 </span>
 )}
 {status && (
 <span className={`flex items-center gap-1 text-[9px] font-bold border rounded-full px-2 py-0.5 shrink-0 ${status.cor}`}>
 {status.icon}
 {status.texto}
 </span>
 )}

 <div className="flex items-center gap-1 shrink-0">
 <a
 href={documento.url}
 target="_blank"
 rel="noopener noreferrer"
 className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-blue-600 transition-colors"
 title="Visualizar"
 >
 <Eye size={14} />
 </a>
 <a
 href={documento.url}
 download={documento.nome}
 className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
 title="Baixar"
 >
 <Download size={14} />
 </a>
 <button
 onClick={() => handleExcluir(documento)}
 disabled={excluindo === documento.id}
 className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50"
 title="Excluir"
 >
 {excluindo === documento.id
 ? <div className="size-3.5 rounded-full border-2 border-red-200 border-t-red-500 animate-spin" />
 : <Trash2 size={14} />
 }
 </button>
 </div>
 </div>
 );
 })}
 </div>
 ))}
 </div>
 )}

 {/* Botão Adicionar outro */}
 {documentos.length > 0 && !showForm && (
 <button
 onClick={() => fileInputRef.current?.click()}
 className="flex items-center gap-2 text-xs font-bold text-blue-600 hover:text-blue-700 transition-colors"
 >
 <Plus size={14} />
 Adicionar outro documento
 </button>
 )}
 </div>
 );
}
