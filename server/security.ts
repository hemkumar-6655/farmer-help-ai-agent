import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin_auth.json');
const SESSION_TTL_MS = 4 * 60 * 60 * 1000;

interface StoredAdminHash {
  salt: string;
  hash: string;
  createdAt: string;
}

const activeSessions = new Map<string, number>();

function readStoredAdmin(): StoredAdminHash | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoredAdminHash;
    if (parsed?.salt && parsed?.hash) return parsed;
    return null;
  } catch {
    return null;
  }
}

function writeStoredAdmin(record: StoredAdminHash): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${ADMIN_AUTH_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(record, null, 2), 'utf-8');
  fs.renameSync(tmp, ADMIN_AUTH_FILE);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualHex(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function safeEqualText(aText: string, bText: string): boolean {
  const aHash = crypto.createHash('sha256').update(aText).digest();
  const bHash = crypto.createHash('sha256').update(bText).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

export function getAdminAuthStatus(): {
  configured: boolean;
  setupRequired: boolean;
  envConfigured: boolean;
} {
  const envPass = process.env.MCP_ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { configured: true, setupRequired: false, envConfigured: true };
  }
  const stored = readStoredAdmin();
  if (stored) {
    return { configured: true, setupRequired: false, envConfigured: false };
  }
  return { configured: false, setupRequired: true, envConfigured: false };
}

export function claimAdminPassword(password: string): { ok: boolean; error?: string; token?: string } {
  const status = getAdminAuthStatus();
  if (!status.setupRequired) {
    return { ok: false, error: 'Admin password is already configured.' };
  }
  const trimmed = password.trim();
  if (trimmed.length < 8 || trimmed.length > 128) {
    return { ok: false, error: 'Admin password must be between 8 and 128 characters.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(trimmed, salt);
  writeStoredAdmin({ salt, hash, createdAt: new Date().toISOString() });
  return { ok: true, token: issueAdminToken() };
}

export function loginAdmin(password: string): { ok: boolean; error?: string; token?: string } {
  const trimmed = password.trim();
  if (!trimmed) {
    return { ok: false, error: 'Password is required.' };
  }

  const envPass = process.env.MCP_ADMIN_PASSCODE?.trim();
  if (envPass) {
    if (safeEqualText(trimmed, envPass)) {
      return { ok: true, token: issueAdminToken() };
    }
    return { ok: false, error: 'Invalid admin password.' };
  }

  const stored = readStoredAdmin();
  if (!stored) {
    return { ok: false, error: 'Admin setup is required before signing in.' };
  }
  const candidate = hashPassword(trimmed, stored.salt);
  if (safeEqualHex(candidate, stored.hash)) {
    return { ok: true, token: issueAdminToken() };
  }
  return { ok: false, error: 'Invalid admin password.' };
}

function issueAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

export function verifyAdminToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return false;
  const expiresAt = activeSessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

export function revokeAdminToken(authHeader: string | undefined): void {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  const token = authHeader.slice('Bearer '.length).trim();
  if (token) activeSessions.delete(token);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  if (normalized === '::1' || normalized === '0:0:0:0:0:0:0:1' || normalized === '::') {
    return true;
  }
  if (normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) {
    return true;
  }
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata / link-local
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
    if (a >= 224) return true; // Multicast / reserved
  }
  return false;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

export async function validateRemoteMcpUrl(rawUrl: string): Promise<{
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'Please enter a valid URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Remote MCP servers must use HTTPS.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Do not embed credentials inside the URL.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { valid: false, error: 'This hostname is blocked for security reasons.' };
  }

  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    return { valid: false, error: 'Private or loopback IP addresses are not allowed.' };
  }

  if (!net.isIP(hostname)) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      if (addresses.length === 0) {
        return { valid: false, error: 'Hostname could not be resolved.' };
      }
      for (const addr of addresses) {
        if (isPrivateOrReservedIp(addr.address)) {
          return { valid: false, error: 'Remote hostname resolves to a private or reserved address.' };
        }
      }
    } catch {
      return { valid: false, error: 'Unable to resolve remote hostname via DNS.' };
    }
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

const DESTRUCTIVE_NAME_REGEX = /(delete|remove|drop|destroy|write|update|create|modify|post|send|email|sms|pay|transfer|exec|shell|bash|run_command|wipe|reset|publish)/i;

export function isPotentiallyDestructiveTool(name: string, description?: string): boolean {
  if (DESTRUCTIVE_NAME_REGEX.test(name)) return true;
  if (description && /\b(permanently\s+delete|drop\s+table|send\s+email|execute\s+shell|modify\s+records|transfer\s+funds)\b/i.test(description)) {
    return true;
  }
  return false;
}

export function isValidEnvVarName(name: string): boolean {
  return /^[A-Z][A-Z0-9_]{1,63}$/.test(name.trim());
}

export function redactSecrets(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
    .replace(/sk-[0-9A-Za-z\-_]{12,}/g, '[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9\-_.~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(GEMINI_API_KEY|API_KEY|TOKEN|SECRET|PASSWORD)\s*[:=]\s*['"]?[^\s'"]+/gi, '$1=[REDACTED]');
}
