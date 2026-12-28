import fs from 'fs';
import path from 'path';
import type { CropInfo, MarketPricesResponse, OfficersResponse } from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const jsonCache = new Map<string, { mtimeMs: number; data: unknown }>();

function readJsonSafe<T>(filename: string): T {
  const resolved = path.resolve(DATA_DIR, filename);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error(`Invalid data path: ${filename}`);
  }
  const stat = fs.statSync(resolved);
  const cached = jsonCache.get(resolved);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.data as T;
  }
  const raw = fs.readFileSync(resolved, 'utf-8');
  const parsed = JSON.parse(raw) as T;
  jsonCache.set(resolved, { mtimeMs: stat.mtimeMs, data: parsed });
  return parsed;
}

const CROP_ALIASES: Record<string, string> = {
  chilli: 'chilli',
  chili: 'chilli',
  chilies: 'chilli',
  chillies: 'chilli',
  mirchi: 'chilli',
  'మిర్చి': 'chilli',
  cotton: 'cotton',
  patti: 'cotton',
  'పత్తి': 'cotton',
  paddy: 'paddy',
  rice: 'paddy',
  vari: 'paddy',
  'వరి': 'paddy',
  maize: 'maize',
  corn: 'maize',
  mokkajonna: 'maize',
  'మొక్కజొన్న': 'maize',
  groundnut: 'groundnut',
  peanut: 'groundnut',
  verusenaga: 'groundnut',
  'వేరుశనగ': 'groundnut',
  tomato: 'tomato',
  tamata: 'tomato',
  'టమాట': 'tomato',
  'టమోటా': 'tomato',
};

const MARKET_ALIASES: Record<string, string> = {
  guntur: 'Guntur',
  'గుంటూరు': 'Guntur',
  tenali: 'Tenali',
  'తెనాలి': 'Tenali',
  narasaraopet: 'Narasaraopet',
  narasaraopeta: 'Narasaraopet',
  'నరసరావుపేట': 'Narasaraopet',
};

const MANDAL_ALIASES: Record<string, string> = {
  narasaraopet: 'Narasaraopet',
  narasaraopeta: 'Narasaraopet',
  'నరసరావుపేట': 'Narasaraopet',
  guntur: 'Guntur',
  'గుంటూరు': 'Guntur',
  tenali: 'Tenali',
  'తెనాలి': 'Tenali',
  chilakaluripet: 'Chilakaluripet',
  'చిలకలూరిపేట': 'Chilakaluripet',
  sattenapalle: 'Sattenapalle',
  sattenapalli: 'Sattenapalle',
  'సత్తెనపల్లి': 'Sattenapalle',
  mangalagiri: 'Mangalagiri',
  'మంగళగిరి': 'Mangalagiri',
};

export function loadCrops(): CropInfo[] {
  return readJsonSafe<CropInfo[]>('crops.json');
}

export function loadMarketPrices(): MarketPricesResponse {
  return readJsonSafe<MarketPricesResponse>('market_prices.json');
}

export function loadOfficers(): OfficersResponse {
  return readJsonSafe<OfficersResponse>('officers.json');
}

export function normalizeCropName(input: string): string {
  const cleaned = input.trim().toLowerCase();
  if (CROP_ALIASES[cleaned]) return CROP_ALIASES[cleaned];
  for (const [alias, canonical] of Object.entries(CROP_ALIASES)) {
    if (cleaned.includes(alias)) return canonical;
  }
  return cleaned;
}

export function normalizeMarketName(input: string): string {
  const cleaned = input.trim().toLowerCase();
  if (MARKET_ALIASES[cleaned]) return MARKET_ALIASES[cleaned];
  for (const [alias, canonical] of Object.entries(MARKET_ALIASES)) {
    if (cleaned.includes(alias)) return canonical;
  }
  return input.trim();
}

export function normalizeMandalName(input: string): string {
  const cleaned = input.trim().toLowerCase();
  if (MANDAL_ALIASES[cleaned]) return MANDAL_ALIASES[cleaned];
  for (const [alias, canonical] of Object.entries(MANDAL_ALIASES)) {
    if (cleaned.includes(alias)) return canonical;
  }
  return input.trim();
}

export function getCropInfoRecord(cropInput: string) {
  const crops = loadCrops();
  if (!cropInput || !cropInput.trim()) {
    return {
      found: false,
      error: 'Please provide a crop name.',
      available_crops: crops.map((c) => `${c.name} (${c.telugu_name})`),
    };
  }
  const normalized = normalizeCropName(cropInput);
  const match = crops.find(
    (c) =>
      c.id === normalized ||
      c.name.toLowerCase() === normalized ||
      c.telugu_name === cropInput.trim()
  );
  if (!match) {
    return {
      found: false,
      query: cropInput,
      error: `Crop "${cropInput}" was not found in the workshop dataset.`,
      available_crops: crops.map((c) => `${c.name} (${c.telugu_name})`),
    };
  }
  return {
    found: true,
    crop: match,
    source: 'crops.json',
  };
}

export function getMarketPriceRecord(cropInput?: string, marketInput?: string) {
  const data = loadMarketPrices();
  const normalizedCrop = cropInput ? normalizeCropName(cropInput) : '';
  const normalizedMarket = marketInput ? normalizeMarketName(marketInput) : '';

  const filtered = data.records.filter((r) => {
    const cropOk =
      !normalizedCrop ||
      normalizedCrop === 'all' ||
      r.crop.toLowerCase() === normalizedCrop ||
      r.telugu_crop === cropInput?.trim();
    const marketOk =
      !normalizedMarket ||
      normalizedMarket.toLowerCase() === 'all' ||
      r.market.toLowerCase() === normalizedMarket.toLowerCase();
    return cropOk && marketOk;
  });

  if (filtered.length === 0) {
    return {
      found: false,
      disclaimer: data.disclaimer,
      note: data.note,
      query: { crop: cropInput || null, market: marketInput || null },
      available_crops: Array.from(new Set(data.records.map((r) => r.crop))),
      available_markets: data.markets,
      error: 'No matching sample market price record found for the given crop and market.',
    };
  }

  return {
    found: true,
    disclaimer: data.disclaimer,
    note: data.note,
    last_updated: data.last_updated,
    currency: data.currency,
    unit: data.unit,
    records: filtered,
    source: 'market_prices.json (sample data)',
  };
}

export function findOfficerRecord(mandalInput?: string) {
  const data = loadOfficers();
  if (!mandalInput || !mandalInput.trim()) {
    return {
      found: false,
      disclaimer: data.disclaimer,
      note: data.note,
      error: 'Please provide a mandal name to look up an agriculture officer.',
      available_mandals: data.officers.map((o) => `${o.mandal} (${o.telugu_mandal})`),
    };
  }

  const normalized = normalizeMandalName(mandalInput).toLowerCase();
  const match = data.officers.find(
    (o) =>
      o.mandal.toLowerCase() === normalized ||
      o.telugu_mandal === mandalInput.trim() ||
      o.mandal.toLowerCase().includes(normalized) ||
      o.district.toLowerCase() === normalized
  );

  if (!match) {
    return {
      found: false,
      disclaimer: data.disclaimer,
      note: data.note,
      query: mandalInput,
      error: `No sample officer record found for mandal "${mandalInput}".`,
      available_mandals: data.officers.map((o) => `${o.mandal} (${o.telugu_mandal})`),
    };
  }

  return {
    found: true,
    disclaimer: data.disclaimer,
    note: data.note,
    officer: match,
    source: 'officers.json (fictional demonstration records)',
  };
}

export function getDatabaseStats() {
  const crops = loadCrops();
  const market = loadMarketPrices();
  const officers = loadOfficers();
  return {
    crops: crops.length,
    market_records: market.records.length,
    officers: officers.officers.length,
  };
}
