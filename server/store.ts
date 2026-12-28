import fs from 'fs';
import path from 'path';
import type { ChatMessage } from '../src/types.ts';

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'sessions.json');
const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,80}$/;

function resolveStorePath(): string {
  const configured = process.env.SESSION_STORE_PATH?.trim();
  if (!configured) return DEFAULT_STORE_PATH;
  const resolved = path.resolve(configured);
  const baseDir = path.resolve(process.cwd(), 'data');
  if (resolved.startsWith(baseDir + path.sep) || resolved === DEFAULT_STORE_PATH) {
    return resolved;
  }
  return DEFAULT_STORE_PATH;
}

type SessionMap = Record<string, ChatMessage[]>;

function readStore(): SessionMap {
  const filePath = resolveStorePath();
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SessionMap) : {};
  } catch {
    return {};
  }
}

function writeStore(data: SessionMap): void {
  const filePath = resolveStorePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function isValidSessionId(sessionId: string): boolean {
  return SESSION_ID_REGEX.test(sessionId);
}

export function getSessionMessages(sessionId: string): ChatMessage[] {
  if (!isValidSessionId(sessionId)) return [];
  const store = readStore();
  return Array.isArray(store[sessionId]) ? store[sessionId] : [];
}

export function appendSessionMessages(sessionId: string, messages: ChatMessage[]): ChatMessage[] {
  if (!isValidSessionId(sessionId)) return [];
  const store = readStore();
  const existing = Array.isArray(store[sessionId]) ? store[sessionId] : [];
  const updated = [...existing, ...messages].slice(-60);
  store[sessionId] = updated;
  writeStore(store);
  return updated;
}

export function clearSessionMessages(sessionId: string): boolean {
  if (!isValidSessionId(sessionId)) return false;
  const store = readStore();
  if (store[sessionId]) {
    delete store[sessionId];
    writeStore(store);
  }
  return true;
}
