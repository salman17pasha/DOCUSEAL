import React from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS, LanguageCode } from '../i18n/translations';

interface LanguageSelectorProps {
  variant?: 'compact' | 'grid';
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ variant = 'compact' }) => {
  const { lang, setLang } = useLanguage();

  if (variant === 'grid') {
    return (
      <div
        role="radiogroup"
        aria-label="Display language"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {LANGUAGE_OPTIONS.map((opt) => {
          const active = lang === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setLang(opt.code)}
              className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition ${
                active
                  ? 'border-[#14532D] bg-gradient-to-br from-[#F5EFE6] to-[#DCE7DF] ring-2 ring-[#14532D]/25 dark:border-[#00F0FF] dark:bg-none dark:bg-[#0D0D14]/90 dark:ring-[#00F0FF]/25'
                  : 'glass-surface hover:border-[#14532D]/45 dark:hover:border-[#00F0FF]/45'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span
                  className={`font-mono text-[10px] font-bold uppercase ${
                    active
                      ? 'text-[#14532D] dark:text-[#00F0FF]'
                      : 'text-[#3D5245] dark:text-[#C084FC]'
                  }`}
                >
                  {opt.shortCode}
                </span>
                <span className="text-[10px] text-[#3D5245] dark:text-slate-400">
                  {opt.englishName}
                </span>
              </div>
              <span className="mt-1 text-sm font-bold text-[#0F3D24] dark:text-white">
                {opt.nativeLabel}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="glass-surface inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
      <Globe className="h-3.5 w-3.5 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
      <label htmlFor="ds-lang-select" className="sr-only">
        Select Language
      </label>
      <select
        id="ds-lang-select"
        value={lang}
        onChange={(e) => setLang(e.target.value as LanguageCode)}
        aria-label="Select display language"
        className="cursor-pointer bg-transparent pr-1 font-mono text-[11px] font-bold text-[#0F3D24] focus:outline-none dark:text-[#67E8F9]"
      >
        {LANGUAGE_OPTIONS.map((opt) => (
          <option
            key={opt.code}
            value={opt.code}
            className="bg-[#FAF6F0] text-[#0F3D24] dark:bg-[#0D0D14] dark:text-slate-100"
          >
            {opt.shortCode} | {opt.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
};
