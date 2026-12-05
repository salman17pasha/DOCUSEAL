import React from 'react';
import {
  Database,
  FileCheck2,
  FlaskConical,
  Layers,
  LogOut,
  Moon,
  Scale,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { UserRole } from '../lib/auth/roles';
import { LanguageSelector } from './LanguageSelector';
import { LiquidTabItem, LiquidTabs } from './LiquidTabs';

export type ActiveView = 'verify' | 'issuer' | 'ledger' | 'sandbox' | 'settings' | '404';

interface NavbarProps {
  activeView: ActiveView;
  onSelectView: (view: 'verify' | 'issuer' | 'ledger' | 'sandbox' | 'settings') => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenDisclaimer: () => void;
  userEmail?: string;
  userRole: UserRole;
  onSignOut?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onSelectView,
  isDark,
  onToggleTheme,
  onOpenDisclaimer,
  userEmail,
  userRole,
  onSignOut,
}) => {
  const { t } = useLanguage();

  const navItems: LiquidTabItem<'verify' | 'issuer' | 'ledger' | 'sandbox' | 'settings'>[] =
    userRole === 'issuer'
      ? [
          {
            id: 'issuer',
            label: t('navIssuer'),
            code: '01',
            icon: <Layers className="h-4 w-4" />,
          },
          {
            id: 'settings',
            label: t('navSettings'),
            code: '02',
            icon: <Settings className="h-4 w-4" />,
          },
        ]
      : [
          {
            id: 'verify',
            label: t('navVerify'),
            code: '01',
            icon: <FileCheck2 className="h-4 w-4" />,
          },
          {
            id: 'sandbox',
            label: t('navSandbox'),
            code: '02',
            icon: <FlaskConical className="h-4 w-4" />,
          },
          {
            id: 'ledger',
            label: t('navLedger'),
            code: '03',
            icon: <Database className="h-4 w-4" />,
          },
          {
            id: 'settings',
            label: t('navSettings'),
            code: '04',
            icon: <Settings className="h-4 w-4" />,
          },
        ];

  const defaultHomeView = userRole === 'issuer' ? 'issuer' : 'verify';
  const roleBadgeText =
    userRole === 'issuer' ? t('roleBadgeIssuer') : t('roleBadgeVerifier');

  return (
    <header className="sticky top-0 z-30 border-b border-[#14532D]/15 bg-[#FAF6F0]/90 backdrop-blur-xl dark:border-[#8B5CF6]/25 dark:bg-[#07070B]/95">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectView(defaultHomeView)}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <div className="glass-surface relative flex h-10 w-10 items-center justify-center rounded-xl text-[#14532D] dark:text-[#00F0FF]">
              <ShieldCheck className="h-5 w-5" />
              <span className="absolute -right-1 -top-1 hidden h-2.5 w-2.5 rounded-full bg-[#A855F7] ring-2 ring-[#07070B] dark:block" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-base font-extrabold tracking-tight text-[#0F3D24] dark:text-white sm:text-lg">
                  {t('brandName')}
                </span>
                <span
                  data-testid="active-role-badge"
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                    userRole === 'issuer'
                      ? 'border-amber-400/55 bg-amber-50/90 text-[#92400E] dark:border-[#A855F7]/50 dark:bg-[#A855F7]/15 dark:text-[#C084FC]'
                      : 'border-[#14532D]/30 bg-[#EDE3D2]/85 text-[#14532D] dark:border-[#00F0FF]/45 dark:bg-[#13131E] dark:text-[#00F0FF]'
                  }`}
                >
                  {roleBadgeText}
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#3D5245] dark:text-[#C084FC]/85">
                {t('brandTagline')}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 lg:hidden">
            <LanguageSelector variant="compact" />
            <button
              type="button"
              onClick={onOpenDisclaimer}
              title={t('terms')}
              className="glass-surface inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#0F3D24] dark:text-slate-200"
            >
              <Scale className="h-4 w-4 text-[#14532D] dark:text-[#C084FC]" />
              <span className="sr-only sm:not-sr-only">{t('terms')}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="glass-surface inline-flex items-center justify-center rounded-lg p-2 text-[#0F3D24] dark:text-slate-200"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-[#00F0FF]" />
              ) : (
                <Moon className="h-4 w-4 text-[#14532D]" />
              )}
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                aria-label={t('signOut')}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50/90 px-2.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#BE123C] hover:text-white dark:border-[#FF2A6D]/50 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D] dark:hover:bg-[#FF2A6D] dark:hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">{t('signOut')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Liquid Display Tabs for workspace navigation */}
          {activeView !== '404' ? (
            <LiquidTabs
              ariaLabel="Primary workspace navigation"
              items={navItems}
              activeId={activeView}
              onSelect={(view) => onSelectView(view)}
              className="flex-1 sm:flex-initial"
            />
          ) : null}

          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSelector variant="compact" />

            <button
              type="button"
              onClick={onOpenDisclaimer}
              className="glass-surface inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#0F3D24] transition hover:border-[#14532D]/50 dark:text-slate-200 dark:hover:border-[#00F0FF]/50 dark:hover:text-white"
            >
              <Scale className="h-3.5 w-3.5 text-[#14532D] dark:text-[#C084FC]" />
              {t('terms')}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              title={isDark ? 'Switch to Day Mode (Forest & Beige)' : 'Switch to Night Mode (Dark)'}
              className="glass-surface inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-mono text-xs font-semibold text-[#14532D] transition hover:border-[#14532D]/50 dark:text-[#67E8F9] dark:hover:border-[#00F0FF]/60"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[#00F0FF]" />
                  <span>{t('switchToDay')}</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#14532D]" />
                  <span>{t('switchToNight')}</span>
                </>
              )}
            </button>

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title={userEmail ? `Signed in as ${userEmail}` : t('signOut')}
                className="magnetic-glow inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50/90 px-3 py-2 text-xs font-bold text-[#BE123C] transition hover:bg-[#BE123C] hover:text-white dark:border-[#FF2A6D]/50 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D] dark:hover:bg-[#FF2A6D] dark:hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('signOut')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
