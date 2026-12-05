import React from 'react';

interface CornerReticlesProps {
  tone?: 'cyan' | 'amethyst' | 'magenta';
}

export const CornerReticles: React.FC<CornerReticlesProps> = ({ tone = 'cyan' }) => {
  const colorClass =
    tone === 'cyan'
      ? 'border-[#14532D]/40 dark:border-[#00F0FF]/70'
      : tone === 'amethyst'
        ? 'border-[#166534]/30 dark:border-[#A855F7]/75'
        : 'border-[#BE123C]/45 dark:border-[#FF2A6D]/80';

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <span className={`absolute left-0 top-0 h-2.5 w-2.5 border-l-2 border-t-2 ${colorClass}`} />
      <span className={`absolute right-0 top-0 h-2.5 w-2.5 border-r-2 border-t-2 ${colorClass}`} />
      <span
        className={`absolute bottom-0 left-0 h-2.5 w-2.5 border-b-2 border-l-2 ${colorClass}`}
      />
      <span
        className={`absolute bottom-0 right-0 h-2.5 w-2.5 border-b-2 border-r-2 ${colorClass}`}
      />
    </div>
  );
};

interface TelemetrySparklineProps {
  tone?: 'cyan' | 'amethyst' | 'magenta';
}

export const TelemetrySparkline: React.FC<TelemetrySparklineProps> = ({ tone = 'cyan' }) => {
  const strokeClass =
    tone === 'cyan'
      ? 'stroke-[#14532D] dark:stroke-[#00F0FF]'
      : tone === 'amethyst'
        ? 'stroke-[#166534] dark:stroke-[#C084FC]'
        : 'stroke-[#BE123C] dark:stroke-[#FF2A6D]';
  const dotClass =
    tone === 'cyan'
      ? 'fill-[#14532D] dark:fill-[#00F0FF]'
      : tone === 'amethyst'
        ? 'fill-[#166534] dark:fill-[#C084FC]'
        : 'fill-[#BE123C] dark:fill-[#FF2A6D]';

  return (
    <svg
      viewBox="0 0 96 24"
      className="h-5 w-20 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 18 L12 14 L20 16 L30 7 L40 12 L52 4 L62 11 L74 6 L84 9 L94 3"
        className={strokeClass}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="94" cy="3" r="2.2" className={`${dotClass} ds-pulse-node`} />
    </svg>
  );
};

const HEX_STREAM_ITEMS = [
  'WEBCRYPTO::SHA-256 [ONLINE]',
  '0x9F8E4C2A...63A0E9',
  'MERKLE_ENGINE::O(log N)',
  'BATCH-104::ROOT_SYNC_OK',
  '0x3A19D0F4...C9041B',
  'ZERO-UPLOAD::LOCAL_SANDBOX',
  'EOF_REVISION_SCAN::ACTIVE',
  '0x7C44B192...019D8A',
];

export const LiveHexTicker: React.FC = () => {
  const doubled = [...HEX_STREAM_ITEMS, ...HEX_STREAM_ITEMS];

  return (
    <div
      className="overflow-hidden border-b border-[#14532D]/15 bg-[#EDE3D2]/90 py-1.5 font-mono text-[10px] tracking-wider text-[#0F3D24] dark:border-[#8B5CF6]/20 dark:bg-[#07070B]/95 dark:text-[#67E8F9]/85"
      aria-hidden="true"
    >
      <div className="ds-ticker-track gap-8 whitespace-nowrap">
        {doubled.map((item, idx) => (
          <span key={`${item}-${idx}`} className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#14532D] dark:bg-[#A855F7]" />
            <span>{item}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
