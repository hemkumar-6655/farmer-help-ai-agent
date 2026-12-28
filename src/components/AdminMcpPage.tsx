import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Unplug,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { AdminAuthStatus, McpOverview, McpServerStatus, McpToolInfo } from '../types';

function formatTimestamp(iso?: string): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

function buildDefaultArgs(tool: McpToolInfo | undefined): string {
  if (!tool) return '{}';
  const props = tool.inputSchema?.properties;
  if (!props || typeof props !== 'object') return '{}';
  const sample: Record<string, string> = {};
  for (const key of Object.keys(props as Record<string, unknown>)) {
    if (key === 'location' || key === 'place') sample[key] = 'Narasaraopet';
    else if (key === 'crop') sample[key] = 'Chilli';
    else if (key === 'mandal') sample[key] = 'Narasaraopet';
    else if (key === 'market') sample[key] = 'Guntur';
    else sample[key] = '';
  }
  return JSON.stringify(sample, null, 2);
}

export function AdminMcpPage() {
  // Admin session token held strictly in React memory — never persisted to localStorage/sessionStorage
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [overview, setOverview] = useState<McpOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [busyServerId, setBusyServerId] = useState<string | null>(null);
  const [expandedServerId, setExpandedServerId] = useState<string>('builtin-farmer-helper');

  // Add remote server form state
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTransport, setNewTransport] = useState<'streamable_http' | 'sse'>('streamable_http');
  const [newAuthMode, setNewAuthMode] = useState<'none' | 'env' | 'runtime'>('none');
  const [newAuthEnvVar, setNewAuthEnvVar] = useState('');
  const [newAuthToken, setNewAuthToken] = useState('');
  const [addingServer, setAddingServer] = useState(false);

  // Live tool tester state
  const [testServerId, setTestServerId] = useState('');
  const [testToolName, setTestToolName] = useState('');
  const [testArgsJson, setTestArgsJson] = useState('{}');
  const [confirmDestructive, setConfirmDestructive] = useState(false);
  const [testingTool, setTestingTool] = useState(false);
  const [testResult, setTestResult] = useState<{
    isError: boolean;
    serverName: string;
    toolName: string;
    durationMs: number;
    data: unknown;
  } | null>(null);

  const authHeaders = useCallback(
    (token: string | null): HeadersInit => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      return headers;
    },
    []
  );

  const loadAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/auth/status');
      const data = (await res.json()) as AdminAuthStatus;
      setAuthStatus(data);
    } catch {
      setAuthError('Unable to check administrator sign-in status.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const fetchOverview = useCallback(
    async (token: string) => {
      setLoadingOverview(true);
      setActionError(null);
      try {
        const res = await fetch('/api/admin/mcp/overview', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setAdminToken(null);
          setOverview(null);
          setAuthError('Session expired. Please sign in again.');
          return;
        }
        const data = (await res.json()) as McpOverview & { error?: string };
        if (!res.ok) {
          setActionError(data.error || 'Failed to load MCP server status.');
          return;
        }
        setOverview(data);
        if (!testServerId && data.servers.length > 0) {
          const first = data.servers.find((s) => s.status === 'connected') || data.servers[0];
          setTestServerId(first.id);
          if (first.tools.length > 0) {
            setTestToolName(first.tools[0].name);
            setTestArgsJson(buildDefaultArgs(first.tools[0]));
          }
        }
      } catch {
        setActionError('Unable to reach server status endpoint.');
      } finally {
        setLoadingOverview(false);
      }
    },
    [testServerId]
  );

  useEffect(() => {
    if (adminToken) {
      void fetchOverview(adminToken);
    }
  }, [adminToken, fetchOverview]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const isSetup = Boolean(authStatus?.setupRequired);

    if (isSetup) {
      if (password.trim().length < 8) {
        setAuthError('Choose a password with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    } else if (!password.trim()) {
      setAuthError('Please enter the administrator password.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setAdminToken(data.token);
      setAuthStatus({ configured: true, setupRequired: false, envConfigured: Boolean(authStatus?.envConfigured) });
    } catch {
      setAuthError('Unable to reach authentication service.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    const token = adminToken;
    setAdminToken(null);
    setOverview(null);
    setTestResult(null);
    if (token) {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  const runServerAction = async (
    serverId: string,
    action: 'connect' | 'disconnect' | 'refresh' | 'remove',
    method: 'POST' | 'DELETE' = 'POST'
  ) => {
    if (!adminToken) return;
    setBusyServerId(serverId);
    setActionError(null);
    setActionNotice(null);
    try {
      const path =
        action === 'remove'
          ? `/api/admin/mcp/servers/${encodeURIComponent(serverId)}`
          : `/api/admin/mcp/servers/${encodeURIComponent(serverId)}/${action}`;
      const res = await fetch(path, {
        method,
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      const data = (await res.json()) as { overview?: McpOverview; server?: McpServerStatus; error?: string };
      if (!res.ok) {
        setActionError(data.error || `Failed to ${action} server.`);
        return;
      }
      if (data.overview) setOverview(data.overview);
      if (action === 'connect' && data.server?.status === 'error') {
        setActionError(data.server.lastError || 'Server connection failed.');
      } else {
        setActionNotice(
          action === 'remove'
            ? 'Remote server removed.'
            : action === 'refresh'
              ? 'Tool definitions refreshed.'
              : action === 'disconnect'
                ? 'Server disconnected.'
                : 'Server connected.'
        );
      }
    } catch {
      setActionError('Network error while managing server.');
    } finally {
      setBusyServerId(null);
    }
  };

  const handleAddServer = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setActionNotice(null);
    setAddingServer(true);
    try {
      const payload: Record<string, string> = {
        name: newName.trim(),
        url: newUrl.trim(),
        transport: newTransport,
      };
      if (newAuthMode === 'env' && newAuthEnvVar.trim()) {
        payload.authEnvVar = newAuthEnvVar.trim();
      } else if (newAuthMode === 'runtime' && newAuthToken.trim()) {
        payload.authToken = newAuthToken.trim();
      }

      const res = await fetch('/api/admin/mcp/servers', {
        method: 'POST',
        headers: authHeaders(adminToken),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      const data = (await res.json()) as { server?: McpServerStatus; overview?: McpOverview; error?: string };
      if (!res.ok) {
        setActionError(data.error || 'Could not add remote MCP server.');
        return;
      }
      if (data.overview) setOverview(data.overview);
      setNewName('');
      setNewUrl('');
      setNewAuthEnvVar('');
      setNewAuthToken('');
      setNewAuthMode('none');
      if (data.server?.status === 'connected') {
        setActionNotice(`Added and connected "${data.server.name}".`);
        setExpandedServerId(data.server.id);
      } else if (data.server) {
        setActionError(`Added "${data.server.name}", but connection failed: ${data.server.lastError || 'Unknown error.'}`);
      }
    } catch {
      setActionError('Unable to reach server management API.');
    } finally {
      setAddingServer(false);
    }
  };

  const handleLoadInTester = (server: McpServerStatus, tool: McpToolInfo) => {
    setTestServerId(server.id);
    setTestToolName(tool.name);
    setTestArgsJson(buildDefaultArgs(tool));
    setConfirmDestructive(false);
    setTestResult(null);
    document.getElementById('mcp-tool-tester')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleTestTool = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken || !testServerId || !testToolName) return;
    setActionError(null);
    setTestResult(null);

    let parsedArgs: Record<string, unknown>;
    try {
      const val = JSON.parse(testArgsJson.trim() || '{}') as unknown;
      if (!val || typeof val !== 'object' || Array.isArray(val)) {
        setActionError('Tool arguments must be a valid JSON object.');
        return;
      }
      parsedArgs = val as Record<string, unknown>;
    } catch {
      setActionError('Invalid JSON syntax in tool arguments.');
      return;
    }

    setTestingTool(true);
    try {
      const res = await fetch('/api/admin/mcp/test-tool', {
        method: 'POST',
        headers: authHeaders(adminToken),
        body: JSON.stringify({
          serverId: testServerId,
          toolName: testToolName,
          arguments: parsedArgs,
          confirmed: confirmDestructive,
        }),
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      const data = (await res.json()) as {
        result?: { isError: boolean; serverName: string; toolName: string; durationMs: number; data: unknown };
        overview?: McpOverview;
        error?: string;
      };
      if (!res.ok) {
        setActionError(data.error || 'Tool test failed.');
        return;
      }
      if (data.result) setTestResult(data.result);
      if (data.overview) setOverview(data.overview);
    } catch {
      setActionError('Network error while executing tool test.');
    } finally {
      setTestingTool(false);
    }
  };

  if (authLoading) {
    return (
      <div className="bg-white border border-[#DDE5DD] rounded-xl p-8 text-center text-sm text-[#54685B]">
        Checking administrator access...
      </div>
    );
  }

  if (!adminToken) {
    const isSetup = Boolean(authStatus?.setupRequired);
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="bg-white border border-[#DDE5DD] rounded-2xl p-6 lg:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#EAF3EC] text-[#1B6B3A]">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display font-bold text-lg text-[#14231A]">
                {isSetup ? 'Set Up Admin Access' : 'Admin Sign In'}
              </h2>
              <p className="text-xs text-[#54685B]">
                Protected MCP server &amp; tool management console
              </p>
            </div>
          </div>

          <p className="text-sm text-[#405447] leading-relaxed">
            {isSetup
              ? 'Create a strong administrator password (minimum 8 characters) to manage remote MCP connections, inspect discovered tools, and view real server logs. You can also configure MCP_ADMIN_PASSCODE in environment secrets.'
              : 'Enter your administrator password to manage MCP servers, test live tool execution, and review server logs. Your session stays in memory only.'}
          </p>

          {authError && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-password" className="block text-sm font-medium text-[#2A3F32] mb-1.5">
                {isSetup ? 'New Administrator Password' : 'Administrator Password'}
              </label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder={isSetup ? 'At least 8 characters' : 'Enter password'}
                className="w-full rounded-lg border border-[#C8D4C9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              />
            </div>

            {isSetup && (
              <div>
                <label htmlFor="admin-password-confirm" className="block text-sm font-medium text-[#2A3F32] mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="admin-password-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Repeat password"
                  className="w-full rounded-lg border border-[#C8D4C9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-medium transition-colors"
            >
              {authSubmitting ? 'Verifying...' : isSetup ? 'Create Password & Open Console' : 'Sign In'}
            </button>
          </form>

          <div className="pt-2 border-t border-[#E8EEE8] text-xs text-[#54685B] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Public farmer pages never expose internal MCP endpoints, tool names, or server credentials.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const selectedServer = overview?.servers.find((s) => s.id === testServerId);
  const selectedTool = selectedServer?.tools.find((t) => t.name === testToolName);
  const needsDestructiveConfirm = Boolean(selectedServer && !selectedServer.builtin && selectedTool?.destructive);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-2xl text-[#14231A]">MCP Server Management</h2>
          <p className="text-sm text-[#54685B] mt-1">
            Official MCP SDK client console — Streamable HTTP &amp; SSE connections, dynamic tool discovery, and live logs.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => adminToken && fetchOverview(adminToken)}
            disabled={loadingOverview}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#C8D4C9] bg-white hover:bg-[#F3F6F3] text-sm font-medium text-[#2A3F32] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loadingOverview ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#DDE5DD] bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-sm font-medium text-[#405447]"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Notices & Errors */}
      {actionError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 flex items-center gap-2.5">
          <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}
      {actionNotice && (
        <div className="rounded-xl bg-[#EAF3EC] border border-[#B8D8C0] px-4 py-3 text-sm text-[#14532D] flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-[#54685B]">Connected Servers</div>
          <div className="font-display font-bold text-2xl text-[#14231A] mt-1">
            {overview?.totalConnected ?? 0} / {overview?.servers.length ?? 0}
          </div>
        </div>
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-[#54685B]">Discovered Tools</div>
          <div className="font-display font-bold text-2xl text-[#14231A] mt-1">
            {overview?.totalTools ?? 0}
          </div>
        </div>
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-[#54685B]">Recorded Events</div>
          <div className="font-display font-bold text-2xl text-[#14231A] mt-1">
            {overview?.logs.length ?? 0}
          </div>
        </div>
      </div>

      {/* Connected Servers */}
      <section className="bg-white border border-[#DDE5DD] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8EEE8] flex items-center gap-2">
          <Server className="w-4 h-4 text-[#1B6B3A]" aria-hidden="true" />
          <h3 className="font-display font-semibold text-base text-[#14231A]">Configured MCP Servers</h3>
        </div>
        <div className="divide-y divide-[#E8EEE8]">
          {(overview?.servers ?? []).map((srv) => {
            const isExpanded = expandedServerId === srv.id;
            const isBusy = busyServerId === srv.id;
            return (
              <div key={srv.id} className="p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-semibold text-[#14231A]">{srv.name}</span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          srv.status === 'connected'
                            ? 'bg-[#EAF3EC] text-[#14532D]'
                            : srv.status === 'error'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {srv.status === 'connected'
                          ? 'Connected'
                          : srv.status === 'error'
                            ? 'Error'
                            : 'Disconnected'}
                      </span>
                      <span className="text-xs text-[#54685B] bg-[#F3F6F3] px-2 py-0.5 rounded">
                        {srv.transport === 'sse' ? 'SSE' : 'Streamable HTTP'}
                      </span>
                      {srv.authMode !== 'none' && (
                        <span className="inline-flex items-center gap-1 text-xs text-[#2A3F32] bg-[#F3F6F3] px-2 py-0.5 rounded">
                          <KeyRound className="w-3 h-3" aria-hidden="true" />
                          {srv.authMode === 'env' ? `Env: ${srv.authEnvVar}` : 'Runtime token (hidden)'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#54685B] font-mono break-all">{srv.url}</div>
                    <div className="text-xs text-[#6B7E71]">
                      {srv.toolCount} tool(s) discovered · Last synced: {formatTimestamp(srv.lastSyncedAt)}
                    </div>
                    {srv.lastError && (
                      <div className="text-xs text-red-700 mt-1">{srv.lastError}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {srv.status === 'connected' ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runServerAction(srv.id, 'refresh')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C8D4C9] text-xs font-medium text-[#2A3F32] hover:bg-[#F3F6F3] disabled:opacity-50"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          Refresh Tools
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runServerAction(srv.id, 'disconnect')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDE5DD] text-xs font-medium text-[#405447] hover:bg-[#F3F6F3] disabled:opacity-50"
                        >
                          <Unplug className="w-3.5 h-3.5" aria-hidden="true" />
                          Disconnect
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runServerAction(srv.id, 'connect')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] text-xs font-medium text-white disabled:opacity-50"
                      >
                        Connect
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedServerId(isExpanded ? '' : srv.id)}
                      className="px-3 py-1.5 rounded-lg border border-[#DDE5DD] text-xs font-medium text-[#2A3F32] hover:bg-[#F3F6F3]"
                    >
                      {isExpanded ? 'Hide Tools' : `View Tools (${srv.toolCount})`}
                    </button>

                    {!srv.builtin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runServerAction(srv.id, 'remove', 'DELETE')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="bg-[#F7F9F7] border border-[#E2E8E2] rounded-xl p-4 space-y-2.5">
                    {srv.tools.length === 0 ? (
                      <div className="text-xs text-[#54685B]">No tools discovered yet for this server.</div>
                    ) : (
                      srv.tools.map((tool) => (
                        <div
                          key={tool.qualifiedName}
                          className="bg-white border border-[#E2E8E2] rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <code className="text-xs font-semibold text-[#14532D] bg-[#EAF3EC] px-2 py-0.5 rounded">
                                {tool.name}
                              </code>
                              {tool.destructive && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                  Write / Confirmation Required
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#405447] leading-relaxed">{tool.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleLoadInTester(srv, tool)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C8D4C9] bg-white hover:bg-[#EAF3EC] text-xs font-medium text-[#1B6B3A] shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                            Load in Tester
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Add Remote MCP Server & Live Tool Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#DDE5DD] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#1B6B3A]" aria-hidden="true" />
            <h3 className="font-display font-semibold text-base text-[#14231A]">Add Remote MCP Server</h3>
          </div>
          <p className="text-xs text-[#54685B] leading-relaxed">
            Remote servers must use public <strong>HTTPS</strong> endpoints. Private networks, loopback addresses, and cloud metadata endpoints are blocked automatically.
          </p>

          <form onSubmit={handleAddServer} className="space-y-3.5">
            <div>
              <label htmlFor="mcp-srv-name" className="block text-xs font-medium text-[#2A3F32] mb-1">
                Display Name
              </label>
              <input
                id="mcp-srv-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., External Agri Data MCP"
                className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              />
            </div>
            <div>
              <label htmlFor="mcp-srv-url" className="block text-xs font-medium text-[#2A3F32] mb-1">
                HTTPS Endpoint URL
              </label>
              <input
                id="mcp-srv-url"
                type="url"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://example.com/mcp"
                className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="mcp-srv-transport" className="block text-xs font-medium text-[#2A3F32] mb-1">
                  Transport
                </label>
                <select
                  id="mcp-srv-transport"
                  value={newTransport}
                  onChange={(e) => setNewTransport(e.target.value as 'streamable_http' | 'sse')}
                  className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                >
                  <option value="streamable_http">Streamable HTTP</option>
                  <option value="sse">SSE (Legacy)</option>
                </select>
              </div>
              <div>
                <label htmlFor="mcp-srv-authmode" className="block text-xs font-medium text-[#2A3F32] mb-1">
                  Authentication
                </label>
                <select
                  id="mcp-srv-authmode"
                  value={newAuthMode}
                  onChange={(e) => setNewAuthMode(e.target.value as 'none' | 'env' | 'runtime')}
                  className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                >
                  <option value="none">None</option>
                  <option value="env">Server Env Var Name</option>
                  <option value="runtime">Bearer Token (Memory Only)</option>
                </select>
              </div>
            </div>

            {newAuthMode === 'env' && (
              <div>
                <label htmlFor="mcp-srv-env" className="block text-xs font-medium text-[#2A3F32] mb-1">
                  Environment Variable Name
                </label>
                <input
                  id="mcp-srv-env"
                  type="text"
                  value={newAuthEnvVar}
                  onChange={(e) => setNewAuthEnvVar(e.target.value.toUpperCase())}
                  placeholder="MY_REMOTE_MCP_TOKEN"
                  className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                />
              </div>
            )}

            {newAuthMode === 'runtime' && (
              <div>
                <label htmlFor="mcp-srv-token" className="block text-xs font-medium text-[#2A3F32] mb-1">
                  Bearer Token
                </label>
                <input
                  id="mcp-srv-token"
                  type="password"
                  value={newAuthToken}
                  onChange={(e) => setNewAuthToken(e.target.value)}
                  placeholder="Held in server memory only"
                  className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                />
                <p className="text-[11px] text-[#6B7E71] mt-1">
                  Never saved to disk and never echoed back to the browser. Cleared on server restart.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={addingServer}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {addingServer ? 'Connecting...' : 'Add & Connect Server'}
            </button>
          </form>
        </section>

        <section id="mcp-tool-tester" className="bg-white border border-[#DDE5DD] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Play className="w-4 h-4 text-[#1B6B3A]" aria-hidden="true" />
            <h3 className="font-display font-semibold text-base text-[#14231A]">Live Tool Tester</h3>
          </div>
          <form onSubmit={handleTestTool} className="space-y-3.5">
            <div>
              <label htmlFor="test-server" className="block text-xs font-medium text-[#2A3F32] mb-1">
                Server
              </label>
              <select
                id="test-server"
                value={testServerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTestServerId(id);
                  const srv = overview?.servers.find((s) => s.id === id);
                  const firstTool = srv?.tools[0];
                  setTestToolName(firstTool?.name ?? '');
                  setTestArgsJson(buildDefaultArgs(firstTool));
                  setConfirmDestructive(false);
                }}
                className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              >
                {(overview?.servers ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="test-tool" className="block text-xs font-medium text-[#2A3F32] mb-1">
                Tool
              </label>
              <select
                id="test-tool"
                value={testToolName}
                onChange={(e) => {
                  const name = e.target.value;
                  setTestToolName(name);
                  const t = selectedServer?.tools.find((item) => item.name === name);
                  setTestArgsJson(buildDefaultArgs(t));
                  setConfirmDestructive(false);
                }}
                className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              >
                {(selectedServer?.tools ?? []).length === 0 && <option value="">No tools discovered</option>}
                {(selectedServer?.tools ?? []).map((t) => (
                  <option key={t.qualifiedName} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="test-args" className="block text-xs font-medium text-[#2A3F32] mb-1">
                JSON Arguments
              </label>
              <textarea
                id="test-args"
                rows={4}
                value={testArgsJson}
                onChange={(e) => setTestArgsJson(e.target.value)}
                className="w-full rounded-lg border border-[#C8D4C9] px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              />
            </div>

            {needsDestructiveConfirm && (
              <label className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                <input
                  type="checkbox"
                  checked={confirmDestructive}
                  onChange={(e) => setConfirmDestructive(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm I want to execute this potentially destructive or external write tool.
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={testingTool || !testToolName}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1B6B3A] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-medium"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              {testingTool ? 'Executing...' : 'Run Tool'}
            </button>
          </form>

          {testResult && (
            <div className="rounded-xl border border-[#DDE5DD] bg-[#F7F9F7] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className={testResult.isError ? 'text-red-700 font-semibold' : 'text-[#14532D] font-semibold'}>
                  {testResult.isError ? 'Tool Error' : 'Execution Succeeded'} · {testResult.toolName}
                </span>
                <span className="text-[#54685B]">{testResult.durationMs} ms</span>
              </div>
              <pre className="text-[11px] leading-relaxed font-mono text-[#14231A] overflow-x-auto max-h-60 whitespace-pre-wrap break-words">
                {JSON.stringify(testResult.data, null, 2)}
              </pre>
            </div>
          )}
        </section>
      </div>

      {/* Genuine Server-Side Execution Logs */}
      <section className="bg-white border border-[#DDE5DD] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8EEE8] flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-[#14231A]">Execution &amp; Connection Logs</h3>
          <span className="text-xs text-[#54685B]">Live server ring buffer (secrets redacted)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F9F7] text-[#54685B] border-b border-[#E8EEE8]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Time</th>
                <th className="py-2.5 px-4 font-medium">Server</th>
                <th className="py-2.5 px-4 font-medium">Action</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEE8]">
              {(overview?.logs ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-center text-[#54685B]">
                    No MCP events recorded yet.
                  </td>
                </tr>
              ) : (
                (overview?.logs ?? []).map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#54685B]">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-medium text-[#14231A]">
                      {log.serverName}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#405447]">
                      {log.action}
                      {log.toolName ? ` (${log.toolName})` : ''}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          log.status === 'ok'
                            ? 'bg-[#EAF3EC] text-[#14532D]'
                            : log.status === 'blocked'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-[#405447]">
                      {log.summary}
                      {log.durationMs !== undefined ? ` (${log.durationMs} ms)` : ''}
                      {log.error ? <span className="block text-red-700 mt-0.5">{log.error}</span> : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
