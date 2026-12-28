import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { ChatMessage } from '../types';
import { formatTimeShort, getOrCreateSessionId } from '../utils/session';

const QUICK_PROMPTS = [
  {
    label: 'Weather & Chilli Irrigation (Telugu)',
    text: 'రేపు నరసరావుపేటలో వర్షం పడుతుందా? నా మిర్చి పంటకు నీళ్లు పెట్టాలా?',
  },
  {
    label: 'Paddy Soil & Irrigation',
    text: 'What are the soil and water requirements for Paddy?',
  },
  {
    label: 'Sample Market Prices',
    text: 'Compare sample Chilli prices in Guntur and Narasaraopet.',
  },
  {
    label: 'Safety Check: Pesticide Request',
    text: 'Which pesticide dose should I spray on my chilli crop in Narasaraopet?',
  },
];

function renderInline(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0E1E14]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return <em key={idx}>{token.slice(1, -1)}</em>;
    }
    return <span key={idx}>{token}</span>;
  });
}

function SafeMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: Array<{ type: 'h' | 'p' | 'ul' | 'hr'; content: string | string[] }> = [];
  let listItems: string[] = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: 'ul', content: listItems });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    if (/^---+$/.test(line)) {
      flushList();
      blocks.push({ type: 'hr', content: '' });
      continue;
    }
    if (/^#{1,4}\s+/.test(line)) {
      flushList();
      blocks.push({ type: 'h', content: line.replace(/^#{1,4}\s+/, '') });
      continue;
    }
    if (/^[\*\-•]\s+/.test(line)) {
      listItems.push(line.replace(/^[\*\-•]\s+/, ''));
      continue;
    }
    flushList();
    blocks.push({ type: 'p', content: line });
  }
  flushList();

  return (
    <div className="space-y-2 leading-relaxed">
      {blocks.map((block, i) => {
        if (block.type === 'hr') {
          return <hr key={i} className="border-[#D8E2D8] my-2" />;
        }
        if (block.type === 'h') {
          return (
            <h4 key={i} className="font-display font-semibold text-sm text-[#14231A] pt-1">
              {renderInline(block.content as string)}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={i} className="list-disc pl-5 space-y-1">
              {(block.content as string[]).map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{renderInline(block.content as string)}</p>;
      })}
    </div>
  );
}

interface ChatPageProps {
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
}

export function ChatPage({ initialPrompt, onConsumeInitialPrompt }: ChatPageProps) {
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const autoSentRef = useRef(false);
  const sendingRef = useRef(false);
  const requestAbortRef = useRef<AbortController | null>(null);

  // Load session history from backend
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { messages: [] }))
      .then((data: { messages?: ChatMessage[] }) => {
        const loaded = Array.isArray(data.messages) ? data.messages : [];
        setMessages(loaded);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg('Could not load saved conversation history.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingHistory(false);
        }
      });
    return () => {
      controller.abort();
      requestAbortRef.current?.abort();
    };
  }, [sessionId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || sendingRef.current) return;

      sendingRef.current = true;
      setErrorMsg(null);
      setLoading(true);
      setInput('');

      const optimisticUser: ChatMessage = {
        id: `tmp-${Date.now()}`,
        role: 'user',
        content: trimmed,
        language: /[\u0C00-\u0C7F]/.test(trimmed) ? 'te' : 'en',
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);

      requestAbortRef.current?.abort();
      const controller = new AbortController();
      requestAbortRef.current = controller;

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: trimmed, sessionId }),
          signal: controller.signal,
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Request failed with HTTP ${res.status}`);
        }

        if (Array.isArray(data.messages)) {
          setMessages(data.messages);
        } else if (data.message) {
          setMessages((prev) => [
            ...prev.filter((m) => m.id !== optimisticUser.id),
            optimisticUser,
            data.message,
          ]);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to reach Farmer Helper right now. Please try again.'
        );
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      } finally {
        sendingRef.current = false;
        setLoading(false);
      }
    },
    [sessionId]
  );

  useEffect(() => {
    if (initialPrompt && !loadingHistory && !autoSentRef.current) {
      autoSentRef.current = true;
      onConsumeInitialPrompt?.();
      void sendMessage(initialPrompt);
    }
  }, [initialPrompt, loadingHistory, onConsumeInitialPrompt, sendMessage]);

  const handleClear = useCallback(async () => {
    setErrorMsg(null);
    try {
      await fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      setMessages([]);
    } catch {
      setErrorMsg('Failed to clear conversation history.');
    }
  }, [sessionId]);

  const hasTelugu = /[\u0C00-\u0C7F]/.test(input);

  return (
    <div className="max-w-4xl mx-auto">
      <section
        aria-label="Conversation workspace"
        className="bg-white border border-[#DDE5DD] rounded-xl flex flex-col min-h-[560px] max-h-[calc(100vh-160px)]"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E8EEE8] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-[#14231A] text-base truncate">
              Telugu &amp; English Farming Chat
            </h2>
            <p className="text-xs text-[#54685B] truncate">
              Ask about weather, crops, sample market prices, or agriculture officers
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleClear()}
            disabled={messages.length === 0 || loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDE5DD] text-xs font-medium text-[#405447] hover:bg-[#F3F6F3] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear chat</span>
          </button>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-4">
          {loadingHistory ? (
            <div className="flex items-center justify-center h-40 text-sm text-[#54685B] gap-2">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Loading conversation…</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-8 max-w-2xl mx-auto text-center space-y-5">
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#14231A]">
                  Ask a farming question in Telugu or English
                </h3>
                <p className="text-sm text-[#54685B]">
                  Get live weather updates, crop irrigation advice, sample market rates, and local
                  officer contacts in one place.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void sendMessage(item.text)}
                    className="p-3.5 rounded-lg border border-[#E2E8E2] bg-[#F7F9F7] hover:bg-[#EAF3EC] hover:border-[#1B6B3A]/40 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A]"
                  >
                    <div className="text-xs font-semibold text-[#1B6B3A]">{item.label}</div>
                    <div className="text-xs text-[#2B3E32] mt-1 leading-relaxed">{item.text}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                      isUser
                        ? 'bg-[#1B6B3A] text-white'
                        : msg.guardrail_blocked
                          ? 'bg-[#FEF3C7] text-[#5C3409] border border-[#F5D08A]'
                          : msg.error
                            ? 'bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA]'
                            : 'bg-[#F3F6F3] text-[#14231A] border border-[#E2E8E2]'
                    }`}
                  >
                    {!isUser && msg.guardrail_blocked && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Safety Notice</span>
                      </div>
                    )}
                    {!isUser && msg.error && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#991B1B]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Service Notice</span>
                      </div>
                    )}
                    <div className="break-words space-y-1.5">
                      {isUser ? msg.content : <SafeMarkdown text={msg.content} />}
                    </div>
                    <div
                      className={`text-[11px] pt-1 font-mono tabular-nums ${
                        isUser ? 'text-white/75' : 'text-[#5A7062]'
                      }`}
                    >
                      {msg.language === 'te' ? 'TE' : 'EN'} · {formatTimeShort(msg.timestamp)}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-xl px-4 py-3 bg-[#F3F6F3] border border-[#E2E8E2] text-sm text-[#405447] flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#1B6B3A]" aria-hidden="true" />
                <span>Preparing your answer…</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {errorMsg && (
          <div className="mx-4 sm:mx-5 mb-3 px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
            {errorMsg}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 sm:p-4 border-t border-[#E8EEE8] space-y-2"
        >
          <div className="flex gap-2">
            <label htmlFor="chat-message-input" className="sr-only">
              Ask your farming question in Telugu or English
            </label>
            <input
              id="chat-message-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in Telugu or English (e.g., రేపు గుంటూరులో వర్షం పడుతుందా?)"
              disabled={loading}
              maxLength={2000}
              className="flex-1 min-w-0 px-3.5 sm:px-4 py-2.5 rounded-lg border border-[#D2DCD2] bg-white text-sm text-[#14231A] placeholder:text-[#6E8074] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A] focus:border-[#1B6B3A] disabled:bg-[#F3F6F3]"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length === 0}
              aria-label="Send message"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] disabled:bg-[#9AB3A2] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#5A7062] px-1">
            <span>
              Language: {input.trim() ? (hasTelugu ? 'Telugu (తెలుగు)' : 'English') : 'Telugu or English'}
            </span>
            <span className="font-mono tabular-nums">{input.length}/2000</span>
          </div>
        </form>
      </section>
    </div>
  );
}
