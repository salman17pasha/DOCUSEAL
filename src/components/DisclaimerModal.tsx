import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Lock, Scale, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { CornerReticles } from './CyberHudPrimitives';

interface DisclaimerModalProps {
  isOpen: boolean;
  onAccept: () => void;
  onClose?: () => void;
  requireExplicitAck?: boolean;
  userEmail?: string;
}

export const DisclaimerModal: React.FC<DisclaimerModalProps> = ({
  isOpen,
  onAccept,
  onClose,
  requireExplicitAck = true,
  userEmail,
}) => {
  const { t } = useLanguage();
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (isOpen && requireExplicitAck) {
      setAgreed(false);
    }
  }, [isOpen, requireExplicitAck]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F3D24]/40 p-4 backdrop-blur-sm dark:bg-[#030305]/85"
      role="dialog"
      aria-modal="true"
      aria-labelledby="disclaimer-modal-title"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#14532D]/25 bg-[#FAF6F0] shadow-2xl dark:border-[#00F0FF]/35 dark:bg-[#0D0D14]">
        <CornerReticles tone="cyan" />

        <div className="flex items-center justify-between border-b border-[#14532D]/15 bg-[#EDE3D2] px-6 py-4 dark:border-[#8B5CF6]/25 dark:bg-[#07070B]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#14532D]/25 bg-[#FAF6F0] text-[#14532D] dark:border-[#00F0FF]/40 dark:bg-[#13131E] dark:text-[#00F0FF]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="disclaimer-modal-title"
                className="font-display text-base font-bold text-[#0F3D24] dark:text-[#F8FAFC]"
              >
                {t('termsTitle')}
              </h2>
              {userEmail && (
                <p className="font-mono text-[11px] text-[#3D5245] dark:text-[#C084FC]">
                  Session: {userEmail}
                </p>
              )}
            </div>
          </div>
          {!requireExplicitAck && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('close')}
              className="rounded-lg p-1 text-[#3D5245] hover:bg-[#14532D]/10 hover:text-[#0F3D24] dark:text-slate-400 dark:hover:bg-[#13131E] dark:hover:text-[#00F0FF]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="space-y-4 px-6 py-5 text-sm leading-relaxed text-[#1A2E22] dark:text-[#E2E8F0]">
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-[#A855F7]/45 dark:bg-[#161224]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#92400E] dark:text-[#C084FC]" />
            <div>
              <p className="font-semibold text-[#92400E] dark:text-[#C084FC]">
                {t('termsItem1Title')}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-amber-950 dark:text-[#E2E8F0]">
                {t('termsItem1Body')}
              </p>
            </div>
          </div>

          <ul className="space-y-3 text-xs sm:text-sm">
            <li className="flex items-start gap-2.5 rounded-xl border border-[#14532D]/20 bg-[#EDE3D2]/60 p-3.5 dark:border-[#8B5CF6]/30 dark:bg-[#13131E]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
              <span>
                <strong className="text-[#0F3D24] dark:text-[#F8FAFC]">
                  {t('termsItem2Title')}
                </strong>{' '}
                {t('termsItem2Body')}
              </span>
            </li>

            <li className="flex items-start gap-2.5 rounded-xl border border-[#14532D]/20 bg-[#EDE3D2]/60 p-3.5 dark:border-[#8B5CF6]/30 dark:bg-[#13131E]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D] dark:text-[#C084FC]" />
              <span>
                <strong className="text-[#0F3D24] dark:text-[#F8FAFC]">
                  {t('termsItem3Title')}
                </strong>{' '}
                {t('termsItem3Body')}
              </span>
            </li>
          </ul>

          {requireExplicitAck && (
            <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-xl border border-[#14532D]/25 bg-[#EDE3D2]/70 p-3.5 transition hover:border-[#14532D] dark:border-[#00F0FF]/35 dark:bg-[#13131E] dark:hover:border-[#00F0FF]">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#14532D]/40 text-[#14532D] focus:ring-[#14532D] dark:border-[#8B5CF6] dark:bg-[#07070B] dark:text-[#00F0FF] dark:focus:ring-[#00F0FF]"
              />
              <span className="text-xs font-semibold text-[#0F3D24] dark:text-[#F8FAFC]">
                {t('termsAgreeCheckbox')}
              </span>
            </label>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#14532D]/15 bg-[#EDE3D2] px-6 py-4 dark:border-[#8B5CF6]/25 dark:bg-[#07070B]">
          <div className="hidden items-center gap-1.5 font-mono text-[11px] text-[#3D5245] dark:text-slate-400 sm:flex">
            <Eye className="h-3.5 w-3.5 text-[#14532D] dark:text-[#00F0FF]" />
            <span>{t('termsOncePerSession')}</span>
          </div>

          {requireExplicitAck ? (
            <button
              type="button"
              disabled={!agreed}
              onClick={onAccept}
              className="ml-auto inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#14532D] to-[#166534] px-6 py-2.5 text-xs font-bold text-[#FAF6F0] shadow-sm transition hover:from-[#0F3D24] hover:to-[#14532D] disabled:cursor-not-allowed disabled:opacity-45 dark:border dark:border-[#00F0FF]/55 dark:bg-none dark:bg-[#00F0FF] dark:font-extrabold dark:text-[#030305] dark:hover:bg-[#67E8F9]"
            >
              <ShieldCheck className="h-4 w-4" />
              {t('termsContinue')}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose ?? onAccept}
              className="ml-auto inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#14532D] to-[#166534] px-6 py-2.5 text-xs font-bold text-[#FAF6F0] shadow-sm transition hover:from-[#0F3D24] hover:to-[#14532D] dark:border dark:border-[#00F0FF]/55 dark:bg-none dark:bg-[#00F0FF] dark:font-extrabold dark:text-[#030305]"
            >
              {t('close')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
