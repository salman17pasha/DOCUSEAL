import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Flame, Layers, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { ForensicCheck, ForensicReport } from '../lib/forensics/types';
import { CornerReticles } from './CyberHudPrimitives';

interface SideBySideDocumentViewerProps {
  file: File;
  report: ForensicReport;
  activeCheckId: string | null;
  onSelectCheck: (checkId: string) => void;
}

export const SideBySideDocumentViewer: React.FC<SideBySideDocumentViewerProps> = ({
  file,
  report,
  activeCheckId,
  onSelectCheck,
}) => {
  const [showElaOverlay, setShowElaOverlay] = useState<boolean>(false);
  const [elaOpacity, setElaOpacity] = useState<number>(0.78);
  const [showRegions, setShowRegions] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);

  const objectUrl = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => {
    return () => URL.revokeObjectURL(objectUrl);
  }, [objectUrl]);

  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const previewImgUrl = report.precheckSignals.pagePreviewUrl || (!isPdf ? objectUrl : null);
  const elaHeatmapUrl = report.precheckSignals.elaHeatmapUrl;

  const checksWithBbox = report.checks.filter((c) => Boolean(c.bbox));

  const getRegionColors = (ch: ForensicCheck, isSelected: boolean) => {
    if (ch.status === 'FLAG') {
      return isSelected
        ? 'border-[#BE123C] bg-[#BE123C]/20 ring-2 ring-[#BE123C]/50 dark:border-[#FF2A6D] dark:bg-[#FF2A6D]/25 dark:ring-[#FF2A6D]/60'
        : 'border-[#BE123C]/80 bg-[#BE123C]/10 hover:bg-[#BE123C]/20 dark:border-[#FF2A6D]/80 dark:bg-[#FF2A6D]/10 dark:hover:bg-[#FF2A6D]/20';
    }
    if (ch.status === 'WARN') {
      return isSelected
        ? 'border-[#B45309] bg-[#B45309]/20 ring-2 ring-[#B45309]/45 dark:border-[#A855F7] dark:bg-[#A855F7]/25 dark:ring-[#C084FC]/60'
        : 'border-[#B45309]/75 bg-[#B45309]/10 hover:bg-[#B45309]/20 dark:border-[#A855F7]/75 dark:bg-[#A855F7]/10 dark:hover:bg-[#A855F7]/20';
    }
    return isSelected
      ? 'border-[#14532D] bg-[#14532D]/20 ring-2 ring-[#14532D]/45 dark:border-[#00F0FF] dark:bg-[#00F0FF]/20 dark:ring-[#00F0FF]/60'
      : 'border-[#14532D]/60 bg-[#14532D]/5 hover:bg-[#14532D]/15 dark:border-[#00F0FF]/55 dark:bg-[#00F0FF]/5 dark:hover:bg-[#00F0FF]/15';
  };

  const getRegionBadgeClass = (ch: ForensicCheck) => {
    if (ch.status === 'FLAG') return 'bg-[#BE123C] text-white dark:bg-[#FF2A6D]';
    if (ch.status === 'WARN') return 'bg-[#B45309] text-white dark:bg-[#A855F7]';
    return 'bg-[#14532D] text-white dark:bg-[#00F0FF] dark:text-[#030305]';
  };

  return (
    <div className="cyber-panel-cyan relative overflow-hidden rounded-2xl p-4">
      <CornerReticles tone="cyan" />

      {/* Viewer Toolbar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#14532D]/20 pb-3 dark:border-[#8B5CF6]/25">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#0F3D24] dark:text-white">
            Interactive Document Viewer
          </span>
          <span className="rounded border border-[#14532D]/20 bg-[#EDE3D2] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3D5245] dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-[#C084FC]">
            {report.documentType}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {elaHeatmapUrl && (
            <button
              type="button"
              onClick={() => setShowElaOverlay((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                showElaOverlay
                  ? 'border-[#BE123C] bg-rose-50 text-[#BE123C] dark:border-[#FF2A6D]/65 dark:bg-[#FF2A6D]/20 dark:text-[#FF2A6D]'
                  : 'border-[#14532D]/20 bg-[#FAF6F0] text-[#3D5245] hover:text-[#0F3D24] dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-slate-300 dark:hover:border-[#00F0FF]/50 dark:hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              {showElaOverlay ? 'ELA ON' : 'ELA Heatmap'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowRegions((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
              showRegions
                ? 'border-[#14532D]/25 bg-[#EDE3D2] text-[#14532D] dark:border-[#00F0FF]/50 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]'
                : 'border-[#14532D]/20 bg-[#FAF6F0] text-[#3D5245] dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Regions ({checksWithBbox.length})
          </button>

          <div className="flex items-center rounded-lg border border-[#14532D]/20 bg-[#FAF6F0] p-0.5 dark:border-[#8B5CF6]/30 dark:bg-[#030305]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
              aria-label="Zoom out"
              className="rounded p-1 text-[#3D5245] hover:text-[#14532D] dark:text-slate-300 dark:hover:text-[#00F0FF]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[10px] font-semibold text-[#14532D] dark:text-[#67E8F9]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100))}
              aria-label="Zoom in"
              className="rounded p-1 text-[#3D5245] hover:text-[#14532D] dark:text-slate-300 dark:hover:text-[#00F0FF]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset zoom"
              className="rounded p-1 text-[#3D5245] hover:text-[#0F3D24] dark:text-slate-400 dark:hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* ELA Opacity Bar */}
      {showElaOverlay && elaHeatmapUrl && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] dark:border-[#FF2A6D]/35 dark:bg-[#030305]/90">
          <div className="flex items-center gap-2 font-mono font-bold text-[#BE123C] dark:text-[#FF2A6D]">
            <Flame className="h-3.5 w-3.5" />
            <span>ELA Q=0.90 ({Math.round(elaOpacity * 100)}%)</span>
          </div>
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={elaOpacity}
            onChange={(e) => setElaOpacity(parseFloat(e.target.value))}
            aria-label="ELA heatmap opacity"
            className="h-1.5 w-32 accent-[#BE123C] dark:accent-[#FF2A6D]"
          />
          <span className="font-mono text-[10px] text-[#3D5245] dark:text-slate-400">
            Hotspots: {report.precheckSignals.elaHotspots?.length ?? 0} &bull; Variance:{' '}
            {report.precheckSignals.elaNoiseVarianceScore ?? '—'}
          </span>
        </div>
      )}

      {/* Viewport */}
      <div className="relative max-h-[540px] overflow-auto rounded-xl border border-[#14532D]/20 bg-[#EDE3D2] p-3 dark:border-[#8B5CF6]/25 dark:bg-[#030305]">
        <div
          className="relative mx-auto w-full origin-top transition-transform duration-200"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top center',
          }}
        >
          {previewImgUrl ? (
            <div className="relative inline-block w-full overflow-hidden rounded-lg">
              <img
                src={previewImgUrl}
                alt={`Preview of ${file.name}`}
                className="block h-auto w-full rounded-lg object-contain"
              />

              {showElaOverlay && elaHeatmapUrl && (
                <img
                  src={elaHeatmapUrl}
                  alt="Error Level Analysis heatmap"
                  className="pointer-events-none absolute inset-0 h-full w-full rounded-lg object-contain mix-blend-screen"
                  style={{ opacity: elaOpacity }}
                />
              )}

              {showRegions &&
                checksWithBbox.map((ch) => {
                  if (!ch.bbox) return null;
                  const isSelected = activeCheckId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectCheck(ch.id)}
                      title={`${ch.title}: ${ch.region ?? ''}`}
                      className={`absolute rounded border-2 text-left transition-all ${getRegionColors(
                        ch,
                        isSelected
                      )}`}
                      style={{
                        left: `${ch.bbox.x}%`,
                        top: `${ch.bbox.y}%`,
                        width: `${ch.bbox.w}%`,
                        height: `${ch.bbox.h}%`,
                      }}
                    >
                      <span
                        className={`inline-block rounded-br px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${getRegionBadgeClass(
                          ch
                        )}`}
                      >
                        {ch.region || ch.title}
                      </span>
                    </button>
                  );
                })}
            </div>
          ) : (
            <div className="relative min-h-[430px] w-full overflow-hidden rounded-lg border border-[#14532D]/20 bg-[#FAF6F0] dark:border-[#8B5CF6]/25 dark:bg-[#07070B]">
              <object
                data={objectUrl}
                type="application/pdf"
                className="h-[430px] w-full rounded-lg"
                aria-label={`PDF preview of ${file.name}`}
              >
                <div className="flex h-[430px] flex-col items-center justify-center p-6 text-center">
                  <Maximize2 className="h-8 w-8 text-[#14532D] dark:text-[#00F0FF]" />
                  <p className="mt-3 font-mono text-xs font-bold text-[#0F3D24] dark:text-white">
                    {file.name}
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-[#3D5245] dark:text-slate-400">
                    PDF inline rendering is disabled by this browser. Flagged regions and OCR
                    excerpts remain interactive below.
                  </p>
                </div>
              </object>

              {showRegions && (
                <div className="pointer-events-none absolute inset-0">
                  {checksWithBbox.map((ch) => {
                    if (!ch.bbox) return null;
                    const isSelected = activeCheckId === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectCheck(ch.id)}
                        className={`pointer-events-auto absolute rounded border-2 text-left transition-all ${getRegionColors(
                          ch,
                          isSelected
                        )}`}
                        style={{
                          left: `${ch.bbox.x}%`,
                          top: `${ch.bbox.y}%`,
                          width: `${ch.bbox.w}%`,
                          height: `${ch.bbox.h}%`,
                        }}
                      >
                        <span
                          className={`inline-block rounded-br px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${getRegionBadgeClass(
                            ch
                          )}`}
                        >
                          {ch.region || ch.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#3D5245] dark:text-slate-400">
        <span>Click any highlighted region or check card to sync inspection focus.</span>
        {report.precheckSignals.ocrExcerpt && (
          <span className="text-[#14532D] dark:text-[#67E8F9]">
            OCR/TEXT EXTRACTED ({report.precheckSignals.ocrExcerpt.length} chars)
          </span>
        )}
      </div>
    </div>
  );
};
