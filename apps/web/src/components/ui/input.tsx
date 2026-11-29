import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="space-y-1.5 w-full">
        {label && (
          <label htmlFor={inputId} className="block text-xs font-medium text-[#16181D]">
            {label}
          </label>
        )}
        <input
          id={inputId}
          ref={ref}
          className={cn(
            'w-full h-10 rounded-lg border bg-white px-3.5 py-2 text-sm text-[#16181D] placeholder:text-[#8E939D] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43] disabled:opacity-50 disabled:bg-[#F3EFE9]',
            error ? 'border-[#C93B3B]' : 'border-[#DDD7CE]',
            className
          )}
          {...props}
        />
        {error ? (
          <p className="text-xs text-[#C93B3B]">{error}</p>
        ) : hint ? (
          <p className="text-xs text-[#5C616B]">{hint}</p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = 'Input';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const areaId = id ?? generatedId;

    return (
      <div className="space-y-1.5 w-full">
        {label && (
          <label htmlFor={areaId} className="block text-xs font-medium text-[#16181D]">
            {label}
          </label>
        )}
        <textarea
          id={areaId}
          ref={ref}
          className={cn(
            'w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#16181D] placeholder:text-[#8E939D] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43] disabled:opacity-50',
            error ? 'border-[#C93B3B]' : 'border-[#DDD7CE]',
            className
          )}
          {...props}
        />
        {error && <p className="text-xs text-[#C93B3B]">{error}</p>}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, id, children, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id ?? generatedId;

    return (
      <div className="space-y-1.5 w-full">
        {label && (
          <label htmlFor={selectId} className="block text-xs font-medium text-[#16181D]">
            {label}
          </label>
        )}
        <select
          id={selectId}
          ref={ref}
          className={cn(
            'w-full h-10 rounded-lg border bg-white px-3 py-2 text-sm text-[#16181D] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43] disabled:opacity-50',
            error ? 'border-[#C93B3B]' : 'border-[#DDD7CE]',
            className
          )}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs text-[#C93B3B]">{error}</p>}
      </div>
    );
  }
);
Select.displayName = 'Select';
