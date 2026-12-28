import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import {
  findOfficerRecord,
  getCropInfoRecord,
  getMarketPriceRecord,
} from './data.ts';
import { validateToolResult } from './guardrails.ts';
import { fetchWeatherForecast, WeatherError } from './weather.ts';

function buildFarmerHelperMcpServer(): McpServer {
  const mcpServer = new McpServer({
    name: 'farmer-helper-mcp',
    version: '1.0.0',
  });

  mcpServer.registerTool(
    'get_weather',
    {
      title: 'Live Weather Forecast',
      description:
        'Fetch live today and tomorrow weather forecasts from Open-Meteo for a given location, town, or mandal (English or Telugu). Returns coordinates, temperatures, rainfall probability, precipitation in mm, humidity, wind, and retrieval timestamp.',
      inputSchema: {
        location: z
          .string()
          .min(2)
          .max(100)
          .optional()
          .describe('Location or town name, e.g., Narasaraopet, Guntur, Tenali, or నరసరావుపేట.'),
        place: z
          .string()
          .min(2)
          .max(100)
          .optional()
          .describe('Alias for location (supports English and Telugu place names).'),
      },
    },
    async ({ location, place }) => {
      const target = (location || place || '').trim();
      if (!target) {
        const errPayload = { error: 'Please provide a location or place name.' };
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify(errPayload) }],
        };
      }
      try {
        const forecast = await fetchWeatherForecast(target);
        const checked = validateToolResult('get_weather', forecast);
        return {
          content: [{ type: 'text', text: JSON.stringify(checked) }],
        };
      } catch (err) {
        const payload =
          err instanceof WeatherError
            ? { code: err.code, error: err.message, telugu_error: err.teluguMessage, location: target }
            : { error: err instanceof Error ? err.message : 'Weather lookup failed.' };
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify(payload) }],
        };
      }
    }
  );

  mcpServer.registerTool(
    'get_crop_info',
    {
      title: 'Crop Growing Information',
      description:
        'Retrieve crop growing details from the existing agricultural dataset for Chilli, Cotton, Paddy, Maize, Groundnut, or Tomato (English or Telugu names). Returns season, soil requirements, water needs, irrigation guidance, and growing conditions.',
      inputSchema: {
        crop: z
          .string()
          .min(1)
          .max(60)
          .describe('Crop name in English or Telugu, e.g., Chilli, Paddy, Cotton, Maize, Groundnut, Tomato, or మిర్చి.'),
      },
    },
    async ({ crop }) => {
      const data = validateToolResult('get_crop_info', getCropInfoRecord(crop));
      return {
        content: [{ type: 'text', text: JSON.stringify(data) }],
      };
    }
  );

  mcpServer.registerTool(
    'get_market_price',
    {
      title: 'Sample Market Prices',
      description:
        'Look up SAMPLE DEMONSTRATION agricultural market prices (NOT live market prices). Covers six crops across Guntur, Tenali, and Narasaraopet markets. Always includes a mandatory sample-data disclaimer.',
      inputSchema: {
        crop: z
          .string()
          .max(60)
          .optional()
          .describe('Optional crop name (Chilli, Cotton, Paddy, Maize, Groundnut, Tomato).'),
        market: z
          .string()
          .max(60)
          .optional()
          .describe('Optional market name (Guntur, Tenali, Narasaraopet).'),
      },
    },
    async ({ crop, market }) => {
      const data = validateToolResult('get_market_price', getMarketPriceRecord(crop, market));
      return {
        content: [{ type: 'text', text: JSON.stringify(data) }],
      };
    }
  );

  mcpServer.registerTool(
    'find_officer',
    {
      title: 'Agriculture Officer Lookup (Sample)',
      description:
        'Look up a FICTIONAL DEMONSTRATION agriculture officer contact record for a given mandal. Use this to refer farmers who need field diagnosis or ask about pests/pesticides.',
      inputSchema: {
        mandal: z
          .string()
          .min(2)
          .max(80)
          .describe('Mandal name in English or Telugu, e.g., Narasaraopet, Guntur, Tenali, Chilakaluripet, Sattenapalle, Mangalagiri.'),
      },
    },
    async ({ mandal }) => {
      const data = validateToolResult('find_officer', findOfficerRecord(mandal));
      return {
        content: [{ type: 'text', text: JSON.stringify(data) }],
      };
    }
  );

  return mcpServer;
}

export function createMcpRouter() {
  const router = express.Router();

  // Official MCP Streamable HTTP endpoint (stateless mode for Cloud Run / scalable HTTP safety)
  router.post('/', async (req, res) => {
    const server = buildFarmerHelperMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => {
      void transport.close();
      void server.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: err instanceof Error ? err.message : 'Internal MCP server error.',
          },
          id: null,
        });
      }
    }
  });

  router.get('/', (_req, res) => {
    res.json({
      protocol: 'MCP',
      transport: 'Streamable HTTP',
      server: 'farmer-helper-mcp',
      version: '1.0.0',
      status: 'ok',
    });
  });

  router.delete('/', (_req, res) => {
    res.status(204).end();
  });

  return router;
}
