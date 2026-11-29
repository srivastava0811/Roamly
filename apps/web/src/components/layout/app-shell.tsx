'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { RoamlyApiClient } from '@roamly/api-client';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { ThemeSegmentedControl, ThemeToggle } from '@/components/theme/theme-toggle';
import { cn } from '@/lib/utils';
import {
  Bookmark,
  ChevronDown,
  Compass,
  Home,
  LogOut,
  Luggage,
  Plus,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';

interface NavItem {
  label: string;
  href: string;
  matchPrefix: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const AUTH_NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '/dashboard', matchPrefix: '/dashboard', Icon: Home },
  { label: 'Explore', href: '/explore', matchPrefix: '/explore', Icon: Compass },
  { label: 'My Trips', href: '/trips', matchPrefix: '/trips', Icon: Luggage },
  { label: 'Saved', href: '/saved', matchPrefix: '/saved', Icon: Bookmark },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = React.useState<User | null>(null);
  const [authReady, setAuthReady] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [apiHealthy, setApiHealthy] = React.useState<boolean | null>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let active = true;
    const initialHashHasRecovery =
      typeof window !== 'undefined' && window.location.hash.includes('type=recovery');

    if (initialHashHasRecovery && !window.location.pathname.startsWith('/reset-password')) {
      router.replace('/reset-password');
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      setAuthReady(true);
      if (
        event === 'PASSWORD_RECOVERY' &&
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/reset-password')
      ) {
        router.replace('/reset-password');
      }
    });

    const client = new RoamlyApiClient({
      baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000',
    });
    client
      .getHealth()
      .then((res) => {
        if (active) setApiHealthy(res.status === 'ok');
      })
      .catch(() => {
        if (active) setApiHealthy(false);
      });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  React.useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const handleSignOut = async () => {
    setMenuOpen(false);
    await supabase.auth.signOut();
    router.push('/login');
  };

  const isAuthMinimalPage =
    pathname?.startsWith('/login') ||
    pathname?.startsWith('/onboarding') ||
    pathname?.startsWith('/reset-password');
  const initials = (user?.email || 'R').slice(0, 2).toUpperCase();

  const isNavItemActive = (item: NavItem): boolean => {
    if (!pathname) return false;
    if (item.href === '/trips') {
      return pathname === '/trips' || (pathname.startsWith('/trips/') && pathname !== '/trips/new');
    }
    return pathname === item.href || pathname.startsWith(`${item.matchPrefix}/`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#16181D] dark:bg-[#0E1114] dark:text-[#F3EFE9]">
      {/* Sticky Top Glass Navigation */}
      <header className="sticky top-0 z-40 w-full border-b glass-nav">
        <div className="container mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link
              href={user ? '/dashboard' : '/'}
              className="flex items-center gap-2.5 group"
            >
              <div className="w-8 h-8 rounded-xl bg-[#0F5C43] flex items-center justify-center text-white shadow-xs transition-transform group-hover:scale-105">
                <Compass className="w-4 h-4" />
              </div>
              <span className="font-display text-xl font-semibold tracking-tight text-[#16181D]">
                Roamly
              </span>
            </Link>

            {authReady && user && !isAuthMinimalPage && (
              <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
                {AUTH_NAV_ITEMS.map((item) => {
                  const active = isNavItemActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors',
                        active
                          ? 'bg-[#EAF5F0] text-[#0B4633]'
                          : 'text-[#5C616B] hover:text-[#16181D] hover:bg-[#F3EFE9]'
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            )}

            {authReady && !user && !isAuthMinimalPage && (
              <nav aria-label="Public navigation" className="hidden md:flex items-center gap-1">
                <Link
                  href="/explore"
                  className={cn(
                    'px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors',
                    pathname?.startsWith('/explore')
                      ? 'bg-[#EAF5F0] text-[#0B4633]'
                      : 'text-[#5C616B] hover:text-[#16181D] hover:bg-[#F3EFE9]'
                  )}
                >
                  Explore
                </Link>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {authReady && user ? (
              <>
                {!isAuthMinimalPage && (
                  <Link href="/trips/new">
                    <Button size="sm" className="gap-1.5 rounded-xl px-3.5 h-9 shadow-xs">
                      <Plus className="w-3.5 h-3.5" />
                      <span>Plan a Trip</span>
                    </Button>
                  </Link>
                )}

                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="flex items-center gap-1.5 rounded-full border border-[#DDD7CE] bg-white pl-1.5 pr-2.5 py-1 hover:bg-[#F3EFE9] transition-colors"
                  >
                    <span className="h-6 w-6 rounded-full bg-[#0F5C43] text-white text-[11px] font-semibold flex items-center justify-center">
                      {initials}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#5C616B]" />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-64 rounded-2xl glass-float border border-[#E8E4DD] shadow-xl py-2 z-50"
                    >
                      <div className="px-4 py-2 border-b border-[#E8E4DD]">
                        <div className="text-xs font-semibold text-[#16181D] truncate">
                          {user.user_metadata?.full_name || 'Roamly Traveler'}
                        </div>
                        <div className="text-[11px] text-[#5C616B] truncate">{user.email}</div>
                      </div>

                      <div className="py-1">
                        <Link
                          href="/settings/preferences"
                          role="menuitem"
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-[#16181D] hover:bg-[#F3EFE9]"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-[#0F5C43]" />
                          Travel Preferences
                        </Link>
                        <Link
                          href="/settings"
                          role="menuitem"
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-[#16181D] hover:bg-[#F3EFE9]"
                        >
                          <Settings className="w-3.5 h-3.5 text-[#5C616B]" />
                          Account &amp; Settings
                        </Link>
                      </div>

                      <div className="border-t border-[#E8E4DD] px-4 py-2.5 space-y-1.5">
                        <div className="text-[11px] font-medium text-[#5C616B]">Appearance</div>
                        <ThemeSegmentedControl />
                      </div>

                      <div className="border-t border-[#E8E4DD] pt-1 mt-1">
                        <div className="px-4 py-1.5 flex items-center justify-between text-[11px] text-[#5C616B]">
                          <span>Service status</span>
                          <span className="flex items-center gap-1.5 font-medium">
                            <span
                              className={cn(
                                'h-2 w-2 rounded-full',
                                apiHealthy === true
                                  ? 'bg-[#147A58]'
                                  : apiHealthy === false
                                  ? 'bg-[#C86D3B]'
                                  : 'bg-[#94A3B8]'
                              )}
                            />
                            {apiHealthy === true ? 'Connected' : apiHealthy === false ? 'Offline' : 'Checking'}
                          </span>
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleSignOut}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-[#C93B3B] hover:bg-[#FDF4F4]"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign Out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : authReady && !isAuthMinimalPage ? (
              <div className="flex items-center gap-2">
                <Link href="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link href="/login?mode=signup">
                  <Button size="sm" className="rounded-xl">
                    Start Planning
                  </Button>
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={cn('flex-1', user && !isAuthMinimalPage ? 'pb-20 md:pb-0' : '')}>
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      {authReady && user && !isAuthMinimalPage && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t glass-nav px-2 py-1.5"
        >
          <div className="grid grid-cols-4 gap-1">
            {AUTH_NAV_ITEMS.map((item) => {
              const Icon = item.Icon;
              const active = isNavItemActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-medium transition-colors',
                    active ? 'text-[#0F5C43] bg-[#EAF5F0]' : 'text-[#5C616B]'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Calm Editorial Footer */}
      {!isAuthMinimalPage && (
        <footer className="border-t border-[#E8E4DD] bg-white/60 py-8 mt-12">
          <div className="container mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C616B]">
            <div className="flex items-center gap-2">
              <span className="font-display font-semibold text-sm text-[#16181D]">Roamly</span>
              <span>·</span>
              <span>Crafted for thoughtful, realistic travel planning.</span>
            </div>
            <div className="flex items-center gap-5">
              <Link href="/explore" className="hover:text-[#16181D] transition-colors">
                Explore Destinations
              </Link>
              <Link href="/trips/new" className="hover:text-[#16181D] transition-colors">
                Plan a Trip
              </Link>
              <Link href="/settings" className="hover:text-[#16181D] transition-colors">
                Preferences
              </Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
