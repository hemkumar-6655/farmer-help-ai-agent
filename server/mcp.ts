import express from 'express';
import {
  findOfficerRecord,
  getCropInfoRecord,
  getMarketPriceRecord,
} from './data.ts';
import {
  validateToolArguments,
  validateToolResult,
} from './guardrails.ts';
import { fetchWeatherForecast, WeatherError } from './weather.ts';

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
  };
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'get_weather',
    description:
      'Fetch live today and tomorrow weather forecasts from Open-Meteo for a given town, village, or mandal (including Telugu or English place names). Returns coordinates, temperatures, rain probability, expected precipitation in mm, humidity, wind, and retrieval timestamp.',
    inputSchema: {
      type: 'object',
      properties: {
        place: {
          type: 'string',
          description: 'Location or town name, e.g., Narasaraopet, Guntur, Tenali, or నరసరావుపేట.',
        },
      },
      required: ['place'],
    },
  },
  {
    name: 'get_crop_info',
    description:
      'Retrieve agricultural crop growing details from crops.json for Chilli, Cotton, Paddy, Maize, Groundnut, or Tomato (Telugu or English names). Returns season, soil requirements, water needs, irrigation guidance, and growing conditions.',
    inputSchema: {
      type: 'object',
      properties: {
        crop: {
          type: 'string',
          description: 'Crop name in English or Telugu, e.g., Chilli, Paddy, Cotton, Maize, Groundnut, Tomato, or మిర్చి.',
        },
      },
      required: ['crop'],
    },
  },
  {
    name: 'get_market_price',
    description:
      'Look up SAMPLE DEMONSTRATION agricultural market prices from market_prices.json (NOT live market prices). Covers six crops across Guntur, Tenali, and Narasaraopet markets. Always includes a mandatory sample-data disclaimer.',
    inputSchema: {
      type: 'object',
      properties: {
        crop: {
          type: 'string',
          description: 'Optional crop name (Chilli, Cotton, Paddy, Maize, Groundnut, Tomato).',
        },
        market: {
          type: 'string',
          description: 'Optional market name (Guntur, Tenali, Narasaraopet).',
        },
      },
    },
  },
  {
    name: 'find_officer',
    description:
      'Look up a FICTIONAL DEMONSTRATION agriculture officer contact record from officers.json for a given mandal. Use this to refer farmers who need field diagnosis or ask about pests/pesticides.',
    inputSchema: {
      type: 'object',
      properties: {
        mandal: {
          type: 'string',
          description: 'Mandal name in English or Telugu, e.g., Narasaraopet, Guntur, Tenali, Chilakaluripet, Sattenapalle, Mangalagiri.',
        },
      },
      required: ['mandal'],
    },
  },
];

export async function executeMcpToolLocal(
  name: string,
  rawArgs: Record<string, unknown> | undefined
): Promise<{ isError: boolean; data: unknown }> {
  const validation = validateToolArguments(name, rawArgs);
  if (!validation.valid) {
    return { isError: true, data: { error: validation.error } };
  }
  const args = validation.sanitizedArgs;

  try {
    let rawResult: unknown;
    switch (name) {
      case 'get_weather':
        rawResult = await fetchWeatherForecast(args.place);
        break;
      case 'get_crop_info':
        rawResult = getCropInfoRecord(args.crop);
        break;
      case 'get_market_price':
        rawResult = getMarketPriceRecord(args.crop, args.market);
        break;
      case 'find_officer':
        rawResult = findOfficerRecord(args.mandal);
        break;
      default:
        return { isError: true, data: { error: `Unknown MCP tool: ${name}` } };
    }
    const checked = validateToolResult(name, rawResult);
    return { isError: false, data: checked };
  } catch (err) {
    if (err instanceof WeatherError) {
      return {
        isError: true,
        data: {
          code: err.code,
          error: err.message,
          telugu_error: err.teluguMessage,
          location: args.place,
        },
      };
    }
    return {
      isError: true,
      data: {
        error: err instanceof Error ? err.message : 'Unexpected tool execution error.',
      },
    };
  }
}

export function createMcpRouter() {
  const router = express.Router();

  router.get('/', (_req, res) => {
    res.json({
      protocol: 'MCP',
      protocolVersion: '2024-11-05',
      serverInfo: {
        name: 'farmer-helper-mcp',
        version: '1.0.0',
      },
      transport: 'HTTP JSON-RPC 2.0',
      tools_count: MCP_TOOLS.length,
    });
  });

  router.post('/', async (req, res) => {
    const payload = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    const id = payload?.id ?? null;

    if (!payload || payload.jsonrpc !== '2.0' || typeof payload.method !== 'string') {
      res.status(400).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' },
      });
      return;
    }

    if (payload.method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {},
          },
          serverInfo: {
            name: 'farmer-helper-mcp',
            version: '1.0.0',
          },
        },
      });
      return;
    }

    if (payload.method === 'tools/list') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: MCP_TOOLS,
        },
      });
      return;
    }

    if (payload.method === 'tools/call') {
      const params = payload.params ?? {};
      const toolName = typeof params.name === 'string' ? params.name : '';
      const toolArgs =
        params.arguments && typeof params.arguments === 'object'
          ? (params.arguments as Record<string, unknown>)
          : {};

      if (!toolName) {
        res.status(400).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'Missing tool name.' },
        });
        return;
      }

      const execution = await executeMcpToolLocal(toolName, toolArgs);
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: execution.isError,
          content: [
            {
              type: 'text',
              text: JSON.stringify(execution.data),
            },
          ],
          structuredContent: execution.data,
        },
      });
      return;
    }

    res.status(404).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${payload.method}` },
    });
  });

  return router;
}

export async function discoverMcpTools(mcpUrl: string): Promise<McpToolDefinition[]> {
  const response = await fetch(mcpUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `list-${Date.now()}`,
      method: 'tools/list',
      params: {},
    }),
  });
  if (!response.ok) {
    throw new Error(`MCP tools/list failed with HTTP ${response.status}.`);
  }
  const json = (await response.json()) as {
    result?: { tools?: McpToolDefinition[] };
    error?: { message?: string };
  };
  if (json.error) {
    throw new Error(json.error.message || 'MCP server returned an error on tools/list.');
  }
  return json.result?.tools ?? [];
}

export async function callMcpTool(
  mcpUrl: string,
  name: string,
  args: Record<string, unknown>
): Promise<{ isError: boolean; data: unknown }> {
  const response = await fetch(mcpUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `call-${Date.now()}`,
      method: 'tools/call',
      params: {
        name,
        arguments: args,
      },
    }),
  });
  if (!response.ok) {
    throw new Error(`MCP tools/call failed with HTTP ${response.status}.`);
  }
  const json = (await response.json()) as {
    result?: {
      isError?: boolean;
      structuredContent?: unknown;
      content?: Array<{ type: string; text?: string }>;
    };
    error?: { message?: string };
  };
  if (json.error) {
    throw new Error(json.error.message || 'MCP server returned an error on tools/call.');
  }
  const result = json.result;
  if (!result) {
    return { isError: true, data: { error: 'Empty response from MCP server.' } };
  }
  if (result.structuredContent !== undefined) {
    return { isError: Boolean(result.isError), data: result.structuredContent };
  }
  const textBlock = result.content?.find((c) => c.type === 'text')?.text;
  try {
    return { isError: Boolean(result.isError), data: textBlock ? JSON.parse(textBlock) : {} };
  } catch {
    return { isError: Boolean(result.isError), data: { text: textBlock ?? '' } };
  }
}
