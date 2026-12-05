import React from 'react';
import { ArrowLeft, FileWarning } from 'lucide-react';
import { CornerReticles } from './CyberHudPrimitives';

interface NotFoundViewProps {
  unknownPath?: string;
  onReturnHome: () => void;
  returnLabel?: string;
}

export const NotFoundView: React.FC<NotFoundViewProps> = ({
  unknownPath,
  onReturnHome,
  returnLabel = 'Return to Verify & Triage',
}) => {
  return (
    <div className="cyber-panel-cyan relative mx-auto my-12 max-w-xl rounded-2xl p-8 text-center">
      <CornerReticles tone="magenta" />
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-rose-300 bg-rose-50/90 text-[#BE123C] dark:border-[#FF2A6D]/45 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]">
        <FileWarning className="h-7 w-7" />
      </div>
      <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#BE123C] dark:text-[#FF2A6D]">
        ERROR 404 // ROUTE_NOT_FOUND
      </p>
      <h1 className="mt-2 font-display text-2xl font-bold text-[#0F3D24] dark:text-white">
        Workspace View Not Found
      </h1>
      <p className="mt-3 text-sm text-[#1A2E22] dark:text-slate-300">
        The requested route{' '}
        {unknownPath ? (
          <code className="rounded border border-[#14532D]/25 bg-[#EDE3D2]/70 px-1.5 py-0.5 font-mono text-xs text-[#14532D] dark:border-[#8B5CF6]/30 dark:bg-[#030305] dark:text-[#00F0FF]">
            {unknownPath}
          </code>
        ) : (
          'you entered'
        )}{' '}
        does not correspond to an active DocuSeal Sentinel workspace.
      </p>
      <button
        type="button"
        onClick={onReturnHome}
        className="magnetic-glow mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#14532D] to-[#166534] px-5 py-2.5 text-sm font-bold text-[#FAF6F0] hover:from-[#0F3D24] hover:to-[#14532D] dark:border dark:border-[#00F0FF]/55 dark:bg-none dark:bg-[#00F0FF] dark:text-[#030305]"
      >
        <ArrowLeft className="h-4 w-4" />
        {returnLabel}
      </button>
    </div>
  );
};
