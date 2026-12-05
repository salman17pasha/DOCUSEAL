import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Layers,
  Lock,
  Mail,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { UserRole } from '../lib/auth/roles';
import { CyberBackdrop } from './CyberBackdrop';
import { CornerReticles, LiveHexTicker } from './CyberHudPrimitives';
import { LanguageSelector } from './LanguageSelector';

interface LoginPageProps {
  onLoginSuccess: (email: string, role: UserRole) => void;
  onBackToLanding: () => void;
  guardMessage?: string | null;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginSuccess,
  onBackToLanding,
  guardMessage,
  isDark = true,
  onToggleTheme,
}) => {
  const { t } = useLanguage();
  const [selectedRole, setSelectedRole] = useState<UserRole>('verifier');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const roleCards: {
    id: UserRole;
    title: string;
    subtitle: string;
    badge: string;
    summary: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'verifier',
      title: t('roleVerifierTitle'),
      subtitle: t('roleVerifierSub'),
      badge: t('roleVerifierBadge'),
      summary: t('roleVerifierDesc'),
      icon: <FileCheck2 className="h-4 w-4" />,
    },
    {
      id: 'issuer',
      title: t('roleIssuerTitle'),
      subtitle: t('roleIssuerSub'),
      badge: t('roleIssuerBadge'),
      summary: t('roleIssuerDesc'),
      icon: <Layers className="h-4 w-4" />,
    },
  ];

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmedEmail = email.trim();
    let hasError = false;

    if (!trimmedEmail) {
      setEmailError('Email address is required.');
      hasError = true;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Enter a valid institutional or personal email address.');
      hasError = true;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError('Password is required.');
      hasError = true;
    } else if (password.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      hasError = true;
    } else {
      setPasswordError(null);
    }

    if (hasError) {
      setFormError('Please resolve the highlighted credential fields before signing in.');
      return;
    }

    setFormError(null);
    onLoginSuccess(trimmedEmail, selectedRole);
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-hidden bg-gradient-to-br from-[#F5EFE6] via-[#EDE3D2] to-[#DCE7DF] text-[#1A2E22] selection:bg-[#14532D]/20 selection:text-[#0F3D24] dark:bg-[#030305] dark:bg-none dark:text-slate-100 dark:selection:bg-[#00F0FF]/25 dark:selection:text-white">
      <CyberBackdrop subtle />

      <div className="relative z-20">
        <LiveHexTicker />
      </div>

      {/* Top Glass Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <button
          type="button"
          onClick={onBackToLanding}
          className="magnetic-glow glass-surface group inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#14532D] hover:border-[#14532D] dark:text-[#C084FC] dark:hover:border-[#00F0FF]/60 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
          <span>{t('backToLanding')}</span>
        </button>

        <div className="flex items-center gap-2.5">
          <LanguageSelector variant="compact" />

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              title={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="glass-surface flex h-8 w-8 items-center justify-center rounded-full text-[#14532D] transition dark:text-[#C084FC] dark:hover:text-[#00F0FF]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          )}

          <div className="hidden items-center gap-2 sm:flex">
            <div className="glass-surface flex h-8 w-8 items-center justify-center rounded-lg">
              <ShieldCheck className="h-4 w-4 text-[#14532D] dark:text-[#00F0FF]" />
            </div>
            <span className="font-display text-sm font-extrabold tracking-tight text-[#0F3D24] dark:text-white">
              {t('brandName')}
            </span>
          </div>
        </div>
      </header>

      {/* Main Frosted Glass Login Card */}
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center px-5 py-8">
        <div className="ds-animate-rise cyber-panel-cyan relative w-full overflow-hidden rounded-3xl p-7 sm:p-8">
          <CornerReticles tone="cyan" />

          <div className="relative z-10 mb-6">
            <div className="flex items-center justify-between gap-2">
              <div className="glass-surface inline-flex items-center gap-2 rounded-full px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#14532D] dark:border-[#A855F7]/40 dark:bg-[#13131E] dark:text-[#C084FC]">
                <Lock className="h-3 w-3 text-[#14532D] dark:text-[#00F0FF]" />
                AUTH_GATE::ROLE_SCOPED
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#14532D] dark:text-[#00F0FF]">
                <Radio className="h-3 w-3 ds-pulse-node" />
                TLS_LOCAL
              </span>
            </div>

            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#0F3D24] dark:text-white">
              {t('loginTitlePrefix')}{' '}
              <span className="text-[#166534] dark:text-[#00F0FF]">{t('loginTitleHighlight')}</span>
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#1A2E22] dark:text-slate-300 sm:text-sm">
              {t('loginSubtitle')}
            </p>
          </div>

          {guardMessage && (
            <div
              role="alert"
              className="relative z-10 mb-5 flex items-start gap-2.5 rounded-xl border border-[#BE123C]/40 bg-[#FFF1F2]/90 p-3.5 text-xs text-[#BE123C] backdrop-blur-md dark:border-[#FF2A6D]/55 dark:bg-[#FF2A6D]/15 dark:text-[#FFD1E0]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C] dark:text-[#FF2A6D]" />
              <span>{guardMessage}</span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="relative z-10 mb-5 flex items-start gap-2.5 rounded-xl border border-[#BE123C]/45 bg-[#FFF1F2]/90 p-3.5 text-xs font-medium text-[#BE123C] backdrop-blur-md dark:border-[#FF2A6D]/60 dark:bg-[#FF2A6D]/15 dark:text-[#FFD1E0]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C] dark:text-[#FF2A6D]" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="relative z-10 space-y-5">
            {/* Strict Role Selector */}
            <div>
              <span className="block font-mono text-xs font-semibold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]">
                {t('loginRoleLabel')}
              </span>
              <div
                role="radiogroup"
                aria-label={t('loginRoleLabel')}
                className="mt-2 grid gap-2.5 sm:grid-cols-2"
              >
                {roleCards.map((card) => {
                  const active = selectedRole === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedRole(card.id)}
                      className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition backdrop-blur-md ${
                        active
                          ? 'border-[#14532D] bg-gradient-to-br from-[#F5EFE6] to-[#DCE7DF] ring-2 ring-[#14532D]/25 dark:border-[#00F0FF] dark:bg-none dark:bg-[#0D0D14]/90 dark:ring-[#00F0FF]/25'
                          : 'glass-surface hover:border-[#14532D]/45 dark:hover:border-[#00F0FF]/45'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                            active
                              ? 'text-[#14532D] dark:text-[#00F0FF]'
                              : 'text-[#3D5245] dark:text-[#C084FC]'
                          }`}
                        >
                          {card.icon}
                          {card.badge}
                        </span>
                        {active && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#14532D] dark:text-[#00F0FF]" />
                        )}
                      </div>
                      <span className="mt-2 text-xs font-bold text-[#0F3D24] dark:text-white">
                        {card.title}
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-[#166534] dark:text-[#67E8F9]">
                        {card.subtitle}
                      </span>
                      <p className="mt-1.5 text-[11px] leading-snug text-[#3D5245] dark:text-slate-400">
                        {card.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="login-email"
                className="block font-mono text-xs font-semibold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]"
              >
                {t('loginEmailLabel')}
              </label>
              <div className="relative mt-2">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#3D5245] dark:text-[#A855F7]" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  placeholder={
                    selectedRole === 'issuer'
                      ? 'registrar@institution.org'
                      : 'reviewer@institution.org'
                  }
                  aria-invalid={Boolean(emailError)}
                  className={`w-full rounded-xl border bg-[#FAF6F0]/85 py-3 pl-10 pr-4 text-sm text-[#0F3D24] placeholder:text-[#3D5245]/60 backdrop-blur-md transition-all focus:outline-none focus:ring-2 dark:bg-[#07070B]/90 dark:text-white dark:placeholder:text-slate-500 ${
                    emailError
                      ? 'border-[#BE123C] focus:border-[#BE123C] focus:ring-[#BE123C]/20 dark:border-[#FF2A6D] dark:focus:border-[#FF2A6D] dark:focus:ring-[#FF2A6D]/30'
                      : 'border-[#14532D]/25 focus:border-[#14532D] focus:ring-[#14532D]/20 dark:border-[#8B5CF6]/35 dark:focus:border-[#00F0FF] dark:focus:ring-[#00F0FF]/25'
                  }`}
                />
              </div>
              {emailError && (
                <p className="mt-1.5 font-mono text-xs font-medium text-[#BE123C] dark:text-[#FF2A6D]">
                  {emailError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block font-mono text-xs font-semibold uppercase tracking-wider text-[#14532D] dark:text-[#67E8F9]"
              >
                {t('loginPasswordLabel')}
              </label>
              <div className="relative mt-2">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#3D5245] dark:text-[#A855F7]" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder={t('loginPasswordPlaceholder')}
                  aria-invalid={Boolean(passwordError)}
                  className={`w-full rounded-xl border bg-[#FAF6F0]/85 py-3 pl-10 pr-12 text-sm text-[#0F3D24] placeholder:text-[#3D5245]/60 backdrop-blur-md transition-all focus:outline-none focus:ring-2 dark:bg-[#07070B]/90 dark:text-white dark:placeholder:text-slate-500 ${
                    passwordError
                      ? 'border-[#BE123C] focus:border-[#BE123C] focus:ring-[#BE123C]/20 dark:border-[#FF2A6D] dark:focus:border-[#FF2A6D] dark:focus:ring-[#FF2A6D]/30'
                      : 'border-[#14532D]/25 focus:border-[#14532D] focus:ring-[#14532D]/20 dark:border-[#8B5CF6]/35 dark:focus:border-[#00F0FF] dark:focus:ring-[#00F0FF]/25'
                  }`}
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t('loginHidePassword') : t('loginShowPassword')}
                  aria-pressed={showPassword}
                  aria-controls="login-password"
                  title={showPassword ? t('loginHidePassword') : t('loginShowPassword')}
                  className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#3D5245] transition hover:bg-[#14532D]/10 hover:text-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/35 dark:text-slate-300 dark:hover:bg-[#13131E] dark:hover:text-[#00F0FF] dark:focus:ring-[#00F0FF]/40"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {passwordError && (
                <p className="mt-1.5 font-mono text-xs font-medium text-[#BE123C] dark:text-[#FF2A6D]">
                  {passwordError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="magnetic-glow group flex w-full items-center justify-center gap-2 rounded-full border border-[#0F3D24] bg-gradient-to-r from-[#14532D] to-[#166534] px-6 py-3.5 text-sm font-extrabold text-[#FAF6F0] shadow-md hover:from-[#0F3D24] hover:to-[#14532D] dark:border-[#00F0FF]/60 dark:from-[#8B5CF6] dark:to-[#00F0FF]/85 dark:text-white dark:shadow-lg dark:shadow-[#00F0FF]/20"
            >
              <span>
                {selectedRole === 'issuer'
                  ? t('loginSignInAsIssuer')
                  : t('loginSignInAsVerifier')}
              </span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </form>

          <div className="relative z-10 mt-6 border-t border-[#14532D]/15 pt-4 text-center font-mono text-[11px] text-[#3D5245] dark:border-[#8B5CF6]/20 dark:text-slate-400">
            {t('loginFooterNote')}
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-5 text-center text-[11px] text-[#3D5245] dark:text-slate-400">
        {t('footerDisclaimerBody')}
      </footer>
    </div>
  );
};
