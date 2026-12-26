import React, { useState, useRef } from 'react';
import PageHelp from './PageHelp';
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  Layers,
  SplitSquareHorizontal,
  Lock,
  Image as ImageIcon,
  UploadCloud,
  X,
  LayoutTemplate,
  Minimize2,
  FileImage,
  RotateCw,
  RotateCcw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  FileCode2,
  FileSpreadsheet,
  ShieldCheck,
} from 'lucide-react';
import { Page } from '../types';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import {
  compressPdfFile,
  convertPdfToImages,
  downloadBlobFile,
  formatBytes,
  generatePdfThumbnails,
  organizePdfPages,
  parsePageRanges,
  stripExtension,
  type CompressionLevel,
  type PageThumbnailItem,
} from '../utils/pdfToolsHelper';
import { XmlNfeTool } from './tools/XmlNfeTool';
import { CsvCleanerTool } from './tools/CsvCleanerTool';
import { BatchValidatorTool } from './tools/BatchValidatorTool';

interface FerramentasPdfProps {
  onNavigate: (page: Page) => void;
}

type ToolType =
  | 'merge'
  | 'split'
  | 'compress'
  | 'pdfToImg'
  | 'organize'
  | 'imgToPdf'
  | 'protect'
  | 'nfeXml'
  | 'csvCleaner'
  | 'batchValidator'
  | null;

type ToolCategory = 'all' | 'pdf' | 'fiscal' | 'data';

const SINGLE_FILE_TOOLS = new Set<ToolType>(['split', 'protect', 'compress', 'pdfToImg', 'organize']);
const CUSTOM_PANEL_TOOLS = new Set<ToolType>(['nfeXml', 'csvCleaner', 'batchValidator']);

interface CompressionSummary {
  originalSize: number;
  finalSize: number;
  usedOriginalFallback: boolean;
}

interface ProgressState {
  current: number;
  total: number;
  label: string;
}

export function FerramentasPdf({ onNavigate }: FerramentasPdfProps) {
  const [activeTool, setActiveTool] = useState<ToolType>(null);
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory>('all');

  // States compartilhados das ferramentas de PDF
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // States específicos: Dividir / Proteger
  const [splitRanges, setSplitRanges] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  // States específicos: Comprimir PDF
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>('balanced');
  const [compressionSummary, setCompressionSummary] = useState<CompressionSummary | null>(null);

  // States específicos: PDF para Imagem
  const [imageFormat, setImageFormat] = useState<'jpeg' | 'png'>('jpeg');
  const [imageDpi, setImageDpi] = useState<number>(150);
  const [pdfToImgRanges, setPdfToImgRanges] = useState<string>('');

  // States específicos: Organizar / Girar Páginas
  const [organizedPages, setOrganizedPages] = useState<PageThumbnailItem[]>([]);
  const [originalPages, setOriginalPages] = useState<PageThumbnailItem[]>([]);
  const [isLoadingThumbnails, setIsLoadingThumbnails] = useState(false);
  const [draggedPageIndex, setDraggedPageIndex] = useState<number | null>(null);
  const [dragOverPageIndex, setDragOverPageIndex] = useState<number | null>(null);

  const resetState = () => {
    setFiles([]);
    setIsProcessing(false);
    setError(null);
    setProgress(null);
    setSplitRanges('');
    setPassword('');
    setCompressionLevel('balanced');
    setCompressionSummary(null);
    setImageFormat('jpeg');
    setImageDpi(150);
    setPdfToImgRanges('');
    setOrganizedPages([]);
    setOriginalPages([]);
    setIsLoadingThumbnails(false);
    setDraggedPageIndex(null);
    setDragOverPageIndex(null);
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
      e.target.value = '';
    }
  };

  const loadOrganizerThumbnails = async (file: File) => {
    try {
      setIsLoadingThumbnails(true);
      setOrganizedPages([]);
      setOriginalPages([]);
      setProgress({ current: 0, total: 1, label: 'Gerando miniaturas das páginas...' });
      const items = await generatePdfThumbnails(file, (done, total) => {
        setProgress({ current: done, total, label: `Renderizando miniatura ${done} de ${total}...` });
      });
      setOrganizedPages(items);
      setOriginalPages(items);
    } catch (err: any) {
      setError('Erro ao ler páginas do PDF: ' + (err?.message || 'arquivo inválido ou protegido.'));
    } finally {
      setIsLoadingThumbnails(false);
      setProgress(null);
    }
  };

  const isValidFileForTool = (file: File, isImageTool: boolean): boolean => {
    if (isImageTool) {
      return (
        ['image/png', 'image/jpeg', 'image/jpg'].includes(file.type) ||
        /\.(png|jpe?g)$/i.test(file.name)
      );
    }
    return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  };

  const handleFilesAdded = (newFiles: File[]) => {
    setError(null);
    setCompressionSummary(null);
    if (!activeTool) return;

    const isImageTool = activeTool === 'imgToPdf';
    const validFiles = newFiles.filter((f) => isValidFileForTool(f, isImageTool));

    if (validFiles.length < newFiles.length) {
      setError(`Alguns arquivos foram ignorados. Formatos suportados: ${isImageTool ? 'PNG/JPEG' : 'PDF'}.`);
    }

    if (SINGLE_FILE_TOOLS.has(activeTool)) {
      if (validFiles.length > 0) {
        const selected = validFiles[0];
        setFiles([selected]);
        if (activeTool === 'organize') {
          void loadOrganizerThumbnails(selected);
        }
      }
    } else {
      setFiles((prev) => [...prev, ...validFiles]);
    }
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setCompressionSummary(null);
    if (activeTool === 'organize') {
      setOrganizedPages([]);
      setOriginalPages([]);
    }
  };

  const downloadBlob = (bytes: Uint8Array, fileName: string, type: string) => {
    downloadBlobFile(new Blob([bytes as any], { type }), fileName);
  };

  const processMerge = async () => {
    if (files.length < 2) {
      setError('Selecione pelo menos 2 arquivos para juntar.');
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
      setError('Erro ao juntar PDFs: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const processSplit = async () => {
    if (files.length !== 1) {
      setError('Selecione 1 arquivo para dividir.');
      return;
    }
    if (!splitRanges.trim()) {
      setError("Informe os intervalos ou digite '*' para extrair todas as páginas.");
      return;
    }

    try {
      setIsProcessing(true);
      const fileBuffer = await files[0].arrayBuffer();
      const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
      const totalPages = pdf.getPageCount();
      const rangesToExtract = parsePageRanges(splitRanges, totalPages);

      if (rangesToExtract.length === 0) {
        setError('Nenhum intervalo válido para extração.');
        return;
      }

      if (rangesToExtract.length === 1) {
        const newPdf = await PDFDocument.create();
        const copiedPages = await newPdf.copyPages(pdf, rangesToExtract[0]);
        copiedPages.forEach((p) => newPdf.addPage(p));
        downloadBlob(await newPdf.save(), 'calc_extraido.pdf', 'application/pdf');
      } else {
        const zip = new JSZip();
        for (let i = 0; i < rangesToExtract.length; i++) {
          const newPdf = await PDFDocument.create();
          const copiedPages = await newPdf.copyPages(pdf, rangesToExtract[i]);
          copiedPages.forEach((p) => newPdf.addPage(p));
          const pdfBytes = await newPdf.save();
          zip.file(`calc_extraido_parte_${i + 1}.pdf`, pdfBytes);
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        downloadBlobFile(zipBlob, 'calc_pdfs_divididos.zip');
      }
    } catch (err: any) {
      setError('Erro ao dividir PDF: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const processCompress = async () => {
    if (files.length !== 1) {
      setError('Selecione 1 arquivo PDF para comprimir.');
      return;
    }
    try {
      setIsProcessing(true);
      setError(null);
      setCompressionSummary(null);
      const file = files[0];
      const result = await compressPdfFile(file, compressionLevel, (done, total) => {
        setProgress({ current: done, total, label: `Otimizando página ${done} de ${total}...` });
      });

      setCompressionSummary({
        originalSize: result.originalSize,
        finalSize: result.finalSize,
        usedOriginalFallback: result.usedOriginalFallback,
      });

      const baseName = stripExtension(file.name);
      downloadBlob(result.bytes, `${baseName}_otimizado.pdf`, 'application/pdf');
    } catch (err: any) {
      setError('Erro ao comprimir PDF: ' + (err?.message || 'falha no processamento.'));
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const processPdfToImg = async () => {
    if (files.length !== 1) {
      setError('Selecione 1 arquivo PDF para converter em imagens.');
      return;
    }
    try {
      setIsProcessing(true);
      setError(null);
      const file = files[0];
      const images = await convertPdfToImages(
        file,
        {
          format: imageFormat,
          dpi: imageDpi,
          pageRanges: pdfToImgRanges,
        },
        (done, total) => {
          setProgress({ current: done, total, label: `Convertendo página ${done} de ${total}...` });
        }
      );

      if (images.length === 1) {
        downloadBlobFile(images[0].blob, images[0].fileName);
      } else {
        const zip = new JSZip();
        images.forEach((img) => {
          zip.file(img.fileName, img.blob);
        });
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const baseName = stripExtension(file.name);
        downloadBlobFile(zipBlob, `${baseName}_imagens.zip`);
      }
    } catch (err: any) {
      setError('Erro ao converter PDF para imagem: ' + (err?.message || 'falha no processamento.'));
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const processOrganize = async () => {
    if (files.length !== 1 || organizedPages.length === 0) {
      setError('Carregue um PDF válido e mantenha pelo menos 1 página.');
      return;
    }
    try {
      setIsProcessing(true);
      setError(null);
      const file = files[0];
      const outputBytes = await organizePdfPages(
        file,
        organizedPages.map((p) => ({
          originalIndex: p.originalIndex,
          addedRotation: p.addedRotation,
        }))
      );
      const baseName = stripExtension(file.name);
      downloadBlob(outputBytes, `${baseName}_organizado.pdf`, 'application/pdf');
    } catch (err: any) {
      setError('Erro ao salvar PDF organizado: ' + (err?.message || 'falha no processamento.'));
    } finally {
      setIsProcessing(false);
    }
  };

  const processProtect = async () => {
    if (files.length !== 1 || !password.trim()) {
      setError('Selecione um arquivo e informe uma senha de proteção válida.');
      return;
    }
    setError(
      'Proteção com senha para PDFs existentes ainda não é suportada com segurança no navegador. O recurso foi bloqueado para não baixar um arquivo sem senha.'
    );
  };

  const processImgToPdf = async () => {
    if (files.length === 0) {
      setError('Selecione pelo menos 1 imagem.');
      return;
    }
    try {
      setIsProcessing(true);
      const pdf = await PDFDocument.create();

      for (const file of files) {
        const fileBuffer = await file.arrayBuffer();
        let imageToEmbed;

        if (file.type === 'image/jpeg' || file.type === 'image/jpg' || /\.jpe?g$/i.test(file.name)) {
          imageToEmbed = await pdf.embedJpg(fileBuffer);
        } else if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
          imageToEmbed = await pdf.embedPng(fileBuffer);
        } else {
          continue;
        }

        const dims = imageToEmbed.scale(1);
        const page = pdf.addPage([dims.width, dims.height]);
        page.drawImage(imageToEmbed, {
          x: 0,
          y: 0,
          width: dims.width,
          height: dims.height,
        });
      }

      await pdf.setTitle('Imagens Convertidas');
      const pdfBytes = await pdf.save();
      downloadBlob(pdfBytes, 'calc_imagens.pdf', 'application/pdf');
    } catch (err: any) {
      setError('Erro ao converter imagens para PDF: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Manipulações de páginas no Organizar / Girar
  const rotatePage = (index: number, delta: number) => {
    setOrganizedPages((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, addedRotation: (((item.addedRotation + delta) % 360) + 360) % 360 }
          : item
      )
    );
  };

  const rotateAllPages = (delta: number) => {
    setOrganizedPages((prev) =>
      prev.map((item) => ({
        ...item,
        addedRotation: (((item.addedRotation + delta) % 360) + 360) % 360,
      }))
    );
  };

  const movePage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= organizedPages.length || fromIndex === toIndex) return;
    setOrganizedPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const deletePage = (index: number) => {
    if (organizedPages.length <= 1) {
      setError('O documento precisa ter pelo menos 1 página.');
      return;
    }
    setError(null);
    setOrganizedPages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const reversePagesOrder = () => {
    setOrganizedPages((prev) => [...prev].reverse());
  };

  const restoreOriginalPages = () => {
    setError(null);
    setOrganizedPages(originalPages.map((p) => ({ ...p, addedRotation: 0 })));
  };

  const handleExecute = () => {
    switch (activeTool) {
      case 'merge':
        return processMerge();
      case 'split':
        return processSplit();
      case 'compress':
        return processCompress();
      case 'pdfToImg':
        return processPdfToImg();
      case 'organize':
        return processOrganize();
      case 'protect':
        return processProtect();
      case 'imgToPdf':
        return processImgToPdf();
    }
  };

  const getActionButtonLabel = (): string => {
    if (isProcessing) return 'Processando Documento...';
    switch (activeTool) {
      case 'merge':
        return 'Juntar e Baixar PDF';
      case 'split':
        return 'Extrair e Baixar Resultado';
      case 'compress':
        return 'Comprimir e Baixar PDF';
      case 'pdfToImg':
        return 'Converter e Baixar Imagens';
      case 'organize':
        return 'Salvar PDF Organizado';
      case 'imgToPdf':
        return 'Gerar e Baixar PDF';
      case 'protect':
        return 'Proteger e Baixar PDF';
      default:
        return 'Extrair e Baixar Resultado';
    }
  };

  const CATEGORIES: Array<{ id: ToolCategory; label: string }> = [
    { id: 'all', label: 'Todas (10)' },
    { id: 'pdf', label: 'Documentos PDF (7)' },
    { id: 'fiscal', label: 'Fiscal & XML (1)' },
    { id: 'data', label: 'Dados & Validadores (2)' },
  ];

  const UI_TOOLS = [
    {
      id: 'nfeXml',
      category: 'fiscal' as const,
      title: 'Leitor de XML (NF-e / NFC-e)',
      icon: FileCode2,
      desc: 'Inspecionar notas, resumo por CFOP/NCM, impostos e exportar para Excel (CSV).',
      badge: 'Novo',
    },
    {
      id: 'csvCleaner',
      category: 'data' as const,
      title: 'Higienizador CSV para Excel',
      icon: FileSpreadsheet,
      desc: 'Corrigir acentuação (ANSI/UTF-8) e separadores de relatórios para o Excel.',
      badge: 'Novo',
    },
    {
      id: 'batchValidator',
      category: 'data' as const,
      title: 'Validador CPF / CNPJ / Chave',
      icon: ShieldCheck,
      desc: 'Validar CPF, CNPJ (inclusive alfanumérico) e Chave NF-e em lote.',
      badge: 'Novo',
    },
    {
      id: 'merge',
      category: 'pdf' as const,
      title: 'Juntar PDFs',
      icon: Layers,
      desc: 'Mesclar múltiplos arquivos em 1 único arquivo.',
      badge: null,
    },
    {
      id: 'split',
      category: 'pdf' as const,
      title: 'Dividir PDFs',
      icon: SplitSquareHorizontal,
      desc: 'Extrair páginas ou dividir documento.',
      badge: null,
    },
    {
      id: 'compress',
      category: 'pdf' as const,
      title: 'Comprimir / Otimizar PDF',
      icon: Minimize2,
      desc: 'Reduzir o tamanho de guias e anexos para envio em portais.',
      badge: 'Novo',
    },
    {
      id: 'pdfToImg',
      category: 'pdf' as const,
      title: 'PDF para Imagem',
      icon: FileImage,
      desc: 'Converter páginas de documentos PDF em JPG ou PNG.',
      badge: 'Novo',
    },
    {
      id: 'organize',
      category: 'pdf' as const,
      title: 'Organizar / Girar Páginas',
      icon: RotateCw,
      desc: 'Reordenar, girar (90°/180°) ou excluir páginas de um PDF.',
      badge: 'Novo',
    },
    {
      id: 'imgToPdf',
      category: 'pdf' as const,
      title: 'Imagem para PDF',
      icon: ImageIcon,
      desc: 'Converter JPEGs ou PNGs para PDF multipáginas.',
      badge: null,
    },
    {
      id: 'protect',
      category: 'pdf' as const,
      title: 'Proteger PDF',
      icon: Lock,
      desc: 'Adicionar senha de proteção contra visualização e edição.',
      badge: null,
    },
  ] as const;

  const visibleTools =
    selectedCategory === 'all' ? UI_TOOLS : UI_TOOLS.filter((tool) => tool.category === selectedCategory);

  const isActionDisabled =
    isProcessing ||
    isLoadingThumbnails ||
    files.length === 0 ||
    (activeTool === 'organize' && organizedPages.length === 0);

  const savedPercent =
    compressionSummary && compressionSummary.originalSize > 0
      ? Math.max(
          0,
          Math.round(
            ((compressionSummary.originalSize - compressionSummary.finalSize) /
              compressionSummary.originalSize) *
              100
          )
        )
      : 0;

  return (
    <div className="max-w-5xl mx-auto pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 mb-1.5">
        <button
          onClick={() => (activeTool ? handleToolSelect(null) : onNavigate('dashboard'))}
          className="p-2 hover:bg-[var(--m3-surface-container)] rounded-full transition-colors border border-[var(--m3-outline-variant)] bg-[var(--m3-surface-lowest)]"
        >
          <ArrowLeft size={18} className="text-[var(--m3-on-surface-variant)]" />
        </button>
        <div>
          <div className="flex items-center gap-2"><h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)] flex items-center gap-2">
            Utilitários de Escritório
            {activeTool && (
              <span className="text-[var(--m3-on-surface-variant)] font-medium text-base">
                / {UI_TOOLS.find((t) => t.id === activeTool)?.title}
              </span>
            )}
          </h2><PageHelp title="Utilitários de Escritório" description="Ferramentas para tratar PDFs, XMLs e outros arquivos da rotina contábil diretamente no navegador." items={["Escolha a ferramenta conforme o tipo de arquivo.", "Os processamentos locais preservam a privacidade dos documentos.", "Confira o arquivo gerado antes de compartilhar ou arquivar."]} /></div>
        </div>
      </div>
      <p className="text-[var(--m3-on-surface-variant)] text-[13px] ml-12 mb-5">
        Central de ferramentas para rotina contábil, fiscal e DP rodando localmente no navegador com total privacidade.
      </p>

      {!activeTool ? (
        <div className="space-y-5">
          {/* Filtros de Categoria */}
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setSelectedCategory(category.id)}
                  className={active ? 'm3-pill-active text-xs px-4 py-1.5' : 'm3-pill text-xs px-4 py-1.5'}
                >
                  {category.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleTools.map((tool) => (
              <div
                key={tool.id}
                onClick={() => handleToolSelect(tool.id as ToolType)}
                className="relative bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.07)] rounded-2xl p-6 text-left transition-all cursor-pointer group flex flex-col"
              >
                <div className="w-12 h-12 rounded-2xl bg-[var(--m3-primary-container)]/75 flex items-center justify-center text-[var(--m3-on-primary-container)] mb-4 group-hover:bg-[var(--m3-primary-container)] transition-colors">
                  <tool.icon size={24} />
                </div>
                <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)] group-hover:text-[var(--m3-primary)] transition-colors">
                  {tool.title}
                </h3>
                <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1.5 mb-5 leading-relaxed line-clamp-2">
                  {tool.desc}
                </p>
                <div className="mt-auto pt-4 border-t border-[#f1f5f9] flex items-center justify-between w-full">
                  <span className="text-xs font-semibold text-[var(--m3-on-surface-variant)] group-hover:text-[var(--m3-primary)] transition-colors">
                    Começar
                  </span>
                  <ArrowRight size={15} className="text-[var(--m3-primary)] transition-transform duration-200 group-hover:translate-x-1" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="m3-card p-6 md:p-8">
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 flex items-start gap-3 mb-8">
            <Lock size={18} className="text-emerald-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-800">Processamento Seguro & Local</p>
              <p className="text-xs text-emerald-700 leading-relaxed mt-0.5">
                Seus arquivos e informações não saem do seu navegador e não são armazenados em nuvem. Toda
                modificação ocorre na memória da sua máquina, garantindo 100% de privacidade LGPD.
              </p>
            </div>
          </div>

          {CUSTOM_PANEL_TOOLS.has(activeTool) ? (
            <>
              {activeTool === 'nfeXml' && <XmlNfeTool />}
              {activeTool === 'csvCleaner' && <CsvCleanerTool />}
              {activeTool === 'batchValidator' && <BatchValidatorTool />}
            </>
          ) : (
            <>
              {/* Painel Drag & Drop */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                className="w-full h-44 border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/50 transition-colors rounded-xl flex flex-col items-center justify-center cursor-pointer mb-6"
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadCloud size={40} className="text-slate-400 mb-3" />
                <p className="text-sm font-bold text-slate-700">
                  Clique para selecionar ou arraste {SINGLE_FILE_TOOLS.has(activeTool) ? 'o arquivo' : 'os arquivos'} aqui
                </p>
                <p className="text-xs text-slate-400 font-medium mt-2">
                  Suporte a {activeTool === 'imgToPdf' ? 'PNG, JPG' : 'PDF'}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple={!SINGLE_FILE_TOOLS.has(activeTool)}
                  accept={activeTool === 'imgToPdf' ? 'image/png, image/jpeg' : 'application/pdf'}
                  className="hidden"
                  onChange={handleFileSelect}
                />
              </div>

              {error && <div className="p-3 bg-red-50 text-red-600 text-xs font-bold rounded-xl mb-6">{error}</div>}

              {/* Barra de Progresso */}
              {progress && (
                <div className="mb-6 p-4 bg-blue-50 border border-blue-100 rounded-xl">
                  <div className="flex items-center justify-between text-xs font-bold text-blue-800 mb-2">
                    <span>{progress.label}</span>
                    <span>
                      {progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-200"
                      style={{
                        width: `${progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Lista de Arquivos */}
              {files.length > 0 && (
                <div className="space-y-2 mb-8">
                  <h4 className="text-xs font-bold text-slate-500">Arquivos em Fila ({files.length})</h4>
                  {files.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex justify-between items-center p-3 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                          {activeTool === 'imgToPdf' ? (
                            <ImageIcon size={14} className="text-blue-600" />
                          ) : (
                            <FileText size={14} className="text-blue-600" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate text-slate-700">{file.name}</p>
                          <p className="text-[11px] text-slate-400 font-medium">{formatBytes(file.size)}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => removeFile(idx)}
                        className="p-1.5 text-slate-400 hover:bg-slate-200 hover:text-red-500 rounded-lg transition-colors"
                        title="Remover arquivo"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Configurações Específicas: Dividir PDF */}
              {files.length > 0 && activeTool === 'split' && (
                <div className="mb-8 bg-slate-50 p-5 border border-slate-200 rounded-xl">
                  <label className="block text-xs font-bold text-slate-700 mb-3">
                    Informar Intervalo(s) de Páginas a manter
                  </label>
                  <input
                    type="text"
                    value={splitRanges}
                    onChange={(e) => setSplitRanges(e.target.value)}
                    placeholder="Ex: 1-5, 8, 11-13 (Ou * para exportar como ZIP página por página)"
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                  />
                  <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1">
                    <LayoutTemplate size={12} /> Páginas contadas a partir de 1. Utilize vírgula para partes separadas.
                  </p>
                </div>
              )}

              {/* Configurações Específicas: Proteger PDF */}
              {files.length > 0 && activeTool === 'protect' && (
                <div className="mb-8 bg-slate-50 p-5 border border-slate-200 rounded-xl">
                  <label className="block text-xs font-bold text-slate-700 mb-3">Definir Senha de Segurança</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite a senha de proteção do arquivo"
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                  />
                </div>
              )}

              {/* Configurações Específicas: Comprimir / Otimizar PDF */}
              {files.length > 0 && activeTool === 'compress' && (
                <div className="mb-8 space-y-5">
                  <div className="bg-slate-50 p-5 border border-slate-200 rounded-xl">
                    <label className="block text-xs font-bold text-slate-700 mb-3">
                      Nível de Compressão / Otimização
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {[
                        {
                          id: 'balanced' as CompressionLevel,
                          title: 'Equilibrada',
                          badge: 'Recomendado',
                          desc: '150 DPI • Reduz significativamente o tamanho mantendo ótima leitura.',
                        },
                        {
                          id: 'maximum' as CompressionLevel,
                          title: 'Máxima Redução',
                          badge: 'Compacto',
                          desc: '100 DPI • Ideal para anexos pesados em portais e e-mails.',
                        },
                        {
                          id: 'structural' as CompressionLevel,
                          title: 'Sem Perda (Estrutural)',
                          badge: 'Texto Vetorial',
                          desc: 'Mantém texto selecionável e otimiza objetos internos do PDF.',
                        },
                      ].map((option) => {
                        const selected = compressionLevel === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setCompressionLevel(option.id)}
                            className={`text-left p-4 rounded-xl border transition-all ${
                              selected
                                ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/20'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-sm font-bold text-slate-800">{option.title}</span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {option.badge}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 leading-relaxed">{option.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {compressionSummary && (
                    <div
                      className={`p-4 rounded-xl border flex items-start gap-3 ${
                        compressionSummary.usedOriginalFallback
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      {compressionSummary.usedOriginalFallback ? (
                        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                      ) : (
                        <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                      )}
                      <div className="text-xs leading-relaxed">
                        {compressionSummary.usedOriginalFallback ? (
                          <>
                            <p className="font-bold">Arquivo já está otimizado neste nível</p>
                            <p className="mt-0.5">
                              O tamanho original ({formatBytes(compressionSummary.originalSize)}) foi mantido porque a
                              reprocessagem não gerou redução adicional. Tente &quot;Máxima Redução&quot; caso queira
                              diminuir ainda mais.
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-bold">
                              PDF reduzido em {savedPercent}% ({formatBytes(compressionSummary.originalSize)} →{' '}
                              {formatBytes(compressionSummary.finalSize)})
                            </p>
                            <p className="mt-0.5">O download do arquivo otimizado foi iniciado automaticamente.</p>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Configurações Específicas: PDF para Imagem */}
              {files.length > 0 && activeTool === 'pdfToImg' && (
                <div className="mb-8 bg-slate-50 p-5 border border-slate-200 rounded-xl space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-2">Formato de Saída</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setImageFormat('jpeg')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                            imageFormat === 'jpeg'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          JPG (Compacto)
                        </button>
                        <button
                          type="button"
                          onClick={() => setImageFormat('png')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                            imageFormat === 'png'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          PNG (Alta Nitidez)
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-2">Resolução / Qualidade</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { dpi: 96, label: '96 DPI (Leve)' },
                          { dpi: 150, label: '150 DPI (Padrão)' },
                          { dpi: 220, label: '220 DPI (Alta)' },
                        ].map((preset) => (
                          <button
                            key={preset.dpi}
                            type="button"
                            onClick={() => setImageDpi(preset.dpi)}
                            className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border transition-all ${
                              imageDpi === preset.dpi
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      Páginas para converter (opcional)
                    </label>
                    <input
                      type="text"
                      value={pdfToImgRanges}
                      onChange={(e) => setPdfToImgRanges(e.target.value)}
                      placeholder="Deixe vazio para converter todas as páginas, ou informe ex: 1-3, 5"
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                    />
                    <p className="text-[10px] text-slate-500 mt-2">
                      Se houver mais de 1 página selecionada, todas serão baixadas juntas em um arquivo .ZIP.
                    </p>
                  </div>
                </div>
              )}

              {/* Área Interativa: Organizar / Girar Páginas */}
              {files.length > 0 && activeTool === 'organize' && (
                <div className="mb-8 bg-slate-50 p-5 border border-slate-200 rounded-xl">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-200">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">
                        Páginas do Documento ({organizedPages.length})
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Arraste os cartões ou use as setas para reordenar, gire individualmente ou remova páginas.
                      </p>
                    </div>

                    {organizedPages.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => rotateAllPages(-90)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 transition-colors"
                        >
                          <RotateCcw size={13} /> Girar todas -90°
                        </button>
                        <button
                          type="button"
                          onClick={() => rotateAllPages(90)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 transition-colors"
                        >
                          <RotateCw size={13} /> Girar todas +90°
                        </button>
                        <button
                          type="button"
                          onClick={reversePagesOrder}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 transition-colors"
                        >
                          <ArrowLeftRight size={13} /> Inverter ordem
                        </button>
                        <button
                          type="button"
                          onClick={restoreOriginalPages}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-300 transition-colors"
                        >
                          <RefreshCw size={13} /> Restaurar
                        </button>
                      </div>
                    )}
                  </div>

                  {isLoadingThumbnails ? (
                    <div className="py-12 text-center text-xs font-semibold text-slate-500">
                      Carregando pré-visualização das páginas...
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                      {organizedPages.map((pageItem, idx) => {
                        const isDragging = draggedPageIndex === idx;
                        const isDragTarget = dragOverPageIndex === idx && draggedPageIndex !== idx;

                        return (
                          <div
                            key={pageItem.id}
                            draggable
                            onDragStart={() => setDraggedPageIndex(idx)}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverPageIndex !== idx) setDragOverPageIndex(idx);
                            }}
                            onDragLeave={() => {
                              if (dragOverPageIndex === idx) setDragOverPageIndex(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (draggedPageIndex !== null) {
                                movePage(draggedPageIndex, idx);
                              }
                              setDraggedPageIndex(null);
                              setDragOverPageIndex(null);
                            }}
                            onDragEnd={() => {
                              setDraggedPageIndex(null);
                              setDragOverPageIndex(null);
                            }}
                            className={`bg-white border rounded-xl p-3 flex flex-col transition-all cursor-grab active:cursor-grabbing ${
                              isDragging
                                ? 'opacity-50 border-blue-400'
                                : isDragTarget
                                ? 'border-blue-500 ring-2 ring-blue-500/20'
                                : 'border-slate-200 hover:border-blue-300'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2 gap-1">
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold">
                                Pág. {idx + 1}
                              </span>
                              <div className="flex items-center gap-1">
                                {pageItem.originalIndex !== idx && (
                                  <span className="text-[10px] font-medium text-slate-400">
                                    Orig. {pageItem.originalIndex + 1}
                                  </span>
                                )}
                                {pageItem.addedRotation !== 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-bold">
                                    +{pageItem.addedRotation}°
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="h-44 bg-slate-100 rounded-lg flex items-center justify-center overflow-hidden p-2 mb-3">
                              <img
                                src={pageItem.thumbnailUrl}
                                alt={`Página ${pageItem.originalIndex + 1}`}
                                style={{ transform: `rotate(${pageItem.addedRotation}deg)` }}
                                className="max-h-36 max-w-full object-contain shadow-sm bg-white transition-transform duration-200 pointer-events-none select-none"
                              />
                            </div>

                            <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-100 mt-auto">
                              <button
                                type="button"
                                onClick={() => movePage(idx, idx - 1)}
                                disabled={idx === 0}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Mover para esquerda"
                              >
                                <ChevronLeft size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => rotatePage(idx, -90)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                                title="Girar 90° para esquerda"
                              >
                                <RotateCcw size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => rotatePage(idx, 90)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                                title="Girar 90° para direita"
                              >
                                <RotateCw size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => movePage(idx, idx + 1)}
                                disabled={idx === organizedPages.length - 1}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Mover para direita"
                              >
                                <ChevronRight size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => deletePage(idx)}
                                disabled={organizedPages.length <= 1}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Remover página"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Botão de Ação */}
              <div className="flex justify-end pt-4 border-t border-slate-100">
                <button
                  onClick={handleExecute}
                  disabled={isActionDisabled}
                  className={`px-8 py-3 rounded-xl font-bold text-white transition-all shadow-md shadow-blue-500/20 ${
                    isActionDisabled
                      ? 'bg-slate-400 cursor-not-allowed opacity-70'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {getActionButtonLabel()}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
