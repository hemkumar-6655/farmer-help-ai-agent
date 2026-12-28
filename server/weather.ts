import type { WeatherDay, WeatherResult } from '../src/types.ts';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const REQUEST_TIMEOUT_MS = 8000;

const PLACE_TRANSLITERATION: Record<string, string> = {
  'నరసరావుపేట': 'Narasaraopet',
  'గుంటూరు': 'Guntur',
  'తెనాలి': 'Tenali',
  'విజయవాడ': 'Vijayawada',
  'హైదరాబాద్': 'Hyderabad',
  'మంగళగిరి': 'Mangalagiri',
  'చిలకలూరిపేట': 'Chilakaluripet',
  'సత్తెనపల్లి': 'Sattenapalle',
  'తిరుపతి': 'Tirupati',
  'విశాఖపట్నం': 'Visakhapatnam',
  'వరంగల్': 'Warangal',
  'కర్నూలు': 'Kurnool',
  'నెల్లూరు': 'Nellore',
  'ఒంగోలు': 'Ongole',
  'ఖమ్మం': 'Khammam',
};

const WMO_DESCRIPTIONS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export function describeWeatherCode(code: number | null | undefined): string {
  if (code === null || code === undefined || Number.isNaN(code)) {
    return 'Unknown conditions';
  }
  return WMO_DESCRIPTIONS[code] ?? `Weather code ${code}`;
}

export function normalizePlaceQuery(place: string): string {
  const trimmed = place.trim();
  if (!trimmed) return '';
  if (PLACE_TRANSLITERATION[trimmed]) return PLACE_TRANSLITERATION[trimmed];
  for (const [te, en] of Object.entries(PLACE_TRANSLITERATION)) {
    if (trimmed.includes(te)) return en;
  }
  return trimmed;
}

function buildDayForecast(
  label: 'today' | 'tomorrow',
  index: number,
  daily: Record<string, Array<number | string | null>> | undefined,
  hourlyHumidityAvg: number | null
): WeatherDay {
  const date = String(daily?.time?.[index] ?? '');
  const codeRaw = daily?.weather_code?.[index];
  const code = typeof codeRaw === 'number' ? codeRaw : null;

  return {
    date,
    label,
    temp_max_c: typeof daily?.temperature_2m_max?.[index] === 'number' ? (daily.temperature_2m_max[index] as number) : null,
    temp_min_c: typeof daily?.temperature_2m_min?.[index] === 'number' ? (daily.temperature_2m_min[index] as number) : null,
    precipitation_probability_pct:
      typeof daily?.precipitation_probability_max?.[index] === 'number'
        ? (daily.precipitation_probability_max[index] as number)
        : null,
    precipitation_sum_mm:
      typeof daily?.precipitation_sum?.[index] === 'number' ? (daily.precipitation_sum[index] as number) : null,
    humidity_pct: hourlyHumidityAvg,
    wind_speed_max_kmh:
      typeof daily?.wind_speed_10m_max?.[index] === 'number' ? (daily.wind_speed_10m_max[index] as number) : null,
    weather_code: code,
    condition: describeWeatherCode(code),
  };
}

function averageDailyHumidity(
  times: string[] | undefined,
  humidities: Array<number | null> | undefined,
  targetDate: string
): number | null {
  if (!times || !humidities || !targetDate) return null;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < times.length; i++) {
    if (times[i]?.startsWith(targetDate) && typeof humidities[i] === 'number') {
      sum += humidities[i] as number;
      count += 1;
    }
  }
  return count > 0 ? Math.round(sum / count) : null;
}

const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const HEALTH_CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

const forecastCache = new Map<string, { expiresAt: number; data: WeatherResult }>();
const inFlightForecasts = new Map<string, Promise<WeatherResult>>();
let healthCache: { expiresAt: number; status: { status: 'ok' | 'degraded'; message: string } } | null = null;

function setForecastCache(key: string, data: WeatherResult) {
  if (forecastCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = forecastCache.keys().next().value;
    if (oldestKey) forecastCache.delete(oldestKey);
  }
  forecastCache.set(key, { expiresAt: Date.now() + WEATHER_CACHE_TTL_MS, data });
}

export async function fetchWeatherForecast(placeInput: string): Promise<WeatherResult> {
  const rawPlace = typeof placeInput === 'string' ? placeInput.trim() : '';
  if (!rawPlace || rawPlace.length < 2 || rawPlace.length > 100) {
    throw new WeatherError(
      'INVALID_LOCATION',
      'Please enter a valid location name (2 to 100 characters).',
      'దయచేసి సరైన ప్రాంతం పేరు నమోదు చేయండి (2 నుండి 100 అక్షరాలు).'
    );
  }

  if (/[<>{};`$]/.test(rawPlace)) {
    throw new WeatherError(
      'INVALID_LOCATION',
      'Location name contains unsupported characters.',
      'ప్రాంతం పేరులో అనుమతించని అక్షరాలు ఉన్నాయి.'
    );
  }

  const query = normalizePlaceQuery(rawPlace);
  const cacheKey = query.toLowerCase();
  const cached = forecastCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, location: rawPlace };
  }

  const existingInFlight = inFlightForecasts.get(cacheKey);
  if (existingInFlight) {
    const shared = await existingInFlight;
    return { ...shared, location: rawPlace };
  }

  const work = fetchWeatherForecastUncached(rawPlace, query);
  inFlightForecasts.set(cacheKey, work);
  try {
    const result = await work;
    setForecastCache(cacheKey, result);
    return result;
  } finally {
    inFlightForecasts.delete(cacheKey);
  }
}

async function fetchWeatherForecastUncached(rawPlace: string, query: string): Promise<WeatherResult> {

  let geoData: {
    results?: Array<{
      name: string;
      latitude: number;
      longitude: number;
      admin1?: string;
      country?: string;
      timezone?: string;
    }>;
  };

  try {
    const geoUrl = `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
    const geoRes = await fetch(geoUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    });
    if (!geoRes.ok) {
      throw new WeatherError(
        'UPSTREAM_ERROR',
        `Open-Meteo geocoding service returned HTTP ${geoRes.status}.`,
        'వాతావరణ లొకేషన్ సేవ తాత్కాలికంగా అందుబాటులో లేదు.'
      );
    }
    geoData = (await geoRes.json()) as typeof geoData;
  } catch (err) {
    if (err instanceof WeatherError) throw err;
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new WeatherError(
      isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      isTimeout
        ? 'Location lookup timed out. Please try again.'
        : 'Unable to reach Open-Meteo geocoding service right now.',
      isTimeout
        ? 'లొకేషన్ శోధన సమయం ముగిసింది. దయచేసి మళ్లీ ప్రయత్నించండి.'
        : 'వాతావరణ సేవతో కనెక్ట్ కాలేకపోయాము. దయచేసి తర్వాత ప్రయత్నించండి.'
    );
  }

  const results = geoData.results ?? [];
  if (results.length === 0) {
    throw new WeatherError(
      'LOCATION_NOT_FOUND',
      `Could not find coordinates for "${rawPlace}". Please check the spelling or try a nearby town.`,
      `"${rawPlace}" అనే ప్రాంతం కనుగొనబడలేదు. దయచేసి పేరు సరైనదేనా అని తనిఖీ చేయండి.`
    );
  }

  const preferred = results.find((r) => r.country?.toLowerCase() === 'india') ?? results[0];

  let forecastData: {
    timezone?: string;
    daily?: Record<string, Array<number | string | null>>;
    hourly?: {
      time?: string[];
      relative_humidity_2m?: Array<number | null>;
    };
  };

  try {
    const forecastUrl =
      `${FORECAST_URL}?latitude=${encodeURIComponent(String(preferred.latitude))}` +
      `&longitude=${encodeURIComponent(String(preferred.longitude))}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
      `&hourly=relative_humidity_2m` +
      `&forecast_days=2&timezone=auto`;

    const forecastRes = await fetch(forecastUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    });
    if (!forecastRes.ok) {
      throw new WeatherError(
        'UPSTREAM_ERROR',
        `Open-Meteo forecast service returned HTTP ${forecastRes.status}.`,
        'వాతావరణ సూచన సేవ తాత్కాలికంగా అందుబాటులో లేదు.'
      );
    }
    forecastData = (await forecastRes.json()) as typeof forecastData;
  } catch (err) {
    if (err instanceof WeatherError) throw err;
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new WeatherError(
      isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      isTimeout
        ? 'Weather forecast request timed out. Please try again.'
        : 'Unable to fetch live weather forecast from Open-Meteo.',
      isTimeout
        ? 'వాతావరణ సూచన అభ్యర్థన సమయం ముగిసింది. దయచేసి మళ్లీ ప్రయత్నించండి.'
        : 'Open-Meteo నుండి లైవ్ వాతావరణ సమాచారాన్ని పొందలేకపోయాము.'
    );
  }

  const todayDate = String(forecastData.daily?.time?.[0] ?? '');
  const tomorrowDate = String(forecastData.daily?.time?.[1] ?? '');

  return {
    location: rawPlace,
    resolved_name: preferred.name,
    admin1: preferred.admin1,
    country: preferred.country,
    latitude: Number(preferred.latitude.toFixed(4)),
    longitude: Number(preferred.longitude.toFixed(4)),
    timezone: forecastData.timezone || preferred.timezone || 'UTC',
    retrieved_at: new Date().toISOString(),
    source: 'Open-Meteo',
    today: buildDayForecast(
      'today',
      0,
      forecastData.daily,
      averageDailyHumidity(forecastData.hourly?.time, forecastData.hourly?.relative_humidity_2m, todayDate)
    ),
    tomorrow: buildDayForecast(
      'tomorrow',
      1,
      forecastData.daily,
      averageDailyHumidity(forecastData.hourly?.time, forecastData.hourly?.relative_humidity_2m, tomorrowDate)
    ),
  };
}

export class WeatherError extends Error {
  code: string;
  teluguMessage: string;
  constructor(code: string, message: string, teluguMessage: string) {
    super(message);
    this.name = 'WeatherError';
    this.code = code;
    this.teluguMessage = teluguMessage;
  }
}

export async function checkWeatherApiHealth(): Promise<{ status: 'ok' | 'degraded'; message: string }> {
  if (healthCache && healthCache.expiresAt > Date.now()) {
    return healthCache.status;
  }
  let status: { status: 'ok' | 'degraded'; message: string };
  try {
    const res = await fetch(`${GEOCODING_URL}?name=Guntur&count=1&format=json`, {
      method: 'GET',
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      status = { status: 'ok', message: 'Live weather service is reachable.' };
    } else {
      status = { status: 'degraded', message: `Weather service returned HTTP ${res.status}.` };
    }
  } catch {
    status = { status: 'degraded', message: 'Weather service could not be reached within 4 seconds.' };
  }
  healthCache = { expiresAt: Date.now() + HEALTH_CACHE_TTL_MS, status };
  return status;
}
