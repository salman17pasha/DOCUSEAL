import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FileWarning,
  FlaskConical,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  getSandboxAuthenticReceipt,
  getSandboxOriginalOfferReceipt,
} from '../data/demoBatches';
import { useLanguage } from '../i18n/LanguageContext';
import { VerificationReceipt } from '../lib/crypto/ledger';
import {
  buildAuthenticCertificatePdfBytes,
  buildMetadataAlteredInvoicePdfBytes,
  buildTamperedOfferLetterPdfBytes,
} from '../lib/sandbox/samplePdfs';
import { CornerReticles } from './CyberHudPrimitives';

interface TamperSandboxProps {
  onLoadIntoVerifier: (
    file: File,
    receipt: VerificationReceipt | null,
    scenarioLabel: string
  ) => void;
}

type ScenarioId = 'authentic-cert' | 'metadata-invoice' | 'tampered-offer';

function bytesToFile(bytes: Uint8Array, fileName: string): File {
  const safeSlice = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  return new File([safeSlice], fileName, { type: 'application/pdf' });
}

function triggerDownload(bytes: Uint8Array, fileName: string): void {
  const safeSlice = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([safeSlice], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export const TamperSandbox: React.FC<TamperSandboxProps> = ({ onLoadIntoVerifier }) => {
  const { t } = useLanguage();
  const [busyScenario, setBusyScenario] = useState<ScenarioId | null>(null);

  const runScenario = async (scenario: ScenarioId, downloadOnly: boolean) => {
    setBusyScenario(scenario);
    try {
      if (scenario === 'authentic-cert') {
        const bytes = await buildAuthenticCertificatePdfBytes();
        const fileName = 'Meridian_Internship_Certificate_Maya_Lin.pdf';
        if (downloadOnly) {
          triggerDownload(bytes, fileName);
          return;
        }
        const receipt = await getSandboxAuthenticReceipt();
        onLoadIntoVerifier(
          bytesToFile(bytes, fileName),
          receipt,
          'Authentic Sealed Internship Certificate (Pre-anchored in Batch #112)'
        );
      } else if (scenario === 'metadata-invoice') {
        const bytes = await buildMetadataAlteredInvoicePdfBytes();
        const fileName = 'Vendor_Invoice_4092_Modified.pdf';
        if (downloadOnly) {
          triggerDownload(bytes, fileName);
          return;
        }
        onLoadIntoVerifier(
          bytesToFile(bytes, fileName),
          null,
          'Metadata-Altered Invoice (Shifted ModDate, consumer editor tags, incremental %%EOF & page size mismatch)'
        );
      } else {
        const bytes = await buildTamperedOfferLetterPdfBytes();
        const fileName = 'TechNova_Offer_Letter_Tampered.pdf';
        if (downloadOnly) {
          triggerDownload(bytes, fileName);
          return;
        }
        const originalReceipt = await getSandboxOriginalOfferReceipt();
        onLoadIntoVerifier(
          bytesToFile(bytes, fileName),
          originalReceipt,
          'Tampered Offer Letter (Salary altered from $88,000 to $142,000 against original Batch #104 receipt)'
        );
      }
    } finally {
      setBusyScenario(null);
    }
  };

  const cards: {
    id: ScenarioId;
    badge: string;
    title: string;
    expectedVerdict: string;
    reticleTone: 'cyan' | 'amethyst' | 'magenta';
    accentClass: string;
    icon: React.ReactNode;
    description: string;
    signals: string[];
  }[] = [
    {
      id: 'authentic-cert',
      badge: 'Scenario 1 // Clean Original',
      title: 'Authentic Sealed Internship Certificate',
      expectedVerdict: 'VERIFIED_ORIGINAL',
      reticleTone: 'cyan',
      accentClass:
        'border-[#14532D]/35 bg-[#14532D]/10 text-[#14532D] dark:border-[#00F0FF]/45 dark:bg-[#00F0FF]/10 dark:text-[#00F0FF]',
      icon: <ShieldCheck className="h-6 w-6 text-[#14532D] dark:text-[#00F0FF]" />,
      description:
        'Generated in-browser with institutional PDF metadata and pre-anchored in Batch #112. Loaded alongside its matching Merkle Verification Receipt.',
      signals: [
        'Exact SHA-256 & Merkle proof verified against Batch #112',
        'CreationDate matches ModDate (single-pass save, 1 %%EOF)',
        'Institutional Producer tag with uniform Letter page size',
      ],
    },
    {
      id: 'metadata-invoice',
      badge: 'Scenario 2 // Metadata & Structural Forensics',
      title: 'Metadata-Altered Vendor Invoice',
      expectedVerdict: 'TAMPERING_INDICATORS_FOUND',
      reticleTone: 'amethyst',
      accentClass:
        'border-[#B45309]/35 bg-[#B45309]/10 text-[#B45309] dark:border-[#A855F7]/50 dark:bg-[#A855F7]/15 dark:text-[#C084FC]',
      icon: <FileWarning className="h-6 w-6 text-[#B45309] dark:text-[#C084FC]" />,
      description:
        'Simulates an invoice edited days after issuance in a web PDF editor, with an appended incremental revision and a spliced Appendix page.',
      signals: [
        'ModDate shifted 6.3 days after CreationDate',
        'Consumer editor tags: Canva PDF Export & iLovePDF Online Editor',
        '2 %%EOF markers & mismatched Page 2 dimensions (Letter vs A4)',
      ],
    },
    {
      id: 'tampered-offer',
      badge: 'Scenario 3 // Cryptographic Seal Break',
      title: 'Tampered TechNova Offer Letter',
      expectedVerdict: 'TAMPERING_INDICATORS_FOUND',
      reticleTone: 'magenta',
      accentClass:
        'border-[#BE123C]/40 bg-[#BE123C]/10 text-[#BE123C] dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]',
      icon: <ShieldAlert className="h-6 w-6 text-[#BE123C] dark:text-[#FF2A6D]" />,
      description:
        'Salary figure was edited from $88,000 to $142,000 while keeping clean metadata. Paired with the original Batch #104 Verification Receipt.',
      signals: [
        'Even clean metadata cannot bypass SHA-256 seal detection',
        'Computed SHA-256 fails to match Batch #104 receipt docHash',
        'Merkle inclusion proof fails against anchored Batch #104 root',
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="cyber-panel relative rounded-2xl p-5">
        <CornerReticles tone="cyan" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="glass-surface mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#14532D] dark:text-[#00F0FF]">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#14532D] dark:text-[#00F0FF]">
                <Radio className="h-3 w-3 ds-pulse-node" />
                <span>MODULE 02 // IN-BROWSER ADVERSARIAL TESTBENCH</span>
              </div>
              <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F3D24] dark:text-white sm:text-2xl">
                {t('sandboxTitle')}
              </h1>
              <p className="mt-1 text-sm text-[#3D5245] dark:text-slate-300">
                {t('sandboxSub')}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {cards.map((card) => {
          const isBusy = busyScenario === card.id;
          return (
            <div
              key={card.id}
              className="cyber-panel magnetic-glow relative flex flex-col justify-between rounded-2xl p-5"
            >
              <CornerReticles tone={card.reticleTone} />
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#3D5245] dark:text-slate-400">
                    {card.badge}
                  </span>
                  {card.icon}
                </div>

                <h2 className="mt-2.5 text-lg font-bold text-[#0F3D24] dark:text-white">
                  {card.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#3D5245] dark:text-slate-300">
                  {card.description}
                </p>

                <div
                  className={`mt-4 rounded-xl border px-3 py-2 text-xs backdrop-blur-sm ${card.accentClass}`}
                >
                  <span className="font-semibold">Expected Verdict: </span>
                  <code className="font-mono font-bold">{card.expectedVerdict}</code>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-[#3D5245] dark:text-slate-300">
                  {card.signals.map((sig) => (
                    <li key={sig} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
                      <span>{sig}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-col gap-2 border-t border-slate-900/10 pt-4 dark:border-[#8B5CF6]/20">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void runScenario(card.id, false)}
                  className="magnetic-glow inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#14532D] bg-[#14532D] px-4 py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#0F3D24] disabled:opacity-60 dark:border-[#00F0FF]/55 dark:bg-[#00F0FF] dark:text-[#030305] dark:hover:bg-[#67E8F9]"
                >
                  <span>{isBusy ? 'Generating PDF…' : t('sandboxLoadBtn')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void runScenario(card.id, true)}
                  className="glass-surface inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 font-mono text-xs font-semibold text-[#0F3D24] transition hover:border-[#14532D]/50 hover:text-[#14532D] disabled:opacity-60 dark:text-[#C084FC] dark:hover:border-[#00F0FF]/50 dark:hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t('sandboxDownloadBtn')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
