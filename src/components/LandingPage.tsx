import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Cpu,
  FileCheck2,
  FileSearch,
  GitBranch,
  Layers,
  Lock,
  Moon,
  Radio,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { CyberBackdrop } from './CyberBackdrop';
import {
  CornerReticles,
  LiveHexTicker,
  TelemetrySparkline,
} from './CyberHudPrimitives';
import { LanguageSelector } from './LanguageSelector';
import { LiquidTabs } from './LiquidTabs';

interface LandingPageProps {
  onNavigateLogin: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

type PreviewSampleId = 'verified' | 'review' | 'mismatch';

interface PreviewSample {
  id: PreviewSampleId;
  fileName: string;
  docType: string;
  verdictTone: 'cyan' | 'amethyst' | 'magenta';
  timelineStatus: 'PASS' | 'WARN' | 'FLAG';
  timelineDetail: string;
  editStatus: 'PASS' | 'WARN' | 'FLAG';
  editDetail: string;
  merkleStatus: string;
  merkleDetail: string;
  shaPreview: string;
  eofRev: string;
  entropy: string;
}

const PREVIEW_SAMPLES: PreviewSample[] = [
  {
    id: 'verified',
    fileName: 'TechNova_Offer_Aarav.pdf',
    docType: 'Employment Offer • BATCH-104',
    verdictTone: 'cyan',
    timelineStatus: 'PASS',
    timelineDetail: 'CreationDate aligns with ModDate (single-pass institutional export)',
    editStatus: 'PASS',
    editDetail: '1 %%EOF marker • Enterprise HRIS generator verified',
    merkleStatus: 'SEALED & MATCHED',
    merkleDetail: 'Included in Batch #104 Merkle Root (4 siblings verified)',
    shaPreview: '9f8e4c2a1b7d882e4a1f...63a0e9',
    eofRev: '01',
    entropy: '7.84 b/B',
  },
  {
    id: 'review',
    fileName: 'Municipal_Permit_2026.pdf',
    docType: 'Civic Permit • Unsealed Copy',
    verdictTone: 'amethyst',
    timelineStatus: 'PASS',
    timelineDetail: 'Timestamps consistent (no post-issuance shift detected)',
    editStatus: 'WARN',
    editDetail: 'Producer metadata stripped; confirm issuer copy directly',
    merkleStatus: 'NO ANCHOR',
    merkleDetail: 'No .json Verification Receipt supplied for origin proof',
    shaPreview: '3a19d0f4e812771b9c20...c9041b',
    eofRev: '01',
    entropy: '7.62 b/B',
  },
  {
    id: 'mismatch',
    fileName: 'Aadhaar_Scan_Altered.jpg',
    docType: 'Government ID / Aadhaar • Modified',
    verdictTone: 'magenta',
    timelineStatus: 'FLAG',
    timelineDetail: '12-digit Verhoeff checksum failed (single-digit edit detected)',
    editStatus: 'FLAG',
    editDetail: 'ELA Q=0.90 splice hotspot near ID digits & QR distortion',
    merkleStatus: 'HASH MISMATCH',
    merkleDetail: 'Computed SHA-256 diverges from anchored batch root',
    shaPreview: '7c44b1920e5f331d8b40...019d8a',
    eofRev: '02',
    entropy: '7.93 b/B',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigateLogin,
  isDark = true,
  onToggleTheme,
}) => {
  const { lang, t } = useLanguage();
  const [activeSample, setActiveSample] = useState<PreviewSampleId>('verified');
  const currentSample =
    PREVIEW_SAMPLES.find((s) => s.id === activeSample) ?? PREVIEW_SAMPLES[0];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const webCryptoOnline =
    typeof window !== 'undefined' && typeof window.crypto?.subtle?.digest === 'function';

  const verdictText =
    currentSample.verdictTone === 'cyan'
      ? t('legendVerified')
      : currentSample.verdictTone === 'amethyst'
        ? t('legendReview')
        : t('legendTamper');

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-br from-[#F5EFE6] via-[#EDE3D2] to-[#DCE7DF] text-[#1A2E22] selection:bg-[#14532D]/20 selection:text-[#0F3D24] dark:bg-[#030305] dark:bg-none dark:text-slate-100 dark:selection:bg-[#00F0FF]/25 dark:selection:text-white">
      <CyberBackdrop />

      {/* Top Live Telemetry Ticker */}
      <div className="relative z-30">
        <LiveHexTicker />
      </div>

      {/* Top Frosted Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#14532D]/15 bg-[#FAF6F0]/90 backdrop-blur-xl dark:border-[#8B5CF6]/25 dark:bg-[#07070B]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-3 focus:outline-none"
          >
            <div className="glass-surface relative flex h-10 w-10 items-center justify-center rounded-xl">
              <ShieldCheck className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#166534] ring-2 ring-[#FAF6F0] dark:bg-[#A855F7] dark:ring-[#030305]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-extrabold tracking-tight text-[#0F3D24] dark:text-white sm:text-lg">
                  {t('brandName')}
                </span>
                <span className="hidden rounded border border-[#14532D]/25 bg-[#EDE3D2]/80 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-[#14532D] sm:inline-block dark:border-[#00F0FF]/30 dark:bg-[#13131E] dark:text-[#00F0FF]">
                  CYBER-FORENSIC v2
                </span>
              </div>
              <span className="block font-mono text-[10px] tracking-wider text-[#3D5245] dark:text-[#C084FC]">
                {t('brandTagline')}
              </span>
            </div>
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-6 text-xs font-semibold uppercase tracking-wider text-[#3D5245] dark:text-slate-300 lg:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="transition-colors hover:text-[#14532D] dark:hover:text-[#00F0FF]"
            >
              {t('navHowItWorks')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('forensic-checks')}
              className="transition-colors hover:text-[#14532D] dark:hover:text-[#00F0FF]"
            >
              {t('navForensicChecks')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('merkle-seal')}
              className="transition-colors hover:text-[#14532D] dark:hover:text-[#00F0FF]"
            >
              {t('navMerkleSeal')}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSelector variant="compact" />

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
                title={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
                className="glass-surface flex h-8 w-8 items-center justify-center rounded-full text-[#14532D] transition hover:border-[#14532D]/45 dark:text-[#C084FC] dark:hover:text-[#00F0FF]"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={onNavigateLogin}
              className="magnetic-glow group inline-flex items-center gap-2 rounded-full border border-[#0F3D24] bg-gradient-to-r from-[#14532D] to-[#166534] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FAF6F0] shadow-sm hover:from-[#0F3D24] hover:to-[#14532D] sm:px-5 sm:py-2.5 sm:text-sm dark:border-[#00F0FF]/55 dark:from-[#8B5CF6] dark:to-[#00F0FF]/85 dark:text-white dark:shadow-lg dark:shadow-[#00F0FF]/15"
            >
              <span>{t('signIn')}</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-5 pb-20 pt-10 sm:px-8 md:pb-24 md:pt-14">
          {/* Top Diagnostic Strip */}
          <div
            className="ds-animate-rise glass-surface mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5 font-mono text-[11px]"
            style={{ animationDelay: '0.02s' }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2 text-[#14532D] dark:text-[#00F0FF]">
                <Radio className="h-3.5 w-3.5 ds-pulse-node" />
                WEBCRYPTO SHA-256: {webCryptoOnline ? 'ACTIVE' : 'FALLBACK'}
              </span>
              <span className="hidden text-[#3D5245] sm:inline dark:text-[#C084FC]">
                MODE: 100% LOCAL BROWSER SANDBOX
              </span>
              <span className="hidden text-[#475E50] lg:inline dark:text-slate-400">
                SEEDED BATCHES: #104 &bull; #088 &bull; #112
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                SIGNAL INTEGRITY
              </span>
              <TelemetrySparkline tone="cyan" />
            </div>
          </div>

          {/* Strict non-overlapping two-column grid */}
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Editorial Display Column */}
            <div className="relative z-10 min-w-0 lg:col-span-7">
              <div
                className="ds-animate-rise glass-surface inline-flex max-w-full items-center gap-2.5 rounded-full px-4 py-1.5 font-mono text-[11px] font-medium text-[#14532D] dark:text-[#67E8F9]"
                style={{ animationDelay: '0.08s' }}
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#14532D] ds-pulse-node dark:bg-[#00F0FF]" />
                <span className="truncate">{t('heroEyebrow')}</span>
              </div>

              <h1
                className={`ds-animate-rise mt-6 break-words font-display text-3xl font-extrabold uppercase tracking-[-0.02em] sm:text-5xl lg:text-[3.15rem] xl:text-[3.75rem] ${
                  lang === 'en' ? 'leading-[1.02]' : 'leading-[1.18]'
                }`}
                style={{ animationDelay: '0.16s' }}
              >
                <span className="block text-[#0F3D24] dark:text-white">{t('heroLine1')}</span>
                <span className="mt-1 block bg-gradient-to-r from-[#166534] via-[#14532D] to-[#3D5245] bg-clip-text text-transparent dark:from-[#C084FC] dark:via-[#A855F7] dark:to-[#8B5CF6]">
                  {t('heroLine2')}
                </span>
                <span className="mt-1 block text-[#14532D] dark:text-[#00F0FF]">
                  {t('heroLine3')}
                </span>
              </h1>

              <p
                className="ds-animate-rise mt-6 max-w-xl text-base leading-relaxed text-[#1A2E22] dark:text-slate-300 sm:text-lg"
                style={{ animationDelay: '0.26s' }}
              >
                {t('heroSubtitle')}
              </p>

              <div
                className="ds-animate-rise mt-8 flex flex-wrap items-center gap-4"
                style={{ animationDelay: '0.34s' }}
              >
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="magnetic-glow group inline-flex items-center gap-2.5 rounded-full border border-[#0F3D24] bg-gradient-to-r from-[#14532D] to-[#166534] px-7 py-3.5 text-sm font-extrabold text-[#FAF6F0] shadow-md hover:from-[#0F3D24] hover:to-[#14532D] dark:border-[#00F0FF]/60 dark:bg-none dark:bg-[#00F0FF] dark:text-[#030305] dark:shadow-xl dark:shadow-[#00F0FF]/20"
                >
                  <span>{t('heroCtaPrimary')}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('forensic-checks')}
                  className="magnetic-glow glass-surface group inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-[#0F3D24] hover:border-[#14532D] dark:text-[#C084FC] dark:hover:border-[#00F0FF]/50 dark:hover:text-white"
                >
                  <span>{t('heroCtaSecondary')}</span>
                  <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>

              {/* Dense Telemetry Readout Row */}
              <div
                className="ds-animate-rise mt-10 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-3"
                style={{ animationDelay: '0.42s' }}
              >
                <div className="cyber-panel relative rounded-xl p-3.5">
                  <CornerReticles tone="cyan" />
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                    {t('statDigestTitle')}
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-[#14532D] dark:text-[#00F0FF]">
                    SHA-256
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#3D5245] dark:text-slate-400">
                    {t('statDigestSub')}
                  </div>
                </div>

                <div className="cyber-panel relative rounded-xl p-3.5">
                  <CornerReticles tone="amethyst" />
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                    {t('statProofTitle')}
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-[#0F3D24] dark:text-[#C084FC]">
                    O(log N)
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#3D5245] dark:text-slate-400">
                    {t('statProofSub')}
                  </div>
                </div>

                <div className="cyber-panel relative rounded-xl p-3.5">
                  <CornerReticles tone="magenta" />
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                    {t('statExposureTitle')}
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-[#BE123C] dark:text-[#FF2A6D]">
                    {t('statExposureVal')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#3D5245] dark:text-slate-400">
                    {t('statExposureSub')}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Interactive Triage HUD Card */}
            <div
              className="ds-animate-rise relative z-10 min-w-0 lg:col-span-5"
              style={{ animationDelay: '0.28s' }}
            >
              <div className="cyber-panel-cyan relative overflow-hidden rounded-3xl p-5 sm:p-6">
                <CornerReticles tone="cyan" />

                <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#14532D]/15 pb-3.5 dark:border-[#8B5CF6]/25">
                  <div className="flex min-w-0 items-center gap-2">
                    <Sparkles className="h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
                    <span className="truncate font-mono text-xs font-bold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]">
                      {t('hudTitle')}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[10px]">
                    <span className="rounded border border-[#14532D]/20 bg-[#EDE3D2] px-2 py-0.5 text-[#0F3D24] dark:border-[#A855F7]/40 dark:bg-[#13131E] dark:text-[#C084FC]">
                      REV: {currentSample.eofRev}
                    </span>
                    <span className="rounded border border-[#14532D]/30 bg-[#14532D]/10 px-2 py-0.5 text-[#14532D] dark:border-[#00F0FF]/35 dark:bg-[#07070B] dark:text-[#00F0FF]">
                      {currentSample.entropy}
                    </span>
                  </div>
                </div>

                {/* Liquid Display Tabs for sample switcher */}
                <div className="relative z-10 mt-4">
                  <LiquidTabs
                    fullWidthGrid
                    size="sm"
                    ariaLabel="Sample document switcher"
                    activeId={activeSample}
                    onSelect={(id) => setActiveSample(id)}
                    items={[
                      { id: 'verified', label: t('hudTabOffer') },
                      { id: 'review', label: t('hudTabPermit') },
                      { id: 'mismatch', label: t('hudTabInvoice') },
                    ]}
                  />
                </div>

                {/* Verdict & File Telemetry */}
                <div className="relative z-10 mt-4 rounded-2xl border border-[#14532D]/20 bg-[#EDE3D2]/60 p-4 dark:border-[#8B5CF6]/25 dark:bg-[#07070B]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-bold text-[#0F3D24] dark:text-white">
                        {currentSample.fileName}
                      </p>
                      <p className="mt-0.5 text-xs text-[#3D5245] dark:text-slate-400">
                        {currentSample.docType}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2.5 py-1 font-mono text-[10px] font-bold ${
                        currentSample.verdictTone === 'cyan'
                          ? 'border-[#14532D]/35 bg-[#14532D]/10 text-[#14532D] dark:border-[#00F0FF]/50 dark:bg-[#00F0FF]/10 dark:text-[#00F0FF]'
                          : currentSample.verdictTone === 'amethyst'
                            ? 'border-[#B45309]/35 bg-[#B45309]/10 text-[#92400E] dark:border-[#A855F7]/50 dark:bg-[#A855F7]/15 dark:text-[#C084FC]'
                            : 'border-[#BE123C]/40 bg-[#BE123C]/10 text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]'
                      }`}
                    >
                      {verdictText}
                    </span>
                  </div>

                  {/* Diagnostic Rows */}
                  <div className="mt-4 space-y-2.5">
                    <div className="rounded-xl border border-[#14532D]/15 bg-[#FAF6F0] p-3 dark:border-[#8B5CF6]/25 dark:bg-[#0D0D14]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0F3D24] dark:text-white">
                          Metadata / ID Checksum
                        </span>
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            currentSample.timelineStatus === 'PASS'
                              ? 'text-[#14532D] dark:text-[#00F0FF]'
                              : currentSample.timelineStatus === 'WARN'
                                ? 'text-[#92400E] dark:text-[#A855F7]'
                                : 'text-[#BE123C] dark:text-[#FF2A6D]'
                          }`}
                        >
                          {t(
                            currentSample.timelineStatus === 'PASS'
                              ? 'badgePass'
                              : currentSample.timelineStatus === 'WARN'
                                ? 'badgeWarn'
                                : 'badgeFlag'
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#1A2E22] dark:text-slate-300">
                        {currentSample.timelineDetail}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#14532D]/15 bg-[#FAF6F0] p-3 dark:border-[#8B5CF6]/25 dark:bg-[#0D0D14]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0F3D24] dark:text-white">
                          ELA &amp; Edit History
                        </span>
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            currentSample.editStatus === 'PASS'
                              ? 'text-[#14532D] dark:text-[#00F0FF]'
                              : currentSample.editStatus === 'WARN'
                                ? 'text-[#92400E] dark:text-[#A855F7]'
                                : 'text-[#BE123C] dark:text-[#FF2A6D]'
                          }`}
                        >
                          {t(
                            currentSample.editStatus === 'PASS'
                              ? 'badgePass'
                              : currentSample.editStatus === 'WARN'
                                ? 'badgeWarn'
                                : 'badgeFlag'
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#1A2E22] dark:text-slate-300">
                        {currentSample.editDetail}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#14532D]/15 bg-[#FAF6F0] p-3 dark:border-[#8B5CF6]/25 dark:bg-[#0D0D14]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0F3D24] dark:text-white">
                          SHA-256 Merkle Root Status
                        </span>
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            currentSample.merkleStatus === 'SEALED & MATCHED'
                              ? 'text-[#14532D] dark:text-[#00F0FF]'
                              : currentSample.merkleStatus === 'NO ANCHOR'
                                ? 'text-[#92400E] dark:text-[#A855F7]'
                                : 'text-[#BE123C] dark:text-[#FF2A6D]'
                          }`}
                        >
                          {currentSample.merkleStatus}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#1A2E22] dark:text-slate-300">
                        {currentSample.merkleDetail}
                      </p>
                      <div className="mt-2 flex items-center justify-between border-t border-[#14532D]/15 pt-1.5 font-mono text-[10px] text-[#14532D] dark:border-[#8B5CF6]/20 dark:text-[#67E8F9]/80">
                        <span>DIGEST: {currentSample.shaPreview}</span>
                        <Activity className="h-3 w-3 text-[#166534] dark:text-[#A855F7]" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: How It Works */}
        <section
          id="how-it-works"
          className="border-t border-[#14532D]/15 bg-gradient-to-b from-[#EDE3D2]/65 to-[#E6D8C3]/50 py-20 backdrop-blur-md md:py-24 dark:border-[#8B5CF6]/20 dark:bg-none dark:bg-[#07070B]/90"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#14532D] dark:text-[#00F0FF]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#14532D] dark:bg-[#A855F7]" />
                  {t('howTag')}
                </div>
                <h2 className="mt-3 font-display text-3xl font-extrabold leading-snug tracking-tight text-[#0F3D24] dark:text-white sm:text-4xl">
                  {t('howTitle')}
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#1A2E22] dark:text-slate-300">
                {t('howSubtitle')}
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  tag: 'INGEST',
                  icon: <Upload className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />,
                  title: t('howStep1Title'),
                  body: t('howStep1Body'),
                },
                {
                  step: '02',
                  tag: 'COMPUTE',
                  icon: <Cpu className="h-5 w-5 text-[#166534] dark:text-[#C084FC]" />,
                  title: t('howStep2Title'),
                  body: t('howStep2Body'),
                },
                {
                  step: '03',
                  tag: 'VERDICT',
                  icon: <FileCheck2 className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />,
                  title: t('howStep3Title'),
                  body: t('howStep3Body'),
                },
              ].map((card) => (
                <div
                  key={card.step}
                  className="cyber-panel magnetic-glow relative rounded-2xl p-6"
                >
                  <CornerReticles tone={card.step === '02' ? 'amethyst' : 'cyan'} />
                  <div className="flex items-center justify-between">
                    <div className="glass-surface flex h-11 w-11 items-center justify-center rounded-xl">
                      {card.icon}
                    </div>
                    <span className="glass-surface rounded px-2 py-0.5 font-mono text-[10px] font-bold text-[#14532D] dark:text-[#C084FC]">
                      {card.tag} // {card.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-[#0F3D24] dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#1A2E22] dark:text-slate-300">
                    {card.body}
                  </p>
                </div>
              ))}
            </div>

            {/* Semantic Verdict Legend */}
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              <div className="glass-surface flex items-center gap-3 rounded-xl px-4 py-3.5 text-xs">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
                <div>
                  <span className="font-mono font-bold text-[#14532D] dark:text-[#00F0FF]">
                    {t('legendVerified')}
                  </span>
                  <span className="block text-[#1A2E22] dark:text-slate-300">
                    {t('legendVerifiedSub')}
                  </span>
                </div>
              </div>
              <div className="glass-surface flex items-center gap-3 rounded-xl px-4 py-3.5 text-xs">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309] dark:text-[#A855F7]" />
                <div>
                  <span className="font-mono font-bold text-[#92400E] dark:text-[#C084FC]">
                    {t('legendReview')}
                  </span>
                  <span className="block text-[#1A2E22] dark:text-slate-300">
                    {t('legendReviewSub')}
                  </span>
                </div>
              </div>
              <div className="glass-surface flex items-center gap-3 rounded-xl px-4 py-3.5 text-xs">
                <ShieldAlert className="h-4 w-4 shrink-0 text-[#BE123C] dark:text-[#FF2A6D]" />
                <div>
                  <span className="font-mono font-bold text-[#BE123C] dark:text-[#FF2A6D]">
                    {t('legendTamper')}
                  </span>
                  <span className="block text-[#1A2E22] dark:text-slate-300">
                    {t('legendTamperSub')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Understandable Checks */}
        <section id="forensic-checks" className="py-20 md:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#14532D] dark:text-[#C084FC]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#14532D] dark:bg-[#00F0FF]" />
                  {t('checksTag')}
                </div>
                <h2 className="mt-3 font-display text-3xl font-extrabold leading-snug tracking-tight text-[#0F3D24] dark:text-white sm:text-4xl">
                  {t('checksTitle')}
                </h2>
              </div>
              <p className="max-w-md text-sm text-[#1A2E22] dark:text-slate-300">
                {t('checksSubtitle')}
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {[
                {
                  code: 'CHK-01 // TIMELINE',
                  icon: <FileSearch className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />,
                  title: t('chk1Title'),
                  summary: t('chk1Body'),
                  tip: t('chk1Tip'),
                },
                {
                  code: 'CHK-02 // SIGNATURES',
                  icon: <Layers className="h-5 w-5 text-[#BE123C] dark:text-[#FF2A6D]" />,
                  title: t('chk2Title'),
                  summary: t('chk2Body'),
                  tip: t('chk2Tip'),
                },
                {
                  code: 'CHK-03 // ELA & AADHAAR',
                  icon: <Scale className="h-5 w-5 text-[#92400E] dark:text-[#A855F7]" />,
                  title: t('chk3Title'),
                  summary: t('chk3Body'),
                  tip: t('chk3Tip'),
                },
                {
                  code: 'CHK-04 // MERKLE',
                  icon: <GitBranch className="h-5 w-5 text-[#14532D] dark:text-[#00F0FF]" />,
                  title: t('chk4Title'),
                  summary: t('chk4Body'),
                  tip: t('chk4Tip'),
                },
              ].map((item) => (
                <div
                  key={item.code}
                  className="cyber-panel magnetic-glow relative rounded-2xl p-6"
                >
                  <CornerReticles tone="amethyst" />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="glass-surface flex h-10 w-10 items-center justify-center rounded-xl">
                        {item.icon}
                      </div>
                      <h3 className="text-lg font-bold text-[#0F3D24] dark:text-white">
                        {item.title}
                      </h3>
                    </div>
                    <span className="hidden font-mono text-[10px] text-[#3D5245] sm:inline dark:text-[#67E8F9]/80">
                      {item.code}
                    </span>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-[#1A2E22] dark:text-slate-300">
                    {item.summary}
                  </p>
                  <div className="glass-surface mt-4 rounded-xl px-4 py-3 text-xs leading-relaxed text-[#14532D] dark:text-[#67E8F9]">
                    {item.tip}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Privacy & Merkle Seal */}
        <section
          id="merkle-seal"
          className="border-t border-[#14532D]/15 bg-gradient-to-b from-[#EDE3D2]/65 to-[#DCE7DF]/60 py-20 backdrop-blur-md md:py-24 dark:border-[#8B5CF6]/20 dark:bg-none dark:bg-[#07070B]/90"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-6">
                <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#14532D] dark:text-[#00F0FF]">
                  <Lock className="h-3.5 w-3.5 text-[#14532D] dark:text-[#A855F7]" />
                  {t('privacyTag')}
                </div>
                <h2 className="mt-3 font-display text-3xl font-extrabold leading-snug tracking-tight text-[#0F3D24] dark:text-white sm:text-4xl">
                  {t('privacyTitle')}
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-[#1A2E22] dark:text-slate-300 sm:text-base">
                  {t('privacyP1')}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#1A2E22] dark:text-slate-300 sm:text-base">
                  {t('privacyP2')}
                </p>

                <div className="mt-7">
                  <button
                    type="button"
                    onClick={onNavigateLogin}
                    className="magnetic-glow group inline-flex items-center gap-2 rounded-full border border-[#0F3D24] bg-gradient-to-r from-[#14532D] to-[#166534] px-6 py-3 text-sm font-extrabold text-[#FAF6F0] shadow-md hover:from-[#0F3D24] hover:to-[#14532D] dark:border-[#00F0FF]/55 dark:bg-none dark:bg-[#00F0FF] dark:text-[#030305] dark:shadow-lg dark:shadow-[#00F0FF]/20"
                  >
                    <span>{t('privacyCta')}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>

              {/* Merkle Branch Connector Diagram */}
              <div className="min-w-0 lg:col-span-6">
                <div className="cyber-panel-cyan relative rounded-3xl p-6">
                  <CornerReticles tone="cyan" />
                  <div className="flex items-center justify-between border-b border-[#14532D]/15 pb-3 dark:border-[#8B5CF6]/25">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#14532D] dark:text-[#00F0FF]">
                      Merkle Seal Architecture
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#3D5245] dark:text-[#C084FC]">
                      1 Root = N Documents
                    </span>
                  </div>

                  <div className="mt-5 space-y-3 font-mono text-xs">
                    <div className="glass-surface rounded-xl p-3.5">
                      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]">
                        <span>1. Private Document (Stays on Device)</span>
                        <span className="h-2 w-2 rounded-full bg-[#14532D] ds-pulse-node dark:bg-[#00F0FF]" />
                      </div>
                      <div className="mt-1 text-[#0F3D24] dark:text-white">
                        Certificate.pdf &rarr; Local SHA-256 Digest
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="glass-surface rounded-xl p-3">
                        <div className="text-[10px] text-[#3D5245] dark:text-slate-400">
                          Doc Leaf Hash
                        </div>
                        <div className="mt-1 truncate text-[#14532D] dark:text-[#00F0FF]">
                          4e91c8...a03f
                        </div>
                      </div>
                      <div className="glass-surface rounded-xl p-3">
                        <div className="text-[10px] text-[#3D5245] dark:text-slate-400">
                          Sibling Proof
                        </div>
                        <div className="mt-1 truncate text-[#1A2E22] dark:text-[#C084FC]">
                          b72a11...9e4d
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-center py-0.5" aria-hidden="true">
                      <div className="h-5 w-px bg-[#14532D]/35 ds-pulse-node dark:bg-gradient-to-b dark:from-[#00F0FF] dark:to-[#A855F7]" />
                    </div>

                    <div className="rounded-xl border border-[#14532D]/35 bg-gradient-to-r from-[#F5EFE6]/90 to-[#DCE7DF]/90 p-3.5 backdrop-blur-md dark:border-[#A855F7]/45 dark:from-[#8B5CF6]/20 dark:to-[#00F0FF]/10">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#14532D] dark:text-[#00F0FF]">
                          2. Single Anchored Batch Root
                        </span>
                        <span className="text-[10px] text-[#3D5245] dark:text-[#C084FC]">
                          Zero PII Stored
                        </span>
                      </div>
                      <div className="mt-1 truncate text-[#0F3D24] dark:text-white">
                        Root: 8d40f7e2a91b33c6...12fe98a4
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with Reviewer Disclaimer & Sign In */}
      <footer className="relative z-10 border-t border-[#14532D]/15 bg-[#FAF6F0]/90 py-10 backdrop-blur-xl dark:border-[#8B5CF6]/20 dark:bg-[#07070B]/95">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F3D24] dark:text-white">
              <ShieldCheck className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
              <span>{t('brandName')}</span>
            </div>
            <p className="text-xs leading-relaxed text-[#3D5245] dark:text-slate-400">
              <strong className="text-[#0F3D24] dark:text-[#C084FC]">
                {t('footerDisclaimerPrefix')}
              </strong>{' '}
              {t('footerDisclaimerBody')}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="magnetic-glow inline-flex items-center gap-2 rounded-full border border-[#0F3D24] bg-gradient-to-r from-[#14532D] to-[#166534] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#FAF6F0] hover:from-[#0F3D24] hover:to-[#14532D] dark:border-[#00F0FF]/45 dark:bg-none dark:bg-[#13131E] dark:text-[#00F0FF] dark:hover:bg-[#00F0FF] dark:hover:text-[#030305]"
            >
              <span>{t('signIn')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
