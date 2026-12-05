import React from 'react';
import { AlertTriangle, LogOut, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { CornerReticles } from './CyberHudPrimitives';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  userEmail?: string;
  onCancel: () => void;
  onConfirmSignOut: () => void;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  isOpen,
  userEmail,
  onCancel,
  onConfirmSignOut,
}) => {
  const { t } = useLanguage();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F3D24]/40 p-4 backdrop-blur-sm dark:bg-[#030305]/85"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#14532D]/25 bg-[#FAF6F0] shadow-2xl dark:border-[#A855F7]/35 dark:bg-[#0D0D14]">
        <CornerReticles tone="magenta" />

        <div className="flex items-center justify-between border-b border-[#14532D]/15 bg-[#EDE3D2] px-6 py-4 dark:border-[#8B5CF6]/25 dark:bg-[#07070B]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-300 bg-rose-50 text-[#BE123C] dark:border-[#FF2A6D]/45 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D]">
              <LogOut className="h-4 w-4" />
            </div>
            <h2
              id="logout-confirm-title"
              className="font-display text-base font-bold text-[#0F3D24] dark:text-[#F8FAFC]"
            >
              {t('logoutTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t('cancel')}
            className="rounded-lg p-1 text-[#3D5245] hover:bg-[#14532D]/10 hover:text-[#0F3D24] dark:text-slate-400 dark:hover:bg-[#13131E] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 px-6 py-5 text-sm leading-relaxed text-[#1A2E22] dark:text-[#E2E8F0]">
          <p className="font-medium text-[#0F3D24] dark:text-[#F8FAFC]">
            {t('logoutQuestion')}
            {userEmail ? (
              <>
                {' '}
                (<span className="font-mono text-xs text-[#14532D] dark:text-[#00F0FF]">{userEmail}</span>)
              </>
            ) : null}
            ?
          </p>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-[#A855F7]/45 dark:bg-[#161224] dark:text-[#E2E8F0]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E] dark:text-[#C084FC]" />
            <span>{t('logoutWarning')}</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#14532D]/15 bg-[#EDE3D2] px-6 py-4 dark:border-[#8B5CF6]/25 dark:bg-[#07070B]">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#14532D]/25 bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#0F3D24] transition hover:border-[#14532D]/50 dark:border-[#8B5CF6]/40 dark:bg-[#13131E] dark:text-slate-200 dark:hover:border-[#00F0FF]/50 dark:hover:text-white"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirmSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#BE123C] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-800 dark:border dark:border-[#FF2A6D]/60 dark:bg-[#FF2A6D] dark:hover:bg-[#e11d58]"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t('logoutConfirmBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
