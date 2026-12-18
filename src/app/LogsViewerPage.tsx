import { useState } from 'react';
import { useAdminSettings } from '@/context/AdminSettingsContext';
import { useT } from '@/context/LocaleContext';
import { AdminAuthBar } from '@/components/AdminAuthBar';
import { HttpLogsPanel } from '@/app/logs/HttpLogsPanel';
import { BackupPanel } from '@/app/logs/BackupPanel';
import { RedisPanel } from '@/app/logs/RedisPanel';
import { SocketPanel } from '@/app/logs/SocketPanel';
import { ServerControlPanel } from '@/app/logs/ServerControlPanel';
import { MushafMirrorPanel } from '@/app/logs/MushafMirrorPanel';
import { PageHeader } from '@/components/ui';

type Tab = 'logs' | 'backup' | 'mushaf' | 'redis' | 'socket' | 'server';

export function LogsViewerPage() {
  const { logsApiBase } = useAdminSettings();
  const t = useT();

  const [tab, setTab] = useState<Tab>('logs');

  const tabs: { id: Tab; labelKey: string }[] = [
    { id: 'logs', labelKey: 'logsPage.tabs.logs' },
    { id: 'backup', labelKey: 'logsPage.tabs.backup' },
    { id: 'mushaf', labelKey: 'logsPage.tabs.mushaf' },
    { id: 'redis', labelKey: 'logsPage.tabs.redis' },
    { id: 'socket', labelKey: 'logsPage.tabs.socket' },
    { id: 'server', labelKey: 'logsPage.tabs.server' },
  ];

  return (
    <div className="admin-page">
      <div className="border-b border-gray-200/80 bg-white/70 px-4 py-3 backdrop-blur dark:border-gray-800 dark:bg-gray-900/70 sm:px-6">
        <div
          className={`mx-auto flex w-full flex-col gap-3 ${
            tab === 'logs' ? 'max-w-none' : 'max-w-7xl'
          }`}
        >
          <PageHeader
            title={t('logsPage.title')}
            description={
              <>
                {t('logsPage.apiLabel')}{' '}
                <code className="rounded-md bg-gray-100 px-1.5 py-0.5 text-xs dark:bg-gray-800">
                  {logsApiBase}
                </code>
              </>
            }
          />
          <div className="min-w-0 w-full">
            <AdminAuthBar showTestHint />
          </div>
        </div>
      </div>

      <nav className="border-b border-gray-200/80 bg-white/50 px-4 py-2.5 backdrop-blur dark:border-gray-800 dark:bg-gray-950/50 sm:px-6">
        <div
          className={`mx-auto flex flex-wrap gap-1.5 ${
            tab === 'logs' ? 'max-w-none' : 'max-w-7xl'
          }`}
        >
          {tabs.map(({ id, labelKey }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 ${
                tab === id
                  ? 'bg-brand-primary text-white shadow-sm'
                  : 'bg-white text-text-secondary shadow-sm hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>
      </nav>

      <div
        className={`admin-page-main mx-auto w-full ${
          tab === 'logs' ? 'max-w-none' : 'max-w-7xl'
        }`}
      >
        {tab === 'logs' && <HttpLogsPanel />}
        {tab === 'backup' && <BackupPanel />}
        {tab === 'mushaf' && <MushafMirrorPanel />}
        {tab === 'redis' && <RedisPanel />}
        {tab === 'socket' && <SocketPanel />}
        {tab === 'server' && <ServerControlPanel />}
      </div>
    </div>
  );
}
