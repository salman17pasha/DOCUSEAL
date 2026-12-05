import { useEffect, useState } from 'react';
import { Radio, ShieldAlert, X } from 'lucide-react';
import { BatchIssuer } from './components/BatchIssuer';
import { CyberBackdrop } from './components/CyberBackdrop';
import { LiveHexTicker, TelemetrySparkline } from './components/CyberHudPrimitives';
import { DisclaimerModal } from './components/DisclaimerModal';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { ActiveView, Navbar } from './components/Navbar';
import { NotFoundView } from './components/NotFoundView';
import {
  EXPLANATION_MODE_STORAGE_KEY,
  REVIEWER_PROFILE_STORAGE_KEY,
  ReviewerProfile,
  SettingsView,
  loadReviewerProfile,
} from './components/SettingsView';
import { TamperSandbox } from './components/TamperSandbox';
import { VerifyPreloadPayload, VerifyWorkspace } from './components/VerifyWorkspace';
import { useAnchoredDocs } from './context/AnchoredDocsContext';
import { useLanguage } from './i18n/LanguageContext';
import { UserRole, getRoleDisplayBadge } from './lib/auth/roles';
import { VerificationReceipt } from './lib/crypto/ledger';

const THEME_STORAGE_KEY = 'docuseal_theme_v1';
const AUTH_SESSION_KEY = 'docuseal_auth_session_v1';

interface AuthSession {
  authenticated: true;
  email: string;
  role: UserRole;
  signedInAt: string;
  termsAcceptedThisSession: boolean;
}

type DashboardView = 'verify' | 'issuer' | 'ledger' | 'sandbox' | 'settings';

type AppRoute =
  | { kind: 'landing' }
  | { kind: 'login' }
  | { kind: 'dashboard'; view: DashboardView }
  | { kind: '404'; path: string };

function readNormalizedPath(): string {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const hash = window.location.hash.replace(/^#\/?/, '');
  return hash ? `/${hash.replace(/\/+$/, '')}` : path;
}

function parseRoute(path: string): AppRoute {
  if (path === '/' || path === '/landing') return { kind: 'landing' };
  if (path === '/login') return { kind: 'login' };
  if (path === '/verify' || path === '/dashboard' || path === '/app') {
    return { kind: 'dashboard', view: 'verify' };
  }
  if (path === '/issuer') return { kind: 'dashboard', view: 'issuer' };
  if (path === '/ledger') return { kind: 'dashboard', view: 'ledger' };
  if (path === '/sandbox') return { kind: 'dashboard', view: 'sandbox' };
  if (path === '/settings') return { kind: 'dashboard', view: 'settings' };
  return { kind: '404', path };
}

function getDefaultViewForRole(role: UserRole): DashboardView {
  return role === 'issuer' ? 'issuer' : 'verify';
}

function isViewAllowedForRole(view: DashboardView, role: UserRole): boolean {
  if (role === 'issuer') {
    return view === 'issuer' || view === 'settings';
  }
  return view === 'verify' || view === 'sandbox' || view === 'ledger' || view === 'settings';
}

function getPermissionDenialMessage(attemptedView: DashboardView, role: UserRole): string {
  if (role === 'issuer') {
    return `Permission notice (${getRoleDisplayBadge(role)}): "${attemptedView}" is restricted to Document Verifier accounts. You remain scoped to Batch Issuer & Seal.`;
  }
  return `Permission notice (${getRoleDisplayBadge(role)}): Batch Issuer & Seal write controls are restricted to Certificate Adder accounts. Showing read-only Anchored Ledger Explorer.`;
}

function loadAuthSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.authenticated === true &&
      typeof parsed.email === 'string' &&
      parsed.email.trim().length > 0 &&
      (parsed.role === 'issuer' || parsed.role === 'verifier')
    ) {
      return {
        authenticated: true,
        email: parsed.email,
        role: parsed.role,
        signedInAt:
          typeof parsed.signedInAt === 'string' ? parsed.signedInAt : new Date().toISOString(),
        termsAcceptedThisSession: parsed.termsAcceptedThisSession === true,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function loadCompactMode(): boolean {
  try {
    return localStorage.getItem(EXPLANATION_MODE_STORAGE_KEY) === 'compact';
  } catch {
    return false;
  }
}

export function App() {
  const { t } = useLanguage();
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadAuthSession());
  const [guardMessage, setGuardMessage] = useState<string | null>(() => {
    const initialRoute = parseRoute(readNormalizedPath());
    if (initialRoute.kind === 'dashboard' && !loadAuthSession()) {
      return 'Authentication required. Please sign in to access the protected DocuSeal Sentinel dashboard.';
    }
    return null;
  });

  const [roleGuardNotice, setRoleGuardNotice] = useState<string | null>(() => {
    const parsed = parseRoute(readNormalizedPath());
    const session = loadAuthSession();
    if (parsed.kind === 'dashboard' && session && !isViewAllowedForRole(parsed.view, session.role)) {
      return getPermissionDenialMessage(parsed.view, session.role);
    }
    return null;
  });

  const [route, setRoute] = useState<AppRoute>(() => {
    const parsed = parseRoute(readNormalizedPath());
    const session = loadAuthSession();
    if (parsed.kind === 'dashboard' && !session) {
      return { kind: 'login' };
    }
    if (parsed.kind === 'login' && session) {
      return { kind: 'dashboard', view: getDefaultViewForRole(session.role) };
    }
    if (parsed.kind === 'dashboard' && session && !isViewAllowedForRole(parsed.view, session.role)) {
      return {
        kind: 'dashboard',
        view: session.role === 'verifier' && parsed.view === 'issuer' ? 'ledger' : getDefaultViewForRole(session.role),
      };
    }
    return parsed;
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [compactExplanations, setCompactExplanations] = useState<boolean>(() => loadCompactMode());
  const [reviewerProfile, setReviewerProfile] = useState<ReviewerProfile>(() =>
    loadReviewerProfile(loadAuthSession()?.email ?? '')
  );

  const { anchoredBatches } = useAnchoredDocs();
  const ledgerCount = anchoredBatches.length;
  const [disclaimerOpen, setDisclaimerOpen] = useState<boolean>(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState<boolean>(false);
  const [preloadPayload, setPreloadPayload] = useState<VerifyPreloadPayload | null>(null);

  useEffect(() => {
    const currentPath = readNormalizedPath();
    const parsed = parseRoute(currentPath);
    if (parsed.kind === 'dashboard' && !authSession) {
      window.history.replaceState(null, '', '/login');
      setRoute({ kind: 'login' });
      setGuardMessage(
        'Authentication required. Please sign in to access the protected DocuSeal Sentinel dashboard.'
      );
    } else if (parsed.kind === 'login' && authSession) {
      const target = getDefaultViewForRole(authSession.role);
      window.history.replaceState(null, '', `/${target}`);
      setRoute({ kind: 'dashboard', view: target });
    } else if (
      parsed.kind === 'dashboard' &&
      authSession &&
      !isViewAllowedForRole(parsed.view, authSession.role)
    ) {
      const target: DashboardView =
        authSession.role === 'verifier' && parsed.view === 'issuer'
          ? 'ledger'
          : getDefaultViewForRole(authSession.role);
      setRoleGuardNotice(getPermissionDenialMessage(parsed.view, authSession.role));
      window.history.replaceState(null, '', `/${target}`);
      setRoute({ kind: 'dashboard', view: target });
    }
  }, [authSession]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  useEffect(() => {
    const onPopState = () => {
      const next = parseRoute(readNormalizedPath());
      const session = loadAuthSession();
      if (next.kind === 'dashboard' && !session) {
        window.history.replaceState(null, '', '/login');
        setGuardMessage(
          'Authentication required. Please sign in to access the protected DocuSeal Sentinel dashboard.'
        );
        setRoute({ kind: 'login' });
        return;
      }
      if (next.kind === 'login' && session) {
        const target = getDefaultViewForRole(session.role);
        window.history.replaceState(null, '', `/${target}`);
        setRoute({ kind: 'dashboard', view: target });
        return;
      }
      if (next.kind === 'dashboard' && session && !isViewAllowedForRole(next.view, session.role)) {
        const target: DashboardView =
          session.role === 'verifier' && next.view === 'issuer'
            ? 'ledger'
            : getDefaultViewForRole(session.role);
        setRoleGuardNotice(getPermissionDenialMessage(next.view, session.role));
        window.history.replaceState(null, '', `/${target}`);
        setRoute({ kind: 'dashboard', view: target });
        return;
      }
      setRoute(next);
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onPopState);
    };
  }, []);

  const navigatePath = (nextPath: string, nextRoute: AppRoute) => {
    if (nextRoute.kind === 'dashboard' && !authSession) {
      window.history.replaceState(null, '', '/login');
      setGuardMessage(
        'Authentication required. Please sign in to access the protected DocuSeal Sentinel dashboard.'
      );
      setRoute({ kind: 'login' });
      return;
    }

    if (
      nextRoute.kind === 'dashboard' &&
      authSession &&
      !isViewAllowedForRole(nextRoute.view, authSession.role)
    ) {
      const fallback: DashboardView =
        authSession.role === 'verifier' && nextRoute.view === 'issuer'
          ? 'ledger'
          : getDefaultViewForRole(authSession.role);
      setRoleGuardNotice(getPermissionDenialMessage(nextRoute.view, authSession.role));
      window.history.replaceState(null, '', `/${fallback}`);
      setRoute({ kind: 'dashboard', view: fallback });
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    setRoute(nextRoute);
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleLoginSuccess = (email: string, role: UserRole) => {
    const session: AuthSession = {
      authenticated: true,
      email,
      role,
      signedInAt: new Date().toISOString(),
      termsAcceptedThisSession: false,
    };
    try {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage error
    }
    const landingView = getDefaultViewForRole(role);
    setAuthSession(session);
    setReviewerProfile(loadReviewerProfile(email));
    setGuardMessage(null);
    setRoleGuardNotice(null);
    setLogoutModalOpen(false);
    setRoute({ kind: 'dashboard', view: landingView });
    window.history.pushState(null, '', `/${landingView}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleAcceptTermsThisSession = () => {
    if (!authSession) return;
    const updated: AuthSession = {
      ...authSession,
      termsAcceptedThisSession: true,
    };
    try {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage error
    }
    setAuthSession(updated);
    setDisclaimerOpen(false);
  };

  const handleConfirmSignOut = () => {
    try {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // Ignore storage error
    }
    setLogoutModalOpen(false);
    setDisclaimerOpen(false);
    setRoleGuardNotice(null);
    setAuthSession(null);
    setPreloadPayload(null);
    setGuardMessage(null);
    setRoute({ kind: 'login' });
    window.history.pushState(null, '', '/login');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleNavigateDashboardView = (view: DashboardView) => {
    setRoleGuardNotice(null);
    navigatePath(`/${view}`, { kind: 'dashboard', view });
  };

  const handleToggleCompactExplanations = (compact: boolean) => {
    setCompactExplanations(compact);
    try {
      localStorage.setItem(EXPLANATION_MODE_STORAGE_KEY, compact ? 'compact' : 'detailed');
    } catch {
      // Ignore storage error
    }
  };

  const handleSaveProfile = (nextProfile: ReviewerProfile) => {
    setReviewerProfile(nextProfile);
    try {
      localStorage.setItem(REVIEWER_PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
    } catch {
      // Ignore storage error
    }
  };

  const handleLoadIntoVerifier = (
    file: File,
    receipt: VerificationReceipt | null,
    scenarioLabel?: string
  ) => {
    if (authSession?.role === 'issuer') {
      setRoleGuardNotice(getPermissionDenialMessage('verify', 'issuer'));
      return;
    }
    setPreloadPayload({
      id: Date.now(),
      file,
      receipt,
      scenarioLabel,
    });
    handleNavigateDashboardView('verify');
  };

  if (route.kind === 'landing') {
    return (
      <LandingPage
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onNavigateLogin={() => {
          if (authSession) {
            handleNavigateDashboardView(getDefaultViewForRole(authSession.role));
          } else {
            setGuardMessage(null);
            navigatePath('/login', { kind: 'login' });
          }
        }}
      />
    );
  }

  if (route.kind === 'login' || (route.kind === 'dashboard' && !authSession)) {
    return (
      <LoginPage
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onLoginSuccess={handleLoginSuccess}
        onBackToLanding={() => {
          setGuardMessage(null);
          navigatePath('/', { kind: 'landing' });
        }}
        guardMessage={guardMessage}
      />
    );
  }

  if (route.kind === '404' && !authSession) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#F5EFE6] via-[#EDE3D2] to-[#DCE7DF] px-4 dark:bg-[#030305] dark:bg-none">
        <CyberBackdrop subtle />
        <div className="relative z-10 w-full">
          <NotFoundView
            unknownPath={route.path}
            returnLabel="Return to Landing Page"
            onReturnHome={() => navigatePath('/', { kind: 'landing' })}
          />
        </div>
      </div>
    );
  }

  // Mandatory Terms & Conditions Gate after every login before entering the dashboard workspace
  if (authSession && !authSession.termsAcceptedThisSession) {
    return (
      <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-gradient-to-b from-[#F5EFE6] via-[#EDE3D2] to-[#DCE7DF] text-[#0F3D24] dark:bg-[#030305] dark:bg-none dark:text-slate-100">
        <CyberBackdrop subtle />
        <div className="relative z-30">
          <LiveHexTicker />
        </div>
        <DisclaimerModal
          isOpen={true}
          requireExplicitAck={true}
          userEmail={`${authSession.email} (${getRoleDisplayBadge(authSession.role)})`}
          onAccept={handleAcceptTermsThisSession}
        />
      </div>
    );
  }

  const userRole: UserRole = authSession?.role ?? 'verifier';
  const activeView: ActiveView = route.kind === 'dashboard' ? route.view : '404';
  const webCryptoReady =
    typeof window !== 'undefined' && typeof window.crypto?.subtle?.digest === 'function';

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-gradient-to-b from-[#F5EFE6] via-[#EDE3D2] to-[#DCE7DF] text-[#0F3D24] dark:bg-[#030305] dark:bg-none dark:text-slate-100">
      <CyberBackdrop subtle />

      <div className="relative z-30">
        <LiveHexTicker />
      </div>

      <Navbar
        activeView={activeView}
        onSelectView={handleNavigateDashboardView}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onOpenDisclaimer={() => setDisclaimerOpen(true)}
        userEmail={authSession?.email}
        userRole={userRole}
        onSignOut={() => setLogoutModalOpen(true)}
      />

      {/* Cockpit Diagnostic Strip */}
      <div className="relative z-20 border-b border-[#14532D]/15 bg-[#EDE3D2]/90 px-4 py-2 backdrop-blur-xl sm:px-6 lg:px-8 dark:border-[#8B5CF6]/20 dark:bg-[#07070B]/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#14532D] dark:text-[#00F0FF]">
              <Radio className="h-3.5 w-3.5 ds-pulse-node" />
              WEBCRYPTO: {webCryptoReady ? 'ONLINE' : 'STANDBY'}
            </span>
            <span className="text-[#3D5245] dark:text-[#C084FC]">
              LEDGER_BATCHES: {ledgerCount}
            </span>
            {authSession?.email && (
              <span className="hidden text-[#3D5245] sm:inline dark:text-slate-400">
                OPERATOR:{' '}
                <span className="font-semibold text-[#0F3D24] dark:text-white">
                  {reviewerProfile.fullName.trim() || authSession.email}
                </span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden text-[10px] uppercase tracking-wider text-[#3D5245] sm:inline dark:text-slate-400">
              ENTROPY TELEMETRY
            </span>
            <TelemetrySparkline tone="amethyst" />
          </div>
        </div>
      </div>

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {roleGuardNotice && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950 dark:border-[#A855F7]/50 dark:bg-[#A855F7]/15 dark:text-slate-100"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#B45309] dark:text-[#C084FC]" />
              <span>{roleGuardNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setRoleGuardNotice(null)}
              aria-label="Dismiss permission notice"
              className="rounded p-1 hover:bg-amber-200/60 dark:hover:bg-[#13131E]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeView === 'verify' && userRole === 'verifier' && (
          <VerifyWorkspace
            preload={preloadPayload}
            compactExplanations={compactExplanations}
            defaultCategory={reviewerProfile.defaultContext}
          />
        )}
        {activeView === 'issuer' && userRole === 'issuer' && (
          <BatchIssuer readOnly={false} />
        )}
        {activeView === 'ledger' && userRole === 'verifier' && (
          <BatchIssuer
            readOnly={true}
            onVerifyWithReceipt={(file, receipt) =>
              handleLoadIntoVerifier(
                file,
                receipt,
                `Anchored Ledger: ${file.name} (${receipt.batchId})`
              )
            }
          />
        )}
        {activeView === 'sandbox' && userRole === 'verifier' && (
          <TamperSandbox onLoadIntoVerifier={handleLoadIntoVerifier} />
        )}
        {activeView === 'settings' && (
          <SettingsView
            isDark={isDark}
            onSetTheme={setIsDark}
            compactExplanations={compactExplanations}
            onToggleCompactExplanations={handleToggleCompactExplanations}
            profile={reviewerProfile}
            onSaveProfile={handleSaveProfile}
            onOpenTerms={() => setDisclaimerOpen(true)}
            onRequestSignOut={() => setLogoutModalOpen(true)}
            userRole={userRole}
          />
        )}
        {activeView === '404' && (
          <NotFoundView
            unknownPath={route.kind === '404' ? route.path : undefined}
            onReturnHome={() => handleNavigateDashboardView(getDefaultViewForRole(userRole))}
          />
        )}
      </main>

      <footer className="relative z-10 border-t border-[#14532D]/15 bg-[#FAF6F0]/90 py-5 text-xs text-[#3D5245] backdrop-blur-xl dark:border-[#8B5CF6]/20 dark:bg-[#07070B]/95 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6 lg:px-8">
          <p>
            <strong className="text-[#0F3D24] dark:text-white">{t('brandName')}</strong> &bull;
            Client-side Web Crypto SHA-256 &amp; Merkle ledger verification. Files never leave your
            browser.
          </p>
          <button
            type="button"
            onClick={() => setDisclaimerOpen(true)}
            className="font-mono font-semibold text-[#14532D] hover:underline dark:text-[#00F0FF]"
          >
            {t('termsTitle')}
          </button>
        </div>
      </footer>

      <DisclaimerModal
        isOpen={disclaimerOpen}
        onAccept={() => setDisclaimerOpen(false)}
        onClose={() => setDisclaimerOpen(false)}
        requireExplicitAck={false}
        userEmail={authSession ? `${authSession.email} (${getRoleDisplayBadge(authSession.role)})` : undefined}
      />

      <LogoutConfirmModal
        isOpen={logoutModalOpen}
        userEmail={authSession?.email}
        onCancel={() => setLogoutModalOpen(false)}
        onConfirmSignOut={handleConfirmSignOut}
      />
    </div>
  );
}

export default App;
