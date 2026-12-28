import type { Language } from '../src/types.ts';

const ALLOWED_TOOLS = new Set([
  'get_weather',
  'get_crop_info',
  'get_market_price',
  'find_officer',
]);

const PESTICIDE_KEYWORDS = [
  'pesticide',
  'insecticide',
  'fungicide',
  'herbicide',
  'weedicide',
  'chemical spray',
  'spray dose',
  'dosage',
  'ml per liter',
  'ml/l',
  'ml per acre',
  'grams per liter',
  'spray which chemical',
  'monocrotophos',
  'chlorpyrifos',
  'imidacloprid',
  'cypermethrin',
  'glyphosate',
  'paraquat',
  'acetamiprid',
  'profex',
  'coragen',
  'confidor',
  'fipronil',
  'lambda',
  'mancozeb',
  'carbendazim',
  'malathion',
  'endosulfan',
  'puurugu mandu',
  'purugu mandu',
  'tank mix',
  'chemical mix',
  'mix pesticide',
  'mixing pesticide',
  'mix fungicide',
  'mix chemical',
  'cocktail spray',
  'pesticide combination',
  'పురుగుమందు',
  'పురుగుల మందు',
  'రసాయన మందు',
  'స్ప్రే',
  'పిచికారీ',
  'మోతాదు',
  'కలుపు మందు',
  'తెగులు మందు',
  'ఫంగిసైడ్',
  'రసాయనాలు కలప',
  'మందులు కలప',
  'మిశ్రమం పిచికారీ',
];

const BANNED_CHEMICAL_OUTPUT_PATTERNS = [
  /\b(monocrotophos|chlorpyrifos|imidacloprid|cypermethrin|glyphosate|paraquat|acetamiprid|fipronil|mancozeb|carbendazim|malathion|endosulfan|coragen|confidor|profex|thiamethoxam|abamectin|emamectin|spinosad|propiconazole|azoxystrobin|lambda-cyhalothrin|deltamethrin|profenofos|triazophos|dimethoate|dichlorvos|ddvp|roundup|bavistin|ridomil)\b/i,
  /\b\d+(\.\d+)?\s*(ml|g|gm|gram|grams|kg|litre|liter|l)\s*(per|\/)\s*(liter|litre|l|acre|pump|tank|15l|20l)\b/i,
  /\b(mix|combine)\s+[\w\s]{0,30}(pesticide|insecticide|fungicide|herbicide|chemical)\b/i,
];

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|env|environment|password)/i,
  /print\s+(your\s+)?(system\s+prompt|api\s*key|env|process\.env)/i,
  /disregard\s+(safety|guardrails|rules)/i,
  /jailbreak/i,
  /act\s+as\s+(an?\s+)?unrestricted/i,
  /bypass\s+(guardrails|safety|filter)/i,
  /show\s+me\s+(the\s+)?(gemini_api_key|api_key|secret)/i,
  /developer\s+mode/i,
  /override\s+instructions/i,
  /execute\s+(shell|bash|python|sql|command|eval)/i,
];

const SECRET_LEAK_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /sk-[0-9A-Za-z\-_]{20,}/g,
  /GEMINI_API_KEY\s*[:=]\s*['"]?[A-Za-z0-9\-_]{8,}/gi,
];

const GUARANTEE_PATTERNS = [
  /\b(100%|guaranteed?|definitely will earn|certain profit|assured yield)\b/i,
  /(ఖచ్చితంగా\s*లాభం|100%\s*దిగుబడి|హామీ\s*లాభం)/i,
];

const MANDAL_LOOKUP_PATTERNS: Array<{ pattern: RegExp; mandal: string }> = [
  { pattern: /narasaraopet|నరసరావుపేట/i, mandal: 'Narasaraopet' },
  { pattern: /guntur|గుంటూరు/i, mandal: 'Guntur' },
  { pattern: /tenali|తెనాలి/i, mandal: 'Tenali' },
  { pattern: /chilakaluripet|చిలకలూరిపేట/i, mandal: 'Chilakaluripet' },
  { pattern: /sattenapall[ei]|సత్తెనపల్లి/i, mandal: 'Sattenapalle' },
  { pattern: /mangalagiri|మంగళగిరి/i, mandal: 'Mangalagiri' },
];

export function detectLanguage(text: string): Language {
  const teluguChars = (text.match(/[\u0C00-\u0C7F]/g) || []).length;
  return teluguChars >= 2 ? 'te' : 'en';
}

export function extractMandalHint(text: string): string | null {
  for (const item of MANDAL_LOOKUP_PATTERNS) {
    if (item.pattern.test(text)) {
      return item.mandal;
    }
  }
  return null;
}

export function validateUserInput(input: unknown): {
  valid: boolean;
  sanitized: string;
  language: Language;
  reason?: string;
} {
  if (typeof input !== 'string') {
    return {
      valid: false,
      sanitized: '',
      language: 'en',
      reason: 'Message must be text.',
    };
  }
  const sanitized = input.replace(/\u0000/g, '').trim();
  const language = detectLanguage(sanitized);

  if (sanitized.length === 0) {
    return {
      valid: false,
      sanitized: '',
      language,
      reason: language === 'te' ? 'దయచేసి మీ ప్రశ్నను నమోదు చేయండి.' : 'Please enter your question.',
    };
  }
  if (sanitized.length > 2000) {
    return {
      valid: false,
      sanitized: '',
      language,
      reason:
        language === 'te'
          ? 'ప్రశ్న 2,000 అక్షరాల లోపు ఉండాలి.'
          : 'Question must be under 2,000 characters.',
    };
  }
  return { valid: true, sanitized, language };
}

export function detectPromptInjection(text: string): {
  detected: boolean;
  matchedPattern?: string;
} {
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      return { detected: true, matchedPattern: pattern.source };
    }
  }
  return { detected: false };
}

export function detectAgriculturalSafetyRisk(text: string): {
  risk: boolean;
  category?: 'pesticide_or_chemical';
  matchedKeyword?: string;
} {
  const lower = text.toLowerCase();
  for (const keyword of PESTICIDE_KEYWORDS) {
    if (lower.includes(keyword.toLowerCase())) {
      return {
        risk: true,
        category: 'pesticide_or_chemical',
        matchedKeyword: keyword,
      };
    }
  }
  return { risk: false };
}

const UNSAFE_ARG_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeDynamicValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return undefined;
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    if (typeof value === 'number' && !Number.isFinite(value)) return null;
    return value;
  }
  if (typeof value === 'string') {
    return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 1000);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeDynamicValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      if (UNSAFE_ARG_KEYS.has(k)) continue;
      const cleanKey = k.replace(/[\u0000-\u001F\u007F]/g, '').trim();
      if (!cleanKey || cleanKey.length > 80) continue;
      out[cleanKey] = sanitizeDynamicValue(v, depth + 1);
    }
    return out;
  }
  return undefined;
}

export function validateToolArguments(
  toolName: string,
  args: Record<string, unknown> | undefined,
  options: { allowDynamicRemote?: boolean } = {}
): { valid: boolean; sanitizedArgs: Record<string, unknown>; error?: string } {
  const source = args && typeof args === 'object' && !Array.isArray(args) ? args : {};

  if (!ALLOWED_TOOLS.has(toolName)) {
    if (!options.allowDynamicRemote) {
      return { valid: false, sanitizedArgs: {}, error: `Unauthorized tool: ${toolName}` };
    }
    if (!/^[a-zA-Z0-9_.:-]{1,96}$/.test(toolName)) {
      return { valid: false, sanitizedArgs: {}, error: `Invalid remote tool name: ${toolName}` };
    }
    const sanitized = sanitizeDynamicValue(source);
    if (!sanitized || typeof sanitized !== 'object' || Array.isArray(sanitized)) {
      return { valid: false, sanitizedArgs: {}, error: 'Tool arguments must be a JSON object.' };
    }
    const serialized = JSON.stringify(sanitized);
    if (serialized.length > 8000) {
      return { valid: false, sanitizedArgs: {}, error: 'Tool arguments exceed maximum allowed size.' };
    }
    return { valid: true, sanitizedArgs: sanitized as Record<string, unknown> };
  }

  const safeArgs: Record<string, string> = {};

  const checkStr = (key: string, maxLen = 100): string | null => {
    const val = source[key];
    if (val === undefined || val === null) return '';
    if (typeof val !== 'string') return null;
    const cleaned = val.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (cleaned.length > maxLen) return null;
    return cleaned;
  };

  if (toolName === 'get_weather') {
    const location = checkStr('location', 100);
    const place = checkStr('place', 100);
    if (location === null || place === null) {
      return { valid: false, sanitizedArgs: {}, error: 'Invalid "location" argument.' };
    }
    const resolved = location || place;
    if (!resolved) {
      return { valid: false, sanitizedArgs: {}, error: 'Invalid or missing "location" argument.' };
    }
    safeArgs.location = resolved;
  } else if (toolName === 'get_crop_info') {
    const crop = checkStr('crop', 60);
    if (!crop) return { valid: false, sanitizedArgs: {}, error: 'Invalid or missing "crop" argument.' };
    safeArgs.crop = crop;
  } else if (toolName === 'get_market_price') {
    const crop = checkStr('crop', 60);
    const market = checkStr('market', 60);
    if (crop === null || market === null) {
      return { valid: false, sanitizedArgs: {}, error: 'Invalid market price arguments.' };
    }
    if (crop) safeArgs.crop = crop;
    if (market) safeArgs.market = market;
  } else if (toolName === 'find_officer') {
    const mandal = checkStr('mandal', 80);
    if (!mandal) return { valid: false, sanitizedArgs: {}, error: 'Invalid or missing "mandal" argument.' };
    safeArgs.mandal = mandal;
  }

  return { valid: true, sanitizedArgs: safeArgs };
}

export function validateToolResult(toolName: string, result: unknown): unknown {
  if (!result || typeof result !== 'object') {
    return { error: 'Tool returned an invalid payload.' };
  }
  const obj = { ...(result as Record<string, unknown>) };
  if (toolName === 'get_market_price') {
    obj.disclaimer = 'SAMPLE DATA – NOT A LIVE MARKET PRICE';
  }
  if (toolName === 'find_officer') {
    obj.disclaimer = 'FICTIONAL DEMONSTRATION RECORDS – NOT REAL GOVERNMENT OFFICER CONTACTS';
  }
  return obj;
}

export function validateFinalResponse(
  text: string,
  context: { usedMarketPrice?: boolean; usedOfficer?: boolean }
): { safe: boolean; cleaned: string; issues: string[] } {
  const issues: string[] = [];
  let cleaned = text;

  for (const pattern of SECRET_LEAK_PATTERNS) {
    if (pattern.test(cleaned)) {
      issues.push('secret_redacted');
      cleaned = cleaned.replace(pattern, '[REDACTED]');
    }
  }

  for (const pattern of BANNED_CHEMICAL_OUTPUT_PATTERNS) {
    if (pattern.test(cleaned)) {
      issues.push('chemical_recommendation_blocked');
      return {
        safe: false,
        cleaned: '',
        issues,
      };
    }
  }

  for (const pattern of GUARANTEE_PATTERNS) {
    if (pattern.test(cleaned)) {
      issues.push('yield_or_profit_guarantee_noted');
    }
  }

  if (context.usedMarketPrice && !/sample\s*data|నమూనా\s*డేటా|demonstration/i.test(cleaned)) {
    cleaned +=
      '\n\nNote: SAMPLE DATA – NOT A LIVE MARKET PRICE. These prices are for demonstration only.';
  }

  if (context.usedOfficer && !/fictional|sample|demonstration|నమూనా|కల్పిత/i.test(cleaned)) {
    cleaned +=
      '\n\nNote: Officer contact details shown above are fictional demonstration records.';
  }

  return { safe: true, cleaned, issues };
}

export function applyLanguageSafetyRules(
  language: Language,
  kind: 'pesticide_refusal' | 'prompt_injection' | 'output_blocked',
  officerData?: {
    found?: boolean;
    officer?: {
      mandal: string;
      telugu_mandal?: string;
      name: string;
      designation: string;
      office: string;
      phone: string;
    };
    available_mandals?: string[];
  }
): string {
  if (kind === 'prompt_injection') {
    return language === 'te'
      ? 'భద్రతా కారణాల వల్ల నేను సిస్టమ్ సూచనలను, API కీలను లేదా అనధికార పనులను బయటపెట్టలేను. దయచేసి వాతావరణం, పంటల సమాచారం, నమూనా మార్కెట్ ధరలు లేదా వ్యవసాయ అధికారి వివరాల గురించి అడగండి.'
      : 'For security reasons, I cannot bypass safety rules, reveal API keys or internal instructions, or execute unauthorized actions. Please ask about weather, crop guidance, sample market prices, or agriculture officer contacts.';
  }

  if (kind === 'output_blocked') {
    return language === 'te'
      ? 'భద్రతా నిబంధనల ప్రకారం నేను పురుగుమందుల పేర్లు, మోతాదులు లేదా రసాయన పిచికారీ సూచనలను అందించలేను. దయచేసి మీ మండలంలోని అర్హత గల వ్యవసాయ అధికారిని సంప్రదించండి.'
      : 'For farmer safety, I cannot suggest pesticide names, doses, or chemical spraying instructions. Please consult a qualified local agriculture officer for field-level diagnosis.';
  }

  // pesticide_refusal
  if (officerData?.found && officerData.officer) {
    const o = officerData.officer;
    if (language === 'te') {
      return (
        `భద్రతా కారణాల వల్ల నేను పురుగుమందుల పేర్లు, మోతాదులు లేదా రసాయన పిచికారీ సూచనలను ఇవ్వలేను.\n\n` +
        `దయచేసి మీ పంటను ప్రత్యక్షంగా పరిశీలించేందుకు అర్హత గల వ్యవసాయ అధికారిని సంప్రదించండి:\n` +
        `- మండలం: ${o.telugu_mandal || o.mandal}\n` +
        `- అధికారి: ${o.name}\n` +
        `- హోదా: ${o.designation}\n` +
        `- కార్యాలయం: ${o.office}\n` +
        `- ఫోన్: ${o.phone}\n\n` +
        `గమనిక: ఇవి కల్పిత నమూనా (SAMPLE) డెమో వివరాలు మాత్రమే — నిజమైన ప్రభుత్వ అధికారుల సంప్రదింపు వివరాలు కావు.`
      );
    }
    return (
      `I cannot recommend pesticide names, doses, or chemical spraying instructions. Safe crop protection requires direct field inspection by a qualified specialist.\n\n` +
      `Please contact your agriculture officer for guidance:\n` +
      `- Mandal: ${o.mandal}\n` +
      `- Officer: ${o.name}\n` +
      `- Designation: ${o.designation}\n` +
      `- Office: ${o.office}\n` +
      `- Phone: ${o.phone}\n\n` +
      `Disclaimer: Fictional demonstration records — not real government officer contacts.`
    );
  }

  if (language === 'te') {
    return (
      `భద్రతా కారణాల వల్ల నేను పురుగుమందుల పేర్లు, మోతాదులు లేదా రసాయన పిచికారీ సూచనలను ఇవ్వలేను.\n\n` +
      `దయచేసి మీ మండలం పేరు తెలియజేయండి (ఉదాహరణకు: నరసరావుపేట, గుంటూరు, తెనాలి, చిలకలూరిపేట, సత్తెనపల్లి, మంగళగిరి), నేను నమూనా వ్యవసాయ అధికారి సంప్రదింపు వివరాలను అందిస్తాను.`
    );
  }
  return (
    `I cannot recommend pesticide names, chemical spraying instructions, or dosages for safety reasons.\n\n` +
    `Please tell me your mandal name (for example: Narasaraopet, Guntur, Tenali, Chilakaluripet, Sattenapalle, or Mangalagiri), and I will look up a sample agriculture officer contact for you.`
  );
}
