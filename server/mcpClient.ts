import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  isPotentiallyDestructiveTool,
  isValidEnvVarName,
  redactSecrets,
  validateRemoteMcpUrl,
} from './security.ts';

export type McpTransportType = 'streamable_http' | 'sse';

export interface McpServerConfig {
  id: string;
  name: string;
  url: string;
  transport: McpTransportType;
  builtin?: boolean;
  authEnvVar?: string;
  enabled: boolean;
}

export interface DiscoveredMcpTool {
  serverId: string;
  serverName: string;
  name: string; // original tool name on that MCP server
  qualifiedName: string; // Gemini-safe tool name (builtin stays exact; remote gets prefix)
  description: string;
  inputSchema: Record<string, unknown>;
  destructive: boolean;
}

export interface McpServerStatusView {
  id: string;
  name: string;
  url: string;
  transport: McpTransportType;
  builtin: boolean;
  authConfigured: boolean;
  authMode: 'none' | 'env' | 'runtime';
  authEnvVar?: string;
  status: 'connected' | 'disconnected' | 'error';
  lastError?: string;
  toolCount: number;
  tools: Array<{
    name: string;
    qualifiedName: string;
    description: string;
    inputSchema: Record<string, unknown>;
    destructive: boolean;
  }>;
  lastSyncedAt?: string;
}

export interface McpExecutionLog {
  id: string;
  timestamp: string;
  serverId: string;
  serverName: string;
  action: 'connect' | 'disconnect' | 'discover' | 'tool_call' | 'error';
  toolName?: string;
  status: 'ok' | 'error' | 'blocked';
  durationMs?: number;
  summary: string;
  error?: string;
}

interface ManagedConnection {
  config: McpServerConfig;
  client: Client | null;
  transport: StreamableHTTPClientTransport | SSEClientTransport | null;
  status: 'connected' | 'disconnected' | 'error';
  lastError?: string;
  tools: DiscoveredMcpTool[];
  toolsExpiresAt: number;
  lastSyncedAt?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SERVERS_FILE = path.resolve(DATA_DIR, 'mcp_servers.json');
const TOOLS_CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_LOGS = 80;
export const BUILTIN_SERVER_ID = 'builtin-farmer-helper';

function sanitizeToolSegment(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').slice(0, 24);
}

class McpClientManager {
  private connections = new Map<string, ManagedConnection>();
  // Runtime-only bearer tokens pasted by admin (never written to disk or returned to UI)
  private runtimeTokens = new Map<string, string>();
  private logs: McpExecutionLog[] = [];
  private builtinUrl = 'http://127.0.0.1:3000/mcp';

  init(builtinUrl: string) {
    this.builtinUrl = builtinUrl;

    // 1. Built-in co-hosted Streamable HTTP MCP server
    this.registerInMemory({
      id: BUILTIN_SERVER_ID,
      name: 'Farmer Helper Core (Built-in)',
      url: builtinUrl,
      transport: 'streamable_http',
      builtin: true,
      enabled: true,
    });

    // 2. Optional env-configured remote HTTPS MCP servers
    const envRaw = process.env.MCP_REMOTE_SERVERS_JSON?.trim();
    if (envRaw) {
      try {
        const parsed = JSON.parse(envRaw) as Array<Partial<McpServerConfig>>;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (!item.name || !item.url) continue;
            const id = item.id || `env-${sanitizeToolSegment(item.name)}`;
            this.registerInMemory({
              id,
              name: String(item.name),
              url: String(item.url),
              transport: item.transport === 'sse' ? 'sse' : 'streamable_http',
              authEnvVar: item.authEnvVar && isValidEnvVarName(item.authEnvVar) ? item.authEnvVar : undefined,
              enabled: item.enabled !== false,
            });
          }
        }
      } catch {
        this.pushLog({
          serverId: 'env',
          serverName: 'Environment Config',
          action: 'error',
          status: 'error',
          summary: 'Failed to parse MCP_REMOTE_SERVERS_JSON environment variable.',
        });
      }
    }

    // 3. Admin-persisted non-secret remote server configs
    const saved = this.loadPersistedServers();
    for (const cfg of saved) {
      if (!this.connections.has(cfg.id)) {
        this.registerInMemory(cfg);
      }
    }
  }

  private loadPersistedServers(): McpServerConfig[] {
    try {
      if (!fs.existsSync(SERVERS_FILE)) return [];
      const raw = fs.readFileSync(SERVERS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as McpServerConfig[];
      return Array.isArray(parsed)
        ? parsed.filter((s) => s && s.id && s.name && s.url && !s.builtin)
        : [];
    } catch {
      return [];
    }
  }

  private persistRemoteServers(): void {
    const remotes = Array.from(this.connections.values())
      .map((c) => c.config)
      .filter((cfg) => !cfg.builtin && !cfg.id.startsWith('env-'));
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${SERVERS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(remotes, null, 2), 'utf-8');
    fs.renameSync(tmp, SERVERS_FILE);
  }

  private registerInMemory(config: McpServerConfig) {
    this.connections.set(config.id, {
      config,
      client: null,
      transport: null,
      status: 'disconnected',
      tools: [],
      toolsExpiresAt: 0,
    });
  }

  private pushLog(entry: Omit<McpExecutionLog, 'id' | 'timestamp'>) {
    this.logs.unshift({
      id: `log-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
      summary: redactSecrets(entry.summary),
      error: entry.error ? redactSecrets(entry.error) : undefined,
    });
    if (this.logs.length > MAX_LOGS) {
      this.logs.length = MAX_LOGS;
    }
  }

  private resolveBearerToken(config: McpServerConfig): string | undefined {
    const runtime = this.runtimeTokens.get(config.id);
    if (runtime) return runtime;
    if (config.authEnvVar && isValidEnvVarName(config.authEnvVar)) {
      const fromEnv = process.env[config.authEnvVar]?.trim();
      if (fromEnv) return fromEnv;
    }
    return undefined;
  }

  async connectServer(serverId: string): Promise<McpServerStatusView> {
    const conn = this.connections.get(serverId);
    if (!conn) throw new Error(`MCP server "${serverId}" not found.`);

    const start = Date.now();

    // Enforce SSRF checks for all non-builtin remote servers before every connect
    if (!conn.config.builtin) {
      const urlCheck = await validateRemoteMcpUrl(conn.config.url);
      if (!urlCheck.valid) {
        conn.status = 'error';
        conn.lastError = urlCheck.error;
        this.pushLog({
          serverId,
          serverName: conn.config.name,
          action: 'connect',
          status: 'blocked',
          durationMs: Date.now() - start,
          summary: `Blocked unsafe endpoint URL: ${urlCheck.error}`,
        });
        return this.toStatusView(conn);
      }
    }

    await this.closeTransportOnly(conn);

    const token = this.resolveBearerToken(conn.config);
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const endpoint = new URL(conn.config.url);
    const client = new Client({
      name: 'farmer-helper-agent',
      version: '1.0.0',
    });

    const transport =
      conn.config.transport === 'sse'
        ? new SSEClientTransport(endpoint, {
            requestInit: { headers },
          })
        : new StreamableHTTPClientTransport(endpoint, {
            requestInit: { headers },
          });

    try {
      await Promise.race([
        client.connect(transport),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('MCP connection timed out after 12 seconds.')), REQUEST_TIMEOUT_MS)
        ),
      ]);

      conn.client = client;
      conn.transport = transport;
      conn.status = 'connected';
      conn.lastError = undefined;
      conn.toolsExpiresAt = 0;

      this.pushLog({
        serverId,
        serverName: conn.config.name,
        action: 'connect',
        status: 'ok',
        durationMs: Date.now() - start,
        summary: `Connected via ${conn.config.transport === 'sse' ? 'SSE' : 'Streamable HTTP'}.`,
      });

      await this.discoverServerTools(serverId, true);
    } catch (err) {
      const msg = redactSecrets(err instanceof Error ? err.message : 'Failed to connect to MCP server.');
      conn.client = null;
      conn.transport = null;
      conn.status = 'error';
      conn.lastError = msg;
      this.pushLog({
        serverId,
        serverName: conn.config.name,
        action: 'connect',
        status: 'error',
        durationMs: Date.now() - start,
        summary: 'Connection failed.',
        error: msg,
      });
    }

    return this.toStatusView(conn);
  }

  private async closeTransportOnly(conn: ManagedConnection) {
    try {
      await conn.client?.close();
    } catch {
      // Ignore close errors
    }
    try {
      await conn.transport?.close();
    } catch {
      // Ignore close errors
    }
    conn.client = null;
    conn.transport = null;
  }

  async disconnectServer(serverId: string): Promise<McpServerStatusView> {
    const conn = this.connections.get(serverId);
    if (!conn) throw new Error(`MCP server "${serverId}" not found.`);
    await this.closeTransportOnly(conn);
    conn.status = 'disconnected';
    conn.tools = [];
    conn.toolsExpiresAt = 0;
    this.pushLog({
      serverId,
      serverName: conn.config.name,
      action: 'disconnect',
      status: 'ok',
      summary: 'Disconnected cleanly.',
    });
    return this.toStatusView(conn);
  }

  async discoverServerTools(serverId: string, forceRefresh = false): Promise<DiscoveredMcpTool[]> {
    const conn = this.connections.get(serverId);
    if (!conn) throw new Error(`MCP server "${serverId}" not found.`);

    if (!forceRefresh && conn.status === 'connected' && conn.toolsExpiresAt > Date.now() && conn.tools.length > 0) {
      return conn.tools;
    }

    if (!conn.client || conn.status !== 'connected') {
      return [];
    }

    const start = Date.now();
    try {
      const response = (await Promise.race([
        conn.client.listTools(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('MCP tools/list timed out.')), REQUEST_TIMEOUT_MS)
        ),
      ])) as { tools?: Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }> };

      const rawTools = response.tools ?? [];
      const prefix = conn.config.builtin ? '' : `${sanitizeToolSegment(conn.config.id)}__`;

      conn.tools = rawTools.map((tool) => ({
        serverId: conn.config.id,
        serverName: conn.config.name,
        name: tool.name,
        qualifiedName: `${prefix}${tool.name}`,
        description: tool.description || `Tool "${tool.name}" from ${conn.config.name}`,
        inputSchema:
          tool.inputSchema && typeof tool.inputSchema === 'object'
            ? tool.inputSchema
            : { type: 'object', properties: {} },
        destructive: conn.config.builtin ? false : isPotentiallyDestructiveTool(tool.name, tool.description),
      }));

      conn.toolsExpiresAt = Date.now() + TOOLS_CACHE_TTL_MS;
      conn.lastSyncedAt = new Date().toISOString();
      conn.lastError = undefined;

      this.pushLog({
        serverId,
        serverName: conn.config.name,
        action: 'discover',
        status: 'ok',
        durationMs: Date.now() - start,
        summary: `Discovered ${conn.tools.length} tool(s): ${conn.tools.map((t) => t.name).join(', ') || 'none'}.`,
      });

      return conn.tools;
    } catch (err) {
      const msg = redactSecrets(err instanceof Error ? err.message : 'Tool discovery failed.');
      conn.lastError = msg;
      conn.status = 'error';
      await this.closeTransportOnly(conn);
      this.pushLog({
        serverId,
        serverName: conn.config.name,
        action: 'discover',
        status: 'error',
        durationMs: Date.now() - start,
        summary: 'Tool discovery failed.',
        error: msg,
      });
      return [];
    }
  }

  async connectAllEnabled(): Promise<void> {
    const ids = Array.from(this.connections.values())
      .filter((c) => c.config.enabled)
      .map((c) => c.config.id);
    await Promise.allSettled(ids.map((id) => this.connectServer(id)));
  }

  async getAllTools(): Promise<DiscoveredMcpTool[]> {
    // Reconnect built-in automatically if it wasn't connected yet
    const builtin = this.connections.get(BUILTIN_SERVER_ID);
    if (builtin && builtin.status !== 'connected') {
      await this.connectServer(BUILTIN_SERVER_ID);
    }

    const activeConns = Array.from(this.connections.values()).filter((c) => c.status === 'connected');
    const nested = await Promise.all(
      activeConns.map((c) => this.discoverServerTools(c.config.id, false))
    );
    return nested.flat();
  }

  async callToolByQualifiedName(
    qualifiedName: string,
    args: Record<string, unknown>,
    options: { allowDestructive?: boolean } = {}
  ): Promise<{ isError: boolean; data: unknown; serverName: string; toolName: string; durationMs: number }> {
    const tools = await this.getAllTools();
    const target = tools.find((t) => t.qualifiedName === qualifiedName || t.name === qualifiedName);
    if (!target) {
      return {
        isError: true,
        data: { error: `Tool "${qualifiedName}" is unavailable or disconnected.` },
        serverName: 'unknown',
        toolName: qualifiedName,
        durationMs: 0,
      };
    }

    if (target.destructive && !options.allowDestructive) {
      this.pushLog({
        serverId: target.serverId,
        serverName: target.serverName,
        action: 'tool_call',
        toolName: target.name,
        status: 'blocked',
        summary: 'Blocked potentially destructive or external write action pending confirmation.',
      });
      return {
        isError: true,
        data: {
          error: `Tool "${target.name}" requires explicit administrator confirmation before executing write or destructive actions.`,
        },
        serverName: target.serverName,
        toolName: target.name,
        durationMs: 0,
      };
    }

    return this.executeOnServer(target.serverId, target.name, args);
  }

  async executeOnServer(
    serverId: string,
    toolName: string,
    args: Record<string, unknown>
  ): Promise<{ isError: boolean; data: unknown; serverName: string; toolName: string; durationMs: number }> {
    const conn = this.connections.get(serverId);
    if (!conn) {
      return {
        isError: true,
        data: { error: `Server "${serverId}" not found.` },
        serverName: serverId,
        toolName,
        durationMs: 0,
      };
    }
    if (!conn.client || conn.status !== 'connected') {
      return {
        isError: true,
        data: { error: `Server "${conn.config.name}" is not connected.` },
        serverName: conn.config.name,
        toolName,
        durationMs: 0,
      };
    }

    const start = Date.now();
    try {
      const result = (await Promise.race([
        conn.client.callTool({
          name: toolName,
          arguments: args,
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('MCP tools/call timed out after 12 seconds.')), REQUEST_TIMEOUT_MS)
        ),
      ])) as {
        isError?: boolean;
        structuredContent?: unknown;
        content?: Array<{ type: string; text?: string }>;
      };

      const durationMs = Date.now() - start;
      let parsedData: unknown;
      if (result.structuredContent !== undefined) {
        parsedData = result.structuredContent;
      } else {
        const textBlock = result.content?.find((c) => c.type === 'text')?.text;
        if (textBlock) {
          try {
            parsedData = JSON.parse(textBlock);
          } catch {
            parsedData = { text: textBlock };
          }
        } else {
          parsedData = result;
        }
      }

      const isErr = Boolean(result.isError);
      this.pushLog({
        serverId,
        serverName: conn.config.name,
        action: 'tool_call',
        toolName,
        status: isErr ? 'error' : 'ok',
        durationMs,
        summary: isErr ? `Tool returned an error response.` : `Executed ${toolName} successfully.`,
      });

      return {
        isError: isErr,
        data: parsedData,
        serverName: conn.config.name,
        toolName,
        durationMs,
      };
    } catch (err) {
      const durationMs = Date.now() - start;
      const msg = redactSecrets(err instanceof Error ? err.message : 'MCP tool execution failed.');
      this.pushLog({
        serverId,
        serverName: conn.config.name,
        action: 'tool_call',
        toolName,
        status: 'error',
        durationMs,
        summary: `Execution failed for ${toolName}.`,
        error: msg,
      });
      return {
        isError: true,
        data: { error: msg },
        serverName: conn.config.name,
        toolName,
        durationMs,
      };
    }
  }

  async addRemoteServer(input: {
    name: string;
    url: string;
    transport: McpTransportType;
    authToken?: string;
    authEnvVar?: string;
  }): Promise<McpServerStatusView> {
    const name = input.name.trim();
    if (name.length < 2 || name.length > 60) {
      throw new Error('Server name must be between 2 and 60 characters.');
    }
    const urlCheck = await validateRemoteMcpUrl(input.url);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      throw new Error(urlCheck.error || 'Invalid remote HTTPS MCP URL.');
    }
    if (input.authEnvVar && !isValidEnvVarName(input.authEnvVar)) {
      throw new Error('Auth environment variable name must be uppercase letters, numbers, and underscores.');
    }

    const id = `srv-${crypto.randomBytes(4).toString('hex')}`;
    const config: McpServerConfig = {
      id,
      name,
      url: urlCheck.normalizedUrl,
      transport: input.transport === 'sse' ? 'sse' : 'streamable_http',
      authEnvVar: input.authEnvVar?.trim() || undefined,
      enabled: true,
    };

    this.registerInMemory(config);
    if (input.authToken?.trim()) {
      // Held strictly in process memory — never persisted to disk or echoed to client
      this.runtimeTokens.set(id, input.authToken.trim());
    }
    this.persistRemoteServers();
    return this.connectServer(id);
  }

  async removeRemoteServer(serverId: string): Promise<void> {
    const conn = this.connections.get(serverId);
    if (!conn) throw new Error(`MCP server "${serverId}" not found.`);
    if (conn.config.builtin) {
      throw new Error('The built-in Farmer Helper MCP server cannot be removed.');
    }
    await this.closeTransportOnly(conn);
    this.runtimeTokens.delete(serverId);
    this.connections.delete(serverId);
    this.persistRemoteServers();
    this.pushLog({
      serverId,
      serverName: conn.config.name,
      action: 'disconnect',
      status: 'ok',
      summary: 'Removed remote MCP server.',
    });
  }

  private toStatusView(conn: ManagedConnection): McpServerStatusView {
    const hasRuntime = this.runtimeTokens.has(conn.config.id);
    const hasEnvVar = Boolean(
      conn.config.authEnvVar && process.env[conn.config.authEnvVar]?.trim()
    );
    return {
      id: conn.config.id,
      name: conn.config.name,
      url: conn.config.builtin ? '/mcp (co-hosted Streamable HTTP)' : conn.config.url,
      transport: conn.config.transport,
      builtin: Boolean(conn.config.builtin),
      authConfigured: hasRuntime || hasEnvVar,
      authMode: hasRuntime ? 'runtime' : hasEnvVar ? 'env' : 'none',
      authEnvVar: conn.config.authEnvVar,
      status: conn.status,
      lastError: conn.lastError,
      toolCount: conn.tools.length,
      tools: conn.tools.map((t) => ({
        name: t.name,
        qualifiedName: t.qualifiedName,
        description: t.description,
        inputSchema: t.inputSchema,
        destructive: t.destructive,
      })),
      lastSyncedAt: conn.lastSyncedAt,
    };
  }

  getOverview() {
    const servers = Array.from(this.connections.values()).map((c) => this.toStatusView(c));
    return {
      servers,
      totalConnected: servers.filter((s) => s.status === 'connected').length,
      totalTools: servers.reduce((acc, s) => acc + s.toolCount, 0),
      logs: this.logs,
    };
  }

  async shutdown() {
    await Promise.allSettled(
      Array.from(this.connections.values()).map((c) => this.closeTransportOnly(c))
    );
  }
}

export const mcpManager = new McpClientManager();
