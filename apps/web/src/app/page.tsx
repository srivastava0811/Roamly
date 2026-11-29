import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LocationImage } from '@/components/ui/location-image';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  Sparkles,
  Utensils,
} from 'lucide-react';

interface ShowcaseCity {
  slug: string;
  name: string;
  country: string;
  subtitle: string;
  suggestedDays: number;
  dailyUsd: number;
}

const SHOWCASE_CITIES: ShowcaseCity[] = [
  {
    slug: 'kyoto',
    name: 'Kyoto',
    country: 'Japan',
    subtitle: 'Lantern-lit lanes, tranquil shrines & neighborhood tea houses',
    suggestedDays: 5,
    dailyUsd: 480,
  },
  {
    slug: 'lisbon',
    name: 'Lisbon',
    country: 'Portugal',
    subtitle: 'Hillside trams, golden viewpoints & coastal pastries',
    suggestedDays: 4,
    dailyUsd: 400,
  },
  {
    slug: 'rome',
    name: 'Rome',
    country: 'Italy',
    subtitle: 'Sun-warmed piazzas, ancient ruins & trattoria evenings',
    suggestedDays: 5,
    dailyUsd: 440,
  },
  {
    slug: 'bali',
    name: 'Bali',
    country: 'Indonesia',
    subtitle: 'Terraced jungle valleys, slow mornings & ocean sunsets',
    suggestedDays: 7,
    dailyUsd: 215,
  },
];

export default function HomePage() {
  return (
    <div className="pb-16">
      {/* Editorial Split Hero */}
      <section className="container mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#EAF5F0] border border-[#D1EBDF] px-3.5 py-1 text-xs font-medium text-[#0B4633]">
              <Compass className="w-3.5 h-3.5" />
              Personal Travel Planning
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-tight text-[#16181D] leading-[1.08]">
              Plan trips that feel like a vacation,{' '}
              <span className="text-[#0F5C43] italic font-normal">not a spreadsheet.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#5C616B] max-w-xl leading-relaxed">
              Roamly shapes destinations, YouTube finds, local dining, and unhurried rest breaks
              around your budget, weather window, and personal pace.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/trips/new">
                <Button size="lg" className="gap-2 rounded-xl px-6">
                  Start Planning a Trip
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link href="/explore">
                <Button variant="outline" size="lg" className="rounded-xl px-6">
                  Explore Destinations
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="grid grid-cols-12 gap-3.5 items-end">
              <div className="col-span-7">
                <LocationImage
                  query={{
                    name: 'Kyoto',
                    city: 'Kyoto',
                    country: 'Japan',
                    isDestinationLevel: true,
                    allowDestinationContext: true,
                  }}
                  aspectClassName="aspect-[4/5]"
                  className="rounded-2xl shadow-md"
                  priority
                  showAttribution
                >
                  <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/55 via-black/15 to-transparent text-white">
                    <div className="text-[11px] uppercase tracking-wider opacity-90">Kyoto, Japan</div>
                    <div className="font-display text-base font-medium">Autumn Shrines &amp; Tea Lanes</div>
                  </div>
                </LocationImage>
              </div>
              <div className="col-span-5 space-y-3.5">
                <LocationImage
                  query={{
                    name: 'Lisbon',
                    city: 'Lisbon',
                    country: 'Portugal',
                    isDestinationLevel: true,
                    allowDestinationContext: true,
                  }}
                  aspectClassName="aspect-[4/4]"
                  className="rounded-2xl shadow-md"
                  priority
                >
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/55 to-transparent text-white">
                    <div className="font-display text-sm font-medium">Lisbon Hills</div>
                  </div>
                </LocationImage>
                <div className="rounded-2xl border border-[#E8E4DD] bg-white p-4 space-y-1.5 shadow-xs">
                  <div className="text-[11px] font-medium text-[#0F5C43]">Honest Daily Pacing</div>
                  <p className="text-xs text-[#5C616B] leading-relaxed">
                    Every itinerary pairs real landmarks with local meals, weather checks, and time to breathe.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Destinations Strip */}
      <section className="border-y border-[#E8E4DD] bg-white/70 py-14">
        <div className="container mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-medium uppercase tracking-wider text-[#0F5C43]">
                Curated Guides
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#16181D]">
                Start from places loved for their rhythm
              </h2>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5C43] hover:underline"
            >
              Browse all destinations
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SHOWCASE_CITIES.map((city) => (
              <Link
                key={city.slug}
                href={`/explore/${city.slug}`}
                className="group rounded-2xl border border-[#E8E4DD] bg-white overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5"
              >
                <LocationImage
                  query={{
                    name: city.name,
                    city: city.name,
                    country: city.country,
                    isDestinationLevel: true,
                    allowDestinationContext: true,
                  }}
                  aspectClassName="aspect-[16/10]"
                  imgClassName="group-hover:scale-105 transition-transform duration-500"
                />
                <div className="p-4 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-[#16181D]">
                      {city.name}
                    </h3>
                    <span className="text-xs text-[#5C616B]">{city.country}</span>
                  </div>
                  <p className="text-xs text-[#5C616B] line-clamp-2 leading-relaxed">
                    {city.subtitle}
                  </p>
                  <div className="pt-2 border-t border-[#F3EFE9] flex items-center justify-between text-xs">
                    <span className="text-[#5C616B]">{city.suggestedDays} days suggested</span>
                    <span className="font-semibold text-[#0F5C43] tabular-nums">
                      ~${city.dailyUsd}/day
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Traveler Story Pillars */}
      <section className="container mx-auto px-4 sm:px-6 pt-16">
        <div className="max-w-2xl space-y-2 mb-10">
          <div className="text-xs font-medium uppercase tracking-wider text-[#C86D3B]">
            Thoughtfully Built
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#16181D]">
            Everything you need for the trip ahead
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-[#E8E4DD] bg-white p-6 space-y-3">
            <div className="h-10 w-10 rounded-xl bg-[#EAF5F0] text-[#0F5C43] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#16181D]">
              Turn videos into real plans
            </h3>
            <p className="text-sm text-[#5C616B] leading-relaxed">
              Paste a YouTube travel guide, blog link, or screenshot, verify each spot on the map,
              and add only the places you genuinely want to visit.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E8E4DD] bg-white p-6 space-y-3">
            <div className="h-10 w-10 rounded-xl bg-[#FBF1EB] text-[#8F421F] flex items-center justify-center">
              <Utensils className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#16181D]">
              Balanced days, naturally paced
            </h3>
            <p className="text-sm text-[#5C616B] leading-relaxed">
              Your must-visit highlights sit seamlessly alongside local dining recommendations, café
              rest breaks, and room to wander.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E8E4DD] bg-white p-6 space-y-3">
            <div className="h-10 w-10 rounded-xl bg-[#F3EFE9] text-[#16181D] flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#16181D]">
              Transparent budgets &amp; weather
            </h3>
            <p className="text-sm text-[#5C616B] leading-relaxed">
              Exact arithmetic cost tracking across categories and live multi-day forecasts help you
              pack right and stay comfortably on budget.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
