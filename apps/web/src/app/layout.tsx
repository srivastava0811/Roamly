import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AppShell } from '@/components/layout/app-shell';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Roamly | Thoughtful Travel Planning, Tailored to You',
  description:
    'Discover destinations matched to your pace and budget, turn travel inspiration into real stops, and plan realistic daily itineraries.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${plusJakartaSans.variable} ${fraunces.variable}`}>
      <body className="min-h-screen antialiased bg-[#FAF8F5] text-[#16181D]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
