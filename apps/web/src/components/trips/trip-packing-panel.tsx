'use client';

import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { Briefcase, Check, CloudSun, Plus } from 'lucide-react';
import { WeatherForecast } from '@roamly/api-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';

type PackingCategory = 'weather' | 'essentials' | 'personal';

interface CustomPackingEntry {
  label: string;
  category: PackingCategory;
}

const DEFAULT_ESSENTIALS: string[] = [
  'Passport / Government ID & travel confirmations',
  'Phone charger & universal power adapter',
  'Comfortable walking shoes',
  'Reusable water bottle',
];

export interface TripPackingPanelProps {
  tripId: string;
  destinationName: string;
  weatherClothingItems: string[];
  weather: WeatherForecast[];
}

export function TripPackingPanel({
  tripId,
  destinationName,
  weatherClothingItems,
  weather,
}: TripPackingPanelProps) {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [customEntries, setCustomEntries] = useState<CustomPackingEntry[]>([]);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<PackingCategory>('personal');

  useEffect(() => {
    if (!tripId || typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(`roamly_packing_${tripId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          checked?: Record<string, boolean>;
          custom?: (string | CustomPackingEntry)[];
        };
        if (parsed.checked) setCheckedItems(parsed.checked);
        if (Array.isArray(parsed.custom)) {
          setCustomEntries(
            parsed.custom.map((item) =>
              typeof item === 'string' ? { label: item, category: 'personal' } : item
            )
          );
        }
      }
    } catch {
      // Ignore malformed localStorage payload
    }
  }, [tripId]);

  const persistState = (
    nextChecked: Record<string, boolean>,
    nextCustom: CustomPackingEntry[]
  ) => {
    if (!tripId || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        `roamly_packing_${tripId}`,
        JSON.stringify({ checked: nextChecked, custom: nextCustom })
      );
    } catch {
      // Ignore quota errors
    }
  };

  const weatherItems = useMemo(() => {
    const seen = new Set<string>(weatherClothingItems);
    for (const day of weather) {
      for (const rec of day.clothing_recommendations || []) {
        seen.add(rec);
      }
    }
    return Array.from(seen);
  }, [weatherClothingItems, weather]);

  const categorizedSections = useMemo(() => {
    const customWeather = customEntries
      .filter((c) => c.category === 'weather')
      .map((c) => c.label);
    const customEssentials = customEntries
      .filter((c) => c.category === 'essentials')
      .map((c) => c.label);
    const customPersonal = customEntries
      .filter((c) => c.category === 'personal')
      .map((c) => c.label);

    return [
      {
        id: 'weather' as const,
        title: `Weather & Clothing for ${destinationName}`,
        items: Array.from(new Set([...weatherItems, ...customWeather])),
      },
      {
        id: 'essentials' as const,
        title: 'Essentials & Documents',
        items: Array.from(new Set([...DEFAULT_ESSENTIALS, ...customEssentials])),
      },
      {
        id: 'personal' as const,
        title: 'Personal & Custom Items',
        items: Array.from(new Set(customPersonal)),
      },
    ];
  }, [destinationName, weatherItems, customEntries]);

  const allItems = useMemo(
    () => categorizedSections.flatMap((s) => s.items),
    [categorizedSections]
  );
  const packedCount = allItems.filter((item) => Boolean(checkedItems[item])).length;
  const pct = allItems.length > 0 ? Math.round((packedCount / allItems.length) * 100) : 0;

  const handleToggleItem = (item: string) => {
    const next = { ...checkedItems, [item]: !checkedItems[item] };
    setCheckedItems(next);
    persistState(next, customEntries);
  };

  const handleAddCustom = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newItemLabel.trim();
    if (!cleaned) return;
    if (!allItems.includes(cleaned)) {
      const nextCustom = [...customEntries, { label: cleaned, category: newItemCategory }];
      setCustomEntries(nextCustom);
      persistState(checkedItems, nextCustom);
    }
    setNewItemLabel('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Interactive Categorized Packing Checklist */}
      <div className="lg:col-span-7 space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Briefcase className="w-5 h-5 text-[#0F5C43]" />
                  Packing Checklist
                </CardTitle>
                <CardDescription>
                  Tailored to local {destinationName} weather and travel essentials. Saved automatically on this device.
                </CardDescription>
              </div>
              <Badge variant="success" className="tabular-nums">
                {packedCount} / {allItems.length} packed ({pct}%)
              </Badge>
            </div>
            <div className="h-2 rounded-full bg-[#F3EFE9] overflow-hidden mt-3">
              <div
                className="h-full rounded-full bg-[#0F5C43] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            <form onSubmit={handleAddCustom} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <Input
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                placeholder="Add item to pack..."
                className="sm:col-span-7 h-9 text-xs"
              />
              <Select
                value={newItemCategory}
                onChange={(e) => setNewItemCategory(e.target.value as PackingCategory)}
                className="sm:col-span-3 h-9 text-xs"
              >
                <option value="personal">Personal</option>
                <option value="weather">Clothing</option>
                <option value="essentials">Essentials</option>
              </Select>
              <Button type="submit" size="sm" variant="outline" className="sm:col-span-2 h-9 gap-1">
                <Plus className="w-3.5 h-3.5" />
                Add
              </Button>
            </form>

            {categorizedSections.map((section) => (
              <div key={section.id} className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5C616B]">
                  {section.title}
                </h4>
                {section.items.length === 0 ? (
                  <p className="text-xs text-[#7A7E87] rounded-xl border border-dashed border-[#DDD7CE] px-3.5 py-3">
                    Add personal items above to track them here.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0ECE5] rounded-xl border border-[#E8E4DD] overflow-hidden">
                    {section.items.map((item) => {
                      const done = Boolean(checkedItems[item]);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handleToggleItem(item)}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-xs bg-white hover:bg-[#FAF8F5] transition-colors"
                        >
                          <span
                            className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                              done
                                ? 'bg-[#0F5C43] border-[#0F5C43] text-white'
                                : 'border-[#CFC7BA] bg-white'
                            }`}
                          >
                            {done && <Check className="w-3 h-3" />}
                          </span>
                          <span className={done ? 'line-through text-[#8B8E94]' : 'text-[#16181D]'}>
                            {item}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Right 5 Cols: Weather Context for Packing */}
      <div className="lg:col-span-5">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <CloudSun className="w-5 h-5 text-[#C86D3B]" />
                {destinationName} Forecast
              </CardTitle>
              {weather.some((w) => w.is_estimate) ? (
                <Badge variant="secondary" className="text-[10px]">
                  Seasonal norm
                </Badge>
              ) : weather.length > 0 ? (
                <Badge variant="success" className="text-[10px]">
                  Live Open-Meteo
                </Badge>
              ) : null}
            </div>
            <CardDescription>
              Use daily highs, lows, and rain chances to adjust your layers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {weather.length === 0 ? (
              <p className="text-xs text-[#5C616B]">
                Forecast windows populate closer to departure dates or inside generated itinerary days.
              </p>
            ) : (
              weather.slice(0, 10).map((w) => (
                <div
                  key={w.forecast_date}
                  className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#16181D]">{w.forecast_date}</div>
                    <div className="text-[#5C616B]">{w.weather_condition}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-[#16181D]">
                      {Math.round(w.temp_max_celsius)}° / {Math.round(w.temp_min_celsius)}°C
                    </div>
                    <div className="text-[11px] text-[#5C616B]">
                      Rain {w.precipitation_probability}% · UV {w.uv_index}
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
