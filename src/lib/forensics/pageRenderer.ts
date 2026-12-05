import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface RenderedImagePart {
  base64: string;
  mimeType: 'image/jpeg';
}

const MAX_RENDER_WIDTH = 1600;
const JPEG_QUALITY = 0.88;

function canvasToStrippedJpegBase64(canvas: HTMLCanvasElement): string {
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

async function renderImageFileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image file for AI visual preview.'));
      el.src = objectUrl;
    });

    const naturalW = Math.max(1, img.naturalWidth);
    const naturalH = Math.max(1, img.naturalHeight);
    const scale = naturalW > MAX_RENDER_WIDTH ? MAX_RENDER_WIDTH / naturalW : 1;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalW * scale));
    canvas.height = Math.max(1, Math.round(naturalH * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas 2D context is unavailable.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function renderPdfPagesToCanvases(
  file: File,
  maxPages = 2
): Promise<HTMLCanvasElement[]> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  try {
    const pageCount = Math.min(pdf.numPages, maxPages);
    const canvases: HTMLCanvasElement[] = [];

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const targetScale = Math.min(2.0, MAX_RENDER_WIDTH / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale: Math.max(0.75, targetScale) });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Browser canvas 2D context is unavailable.');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      canvases.push(canvas);
    }

    return canvases;
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }
}

function stitchCanvasesVertically(canvases: HTMLCanvasElement[]): HTMLCanvasElement {
  if (canvases.length === 1) return canvases[0];

  const dividerGap = 16;
  const maxWidth = Math.max(...canvases.map((c) => c.width));
  const totalHeight =
    canvases.reduce((sum, c) => sum + c.height, 0) + dividerGap * (canvases.length - 1);

  const stitched = document.createElement('canvas');
  stitched.width = maxWidth;
  stitched.height = totalHeight;

  const ctx = stitched.getContext('2d');
  if (!ctx) {
    return canvases[0];
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, maxWidth, totalHeight);

  let yOffset = 0;
  for (const pageCanvas of canvases) {
    const xOffset = Math.floor((maxWidth - pageCanvas.width) / 2);
    ctx.drawImage(pageCanvas, xOffset, yOffset);
    yOffset += pageCanvas.height + dividerGap;
  }

  return stitched;
}

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function isSupportedImage(file: File): boolean {
  return (
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    /\.(jpe?g|png|webp)$/i.test(file.name)
  );
}

/**
 * Render an uploaded image or PDF (page 1, plus page 2 stitched vertically if multi-page)
 * onto an offscreen canvas (max width 1600px) and export stripped JPEG Base64 data.
 */
export async function renderDocumentPreviewBase64(file: File): Promise<RenderedImagePart> {
  if (isPdf(file)) {
    const canvases = await renderPdfPagesToCanvases(file, 2);
    if (canvases.length === 0) {
      throw new Error('PDF contains no renderable pages.');
    }
    const combined = stitchCanvasesVertically(canvases);
    return {
      base64: canvasToStrippedJpegBase64(combined),
      mimeType: 'image/jpeg',
    };
  }

  if (isSupportedImage(file)) {
    const canvas = await renderImageFileToCanvas(file);
    return {
      base64: canvasToStrippedJpegBase64(canvas),
      mimeType: 'image/jpeg',
    };
  }

  throw new Error('AI Visual & Layout Triage supports PDF, PNG, JPG, and WebP files.');
}

/**
 * Render up to 2 document pages as separate Base64 JPEG parts for multimodal API requests.
 */
export async function renderDocumentPagesBase64(file: File): Promise<RenderedImagePart[]> {
  if (isPdf(file)) {
    const canvases = await renderPdfPagesToCanvases(file, 2);
    return canvases.map((canvas) => ({
      base64: canvasToStrippedJpegBase64(canvas),
      mimeType: 'image/jpeg',
    }));
  }

  const single = await renderDocumentPreviewBase64(file);
  return [single];
}
