import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  ShieldAlert,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { ChatMessage, ToolTraceEntry } from '../types';
import { formatTimeShort, getOrCreateSessionId } from '../utils/session';

const QUICK_PROMPTS = [
  {
    label: 'Telugu Weather + Chilli Irrigation',
    text: 'రేపు నరసరావుపేటలో వర్షం పడుతుందా? నా మిర్చి పంటకు నీళ్లు పెట్టాలా?',
  },
  {
    label: 'Paddy Soil & Irrigation',
    text: 'What are the soil and water requirements for Paddy?',
  },
  {
    label: 'Sample Market Price',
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
  const [selectedTrace, setSelectedTrace] = useState<ToolTraceEntry[] | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>({});
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const autoSentRef = useRef(false);

  // Load session history from persistent backend
  useEffect(() => {
    let active = true;
    fetch(`/api/sessions/${encodeURIComponent(sessionId)}`)
      .then((res) => (res.ok ? res.json() : { messages: [] }))
      .then((data: { messages?: ChatMessage[] }) => {
        if (!active) return;
        const loaded = Array.isArray(data.messages) ? data.messages : [];
        setMessages(loaded);
        const lastWithTrace = [...loaded].reverse().find((m) => m.trace && m.trace.length > 0);
        if (lastWithTrace?.trace) {
          setSelectedTrace(lastWithTrace.trace);
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Could not load saved conversation history.');
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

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

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, sessionId }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed with HTTP ${res.status}`);
      }

      if (Array.isArray(data.messages)) {
        setMessages(data.messages);
      } else if (data.message) {
        setMessages((prev) => [...prev.filter((m) => m.id !== optimisticUser.id), optimisticUser, data.message]);
      }

      if (data.message?.trace) {
        setSelectedTrace(data.message.trace);
        setExpandedSteps({});
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to reach the Farmer Helper backend. Please try again.'
      );
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && !loadingHistory && !autoSentRef.current) {
      autoSentRef.current = true;
      onConsumeInitialPrompt?.();
      void sendMessage(initialPrompt);
    }
  }, [initialPrompt, loadingHistory]);

  const handleClear = async () => {
    setErrorMsg(null);
    try {
      await fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      setMessages([]);
      setSelectedTrace(null);
      setExpandedSteps({});
    } catch {
      setErrorMsg('Failed to clear conversation history.');
    }
  };

  const toggleStep = (stepNum: number) => {
    setExpandedSteps((prev) => ({ ...prev, [stepNum]: !prev[stepNum] }));
  };

  const hasTelugu = /[\u0C00-\u0C7F]/.test(input);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
      {/* Main Chat Column */}
      <section
        aria-label="Conversation workspace"
        className="bg-white border border-[#DDE5DD] rounded-xl flex flex-col min-h-[580px] max-h-[calc(100vh-180px)]"
      >
        <div className="px-5 py-3.5 border-b border-[#E8EEE8] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-[#14231A] text-base">
              Telugu &amp; English Farming Chat
            </h2>
            <p className="text-xs text-[#54685B]">
              Autonomous tool selection via MCP · Independent safety guardrails active
            </p>
          </div>
          <button
            type="button"
            onClick={handleClear}
            disabled={messages.length === 0 || loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDE5DD] text-xs font-medium text-[#405447] hover:bg-[#F3F6F3] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear chat</span>
          </button>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {loadingHistory ? (
            <div className="flex items-center justify-center h-40 text-sm text-[#54685B] gap-2">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Loading session history…</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-8 max-w-xl mx-auto text-center space-y-5">
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#14231A]">
                  Ask a farming question in Telugu or English
                </h3>
                <p className="text-sm text-[#54685B]">
                  The assistant automatically discovers and executes MCP tools for live weather,
                  crop guides, sample market prices, and officer lookups.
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
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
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
                        <span>Safety Guardrail Enforced</span>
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
                      className={`flex items-center justify-between gap-3 text-[11px] pt-1 ${
                        isUser ? 'text-white/75' : 'text-[#5A7062]'
                      }`}
                    >
                      <span className="font-mono tabular-nums">
                        {msg.language === 'te' ? 'TE' : 'EN'} · {formatTimeShort(msg.timestamp)}
                      </span>
                      {!isUser && msg.trace && msg.trace.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedTrace(msg.trace ?? null)}
                          className="font-medium underline hover:text-[#1B6B3A] whitespace-nowrap"
                        >
                          View {msg.trace.length} step(s)
                        </button>
                      )}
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
                <span>Running guardrails, MCP tools, and Gemini reasoning…</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {errorMsg && (
          <div className="mx-5 mb-3 px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
            {errorMsg}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-4 border-t border-[#E8EEE8] space-y-2"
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
              className="flex-1 px-4 py-2.5 rounded-lg border border-[#D2DCD2] bg-white text-sm text-[#14231A] placeholder:text-[#6E8074] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A] focus:border-[#1B6B3A] disabled:bg-[#F3F6F3]"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length === 0}
              aria-label="Send message"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] disabled:bg-[#9AB3A2] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#5A7062] px-1">
            <span>
              Auto-detected: {input.trim() ? (hasTelugu ? 'Telugu (తెలుగు)' : 'English') : 'Telugu or English'}
            </span>
            <span className="font-mono tabular-nums">{input.length}/2000</span>
          </div>
        </form>
      </section>

      {/* Real-Time Agent Activity / MCP Tool Trace */}
      <aside
        aria-label="Agent tool execution trace"
        className="bg-white border border-[#DDE5DD] rounded-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#E8EEE8] flex items-center gap-2">
          <Wrench className="w-4 h-4 text-[#1B6B3A]" aria-hidden="true" />
          <h3 className="font-display font-semibold text-sm text-[#14231A]">
            Agent Tool Activity
          </h3>
        </div>

        <div className="p-4 space-y-3 max-h-[540px] overflow-y-auto">
          {!selectedTrace || selectedTrace.length === 0 ? (
            <p className="text-xs text-[#54685B] leading-relaxed py-6 text-center">
              Send a message to inspect the actual MCP tool discovery, inputs, outputs, execution
              timestamps, and guardrail checks from the backend.
            </p>
          ) : (
            selectedTrace.map((entry) => {
              const isExpanded = Boolean(expandedSteps[entry.step]);
              const hasPayload = Boolean(entry.arguments || entry.result);
              return (
                <div
                  key={`${entry.step}-${entry.phase}`}
                  className="rounded-lg border border-[#E2E8E2] bg-[#F9FBF9] p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {entry.status === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" aria-hidden="true" />
                      ) : entry.status === 'blocked' ? (
                        <ShieldAlert className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#14231A] truncate">
                          {entry.step}. {entry.tool_name || entry.phase.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#5A7062]">
                          {entry.status.toUpperCase()} · {formatTimeShort(entry.timestamp)}
                          {entry.duration_ms !== undefined ? ` · ${entry.duration_ms}ms` : ''}
                        </div>
                      </div>
                    </div>

                    {hasPayload && (
                      <button
                        type="button"
                        onClick={() => toggleStep(entry.step)}
                        aria-expanded={isExpanded}
                        aria-label={`Toggle details for step ${entry.step}`}
                        className="p-1 text-[#54685B] hover:text-[#14231A]"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-[#344A3C] leading-relaxed pl-6">{entry.summary}</p>

                  {isExpanded && hasPayload && (
                    <div className="pt-2 pl-6 space-y-2">
                      {entry.arguments && (
                        <div>
                          <div className="text-[10px] font-semibold text-[#54685B] mb-1">
                            Input arguments
                          </div>
                          <pre className="text-[11px] font-mono bg-white border border-[#E2E8E2] rounded p-2 overflow-x-auto text-[#1F3327]">
                            {JSON.stringify(entry.arguments, null, 2)}
                          </pre>
                        </div>
                      )}
                      {entry.result !== undefined && (
                        <div>
                          <div className="text-[10px] font-semibold text-[#54685B] mb-1">
                            Tool output
                          </div>
                          <pre className="text-[11px] font-mono bg-white border border-[#E2E8E2] rounded p-2 overflow-x-auto max-h-48 text-[#1F3327]">
                            {JSON.stringify(entry.result, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
