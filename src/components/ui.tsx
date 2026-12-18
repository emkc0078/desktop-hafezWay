import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { useT } from '@/context/LocaleContext';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-gray-900';

const controlBase = `rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-text-primary shadow-sm transition placeholder:text-text-muted focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/25 dark:border-gray-600 dark:bg-gray-950 dark:text-gray-100 dark:placeholder:text-gray-500 dark:focus:border-brand-primary dark:focus:ring-brand-primary/30 ${focusRing}`;
/** Full-width controls for stacked form fields (inputs/textareas). */
const controlBlock = `w-full ${controlBase}`;
/** Compact controls for toolbars — avoid w-full so flex selects don't overlap each other. */
const controlInline = `max-w-full ${controlBase}`;

export function Card({
  children,
  className = '',
  title,
  description,
  actions,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** When false, omit default padding (for flush tables). */
  padded?: boolean;
}) {
  const hasHeader = title != null || description != null || actions != null;
  return (
    <div
      className={`rounded-xl border border-gray-200/90 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800/95 ${className}`}
    >
      {hasHeader ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-3.5 dark:border-gray-700/80 sm:px-5">
          <div className="min-w-0">
            {title != null ? (
              <h2 className="text-base font-semibold tracking-tight text-text-primary dark:text-gray-100">
                {title}
              </h2>
            ) : null}
            {description != null ? (
              <p className="mt-0.5 text-sm text-text-muted dark:text-gray-400">{description}</p>
            ) : null}
          </div>
          {actions != null ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      <div className={padded ? 'p-4 sm:p-5' : ''}>{children}</div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className = '',
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-start justify-between gap-3 ${className}`}
    >
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-tight text-text-primary dark:text-gray-100 sm:text-xl">
          {title}
        </h1>
        {description != null ? (
          <p className="mt-1 text-sm text-text-muted dark:text-gray-400">{description}</p>
        ) : null}
      </div>
      {actions != null ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function Toolbar({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-xl border border-gray-200/80 bg-gray-50/80 p-3 dark:border-gray-700 dark:bg-gray-900/50 sm:gap-3 ${className}`}
    >
      {children}
    </div>
  );
}

export function Btn({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const v =
    variant === 'primary'
      ? 'bg-brand-primary text-white shadow-sm hover:bg-brand-primaryDark'
      : variant === 'secondary'
        ? 'border border-gray-300 bg-white text-gray-900 shadow-sm hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600'
        : variant === 'success'
          ? 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
          : variant === 'warning'
            ? 'bg-amber-500 text-gray-900 shadow-sm hover:bg-amber-600'
            : variant === 'danger'
              ? 'bg-red-600 text-white shadow-sm hover:bg-red-700'
              : variant === 'ghost'
                ? 'bg-transparent text-text-secondary hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800'
                : 'bg-sky-600 text-white shadow-sm hover:bg-sky-700';
  const s =
    size === 'sm'
      ? 'rounded-md px-2.5 py-1.5 text-xs'
      : size === 'lg'
        ? 'rounded-lg px-4 py-2.5 text-sm'
        : 'rounded-lg px-3 py-2 text-sm';
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${v} ${s} ${className}`}
      {...props}
    />
  );
}

export function MessageBanner({
  text,
  type,
  onDismiss,
}: {
  text: string;
  type: 'success' | 'error' | 'info';
  onDismiss?: () => void;
}) {
  const t = useT();
  const bg =
    type === 'success'
      ? 'bg-emerald-600'
      : type === 'error'
        ? 'bg-red-600'
        : 'bg-sky-600';
  if (!text) return null;
  return (
    <div
      className={`fixed bottom-6 left-1/2 z-50 max-w-lg -translate-x-1/2 rounded-xl px-4 py-3 text-sm text-white shadow-lg ${bg}`}
    >
      <div className="flex items-start justify-between gap-4">
        <span>{text}</span>
        {onDismiss && (
          <button type="button" className="shrink-0 underline" onClick={onDismiss}>
            {t('common.dismiss')}
          </button>
        )}
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  maxWidthClass,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  /** Overrides default max-width when set (e.g. max-w-5xl). */
  maxWidthClass?: string;
}) {
  if (!open) return null;
  const widthClass = maxWidthClass ?? (wide ? 'max-w-3xl' : 'max-w-lg');
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-gray-200/80 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800 ${widthClass}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-gray-100 bg-white/95 px-5 py-4 backdrop-blur dark:border-gray-700 dark:bg-gray-800/95">
          <h3 className="text-lg font-semibold tracking-tight text-text-primary dark:text-gray-100">
            {title}
          </h3>
          <button
            type="button"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-xl leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200 ${focusRing}`}
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-muted dark:text-gray-400">
        {label}
      </span>
      <div className="[&_input]:w-full [&_select]:w-full [&_textarea]:w-full">{children}</div>
    </label>
  );
}

export function Input({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${controlBlock} ${className}`} {...props} />;
}

export function Select({
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  // Prefer inline sizing so toolbar/pagination selects remain clickable (w-full
  // inside flex rows stretches each select to the full row and blocks siblings).
  const fullWidth = /(?:^|\s)w-full(?:\s|$)/.test(className);
  return (
    <select
      className={`${fullWidth ? controlBlock : controlInline} ${className}`}
      {...props}
    />
  );
}

export function TextArea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${controlBlock} ${className}`} {...props} />;
}

/** Shared table header cell classes (logical start alignment for LTR/RTL). */
export const tableHeadClass =
  'sticky top-0 z-[1] bg-gray-50/95 px-3 py-2.5 text-start text-xs font-semibold uppercase tracking-wide text-text-muted backdrop-blur dark:bg-gray-900/95 dark:text-gray-400';

/** Shared table body cell classes. */
export const tableCellClass = 'min-w-0 px-3 py-2.5 text-start align-top text-sm';

/** Compact chip/button used in dense action columns. */
export const actionChipClass =
  'inline-flex items-center rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-text-secondary shadow-sm transition hover:border-brand-primary/40 hover:bg-brand-secondary/40 hover:text-brand-primaryDark dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-brand-primary/50 dark:hover:bg-gray-700';

export function StatusPill({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
  className?: string;
}) {
  const tones = {
    neutral: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
    success: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200',
    warning: 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100',
    danger: 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200',
    info: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-100',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function TableShell({
  children,
  className = '',
  colWidths,
  minWidth,
}: HTMLAttributes<HTMLDivElement> & { colWidths?: string[]; minWidth?: number | string }) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-gray-200 dark:border-gray-600 ${
        minWidth != null ? 'overflow-x-auto' : 'overflow-x-hidden'
      } ${className}`}
    >
      <table
        className="admin-data-table w-full border-collapse text-sm"
        style={minWidth != null ? { minWidth } : undefined}
      >
        {colWidths?.length ? (
          <colgroup>
            {colWidths.map((width, i) => (
              <col key={i} style={{ width }} />
            ))}
          </colgroup>
        ) : null}
        {children}
      </table>
    </div>
  );
}
