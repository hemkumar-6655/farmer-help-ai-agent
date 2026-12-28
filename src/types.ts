export type PageId =
  | 'home'
  | 'chat'
  | 'weather'
  | 'crops'
  | 'markets'
  | 'officers'
  | 'about';

export type Language = 'en' | 'te';

export interface WeatherDay {
  date: string;
  label: 'today' | 'tomorrow';
  temp_max_c: number | null;
  temp_min_c: number | null;
  precipitation_probability_pct: number | null;
  precipitation_sum_mm: number | null;
  humidity_pct: number | null;
  wind_speed_max_kmh: number | null;
  weather_code: number | null;
  condition: string;
}

export interface WeatherResult {
  location: string;
  resolved_name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  retrieved_at: string;
  source: 'Open-Meteo';
  today: WeatherDay;
  tomorrow: WeatherDay;
  error?: string;
}

export interface CropInfo {
  id: string;
  name: string;
  telugu_name: string;
  scientific_name: string;
  season: string;
  telugu_season: string;
  soil: string;
  telugu_soil: string;
  water_requirement: string;
  irrigation_info: string;
  telugu_irrigation: string;
  growing_conditions: string;
  duration_days: string;
  spacing: string;
}

export interface MarketRecord {
  crop: string;
  telugu_crop: string;
  market: string;
  price: number;
  min_price: number;
  max_price: number;
  unit: string;
}

export interface MarketPricesResponse {
  disclaimer: string;
  note: string;
  last_updated: string;
  currency: string;
  unit: string;
  markets: string[];
  records: MarketRecord[];
}

export interface OfficerRecord {
  mandal: string;
  telugu_mandal: string;
  district: string;
  name: string;
  designation: string;
  office: string;
  phone: string;
  hours: string;
}

export interface OfficersResponse {
  disclaimer: string;
  note: string;
  officers: OfficerRecord[];
}

export interface ToolTraceEntry {
  step: number;
  phase: 'input_guardrail' | 'mcp_discovery' | 'tool_call' | 'output_guardrail' | 'model_reasoning';
  tool_name?: string;
  arguments?: Record<string, unknown>;
  result?: unknown;
  status: 'ok' | 'blocked' | 'error';
  timestamp: string;
  duration_ms?: number;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: Language;
  timestamp: string;
  trace?: ToolTraceEntry[];
  guardrail_blocked?: boolean;
  error?: boolean;
}

export interface ServiceHealth {
  status: 'healthy' | 'degraded' | 'unavailable';
  timestamp: string;
  services: {
    backend: { status: 'ok'; message: string };
    mcp_server: { status: 'ok' | 'error'; message: string; tool_count?: number; transport: string };
    gemini_api: { status: 'ok' | 'unconfigured' | 'error'; message: string; model: string };
    weather_api: { status: 'ok' | 'degraded'; message: string };
    database: { status: 'ok' | 'error'; message: string; crops: number; market_records: number; officers: number };
  };
}
