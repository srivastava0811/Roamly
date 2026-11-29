import * as React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-dashed border-[#DDD7CE] bg-[#FAF8F5] px-6 py-12 text-center flex flex-col items-center justify-center gap-3',
        className
      )}
    >
      {icon && (
        <div className="h-11 w-11 rounded-2xl bg-[#EAF5F0] text-[#0F5C43] flex items-center justify-center">
          {icon}
        </div>
      )}
      <div className="space-y-1 max-w-md">
        <h3 className="font-display text-lg font-semibold text-[#16181D]">{title}</h3>
        <p className="text-sm text-[#5C616B] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-2xl border border-[#F2CACA] bg-[#FDF4F4] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#C93B3B] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-[#7A1E1E]">{title}</div>
          <p className="text-xs text-[#913030] leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button type="button" size="sm" variant="outline" onClick={onRetry} className="gap-1.5 shrink-0">
          <RefreshCw className="w-3.5 h-3.5" />
          Try Again
        </Button>
      )}
    </div>
  );
}
