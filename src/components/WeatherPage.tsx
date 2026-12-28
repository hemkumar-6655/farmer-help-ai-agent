import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  Droplets,
  Loader2,
  MapPin,
  Search,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { WeatherResult } from '../types';
import { formatDateTime } from '../utils/session';

const QUICK_TOWNS = ['Narasaraopet', 'Guntur', 'Tenali', 'Vijayawada'];
const CLIENT_WEATHER_CACHE = new Map<string, { expiresAt: number; data: WeatherResult }>();
const CLIENT_TTL_MS = 5 * 60 * 1000;

export function WeatherPage() {
  const [query, setQuery] = useState('Narasaraopet');
  const [dayTab, setDayTab] = useState<'today' | 'tomorrow'>('tomorrow');
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ en: string; te?: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadWeather = useCallback(async (place: string) => {
    const trimmed = place.trim();
    if (!trimmed) {
      setError({
        en: 'Please enter a location name.',
        te: 'దయచేసి ప్రాంతం పేరు నమోదు చేయండి.',
      });
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = CLIENT_WEATHER_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      setError(null);
      setWeather(cached.data);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather?place=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        setWeather(null);
        setError({
          en: data.error || 'Could not retrieve weather forecast.',
          te: data.telugu_error,
        });
        return;
      }
      const typed = data as WeatherResult;
      CLIENT_WEATHER_CACHE.set(cacheKey, { expiresAt: Date.now() + CLIENT_TTL_MS, data: typed });
      setWeather(typed);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setWeather(null);
      setError({
        en: 'Network error while reaching the weather service.',
        te: 'వాతావరణ సేవతో కనెక్ట్ కాలేకపోయాము.',
      });
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadWeather('Narasaraopet');
    return () => {
      abortRef.current?.abort();
    };
  }, [loadWeather]);

  const activeDay = weather ? (dayTab === 'today' ? weather.today : weather.tomorrow) : null;

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <section className="bg-white border border-[#DDE5DD] rounded-xl p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-[#14231A]">
            Live Open-Meteo Weather Forecast
          </h2>
          <p className="text-sm text-[#54685B]">
            Enter a town or mandal in English or Telugu to fetch real forecast data.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadWeather(query);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <label htmlFor="weather-location-input" className="sr-only">
              Location name
            </label>
            <Search
              className="w-4 h-4 text-[#6A7D70] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="weather-location-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Narasaraopet, Guntur, or నరసరావుపేట"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#D2DCD2] text-sm text-[#14231A] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] disabled:bg-[#9AB3A2] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? 'Loading…' : 'Get Forecast'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#5A7062]">Quick lookup:</span>
          {QUICK_TOWNS.map((town) => (
            <button
              key={town}
              type="button"
              onClick={() => {
                setQuery(town);
                void loadWeather(town);
              }}
              className="px-3 py-1.5 rounded-lg border border-[#DDE5DD] bg-[#F7F9F7] hover:bg-[#EAF3EC] text-xs font-medium text-[#2A3F32] transition-colors whitespace-nowrap"
            >
              {town}
            </button>
          ))}
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-5 space-y-1"
        >
          <div className="text-sm font-semibold text-[#991B1B]">Unable to load forecast</div>
          <p className="text-sm text-[#7F1D1D]">{error.en}</p>
          {error.te && <p className="text-sm text-[#7F1D1D]">{error.te}</p>}
          <p className="text-xs text-[#991B1B]/80 pt-1">
            No fabricated weather values are displayed when a location lookup fails.
          </p>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-[#54685B]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1B6B3A]" aria-hidden="true" />
          <span>Fetching live forecast from Open-Meteo…</span>
        </div>
      )}

      {/* Forecast Result */}
      {!loading && weather && activeDay && (
        <section className="bg-white border border-[#DDE5DD] rounded-xl overflow-hidden">
          <div className="p-6 border-b border-[#E8EEE8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#14231A]">
                <MapPin className="w-4 h-4 text-[#1B6B3A]" aria-hidden="true" />
                <h3 className="font-display text-xl font-bold">
                  {weather.resolved_name}
                  {weather.admin1 ? `, ${weather.admin1}` : ''}
                </h3>
              </div>
              <div className="text-xs text-[#54685B] font-mono tabular-nums">
                {weather.country ? `${weather.country} · ` : ''}
                {weather.latitude.toFixed(4)}°N, {weather.longitude.toFixed(4)}°E · {weather.timezone}
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EEF3EE] rounded-lg self-start">
              <button
                type="button"
                onClick={() => setDayTab('today')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  dayTab === 'today'
                    ? 'bg-white text-[#14231A] shadow-sm'
                    : 'text-[#4A5E52] hover:text-[#14231A]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDayTab('tomorrow')}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  dayTab === 'tomorrow'
                    ? 'bg-white text-[#14231A] shadow-sm'
                    : 'text-[#4A5E52] hover:text-[#14231A]'
                }`}
              >
                Tomorrow
              </button>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-[#EEF2EE]">
              <div>
                <div className="text-xs text-[#54685B]">Forecast condition · {activeDay.date}</div>
                <div className="font-display text-2xl font-bold text-[#14231A] mt-0.5">
                  {activeDay.condition}
                </div>
              </div>
              <div className="text-xs text-[#5A7062] font-mono tabular-nums">
                Retrieved: {formatDateTime(weather.retrieved_at)} · Source: {weather.source}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-[#54685B]">
                  <Thermometer className="w-3.5 h-3.5 text-[#1B6B3A]" aria-hidden="true" />
                  <span>Temperature (Max / Min)</span>
                </div>
                <div className="font-display text-2xl font-bold text-[#14231A] tabular-nums">
                  {activeDay.temp_max_c !== null ? `${activeDay.temp_max_c}°C` : 'N/A'}
                  <span className="text-base font-normal text-[#5A7062]">
                    {' / '}
                    {activeDay.temp_min_c !== null ? `${activeDay.temp_min_c}°C` : 'N/A'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-[#54685B]">
                  <CloudRain className="w-3.5 h-3.5 text-[#1B6B3A]" aria-hidden="true" />
                  <span>Rain Probability &amp; Amount</span>
                </div>
                <div className="font-display text-2xl font-bold text-[#14231A] tabular-nums">
                  {activeDay.precipitation_probability_pct !== null
                    ? `${activeDay.precipitation_probability_pct}%`
                    : 'N/A'}
                  <span className="text-sm font-normal text-[#5A7062] ml-2">
                    {activeDay.precipitation_sum_mm !== null
                      ? `${activeDay.precipitation_sum_mm} mm`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-[#54685B]">
                  <Droplets className="w-3.5 h-3.5 text-[#1B6B3A]" aria-hidden="true" />
                  <span>Average Humidity</span>
                </div>
                <div className="font-display text-2xl font-bold text-[#14231A] tabular-nums">
                  {activeDay.humidity_pct !== null ? `${activeDay.humidity_pct}%` : 'N/A'}
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#F7F9F7] border border-[#E6ECE6] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs text-[#54685B]">
                  <Wind className="w-3.5 h-3.5 text-[#1B6B3A]" aria-hidden="true" />
                  <span>Max Wind Speed</span>
                </div>
                <div className="font-display text-2xl font-bold text-[#14231A] tabular-nums">
                  {activeDay.wind_speed_max_kmh !== null
                    ? `${activeDay.wind_speed_max_kmh} km/h`
                    : 'N/A'}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
