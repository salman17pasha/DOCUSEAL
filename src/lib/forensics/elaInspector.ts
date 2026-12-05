import { ElaHotspot, ForensicCheck } from './types';

export interface ElaAnalysisResult {
  elaHeatmapUrl: string | null;
  pagePreviewUrl: string | null;
  hotspots: ElaHotspot[];
  meanError: number;
  noiseVarianceScore: number;
  elaCheck: ForensicCheck | null;
}

const CONTROLLED_JPEG_QUALITY = 0.9;

function describeQuadrant(xPct: number, yPct: number): string {
  const vertical = yPct < 33 ? 'Upper' : yPct < 66 ? 'Middle' : 'Lower';
  const horizontal = xPct < 33 ? 'Left' : xPct < 66 ? 'Center' : 'Right';
  return `${vertical}-${horizontal}`;
}

/**
 * Pixel-level Error Level Analysis (ELA) & clone/splice heatmap generator.
 * Re-compresses uploaded JPG/PNG/WebP images onto an offscreen canvas at JPEG Q=0.90,
 * measures per-pixel RGB difference magnitudes, scores localized noise variance across
 * a 10x10 patch grid, and flags high-contrast edit patches in plain English.
 */
export async function analyzeImageEla(
  bytes: Uint8Array,
  mimeType: string
): Promise<ElaAnalysisResult> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return {
      elaHeatmapUrl: null,
      pagePreviewUrl: null,
      hotspots: [],
      meanError: 0,
      noiseVarianceScore: 0,
      elaCheck: null,
    };
  }

  const safeSlice = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const origBlob = new Blob([safeSlice], { type: mimeType || 'image/jpeg' });
  const origUrl = URL.createObjectURL(origBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode error'));
      el.src = origUrl;
    });

    const maxDim = 1024;
    const scale = Math.min(
      1,
      maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    );
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvasOrig = document.createElement('canvas');
    canvasOrig.width = width;
    canvasOrig.height = height;
    const ctxOrig = canvasOrig.getContext('2d');
    if (!ctxOrig) {
      return {
        elaHeatmapUrl: null,
        pagePreviewUrl: null,
        hotspots: [],
        meanError: 0,
        noiseVarianceScore: 0,
        elaCheck: null,
      };
    }

    ctxOrig.drawImage(img, 0, 0, width, height);
    const origData = ctxOrig.getImageData(0, 0, width, height);
    const pagePreviewUrl = canvasOrig.toDataURL('image/png');

    // Controlled re-compression at quality 0.90
    const recompDataUrl = canvasOrig.toDataURL('image/jpeg', CONTROLLED_JPEG_QUALITY);
    const recompImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Recompressed JPEG decode error'));
      el.src = recompDataUrl;
    });

    const canvasRecomp = document.createElement('canvas');
    canvasRecomp.width = width;
    canvasRecomp.height = height;
    const ctxRecomp = canvasRecomp.getContext('2d');
    if (!ctxRecomp) {
      return {
        elaHeatmapUrl: null,
        pagePreviewUrl,
        hotspots: [],
        meanError: 0,
        noiseVarianceScore: 0,
        elaCheck: null,
      };
    }

    ctxRecomp.drawImage(recompImg, 0, 0, width, height);
    const recompData = ctxRecomp.getImageData(0, 0, width, height);

    const heatCanvas = document.createElement('canvas');
    heatCanvas.width = width;
    heatCanvas.height = height;
    const heatCtx = heatCanvas.getContext('2d');
    if (!heatCtx) {
      return {
        elaHeatmapUrl: null,
        pagePreviewUrl,
        hotspots: [],
        meanError: 0,
        noiseVarianceScore: 0,
        elaCheck: null,
      };
    }

    const heatImg = heatCtx.createImageData(width, height);
    const pA = origData.data;
    const pB = recompData.data;
    const pOut = heatImg.data;
    const totalPixels = width * height;
    const errGray = new Float32Array(totalPixels);

    let sumErr = 0;
    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      const diff =
        (Math.abs(pA[idx] - pB[idx]) +
          Math.abs(pA[idx + 1] - pB[idx + 1]) +
          Math.abs(pA[idx + 2] - pB[idx + 2])) /
        3;
      errGray[i] = diff;
      sumErr += diff;

      // Amplified visual heatmap: baseline slate/cyan -> amber/amethyst -> neon magenta hot patch
      const norm = Math.min(1, (diff * 14) / 255);
      if (norm > 0.62) {
        pOut[idx] = 255;
        pOut[idx + 1] = 42;
        pOut[idx + 2] = 109;
      } else if (norm > 0.34) {
        pOut[idx] = Math.min(255, Math.round(168 + norm * 87));
        pOut[idx + 1] = Math.max(70, Math.round(190 - norm * 120));
        pOut[idx + 2] = 247;
      } else {
        pOut[idx] = Math.round(norm * 55);
        pOut[idx + 1] = Math.min(240, Math.round(14 + norm * 320));
        pOut[idx + 2] = Math.min(255, Math.round(35 + norm * 380));
      }
      pOut[idx + 3] = 255;
    }

    heatCtx.putImageData(heatImg, 0, 0);
    const elaHeatmapUrl = heatCanvas.toDataURL('image/png');

    const meanError = sumErr / Math.max(1, totalPixels);

    // Localized 10x10 patch noise-variance analysis
    const rows = 10;
    const cols = 10;
    const cellW = Math.max(1, Math.floor(width / cols));
    const cellH = Math.max(1, Math.floor(height / rows));

    interface PatchStat {
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      mean: number;
    }

    const patches: PatchStat[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const y0 = r * cellH;
        const y1 = Math.min(height, (r + 1) * cellH);
        const x0 = c * cellW;
        const x1 = Math.min(width, (c + 1) * cellW);

        let patchSum = 0;
        let count = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            patchSum += errGray[y * width + x];
            count++;
          }
        }
        patches.push({
          xPct: Math.round((x0 / width) * 1000) / 10,
          yPct: Math.round((y0 / height) * 1000) / 10,
          wPct: Math.round(((x1 - x0) / width) * 1000) / 10,
          hPct: Math.round(((y1 - y0) / height) * 1000) / 10,
          mean: patchSum / Math.max(1, count),
        });
      }
    }

    const sortedMeans = [...patches].map((p) => p.mean).sort((a, b) => a - b);
    const medianPatchMean = sortedMeans[Math.floor(sortedMeans.length / 2)] ?? meanError;
    const patchAvg = patches.reduce((acc, p) => acc + p.mean, 0) / Math.max(1, patches.length);
    const patchVariance =
      patches.reduce((acc, p) => acc + Math.pow(p.mean - patchAvg, 2), 0) /
      Math.max(1, patches.length);
    const patchStdDev = Math.sqrt(patchVariance);
    const maxPatchMean = sortedMeans[sortedMeans.length - 1] ?? meanError;

    const noiseVarianceScore =
      Math.round(
        ((patchStdDev / Math.max(0.25, medianPatchMean)) +
          (maxPatchMean / Math.max(0.5, medianPatchMean)) * 0.35) *
          100
      ) / 100;

    const anomalyThreshold = Math.max(
      patchAvg + 1.85 * patchStdDev,
      medianPatchMean * 2.15,
      4.5
    );

    const hotspots: ElaHotspot[] = patches
      .filter((p) => p.mean > anomalyThreshold)
      .map((p) => {
        const zScore =
          Math.round(((p.mean - patchAvg) / Math.max(0.25, patchStdDev)) * 100) / 100;
        return {
          x: p.xPct,
          y: p.yPct,
          w: p.wPct,
          h: p.hPct,
          intensity: Math.round(p.mean * 100) / 100,
          zScore,
          quadrant: describeQuadrant(p.xPct + p.wPct / 2, p.yPct + p.hPct / 2),
        };
      })
      .sort((a, b) => b.intensity - a.intensity)
      .slice(0, 6);

    const roundedMean = Math.round(meanError * 1000) / 1000;
    const maxZ = hotspots[0]?.zScore ?? 0;

    let elaCheck: ForensicCheck;
    if (hotspots.length >= 2 && (maxZ >= 2.8 || noiseVarianceScore >= 3.2)) {
      const top = hotspots[0];
      elaCheck = {
        id: 'client-ela-hotspots',
        title: 'Pixel-Level Error Level Analysis (ELA) & Splice Heatmap',
        status: 'FLAG',
        region: `${top.quadrant ?? 'Patch'} (${top.x}%, ${top.y}%)`,
        bbox: {
          x: top.x,
          y: top.y,
          w: Math.max(top.w, 16),
          h: Math.max(top.h, 12),
        },
        explanation: `High-contrast ELA compression mismatch detected across ${hotspots.length} localized region(s) (noise-variance score ${noiseVarianceScore}, peak z-score ${maxZ} near ${top.quadrant} quadrant). Mismatched JPEG Q=0.90 error levels commonly appear when a photo, QR code, DOB, or 12-digit ID block is pasted or edited over an existing scan.`,
        reviewerAction:
          'Toggle "ELA Heatmap" in the viewer and zoom into the glowing hotspots to verify whether they cover the portrait photo, QR code, Aadhaar/ID digits, or monetary fields.',
        source: 'forensic',
      };
    } else if (hotspots.length >= 1 || noiseVarianceScore >= 2.15) {
      const top = hotspots[0];
      elaCheck = {
        id: 'client-ela-hotspots',
        title: 'Pixel-Level Error Level Analysis (ELA) & Splice Heatmap',
        status: 'WARN',
        region: top ? `${top.quadrant ?? 'Patch'} (${top.x}%, ${top.y}%)` : 'Surface Compression',
        bbox: top
          ? {
              x: top.x,
              y: top.y,
              w: Math.max(top.w, 16),
              h: Math.max(top.h, 12),
            }
          : { x: 10, y: 20, w: 80, h: 60 },
        explanation: `Moderate compression-noise variance detected (noise-variance score ${noiseVarianceScore}, ${hotspots.length} elevated patch${hotspots.length === 1 ? '' : 'es'}). High-contrast edges, sharp text, or localized edits can elevate ELA intensity.`,
        reviewerAction:
          'Enable the ELA Heatmap overlay to confirm the highlighted patch corresponds to genuine printed borders rather than edited text or swapped portraits.',
        source: 'forensic',
      };
    } else {
      elaCheck = {
        id: 'client-ela-hotspots',
        title: 'Pixel-Level Error Level Analysis (ELA) & Splice Heatmap',
        status: 'PASS',
        region: 'Full Image Surface',
        bbox: { x: 4, y: 4, w: 92, h: 92 },
        explanation: `Compression noise across Q=0.90 re-compression is uniform (mean error ${roundedMean}, noise-variance score ${noiseVarianceScore}), with no isolated high-contrast splice patches.`,
        reviewerAction:
          'No localized compression splice patch detected; proceed with normal content and ID validation.',
        source: 'forensic',
      };
    }

    return {
      elaHeatmapUrl,
      pagePreviewUrl,
      hotspots,
      meanError: roundedMean,
      noiseVarianceScore,
      elaCheck,
    };
  } catch {
    return {
      elaHeatmapUrl: null,
      pagePreviewUrl: null,
      hotspots: [],
      meanError: 0,
      noiseVarianceScore: 0,
      elaCheck: null,
    };
  } finally {
    URL.revokeObjectURL(origUrl);
  }
}
