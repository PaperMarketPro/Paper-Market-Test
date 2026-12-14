/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'bull' | 'bear' | 'danger-subtle';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  type = 'button',
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 max-w-full font-semibold whitespace-nowrap shrink-0 rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none';

  const sizeStyles: Record<ButtonSize, string> = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-10 px-4 text-[13px]',
    lg: 'h-11 px-5 text-sm',
  };

  const variantStyles: Record<ButtonVariant, string> = {
    primary:
      'bg-[var(--brand-primary)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] border border-transparent',
    secondary:
      'bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]',
    ghost:
      'bg-transparent hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
    bull:
      'bg-[var(--status-bull)] hover:opacity-90 text-white border border-transparent',
    bear:
      'bg-[var(--status-bear)] hover:opacity-90 text-white border border-transparent',
    'danger-subtle':
      'bg-[var(--status-bear-bg)] hover:opacity-85 text-[var(--status-bear)] border border-transparent',
  };

  return (
    <button
      type={type}
      className={`${base} ${sizeStyles[size]} ${variantStyles[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Panel = React.forwardRef<HTMLDivElement, PanelProps>(
  ({ padding = 'md', className = '', children, ...props }, ref) => {
    const padMap = {
      none: '',
      sm: 'p-4',
      md: 'p-5',
      lg: 'p-6',
    };

    return (
      <div
        ref={ref}
        className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-surface)] ${padMap[padding]} ${className}`}
        {...props}
      >
        {children}
      </div>
    );
  }
);
Panel.displayName = 'Panel';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  action,
  className = '',
}) => (
  <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
    <div className="min-w-0">
      <h2 className="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight leading-snug">
        {title}
      </h2>
      {subtitle && (
        <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

interface TabItem<T extends string> {
  key: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  items: ReadonlyArray<TabItem<NoInfer<T>>>;
  value: T;
  onChange: (value: NoInfer<T>) => void;
  className?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  className = '',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      className={`${
        fullWidth ? 'flex w-full' : 'inline-flex w-fit'
      } max-w-full overflow-x-auto scrollbar-none items-center gap-1 p-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] ${className}`}
      role="tablist"
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.key as T)}
            className={`${
              fullWidth ? 'flex-1 min-w-0 px-2 sm:px-3' : 'shrink-0 px-3'
            } h-8 rounded-md text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer flex items-center justify-center ${
              active
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-surface)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className={fullWidth ? 'truncate' : ''}>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface UnderlineTabsProps<T extends string> {
  items: ReadonlyArray<TabItem<NoInfer<T>>>;
  value: T;
  onChange: (value: NoInfer<T>) => void;
  className?: string;
}

export function UnderlineTabs<T extends string>({
  items,
  value,
  onChange,
  className = '',
}: UnderlineTabsProps<T>) {
  return (
    <div
      className={`flex items-center gap-5 border-b border-[var(--border-subtle)] overflow-x-auto scrollbar-none ${className}`}
      role="tablist"
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.key as T)}
            className={`relative pb-3 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.label}
            {active && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--brand-primary)] rounded-t" />
            )}
          </button>
        );
      })}
    </div>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  helperText,
  error,
  className = '',
  id,
  ...props
}) => {
  const inputId = id || React.useId();
  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full h-10 px-3 rounded-lg bg-[var(--bg-input)] border ${
          error ? 'border-[var(--status-bear)]' : 'border-[var(--border-subtle)]'
        } text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)] disabled:opacity-60 transition-colors ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs text-[var(--status-bear)]">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[var(--text-muted)]">{helperText}</p>
      ) : null}
    </div>
  );
};

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-modal)] overflow-hidden flex flex-col max-h-[88vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 sm:p-5 min-w-0">{children}</div>
      </div>
    </div>
  );
};

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
  icon,
}) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl">
    {icon && (
      <div className="w-10 h-10 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center mb-3">
        {icon}
      </div>
    )}
    <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
    {description && (
      <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm leading-relaxed">
        {description}
      </p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
