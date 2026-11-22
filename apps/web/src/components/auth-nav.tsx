'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { LogOut, LogIn, SlidersHorizontal } from 'lucide-react';

export function AuthNav() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setUser(data.session?.user ?? null);
        setReady(true);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null);
        setReady(true);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  if (!ready) {
    return null;
  }

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden sm:inline text-xs text-neutral-600 truncate max-w-[180px]">
          {user.email}
        </span>
        <Link href="/settings/preferences">
          <Button variant="ghost" size="sm" className="gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Preferences</span>
          </Button>
        </Link>
        <Button variant="outline" size="sm" onClick={handleSignOut} className="gap-1.5">
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </Button>
      </div>
    );
  }

  return (
    <Link href="/login">
      <Button variant="outline" size="sm" className="gap-1.5">
        <LogIn className="w-3.5 h-3.5" />
        Sign In
      </Button>
    </Link>
  );
}
