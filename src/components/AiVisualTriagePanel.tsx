import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  KeyRound,
  Lock,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  AiVisualCheckStatus,
  AiVisualTriageResult,
} from '../lib/forensics/aiVisualInspector';
import { CornerReticles } from './CyberHudPrimitives';

interface AiVisualTriagePanelProps {
  fileName: string;
  isLoading: boolean;
  result: AiVisualTriageResult | null;
  errorMessage: string | null;
  isConfigMissing: boolean;
  compactMode?: boolean;
  onRunAiTriage: () => void;
}

export const AiVisualTriagePanel: React.FC<AiVisualTriagePanelProps> = ({
  fileName,
  isLoading,
  result,
  errorMessage,
  isConfigMissing,
  compactMode = false,
  onRunAiTriage,
}) => {
  const { t } = useLanguage();

  const statusBadge = (status: AiVisualCheckStatus) => {
    if (status === 'PASS') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#14532D]/25 bg-[#EDE3D2]/85 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#14532D] dark:border-[#00F0FF]/50 dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t('badgePass')}
        </span>
      );
    }
    if (status === 'WARN') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50/90 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#B45309] dark:border-[#A855F7]/50 dark:bg-[#A855F7]/15 dark:text-[#C084FC]">
          <AlertTriangle className="h-3.5 w-3.5" />
          {t('badgeWarn')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50/90 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]">
        <XCircle className="h-3.5 w-3.5" />
        {t('badgeFlag')}
      </span>
    );
  };

  return (
    <section
      aria-label={t('aiPanelTitle')}
      className="cyber-panel-cyan relative overflow-hidden rounded-2xl p-5 sm:p-6"
    >
      <CornerReticles tone="cyan" />

      {/* Opt-in Header & Trigger Button */}
      <div className="relative z-10 flex flex-col gap-4 border-b border-slate-900/10 pb-5 dark:border-[#8B5CF6]/25 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-surface inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#14532D] dark:text-[#C084FC]">
              <Sparkles className="h-3 w-3 text-[#14532D] dark:text-[#00F0FF]" />
              {t('aiPanelBadge')}
            </span>
            <span className="font-mono text-[11px] text-[#3D5245] dark:text-slate-400">
              Target: {fileName}
            </span>
          </div>
          <h3 className="font-display text-lg font-bold text-[#0F3D24] dark:text-white">
            {t('aiPanelTitle')}
          </h3>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-[#3D5245] dark:text-slate-300">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
            <span>{t('aiPanelPrivacy')}</span>
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={onRunAiTriage}
          className="magnetic-glow group inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#14532D] px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white shadow-sm hover:bg-[#0F3D24] disabled:cursor-not-allowed disabled:opacity-60 dark:border dark:border-[#00F0FF]/60 dark:bg-gradient-to-r dark:from-[#8B5CF6] dark:to-[#00F0FF]/85 dark:font-extrabold dark:shadow-lg dark:shadow-[#00F0FF]/20"
        >
          <ScanSearch className="h-4 w-4 text-white dark:text-[#00F0FF] dark:group-hover:text-white" />
          <span>
            {isLoading
              ? 'Scanning Layout…'
              : result
                ? t('aiReRunBtn')
                : t('aiRunBtn')}
          </span>
        </button>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="glass-surface relative z-10 mt-5 rounded-xl p-6 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#14532D] border-t-transparent dark:border-[#00F0FF] dark:border-t-[#A855F7]" />
          <p className="mt-3 font-mono text-xs font-bold uppercase tracking-wider text-[#14532D] dark:text-[#00F0FF]">
            Rendering canvas page preview &amp; inspecting typography, seals, and logic…
          </p>
          <p className="mt-1 text-xs text-[#3D5245] dark:text-slate-400">
            Local SHA-256 hash and Merkle inclusion proof remain unchanged.
          </p>
        </div>
      )}

      {/* Missing API Key Setup Instructions */}
      {!isLoading && isConfigMissing && (
        <div className="relative z-10 mt-5 rounded-2xl border border-amber-300/60 bg-amber-50/75 p-5 backdrop-blur-md dark:border-[#A855F7]/45 dark:bg-[#0D0D14]/85">
          <div className="flex items-start gap-3">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309] dark:text-[#C084FC]" />
            <div className="space-y-2 text-xs text-[#3D5245] dark:text-slate-300">
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#B45309] dark:text-[#C084FC]">
                Gemini API Key Required to Run Optional Visual Triage
              </div>
              <p className="leading-relaxed">
                Neither a server-side{' '}
                <code className="font-mono font-semibold text-[#14532D] dark:text-[#00F0FF]">
                  GEMINI_API_KEY
                </code>{' '}
                nor a local{' '}
                <code className="font-mono font-semibold text-[#14532D] dark:text-[#00F0FF]">
                  VITE_GEMINI_API_KEY
                </code>{' '}
                was detected. All local SHA-256, Merkle, and metadata checks remain 100% functional
                offline.
              </p>
              <div className="glass-surface rounded-xl p-3 font-mono text-[11px] text-[#0F3D24] dark:text-[#67E8F9]">
                <div># 1. Local Vite dev fallback (.env.local — git-ignored):</div>
                <div className="mt-1 font-semibold text-[#14532D] dark:text-white">
                  VITE_GEMINI_API_KEY=your_gemini_api_key
                </div>
                <div className="mt-2"># 2. Production Vercel deployment (server-side proxy):</div>
                <div className="mt-1 font-semibold text-[#14532D] dark:text-white">
                  GEMINI_API_KEY=your_gemini_api_key
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Generic Error */}
      {!isLoading && !isConfigMissing && errorMessage && (
        <div
          role="alert"
          className="relative z-10 mt-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#1D0C16] dark:text-[#FFD1E0]"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C] dark:text-[#FF2A6D]" />
          <div>
            <p className="font-mono font-bold uppercase text-[#BE123C] dark:text-[#FF2A6D]">
              AI Visual Triage Error
            </p>
            <p className="mt-1">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Structured AI Triage Results */}
      {!isLoading && result && (
        <div className="relative z-10 mt-5 space-y-5">
          <div
            className={`rounded-2xl border p-4 backdrop-blur-md sm:p-5 ${
              result.triageLevel === 'LOW_RISK'
                ? 'border-[#14532D]/25 bg-[#DCE7DF]/80 dark:border-[#00F0FF]/50 dark:bg-[#00F0FF]/10'
                : result.triageLevel === 'NEEDS_MANUAL_REVIEW'
                  ? 'border-amber-200 bg-amber-50 dark:border-[#A855F7]/55 dark:bg-[#161224]'
                  : 'border-rose-200 bg-rose-50 dark:border-[#FF2A6D]/60 dark:bg-[#1D0C16]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {result.triageLevel === 'LOW_RISK' ? (
                  <ShieldCheck className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />
                ) : result.triageLevel === 'NEEDS_MANUAL_REVIEW' ? (
                  <AlertTriangle className="h-5 w-5 text-[#B45309] dark:text-[#C084FC]" />
                ) : (
                  <ShieldAlert className="h-5 w-5 text-[#BE123C] dark:text-[#FF2A6D]" />
                )}
                <span
                  className={`rounded-md border px-2.5 py-0.5 font-mono text-xs font-bold ${
                    result.triageLevel === 'LOW_RISK'
                      ? 'border-[#14532D]/25 bg-[#FAF6F0]/90 text-[#14532D] dark:border-[#00F0FF]/50 dark:bg-[#030305]/80 dark:text-[#00F0FF]'
                      : result.triageLevel === 'NEEDS_MANUAL_REVIEW'
                        ? 'border-amber-200 bg-[#FAF6F0]/90 text-[#B45309] dark:border-[#A855F7]/50 dark:bg-[#030305]/80 dark:text-[#C084FC]'
                        : 'border-rose-200 bg-[#FAF6F0]/90 text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#030305]/80 dark:text-[#FF2A6D]'
                  }`}
                >
                  {result.triageLevel}
                </span>
                <span className="glass-surface inline-flex items-center gap-1 rounded px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F3D24] dark:text-white">
                  <Eye className="h-3 w-3 text-[#14532D] dark:text-[#00F0FF]" />
                  {result.documentType}
                </span>
              </div>

              <span className="font-mono text-[10px] uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                {result.model} &bull;{' '}
                {result.executionMode === 'SERVER_PROXY'
                  ? 'VERCEL /api/ai-triage'
                  : 'LOCAL DEV FALLBACK'}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#0F3D24] dark:text-slate-100">
              {result.plainEnglishSummary}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {result.visualChecks.map((check, idx) => (
              <div
                key={`${check.area}-${idx}`}
                className="glass-surface relative flex flex-col justify-between rounded-2xl p-4"
              >
                <CornerReticles
                  tone={
                    check.status === 'PASS'
                      ? 'cyan'
                      : check.status === 'WARN'
                        ? 'amethyst'
                        : 'magenta'
                  }
                />
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-[#0F3D24] dark:text-white">
                      {check.area}
                    </h4>
                    {statusBadge(check.status)}
                  </div>
                  {!compactMode && (
                    <p className="mt-2.5 text-xs leading-relaxed text-[#3D5245] dark:text-slate-300">
                      {check.finding}
                    </p>
                  )}
                </div>

                <div className="glass-surface mt-4 rounded-xl px-3 py-2.5 text-xs text-[#3D5245] dark:text-slate-300">
                  <span className="font-mono font-bold text-[#14532D] dark:text-[#00F0FF]">
                    MANUAL TIP:{' '}
                  </span>
                  {check.manualTip}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
