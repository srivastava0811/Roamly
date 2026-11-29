'use client';

import * as React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { ThemeMode, useTheme } from './theme-provider';
import { cn } from '@/lib/utils';

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, mounted, toggleTheme } = useTheme();
  const isDark = mounted && resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cn(
        'h-9 w-9 rounded-full border border-[#DDD7CE] dark:border-[#343D4B] bg-white dark:bg-[#181C21] text-[#5C616B] dark:text-[#A3ABB8] hover:bg-[#F3EFE9] dark:hover:bg-[#232932] hover:text-[#16181D] dark:hover:text-[#F3EFE9] flex items-center justify-center transition-colors',
        className
      )}
    >
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}

const OPTIONS: { mode: ThemeMode; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { mode: 'light', label: 'Light', Icon: Sun },
  { mode: 'dark', label: 'Dark', Icon: Moon },
  { mode: 'system', label: 'System', Icon: Monitor },
];

export function ThemeSegmentedControl({ className }: { className?: string }) {
  const { theme, mounted, setTheme } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className={cn('grid grid-cols-3 rounded-xl bg-[#F3EFE9] p-1 gap-1', className)}
    >
      {OPTIONS.map(({ mode, label, Icon }) => {
        const active = mounted && theme === mode;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(mode)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all',
              active
                ? 'bg-white text-[#16181D] shadow-xs'
                : 'text-[#5C616B] hover:text-[#16181D]'
            )}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
