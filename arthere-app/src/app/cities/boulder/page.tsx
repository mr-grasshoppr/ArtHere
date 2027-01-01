import Link from 'next/link';
import type { Metadata } from 'next';
import { NavBar } from '@/components/NavBar';
import { GhostStage } from './GhostStage';

/**
 * Boulder, CO before launch: a moving artwork view and a moving artists view
 * take turns, patterns and figures in the brand colours, above an
 * invitation to join.
 *
 * There is no Boulder row in the City table. This folder wins over
 * cities/[slug], so when Boulder launches for real, delete it.
 */
export const revalidate = 30;

export const metadata: Metadata = {
  title: 'Boulder, CO | Art Here',
  description: 'Art Here Boulder will launch when we have 10+ featured artists. Join now.',
  alternates: { canonical: '/cities/boulder' },
};

export default function BoulderPage() {
  return (
    <div className="h-screen overflow-hidden bg-[#0a0a0a] text-white">
      <GhostStage darkNav={<NavBar />} lightNav={<NavBar theme="light" />} />

      <main className="lg:min-h-[124px] fixed inset-x-0 bottom-0 z-[95] bg-[#0a0a0a] px-5 sm:px-8 py-5 sm:py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-10">
        <h1 className="font-display tracking-[0.02em] leading-[1.02] text-[1.75rem] sm:text-[2.3rem] text-balance">
          Art Here Boulder will launch when we have 10+ featured artists!
        </h1>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 flex-shrink-0">
          <Link
            href="/join/artists"
            className="rounded-full bg-[#f96a9b] text-[#1a1a1a] px-6 py-3 text-[1rem] font-bold leading-none no-underline transition-colors hover:bg-white"
          >
            Join now
          </Link>
          <Link href="/cities/portland" className="text-[1rem] text-white underline underline-offset-4 transition-colors hover:text-[#f96a9b]">
            See Art Here in Portland
          </Link>
        </div>
      </main>
    </div>
  );
}
