import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Lock,
  LogOut,
  Moon,
  Radio,
  Save,
  Scale,
  SlidersHorizontal,
  Sun,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { UserRole, getRoleFullDescription } from '../lib/auth/roles';
import { DocumentCategory } from '../lib/forensics/types';
import { CornerReticles } from './CyberHudPrimitives';
import { LanguageSelector } from './LanguageSelector';

export interface ReviewerProfile {
  fullName: string;
  email: string;
  roleType:
    | 'Student'
    | 'Small Business Reviewer'
    | 'Citizen'
    | 'Verifier Operator'
    | 'Institutional Registrar';
  organizationName: string;
  defaultContext: DocumentCategory;
}

export const REVIEWER_PROFILE_STORAGE_KEY = 'docuseal_reviewer_profile_v1';
export const EXPLANATION_MODE_STORAGE_KEY = 'docuseal_explanation_mode_v1';

export function loadReviewerProfile(fallbackEmail = ''): ReviewerProfile {
  try {
    const raw = localStorage.getItem(REVIEWER_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReviewerProfile>;
      return {
        fullName: parsed.fullName || '',
        email: parsed.email || fallbackEmail,
        roleType: parsed.roleType || 'Verifier Operator',
        organizationName: parsed.organizationName || '',
        defaultContext: parsed.defaultContext || 'Auto-Detect',
      };
    }
  } catch {
    // Ignore storage error
  }
  return {
    fullName: '',
    email: fallbackEmail,
    roleType: 'Verifier Operator',
    organizationName: '',
    defaultContext: 'Auto-Detect',
  };
}

interface SettingsViewProps {
  isDark: boolean;
  onSetTheme: (dark: boolean) => void;
  compactExplanations: boolean;
  onToggleCompactExplanations: (compact: boolean) => void;
  profile: ReviewerProfile;
  onSaveProfile: (next: ReviewerProfile) => void;
  onOpenTerms: () => void;
  onRequestSignOut: () => void;
  userRole?: UserRole;
}

const ROLE_OPTIONS: ReviewerProfile['roleType'][] = [
  'Student',
  'Small Business Reviewer',
  'Citizen',
  'Verifier Operator',
  'Institutional Registrar',
];

const CONTEXT_OPTIONS: DocumentCategory[] = [
  'Auto-Detect',
  'Government ID / Aadhaar',
  'Certificate',
  'Invoice',
  'Offer Letter',
  'Approval Document',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  isDark,
  onSetTheme,
  compactExplanations,
  onToggleCompactExplanations,
  profile,
  onSaveProfile,
  onOpenTerms,
  onRequestSignOut,
  userRole = 'verifier',
}) => {
  const { t, tCategory } = useLanguage();
  const [draft, setDraft] = useState<ReviewerProfile>(profile);
  const [savedBanner, setSavedBanner] = useState<boolean>(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const handleSubmitProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(draft);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2600);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="cyber-panel relative rounded-2xl p-5">
        <CornerReticles tone="amethyst" />
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#14532D] dark:text-[#00F0FF]">
          <Radio className="h-3 w-3 ds-pulse-node" />
          <span>{t('settingsModuleTag')}</span>
        </div>
        <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F3D24] dark:text-white sm:text-2xl">
          {t('settingsTitle')}
        </h1>
        <p className="mt-1 text-sm text-[#3D5245] dark:text-slate-300">
          {t('settingsSubtitle')}
        </p>
      </div>

      {/* 7-Language Localization Selector Card */}
      <div className="cyber-panel-cyan relative rounded-2xl p-5">
        <CornerReticles tone="cyan" />
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
            <div>
              <h2 className="font-sans text-sm font-bold text-[#0F3D24] dark:text-white">
                {t('settingsLanguageTitle')}
              </h2>
              <p className="text-xs text-[#3D5245] dark:text-slate-400">
                {t('settingsLanguageSub')}
              </p>
            </div>
          </div>
        </div>
        <LanguageSelector variant="grid" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Appearance + Session & Legal */}
        <div className="space-y-6 lg:col-span-5">
          {/* Appearance */}
          <div className="cyber-panel-cyan relative rounded-2xl p-5">
            <CornerReticles tone="cyan" />
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
              <h2 className="font-sans text-sm font-bold text-[#0F3D24] dark:text-white">
                {t('settingsAppearanceTitle')}
              </h2>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#0F3D24] dark:text-slate-200">
                  {t('settingsColorMode')}
                </p>
                <p className="mt-0.5 text-xs text-[#3D5245] dark:text-slate-400">
                  {t('settingsColorModeSub')}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSetTheme(false)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                      !isDark
                        ? 'border-[#14532D] bg-gradient-to-br from-[#F5EFE6] to-[#DCE7DF] ring-2 ring-[#14532D]/25'
                        : 'glass-surface hover:border-[#00F0FF]/45'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Sun className={`h-4 w-4 ${!isDark ? 'text-[#14532D]' : 'text-slate-400'}`} />
                      {!isDark && (
                        <span className="rounded bg-[#14532D] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#FAF6F0]">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <span className="mt-2 text-xs font-bold text-[#0F3D24] dark:text-white">
                      {t('settingsDayMode')}
                    </span>
                    <span className="text-[11px] text-[#3D5245] dark:text-slate-400">
                      Forest Green &amp; Beige
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSetTheme(true)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                      isDark
                        ? 'border-[#00F0FF] bg-[#0D0D14]/90 ring-2 ring-[#00F0FF]/25'
                        : 'glass-surface hover:border-[#14532D]/40'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Moon
                        className={`h-4 w-4 ${isDark ? 'text-[#00F0FF]' : 'text-[#3D5245]'}`}
                      />
                      {isDark && (
                        <span className="rounded bg-[#00F0FF] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#030305]">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <span className="mt-2 text-xs font-bold text-[#0F3D24] dark:text-white">
                      {t('settingsNightMode')}
                    </span>
                    <span className="text-[11px] text-[#3D5245] dark:text-slate-400">
                      Jet Black, Amethyst &amp; Cyan
                    </span>
                  </button>
                </div>
              </div>

              <div className="border-t border-[#14532D]/15 pt-4 dark:border-[#8B5CF6]/20">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#0F3D24] dark:text-slate-200">
                      {t('settingsDensityTitle')}
                    </p>
                    <p className="mt-0.5 text-xs text-[#3D5245] dark:text-slate-400">
                      {compactExplanations
                        ? t('settingsDensityCompact')
                        : t('settingsDensityDetailed')}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={compactExplanations}
                    onClick={() => onToggleCompactExplanations(!compactExplanations)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      compactExplanations
                        ? 'bg-[#14532D] dark:bg-[#00F0FF]'
                        : 'bg-[#E6D8C3] dark:bg-[#8B5CF6]/45'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        compactExplanations ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
                <div className="mt-2 flex gap-2 font-mono text-[10px]">
                  <span
                    className={`rounded px-2 py-0.5 ${
                      !compactExplanations
                        ? 'bg-[#14532D]/15 font-bold text-[#14532D] dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]'
                        : 'text-[#3D5245] dark:text-slate-400'
                    }`}
                  >
                    {t('settingsDetailedChip')}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 ${
                      compactExplanations
                        ? 'bg-[#14532D]/15 font-bold text-[#14532D] dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]'
                        : 'text-[#3D5245] dark:text-slate-400'
                    }`}
                  >
                    {t('settingsCompactChip')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Session & Legal */}
          <div className="cyber-panel relative rounded-2xl p-5">
            <CornerReticles tone="magenta" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#14532D] dark:text-[#C084FC]" />
                <h2 className="font-sans text-sm font-bold text-[#0F3D24] dark:text-white">
                  {t('settingsSessionTitle')}
                </h2>
              </div>
              <span className="glass-surface inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold text-[#14532D] dark:text-[#00F0FF]">
                <Lock className="h-3 w-3" />
                {userRole === 'issuer' ? t('roleBadgeIssuer') : t('roleBadgeVerifier')}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#1A2E22] dark:text-slate-300">
              {getRoleFullDescription(userRole)}.
            </p>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onOpenTerms}
                className="glass-surface inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-[#0F3D24] transition hover:border-[#14532D]/50 dark:text-[#C084FC] dark:hover:border-[#00F0FF]/50 dark:hover:text-white"
              >
                <Scale className="h-3.5 w-3.5" />
                {t('settingsViewTerms')}
              </button>

              <button
                type="button"
                onClick={onRequestSignOut}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-rose-300 bg-rose-50/90 px-4 py-2.5 text-xs font-bold text-[#BE123C] transition hover:bg-[#BE123C] hover:text-white dark:border-[#FF2A6D]/50 dark:bg-[#FF2A6D]/15 dark:text-[#FF2A6D] dark:hover:bg-[#FF2A6D] dark:hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t('signOut')}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Basic Information & Reviewer Profile */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmitProfile}
            className="cyber-panel relative rounded-2xl p-5 sm:p-6"
          >
            <CornerReticles tone="amethyst" />
            <div className="flex items-center justify-between gap-2 border-b border-[#14532D]/15 pb-4 dark:border-[#8B5CF6]/20">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
                <h2 className="font-sans text-sm font-bold text-[#0F3D24] dark:text-white">
                  {t('settingsProfileTitle')}
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#3D5245] dark:text-[#C084FC]">
                {t('settingsStoredLocally')}
              </span>
            </div>

            {savedBanner && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#14532D]/35 bg-[#EDE3D2]/85 px-3.5 py-2.5 text-xs font-semibold text-[#14532D] dark:border-[#00F0FF]/45 dark:bg-[#00F0FF]/10 dark:text-[#00F0FF]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{t('settingsSavedBanner')}</span>
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-fullname"
                  className="block text-xs font-semibold text-[#0F3D24] dark:text-slate-200"
                >
                  {t('settingsFullName')}
                </label>
                <input
                  id="profile-fullname"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                  placeholder="e.g., Maya Lin"
                  className="mt-1.5 w-full rounded-lg border border-[#14532D]/25 bg-[#FAF6F0]/85 px-3 py-2 text-sm text-[#0F3D24] placeholder:text-[#3D5245]/60 backdrop-blur-md focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-white dark:focus:border-[#00F0FF] dark:focus:ring-[#00F0FF]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-xs font-semibold text-[#0F3D24] dark:text-slate-200"
                >
                  {t('settingsEmail')}
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  placeholder="reviewer@institution.org"
                  className="mt-1.5 w-full rounded-lg border border-[#14532D]/25 bg-[#FAF6F0]/85 px-3 py-2 text-sm text-[#0F3D24] placeholder:text-[#3D5245]/60 backdrop-blur-md focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-white dark:focus:border-[#00F0FF] dark:focus:ring-[#00F0FF]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-role"
                  className="block text-xs font-semibold text-[#0F3D24] dark:text-slate-200"
                >
                  {t('settingsRoleType')}
                </label>
                <select
                  id="profile-role"
                  value={draft.roleType}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      roleType: e.target.value as ReviewerProfile['roleType'],
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#14532D]/25 bg-[#FAF6F0]/85 px-3 py-2 text-sm text-[#0F3D24] backdrop-blur-md focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-white dark:focus:border-[#00F0FF] dark:focus:ring-[#00F0FF]/25"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-org"
                  className="block text-xs font-semibold text-[#0F3D24] dark:text-slate-200"
                >
                  {t('settingsOrgName')}
                </label>
                <input
                  id="profile-org"
                  type="text"
                  value={draft.organizationName}
                  onChange={(e) => setDraft({ ...draft, organizationName: e.target.value })}
                  placeholder="e.g., State Polytechnic Registrar"
                  className="mt-1.5 w-full rounded-lg border border-[#14532D]/25 bg-[#FAF6F0]/85 px-3 py-2 text-sm text-[#0F3D24] placeholder:text-[#3D5245]/60 backdrop-blur-md focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-white dark:focus:border-[#00F0FF] dark:focus:ring-[#00F0FF]/25"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="profile-context"
                  className="block text-xs font-semibold text-[#0F3D24] dark:text-slate-200"
                >
                  {t('settingsDefaultContext')}
                </label>
                <select
                  id="profile-context"
                  value={draft.defaultContext}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      defaultContext: e.target.value as DocumentCategory,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#14532D]/25 bg-[#FAF6F0]/85 px-3 py-2 text-sm text-[#0F3D24] backdrop-blur-md focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 dark:border-[#8B5CF6]/35 dark:bg-[#030305] dark:text-white dark:focus:border-[#00F0FF] dark:focus:ring-[#00F0FF]/25"
                >
                  {CONTEXT_OPTIONS.map((ctx) => (
                    <option key={ctx} value={ctx}>
                      {tCategory(ctx)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end border-t border-[#14532D]/15 pt-4 dark:border-[#8B5CF6]/20">
              <button
                type="submit"
                className="magnetic-glow inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#14532D] to-[#166534] px-6 py-2.5 text-xs font-bold text-[#FAF6F0] shadow-sm transition hover:from-[#0F3D24] hover:to-[#14532D] dark:border dark:border-[#00F0FF]/55 dark:bg-none dark:bg-[#00F0FF] dark:font-extrabold dark:text-[#030305]"
              >
                <Save className="h-4 w-4" />
                {t('settingsSaveProfile')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
