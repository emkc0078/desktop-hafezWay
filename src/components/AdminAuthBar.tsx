import { useCallback, useEffect, useMemo, useState } from 'react';
import { consumeAdminSessionExpiredNotice } from '@/utils/adminSession';
import {
  useAdminSettings,
  DEFAULT_SERVER,
  DEFAULT_LIVE_APP,
  REMOTE_SERVER,
  STORAGE_REMEMBER_ME,
  STORAGE_REMEMBERED_EMAIL,
} from '@/context/AdminSettingsContext';
import { useLocale, useT } from '@/context/LocaleContext';
import { loginWithPassword, verifyAdministratorAccess, isLocalhostApi } from '@/utils/authLogin';
import { discoverLocalHttpPorts, resolveReachableApiUrl } from '@/utils/localApiPorts';
import { Btn, Field, Input } from '@/components/ui';

type Props = {
  /** Show a short hint under the form (e.g. logs page) */
  showTestHint?: boolean;
};

const MANUAL_API = '__manual__';

function readRememberMeDefault(): boolean {
  if (typeof localStorage === 'undefined') return true;
  const stored = localStorage.getItem(STORAGE_REMEMBER_ME);
  // Default on for returning admins; only off when explicitly disabled.
  return stored !== '0';
}

function readRememberedEmail(): string {
  if (typeof localStorage === 'undefined') return '';
  return localStorage.getItem(STORAGE_REMEMBERED_EMAIL) || '';
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/$/, '');
}

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalizeBaseUrl(url));
}

function BackendApiPicker({
  serverUrl,
  setServerUrl,
  selectClassName,
}: {
  serverUrl: string;
  setServerUrl: (url: string) => void;
  selectClassName: string;
}) {
  const t = useT();
  const normalizedServer = normalizeBaseUrl(serverUrl);
  const [manualMode, setManualMode] = useState(
    () =>
      normalizedServer !== REMOTE_SERVER &&
      normalizedServer !== DEFAULT_SERVER &&
      !isLocalhostUrl(normalizedServer),
  );
  const [manualDraft, setManualDraft] = useState(() =>
    normalizedServer === REMOTE_SERVER || isLocalhostUrl(normalizedServer)
      ? ''
      : normalizedServer,
  );
  const [localUrls, setLocalUrls] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);

  const refreshLocalPorts = useCallback(async () => {
    setScanning(true);
    try {
      const result = await discoverLocalHttpPorts();
      setLocalUrls(result.urls);
      const next = resolveReachableApiUrl(serverUrl, result.urls);
      if (next !== normalizeBaseUrl(serverUrl)) {
        setServerUrl(next);
      }
    } catch {
      setLocalUrls([]);
      if (isLocalhostUrl(serverUrl)) setServerUrl(REMOTE_SERVER);
    } finally {
      setScanning(false);
    }
  }, [serverUrl, setServerUrl]);

  useEffect(() => {
    void refreshLocalPorts();
    // Scan once on mount; manual refresh uses the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount-only scan
  }, []);

  useEffect(() => {
    if (normalizedServer === REMOTE_SERVER) {
      setManualMode(false);
      return;
    }
    if (localUrls.includes(normalizedServer) || isLocalhostUrl(normalizedServer)) {
      setManualMode(false);
      return;
    }
    setManualMode(true);
    setManualDraft(normalizedServer);
  }, [normalizedServer, localUrls]);

  const selectValue = useMemo(() => {
    if (manualMode) return MANUAL_API;
    if (normalizedServer === REMOTE_SERVER) return REMOTE_SERVER;
    if (localUrls.includes(normalizedServer)) return normalizedServer;
    if (isLocalhostUrl(normalizedServer)) return normalizedServer;
    return MANUAL_API;
  }, [manualMode, normalizedServer, localUrls]);

  const applyManual = (raw: string) => {
    const next = normalizeBaseUrl(raw);
    if (!next) return;
    setServerUrl(next);
  };

  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          {t('auth.toolbarApi')}
        </span>
        <button
          type="button"
          onClick={() => void refreshLocalPorts()}
          disabled={scanning}
          className="text-[11px] font-medium text-brand-primary hover:underline disabled:opacity-50"
        >
          {scanning ? t('auth.localPortsScanning') : t('auth.localPortsRefresh')}
        </button>
      </div>
      <select
        value={
          selectValue === MANUAL_API ||
          selectValue === REMOTE_SERVER ||
          localUrls.includes(selectValue) ||
          isLocalhostUrl(selectValue)
            ? selectValue
            : MANUAL_API
        }
        onChange={(e) => {
          const value = e.target.value;
          if (value === MANUAL_API) {
            setManualMode(true);
            const draft =
              manualDraft.trim() ||
              (isLocalhostUrl(normalizedServer) ? '' : normalizedServer) ||
              REMOTE_SERVER;
            setManualDraft(draft);
            if (draft && draft !== REMOTE_SERVER && !isLocalhostUrl(draft)) {
              setServerUrl(draft);
            }
            return;
          }
          setManualMode(false);
          setServerUrl(value);
        }}
        className={selectClassName}
      >
        <option value={REMOTE_SERVER}>{t('auth.remoteApi')}</option>
        <optgroup label={t('auth.localPortsGroup')}>
          {(localUrls.includes(normalizedServer) || !isLocalhostUrl(normalizedServer)
            ? localUrls
            : [...new Set([...localUrls, normalizedServer])]
          ).map((url) => {
            const portMatch = url.match(/:(\d+)$/);
            const port = portMatch?.[1] || '3000';
            return (
              <option key={url} value={url}>
                {t('auth.localPort', { port })}
              </option>
            );
          })}
        </optgroup>
        <option value={MANUAL_API}>{t('auth.manualApi')}</option>
      </select>
      {scanning && localUrls.length <= 1 ? (
        <p className="text-[11px] text-text-muted">{t('auth.localPortsScanning')}</p>
      ) : null}
      {!scanning && localUrls.length <= 1 ? (
        <p className="text-[11px] text-text-muted">{t('auth.localPortsEmpty')}</p>
      ) : null}
      {manualMode ? (
        <>
          <Input
            value={manualDraft}
            onChange={(e) => setManualDraft(e.target.value)}
            onBlur={() => applyManual(manualDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyManual(manualDraft);
              }
            }}
            placeholder={t('auth.manualApiPlaceholder')}
            className="h-10 font-mono text-xs shadow-sm dark:shadow-none sm:text-sm"
            spellCheck={false}
            title={manualDraft || undefined}
          />
          <p className="text-[11px] text-text-muted">{t('auth.manualApiHint')}</p>
        </>
      ) : null}
    </div>
  );
}

export function AdminAuthBar({ showTestHint }: Props) {
  const t = useT();
  const { locale } = useLocale();
  const {
    serverUrl,
    setServerUrl,
    liveAppUrl,
    setLiveAppUrl,
    adminToken,
    adminName,
    setAdminSession,
    clearToken,
  } = useAdminSettings();

  const [email, setEmail] = useState(() => readRememberedEmail());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => readRememberMeDefault());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!adminToken && consumeAdminSessionExpiredNotice()) {
      setError(t('auth.sessionExpired'));
    }
  }, [adminToken, t]);

  const onLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError(t('auth.enterEmailPassword'));
      return;
    }
    setBusy(true);
    try {
      const apiHost = serverUrl.replace(/\/$/, '');
      const session = await loginWithPassword(apiHost, email, password, {
        language: locale,
        languageTag: locale === 'ar' ? 'ar-SA' : 'en-US',
      });
      await verifyAdministratorAccess(`${apiHost}/api`, session.accessToken);
      setAdminSession(session.accessToken, session.name || email.trim(), {
        rememberMe,
      });
      if (rememberMe) {
        localStorage.setItem(STORAGE_REMEMBERED_EMAIL, email.trim());
        localStorage.setItem(STORAGE_REMEMBER_ME, '1');
      } else {
        localStorage.removeItem(STORAGE_REMEMBERED_EMAIL);
        localStorage.setItem(STORAGE_REMEMBER_ME, '0');
      }
      setPassword('');
      setShowPassword(false);
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      const message =
        status === 429
          ? ((err as Error).message?.trim() || t('auth.rateLimitLogin'))
          : (err as Error).message;
      setError(message);
      window.alert(message);
    } finally {
      setBusy(false);
    }
  };

  const onLogout = () => {
    clearToken();
    setError(null);
  };

  const selectToolbarClass =
    'h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-text-primary shadow-sm focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30 dark:border-gray-500 dark:bg-gray-950 dark:text-gray-100 dark:focus:border-brand-primary dark:focus:ring-brand-primary/25';

  const sessionInitial = adminName.trim()
    ? adminName.trim().charAt(0).toUpperCase()
    : '?';

  return (
    <div className="flex w-full flex-col gap-3">
      {adminToken ? (
        <div className="w-full">
          <div className="rounded-2xl border border-gray-200/95 bg-gray-50/95 p-4 shadow-sm dark:border-gray-600 dark:bg-gray-900/60 dark:shadow-inner">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch rtl-flip-row">
              <div className="flex w-full flex-col gap-1.5 lg:w-[min(100%,18rem)] lg:shrink-0">
                <BackendApiPicker
                  serverUrl={serverUrl}
                  setServerUrl={setServerUrl}
                  selectClassName={selectToolbarClass}
                />
              </div>

              <div
                className="hidden lg:block lg:w-px lg:shrink-0 lg:bg-gray-200 lg:opacity-90 dark:lg:bg-gray-600"
                aria-hidden
              />

              <div className="min-w-0 flex flex-1 flex-col gap-1.5 lg:min-w-[12rem]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  {t('auth.toolbarRooms')}
                </span>
                <Input
                  value={liveAppUrl}
                  onChange={(e) => setLiveAppUrl(e.target.value)}
                  placeholder={DEFAULT_LIVE_APP}
                  className="h-10 font-mono text-xs shadow-sm dark:shadow-none sm:text-sm"
                  spellCheck={false}
                  title={liveAppUrl}
                />
              </div>

              <div
                className="hidden lg:block lg:w-px lg:shrink-0 lg:bg-gray-200 lg:opacity-90 dark:lg:bg-gray-600"
                aria-hidden
              />

              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-emerald-200/85 bg-emerald-50 px-4 py-3 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:shadow-none lg:max-w-md lg:flex-initial">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-sm font-bold text-white shadow-md ring-2 ring-white/30 dark:ring-emerald-950/50"
                  aria-hidden
                >
                  {sessionInitial}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-primary dark:text-gray-100">
                    {adminName || t('auth.administrator')}
                  </p>
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-700/85 dark:text-emerald-400/90">
                    {t('auth.sessionRoomBase')}
                  </p>
                  <p
                    className="truncate font-mono text-xs leading-snug text-text-secondary dark:text-gray-400"
                    title={liveAppUrl || undefined}
                  >
                    {liveAppUrl || '\u2014'}
                  </p>
                </div>
                <Btn variant="secondary" type="button" className="shrink-0" onClick={onLogout}>
                  {t('auth.logOut')}
                </Btn>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200/95 bg-gray-50/95 shadow-sm dark:border-gray-600 dark:bg-gray-900/60 dark:shadow-inner">
          <div className="p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end rtl-flip-row">
              <div className="flex w-full flex-col gap-1.5 sm:w-[min(100%,18rem)] sm:shrink-0">
                <BackendApiPicker
                  serverUrl={serverUrl}
                  setServerUrl={setServerUrl}
                  selectClassName={selectToolbarClass}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:min-w-[12rem]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  {t('auth.toolbarRooms')}
                </span>
                <Input
                  value={liveAppUrl}
                  onChange={(e) => setLiveAppUrl(e.target.value)}
                  placeholder={DEFAULT_LIVE_APP}
                  className="h-10 font-mono text-xs shadow-sm sm:text-sm"
                  spellCheck={false}
                />
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => void onLogin(e)}
            className="flex flex-col gap-3 border-t border-gray-200/90 bg-white/90 p-4 dark:border-gray-600 dark:bg-gray-950/30"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('auth.email')}>
                <Input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  disabled={busy}
                />
              </Field>
              <Field label={t('auth.password')}>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={busy}
                    className="pe-11"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 end-0 flex items-center px-3 text-xs font-medium text-text-muted hover:text-text-primary disabled:opacity-50"
                    onClick={() => setShowPassword((v) => !v)}
                    disabled={busy}
                    aria-label={
                      showPassword ? t('auth.hidePassword') : t('auth.showPassword')
                    }
                    aria-pressed={showPassword}
                  >
                    {showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  </button>
                </div>
              </Field>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-text-secondary dark:text-gray-300">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300 text-brand-primary focus:ring-brand-primary/40 dark:border-gray-500 dark:bg-gray-950"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={busy}
              />
              <span>{t('auth.rememberMe')}</span>
            </label>

            {error && (
              <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 rtl-flip-row">
              <Btn variant="primary" type="submit" disabled={busy}>
                {busy ? t('auth.signingIn') : t('auth.signIn')}
              </Btn>
              <span className="text-xs text-text-muted">{t('auth.loginHint')}</span>
            </div>
            <p className="font-mono text-xs text-text-muted">
              {t('auth.loginTarget', { url: `${serverUrl.replace(/\/$/, '')}/api/auth/login` })}
            </p>
            {isLocalhostApi(serverUrl) ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">{t('auth.localApiHint')}</p>
            ) : null}
            {showTestHint ? (
              <p className="text-xs text-text-muted">{t('auth.logsHint')}</p>
            ) : null}
          </form>
        </div>
      )}
    </div>
  );
}
