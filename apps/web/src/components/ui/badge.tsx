import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'terracotta' | 'glass';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variantClasses: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'border-transparent bg-[#0F5C43] text-white',
    secondary: 'border-transparent bg-[#F3EFE9] text-[#16181D]',
    destructive: 'border-transparent bg-[#C93B3B] text-white',
    outline: 'text-[#16181D] border-[#DDD7CE] bg-white/80',
    success: 'border-transparent bg-[#EAF5F0] text-[#0B4633]',
    terracotta: 'border-transparent bg-[#FBF1EB] text-[#8F421F]',
    glass: 'glass-dark text-white',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium transition-colors',
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
}
