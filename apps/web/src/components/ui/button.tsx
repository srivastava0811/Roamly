import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link' | 'glass';
  size?: 'default' | 'sm' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', ...props }, ref) => {
    const baseClasses =
      'inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 ease-out active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C43] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50';

    const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
      default: 'bg-[#0F5C43] text-white shadow-sm hover:bg-[#0B4633]',
      destructive: 'bg-[#C93B3B] text-white shadow-sm hover:bg-[#AA2B2B]',
      outline: 'border border-[#DDD7CE] bg-white text-[#16181D] hover:bg-[#F3EFE9] hover:border-[#CCC4B8]',
      secondary: 'bg-[#F3EFE9] text-[#16181D] hover:bg-[#E8E2D9]',
      ghost: 'text-[#5C616B] hover:bg-[#F3EFE9] hover:text-[#16181D]',
      link: 'text-[#0F5C43] underline-offset-4 hover:underline',
      glass: 'glass-dark hover:bg-black/60 text-white shadow-sm',
    };

    const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
      default: 'h-10 px-4 py-2',
      sm: 'h-8 rounded-lg px-3 text-xs',
      lg: 'h-11 rounded-xl px-6 text-sm font-semibold',
      icon: 'h-9 w-9',
    };

    return (
      <button
        ref={ref}
        className={cn(baseClasses, variantClasses[variant], sizeClasses[size], className)}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
