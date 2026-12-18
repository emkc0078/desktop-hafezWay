import { useState } from 'react';
import { useT } from '@/context/LocaleContext';
import { AdminAuthBar } from '@/components/AdminAuthBar';
import { TeacherFinancePanel } from '@/components/TeacherFinancePanel';
import { StudentFinancePanel } from '@/components/StudentFinancePanel';
import { PageHeader } from '@/components/ui';

type FinanceSection = 'teachers' | 'students';

export function FinancePage() {
  const t = useT();
  const [section, setSection] = useState<FinanceSection>('teachers');

  return (
    <div className="admin-page">
      <div className="border-b border-gray-200/80 bg-white/70 px-4 py-3 backdrop-blur dark:border-gray-800 dark:bg-gray-900/70 sm:px-6">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3">
          <PageHeader
            title={t('nav.finance')}
            description={t('financePage.subtitle')}
          />
          <div className="min-w-0 w-full">
            <AdminAuthBar />
          </div>
        </div>
      </div>

      <div className="admin-page-main mx-auto w-full max-w-7xl">
        <div
          className="flex flex-wrap gap-1.5 rounded-xl border border-gray-200/80 bg-white/80 p-1.5 shadow-sm dark:border-gray-700 dark:bg-gray-900/60"
          role="tablist"
          aria-label={t('nav.finance')}
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'teachers'}
            className={
              section === 'teachers'
                ? 'rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white shadow-sm'
                : 'rounded-lg px-4 py-2 text-sm font-medium text-text-secondary hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800'
            }
            onClick={() => setSection('teachers')}
          >
            {t('financePage.sectionTeachers')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'students'}
            className={
              section === 'students'
                ? 'rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white shadow-sm'
                : 'rounded-lg px-4 py-2 text-sm font-medium text-text-secondary hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800'
            }
            onClick={() => setSection('students')}
          >
            {t('financePage.sectionStudents')}
          </button>
        </div>

        <div className={section === 'teachers' ? 'block' : 'hidden'}>
          <TeacherFinancePanel active={section === 'teachers'} />
        </div>
        <div className={section === 'students' ? 'block' : 'hidden'}>
          <StudentFinancePanel active={section === 'students'} />
        </div>
      </div>
    </div>
  );
}
