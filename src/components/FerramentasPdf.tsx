import React, { useState, useRef } from 'react';
import { ArrowLeft, FileText, Layers, SplitSquareHorizontal, Lock, Image as ImageIcon, UploadCloud, X, LayoutTemplate } from 'lucide-react';
import { Page } from '../types';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';

interface FerramentasPdfProps {
 onNavigate: (page: Page) => void;
}

type ToolType = 'merge' | 'split' | 'protect' | 'imgToPdf' | null;

export function FerramentasPdf({ onNavigate }: FerramentasPdfProps) {
 const [activeTool, setActiveTool] = useState<ToolType>(null);
 
 // States compartihados
 const [files, setFiles] = useState<File[]>([]);
 const [isProcessing, setIsProcessing] = useState(false);
 const [error, setError] = useState<string | null>(null);
 const fileInputRef = useRef<HTMLInputElement>(null);

 // States específicos por ferramenta
 const [splitRanges, setSplitRanges] = useState<string>('');
 const [password, setPassword] = useState<string>('');

 const resetState = () => {
 setFiles([]);
 setIsProcessing(false);
 setError(null);
 setSplitRanges('');
 setPassword('');
 };

 const handleToolSelect = (tool: ToolType) => {
 resetState();
 setActiveTool(tool);
 };

 const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
 e.preventDefault();
 handleFilesAdded(Array.from(e.dataTransfer.files));
 };
 
 const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
 if (e.target.files) {
 handleFilesAdded(Array.from(e.target.files));
 }
 };

 const handleFilesAdded = (newFiles: File[]) => {
 setError(null);
 if (!activeTool) return;
 
 // Filtros por ferramenta
 const isImageTool = activeTool === 'imgToPdf';
 const validExtensions = isImageTool ? ['image/png', 'image/jpeg', 'image/jpg'] : ['application/pdf'];
 
 const validFiles = newFiles.filter(f => validExtensions.includes(f.type));
 
 if (validFiles.length < newFiles.length) {
 setError(`Alguns arquivos foram ignorados. Formatos suportados: ${isImageTool ? 'PNG/JPEG' : 'PDF'}.`);
 }

 if (activeTool === 'split' || activeTool === 'protect') {
 if (validFiles.length > 0) setFiles([validFiles[0]]); // Só permite 1
 } else {
 setFiles(prev => [...prev, ...validFiles]);
 }
 };

 const removeFile = (index: number) => {
 setFiles(prev => prev.filter((_, i) => i !== index));
 };

 const processMerge = async () => {
 if (files.length < 2) {
 setError("Selecione pelo menos 2 arquivos para juntar.");
 return;
 }
 try {
 setIsProcessing(true);
 const mergedPdf = await PDFDocument.create();
 
 for (const file of files) {
 const fileBuffer = await file.arrayBuffer();
 const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
 const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
 copiedPages.forEach((page) => {
 mergedPdf.addPage(page);
 });
 }
 
 const mergedPdfFile = await mergedPdf.save();
 downloadBlob(mergedPdfFile, 'calc_arquivos_juntos.pdf', 'application/pdf');
 } catch (err: any) {
 setError("Erro ao juntar PDFs: " + err.message);
 } finally {
 setIsProcessing(false);
 }
 };

 const processSplit = async () => {
 if (files.length !== 1) {
 setError("Selecione 1 arquivo para dividir."); return;
 }
 if (!splitRanges.trim()) {
 setError("Informe os intervalos ou digite '*' para extrair todas as páginas."); return;
 }

 try {
 setIsProcessing(true);
 const fileBuffer = await files[0].arrayBuffer();
 const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
 const totalPages = pdf.getPageCount();

 // Parseia os ranges. Ex: "1-3, 5, 7" -> ou "*" para todas independentes
 let rangesToExtract: number[][] = [];
 const rawInput = splitRanges.replace(/\s+/g, '');
 
 if (rawInput === '*') {
 for(let i=0; i<totalPages; i++) rangesToExtract.push([i]);
 } else {
 const parts = rawInput.split(',');
 for (const p of parts) {
 if (p.includes('-')) {
 const [startRaw, endRaw] = p.split('-');
 const start = parseInt(startRaw);
 const end = parseInt(endRaw);
 if (start > 0 && end >= start && start <= totalPages) {
 const range = [];
 for(let k=start-1; k <= Math.min(end, totalPages)-1; k++) range.push(k);
 rangesToExtract.push(range);
 }
 } else {
 const page = parseInt(p);
 if (page > 0 && page <= totalPages) rangesToExtract.push([page-1]);
 }
 }
 }

 if (rangesToExtract.length === 0) {
 setError("Nenhum intervalo válido para extracão."); return;
 }

 if (rangesToExtract.length === 1) {
 // Se for só 1 pdf resultante, envia direto
 const newPdf = await PDFDocument.create();
 const copiedPages = await newPdf.copyPages(pdf, rangesToExtract[0]);
 copiedPages.forEach(p => newPdf.addPage(p));
 downloadBlob(await newPdf.save(), 'calc_extraido.pdf', 'application/pdf');
 } else {
 // Vários, cria um zip
 const zip = new JSZip();
 for(let i=0; i < rangesToExtract.length; i++) {
 const newPdf = await PDFDocument.create();
 const copiedPages = await newPdf.copyPages(pdf, rangesToExtract[i]);
 copiedPages.forEach(p => newPdf.addPage(p));
 const pdfBytes = await newPdf.save();
 zip.file(`calc_extraido_parte_${i+1}.pdf`, pdfBytes);
 }
 const zipBlob = await zip.generateAsync({ type: 'blob' });
 const url = URL.createObjectURL(zipBlob);
 const link = document.createElement("a");
 link.href = url; link.download = 'calc_pdfs_divididos.zip'; link.click();
 URL.revokeObjectURL(url);
 }
 } catch (err: any) {
 setError("Erro ao dividir PDF: " + err.message);
 } finally {
 setIsProcessing(false);
 }
 };

 const processProtect = async () => {
 if (files.length !== 1 || !password.trim()) {
 setError("Selecione um arquivo e informe uma senha de proteção válida."); return;
 }
 setError("Proteção com senha para PDFs existentes ainda não é suportada com segurança no navegador. O recurso foi bloqueado para não baixar um arquivo sem senha.");
 };

 const processImgToPdf = async () => {
 if (files.length === 0) {
 setError("Selecione pelo menos 1 imagem."); return;
 }
 try {
 setIsProcessing(true);
 const pdf = await PDFDocument.create();
 
 for (const file of files) {
 const fileBuffer = await file.arrayBuffer();
 let imageToEmbed;
 
 if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
 imageToEmbed = await pdf.embedJpg(fileBuffer);
 } else if (file.type === 'image/png') {
 imageToEmbed = await pdf.embedPng(fileBuffer);
 } else {
 continue;
 }

 const dims = imageToEmbed.scale(1);
 const page = pdf.addPage([dims.width, dims.height]);
 page.drawImage(imageToEmbed, {
 x: 0, y: 0, width: dims.width, height: dims.height,
 });
 }

 await pdf.setTitle("Imagens Convertidas");
 const pdfBytes = await pdf.save();
 downloadBlob(pdfBytes, 'calc_imagens.pdf', 'application/pdf');
 } catch (err: any) {
 setError("Erro ao converter imagens para PDF: " + err.message);
 } finally {
 setIsProcessing(false);
 }
 };

 const handleExecute = () => {
 switch(activeTool) {
 case 'merge': return processMerge();
 case 'split': return processSplit();
 case 'protect': return processProtect();
 case 'imgToPdf': return processImgToPdf();
 }
 };

 const downloadBlob = (bytes: Uint8Array, fileName: string, type: string) => {
 const blob = new Blob([bytes as any], { type });
 const url = URL.createObjectURL(blob);
 const link = document.createElement('a');
 link.href = url;
 link.download = fileName;
 document.body.appendChild(link);
 link.click();
 document.body.removeChild(link);
 URL.revokeObjectURL(url);
 };

 const UI_TOOLS = [
 { id: 'merge', title: 'Juntar PDFs', icon: Layers, desc: 'Mesclar múltiplos arquivos em 1 único arquivo.', badge: null },
 { id: 'split', title: 'Dividir PDFs', icon: SplitSquareHorizontal, desc: 'Extrair páginas ou dividir documento.', badge: null },
 { id: 'protect', title: 'Proteger PDF', icon: Lock, desc: 'Adicionar senha de proteção contra visualização e edição.', badge: null },
 { id: 'imgToPdf', title: 'Imagem para PDF', icon: ImageIcon, desc: 'Converter JPEGs ou PNGs para PDF multipáginas.', badge: null },
 ] as const;

 return (
 <div className="max-w-5xl mx-auto pb-10">
 {/* Header */}
 <div className="flex items-center gap-4 mb-2">
 <button onClick={() => activeTool ? setActiveTool(null) : onNavigate('dashboard')} className="p-2 hover:bg-slate-200 rounded-xl transition-colors">
 <ArrowLeft size={20} className="text-slate-600" />
 </button>
 <div>
 <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
 Ferramentas de PDF 
 {activeTool && <span className="text-slate-400 font-medium">/ {UI_TOOLS.find(t => t.id === activeTool)?.title}</span>}
 </h2>
 </div>
 </div>
 <p className="text-slate-500 text-sm ml-14 mb-8">Utilitários rápidos para escritório rodando localmente de forma segura.</p>

 {!activeTool ? (
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
 {UI_TOOLS.map(tool => (
 <div 
 key={tool.id} 
 onClick={() => handleToolSelect(tool.id as ToolType)}
 className="bg-white border text-center border-slate-200 p-8 rounded-xl shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer group flex flex-col items-center"
 >
 <div className="w-16 h-16 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 mb-5 group-hover:scale-110 transition-transform">
 <tool.icon size={32} />
 </div>
 <h3 className="text-lg font-bold text-slate-800">{tool.title}</h3>
 <p className="text-xs text-slate-500 mt-2 mb-6 h-8 flex items-center justify-center">{tool.desc}</p>
 <button className="w-full bg-slate-50 text-slate-700 font-bold py-2 rounded-xl border border-slate-200 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600 transition-colors">
 Começar
 </button>
 </div>
 ))}
 </div>
 ) : (
 <div className="bg-white border border-slate-200 p-8 rounded-xl shadow-sm">
 
 <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 flex items-start gap-3 mb-8">
 <Lock size={18} className="text-emerald-600 mt-0.5 shrink-0" />
 <div>
 <p className="text-sm font-bold text-emerald-800">Processamento Seguro & Local</p>
 <p className="text-xs text-emerald-700 leading-relaxed mt-0.5">Seus arquivos e informações não saem do seu navegador e não são armazenados em nuvem. Toda modificação ocorre na memória da sua máquina, garantindo 100% de privacidade LGPD.</p>
 </div>
 </div>

 {/* Painel Drag & Drop */}
 <div 
 onDragOver={(e) => e.preventDefault()}
 onDrop={handleFileDrop}
 className="w-full h-48 border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/50 transition-colors rounded-xl flex flex-col items-center justify-center cursor-pointer mb-6"
 onClick={() => fileInputRef.current?.click()}
 >
 <UploadCloud size={40} className="text-slate-400 mb-4" />
 <p className="text-sm font-bold text-slate-700">Clique para selecionar ou arraste os arquivos aqui</p>
 <p className="text-xs text-slate-400 font-medium mt-2">Suporte a {activeTool === 'imgToPdf' ? 'PNG, JPG' : 'PDF'}</p>
 <input 
 ref={fileInputRef} type="file" multiple={activeTool !== 'split' && activeTool !== 'protect'}
 accept={activeTool === 'imgToPdf' ? 'image/png, image/jpeg' : 'application/pdf'} 
 className="hidden" onChange={handleFileSelect} 
 />
 </div>

 {error && <div className="p-3 bg-red-50 text-red-600 text-xs font-bold rounded-xl mb-6">{error}</div>}

 {/* Lista de Arquivos */}
 {files.length > 0 && (
 <div className="space-y-2 mb-8">
 <h4 className="text-xs font-bold text-slate-500 ">Arquivos em Fila ({files.length})</h4>
 {files.map((file, idx) => (
 <div key={idx} className="flex justify-between items-center p-3 bg-slate-50 border border-slate-200 rounded-xl">
 <div className="flex items-center gap-3 overflow-hidden">
 <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
 {activeTool === 'imgToPdf' ? <ImageIcon size={14} className="text-blue-600" /> : <FileText size={14} className="text-blue-600" />}
 </div>
 <p className="text-sm font-semibold truncate text-slate-700">{file.name}</p>
 </div>
 <button onClick={() => removeFile(idx)} className="p-1.5 text-slate-400 hover:bg-slate-200 hover:text-red-500 rounded-lg transition-colors"><X size={16} /></button>
 </div>
 ))}
 </div>
 )}

 {/* Configurações Específicas */}
 {files.length > 0 && activeTool === 'split' && (
 <div className="mb-8 bg-slate-50 p-5 border border-slate-200 rounded-xl">
 <label className="block text-xs font-bold text-slate-700 mb-3">Informar Intervalo(s) de Páginas a manter</label>
 <input 
 type="text" value={splitRanges} onChange={(e) => setSplitRanges(e.target.value)}
 placeholder="Ex: 1-5, 8, 11-13 (Ou * para exportar como ZIP página por página)" 
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none" 
 />
 <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1"><LayoutTemplate size={12}/> Páginas contadas a partir de 1. Utilize vírgula para partes separadas.</p>
 </div>
 )}

 {files.length > 0 && activeTool === 'protect' && (
 <div className="mb-8 bg-slate-50 p-5 border border-slate-200 rounded-xl">
 <label className="block text-xs font-bold text-slate-700 mb-3">Definir Senha de Segurança</label>
 <input 
 type="password" value={password} onChange={(e) => setPassword(e.target.value)}
 placeholder="Digite a senha de proteção do arquivo" 
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none" 
 />
 </div>
 )}

 {/* Botão de Ação */}
 <div className="flex justify-end pt-4 border-t border-slate-100">
 <button 
 onClick={handleExecute} disabled={isProcessing || files.length === 0}
 className={`px-8 py-3 rounded-xl font-bold text-white transition-all shadow-md shadow-blue-500/20 ${
 isProcessing || files.length === 0 ? 'bg-slate-400 cursor-not-allowed opacity-70' : 'bg-blue-600 hover:bg-blue-700'
 }`}
 >
 {isProcessing ? 'Processando Documento...' : 'Extrair e Baixar Resultado'}
 </button>
 </div>
 </div>
 )}

 </div>
 );
}
