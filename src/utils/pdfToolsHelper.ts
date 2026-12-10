import { PDFDocument, degrees } from 'pdf-lib';
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let workerConfigured = false;

/**
 * Configures the local pdf.js worker URL once so all rendering runs offline in the browser.
 */
export function ensurePdfJsWorker(): void {
  if (!workerConfigured) {
    GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

/**
 * Loads a File into a pdf.js document proxy using an isolated buffer copy.
 */
export async function loadPdfJsDocument(file: File): Promise<{
  pdfDoc: PDFDocumentProxy;
  dispose: () => Promise<void>;
}> {
  ensurePdfJsWorker();
  const buffer = await file.arrayBuffer();
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;
  return {
    pdfDoc,
    dispose: async () => {
      await pdfDoc.cleanup();
      await loadingTask.destroy();
    },
  };
}

/**
 * Formats byte counts into human-readable Portuguese size strings.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace('.', ',')} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2).replace('.', ',')} MB`;
}

/**
 * Triggers a browser download from a Blob without external requests.
 */
export function downloadBlobFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Removes the trailing file extension from a filename.
 */
export function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '');
}

/**
 * Parses comma-separated 1-based page ranges (e.g. "1-3, 5") or "*" into 0-based page index groups.
 */
export function parsePageRanges(rawInput: string, totalPages: number): number[][] {
  const cleaned = rawInput.replace(/\s+/g, '');
  if (!cleaned) return [];

  if (cleaned === '*') {
    return Array.from({ length: totalPages }, (_, index) => [index]);
  }

  const groups: number[][] = [];
  const parts = cleaned.split(',').filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startRaw, endRaw] = part.split('-');
      const start = Number.parseInt(startRaw, 10);
      const end = Number.parseInt(endRaw, 10);
      if (Number.isInteger(start) && Number.isInteger(end) && start > 0 && end >= start && start <= totalPages) {
        const range: number[] = [];
        for (let page = start - 1; page <= Math.min(end, totalPages) - 1; page++) {
          range.push(page);
        }
        groups.push(range);
      }
    } else {
      const page = Number.parseInt(part, 10);
      if (Number.isInteger(page) && page > 0 && page <= totalPages) {
        groups.push([page - 1]);
      }
    }
  }

  return groups;
}

/**
 * Renders a single pdf.js page onto a fresh offscreen canvas.
 */
export async function renderPdfPageToCanvas(
  page: PDFPageProxy,
  scale: number,
  fillWhite = true
): Promise<HTMLCanvasElement> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  if (fillWhite) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/**
 * Converts a canvas to a Blob using the requested MIME type and quality.
 */
export function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Falha ao gerar imagem a partir da página do PDF.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

export type CompressionLevel = 'structural' | 'balanced' | 'maximum';

export interface CompressionResult {
  bytes: Uint8Array;
  originalSize: number;
  finalSize: number;
  usedOriginalFallback: boolean;
}

const COMPRESSION_PRESETS: Record<Exclude<CompressionLevel, 'structural'>, { dpi: number; quality: number }> = {
  balanced: { dpi: 150, quality: 0.72 },
  maximum: { dpi: 100, quality: 0.52 },
};

/**
 * Compresses or optimizes a PDF locally using either lossless structural rebuild or rasterized JPEG re-encoding.
 */
export async function compressPdfFile(
  file: File,
  level: CompressionLevel,
  onProgress?: (done: number, total: number) => void
): Promise<CompressionResult> {
  const originalBuffer = await file.arrayBuffer();
  const originalSize = originalBuffer.byteLength;

  if (level === 'structural') {
    const srcPdf = await PDFDocument.load(originalBuffer, { ignoreEncryption: true });
    const rebuiltPdf = await PDFDocument.create();
    const total = srcPdf.getPageCount();
    const copiedPages = await rebuiltPdf.copyPages(srcPdf, srcPdf.getPageIndices());
    copiedPages.forEach((page, index) => {
      rebuiltPdf.addPage(page);
      onProgress?.(index + 1, total);
    });
    const bytes = await rebuiltPdf.save({ useObjectStreams: true, addDefaultPage: false });
    if (bytes.byteLength >= originalSize) {
      return {
        bytes: new Uint8Array(originalBuffer),
        originalSize,
        finalSize: originalSize,
        usedOriginalFallback: true,
      };
    }
    return {
      bytes,
      originalSize,
      finalSize: bytes.byteLength,
      usedOriginalFallback: false,
    };
  }

  const preset = COMPRESSION_PRESETS[level];
  const scale = preset.dpi / 72;
  const { pdfDoc, dispose } = await loadPdfJsDocument(file);
  const outPdf = await PDFDocument.create();

  try {
    const total = pdfDoc.numPages;
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      const page = await pdfDoc.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const canvas = await renderPdfPageToCanvas(page, scale, true);
      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', preset.quality);
      const jpegBytes = await jpegBlob.arrayBuffer();

      const embeddedJpg = await outPdf.embedJpg(jpegBytes);
      const outPage = outPdf.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embeddedJpg, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });

      page.cleanup();
      canvas.width = 0;
      canvas.height = 0;
      onProgress?.(pageNumber, total);
    }
  } finally {
    await dispose();
  }

  const bytes = await outPdf.save({ useObjectStreams: true, addDefaultPage: false });
  if (bytes.byteLength >= originalSize) {
    return {
      bytes: new Uint8Array(originalBuffer),
      originalSize,
      finalSize: originalSize,
      usedOriginalFallback: true,
    };
  }

  return {
    bytes,
    originalSize,
    finalSize: bytes.byteLength,
    usedOriginalFallback: false,
  };
}

export interface RenderedPdfImage {
  pageNumber: number;
  blob: Blob;
  fileName: string;
}

/**
 * Renders selected 1-based page numbers from a PDF into JPG or PNG blobs.
 */
export async function convertPdfToImages(
  file: File,
  options: {
    format: 'jpeg' | 'png';
    dpi: number;
    pageRanges?: string;
  },
  onProgress?: (done: number, total: number) => void
): Promise<RenderedPdfImage[]> {
  const { pdfDoc, dispose } = await loadPdfJsDocument(file);
  const baseName = stripExtension(file.name);
  const ext = options.format === 'jpeg' ? 'jpg' : 'png';
  const mimeType = options.format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const scale = options.dpi / 72;
  const results: RenderedPdfImage[] = [];

  try {
    let pagesToRender: number[];
    const trimmedRanges = options.pageRanges?.trim();
    if (trimmedRanges) {
      const groups = parsePageRanges(trimmedRanges, pdfDoc.numPages);
      const uniqueIndices = Array.from(new Set(groups.flat()));
      if (uniqueIndices.length === 0) {
        throw new Error('Nenhuma página válida encontrada para o intervalo informado.');
      }
      pagesToRender = uniqueIndices.map((idx) => idx + 1);
    } else {
      pagesToRender = Array.from({ length: pdfDoc.numPages }, (_, index) => index + 1);
    }

    const total = pagesToRender.length;
    for (let i = 0; i < total; i++) {
      const pageNumber = pagesToRender[i];
      const page = await pdfDoc.getPage(pageNumber);
      const canvas = await renderPdfPageToCanvas(page, scale, true);
      const blob = await canvasToBlob(canvas, mimeType, options.format === 'jpeg' ? 0.92 : undefined);

      results.push({
        pageNumber,
        blob,
        fileName: `${baseName}_pagina_${pageNumber}.${ext}`,
      });

      page.cleanup();
      canvas.width = 0;
      canvas.height = 0;
      onProgress?.(i + 1, total);
    }
  } finally {
    await dispose();
  }

  return results;
}

export interface PageThumbnailItem {
  id: string;
  originalIndex: number;
  addedRotation: number;
  thumbnailUrl: string;
}

/**
 * Generates lightweight JPEG thumbnail previews for every page of a PDF.
 */
export async function generatePdfThumbnails(
  file: File,
  onProgress?: (done: number, total: number) => void
): Promise<PageThumbnailItem[]> {
  const { pdfDoc, dispose } = await loadPdfJsDocument(file);
  const items: PageThumbnailItem[] = [];

  try {
    const total = pdfDoc.numPages;
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      const page = await pdfDoc.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      // Target ~240px width thumbnails to keep memory usage low on large documents
      const targetScale = Math.min(0.6, Math.max(0.25, 240 / Math.max(1, baseViewport.width)));
      const canvas = await renderPdfPageToCanvas(page, targetScale, true);
      const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.78);

      items.push({
        id: `page-${pageNumber}-${Math.random().toString(36).slice(2, 8)}`,
        originalIndex: pageNumber - 1,
        addedRotation: 0,
        thumbnailUrl,
      });

      page.cleanup();
      canvas.width = 0;
      canvas.height = 0;
      onProgress?.(pageNumber, total);
    }
  } finally {
    await dispose();
  }

  return items;
}

/**
 * Rebuilds a PDF preserving the user-defined page order, deletions, and added rotations.
 */
export async function organizePdfPages(
  file: File,
  pages: Array<{ originalIndex: number; addedRotation: number }>
): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer();
  const srcPdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const outPdf = await PDFDocument.create();

  const indices = pages.map((p) => p.originalIndex);
  const copiedPages = await outPdf.copyPages(srcPdf, indices);

  copiedPages.forEach((copiedPage, idx) => {
    const addedRotation = pages[idx].addedRotation;
    if (addedRotation !== 0) {
      const currentAngle = copiedPage.getRotation().angle;
      const normalized = (((currentAngle + addedRotation) % 360) + 360) % 360;
      copiedPage.setRotation(degrees(normalized));
    }
    outPdf.addPage(copiedPage);
  });

  return outPdf.save({ useObjectStreams: true });
}
