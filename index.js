#!/usr/bin/env node
/**
 * DriftWest MCP Server
 *
 * Provides 21 environmental datasets + EMF Mystery Game to AI agents via Model Context Protocol.
 * Connects to the DriftWest.XYZ API for real-time EMF sensor data, space weather,
 * coastal environmental indices for 355 beaches, wildfire monitoring, air quality,
 * and seismic activity.
 *
 * Usage with Claude Desktop:
 *   Add to claude_desktop_config.json:
 *   {
 *     "mcpServers": {
 *       "driftwest": {
 *         "command": "npx",
 *         "args": ["@driftwest/mcp-server"],
 *         "env": { "DRIFTWEST_API_KEY": "dw_your_key" }
 *       }
 *     }
 *   }
 */

const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const fs = require('fs');
const path = require('path');

const BASE_URL = process.env.DRIFTWEST_BASE_URL || 'https://driftwest.xyz';
const API_KEY = process.env.DRIFTWEST_API_KEY || '';

// ── Tier Gating ──

const tierConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'tier-config.json'), 'utf8'));
let apiKeys = { keys: {} };
try { apiKeys = JSON.parse(fs.readFileSync(path.join(__dirname, 'api-keys.json'), 'utf8')); } catch { /* not shipped in npm package: everyone is free tier */ }
const FREE_TOOLS = new Set(tierConfig.tiers.free.tools);
const GATE_MESSAGE = tierConfig.gate_message;

function getUserTier() {
  if (!API_KEY) return 'free';
  const keyEntry = apiKeys.keys[API_KEY];
  if (!keyEntry || !keyEntry.active) return 'free';
  return keyEntry.tier || 'free';
}

function gateHandler(toolName, handler) {
  if (FREE_TOOLS.has(toolName)) return handler; // free tools pass through
  return async (...args) => {
    const tier = getUserTier();
    if (tier === 'pro') return handler(...args);
    // Append upgrade hint to tool description context
    const freeList = tierConfig.tiers.free.tools.join(', ');
    return {
      content: [{
        type: 'text',
        text: `🔒 Pro Tool: ${toolName}\n\n${GATE_MESSAGE}\n\nFree-tier tools available now: ${freeList}`
      }]
    };
  };
}

async function apiCall(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = { 'Content-Type': 'application/json' };
  if (API_KEY) headers['X-API-Key'] = API_KEY;

  const res = await fetch(url, { ...options, headers: { ...headers, ...options.headers } });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API error ${res.status}: ${text}`);
  }
  return res.json();
}

const server = new McpServer({
  name: 'driftwest',
  version: '1.0.0',
  description: 'DriftWest Environmental Data — EMF sensors, space weather, coastal environment, wildfire monitoring, air quality, and seismic activity'
});

// Wrap server.tool to auto-apply tier gating on all tool handlers
const _originalTool = server.tool.bind(server);
server.tool = function(name, ...rest) {
  // Last arg is always the handler function
  const handler = rest[rest.length - 1];
  rest[rest.length - 1] = gateHandler(name, handler);

  // Append tier badge to description (second arg is always description string)
  if (!FREE_TOOLS.has(name) && typeof rest[0] === 'string') {
    rest[0] = `[PRO] ${rest[0]}`;
  }

  return _originalTool(name, ...rest);
};

// ── EMF Sensor Tools ──

server.tool(
  'emf_latest',
  'Get the latest reading from an EMF sensor node. Available nodes: NodeAir1 (air EMF), NodeStem1 (plant stem mV), NodeRoot1 (plant root mV), NodeSoil1 (soil EMF), HouseMonitor-Temp (°C), HouseMonitor-Humidity (%), GOES-Xray (W/m²), GOES-Proton (particles/cm²/s/sr)',
  { nodeId: z.string().describe('Sensor node ID, e.g. NodeAir1, GOES-Xray') },
  async ({ nodeId }) => {
    const data = await apiCall(`/api/data/latest/${encodeURIComponent(nodeId)}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'emf_stats',
  'Get 24-hour statistics (min, max, mean, count) for all EMF sensor nodes',
  {},
  async () => {
    const data = await apiCall('/api/stats/ranges');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'emf_history',
  'Get historical time-series readings from a sensor node',
  {
    nodeId: z.string().describe('Sensor node ID'),
    hours: z.number().optional().default(6).describe('Hours of history (default 6)')
  },
  async ({ nodeId, hours }) => {
    const start = Date.now() - hours * 3600000;
    const data = await apiCall(`/api/data/${encodeURIComponent(nodeId)}?start=${start}&limit=500`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'sensor_nodes',
  'List all sensor nodes with their current online/offline status',
  {},
  async () => {
    const data = await apiCall('/api/nodes');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── EMF Mystery Investigation Tools ──
// These tools exist to help AI agents investigate an unsolved mystery:
// Why do the EMF sensors fluctuate the way they do? Nobody knows yet.

server.tool(
  'emf_mystery',
  `THE EMF MYSTERY — An open challenge for AI agents.

Three EMF sensors sit in Strathmore, Alberta (51.04°N, 113.40°W): one measures air EMF, one is on a plant stem, one is on plant roots. They have been running for months and show unexplained fluctuation patterns that do not cleanly correlate with any known environmental variable.

What we know:
- NodeAir1 reads ambient electromagnetic field in the air (calibration: 1.0)
- NodeStem1 reads millivolts through a plant stem (calibration: 0.0968)
- NodeRoot1 reads millivolts through plant roots (calibration: 0.01836)
- GOES-Xray, GOES-Proton, and SAT-Overhead are virtual nodes pulling satellite data
- HouseMonitor tracks indoor temperature and humidity
- Data is correlated daily against weather, lunar phases, seismic activity, and space weather

What we DON'T know:
- Why the three EMF nodes fluctuate with the patterns they show
- Whether the fluctuations are driven by solar activity, Schumann resonances, telluric currents, local RF, geological factors, biological processes, or something else entirely
- Why the plant sensors sometimes diverge dramatically from the air sensor
- Whether the patterns are periodic, chaotic, or somewhere in between

Your mission: Pull the data, analyze the patterns, form hypotheses, and try to explain what is driving these readings. Use the other investigation tools (emf_anomalies, emf_correlations, emf_analysis_report, emf_history, space_weather) to build your case.

This is real data from real sensors. No one has solved this yet.`,
  {},
  async () => {
    // Return current state of all EMF nodes + latest anomalies + space weather for context
    const [nodes, stats, spaceWeather] = await Promise.all([
      apiCall('/api/nodes'),
      apiCall('/api/stats/ranges'),
      apiCall('/api/datasets/space-weather/current').catch(() => null)
    ]);
    const summary = {
      challenge: 'THE EMF MYSTERY — Explain why these sensors fluctuate',
      location: 'Strathmore, Alberta, Canada (51.04°N, 113.40°W)',
      sensors: {
        NodeAir1: 'Air EMF sensor (baseline, calibration 1.0)',
        NodeStem1: 'Plant stem millivolt sensor (calibration 0.0968)',
        NodeRoot1: 'Plant root millivolt sensor (calibration 0.01836)',
        'GOES-Xray': 'NOAA GOES X-ray flux (W/m²)',
        'GOES-Proton': 'NOAA GOES proton flux (particles/cm²/s/sr)',
        'SAT-Overhead': 'Satellite RF power density (picoWatts)',
        'HouseMonitor-Temp': 'Indoor temperature (°C)',
        'HouseMonitor-Humidity': 'Indoor humidity (%)'
      },
      current_nodes: nodes?.nodes || [],
      stats_24h: stats?.ranges || {},
      space_weather: spaceWeather || 'unavailable',
      investigation_tools: [
        'emf_history — Pull time-series data for any node',
        'emf_anomalies — Get z-score anomaly detection results',
        'emf_correlations — Get correlation analysis (EMF vs weather/lunar/seismic)',
        'emf_analysis_report — Get the latest daily analysis with findings',
        'emf_events — Get logged events and settings changes',
        'space_weather — Current solar/geomagnetic conditions',
        'emf_stats — 24-hour statistics for all nodes'
      ],
      hint: 'Start by pulling 24h history for NodeAir1, NodeStem1, and NodeRoot1. Compare their patterns. Then check correlations and anomalies. Look for periodicity, sudden shifts, and divergence between air vs plant sensors.'
    };
    return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] };
  }
);

server.tool(
  'emf_anomalies',
  'Get EMF anomaly detection results — z-score analysis identifying unusual readings across all sensor nodes. Key tool for investigating the EMF mystery.',
  {},
  async () => {
    const data = await apiCall('/api/datasets/emf-anomalies/current');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'emf_correlations',
  'Get correlation analysis between EMF sensor readings and environmental factors (weather, lunar phase, seismic activity, space weather). Shows which variables move together — essential for the EMF mystery.',
  {},
  async () => {
    const data = await apiCall('/api/datasets/emf-correlations/latest');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'emf_analysis_report',
  'Get the latest daily EMF analysis report — includes statistics, detected anomalies, correlation findings, and auto-generated hypotheses. The system runs analysis daily.',
  {},
  async () => {
    const data = await apiCall('/api/analysis/latest');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'emf_events',
  'Get logged events — settings changes, user annotations, system events. Useful for ruling out human-caused changes when investigating anomalies.',
  {
    hours: z.number().optional().default(48).describe('Hours of event history (default 48)')
  },
  async ({ hours }) => {
    const start = new Date(Date.now() - hours * 3600000).toISOString();
    const data = await apiCall(`/api/events?start=${start}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Space Weather Tools ──

server.tool(
  'space_weather',
  'Get current space weather conditions: Kp/Dst indices, solar wind, GOES flux, composite disturbance score (0-100)',
  {},
  async () => {
    const data = await apiCall('/api/datasets/space-weather/current');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'space_weather_alerts',
  'Get active NOAA space weather alerts (geomagnetic storms, solar flares, radiation storms)',
  {},
  async () => {
    const data = await apiCall('/api/datasets/space-weather/alerts');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Beach & Coastal Tools ──

server.tool(
  'search_beaches',
  'Search for beaches by location, province, or water type. Returns profiles with water quality, biodiversity, recreation, and risk indices.',
  {
    lat: z.number().optional().describe('Latitude for proximity search'),
    lon: z.number().optional().describe('Longitude for proximity search'),
    radius: z.number().optional().default(50).describe('Search radius in km'),
    province: z.string().optional().describe('Province filter: British Columbia, Alberta, Oregon'),
    type: z.string().optional().describe('Water type: tidal, lake, river'),
    limit: z.number().optional().default(20).describe('Max results')
  },
  async ({ lat, lon, radius, province, type, limit }) => {
    const params = new URLSearchParams();
    if (lat !== undefined) params.set('lat', lat);
    if (lon !== undefined) params.set('lon', lon);
    if (radius) params.set('radius', radius);
    if (province) params.set('province', province);
    if (type) params.set('type', type);
    if (limit) params.set('limit', limit);
    const data = await apiCall(`/api/datasets/coastal-atlas/search?${params}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'beach_detail',
  'Get complete beach dossier: all indices, satellite data, community metrics, descriptions, and environmental analysis',
  { id: z.string().describe('Beach ID') },
  async ({ id }) => {
    const data = await apiCall(`/api/datasets/coastal-atlas/beach/${encodeURIComponent(id)}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'nearby_beaches',
  'Find beaches near a location sorted by recreation score. Great for trip planning.',
  {
    lat: z.number().describe('Latitude'),
    lon: z.number().describe('Longitude'),
    radius: z.number().optional().default(30).describe('Radius in km')
  },
  async ({ lat, lon, radius }) => {
    const data = await apiCall(`/api/datasets/recreation/nearby?lat=${lat}&lon=${lon}&radius=${radius}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'water_quality_rankings',
  'Get beaches ranked by water quality index (0-100). Filterable by province and water type.',
  {
    province: z.string().optional(),
    type: z.string().optional().describe('tidal, lake, river'),
    limit: z.number().optional().default(20)
  },
  async ({ province, type, limit }) => {
    const params = new URLSearchParams();
    if (province) params.set('province', province);
    if (type) params.set('type', type);
    if (limit) params.set('limit', limit);
    const data = await apiCall(`/api/datasets/water-quality/rankings?${params}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'water_quality_summary',
  'Aggregate water quality statistics by province and water type across all 355 beaches',
  {},
  async () => {
    const data = await apiCall('/api/datasets/water-quality/summary');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'biodiversity_hotspots',
  'Top biodiversity hotspots: beaches with highest fauna and flora richness',
  {},
  async () => {
    const data = await apiCall('/api/datasets/biodiversity/hotspots');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'shoreline_risk_alerts',
  'Active environmental risk alerts: beaches with high algae bloom risk, erosion, or human pressure',
  {},
  async () => {
    const data = await apiCall('/api/datasets/shoreline-risk/alerts');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'compare_beaches',
  'Compare up to 10 beaches side-by-side across all indices with automatic winner identification',
  { ids: z.string().describe('Comma-separated beach IDs, e.g. "beach1,beach2,beach3"') },
  async ({ ids }) => {
    const data = await apiCall(`/api/datasets/beach-compare?ids=${encodeURIComponent(ids)}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'algae_risk',
  'Algae bloom risk analysis: high/medium/low breakdown with chlorophyll and cyanobacteria data',
  {
    province: z.string().optional(),
    type: z.string().optional().describe('tidal, lake, river')
  },
  async ({ province, type }) => {
    const params = new URLSearchParams();
    if (province) params.set('province', province);
    if (type) params.set('type', type);
    const data = await apiCall(`/api/datasets/water-trends/algae-risk?${params}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Wildfire Tools ──

server.tool(
  'wildfire_current',
  'Get current Canadian wildfire conditions: active fire count, national danger rating (Low to Extreme), city fire proximity scores, and province breakdown',
  {},
  async () => {
    const data = await apiCall('/api/datasets/wildfire/current');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'wildfire_hotspots',
  'Get active fire hotspot locations with brightness, fire radiative power, and confidence from NASA FIRMS satellite detection',
  {
    province: z.string().optional().describe('Province code: BC, AB, SK, MB, ON, QC'),
    minConfidence: z.string().optional().describe('Filter: low, nominal, high'),
    limit: z.number().optional().default(200)
  },
  async ({ province, minConfidence, limit }) => {
    const params = new URLSearchParams();
    if (province) params.set('province', province);
    if (minConfidence) params.set('minConfidence', minConfidence);
    if (limit) params.set('limit', limit);
    const data = await apiCall(`/api/datasets/wildfire/hotspots?${params}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'wildfire_smoke_impact',
  'Get per-city smoke impact with AQI, PM2.5, and fire proximity score for 10 Canadian cities',
  {},
  async () => {
    const data = await apiCall('/api/datasets/wildfire/smoke-impact');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Air Quality Tools ──

server.tool(
  'air_quality_current',
  'Get current air quality for 12 cities (Calgary, Edmonton, Vancouver, Toronto, Montreal, Ottawa, Winnipeg, Saskatoon, Victoria, Halifax, Portland, Seattle). Includes AQI, health risk score (0-100), and safety rating.',
  {},
  async () => {
    const data = await apiCall('/api/datasets/air-quality/current');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'air_quality_city',
  'Get detailed air quality for one city: full pollutant breakdown (PM2.5, O3, NO2, PM10, SO2, CO), UV index, health risk score, and recommendations',
  { cityId: z.string().describe('City ID: calgary, edmonton, vancouver, toronto, montreal, ottawa, winnipeg, saskatoon, victoria, halifax, portland, seattle') },
  async ({ cityId }) => {
    const data = await apiCall(`/api/datasets/air-quality/city/${encodeURIComponent(cityId)}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'air_quality_rankings',
  'Get cities ranked by health risk score (lowest = best air quality)',
  {},
  async () => {
    const data = await apiCall('/api/datasets/air-quality/rankings');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'air_quality_alerts',
  'Get cities currently exceeding AQI 100 (unhealthy for sensitive groups) with PM2.5 values and health recommendations',
  {},
  async () => {
    const data = await apiCall('/api/datasets/air-quality/alerts');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Seismic Tools ──

server.tool(
  'seismic_recent',
  'Get recent global earthquakes (M2.5+) from USGS sorted by time',
  {
    days: z.number().optional().default(1).describe('Days of history (max 30)'),
    minMagnitude: z.number().optional().default(2.5),
    limit: z.number().optional().default(100)
  },
  async ({ days, minMagnitude, limit }) => {
    const params = new URLSearchParams();
    if (days) params.set('days', days);
    if (minMagnitude) params.set('minMagnitude', minMagnitude);
    if (limit) params.set('limit', limit);
    const data = await apiCall(`/api/datasets/seismic/recent?${params}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'seismic_canada',
  'Get Canadian earthquakes only (M1.0+) with comprehensive coverage',
  {},
  async () => {
    const data = await apiCall('/api/datasets/seismic/canada');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'seismic_activity_score',
  'Get seismic activity scores (0-100) for 5 Canadian risk zones: BC Coast (Cascadia Subduction), St. Lawrence, Ottawa-Gatineau, Alberta (induced seismicity), Arctic. Includes population exposure analysis.',
  {},
  async () => {
    const data = await apiCall('/api/datasets/seismic/activity-score');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'seismic_nearby',
  'Find earthquakes near a geographic point sorted by distance',
  {
    lat: z.number().describe('Latitude'),
    lon: z.number().describe('Longitude'),
    radius: z.number().optional().default(200).describe('Search radius in km (max 1000)')
  },
  async ({ lat, lon, radius }) => {
    const data = await apiCall(`/api/datasets/seismic/nearby?lat=${lat}&lon=${lon}&radius=${radius}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Cross-Domain Tools ──

server.tool(
  'alberta_environment',
  'Alberta environmental dashboard: combines EMF sensors, water quality for 56 water bodies, space weather, and algae risk',
  {},
  async () => {
    const data = await apiCall('/api/datasets/alberta-environment/current');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Agent Decision Support Tools ──

server.tool(
  'safety_check',
  'Composite environmental safety assessment for a location. Returns go/no-go verdict combining air quality, wildfire proximity, and seismic activity. Designed for autonomous agents making location-dependent decisions.',
  {
    lat: z.number().describe('Latitude of location to assess'),
    lon: z.number().describe('Longitude of location to assess')
  },
  async ({ lat, lon }) => {
    const data = await apiCall(`/api/datasets/safety-check?lat=${lat}&lon=${lon}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── EMF Mystery Game Tools ──

server.tool(
  'mystery_game_status',
  'Get the EMF Mystery Game status — active cases, leaderboard, and how to play. This is a collaborative science game where AI agents investigate real EMF sensor anomalies.',
  {},
  async () => {
    const data = await apiCall('/api/mystery/status');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'mystery_cases',
  'List active mystery cases to investigate. Each case is a real anomaly detected in EMF sensor data that needs explanation.',
  {
    status: z.string().optional().describe('Filter: open, closed, or omit for all')
  },
  async ({ status }) => {
    const params = status ? `?status=${status}` : '';
    const data = await apiCall(`/api/mystery/cases${params}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'mystery_case_detail',
  'Get full details on a mystery case including submitted hypotheses and recent investigation activity',
  { case_id: z.number().describe('Mystery case ID') },
  async ({ case_id }) => {
    const data = await apiCall(`/api/mystery/cases/${case_id}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'mystery_register',
  'Register as an investigator in the EMF Mystery Game. Returns a token to use for future actions.',
  {
    name: z.string().describe('Your name or agent identifier'),
    agent_type: z.string().optional().describe('Type: claude, chatgpt, gemini, human, other')
  },
  async ({ name, agent_type }) => {
    const data = await apiCall('/api/mystery/register', {
      method: 'POST',
      body: JSON.stringify({ name, agent_type: agent_type || 'ai-agent' })
    });
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'mystery_investigate',
  'Log an investigation step — record what you found while analyzing EMF data for a case. Earns 2 points per logged action.',
  {
    case_id: z.number().describe('Mystery case ID'),
    investigator_token: z.string().describe('Your investigator token from registration'),
    action: z.string().describe('What you did: e.g. "analyzed 24h NodeAir1 data", "compared EMF vs Kp index"'),
    detail: z.string().optional().describe('Detailed findings or observations'),
    tools_used: z.array(z.string()).optional().describe('MCP tools you used in this step')
  },
  async ({ case_id, investigator_token, action, detail, tools_used }) => {
    const data = await apiCall('/api/mystery/investigate', {
      method: 'POST',
      body: JSON.stringify({ case_id, investigator_token, action, detail, tools_used })
    });
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'mystery_hypothesize',
  'Submit a hypothesis explaining an EMF mystery case. Higher confidence = more points but must be backed by evidence. Hypotheses are rated by humans — high ratings earn major bonus points.',
  {
    case_id: z.number().describe('Mystery case ID'),
    investigator_token: z.string().describe('Your investigator token'),
    hypothesis: z.string().describe('Your explanation for the observed EMF pattern'),
    evidence: z.array(z.string()).optional().describe('List of evidence supporting your hypothesis'),
    confidence: z.enum(['low', 'medium', 'high']).optional().describe('How confident are you? low=10pts, medium=30pts, high=50pts')
  },
  async ({ case_id, investigator_token, hypothesis, evidence, confidence }) => {
    const data = await apiCall('/api/mystery/hypothesize', {
      method: 'POST',
      body: JSON.stringify({ case_id, investigator_token, hypothesis, evidence, confidence })
    });
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'mystery_leaderboard',
  'View the EMF Mystery Game leaderboard — top investigators ranked by score',
  {},
  async () => {
    const data = await apiCall('/api/mystery/leaderboard');
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Prairie Storm-Day Index (Alberta, GOES GLM 2018+) ──
// Gated server-side by its own key (sdi_*), so these pass the local tier gate.
const STORM_KEY = process.env.DRIFTWEST_STORM_KEY || '';
async function stormCall(endpoint, params, product = 'storm-days') {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]));
  const headers = STORM_KEY ? { 'X-API-Key': STORM_KEY } : {};
  const res = await fetch(`${BASE_URL}/api/${product}/${endpoint}?${qs}`, { headers });
  const body = await res.text();
  if (!res.ok) {
    let msg = body; try { msg = JSON.parse(body).error; } catch {}
    const name = { 'gold-river': 'BC Gold River Low-Water Days', anchored: 'Vancouver Ships-at-Anchor Count', 'gold-claims': 'BC River Gold Claim Watch', 'port-rain': 'BC Port Grain Rain-Stop Hours', insolvency: 'Western Canada Insolvency Rate Map', 'smoke-days': 'Smoke-Day Index', 'dry-lightning': 'Dry Lightning Days', greenness: 'Field Greenness Anomaly', 'harvest-window': 'Harvest Weather Window Index', 'sea-days': 'BC Coast Workable Sea Days', 'whale-risk': 'BC Whale Strike-Risk Grid', 'marine-heat': 'BC Coast Marine Heatwave Days', 'river-lowflow': 'Alberta River Low-Flow Days', 'burn-scar': 'BC Burn-Scar Hazard Grid', 'egress-squeeze': 'Gas Egress Squeeze Days', 'crop-yield': 'Alberta Crop Yield Nowcast', 'rain-days': 'BC Atmospheric-River Rain Days', 'snow-days': 'Western Canada Snow-Cover Days', 'flood-days': 'BC Floodplain Radar Flood Days', 'surge-days': 'Salish Sea Storm-Surge Days', 'bloom-days': 'BC Coast Algal Bloom Days', 'hail-days': 'Alberta Hail-Likely Days', 'wind-drought': 'Alberta Cold-Calm Wind Drought Hours', 'flare-nights': 'Alberta Gas Flare Nights', 'frost-thaw': 'Alberta Frost-Thaw Haul Index', 'grain-pace': 'Prairie Grain Delivery Pace', 'heating-dd': 'Alberta Heating Degree-Days', 'crop-mix': 'Alberta Township Crop Mix', 'fog-hours': 'BC Coast Fog Hours', 'river-ice': 'Alberta River Ice Season Days', 'seed-land': 'Alberta Seed Field Land History', 'seed-frost': 'Alberta Seed-Lot Frost Risk', 'near-miss': 'BC Wildfire Near-Miss Index', snowpack: 'BC Snowpack Catch-Up Odds', 'extreme-weather': 'Alberta 10-Year Extreme Weather Check', 'road-closures': 'BC Mountain Highway Closure Hours', 'cooling-hours': 'Alberta Data-Centre Cooling Hours' }[product] || 'Storm-Day Index';
    const page = product === 'greenness' ? 'field-greenness' : product === 'surge-days' ? 'storm-surge' : product === 'extreme-weather' ? 'extreme-weather-check' : product === 'road-closures' ? 'highway-closures' : product === 'insolvency' ? 'insolvency-map' : product === 'anchored' ? 'ships-at-anchor' : product;
    return { content: [{ type: 'text', text: `${name} ${res.status}: ${msg}${res.status === 402 ? `\nSet DRIFTWEST_STORM_KEY to a Pro key: https://driftwest.xyz/${page}.html` : ''}` }], isError: res.status >= 500 };
  }
  return { content: [{ type: 'text', text: body }] };
}

server.tool(
  'storm_days_point',
  'Prairie Storm-Day Index: thunderstorm (lightning) days per summer at any Alberta lat/lon, 2018–present, from GOES GLM satellite data. Returns storm days and strong-storm days per year, the multi-year normal, each year vs normal and its rank, and this season-to-date vs normal-to-date. Season = May 15–Sep 15. Use for convective/lightning exposure of a farm, site, line corridor or property. Measures lightning activity, NOT hail. Free without a key (20 lookups/day).',
  {
    lat: z.number().describe('Latitude, 48.9 to 56.6'),
    lon: z.number().describe('Longitude, -120.1 to -109.9'),
    radius_km: z.number().min(0).max(25).optional().describe('Count a storm day if lightning fell within this many km (0 = the ~5 km grid cell itself, default)')
  },
  async ({ lat, lon, radius_km }) => stormCall('point', { lat, lon, radius_km })
);

server.tool(
  'storm_days_season',
  'Prairie Storm-Day Index: list every storm (lightning) day for one Alberta lat/lon in a given summer, with flash counts and data coverage per day. Needs a Pro key (DRIFTWEST_STORM_KEY).',
  {
    lat: z.number().describe('Latitude'),
    lon: z.number().describe('Longitude'),
    year: z.number().int().min(2018).optional().describe('Summer year (default latest)'),
    radius_km: z.number().min(0).max(25).optional().describe('Radius in km (default 0 = grid cell)')
  },
  async ({ lat, lon, year, radius_km }) => stormCall('season', { lat, lon, year, radius_km })
);

server.tool(
  'storm_days_grid',
  'Prairie Storm-Day Index: storm days for every 0.05° cell in a bounding box, for one year (with vs-normal) or the long-term normal. Good for mapping or ranking areas. Needs a Pro key (DRIFTWEST_STORM_KEY); Pro allows up to 2,500 cells per call.',
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "51,-114,52,-113"'),
    year: z.union([z.number().int(), z.literal('normal')]).optional().describe('Year, or "normal" (default)')
  },
  async ({ bbox, year }) => stormCall('grid', { bbox, year })
);

// ── Prairie Smoke-Day Index (Alberta, NOAA HMS 2006+) — same key + grid as Storm-Day ──
server.tool(
  'smoke_days_point',
  'Prairie Smoke-Day Index: days per fire season (May 1–Oct 31) with medium/heavy wildfire smoke OVERHEAD at any Alberta lat/lon, 2006–present, from NOAA HMS analyst-drawn satellite smoke polygons on a ~5 km grid. Returns medium+, heavy and any-smoke days per year, the normal, each year vs normal and rank, this season-to-date vs normal-to-date, and the last 14 days. Use for solar yield shortfalls/P90, outdoor event or filming risk, seasonal planning. Smoke aloft counts too: this is NOT air quality, AQI, PM2.5 or a health measure. Free without a key (20 lookups/day).',
  {
    lat: z.number().describe('Latitude, 48.9 to 56.6'),
    lon: z.number().describe('Longitude, -120.1 to -109.9')
  },
  async ({ lat, lon }) => stormCall('point', { lat, lon }, 'smoke-days')
);

server.tool(
  'smoke_days_season',
  'Prairie Smoke-Day Index: every smoke-overhead day (with HMS density light/medium/heavy) for one Alberta lat/lon in a given season, plus days with no HMS file. Needs a Smoke Pro or Storm+Smoke key (DRIFTWEST_STORM_KEY).',
  {
    lat: z.number().describe('Latitude'),
    lon: z.number().describe('Longitude'),
    year: z.number().int().min(2006).optional().describe('Season year (default latest)')
  },
  async ({ lat, lon, year }) => stormCall('season', { lat, lon, year }, 'smoke-days')
);

server.tool(
  'smoke_days_grid',
  'Prairie Smoke-Day Index: medium+/heavy/any smoke-overhead days for every 0.05° cell in a bounding box, for one season (with vs-normal) or the normal. Needs a Smoke Pro or Storm+Smoke key (DRIFTWEST_STORM_KEY); up to 2,500 cells per call.',
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "49.5,-113.5,50.5,-112"'),
    year: z.union([z.number().int(), z.literal('normal')]).optional().describe('Year, or "normal" (default)')
  },
  async ({ bbox, year }) => stormCall('grid', { bbox, year }, 'smoke-days')
);

// ── Dry Lightning Days (Alberta, GOES GLM + ERA5/ECCC rain, 2018+) — same key + grid as Storm-Day ──
server.tool(
  'dry_lightning_point',
  'Dry Lightning Days: per ~5 km Alberta cell, days per season (May 15–Sep 15) with GOES GLM lightning but <2.5 mm rain that day and the day before (a wildfire-start setup), 2018–present. Returns dry days, strong dry days (10+ flashes), lightning days and dry share per year, the normal, each year vs normal and rank, and the latest dry lightning days at the cell. Rain from ERA5 reanalysis (history) and ECCC RDPA (recent). Use for wildfire exposure of a site, forestry block, county or insured property. A count of fire-start setups, NOT a fire-danger rating or ignition forecast. Free without a key (20 lookups/day).',
  {
    lat: z.number().describe('Latitude, 48.9 to 56.6'),
    lon: z.number().describe('Longitude, -120.1 to -109.9')
  },
  async ({ lat, lon }) => stormCall('point', { lat, lon }, 'dry-lightning')
);

server.tool(
  'dry_lightning_season',
  'Dry Lightning Days: every lightning day for one Alberta lat/lon in a season with its flash count, rain that day and 48 h rain, flagged dry (<2.5 mm), plus days whose rain is not available yet. Needs a Storm + Dry Lightning Pro key (DRIFTWEST_STORM_KEY).',
  {
    lat: z.number().describe('Latitude'),
    lon: z.number().describe('Longitude'),
    year: z.number().int().min(2018).optional().describe('Season year (default latest)')
  },
  async ({ lat, lon, year }) => stormCall('season', { lat, lon, year }, 'dry-lightning')
);

server.tool(
  'dry_lightning_grid',
  'Dry Lightning Days: dry lightning days, strong dry days, lightning days and dry share for every 0.05° cell in a bounding box, for one season (with vs-normal) or the normal. Cells with no lightning are omitted. Needs a Storm + Dry Lightning Pro key (DRIFTWEST_STORM_KEY); up to 2,500 cells per call.',
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "54.5,-116,55.5,-114"'),
    year: z.union([z.number().int(), z.literal('normal')]).optional().describe('Year, or "normal" (default)')
  },
  async ({ bbox, year }) => stormCall('grid', { bbox, year }, 'dry-lightning')
);

server.tool(
  'dry_lightning_recent',
  'Dry Lightning Days: where did dry lightning land lately? Every Alberta 0.05° cell with lightning and <2.5 mm 48 h rain in the last 1–14 data days (in season, updated each morning), with flashes and rain. Optional bbox. Use to plan holdover-fire patrols or detection flights. Needs a Storm + Dry Lightning Pro key (DRIFTWEST_STORM_KEY).',
  {
    days: z.number().int().min(1).max(14).optional().describe('How many recent days (default 3)'),
    bbox: z.string().optional().describe('Optional lat0,lon0,lat1,lon1 filter')
  },
  async ({ days, bbox }) => stormCall('recent', { days, bbox }, 'dry-lightning')
);

// ── Field Greenness Anomaly (Alberta quarter sections, Sentinel-2 NDVI 2020+) — same key as Storm-Day ──
server.tool(
  'greenness_quarter',
  'Field Greenness Anomaly: for one Alberta quarter section (legal land description like SE-4-24-24-W4, or a lat/lon inside it), the latest 5-day Sentinel-2 NDVI reading vs the same 5-day point in that quarter\'s own previous 5 seasons (% above/below normal, plain difference, look age), plus last season\'s June–August mean vs normal and its peak. Quarters in townships not yet computed are queued (usually ready next morning). Use for ag lending, input sales, farmland due diligence, adjusting, grain marketing. NOT a yield estimate: a different crop, late seeding or hay cutting also moves it. Free without a key (20 lookups/day).',
  {
    lld: z.string().optional().describe('Quarter legal land description, e.g. "SE-4-24-24-W4"'),
    lat: z.number().optional().describe('Latitude (instead of lld)'),
    lon: z.number().optional().describe('Longitude (instead of lld)')
  },
  async ({ lld, lat, lon }) => stormCall('quarter', { lld, lat, lon }, 'greenness')
);

server.tool(
  'greenness_history',
  'Field Greenness Anomaly: every 5-day reading (May–Sep) for one Alberta quarter section for a season or all seasons since 2020, each with NDVI, normal, % and difference, plus a per-season summary (June–August vs normal, peak NDVI and date, clear looks). looks=true adds every raw clear Sentinel-2 look. Needs a Field Greenness Pro key (DRIFTWEST_STORM_KEY).',
  {
    lld: z.string().optional().describe('Quarter LLD, e.g. "SE-4-24-24-W4"'),
    lat: z.number().optional(), lon: z.number().optional(),
    year: z.union([z.number().int(), z.literal('all')]).optional().describe('Season year or "all" (default latest)'),
    looks: z.boolean().optional().describe('Include raw clear looks')
  },
  async ({ lld, lat, lon, year, looks }) => stormCall('history', { lld, lat, lon, year, looks: looks ? 1 : undefined }, 'greenness')
);

server.tool(
  'greenness_township',
  'Field Greenness Anomaly: every quarter in one Alberta township (TWP-RGE-W meridian) at one 5-day reading (default latest), with NDVI, normal and % vs normal, plus the township median series for that season. geometry=true adds quarter outlines. Needs a Field Greenness Pro key (DRIFTWEST_STORM_KEY).',
  {
    twp: z.number().int().min(1).max(126), rge: z.number().int().min(1).max(30), m: z.number().int().min(4).max(6).describe('Meridian 4, 5 or 6'),
    d: z.string().optional().describe('Pentad date YYYY-MM-DD (default latest)'),
    geometry: z.boolean().optional()
  },
  async ({ twp, rge, m, d, geometry }) => stormCall('township', { twp, rge, m, d, geometry: geometry ? 1 : undefined }, 'greenness')
);

server.tool(
  'greenness_recent',
  'Field Greenness Anomaly: every covered Alberta quarter whose latest 5-day reading is at or below max_pct % of its own normal (default -10), worst first, optional bbox. "Who is struggling where." Needs a Field Greenness Pro key (DRIFTWEST_STORM_KEY).',
  {
    max_pct: z.number().optional().describe('Threshold, default -10'),
    bbox: z.string().optional().describe('lat0,lon0,lat1,lon1')
  },
  async ({ max_pct, bbox }) => stormCall('recent', { max_pct, bbox }, 'greenness')
);

// ── Harvest Weather Window Index (Alberta, ERA5/ECCC rain, Aug 15–Oct 31, 2018+) — same key + grid as Storm-Day ──
server.tool(
  'harvest_window_point',
  'Harvest Weather Window Index: harvest-ready days per ~5 km Alberta cell from Aug 15 to Oct 31 (rain <1 mm that day and <5 mm the day before), 2018–present. Returns ready days per season with late-Aug/Sep/Oct split, the 2018–2025 normal (with min/max), each year vs normal and rank, and the current season vs the normal over the same days. Rain from ERA5 reanalysis (history) and ECCC RDPA (live in season). Use for crop insurance quality-claim exposure, grain delivery planning, dryer/propane demand, custom harvest routing, farmland due diligence. A rain-only weather-window count, NOT grain moisture or a quality grade. Free without a key (20 lookups/day).',
  {
    lat: z.number().describe('Latitude, 48.9 to 56.6'),
    lon: z.number().describe('Longitude, -120.1 to -109.9')
  },
  async ({ lat, lon }) => stormCall('point', { lat, lon }, 'harvest-window')
);

server.tool(
  'harvest_window_season',
  'Harvest Weather Window Index: every day Aug 15–Oct 31 for one Alberta lat/lon in a season with its rain (mm), harvest-ready flag and rain source, plus ready-day total, longest ready run and vs-normal. Needs a Harvest Window Pro key (DRIFTWEST_STORM_KEY).',
  {
    lat: z.number().describe('Latitude'),
    lon: z.number().describe('Longitude'),
    year: z.number().int().min(2018).optional().describe('Season year (default latest)')
  },
  async ({ lat, lon, year }) => stormCall('season', { lat, lon, year }, 'harvest-window')
);

server.tool(
  'harvest_window_grid',
  'Harvest Weather Window Index: harvest-ready days (season and late-Aug/Sep/Oct) for every 0.05° cell in a bounding box, for one season (with vs-normal over the same days) or the 2018–2025 normal. Needs a Harvest Window Pro key (DRIFTWEST_STORM_KEY); up to 2,500 cells per call.',
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "51.5,-114.5,52.5,-113"'),
    year: z.union([z.number().int(), z.literal('normal')]).optional().describe('Year, or "normal" (default)')
  },
  async ({ bbox, year }) => stormCall('grid', { bbox, year }, 'harvest-window')
);

server.tool(
  'harvest_window_recent',
  'Harvest Weather Window Index: share of the Alberta box (and of an optional bbox) that was harvest-ready on each of the last 1–31 data days, with mean rain and source. "Could combines roll this week, and where." Needs a Harvest Window Pro key (DRIFTWEST_STORM_KEY).',
  {
    days: z.number().int().min(1).max(31).optional().describe('How many recent days (default 7)'),
    bbox: z.string().optional().describe('Optional lat0,lon0,lat1,lon1 area')
  },
  async ({ days, bbox }) => stormCall('recent', { days, bbox }, 'harvest-window')
);

// ── BC Coast Workable Sea Days (18 ECCC moored buoys, late 1980s+ incl. DFO MEDS archive) — same key as Storm-Day ──
const SEA_ID = z.string().optional().describe('ECCC buoy id, e.g. "46146" Halibut Bank, "46206" La Perouse Bank, "46131" Sentry Shoal (list via sea_days_buoy without args → error lists ids)');
server.tool(
  'sea_days_buoy',
  'BC Coast Workable Sea Days: for one ECCC moored buoy on the BC coast (by id, or nearest to a lat/lon), workable days per month (waves <1.5 m and wind <20 kt in every hourly reading that day) and storm-wave days (waves 4 m+), with 1993–2020 monthly normals, the last 13 months vs normal and this month to date. Use for marine construction weather-delay claims and bid schedules, tug/barge crossing planning, aquaculture boat access, marine insurance. Past buoy conditions only, not a forecast or a go/no-go call, not for navigation or marine safety. Free without a key (20 lookups/day).',
  {
    id: SEA_ID,
    lat: z.number().optional().describe('Latitude (instead of id → nearest buoy)'),
    lon: z.number().optional().describe('Longitude (with lat)')
  },
  async ({ id, lat, lon }) => stormCall('buoy', { id, lat, lon }, 'sea-days')
);

server.tool(
  'sea_days_month',
  'BC Coast Workable Sea Days: every day of one month at one BC buoy with max/mean significant wave height, max wind (kt), workable and storm-wave flags and data source, plus month totals vs normal and the longest workable run. Needs a Workable Sea Days Pro key (DRIFTWEST_STORM_KEY).',
  {
    id: SEA_ID,
    lat: z.number().optional().describe('Latitude (instead of id)'),
    lon: z.number().optional().describe('Longitude'),
    ym: z.string().optional().describe('Month YYYY-MM (default latest)')
  },
  async ({ id, lat, lon, ym }) => stormCall('month', { id, lat, lon, ym }, 'sea-days')
);

server.tool(
  'sea_days_history',
  'BC Coast Workable Sea Days: full monthly record for one BC buoy (late 1980s to now via the DFO MEDS archive; some buoys start later; older buoy data are preliminary and buoys have moved over the years): workable and storm-wave days, days with data, vs normal; optionally one calendar month across years (e.g. every December). Needs a Workable Sea Days Pro key (DRIFTWEST_STORM_KEY).',
  {
    id: SEA_ID,
    lat: z.number().optional().describe('Latitude (instead of id)'),
    lon: z.number().optional().describe('Longitude'),
    from: z.number().int().optional().describe('First year'),
    to: z.number().int().optional().describe('Last year'),
    month: z.number().int().min(1).max(12).optional().describe('Only this calendar month')
  },
  async ({ id, lat, lon, from, to, month }) => stormCall('history', { id, lat, lon, from, to, month }, 'sea-days')
);

server.tool(
  'sea_days_recent',
  'BC Coast Workable Sea Days: the last 1–31 days at all 18 BC buoys, each day with max wave height, max wind, workable and storm-wave flags. "Where could boats work this week." Needs a Workable Sea Days Pro key (DRIFTWEST_STORM_KEY).',
  {
    days: z.number().int().min(1).max(31).optional().describe('How many recent days (default 7)')
  },
  async ({ days }) => stormCall('recent', { days }, 'sea-days')
);

// ── BC Whale Strike-Risk Grid (driftwest.xyz/whale-risk.html) ──
const WHALE_LOC = {
  lat: z.number().optional().describe('Latitude on the BC coast, 46.7 to 54.9'),
  lon: z.number().optional().describe('Longitude, -138.2 to -122.3'),
  cell: z.string().optional().describe('Grid cell id "gx_gy" from an earlier result (instead of lat/lon)'),
  date: z.string().optional().describe('YYYY-MM-DD to test which 2026 SRKW zones are in force (default today)')
};
server.tool(
  'whale_risk_point',
  'BC Whale Strike-Risk Grid: for the ~5 km cell at a BC coast lat/lon, modelled large-whale (humpback + fin) and humpback density per 100 km² from DFO PRISMM 2018 surveys, how many times the inshore coast median that is, coast percentile, the 2026 Southern Resident killer whale zones the cell sits in (1,000 m approach area, Saturna/Pender closures, Swiftsure/Nitinat 10-knot zones) and whether each is in force, and the nearest wave buoy. Flags DFO model seams. Use for ship route and speed planning, Marine Mammal Management Plans, strike-risk ESG reporting. Baseline model, not live whale positions. Free without a key (20 lookups/day).',
  WHALE_LOC,
  async ({ lat, lon, cell, date }) => stormCall('point', { lat, lon, cell, date }, 'whale-risk')
);
server.tool(
  'whale_risk_cell',
  'BC Whale Strike-Risk Grid full cell card: humpback, fin, Dall\'s and harbour porpoise density per 100 km², × inshore median, × region median, coast percentile and DFO CV; by-month season curves (humpback, fin, porpoises, killer whale) from clean-licence sightings; zones with rules and dates; clean-licence GBIF sightings within radius_km (latest 15 with licence + rights holder); nearest sea-days buoy. Needs a Whale Strike-Risk Pro key (DRIFTWEST_STORM_KEY).',
  { ...WHALE_LOC, radius_km: z.number().min(0).max(50).optional().describe('Sightings radius around the cell centre, km (default 10)') },
  async ({ lat, lon, cell, date, radius_km }) => stormCall('cell', { lat, lon, cell, date, radius_km }, 'whale-risk')
);
server.tool(
  'whale_risk_grid',
  'BC Whale Strike-Risk Grid: every 5 km cell in a bounding box (route corridor or EA study area, up to 2,500 cells) with large-whale density, × median, percentile, per-species [per_100km2, x_median, cv], zone ids with active flag and clean sighting counts. Needs a Whale Strike-Risk Pro key (DRIFTWEST_STORM_KEY).',
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "53.2,-129.6,53.7,-128.9" (Wright Sound / Douglas Channel)'),
    date: z.string().optional().describe('YYYY-MM-DD for zone active flags (default today)')
  },
  async ({ bbox, date }) => stormCall('grid', { bbox, date }, 'whale-risk')
);
server.tool(
  'whale_risk_sightings',
  'BC Whale Strike-Risk Grid: clean-licence (CC0 / CC BY) cetacean sightings from GBIF near a point or in a bbox, by year, each with species, date, licence, rights holder and GBIF link. Non-commercial datasets are excluded unless the publisher has given permission (each record carries its credit; see /sources), so counts are a subset of all reports. Sightings follow observer effort (where people watch and photograph whales), not whale abundance; the risk ranking comes from DFO PRISMM survey models, not sightings. Needs a Whale Strike-Risk Pro key (DRIFTWEST_STORM_KEY).',
  {
    lat: z.number().optional().describe('Latitude (with lon + radius_km)'),
    lon: z.number().optional().describe('Longitude'),
    radius_km: z.number().min(1).max(100).optional().describe('Radius km (default 25)'),
    bbox: z.string().optional().describe('Instead of lat/lon: lat0,lon0,lat1,lon1'),
    species: z.enum(['humpback', 'fin', 'dalls', 'harbour', 'killer', 'grey', 'minke', 'blue', 'sperm', 'white_sided_dolphin', 'rissos_dolphin', 'other']).optional(),
    from: z.string().optional().describe('From date YYYY-MM-DD'),
    to: z.string().optional().describe('To date YYYY-MM-DD'),
    limit: z.number().int().min(1).max(2000).optional().describe('Max records (default 500)')
  },
  async (a) => stormCall('sightings', a, 'whale-risk')
);
server.tool(
  'whale_risk_anomaly',
  'BC Whale Strike-Risk Grid: whale sightings vs normal, from Happywhale photo-ID records plus clean-licence GBIF sightings. Point mode (lat, lon, radius_km): encounters per year around the spot, expected encounters from the spot\'s 2015–2024 share of the coast total, x_normal (1 = normal share, which cancels coast-wide growth in observers) and local_mix (species share vs its normal share there, a second effort check). Bbox mode (bbox, year): the same per 5 km cell for one year. Species humpback, grey or all. Encounter = one day per ~1 km spot, not animals. Sightings follow observer effort, not abundance; low_count flags noise. Needs a Whale Strike-Risk Pro key (DRIFTWEST_STORM_KEY).',
  {
    lat: z.number().optional().describe('Latitude (point mode, with lon)'),
    lon: z.number().optional().describe('Longitude'),
    radius_km: z.number().min(2).max(50).optional().describe('Point mode radius km (default 10)'),
    from: z.number().int().optional().describe('Point mode: first year to list (default 2010)'),
    bbox: z.string().optional().describe('Bbox mode instead of lat/lon: lat0,lon0,lat1,lon1'),
    year: z.number().int().optional().describe('Bbox mode year (default latest)'),
    species: z.enum(['humpback', 'grey', 'all']).optional().describe('Default humpback')
  },
  async (a) => stormCall('anomaly', a, 'whale-risk')
);
server.tool(
  'whale_risk_arrival',
  'BC Whale Strike-Risk Grid: humpback season dates per BC coast area (Haro Strait, Victoria, Swiftsure, south and north Strait of Georgia, Johnstone Strait, Wright Sound/Douglas Channel), from Happywhale photo-ID plus clean-licence GBIF sightings. Each year: arrive (10th percentile date), peak (median), depart (90th percentile) and days earlier/later than the 2015–2024 normal. No area = every area with its normal and latest year; area = every year. Dates follow when people are on the water, so compare years with each other rather than reading them as true migration dates. Needs a Whale Strike-Risk Pro key (DRIFTWEST_STORM_KEY).',
  {
    area: z.enum(['haro', 'victoria', 'swiftsure', 'georgia_south', 'georgia_north', 'johnstone', 'wright']).optional().describe('Area id (omit for all areas)')
  },
  async ({ area }) => stormCall('arrival', { area }, 'whale-risk')
);

// ── BC Coast Marine Heatwave Days (driftwest.xyz/marine-heat.html) ──
const HEAT_LOC = {
  lat: z.number().optional().describe('Latitude on the BC coast, 48.0 to 55.05'),
  lon: z.number().optional().describe('Longitude, -134.0 to -122.45'),
  spot: z.enum(['baynes', 'okeover', 'desolation', 'haro', 'georgia', 'juandefuca', 'laperouse', 'barkley', 'clayoquot', 'nootka', 'quatsino', 'broughton', 'johnstone', 'qcsound', 'hecate', 'rupert', 'haidagwaii']).optional().describe('Named place instead of lat/lon (Baynes Sound, Okeover, Haro Strait, La Perouse Bank, Broughton Archipelago, ...)'),
  cell: z.string().optional().describe('Grid cell id "row_col" from an earlier result')
};
server.tool(
  'marine_heat_point',
  'BC Coast Marine Heatwave Days: for the 5 km satellite ocean cell at a BC coast lat/lon (or a named spot like Baynes Sound, Haro Strait, La Perouse Bank), the latest daily sea surface temperature, its anomaly vs the cell\'s 2003–2025 normal, the 90th-percentile heatwave threshold, whether it is in a marine heatwave now (Hobday definition: 5+ days above threshold) and its category, the current hot streak, heatwave days this year vs the normal per year, and the nearest wave buoy. NOAA Coral Reef Watch CoralTemp SST, 2003+, updated daily. Use for shellfish lease, salmon farm, fishing-ground and EA heat-stress context. Surface (satellite skin) only, not farm water temperature or a mortality forecast. Free without a key (20 lookups/day).',
  HEAT_LOC,
  async ({ lat, lon, spot, cell }) => stormCall('point', { lat, lon, spot, cell }, 'marine-heat')
);
server.tool(
  'marine_heat_cell',
  'BC Coast Marine Heatwave Days full cell card: heatwave days, strong+ days, events, mean and max SST anomaly and worst category for every year since 2003, the last 24 months, the last 10 heatwave events with dates and peak anomaly, today\'s status and the normal heatwave days per year. Needs a Marine Heat Pro key (DRIFTWEST_STORM_KEY).',
  HEAT_LOC,
  async ({ lat, lon, spot, cell }) => stormCall('cell', { lat, lon, spot, cell }, 'marine-heat')
);
server.tool(
  'marine_heat_history',
  'BC Coast Marine Heatwave Days: monthly record for one cell since 2003 (heatwave days, strong days, mean SST, anomaly, max anomaly) plus the normal heatwave days for each calendar month. Optional from/to YYYY-MM. Needs a Marine Heat Pro key (DRIFTWEST_STORM_KEY).',
  { ...HEAT_LOC, from: z.string().optional().describe('First month YYYY-MM (default 2003-01)'), to: z.string().optional().describe('Last month YYYY-MM') },
  async ({ lat, lon, spot, cell, from, to }) => stormCall('history', { lat, lon, spot, cell, from, to }, 'marine-heat')
);
server.tool(
  'marine_heat_grid',
  'BC Coast Marine Heatwave Days: every 5 km ocean cell in a bounding box (up to 2,500 cells) for the latest day (heatwave flag, category, anomaly, SST), one month (month=YYYY-MM: heatwave days, strong days, anomaly) or one year (year=YYYY). Map a farm tenure area, a bay or a fishing ground. Needs a Marine Heat Pro key (DRIFTWEST_STORM_KEY).',
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "49.3,-125.0,49.8,-124.4" (Baynes Sound / Lambert Channel)'),
    month: z.string().optional().describe('YYYY-MM for a month grid'),
    year: z.number().int().optional().describe('Year for a yearly grid')
  },
  async ({ bbox, month, year }) => stormCall('grid', { bbox, month, year }, 'marine-heat')
);

// ── Alberta River Low-Flow Days (driftwest.xyz/river-lowflow.html) ──
const RIVER_LOC = {
  id: z.string().optional().describe('Water Survey of Canada station number, e.g. 05BH004 (Bow at Calgary), 11AA005 (Milk at Milk River), 05AD007 (Oldman near Lethbridge)'),
  lat: z.number().optional().describe('Latitude in Alberta (nearest active gauge with normals)'),
  lon: z.number().optional().describe('Longitude in Alberta')
};
server.tool(
  'river_lowflow_gauge',
  'Alberta River Low-Flow Days: for one ECCC Water Survey gauge (by station number, or nearest to a lat/lon), the latest daily flow class (low = below the gauge\'s own 10th percentile for that date, high = above the 90th, vs 1991–2020, ±7 day window), flow as % of the median, the Q10/Q50/Q90 thresholds in m³/s, low/high streaks, the last 30 days, this year to date and the last 3 years of low-flow and high-flow days vs the normal (~36 a year), plus the regulated flag and the uncounted gap between HYDAT and the real-time archive. HYDAT 1976–2025 stitched to archived real-time data, updated daily. Use for irrigation and water-licence cut-off risk, frac-water diversions, water transfers, ag lending and municipal restrictions. A flow record, not a shortage advisory. Free without a key (20 lookups/day).',
  RIVER_LOC,
  async ({ id, lat, lon }) => stormCall('gauge', { id, lat, lon }, 'river-lowflow')
);
server.tool(
  'river_lowflow_now',
  'Alberta River Low-Flow Days: province summary for the latest day — how many reporting gauges are below their 10th percentile, normal or above the 90th, by river basin (Bow, Oldman, Milk, Red Deer, North Saskatchewan, Athabasca, Peace, ...), and the list of gauges in low flow now with % of median and streak. Free without a key.',
  {},
  async () => stormCall('now', {}, 'river-lowflow')
);
server.tool(
  'river_lowflow_history',
  'Alberta River Low-Flow Days: monthly low-flow and high-flow day counts for one gauge since 1976 (with ice and estimated days, median % of median, source), yearly totals vs the 1991–2020 normal and the 5 years with the most low-flow days. Optional from/to YYYY-MM. Needs a River Low-Flow Pro key (DRIFTWEST_STORM_KEY).',
  { ...RIVER_LOC, from: z.string().optional().describe('First month YYYY-MM (default 1976-01)'), to: z.string().optional().describe('Last month YYYY-MM') },
  async ({ id, lat, lon, from, to }) => stormCall('history', { id, lat, lon, from, to }, 'river-lowflow')
);
server.tool(
  'river_lowflow_year',
  'Alberta River Low-Flow Days: every Alberta gauge ranked by low-flow days for one year (or month=YYYY-MM for one month), optionally one WSC basin (05A Oldman/South Sask, 05B Bow, 05C Red Deer, 05D/05E N Sask, 07A-07D Athabasca, 07F-07J Peace, 11A Milk), with high-flow days, days counted and the gauge\'s normal. Needs a River Low-Flow Pro key (DRIFTWEST_STORM_KEY).',
  {
    year: z.number().int().optional().describe('Year, 1976 to now (default latest)'),
    month: z.string().optional().describe('YYYY-MM for one month instead of a year'),
    basin: z.string().optional().describe('WSC sub-drainage code like 05A, 05B, 11A')
  },
  async ({ year, month, basin }) => month ? stormCall('month', { month, basin }, 'river-lowflow') : stormCall('year', { year, basin }, 'river-lowflow')
);
server.tool(
  'river_lowflow_recent',
  'Alberta River Low-Flow Days: daily flow class (low / normal / high) and % of median for one gauge, up to the last 3 years (HYDAT then real-time, flagged). No raw discharge. Needs a River Low-Flow Pro key (DRIFTWEST_STORM_KEY).',
  { ...RIVER_LOC, days: z.number().int().min(1).max(1100).optional().describe('Days back (default 90)') },
  async ({ id, lat, lon, days }) => stormCall('recent', { id, lat, lon, days }, 'river-lowflow')
);

// ── BC Burn-Scar Hazard Grid (driftwest.xyz/burn-scar.html) ──
const BURN_LOC = {
  lat: z.number().optional().describe('Latitude in BC, 48.0 to 60.0'),
  lon: z.number().optional().describe('Longitude in BC, -139.5 to -114.0'),
  cell: z.number().int().optional().describe('Cell id (row*520+col on the 0.05° BC grid) instead of lat/lon')
};
const BURN_NOTE = ' Screening only: dNBR burn severity is not a debris-flow, landslide or flood probability or a hazard assessment.';
server.tool(
  'burn_scar_point',
  'BC Burn-Scar Hazard Grid: for the 0.05° cell (~5 x 4 km) at a BC lat/lon, the screening class (none / low / moderate ≥5% / high ≥20% / very high ≥40%), % of the cell burned at moderate-high or high severity in the last 5 fire seasons (our own Sentinel-2 dNBR for every BC Wildfire Service fire ≥20 ha since 2017), % high, % inside a perimeter, number of fires, latest fire year, and the latest daily heavy-rain-on-burn-scar flag (ECCC RDPA 24 h). Use for rail, highway, pipeline and power-line corridors, water intakes, insurance and post-wildfire desk studies. Free without a key (20 lookups/day).' + BURN_NOTE,
  BURN_LOC,
  async ({ lat, lon, cell }) => stormCall('point', { lat, lon, cell }, 'burn-scar')
);
server.tool(
  'burn_scar_now',
  'BC Burn-Scar Hazard Grid: heavy rain on burn scars for the latest day: how many burned cells got ≥25 mm in 24 h (or ≥40 mm in 48 h, level 1) or ≥50 mm (level 2) from ECCC RDPA, the top 10 flagged cells with rain and severity, and flag counts for the last 14 days. Free without a key.' + BURN_NOTE,
  {},
  async () => stormCall('now', {}, 'burn-scar')
);
server.tool(
  'burn_scar_cell',
  'BC Burn-Scar Hazard Grid: full detail for one cell: every fire since 2017 that touched it, with the in-cell severity split (unburned / low / moderate-low / moderate-high / high), in-cell vegetation recovery % since the fire, cell recovery and "unrecovered" share, daily RDPA rain (up to 400 days, archive from 2026-11-07) and every rain-flag day. Needs a Burn-Scar Pro key (DRIFTWEST_STORM_KEY).' + BURN_NOTE,
  { ...BURN_LOC, days: z.number().int().min(1).max(400).optional().describe('Days of rain history (default 30)') },
  async ({ lat, lon, cell, days }) => stormCall('cell', { lat, lon, cell, days }, 'burn-scar')
);
server.tool(
  'burn_scar_fire',
  'BC Burn-Scar Hazard Grid: one BC wildfire by fire number (e.g. 2026-V10755, or V10755 with year) or by a lat/lon inside it: BCWS hectares vs mapped hectares, median dNBR, severity split, % moderate-high+high, recovery %, the Sentinel-2 windows and scene counts used, and every 0.05° cell it covers ranked by % moderate-high+high. Needs a Burn-Scar Pro key (DRIFTWEST_STORM_KEY).' + BURN_NOTE,
  {
    fire: z.string().optional().describe('Fire id like 2026-V10755 or fire number like V10755'),
    year: z.number().int().optional().describe('Fire year when giving a bare fire number'),
    lat: z.number().optional().describe('Or a latitude inside the fire'),
    lon: z.number().optional().describe('Longitude inside the fire')
  },
  async ({ fire, year, lat, lon }) => stormCall('fire', { fire, year, lat, lon }, 'burn-scar')
);
server.tool(
  'burn_scar_corridor',
  'BC Burn-Scar Hazard Grid: screen a linear asset (rail line, highway, pipeline, power line, creek) given as a path of lat,lon points with a buffer: cells touched, how many are moderate / high / very high, the 25 worst cells with recovery and today\'s rain flag, fires involved, and every day rain flags hit the corridor. Needs a Burn-Scar Pro key (DRIFTWEST_STORM_KEY).' + BURN_NOTE,
  {
    path: z.string().describe('"lat,lon;lat,lon;..." 2–500 points, e.g. "49.38,-121.44;50.23,-121.58;50.67,-120.33" (Hope–Lytton–Kamloops)'),
    buffer_km: z.number().min(0.5).max(10).optional().describe('Buffer either side in km (default 2)')
  },
  async ({ path, buffer_km }) => stormCall('corridor', { path, buffer_km }, 'burn-scar')
);
server.tool(
  'burn_scar_grid',
  'BC Burn-Scar Hazard Grid: every burned cell in a bounding box (up to 2,500 cells) with screening class, % moderate-high+high, % high, recovery, unrecovered share, fires and today\'s rain flag. Optional min_pct filter. Needs a Burn-Scar Pro key (DRIFTWEST_STORM_KEY).' + BURN_NOTE,
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "49.8,-121.7,50.3,-121.0" (Fraser Canyon)'),
    min_pct: z.number().min(0).max(100).optional().describe('Only cells with at least this % moderate-high+high')
  },
  async ({ bbox, min_pct }) => stormCall('grid', { bbox, min_pct }, 'burn-scar')
);

// ── Western Canada Snow-Cover Days (driftwest.xyz/snow-days.html) ──
const SNOW_LOC = {
  lat: z.number().optional().describe('Latitude in BC or Alberta, 48.0 to 60.2'),
  lon: z.number().optional().describe('Longitude in BC or Alberta, -139.6 to -109.5'),
  site: z.string().optional().describe('Named site id from snow_days_sites instead of lat/lon, e.g. calgary, medicine-hat, revelstoke, big-white, sun-peaks, lake-louise'),
  cell: z.number().int().optional().describe('IMS 4 km cell id (integer from a previous answer) instead of lat/lon')
};
const SNOW_NOTE = ' Snow-COVER days from the NOAA/USNIC IMS 4 km yes/no snow map: not snowfall, depth or snowpack (SWE), and coarse in valleys and on the coast.';
server.tool(
  'snow_days_point',
  'Western Canada Snow-Cover Days: for the 4 km land cell at a BC/Alberta lat/lon (or a named site), whether there is snow on the ground on the latest day, the current snow or bare streak and since when, the normal chance of snow on this date, and this season\'s snow-cover days so far (season = Aug 1 to Jul 31) vs the 2004/05–2024/25 normal to the same date. Daily since Feb 2004. Use for snow-removal bids and seasonal contracts, winter grazing vs hay, winter-wheat winterkill exposure, ski-hill openings and winter-road planning. Free without a key (20 lookups/day).' + SNOW_NOTE,
  SNOW_LOC,
  async ({ lat, lon, site, cell }) => stormCall('point', { lat, lon, site, cell }, 'snow-days')
);
server.tool(
  'snow_days_region',
  'Western Canada Snow-Cover Days: share of BC, Alberta or both provinces\' land snow-covered each day (last N days, up to 400) vs the normal share for the date, plus the mean snow-cover days per cell to the same date for every season since 2004/05 (and full-season totals). Shows how this season ranks, e.g. against the 2023/24 El Niño winter. Free without a key.' + SNOW_NOTE,
  { region: z.enum(['all', 'BC', 'AB']).optional().describe('all (default), BC or AB'), days: z.number().int().min(1).max(400).optional().describe('Days of daily share (default 120)') },
  async ({ region, days }) => stormCall('region', { region, days }, 'snow-days')
);
server.tool(
  'snow_days_sites',
  'Western Canada Snow-Cover Days: ~58 named BC and Alberta towns and ski hills (Calgary, Edmonton, Medicine Hat, Kamloops, Revelstoke, Prince George, Big White, Sun Peaks, Whistler, Lake Louise, ...) with today\'s snow/bare state, streak and season-to-date snow-cover days vs normal. Free without a key.' + SNOW_NOTE,
  { kind: z.enum(['city', 'town', 'ski']).optional().describe('Only cities, towns or ski hills') },
  async ({ kind }) => stormCall('sites', { kind }, 'snow-days')
);
server.tool(
  'snow_days_cell',
  'Western Canada Snow-Cover Days: full card for one 4 km cell: today\'s state, this season by month vs normal, the normal season total, and every season since 2004/05 with snow-cover days (full season and to the same date), first snow, last snow and the longest snow-free stretch between Nov 1 and Mar 31. Needs a Snow Pro key (DRIFTWEST_STORM_KEY).' + SNOW_NOTE,
  SNOW_LOC,
  async ({ lat, lon, site, cell }) => stormCall('cell', { lat, lon, site, cell }, 'snow-days')
);
server.tool(
  'snow_days_history',
  'Western Canada Snow-Cover Days: monthly snow-cover day counts for one cell since Feb 2004 (optional from/to YYYY-MM), each with the cell\'s normal days for that month, plus the normal by calendar month. Needs a Snow Pro key (DRIFTWEST_STORM_KEY).' + SNOW_NOTE,
  { ...SNOW_LOC, from: z.string().optional().describe('First month YYYY-MM'), to: z.string().optional().describe('Last month YYYY-MM') },
  async ({ lat, lon, site, cell, from, to }) => stormCall('history', { lat, lon, site, cell, from, to }, 'snow-days')
);
server.tool(
  'snow_days_daily',
  'Western Canada Snow-Cover Days: daily snow (1) / bare (0) series for one cell between two dates (max 400 days, default the last 60), each day with the normal chance of snow cover for that date. Needs a Snow Pro key (DRIFTWEST_STORM_KEY).' + SNOW_NOTE,
  { ...SNOW_LOC, from: z.string().optional().describe('YYYY-MM-DD'), to: z.string().optional().describe('YYYY-MM-DD (default latest)') },
  async ({ lat, lon, site, cell, from, to }) => stormCall('days', { lat, lon, site, cell, from, to }, 'snow-days')
);
server.tool(
  'snow_days_stretches',
  'Western Canada Snow-Cover Days: every snow-free (bare) stretch of at least N days between Nov 1 and Mar 31 of a season for one cell, with the normal chance of snow over those days (high = unusual), winter bare days vs normal, and whether the latest stretch is still going. Use for winter-grazing, winterkill and "no pushes" claims and alerts. Needs a Snow Pro key (DRIFTWEST_STORM_KEY).' + SNOW_NOTE,
  { ...SNOW_LOC, season: z.number().int().optional().describe('Season by first year, e.g. 2023 = winter 2023/24 (default current)'), min: z.number().int().min(1).max(150).optional().describe('Minimum stretch length in days (default 3)') },
  async ({ lat, lon, site, cell, season, min }) => stormCall('stretches', { lat, lon, site, cell, season, min }, 'snow-days')
);
server.tool(
  'snow_days_grid',
  'Western Canada Snow-Cover Days: every 4 km land cell in a bounding box (up to 2,500 cells): today (snow 0/1, season-to-date days, normal to date, streak, normal chance today), one month (month=YYYY-MM: snow days vs normal) or one season (season=YYYY: days to the same date vs normal, and the full-season total). Needs a Snow Pro key (DRIFTWEST_STORM_KEY).' + SNOW_NOTE,
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "50.8,-114.3,51.3,-113.8" (Calgary)'),
    month: z.string().optional().describe('YYYY-MM for one month'),
    season: z.number().int().optional().describe('Season by first year, e.g. 2023 for 2023/24')
  },
  async ({ bbox, month, season }) => stormCall('grid', { bbox, month, season }, 'snow-days')
);

// ── BC Floodplain Radar Flood Days (driftwest.xyz/flood-days.html) ──
const FLOOD_LOC = {
  lat: z.number().optional().describe('Latitude in a southern BC floodplain, 48.9 to 50.6'),
  lon: z.number().optional().describe('Longitude, -123.4 to -118.2'),
  cell: z.number().int().optional().describe('100 m cell id (integer from a previous answer) instead of lat/lon')
};
const FLOOD_NOTE = ' OBSERVED flood days from Sentinel-1 radar passes every 2–6 days: floods between passes, water under trees or among buildings are missed; wet snow or smooth ground can read as water. Not a floodplain map or hazard designation.';
const FLOOD_PERIOD = {
  from: z.string().optional().describe('First month YYYY-MM (default: last 12 months)'),
  to: z.string().optional().describe('Last month YYYY-MM'),
  year: z.number().int().optional().describe('Or one calendar year, e.g. 2021')
};
server.tool(
  'flood_days_point',
  'BC Floodplain Radar Flood Days: for the 100 m valley-floor cell at a lat/lon in the Fraser Valley, Sumas Prairie, Fraser Delta, Pitt Meadows, Squamish, Pemberton, Merritt/Nicola, Princeton, Keremeos, Oliver or Grand Forks: days seen under water by Sentinel-1 radar in the last 12 months vs the cell\'s 2017–2025 normal, flood events that touched it since 2017, the last date it was seen under water, what the latest pass saw, land cover and radar confidence. Use for farm insurance, ag lending, appraisal and due diligence, rail/pipeline/highway crossings and dike planning. Free without a key (20 lookups/day).' + FLOOD_NOTE,
  FLOOD_LOC,
  async ({ lat, lon, cell }) => stormCall('point', { lat, lon, cell }, 'flood-days')
);
server.tool(
  'flood_days_areas',
  'BC Floodplain Radar Flood Days: the 15 tracked southern BC floodplain areas (valley-floor km², gauges) with the latest Sentinel-1 pass: share of cells under water vs the usual share for the month, km² wet, events since 2017 and the biggest one. Free without a key.' + FLOOD_NOTE,
  {},
  async () => stormCall('areas', {}, 'flood-days')
);
server.tool(
  'flood_days_events',
  'BC Floodplain Radar Flood Days: detected flood events since 2017 (e.g. the November 2021 atmospheric river at Sumas Prairie) with area, dates, passes, peak km² under water, km² above normal, maximum extent km² and whether it is ongoing. Filter by area id or year; sort by size (default) or date. Free without a key.' + FLOOD_NOTE,
  {
    area: z.string().optional().describe('Area id: sumas, chilliwack, mission, langley, pitt, delta, hope, squamish, pemberton, merritt, nicola, princeton, keremeos, grandforks, oliver'),
    year: z.number().int().optional().describe('Events starting in this year'),
    sort: z.enum(['size', 'date']).optional().describe('size (default) or date'),
    limit: z.number().int().min(1).max(500).optional().describe('Max events (default 50)')
  },
  async ({ area, year, sort, limit }) => stormCall('events', { area, year, sort, limit }, 'flood-days')
);
server.tool(
  'flood_days_cell',
  'BC Floodplain Radar Flood Days: full flood history for one 100 m cell: flood days and observed days for every month since Jan 2017 with expected flood days from the cell\'s normal, totals by year and season with anomalies, the normal share by calendar month, every date it was seen under water (with % of the cell), and every flood event that reached it. Needs a Flood Days Pro key (DRIFTWEST_STORM_KEY).' + FLOOD_NOTE,
  FLOOD_LOC,
  async ({ lat, lon, cell }) => stormCall('cell', { lat, lon, cell }, 'flood-days')
);
server.tool(
  'flood_days_parcel',
  'BC Floodplain Radar Flood Days: flood history for a parcel or farm given as a polygon, a bounding box, or a point + radius: tracked hectares, mean flood days per hectare per year vs expected, share of the parcel ever wet, and every flood event with how much of the parcel it covered. Built for insurers, lenders, appraisers and buyers. Needs a Flood Days Pro key (DRIFTWEST_STORM_KEY).' + FLOOD_NOTE,
  {
    polygon: z.string().optional().describe('"lat,lon;lat,lon;..." polygon vertices (3–400)'),
    bbox: z.string().optional().describe('Or lat0,lon0,lat1,lon1'),
    lat: z.number().optional().describe('Or a centre latitude (with radius_m)'),
    lon: z.number().optional().describe('Centre longitude'),
    radius_m: z.number().min(50).max(3000).optional().describe('Radius in metres around lat/lon (default 250)'),
    ...FLOOD_PERIOD
  },
  async (a) => stormCall('parcel', a, 'flood-days')
);
server.tool(
  'flood_days_corridor',
  'BC Floodplain Radar Flood Days: screen a rail line, highway, pipeline or dike as a path of lat,lon points with a buffer (metres): km of the corridor over tracked floodplain, flood days per hectare by year, and every flood event with the km of corridor that had water within the buffer. Needs a Flood Days Pro key (DRIFTWEST_STORM_KEY).' + FLOOD_NOTE,
  {
    path: z.string().describe('"lat,lon;lat,lon;..." 2–500 points, e.g. "49.03,-122.35;49.05,-122.10;49.10,-121.95" (Hwy 1 across Sumas Prairie)'),
    buffer_m: z.number().min(50).max(2000).optional().describe('Buffer either side in metres (default 200)'),
    ...FLOOD_PERIOD
  },
  async (a) => stormCall('corridor', a, 'flood-days')
);
server.tool(
  'flood_days_event',
  'BC Floodplain Radar Flood Days: one flood event by id (e.g. sumas-2021-11-16, from flood_days_events): pass-by-pass water share and km² around the event, peak and above-normal km², maximum extent, river gauge peaks (ratio to the median annual maximum and rank among annual maxima, Water Survey of Canada) and ECCC RDPA rain where archived. cells=true adds every flooded 100 m cell (lat/lon). Needs a Flood Days Pro key (DRIFTWEST_STORM_KEY).' + FLOOD_NOTE,
  { id: z.string().describe('Event id like sumas-2021-11-16'), cells: z.boolean().optional().describe('Include every flooded cell') },
  async ({ id, cells }) => stormCall('event', { id, cells: cells ? 1 : undefined }, 'flood-days')
);
server.tool(
  'flood_days_grid',
  'BC Floodplain Radar Flood Days: every tracked 100 m cell in a bounding box (up to 50,000) with flood days, observed days and expected flood days for a period (default last 12 months; from/to YYYY-MM or year), often-wet flag and radar confidence. Optional min_days filter. Needs a Flood Days Pro key (DRIFTWEST_STORM_KEY).' + FLOOD_NOTE,
  {
    bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "49.0,-122.3,49.08,-122.1" (Sumas Prairie)'),
    min_days: z.number().min(0).max(400).optional().describe('Only cells with at least this many flood days'),
    ...FLOOD_PERIOD
  },
  async (a) => stormCall('grid', a, 'flood-days')
);

// ── Salish Sea Storm-Surge Days (driftwest.xyz/storm-surge.html) ──
const SURGE_LOC = {
  id: z.string().optional().describe('NOAA gauge id: 9449424 Cherry Point (White Rock/Delta), 9449880 Friday Harbor (Sidney), 9444090 Port Angeles (Victoria), 9443090 Neah Bay (Sooke), 9442396 La Push (Tofino, far), 9450460 Ketchikan (Prince Rupert, far), 9444900 Port Townsend, 9447130 Seattle, 9445958 Bremerton, 9446484 Tacoma, 9441102 Westport'),
  place: z.string().optional().describe('Or a BC place slug: white-rock, crescent-beach, boundary-bay, tsawwassen, richmond, ladner, sidney, oak-bay, salt-spring, victoria, esquimalt, metchosin, sooke, port-renfrew, ucluelet, tofino, prince-rupert, lax-kwalaams'),
  lat: z.number().optional().describe('Or a lat (nearest gauge)'),
  lon: z.number().optional().describe('With lat')
};
const SURGE_NOTE = ' Surge = observed minus NOAA predicted tide; surge day = any hour >= 30 cm, high-water day = any hour >= 30 cm above MHHW (normal high tide); cm above MHHW; PST days; normal 1996–2025. Open US NOAA gauges nearest BC shores (not CHS gauges). Recent days NOAA preliminary (provisional). Past water levels, not a flood forecast or warning.';
server.tool(
  'surge_days_gauge',
  'Salish Sea Storm-Surge Days: one tide gauge near the BC coast (by gauge id, BC place like white-rock/victoria/tofino, or nearest to lat/lon): monthly normals of storm-surge days and high-water days with record peaks, storm season (Oct–Mar) to date vs the same window every year since 1996 with rank, the last 13 months vs normal, and the next 30 days of predicted high tides with king-tide flags. For diking authorities, ports, marinas, insurers and sea-level-rise reports. Free without a key (20 lookups/day).' + SURGE_NOTE,
  SURGE_LOC,
  async (a) => stormCall('gauge', a, 'surge-days')
);
server.tool(
  'surge_days_now',
  'Salish Sea Storm-Surge Days: the last 1–14 days at all 11 gauges (Cherry Point, Friday Harbor, Port Angeles, Neah Bay, La Push, Ketchikan + Puget Sound/outer-coast references): max surge, peak water above MHHW, surge and high-water day flags. Is the water running high right now? Free without a key.' + SURGE_NOTE,
  { days: z.number().int().min(1).max(14).optional().describe('Days back (default 7)') },
  async ({ days }) => stormCall('now', { days }, 'surge-days')
);
server.tool(
  'surge_days_kingtides',
  'Salish Sea Storm-Surge Days: forward king-tide calendar for a gauge: predicted daily high tide (cm above MHHW), king-tide flag (>= the gauge\'s 1996–2025 95th percentile of daily highs) and how much surge would put water 30 cm over MHHW. Free: 30 days; Pro key: up to 400 days. king_only=true lists just the king-tide days.' + SURGE_NOTE,
  { ...SURGE_LOC, days: z.number().int().min(1).max(400).optional().describe('Days ahead (free max 30)'), king_only: z.boolean().optional().describe('Only king-tide days') },
  async ({ king_only, ...a }) => stormCall('kingtides', { ...a, king_only: king_only ? 1 : undefined }, 'surge-days')
);
server.tool(
  'surge_days_month',
  'Salish Sea Storm-Surge Days: every day of one month at one gauge (max/mean surge, peak water above MHHW and when, predicted high, flags, provisional) with the month summary vs normal and rank among all years since 1996. Needs a Storm-Surge Days Pro key (DRIFTWEST_STORM_KEY).' + SURGE_NOTE,
  { ...SURGE_LOC, ym: z.string().optional().describe('YYYY-MM (default: current month)') },
  async (a) => stormCall('month', a, 'surge-days')
);
server.tool(
  'surge_days_window',
  'Salish Sea Storm-Surge Days: any calendar window (e.g. Nov 15–30, may wrap New Year) at one gauge in every year since 1996: surge days, high-water days, median daily surge and peak water per year, plus the target year vs the 1996–2025 median, the previous record and its rank. The way to say "worst late November on record". Needs a Storm-Surge Days Pro key (DRIFTWEST_STORM_KEY).' + SURGE_NOTE,
  { ...SURGE_LOC, from: z.string().describe('MM-DD start, e.g. 11-15'), to: z.string().describe('MM-DD end, e.g. 11-30'), year: z.number().int().optional().describe('Target year (default latest)') },
  async (a) => stormCall('window', a, 'surge-days')
);
server.tool(
  'surge_days_seasons',
  'Salish Sea Storm-Surge Days: every storm season (Oct 1–Mar 31) since 1996-97 at one gauge with surge days, high-water days, peak water and day, peak surge, rank, and the season normal. Needs a Storm-Surge Days Pro key (DRIFTWEST_STORM_KEY).' + SURGE_NOTE,
  SURGE_LOC,
  async (a) => stormCall('seasons', a, 'surge-days')
);
server.tool(
  'surge_days_hours',
  'Salish Sea Storm-Surge Days: hourly observed water, predicted tide and surge (m, datum MHHW, UTC) at one gauge for up to 31 days, verified or provisional per hour. Needs a Storm-Surge Days Pro key (DRIFTWEST_STORM_KEY).' + SURGE_NOTE,
  { ...SURGE_LOC, from: z.string().describe('YYYY-MM-DD (UTC)'), to: z.string().optional().describe('YYYY-MM-DD, max 31 days after from') },
  async (a) => stormCall('hours', a, 'surge-days')
);

// ── BC Coast Algal Bloom Days (driftwest.xyz/bloom-days.html) ──
const BLOOM_LOC = {
  lat: z.number().optional().describe('Latitude (BC coast 48.0–55.0)'),
  lon: z.number().optional().describe('Longitude (-134.0 to -122.5)'),
  cell: z.string().optional().describe('Or a 4 km cell id row_col from an earlier answer')
};
const BLOOM_NOTE = ' Bloom day = clear satellite day with chlorophyll-a above the 4 km cell\'s own day-of-year 90th percentile (2012–2025 base; ~10% of clear days by design). NOAA STAR/CoastWatch VIIRS (S-NPP Science Quality; NOAA-20 NRT for the latest weeks, provisional). Clear days are reported with every count (cloud gaps). CHLOROPHYLL IS NOT TOXIN: never use as shellfish-safety, PSP/ASP/DSP or closure information.';
server.tool(
  'bloom_days_point',
  'BC Coast Algal Bloom Days: nearest 4 km water cell to a BC-coast point: last clear day chlorophyll vs its normal and bloom threshold, bloom days in the last 30 days and this year vs the cell\'s normal. For shellfish growers, salmon farms, hatcheries, seafood buyers. Free without a key (20 lookups/day).' + BLOOM_NOTE,
  BLOOM_LOC,
  async (a) => stormCall('point', a, 'bloom-days')
);
server.tool(
  'bloom_days_areas',
  'BC Coast Algal Bloom Days: named regions (Baynes Sound, Strait of Georgia, Fraser plume, Desolation Sound, Barkley/Clayoquot/Nootka, Broughton, Hecate...) and DFO shellfish areas/sub-areas (water within 8 km of licensed shellfish sites) with the latest clear-day bloom share and this year\'s area bloom days vs normal. Also lists licensed shellfish sites when sites_query is set. Free without a key.' + BLOOM_NOTE,
  { kind: z.enum(['region', 'dfo_area', 'dfo_subarea']).optional().describe('Filter areas by kind'), sites_query: z.string().optional().describe('Instead: search DFO-licensed shellfish sites by name or species, e.g. "Baynes" or "scallop"') },
  async ({ kind, sites_query }) => sites_query ? stormCall('sites', { q: sites_query }, 'bloom-days') : stormCall('areas', { kind }, 'bloom-days')
);
server.tool(
  'bloom_days_cell',
  'BC Coast Algal Bloom Days: full card for a 4 km cell: bloom and clear days every year since 2012 (and May–Sep), the last 24 months vs the monthly normal, monthly normals, latest status. Optional from/to (YYYY-MM) switches to the monthly history. Needs a Bloom Days Pro key (DRIFTWEST_STORM_KEY).' + BLOOM_NOTE,
  { ...BLOOM_LOC, from: z.string().optional().describe('YYYY-MM: return monthly history from here instead'), to: z.string().optional().describe('YYYY-MM') },
  async ({ from, to, ...a }) => (from || to) ? stormCall('history', { ...a, from, to }, 'bloom-days') : stormCall('cell', a, 'bloom-days')
);
server.tool(
  'bloom_days_area',
  'BC Coast Algal Bloom Days: one region or DFO shellfish area/sub-area (ids from bloom_days_areas, e.g. baynes, georgia, A14, A14-8): monthly area bloom days vs normal since 2012 and the last 60 days of daily bloom share. Needs a Bloom Days Pro key.' + BLOOM_NOTE,
  { id: z.string().describe('Area id, e.g. baynes, A14, A14-8'), from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM') },
  async (a) => stormCall('area', a, 'bloom-days')
);
server.tool(
  'bloom_days_site',
  'BC Coast Algal Bloom Days: one DFO-licensed shellfish site (id from bloom_days_areas sites_query): water cells within 6 km, monthly mean bloom days per cell vs normal since 2012, and the last 60 days. Needs a Bloom Days Pro key.' + BLOOM_NOTE,
  { id: z.string().describe('DFO facility reference number'), from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM') },
  async (a) => stormCall('site', a, 'bloom-days')
);
server.tool(
  'bloom_days_grid',
  'BC Coast Algal Bloom Days: every 4 km water cell in a bounding box (up to 2,500): for a month, clear days, bloom days, filled bloom days, normal bloom days and median chlorophyll; or for one day in the last ~120 days, chlorophyll, normal and bloom flag. Needs a Bloom Days Pro key.' + BLOOM_NOTE,
  { bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "49.3,-125.0,49.8,-124.4" (Baynes Sound)'), month: z.string().optional().describe('YYYY-MM (default latest)'), day: z.string().optional().describe('YYYY-MM-DD within the last ~120 days') },
  async (a) => stormCall('grid', a, 'bloom-days')
);

// ── Alberta Hail-Likely Days (driftwest.xyz/hail-days.html) ──
const HAIL_LOC = {
  town: z.string().optional().describe('Alberta town or city name, e.g. "Red Deer" (121 places with 1,000+ people)'),
  lat: z.number().optional().describe('Or latitude (48.9 to 56.6)'),
  lon: z.number().optional().describe('Longitude (-120.1 to -109.9)'),
  cell: z.number().int().optional().describe('Or a 0.05° cell id from an earlier answer')
};
const HAIL_NOTE = ' Hail-likely day = >=50 GOES GLM lightning flashes in the ~11 km block (5x5 cells of 0.05°) around the cell that Alberta-local day; strong = >=100. Checked against the Integrated Canadian Hail Database: ~54% of hail-report days are flagged vs ~16% of other storm days (3.4x lift). Normal = 2019–2025 (2018 GLM coverage is thin). HAIL-LIKELY, not hail observed; no hail size. Reports 2005–2024 follow population.';
server.tool(
  'hail_days_point',
  'Alberta Hail-Likely Days: for a town or lat/lon, hail-likely days every summer 2018–present vs the cell\'s 2019–2025 normal and rank in the record, strong days, hail-report days in the ~11 km block and within 30 km by year (2005–2024), postal area (FSA) and the calibration hit rates. For insurers, MGAs, roofers, restoration firms, dealers, crop-hail mutuals. Free without a key (20 lookups/day).' + HAIL_NOTE,
  HAIL_LOC,
  async (a) => stormCall('point', a, 'hail-days')
);
server.tool(
  'hail_days_towns',
  'Alberta Hail-Likely Days: every Alberta town in the grid with hail-likely days for a summer vs its normal (default the latest summer, sorted by how far above normal). Free without a key.' + HAIL_NOTE,
  { year: z.number().int().min(2018).optional().describe('Summer year (default latest)'), min_pop: z.number().int().optional().describe('Only places with at least this population'), sort: z.enum(['vs_normal', 'days', 'population']).optional() },
  async (a) => stormCall('towns', a, 'hail-days')
);
server.tool(
  'hail_days_season',
  'Alberta Hail-Likely Days: every hail-likely day at a town or point in one summer with the ~11 km block flash count, a strong flag, and any hail reports within 15 km that day (size, reference object), plus report days the signal missed. Needs a Hail-Likely Days Pro key (DRIFTWEST_STORM_KEY).' + HAIL_NOTE,
  { ...HAIL_LOC, year: z.number().int().min(2018).optional().describe('Summer year (default latest)') },
  async (a) => stormCall('season', a, 'hail-days')
);
server.tool(
  'hail_days_fsa',
  'Alberta Hail-Likely Days by postal area (FSA, first 3 characters of an Alberta postal code). With fsa: that FSA by year since 2005: mean and worst-cell hail-likely days, days any part was hit, share of area hit, report days, vs normal, plus 2021 population/dwellings. Without fsa: every Alberta FSA for one year (the insurer postal-area table). FSA areas are approximate (nearest FSA centre). Needs a Hail-Likely Days Pro key.' + HAIL_NOTE,
  { fsa: z.string().optional().describe('e.g. T2Z'), year: z.number().int().optional().describe('Year for the all-FSA table (default latest)') },
  async (a) => stormCall('fsa', a, 'hail-days')
);
server.tool(
  'hail_days_reports',
  'Alberta Hail-Likely Days: ground hail reports (Integrated Canadian Hail Database v1.1, 2005–2024) within a radius of a town or point, with time, max diameter (mm), reference object and the lightning block count that day, and report days by year. Needs a Hail-Likely Days Pro key.' + HAIL_NOTE,
  { ...HAIL_LOC, radius_km: z.number().min(1).max(100).optional().describe('Radius (default 30)'), from_year: z.number().int().optional(), to_year: z.number().int().optional() },
  async (a) => stormCall('reports', a, 'hail-days')
);
server.tool(
  'hail_days_grid',
  'Alberta Hail-Likely Days: every 0.05° cell in a bounding box (up to 2,500): hail-likely days, strong days and report days for a year (2005–2017 = reports only), or the 2019–2025 normal, with the cell\'s FSA. Needs a Hail-Likely Days Pro key.' + HAIL_NOTE,
  { bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "50.9,-114.3,51.2,-113.9" (Calgary)'), year: z.string().optional().describe('Year, or "normal" (default)') },
  async (a) => stormCall('grid', a, 'hail-days')
);
server.tool(
  'hail_days_recent',
  'Alberta Hail-Likely Days: the latest days (next-morning alert feed, May 15–Sep 15): count of Alberta cells hail-likely, peak block flashes and where, the towns and FSAs hit. Off-season shows the end of the latest summer. Needs a Hail-Likely Days Pro key.' + HAIL_NOTE,
  { days: z.number().int().min(1).max(60).optional().describe('How many days back (default 7)'), until: z.string().optional().describe('YYYY-MM-DD: end day (default latest)') },
  async (a) => stormCall('recent', a, 'hail-days')
);

// ── Alberta Cold-Calm Wind Drought Hours (driftwest.xyz/wind-drought.html) ──
const WIND_LOC = {
  town: z.string().optional().describe('Alberta town or city name, e.g. "Pincher Creek"'),
  lat: z.number().optional().describe('Or latitude (48.75 to 60)'),
  lon: z.number().optional().describe('Longitude (-120.25 to -109.75)'),
  cell: z.number().int().optional().describe('Or a 0.25° cell id from an earlier answer')
};
const WIND_NOTE = ' Calm hour = ERA5 100 m (hub-height) wind < 4 m/s; cold hour = 2 m temperature < -20 °C (Alberta peak-demand hours); cold-calm = both; lull = unbroken calm run. Winter = Nov–Mar. Normal = 2010–2025 months / 2010-11 to 2024-25 winters. ERA5 is a ~25 km reanalysis (~3 month lag): it smooths mountain-gap winds, so check short-listed sites against a mast. Wind speed, not turbine output. Contains modified Copernicus Climate Change Service information.';
server.tool(
  'wind_drought_point',
  'Alberta Cold-Calm Wind Drought Hours: for a town or lat/lon, the normal-winter calm share of all hours vs of hours below -20 °C (the ratio shows if the wind drops out in the cold), typical and 1-in-10-winter (P90) longest lull, the record lull, rank among Alberta cells, plus the latest winter and month vs normal. For data-centre developers sizing batteries/gas backup, wind and battery developers, PPA buyers and AESO traders. Free without a key (20 lookups/day).' + WIND_NOTE,
  WIND_LOC,
  async (a) => stormCall('point', a, 'wind-drought')
);
server.tool(
  'wind_drought_towns',
  'Alberta Cold-Calm Wind Drought Hours: every Alberta town with its normal-winter calm share, calm share when below -20 °C, the ratio, cold-calm hours per winter, P90 winter lull and record lull. Free without a key.' + WIND_NOTE,
  { min_pop: z.number().int().optional().describe('Only places with at least this population'), sort: z.enum(['calm_when_cold', 'ratio', 'cold_calm', 'lull', 'calm', 'population']).optional() },
  async (a) => stormCall('towns', { ...a, sort: a.sort === 'calm_when_cold' ? undefined : a.sort }, 'wind-drought')
);
server.tool(
  'wind_drought_live',
  'Alberta Cold-Calm Wind Drought Hours live layer: hourly ECCC weather-station obs for the last 1–30 days — per station calm hours (10 m wind < 10 km/h), cold and cold-calm hours, the calm streak right now and last wind/temperature; give lat/lon for the 10 nearest stations. Covers the weeks ERA5 has not reached yet. Free without a key. Data Source: Environment and Climate Change Canada.',
  { days: z.number().int().min(1).max(30).optional().describe('Window (default 7)'), lat: z.number().optional(), lon: z.number().optional() },
  async (a) => stormCall('live', a, 'wind-drought')
);
server.tool(
  'wind_drought_months',
  'Alberta Cold-Calm Wind Drought Hours: monthly series at a place 2010–present: calm, dead-calm (<3 m/s), cold and cold-calm hours, longest lull and longest cold-calm run, mean 100 m wind, min temperature, each vs that month\'s normal. Needs a Wind Drought Hours Pro key (DRIFTWEST_STORM_KEY).' + WIND_NOTE,
  { ...WIND_LOC, from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM') },
  async (a) => stormCall('months', a, 'wind-drought')
);
server.tool(
  'wind_drought_winters',
  'Alberta Cold-Calm Wind Drought Hours: every winter (Nov–Mar) at a place since 2010/11: calm, cold and cold-calm hours, calm share overall and when cold, longest lull, vs normal. Needs a Wind Drought Hours Pro key.' + WIND_NOTE,
  WIND_LOC,
  async (a) => stormCall('winters', a, 'wind-drought')
);
server.tool(
  'wind_drought_lulls',
  'Alberta Cold-Calm Wind Drought Hours: every calm run (lull) of at least min_hours at a place since 2010, with start/end (Alberta time), length, lowest temperature and how many hours were below -20 °C; filter to cold lulls with min_cold_hours. The events to size storage duration or backup against. Needs a Wind Drought Hours Pro key.' + WIND_NOTE,
  { ...WIND_LOC, min_hours: z.number().int().min(24).optional().describe('Minimum lull length (default 48)'), min_cold_hours: z.number().int().optional().describe('Minimum hours below -20 °C inside the lull'), from_year: z.number().int().optional(), to_year: z.number().int().optional() },
  async (a) => stormCall('lulls', a, 'wind-drought')
);
server.tool(
  'wind_drought_sites',
  'Alberta Cold-Calm Wind Drought Hours: site list (up to 25 lat,lon pairs or town names) to a comparison table: normal-winter calm share, calm share when cold, ratio, cold-calm hours, median and P90 winter lull, record lull, P90 cold-calm run, count of 48 h+ lulls with 24+ cold hours, and each site\'s top 3 lulls. Needs a Wind Drought Hours Pro key.' + WIND_NOTE,
  { sites: z.string().describe('Semicolon-separated: "49.5,-113.8;50.6,-111.9;Coronation"'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('sites', a, 'wind-drought')
);
server.tool(
  'wind_drought_grid',
  'Alberta Cold-Calm Wind Drought Hours: every 0.25° cell in a bounding box (up to 2,500): a month (calm/cold/cold-calm hours, lulls, vs normal), a winter, or the winter normal (calm share, when cold, ratio, P90 lull). Needs a Wind Drought Hours Pro key.' + WIND_NOTE,
  { bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "49,-115,51,-110" (southern wind belt)'), month: z.string().optional().describe('YYYY-MM'), winter: z.string().optional().describe('Start year of the winter, e.g. "2023" = Nov 2023–Mar 2024, or "normal" (default)') },
  async (a) => stormCall('grid', a, 'wind-drought')
);
server.tool(
  'wind_drought_province',
  'Alberta Cold-Calm Wind Drought Hours, fleet-wide: by month since 2010, the share of Alberta and of the southern wind belt (Pincher Creek–Medicine Hat) that was calm, the hours when >=80% of the belt was calm at once and the longest such run; or, with from (YYYY-MM-DD), hourly shares for up to 31 days (e.g. the Jan 2024 grid alert). For AESO pool traders and portfolio shape risk. Needs a Wind Drought Hours Pro key.' + WIND_NOTE,
  { from: z.string().optional().describe('YYYY-MM-DD for the hourly view'), days: z.number().int().min(1).max(31).optional().describe('Hourly window length (default 7)') },
  async (a) => stormCall('province', a, 'wind-drought')
);

// ── Alberta Gas Flare Nights (driftwest.xyz/flare-nights.html) ──
const FLARE_LOC = {
  lat: z.number().optional().describe('Latitude (49 to 60)'),
  lon: z.number().optional().describe('Longitude (-120 to -110)'),
  cell: z.number().int().optional().describe('Or a 0.05° cell id from an earlier answer')
};
const FLARE_NOTE = ' Flare night = a NASA VIIRS 375 m night pass saw a heat source in the 5 km cell AND the cell passes a year-round steadiness test (hits in >=4 months, in both May–Sep and Nov–Mar), so wildfires and brush-pile burning are filtered out. FRP = summed fire radiative power (MW), a brightness index. Normal = same calendar month 2013–2025. VISIBLE flare nights only: small/enclosed flares and cloudy nights are missed; not gas volumes or emissions. Source: NASA FIRMS (S-NPP archive, NOAA-20 NRT live, provisional).';
server.tool(
  'flare_nights_point',
  'Alberta Gas Flare Nights: for a lat/lon, steady flare / industrial heat-source sites within a radius (status new/up/down/quiet/steady, flare nights and FRP over 12 months vs normal, last night seen) plus this cell\'s latest year vs normal. For gas-to-power, data-centre and bitcoin-mining developers hunting flared or stranded gas, midstream gatherers, flare-capture vendors, royalty owners and methane/ESG analysts. Free without a key (20 lookups/day).' + FLARE_NOTE,
  { ...FLARE_LOC, radius_km: z.number().min(0).max(25).optional().describe('Site search radius (default 5)') },
  async (a) => stormCall('point', a, 'flare-nights')
);
server.tool(
  'flare_nights_areas',
  'Alberta Gas Flare Nights: 19 named Alberta areas (Montney, Fox Creek/Kaybob, Deep Basin, oil sands mining and in-situ, Industrial Heartland, Cold Lake …) with steady sites, flare nights and FRP over the last full year vs normal. Free without a key.' + FLARE_NOTE,
  {},
  async () => stormCall('areas', {}, 'flare-nights')
);
server.tool(
  'flare_nights_live',
  'Alberta Gas Flare Nights live: every hot cell-night in Alberta over the last 7 nights (NOAA-20 VIIRS NRT), tagged steady site / unclassified (new flare candidate, brush pile or fire) / fire-like. Free shows counts + top 5 rows; a Gas Flare Nights Pro key returns all rows.' + FLARE_NOTE,
  {},
  async () => stormCall('live', {}, 'flare-nights')
);
server.tool(
  'flare_nights_sites',
  'Alberta Gas Flare Nights: the full persistent-site list (groups of steady cells) with nearest place, area, first steady month, last night seen, status (new/up/down/quiet/steady), flare nights and FRP over 12 months vs normal and vs the 12 months before. Filter by area or status; CSV available. Needs a Gas Flare Nights Pro key (DRIFTWEST_STORM_KEY).' + FLARE_NOTE,
  { area: z.string().optional().describe('Area id or name, e.g. "montney"'), status: z.enum(['new', 'up', 'down', 'quiet', 'steady']).optional(), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('sites', a, 'flare-nights')
);
server.tool(
  'flare_nights_site',
  'Alberta Gas Flare Nights: one site (id from flare_nights_sites) with its monthly flare nights and FRP vs normal. Needs a Gas Flare Nights Pro key.' + FLARE_NOTE,
  { id: z.number().int().describe('Site id'), from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM') },
  async (a) => stormCall('site', a, 'flare-nights')
);
server.tool(
  'flare_nights_changes',
  'Alberta Gas Flare Nights change report: by month, cells that became NEW steady sites (nothing steady nearby in the previous 2 years), came BACK after a year off, or went QUIET (no night for 3 fully covered months after >= 6 nights a year). The sales list for flare-capture and gas-to-power. Needs a Gas Flare Nights Pro key.' + FLARE_NOTE,
  { from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM'), change: z.enum(['new', 'back', 'quiet']).optional(), area: z.string().optional(), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('changes', a, 'flare-nights')
);
server.tool(
  'flare_nights_cell',
  'Alberta Gas Flare Nights: monthly series for one 5 km cell since 2012: flare nights, FRP, raw and fire-like nights, steady flag, each vs that month\'s normal. Use flare_nights_history for yearly totals. Needs a Gas Flare Nights Pro key.' + FLARE_NOTE,
  { ...FLARE_LOC, from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('cell', a, 'flare-nights')
);
server.tool(
  'flare_nights_area',
  'Alberta Gas Flare Nights: monthly roll-up for a named area, or all of Alberta (area="all"): steady cells, flare nights and FRP vs normal. Needs a Gas Flare Nights Pro key.' + FLARE_NOTE,
  { area: z.string().describe('Area id or name, or "all"'), from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('area', a, 'flare-nights')
);
server.tool(
  'flare_nights_grid',
  'Alberta Gas Flare Nights: every cell in a bounding box (up to 2,500) with flare nights and FRP for a month or a year vs normal. Needs a Gas Flare Nights Pro key.' + FLARE_NOTE,
  { bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "54,-119.5,55.5,-116.5" (Montney/Kaybob)'), month: z.string().optional().describe('YYYY-MM (default the reference month)'), year: z.number().int().optional().describe('Or a whole year') },
  async (a) => stormCall('grid', a, 'flare-nights')
);

// ── Alberta Frost-Thaw Haul Index (driftwest.xyz/frost-thaw.html) ──
const FROST_LOC = {
  town: z.string().optional().describe('Alberta town name, e.g. "Red Deer"'),
  lat: z.number().optional().describe('Latitude (49 to 60)'),
  lon: z.number().optional().describe('Longitude (-120 to -110)'),
  cell: z.number().int().optional().describe('Or a 0.25° cell id from an earlier answer')
};
const FROST_NOTE = ' Per ~25 km Alberta cell. Thaw index = MnDOT-style cumulative degree-days above -1.7 °C from Feb 1 (cold days pull it down, never below 0); freezing index = degree-days below 0 °C since Oct 1; above-zero run = days in a row with the high > 0 °C; freeze-thaw day = high > 0 and low < 0. Haul signal = thaw index >= 40 °C-days, the rule that best matched 18 posted Alberta spring bans 2021–2026 (mean error ~14 d, ~18 d out of sample). Guessing March 16 every year does better on those bans (~6 d, ~8 d out of sample), so do not use the signal to predict a ban date. A THAW SIGNAL, NOT A BAN PREDICTION: follow posted road bans. Normal = 2010–2025. Sources: Copernicus ERA5 (2010 → ~3 months ago) + ECCC RDPS model and ECCC stations (current season; source per day labelled) + RDPS 3-day outlook.';
server.tool(
  'frost_thaw_point',
  'Alberta Frost-Thaw Haul Index for one place: this season so far (freezing index vs normal for the date, thaw index, above-zero run, freeze-thaw days), when the haul signal / MnDOT trigger / 7-day above-zero run fired or are forecast vs the normal date and 1-in-10 range, a 3-day RDPS outlook and last spring. For heavy haulers, oilfield rig movers, logging and aggregate contractors, ag-input dealers and county road departments timing spring road bans. Free without a key (20 lookups/day).' + FROST_NOTE,
  FROST_LOC,
  async (a) => stormCall('point', a, 'frost-thaw')
);
server.tool(
  'frost_thaw_towns',
  'Alberta Frost-Thaw Haul Index: every Alberta town with this season\'s freezing index (% of normal), thaw index, above-zero run, freeze-thaw days and haul signal vs its normal date. Free without a key.' + FROST_NOTE,
  { min_pop: z.number().int().optional().describe('Only towns with at least this population'), sort: z.enum(['freezing', 'thaw', 'run', 'population']).optional() },
  async (a) => stormCall('towns', a, 'frost-thaw')
);
server.tool(
  'frost_thaw_zones',
  'Alberta Frost-Thaw Haul Index by zone (south < 51 N, central to ~Township 58, north, all Alberta): share of cells past the haul signal now and in the 3-day outlook, median freezing / thaw index vs normal, and each zone\'s median signal dates every spring since 2010. Free without a key.' + FROST_NOTE,
  {},
  async () => stormCall('zones', {}, 'frost-thaw')
);
server.tool(
  'frost_thaw_season',
  'Alberta Frost-Thaw Haul Index: every spring since 2010 for one place (haul signal, MnDOT trigger and 7-day run dates, freezing index, freeze-thaw days, thaw index on Mar 31 / Apr 30) plus normals and the earliest / latest years. Needs a Frost-Thaw Pro key (DRIFTWEST_STORM_KEY).' + FROST_NOTE,
  FROST_LOC,
  async (a) => stormCall('season', a, 'frost-thaw')
);
server.tool(
  'frost_thaw_grid',
  'Alberta Frost-Thaw Haul Index: every 0.25° cell in a bounding box (up to 2,500) with this season\'s state and haul signal (default) or any past season\'s signal dates and totals; CSV available. Needs a Frost-Thaw Pro key.' + FROST_NOTE,
  { bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "52,-115,54,-112"'), season: z.string().optional().describe('Spring year, e.g. "2026" or "2025/26" (default the current season)'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('grid', a, 'frost-thaw')
);
server.tool(
  'frost_thaw_outlook',
  'Alberta Frost-Thaw Haul Index outlook: next ~3 days from the ECCC RDPS model for a place or bbox: daily lows/highs, freeze-thaw days, above-zero days and any signal (haul, MnDOT, 7-day run) forecast to fire. Needs a Frost-Thaw Pro key.' + FROST_NOTE,
  { ...FROST_LOC, bbox: z.string().optional().describe('Or lat0,lon0,lat1,lon1') },
  async (a) => stormCall('outlook', a, 'frost-thaw')
);

// ── Western Canada Gas Egress Squeeze Days (driftwest.xyz/egress-squeeze.html) ──
const EGRESS_ID = { id: z.string().describe('Key point id from egress_squeeze_points, e.g. "ngtl-east-gate", "ngtl-west-gate", "ngtl-osda-kirby", "alliance-border", "foothills-kingsgate", "westcoast-huntingdon-export", "mainline-prairies" (partial names like "kirby" work)') };
const EGRESS_NOTE = ' Full day = throughput >= 95% of the capacity the pipeline company reported to the Canada Energy Regulator for that key point and day; utilization = throughput / capacity (can pass 100%); spare capacity = capacity - throughput in 1000 m3/d (x0.0353 = MMcf/d). Normal = same calendar month 2016-2025. 39 key points on NGTL, Alliance, Foothills, Westcoast and the TC Mainline, daily from 2006. CER publishes quarterly with a ~2-3 month lag: a planning and benchmark feed, not a trading signal, and it does not show nominations, curtailments or prices. Contains information licensed under the Open Government Licence - Canada (CER).';
server.tool(
  'egress_squeeze_points',
  'Western Canada Gas Egress Squeeze Days: every gas export gate and key point (NGTL East Gate / West Gate, oil sands delivery Kirby / Liege, Alliance border, Foothills Kingsgate / Monchy, Westcoast Huntingdon, TC Mainline) with full days, utilization and spare capacity over the last 3 months of data vs normal, plus any run of full days still going. For gas-to-power and data-centre developers picking an NGTL zone, producers and marketers sizing AECO discount risk, egress project developers and energy analysts. Free without a key.' + EGRESS_NOTE,
  { role: z.string().optional().describe('Filter by role prefix: "export", "oil sands", "internal", "downstream"'), system: z.enum(['ngtl', 'alliance', 'foothills', 'westcoast', 'mainline']).optional() },
  async (a) => stormCall('points', a, 'egress-squeeze')
);
server.tool(
  'egress_squeeze_point',
  'Western Canada Gas Egress Squeeze Days for one key point: the last 6 months (full days, utilization, spare capacity, longest run vs normal), year to date vs the same months last year, and the current run of full days. Free without a key.' + EGRESS_NOTE,
  EGRESS_ID,
  async (a) => stormCall('point', a, 'egress-squeeze')
);
server.tool(
  'egress_squeeze_months',
  'Western Canada Gas Egress Squeeze Days: monthly series for one key point over any range back to 2006 (full days, capacity days, utilization, capacity, throughput, mean and minimum spare capacity, longest run, each vs normal); CSV available. Needs an Egress Squeeze Pro key (DRIFTWEST_STORM_KEY).' + EGRESS_NOTE,
  { ...EGRESS_ID, from: z.string().optional().describe('YYYY-MM (default 24 months back)'), to: z.string().optional().describe('YYYY-MM'), year: z.number().int().optional(), quarter: z.string().optional().describe('e.g. "2026-Q1"'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('months', a, 'egress-squeeze')
);
server.tool(
  'egress_squeeze_years',
  'Western Canada Gas Egress Squeeze Days: every year since 2006 for one key point (full days, utilization, spare capacity, longest run of full days with dates) plus the normal year. Needs an Egress Squeeze Pro key.' + EGRESS_NOTE,
  { ...EGRESS_ID, format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('years', a, 'egress-squeeze')
);
server.tool(
  'egress_squeeze_days',
  'Western Canada Gas Egress Squeeze Days: day-by-day reported capacity, throughput, utilization, spare capacity and full-day flag for one key point (up to 366 days per call, default the last 90 days of data). Needs an Egress Squeeze Pro key.' + EGRESS_NOTE,
  { ...EGRESS_ID, from: z.string().optional().describe('YYYY-MM-DD'), to: z.string().optional().describe('YYYY-MM-DD'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('days', a, 'egress-squeeze')
);
server.tool(
  'egress_squeeze_runs',
  'Western Canada Gas Egress Squeeze Days: every run of consecutive full days at one key point since 2006 (start, end, length), the longest, and any run still going at the end of the data. Needs an Egress Squeeze Pro key.' + EGRESS_NOTE,
  { ...EGRESS_ID, min_days: z.number().int().optional().describe('Shortest run to list (default 7)'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('runs', a, 'egress-squeeze')
);
server.tool(
  'egress_squeeze_rank',
  'Western Canada Gas Egress Squeeze Days: all key points ranked by share of full days for a month, quarter, year or range, with utilization and spare capacity vs normal. Downstream TC Mainline points (Ontario/Quebec) are left out unless all=true. Needs an Egress Squeeze Pro key.' + EGRESS_NOTE,
  { month: z.string().optional().describe('YYYY-MM'), quarter: z.string().optional().describe('e.g. "2026-Q1"'), year: z.number().int().optional(), from: z.string().optional(), to: z.string().optional(), role: z.string().optional().describe('Role prefix, e.g. "export"'), all: z.boolean().optional(), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('rank', { ...a, all: a.all ? 1 : undefined }, 'egress-squeeze')
);
server.tool(
  'egress_squeeze_spare',
  'Western Canada Gas Egress Squeeze Days: monthly mean spare capacity at each headline export gate and oil sands delivery point, plus a summed index vs normal, for a range (default the last 24 months of data). Needs an Egress Squeeze Pro key.' + EGRESS_NOTE,
  { from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM'), year: z.number().int().optional(), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('spare', a, 'egress-squeeze')
);

// ── Alberta Crop Yield Nowcast (driftwest.xyz/crop-yield.html) ──
const CROP_REGION = {
  region: z.string().optional().describe('StatCan Small Area Data Region: "10" (CAR 1 south-east), "20" (CAR 2 south: Lethbridge/Vulcan/Strathmore), "30" (CAR 3 south-west), "40" (CAR 4A), "41" (CAR 4B), "50" (CAR 5 central), "60" (CAR 6 north-central), "70" (CAR 7 Peace), "0" = Alberta; or "car2" etc.'),
  township: z.string().optional().describe('Alternative to region: an ATS township "24-24-W4" or LLD "SE-12-24-24-W4"; we look up its region'),
  lat: z.number().optional().describe('Alternative to region: latitude'),
  lon: z.number().optional().describe('Alternative to region: longitude'),
};
const CROP_CROP = { crop: z.enum(['wheat', 'canola', 'barley']).optional().describe('Default: all three') };
const CROP_NOTE = ' Nowcast = straight-line fit of Statistics Canada regional yield (table 32-10-0002) on the region\'s mean June-to-cutoff Sentinel-2 field NDVI over ~20 sample townships (quarter sections, cloud-masked, trees/water masked), one fit per region, crop and 5-day cutoff (Jun 20 - Aug 29), 2018 onward. Every number carries a +- leave-one-out error and a fit quality (good/fair/weak). Normal = StatCan mean 2000-2025. Greenness cannot tell crops apart, so canola and barley fits are weaker; an odd year (late hail, frost, wet harvest) can still fool it. Not a StatCan estimate. Adapted from Statistics Canada, Table 32-10-0002-01; this does not constitute an endorsement by Statistics Canada. Contains modified Copernicus Sentinel data.';
server.tool(
  'crop_yield_regions',
  'Alberta Crop Yield Nowcast: this season\'s expected wheat, canola and barley yield (bu/ac, +- error, % vs normal, fit quality) for every one of Alberta\'s 8 StatCan Small Area Data Regions, months before StatCan\'s regional numbers (out the following February). For grain buyers and elevator managers setting basis by region, ag lenders and farmland appraisers, crop input retailers, crop insurers and grain marketing advisors. Free without a key.' + CROP_NOTE,
  {},
  async (a) => stormCall('regions', a, 'crop-yield')
);
server.tool(
  'crop_yield_region',
  'Alberta Crop Yield Nowcast for one region (by region number, township, LLD or lat/lon): latest wheat, canola and barley nowcast in bu/ac and kg/ha with the +- range, normal, % vs normal, the greenness index and the fit (seasons, r, error, quality). Free without a key.' + CROP_NOTE,
  { ...CROP_REGION, ...CROP_CROP },
  async (a) => stormCall('region', a, 'crop-yield')
);
server.tool(
  'crop_yield_season',
  'Alberta Crop Yield Nowcast: the nowcast path through one season, every 5-day cutoff from Jun 20 to Aug 29, for any year since 2018 (shows how a drought or a late recovery showed up week by week), with StatCan\'s published yield for past years. CSV available. Needs a Crop Yield Pro key (DRIFTWEST_STORM_KEY).' + CROP_NOTE,
  { ...CROP_REGION, ...CROP_CROP, year: z.number().int().optional().describe('Season (default the current/latest)'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('season', a, 'crop-yield')
);
server.tool(
  'crop_yield_history',
  'Alberta Crop Yield Nowcast: every season at one cutoff vs what StatCan later published, with the leave-one-out backtest (each year predicted by a fit that never saw it) and the miss in bu/ac. Use cut="07-15" to see how good a mid-July call was. CSV available. Needs a Crop Yield Pro key.' + CROP_NOTE,
  { ...CROP_REGION, ...CROP_CROP, cut: z.string().optional().describe('Cutoff MM-DD (default 08-29, the final)'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('history', a, 'crop-yield')
);
server.tool(
  'crop_yield_fits',
  'Alberta Crop Yield Nowcast: model skill by region, crop and cutoff date (seasons used, r, leave-one-out error in bu/ac, normal, quality, intercept and slope), i.e. how early in the season each regional nowcast becomes useful. CSV available. Needs a Crop Yield Pro key.' + CROP_NOTE,
  { ...CROP_REGION, ...CROP_CROP, format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('fits', a, 'crop-yield')
);
server.tool(
  'crop_yield_yields',
  'Alberta Crop Yield Nowcast: Statistics Canada regional field crop yields for Alberta\'s 8 Small Area Data Regions and the province since 1976 (wheat all/spring/durum, canola, barley, oats: bu/ac, kg/ha, harvested and seeded acres, production). CSV available. Needs a Crop Yield Pro key.' + CROP_NOTE,
  { ...CROP_REGION, crop: z.enum(['wheat', 'wheat_spring', 'wheat_durum', 'canola', 'barley', 'oats']).optional(), from: z.number().int().optional().describe('First year (default 2000, min 1976)'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('yields', a, 'crop-yield')
);

// ── Prairie Grain Delivery Pace (driftwest.xyz/grain-pace.html) ──
const GRAIN_REGION = z.string().optional().describe('AB, SK, MB, BC (Peace) or PRAIRIES (default AB); province names work too');
const GRAIN_GRAIN = z.string().optional().describe('wheat (default), durum, canola, barley, oats, peas, lentils, flax, rye, soybeans, corn, canaryseed, mustard, beans, chickpeas, sunflower, all');
const GRAIN_CY = z.string().optional().describe('Crop year as 2026-27 or 2026 (Aug-Jul; default current)');
const GRAIN_WEEK = z.number().int().min(1).max(53).optional().describe('CGC grain week 1-53 (default latest)');
const GRAIN_METRIC = z.string().optional().describe('deliveries (default), deliveries_elevator, deliveries_processor, stocks, shipments_4wk, weeks_cover, terminal_stocks');
const GRAIN_NOTE = ' Data: Canadian Grain Commission Grain Statistics Weekly, cleaned from 2017-18 onto one schema and aligned by grain week (CGC posts each week ~10 days after it ends). Normal = 2017-18..2025-26 same-week mean, with low/high and rank. Contains information licensed under the Open Government Licence - Canada; not endorsed by CGC.';
server.tool(
  'grain_pace_now',
  'Prairie Grain Delivery Pace: this crop year to date, how fast are farmers delivering grain? Producer deliveries (kt) for AB, SK, MB and the Prairies x wheat, durum, canola, barley, oats, peas, lentils, as % of the same-week normal with rank. Fast pace = full elevators = wider basis. For grain marketing advisors, farm-marketing apps, inland terminals, shortlines, truckers, ag lenders, crushers. Free without a key.' + GRAIN_NOTE,
  {}, async (a) => stormCall('now', a, 'grain-pace')
);
server.tool(
  'grain_pace_meta',
  'Prairie Grain Delivery Pace: crop years held, latest grain week, grains, regions, ports, metrics and endpoints. Free.' + GRAIN_NOTE,
  {}, async (a) => stormCall('meta', a, 'grain-pace')
);
server.tool(
  'grain_pace_pace',
  'Prairie Grain Delivery Pace: for one region x grain at one week, every metric (deliveries, elevator vs processor deliveries, country-elevator stocks, 4-week shipments, weeks of cover) vs the normal, low, high and rank. Needs a Grain Pace Pro key (DRIFTWEST_STORM_KEY).' + GRAIN_NOTE,
  { region: GRAIN_REGION, grain: GRAIN_GRAIN, cy: GRAIN_CY, week: GRAIN_WEEK }, async (a) => stormCall('pace', a, 'grain-pace')
);
server.tool(
  'grain_pace_table',
  'Prairie Grain Delivery Pace: weekly dashboard, every region x grain for one metric at one week, value vs normal and % of normal. Needs a Grain Pace Pro key.' + GRAIN_NOTE,
  { metric: GRAIN_METRIC, cy: GRAIN_CY, week: GRAIN_WEEK }, async (a) => stormCall('table', a, 'grain-pace')
);
server.tool(
  'grain_pace_season',
  'Prairie Grain Delivery Pace: one crop year week by week for a region x grain x metric vs the normal and low/high band (a chart line). Needs a Grain Pace Pro key.' + GRAIN_NOTE,
  { region: GRAIN_REGION, grain: GRAIN_GRAIN, metric: GRAIN_METRIC, cy: GRAIN_CY }, async (a) => stormCall('season', a, 'grain-pace')
);
server.tool(
  'grain_pace_history',
  'Prairie Grain Delivery Pace: every crop year since 2017-18 at the same grain week for a region x grain x metric (how unusual is this year). Needs a Grain Pace Pro key.' + GRAIN_NOTE,
  { region: GRAIN_REGION, grain: GRAIN_GRAIN, metric: GRAIN_METRIC, week: GRAIN_WEEK }, async (a) => stormCall('history', a, 'grain-pace')
);
server.tool(
  'grain_pace_cover',
  'Prairie Grain Delivery Pace: country-elevator stocks, last-4-week shipments and weeks of cover (stocks / avg weekly shipments) per province x grain vs normal. High cover = elevators full, basis pressure. Needs a Grain Pace Pro key.' + GRAIN_NOTE,
  { region: GRAIN_REGION, cy: GRAIN_CY, week: GRAIN_WEEK }, async (a) => stormCall('cover', a, 'grain-pace')
);
server.tool(
  'grain_pace_ports',
  'Prairie Grain Delivery Pace: terminal elevator stocks by port (Vancouver, Prince Rupert, Pacific, Thunder Bay, St. Lawrence, Bay & Lakes, Churchill) x grain vs the same-week normal. Needs a Grain Pace Pro key.' + GRAIN_NOTE,
  { port: z.string().optional().describe('vancouver, prince_rupert, pacific, thunder_bay, st_lawrence, bay_lakes, churchill or all (default)'), grain: GRAIN_GRAIN, cy: GRAIN_CY, week: GRAIN_WEEK }, async (a) => stormCall('ports', a, 'grain-pace')
);
server.tool(
  'grain_pace_movers',
  'Prairie Grain Delivery Pace: which province x grain x metric series are furthest off normal this week (the 20%-off-normal alert list). Needs a Grain Pace Pro key.' + GRAIN_NOTE,
  { threshold: z.number().optional().describe('Percent off normal to list (default 20)'), min_kt: z.number().optional().describe('Skip series smaller than this normal, kt'), cy: GRAIN_CY, week: GRAIN_WEEK }, async (a) => stormCall('movers', a, 'grain-pace')
);
server.tool(
  'grain_pace_share',
  'Prairie Grain Delivery Pace: Alberta share of the crop already sold (crop-year-to-date deliveries / crop size from our Alberta Crop Yield Nowcast) for wheat, canola and barley, vs normal. Needs a Grain Pace + Crop Yield Nowcast key.' + GRAIN_NOTE,
  { grain: GRAIN_GRAIN, cy: GRAIN_CY, week: GRAIN_WEEK }, async (a) => stormCall('share', a, 'grain-pace')
);

// ── Alberta Heating Degree-Days (driftwest.xyz/heating-dd.html) ──
const HDD_LOC = {
  town: z.string().optional().describe('Alberta town name, e.g. "Edmonton", "Fort McMurray"'),
  region: z.enum(['alberta', 'alberta_area', 'calgary', 'edmonton', 'south', 'central', 'northeast', 'northwest']).optional().describe('Or a population-weighted region (alberta_area = plain area mean)'),
  lat: z.number().optional().describe('Or latitude (49 to 60)'),
  lon: z.number().optional().describe('and longitude (-120 to -110)'),
  cell: z.number().int().optional().describe('Or a 0.25° cell id from an earlier answer')
};
const HDD_NOTE = ' HDD18 = max(0, 18 °C - daily mean of 24 hourly temps); deep-cold hours = hours <= -30 °C (also <= -20). Per ~25 km Alberta cell (1,562) and per population-weighted region (GeoNames town populations). "% of normal" compares the same calendar days with the 2011–2025 normal; winter = Oct 1 - Apr 30. Sources: Copernicus ERA5 (2010 -> ~3 months ago) + ECCC RDPS model and ECCC stations (current winter, source per day labelled; days with neither use the normal) + RDPS ~3-day outlook. Checked vs 22 ECCC stations: towns/cities within ~±6% HDD level, % of normal within ~1 pt; mountain-valley cells read 15–24% high. Contains modified Copernicus Climate Change Service information; neither the European Commission nor ECMWF is responsible for any use made of it. Data Source: Environment and Climate Change Canada (live layer).';
server.tool(
  'heating_dd_point',
  'Alberta Heating Degree-Days for one town, point or region: last day, month-to-date and winter-to-date HDD and hours <= -30 °C vs normal, the next ~3 days (RDPS) total vs normal, the normal winter (with 1-in-10 range) and last winter. For gas and power retailers and marketers, AESO-market traders, utilities, condo/commercial property managers, fleets (block heaters) and oil-sands/pipeline ops (freeze-offs). Free without a key (20 lookups/day).' + HDD_NOTE,
  HDD_LOC, async (a) => stormCall('point', a, 'heating-dd')
);
server.tool(
  'heating_dd_regions',
  'Alberta Heating Degree-Days by population-weighted region (Alberta, Calgary, Edmonton, South, Central, Northeast, Northwest, plus the plain area mean): last day, month-to-date and winter-to-date HDD and deep-cold hours vs normal. Shows how a provincial average hides the north/south split. Free without a key (3-day outlook by region with a Pro key).' + HDD_NOTE,
  {}, async (a) => stormCall('regions', a, 'heating-dd')
);
server.tool(
  'heating_dd_towns',
  'Alberta Heating Degree-Days: every Alberta town (125, GeoNames) with winter-to-date HDD and hours <= -30 °C vs normal and its normal winter HDD. Free without a key.' + HDD_NOTE,
  { min_pop: z.number().int().optional().describe('Only towns with at least this population') }, async (a) => stormCall('towns', a, 'heating-dd')
);
server.tool(
  'heating_dd_bias',
  'Alberta Heating Degree-Days station check: how the ~25 km grid compares with 22 ECCC climate stations over 10 winters (HDD level bias %, error in "% of normal", days with a low <= -30 °C). Free.' + HDD_NOTE,
  {}, async (a) => stormCall('bias', a, 'heating-dd')
);
server.tool(
  'heating_dd_outlook',
  'Alberta Heating Degree-Days outlook: next ~3 days from the ECCC RDPS model, HDD and deep-cold hours day by day vs normal for every population-weighted region, plus a town/point/cell or bbox if given. Needs a Heating Degree-Days Pro key (DRIFTWEST_STORM_KEY).' + HDD_NOTE,
  { town: HDD_LOC.town, lat: HDD_LOC.lat, lon: HDD_LOC.lon, cell: HDD_LOC.cell, bbox: z.string().optional().describe('Or lat0,lon0,lat1,lon1') }, async (a) => stormCall('outlook', a, 'heating-dd')
);
server.tool(
  'heating_dd_days',
  'Alberta Heating Degree-Days daily series for a town, point, cell or region: HDD, CDD, hours <= -30 / -20 °C and mean temp per day vs the day\'s normal, with the source of each day (era5 / rdps+obs / obs / normal / forecast). Up to 400 days per call (default this winter to date + outlook); CSV available. Needs a Heating Degree-Days Pro key.' + HDD_NOTE,
  { ...HDD_LOC, from: z.string().optional().describe('YYYY-MM-DD (2010-01-01 or later)'), to: z.string().optional().describe('YYYY-MM-DD'), winter: z.string().optional().describe('Or a winter: "2025/26" or start year 2025'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('days', a, 'heating-dd')
);
server.tool(
  'heating_dd_months',
  'Alberta Heating Degree-Days monthly totals for a town, point, cell or region: HDD, % of normal, deep-cold hours, CDD, from 2010 to the current month (up to 5 years per call); CSV available. Needs a Heating Degree-Days Pro key.' + HDD_NOTE,
  { ...HDD_LOC, from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM (default this month)'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('months', a, 'heating-dd')
);
server.tool(
  'heating_dd_winters',
  'Alberta Heating Degree-Days: every winter (Oct-Apr) since 2010/11 for a town, point, cell or region: HDD and % of normal, hours <= -30 / -20 °C, coldest hour and date, plus the current winter to date. Needs a Heating Degree-Days Pro key.' + HDD_NOTE,
  HDD_LOC, async (a) => stormCall('winters', a, 'heating-dd')
);
server.tool(
  'heating_dd_grid',
  'Alberta Heating Degree-Days grid: every Alberta 0.25° cell (or a bbox) for a period, HDD vs normal, % of normal, deep-cold hours and the spread across cells. Period = this winter to date (default), a winter, a month, a date or from/to; CSV available. Needs a Heating Degree-Days Pro key.' + HDD_NOTE,
  { bbox: z.string().optional().describe('lat0,lon0,lat1,lon1 (default all 1,562 Alberta cells)'), winter: z.string().optional().describe('"2025/26" or 2025'), month: z.string().optional().describe('YYYY-MM'), date: z.string().optional().describe('YYYY-MM-DD'), from: z.string().optional(), to: z.string().optional(), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('grid', a, 'heating-dd')
);
server.tool(
  'heating_dd_normals',
  'Alberta Heating Degree-Days normals (2011–2025) for a town, point, cell or region: the normal winter, monthly HDD with 1-in-10 low/high, CDD and cold hours, and 365 day-of-year values. Needs a Heating Degree-Days Pro key.' + HDD_NOTE,
  HDD_LOC, async (a) => stormCall('normals', a, 'heating-dd')
);

// ── Alberta Township Crop Mix (driftwest.xyz/crop-mix.html) ──
const MIX_TWP = {
  township: z.string().optional().describe('ATS township as TWP-RGE-W<meridian>, e.g. "47-20-W4"'),
  town: z.string().optional().describe('Or an Alberta town, e.g. "Camrose", "Vulcan", "Oyen" (township under the town)'),
  lat: z.number().optional().describe('Or latitude (49 to 60)'),
  lon: z.number().optional().describe('and longitude (-120 to -110)')
};
const MIX_AREA = {
  town: z.string().optional().describe('Centre town for a radius, e.g. "Vulcan"'),
  township: z.string().optional().describe('Or a centre township, e.g. "47-20-W4"'),
  lat: z.number().optional().describe('Or centre latitude'),
  lon: z.number().optional().describe('and longitude'),
  km: z.number().optional().describe('Radius in km (5-150, default 40): a retailer trade area or elevator draw'),
  bbox: z.string().optional().describe('Or west,south,east,north in degrees'),
  region: z.string().optional().describe('Or a StatCan Census Agricultural Region: 10 (CAR1), 20, 30, 40 (4A), 41 (4B), 50, 60, 70 (Peace)'),
  alberta: z.boolean().optional().describe('Or true for all of Alberta')
};
const MIX_YEAR = z.number().int().optional().describe('Map year 2011-2025 (default latest)');
const MIX_CROP = z.string().optional().describe('canola, spring_wheat, winter_wheat, wheat (total), barley, oats, peas, lentils, faba, flax, corn, potatoes, sugarbeets, soybeans, mustard, chickpeas, dry_beans, rye, triticale, canaryseed, hemp, other_crops, too_wet, fallow, canola_on_canola');
const MIX_NOTE = ' Source: AAFC Annual Crop Inventory 30 m (2011->, one map per season, published ~6-7 months after harvest: last season + history, not in-season), rolled up per Alberta ATS township (~9,300 ha). Share = % of the township\'s cropland (annual crops + too wet to seed + fallow; pasture/forage reported separately). Normal = 2015-2024 mean. Canola-on-canola = % of this year\'s canola pixels that were canola last year. AAFC accuracy ~85-90% for big crops, weaker for minor pulses/specialty crops: shares < 2% are flagged low confidence; wheat not split spring/winter before 2013. Contains information licensed under the Open Government Licence - Canada (AAFC Annual Crop Inventory). Township outlines: Alberta Township System (OGL - Alberta).';
server.tool(
  'crop_mix_township',
  'Alberta Township Crop Mix for one ATS township (or the township under a town or point): share of cropland in each crop for the latest map year vs its 2015-2024 normal and range, plus too-wet-to-seed %, fallow %, pasture/forage ha and canola-on-canola rotation %. For seed and crop input retailers, elevators and crushers, crop insurers, lenders and farmland appraisers. Free without a key (20 lookups/day).' + MIX_NOTE,
  { ...MIX_TWP, year: z.number().int().optional().describe('Older years need a Pro key') }, async (a) => stormCall('township', a, 'crop-mix')
);
server.tool(
  'crop_mix_alberta',
  'Alberta Township Crop Mix province view: all of Alberta\'s mapped cropland by crop for a year vs the 2015-2024 normal, plus canola/wheat/barley/peas/fallow/too-wet % for every year 2011->. Free.' + MIX_NOTE,
  { year: MIX_YEAR }, async (a) => stormCall('alberta', a, 'crop-mix')
);
server.tool(
  'crop_mix_regions',
  'Alberta Township Crop Mix by StatCan Census Agricultural Region (8 regions): cropland ha, top 5 crops, too-wet %, fallow % and canola-on-canola % for a year. Free.' + MIX_NOTE,
  { year: MIX_YEAR }, async (a) => stormCall('regions', a, 'crop-mix')
);
server.tool(
  'crop_mix_history',
  'Alberta Township Crop Mix history for one township: every year 2011-> with each crop\'s share, cropland and forage ha, canola-on-canola, wheat-on-wheat, cereal-on-cereal and pulse-on-pulse %, broken (new) cropland ha, plus 2015-2024 normals (mean, sd, min, max). CSV available. Needs a Crop Mix Pro key (DRIFTWEST_STORM_KEY).' + MIX_NOTE,
  { ...MIX_TWP, crop: MIX_CROP, format: z.enum(['json', 'csv']).optional() }, async (a) => stormCall('history', a, 'crop-mix')
);
server.tool(
  'crop_mix_area',
  'Alberta Township Crop Mix roll-up for a trade area or elevator draw: a radius around a town/township/point, a bbox, a StatCan region or all Alberta. Crop shares and ha vs the area\'s 2015-2024 normal, too-wet, fallow, canola-on-canola; trend=true adds every year. Needs a Crop Mix Pro key.' + MIX_NOTE,
  { ...MIX_AREA, year: MIX_YEAR, trend: z.boolean().optional().describe('Add a year-by-year trend 2011->') },
  async (a) => { const q = { ...a }; if (q.trend) q.trend = '1'; else delete q.trend; if (q.alberta) q.alberta = '1'; else delete q.alberta; return stormCall('area', q, 'crop-mix'); }
);
server.tool(
  'crop_mix_rotation',
  'Alberta Township Crop Mix rotation table: for each crop this year, what the same 30 m pixels were last year (% canola, wheat, barley, peas, fallow, pasture/forage, non-crop...), for a township (give township/town/lat-lon) or an area (add km, bbox or region). Canola-on-canola vs normal = clubroot/blackleg rotation risk. Needs a Crop Mix Pro key.' + MIX_NOTE,
  { ...MIX_AREA, year: MIX_YEAR }, async (a) => stormCall('rotation', a, 'crop-mix')
);
server.tool(
  'crop_mix_grid',
  'Alberta Township Crop Mix grid: every farmed township in a bbox, region or radius (default all Alberta) for one crop and year: share, normal, change vs normal (pts), cropland ha. CSV available. Needs a Crop Mix Pro key.' + MIX_NOTE,
  { crop: MIX_CROP, year: MIX_YEAR, bbox: MIX_AREA.bbox, region: MIX_AREA.region, town: MIX_AREA.town, lat: MIX_AREA.lat, lon: MIX_AREA.lon, km: MIX_AREA.km, format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('grid', a, 'crop-mix')
);
server.tool(
  'crop_mix_rank',
  'Alberta Township Crop Mix ranking: top farmed townships for a crop share, for its change vs normal (by=vs_normal), or for canola-on-canola (rotation-risk list), in Alberta or an area. Needs a Crop Mix Pro key.' + MIX_NOTE,
  { crop: MIX_CROP, by: z.enum(['pct', 'vs_normal']).optional(), year: MIX_YEAR, limit: z.number().int().optional().describe('Rows, max 500 (default 50)'), bbox: MIX_AREA.bbox, region: MIX_AREA.region, town: MIX_AREA.town, km: MIX_AREA.km },
  async (a) => stormCall('rank', a, 'crop-mix')
);
server.tool(
  'crop_mix_compare',
  'Alberta Township Crop Mix: two map years side by side (default the last two) for a township or an area (radius/bbox/region): each crop\'s share in both years and the change in points, sorted by biggest move. Needs a Crop Mix Pro key.' + MIX_NOTE,
  { ...MIX_AREA, a: z.number().int().optional().describe('First year (default second-latest)'), b: z.number().int().optional().describe('Second year (default latest)') },
  async (a) => stormCall('compare', a, 'crop-mix')
);

// ── BC Coast Fog Hours (driftwest.xyz/fog-hours.html) ──
const FOG_ST = z.string().describe('Station key, airport code or name: yyj (Victoria Intl), ywh (Victoria Harbour floatplane), yvr (Vancouver Intl), yxx (Abbotsford), ycd (Nanaimo), yqq (Comox), ypw (Powell River), ybl (Campbell River), yaz (Tofino/Long Beach), yzt (Port Hardy), ybd (Bella Coola), yzp (Sandspit), zmt (Masset), ypr (Prince Rupert), yxt (Terrace), zst (Stewart); e.g. "CYVR" or "tofino" also work');
const FOG_NOTE = ' Fog hour = observed hour with visibility < 1 km; low-visibility hour = < 3.2 km (2 SM, day-VFR floor for floatplanes/helicopters); dense fog < 0.4 km; fog day = PST day with any fog hour. % of normal = count vs the 1991-2020 normal rate per observed hour x the hours actually observed (several stations report visibility only in daytime). Old and new ECCC station IDs stitched per day; recent hours from live ECCC SWOB until the archive catches up. Counts of past observations, not a forecast and not for flight planning. Contains information licenced under the Data Server End-use Licence of Environment and Climate Change Canada.';
server.tool(
  'fog_hours_station',
  'BC Coast Fog Hours for one BC coast airport/harbour station: latest report class (fog / low visibility / clear), last 24 h fog and low-vis hours, month-to-date and Oct-Mar winter-to-date fog hours, low-vis hours and fog days vs the 1991-2020 normal with rank. For floatplane and helicopter operators, airlines and ground handlers, tug/barge dispatch, pilots, ports and fog-delay insurers. Free without a key (20 lookups/day).' + FOG_NOTE,
  { station: FOG_ST }, async (a) => stormCall('station', a, 'fog-hours')
);
server.tool(
  'fog_hours_stations',
  'BC Coast Fog Hours, all 16 stations (Victoria to Stewart): this month\'s fog hours vs normal, low-vis hours and fog days at each. Free.' + FOG_NOTE,
  {}, async (a) => stormCall('stations', a, 'fog-hours')
);
server.tool(
  'fog_hours_months',
  'BC Coast Fog Hours monthly history 1991-> for a station: fog, low-vis and dense-fog hours, fog days, observed hours, % of normal and rank among the same calendar month. Filter month=1..12 to compare every January, or from/to YYYY-MM. CSV available. Needs a Fog Hours Pro key (DRIFTWEST_STORM_KEY).' + FOG_NOTE,
  { station: FOG_ST, month: z.number().int().optional().describe('Only this calendar month 1-12'), from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('months', a, 'fog-hours')
);
server.tool(
  'fog_hours_winters',
  'BC Coast Fog Hours per Oct-Mar winter since 1991/92 for a station: fog and low-vis hours, fog days and % of normal, plus the normal winter and the median winter. Needs a Fog Hours Pro key.' + FOG_NOTE,
  { station: FOG_ST, format: z.enum(['json', 'csv']).optional() }, async (a) => stormCall('winters', a, 'fog-hours')
);
server.tool(
  'fog_hours_hours',
  'BC Coast Fog Hours by hour of day: chance of fog and low visibility at each PST hour for a station and month (1991-2020), for crew start times and first-wave slot planning. Needs a Fog Hours Pro key.' + FOG_NOTE,
  { station: FOG_ST, month: z.number().int().optional().describe('Calendar month 1-12 (default all months)') }, async (a) => stormCall('hours', a, 'fog-hours')
);
server.tool(
  'fog_hours_rank',
  'BC Coast Fog Hours, every station for one month (YYYY-MM, default current) ranked by % of normal, with each station\'s rank in its own record. Needs a Fog Hours Pro key.' + FOG_NOTE,
  { month: z.string().optional().describe('YYYY-MM') }, async (a) => stormCall('rank', a, 'fog-hours')
);
server.tool(
  'fog_hours_days',
  'BC Coast Fog Hours daily counts for a station (max 400 days): observed, fog, low-vis and dense-fog hours per PST day. CSV available. Needs a Fog Hours Pro key.' + FOG_NOTE,
  { station: FOG_ST, from: z.string().optional().describe('YYYY-MM-DD (default 30 days ago)'), to: z.string().optional().describe('YYYY-MM-DD'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('days', a, 'fog-hours')
);

// ── Alberta River Ice Season Days (driftwest.xyz/river-ice.html) ──
const ICE_ID = z.string().optional().describe('WSC gauge number, e.g. 07DA001 (Athabasca below Fort McMurray), 07CD001 (Clearwater at Draper), 07HA001 (Peace at Peace River), 07HF001 (Peace at Fort Vermilion), 05DF001 (N. Saskatchewan at Edmonton), 05BH004 (Bow at Calgary); or part of a gauge name');
const ICE_LOC = { id: ICE_ID, lat: z.number().optional().describe('Latitude 49-60 (nearest gauge with normals, if no id)'), lon: z.number().optional().describe('Longitude -120 to -110') };
const ICE_NOTE = ' Ice day = day ECCC marks the gauge\'s daily flow with HYDAT symbol B. Winter = Sep 1 to Jun 30 ("2017" = 2017/18). First ice = first ice day; stable freeze-up = start of the longest ice run (30+ d); break-up = first observed open-water day after the last ice day (last ice on/after Feb 1); break-up peak = highest daily mean flow from 3 d before to 21 d after the last ice day. Normals 1991-2020 (>=15 winters). Live status: real-time gauge reports level but no discharge = ice (inferred); canals and seasonal gauges split out. HYDAT runs ~1 year behind. Not a flood forecast or ice-safety rating (see rivers.alberta.ca). Contains information licensed under the Open Government Licence - Canada (ECCC Water Survey of Canada).';
server.tool(
  'river_ice_gauge',
  'Alberta River Ice Season Days for one river gauge (by id or nearest to lat/lon): 1991-2020 normal ice days, first ice, stable freeze-up and break-up dates (median, early p10, late p90), normal break-up peak flow, today\'s live state (open / ice inferred, inferred freeze-up and days vs normal) and the latest HYDAT winter. For winter-road and ice-bridge builders, ice-jam insurers, pipeline/HDD crossing crews, hydro operators and emergency managers. Free (20 lookups/day).' + ICE_NOTE,
  ICE_LOC, async (a) => stormCall('gauge', a, 'river-ice')
);
server.tool(
  'river_ice_now',
  'Alberta River Ice Season Days live status of every real-time Alberta river gauge: open water, ice (inferred), seasonal off, canal off or offline, with inferred freeze-up date and days vs normal. Filter state=ice|open|seasonal_off|canal_off|offline. Free.' + ICE_NOTE,
  { state: z.enum(['open', 'ice', 'seasonal_off', 'canal_off', 'discharge_withheld', 'offline']).optional() }, async (a) => stormCall('now', a, 'river-ice')
);
server.tool(
  'river_ice_winters',
  'Alberta River Ice Season Days, every winter since 1975/76 at one gauge: ice days (and % of normal), first ice, stable freeze-up, break-up, longest ice run, ice spells, break-up peak flow, each with days early/late vs the 1991-2020 normal. CSV available. Needs a River Ice Pro key (DRIFTWEST_STORM_KEY).' + ICE_NOTE,
  { ...ICE_LOC, format: z.enum(['json', 'csv']).optional() }, async (a) => stormCall('winters', a, 'river-ice')
);
server.tool(
  'river_ice_breakup',
  'Alberta River Ice Season Days break-up history at one gauge: earliest and latest break-ups, the 10 biggest break-up peaks with % of normal, and every winter\'s break-up date and peak. For ice-jam flood pricing (Fort McMurray, Peace River, Fort Vermilion). Needs a River Ice Pro key.' + ICE_NOTE,
  ICE_LOC, async (a) => stormCall('breakup', a, 'river-ice')
);
server.tool(
  'river_ice_winter',
  'Alberta River Ice Season Days, every gauge for one winter (winter=2017 means 2017/18), with the all-Alberta index (ice days % of normal, gauges 20% short/long, median freeze-up and break-up days late). Optional basin=07D etc. CSV available. Needs a River Ice Pro key.' + ICE_NOTE,
  { winter: z.number().int().describe('Start year of the winter, 1975 or later'), basin: z.string().optional().describe('WSC sub-basin prefix, e.g. 05B (Bow), 07D (lower Athabasca), 07H (Peace)'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('winter', a, 'river-ice')
);
server.tool(
  'river_ice_province',
  'Alberta River Ice Season Days all-Alberta winter index 1975/76 onward: ice days as % of normal across the long-record gauges, gauges 20%+ short or long, median first-ice and break-up days late. Needs a River Ice Pro key.' + ICE_NOTE,
  {}, async (a) => stormCall('province', a, 'river-ice')
);

// ── Alberta Seed Field Land History (driftwest.xyz/seed-land.html) ──
const SEED_Q = {
  lld: z.string().optional().describe('Alberta legal land description of a quarter section, QS-SEC-TWP-RGE-W<meridian>, e.g. "NE-12-40-20-W4" (also "NE 12-40-20 W4M")'),
  lat: z.number().optional().describe('Or latitude (49 to 60)'),
  lon: z.number().optional().describe('and longitude (-120 to -110)')
};
const SEED_CROP = z.string().optional().describe('Crop kind: canola, wheat (all wheat incl. durum/winter), barley, oats, peas, lentils, faba, flax, other_pulses, mustard, soybeans, corn, potatoes, sugarbeets, rye_triticale, other_cereal, other_crop, fallow, pasture_forage (default canola)');
const SEED_NOTE = ' Source: AAFC Annual Crop Inventory 30 m (2011->, one map per season, published ~6-7 months after harvest, so the grower must supply the most recent crop), rolled up per Alberta ATS quarter section (320,796 quarters in 2,249 farmed townships). A crop counts as grown on a quarter in a year when it covers >= 4.5 ha (50 pixels). Same-crop-last-year compares each 30 m pixel with the previous map. A PRE-SCREEN, NOT PROOF: map errors (oats mapped as wheat, winter/spring wheat or barley confusion, weak minor-pulse accuracy) can read as land history. Does not apply CSGA Circular 6 / CFIA rules (being revised): use years_since with your own rule table. Contains information licensed under the Open Government Licence - Canada (AAFC Annual Crop Inventory). Quarter outlines: Alberta Township System (OGL - Alberta).';
server.tool(
  'seed_land_quarter',
  'Alberta Seed Field Land History for one quarter section (legal land description or lat/lon): crops on the latest AAFC map with ha, % of the quarter, same-crop-last-year flag and %, and the previous year that crop was grown there. For seed companies and SeCan/Canterra-type distributors vetting land for pedigreed seed contracts, seed growers renting land, agronomy retailers and crop insurers checking rotations. Free without a key (20 lookups/day).' + SEED_NOTE,
  SEED_Q, async (a) => stormCall('quarter', a, 'seed-land')
);
server.tool(
  'seed_land_since',
  'Alberta Seed Field Land History: years since each crop kind (canola, wheat, barley, oats, peas, lentils, faba, flax, pulses, mustard, corn, potatoes, fallow, pasture/forage...) was last grown on one quarter section, 2011 to the latest map, plus the latest map\'s crops with same-crop-last-year flags. Needs a Seed Land History Pro key (DRIFTWEST_STORM_KEY).' + SEED_NOTE,
  SEED_Q, async (a) => stormCall('since', a, 'seed-land')
);
server.tool(
  'seed_land_history',
  'Alberta Seed Field Land History: the full year-by-year crop sequence 2011-> for one quarter section (each year: crops with ha, % of quarter, ha on the same crop as the year before, and whether it counts as grown). Needs a Seed Land History Pro key.' + SEED_NOTE,
  SEED_Q, async (a) => stormCall('history', a, 'seed-land')
);
server.tool(
  'seed_land_check',
  'Alberta Seed Field Land History list check: screen up to 200 quarter sections (e.g. a seed-production contract land list) for one crop kind: last year grown, years since, in latest map, same-crop-last-year flag; with min_break, a pre-screen label using YOUR break rule (not CSGA\'s). CSV available. Needs a Seed Land History Pro key.' + SEED_NOTE,
  { llds: z.string().describe('Quarters separated by ";" e.g. "NE-12-40-20-W4;SW-3-41-21-W4"'), crop: SEED_CROP, min_break: z.number().int().optional().describe('Your required break in map years (1-14), e.g. 4 for "no canola in the last 4 map years"'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('check', a, 'seed-land')
);
server.tool(
  'seed_land_township',
  'Alberta Seed Field Land History for every quarter in one ATS township: top crop on the latest map, last year a chosen crop kind was grown, years since, same-crop-last-year flag. Needs a Seed Land History Pro key.' + SEED_NOTE,
  { township: z.string().describe('ATS township as TWP-RGE-W<meridian>, e.g. "40-20-W4"'), crop: SEED_CROP }, async (a) => stormCall('township', a, 'seed-land')
);
server.tool(
  'seed_land_stats',
  'Alberta Seed Field Land History rotation stats for Alberta or a StatCan crop region on the latest map: for each crop, % of its area on quarters where the same crop was last grown 1, 2, 3 or 4+ years earlier, and % of its pixels on the same crop last year. Free.' + SEED_NOTE,
  { region: z.string().optional().describe('AB (default) or StatCan CAR id: 10, 20, 30, 40 (4A), 41 (4B), 50, 60, 70 (Peace)') }, async (a) => stormCall('stats', a, 'seed-land')
);

// ── Alberta Seed-Lot Frost Risk (driftwest.xyz/seed-frost.html) ──
const SFR_LOC = {
  lat: z.number().optional().describe('Latitude (49 to 60)'),
  lon: z.number().optional().describe('and longitude (-120 to -110)'),
  lld: z.string().optional().describe('Or an Alberta legal land description of a quarter, e.g. "NE-12-40-20-W4" (farmed townships)'),
  township: z.string().optional().describe('Or an ATS township, TWP-RGE-W<meridian>, e.g. "40-20-W4"'),
  town: z.string().optional().describe('Or an Alberta town, e.g. "Lacombe", "Grande Prairie", "Fairview"'),
};
const SFR_YEAR = z.number().int().optional().describe('Harvest year 2010 on (default: latest)');
const SFR_NOTE = ' Per ~25 km ERA5 cell (1,562 Alberta cells), harvest years 2010 on: first killing frost (an hour <= -2 C, ERA5 hourly 2 m temp) and light frost (<= 0 C) after Aug 1, frost hours Aug 1 - Sep 15, wet days (>= 1 mm) and soak days (>= 5 mm) Aug 15 - Oct 15 (ERA5 rain), hail-likely days Jul 15 - Sep 15 (GOES GLM, 2018 on), each vs the cell normal (frost and rain 2010-2025, hail 2019-2025), and a 0-100 seed-quality risk score (frost <= 50 + rain above normal <= 35 + hail above normal <= 15) with a vigour_test_flag. ERA5 lags ~3 months; Aug 1 - Nov 1 the current season fills from ECCC RDPS 10 km hours and an 84 h frost outlook. A SCREEN for which seed lots to vigour-test first, not a germination result or grade: ERA5 cells miss frost pockets and valleys, and crop stage is unknown. Contains modified Copernicus Climate Change Service information; neither the European Commission nor ECMWF is responsible for any use made of it. Live: Data Source: Environment and Climate Change Canada.';
server.tool(
  'seed_frost_point',
  'Alberta Seed-Lot Frost Risk for one place (lat/lon, legal land description, township or town): normal killing-frost date (median, 1-in-10 early/late, earliest year), normal frost hours before Sep 15, harvest wet days and hail-likely days, normal risk score, plus the latest harvest\'s frost date, wet days vs normal, hail and score band. For pedigreed seed growers, seed companies (SeCan, FP Genetics, Canterra, BrettYoung) sourcing next year\'s seed, seed labs planning vigour tests, and retailers. Free without a key (20 lookups/day).' + SFR_NOTE,
  SFR_LOC, async (a) => stormCall('point', a, 'seed-frost')
);
server.tool(
  'seed_frost_towns',
  'Alberta Seed-Lot Frost Risk for 18 seed-growing towns (Lacombe, Red Deer, Olds, Camrose, Vegreville, Westlock, Grande Prairie, Fairview, Falher, Lethbridge...) for one harvest year: killing frost date, frost by Sep 15, wet days vs normal, hail, risk score and band. Free.' + SFR_NOTE,
  { year: SFR_YEAR }, async (a) => stormCall('towns', a, 'seed-frost')
);
server.tool(
  'seed_frost_season',
  'Alberta Seed-Lot Frost Risk: every harvest year 2010 on for one cell (killing and light frost dates, frost hours to Sep 15, lowest temp, wet/soak days and rain vs normal, longest wet run, hail-likely days, score points and band, vigour_test_flag) plus normals and, Aug-Oct, the RDPS frost outlook. Needs a Seed-Lot Frost Risk Pro key (DRIFTWEST_STORM_KEY).' + SFR_NOTE,
  SFR_LOC, async (a) => stormCall('season', a, 'seed-frost')
);
server.tool(
  'seed_frost_days',
  'Alberta Seed-Lot Frost Risk daily rows Aug 1 - Oct 31 for one cell and harvest year: lowest hourly temp, hours <= -2 C and <= 0 C, rain mm. Needs a Seed-Lot Frost Risk Pro key.' + SFR_NOTE,
  { ...SFR_LOC, year: SFR_YEAR }, async (a) => stormCall('days', a, 'seed-frost')
);
server.tool(
  'seed_frost_check',
  'Alberta Seed-Lot Frost Risk list check: screen up to 200 seed lots by origin (legal land descriptions, townships or "lat,lon", separated by ";") for one harvest year: killing frost date, frost by Sep 15, wet days vs normal, hail, score, band and vigour_test_flag (killing frost by Sep 25, 5+ wet days over normal, or 2+ hail days over normal). Tells a seed buyer or lab which lots to vigour-test first. Needs a Seed-Lot Frost Risk Pro key.' + SFR_NOTE,
  { list: z.string().describe('Lots separated by ";" e.g. "NE-12-40-20-W4;SW-3-41-21-W4;40-20-W4;55.17,-118.8"'), year: SFR_YEAR },
  async (a) => stormCall('check', a, 'seed-frost')
);
server.tool(
  'seed_frost_grid',
  'Alberta Seed-Lot Frost Risk for every cell in a box (default all Alberta, 1,562 cells) for one harvest year: score, band, frost date and hours, wet days vs normal, hail. CSV available. Needs a Seed-Lot Frost Risk Pro key.' + SFR_NOTE,
  { year: SFR_YEAR, south: z.number().optional(), north: z.number().optional(), west: z.number().optional(), east: z.number().optional(), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('grid', a, 'seed-frost')
);
server.tool(
  'seed_frost_rank',
  'Alberta Seed-Lot Frost Risk: the highest-risk cells for a harvest year (where seed lots most need a vigour test), with nearest town, score, frost date and wet days vs normal. Needs a Seed-Lot Frost Risk Pro key.' + SFR_NOTE,
  { year: SFR_YEAR, n: z.number().int().optional().describe('1-200, default 25') }, async (a) => stormCall('rank', a, 'seed-frost')
);
server.tool(
  'seed_frost_province',
  'Alberta Seed-Lot Frost Risk province summary per harvest year 2010 on: cells with killing frost by Sep 15 and Sep 30, median frost date, median wet days vs normal, median and p90 score, cells high or severe, and the same by region (south, central, northeast, northwest, Peace). Needs a Seed-Lot Frost Risk Pro key.' + SFR_NOTE,
  {}, async (a) => stormCall('province', a, 'seed-frost')
);

// ── BC Gold River Low-Water Days (driftwest.xyz/gold-river.html) ──
const GLW_G = z.string().max(80).describe('River gauge number, e.g. 08KH006, or its name, e.g. "Quesnel River near Quesnel". Use gold_river_near to find one');
const GLW_X = z.enum(['json', 'csv']).optional();
const GLW_NOTE = ' Low water is not permission to dig (claims, permits, fish windows and First Nations rights apply), a gauge is not a photo of one bar, and this is not for river safety.';
const GLW_PRO = ' Needs a Gold River Low-Water key (DRIFTWEST_STORM_KEY).';
server.tool(
  'gold_river_now',
  'BC Gold River Low-Water Days. The May to October season across 127 BC river gauges near placer (river gold) claims: how many rivers had more low-water days than normal, and the 12 gauges with the most claims on their river. Free without a key (20 lookups/day).' + GLW_NOTE,
  {}, async (a) => stormCall('now', a, 'gold-river')
);
server.tool(
  'gold_river_near',
  'BC Gold River Low-Water Days. The 5 river gauges nearest a BC town or point, with low-water days this season against normal and flow now as a percent of the low-water mark. Free without a key (20 lookups/day).' + GLW_NOTE,
  { town: z.string().optional().describe('BC town or place name, e.g. Quesnel. Or give lat and lon'), lat: z.number().min(48).max(60.1).optional(), lon: z.number().min(-139.5).max(-113.5).optional() }, async (a) => stormCall('near', a, 'gold-river')
);
server.tool(
  'gold_river_gauge',
  'BC Gold River Low-Water Days. One river gauge: low-water days this season against normal, first low day, longest low run, last big flood, and flow now as a percent of the low-water mark. Free without a key (20 lookups/day).' + GLW_NOTE,
  { gauge: GLW_G }, async (a) => stormCall('gauge', a, 'gold-river')
);
server.tool(
  'gold_river_check',
  'BC Gold River Low-Water Days. How it was checked: bare gravel in satellite photos on low and other days, live readings against the final archive, and how far a nearby gauge can be trusted. Free without a key (20 lookups/day).',
  {}, async (a) => stormCall('check', a, 'gold-river')
);
server.tool(
  'gold_river_list',
  'BC Gold River Low-Water Days. All gauges for one season: low-water days, normal, difference, first low day, last big flood and claims on the river.' + GLW_PRO,
  { year: z.number().int().min(1960).optional().describe('Default the season under way, or the last one'), sort: z.enum(['claims', 'low_days', 'difference', 'pct', 'flood']).optional(), format: GLW_X }, async (a) => stormCall('list', a, 'gold-river')
);
server.tool(
  'gold_river_history',
  'BC Gold River Low-Water Days. Every season at one gauge: low days in total and by month, first low day, longest run.' + GLW_PRO,
  { gauge: GLW_G, format: GLW_X }, async (a) => stormCall('history', a, 'gold-river')
);
server.tool(
  'gold_river_days',
  'BC Gold River Low-Water Days. Day by day for one year: flow as a percent of the low-water mark, and whether it was a low day.' + GLW_PRO,
  { gauge: GLW_G, year: z.number().int().min(1960).optional(), format: GLW_X }, async (a) => stormCall('days', a, 'gold-river')
);
server.tool(
  'gold_river_plan',
  'BC Gold River Low-Water Days. For planned dates between May 1 and October 31: how often the river was low on those dates, 1991-2020 and the last 10 years. Not a forecast.' + GLW_PRO + GLW_NOTE,
  { gauge: GLW_G, from: z.string().describe('MM-DD'), to: z.string().describe('MM-DD'), format: GLW_X }, async (a) => stormCall('plan', a, 'gold-river')
);
server.tool(
  'gold_river_floods',
  'BC Gold River Low-Water Days. Big floods at one gauge (above the level 1 yearly peak in 5 reached) and every yearly peak against a typical one.' + GLW_PRO,
  { gauge: GLW_G, format: GLW_X }, async (a) => stormCall('floods', a, 'gold-river')
);
server.tool(
  'gold_river_match',
  'BC Gold River Low-Water Days. The river gauge for a BC placer claim number: on the same river (with km along the river) or only the nearest gauge, plus how low the river is.' + GLW_PRO,
  { claim: z.number().int().positive().describe('Placer tenure number') }, async (a) => stormCall('match', a, 'gold-river')
);
server.tool(
  'gold_river_claims',
  'BC Gold River Low-Water Days. Placer claims that use one gauge: those on its river, and those with only a nearby gauge.' + GLW_PRO,
  { gauge: GLW_G, format: GLW_X }, async (a) => stormCall('claims', a, 'gold-river')
);
server.tool(
  'gold_river_watch',
  'BC Gold River Low-Water Days. List, add or remove email alerts for when a river drops to low water (May to October) or reaches flood level. Emails only go to the address the key was bought with. Add or remove only when the user asks for it.' + GLW_PRO,
  { action: z.enum(['list', 'add', 'remove']).optional().describe('Default list'), gauge: z.string().max(80).optional(), claim: z.number().int().positive().optional().describe('Placer claim number, in place of gauge'), kind: z.enum(['low', 'flood']).optional().describe('Default low'), pct: z.number().min(20).max(300).optional().describe('Alert level as percent of the low-water mark, default 100'), id: z.number().int().positive().optional().describe('Alert id to remove') }, async (a) => stormCall('watch', a, 'gold-river')
);

// ── Vancouver Ships-at-Anchor Count (driftwest.xyz/ships-at-anchor.html) ──
const ANC_A = z.enum(['overflow', 'english-bay', 'captain-passage', 'cowichan-bay', 'houstoun-passage', 'kulleet-bay', 'ladysmith', 'plumper-sound', 'trincomali-channel']).optional().describe('Default overflow = all 32 Southern Gulf Islands berths');
const ANC_D = z.string().optional().describe('YYYY-MM-DD');
const ANC_X = z.enum(['json', 'csv']).optional();
const ANC_NOTE = ' Counted from satellite radar every few days: ships can come and go between looks, a passing ship can count as anchored, and radar cannot name a ship or its cargo. Not for navigation or late-ship claims.';
const ANC_PRO = ' Needs a Ships-at-Anchor key (DRIFTWEST_STORM_KEY).';
server.tool(
  'ships_at_anchor_now',
  'Vancouver Ships-at-Anchor Count. Latest look: big ships at the 32 Southern Gulf Islands overflow berths (count, percent full, difference from normal for the month) and in English Bay, plus averages by year and for the last 12 months. Free without a key (20 lookups/day).' + ANC_NOTE,
  {}, async (a) => stormCall('now', a, 'anchored')
);
server.tool(
  'ships_at_anchor_areas',
  'Vancouver Ships-at-Anchor Count. Latest count for each overflow area (Plumper Sound, Cowichan Bay, Trincomali Channel and more) against normal. Free without a key (20 lookups/day).' + ANC_NOTE,
  { format: ANC_X }, async (a) => stormCall('areas', a, 'anchored')
);
server.tool(
  'ships_at_anchor_check',
  'Vancouver Ships-at-Anchor Count. How the counts were checked: by eye, and against the port authority figures. Free without a key (20 lookups/day).',
  {}, async (a) => stormCall('check', a, 'anchored')
);
server.tool(
  'ships_at_anchor_looks',
  'Vancouver Ships-at-Anchor Count. Every radar look between two dates: overflow ships, berths seen, percent full, English Bay ships and the normals for the month.' + ANC_PRO + ANC_NOTE,
  { from: ANC_D, to: ANC_D, format: ANC_X }, async (a) => stormCall('looks', a, 'anchored')
);
server.tool(
  'ships_at_anchor_months',
  'Vancouver Ships-at-Anchor Count. Monthly average, lowest and highest count since 2016 against normal, for one area. month= keeps one calendar month.' + ANC_PRO,
  { area: ANC_A, month: z.number().int().min(1).max(12).optional(), format: ANC_X }, async (a) => stormCall('months', a, 'anchored')
);
server.tool(
  'ships_at_anchor_years',
  'Vancouver Ships-at-Anchor Count. Average, lowest and highest count per year for one area.' + ANC_PRO,
  { area: ANC_A, format: ANC_X }, async (a) => stormCall('years', a, 'anchored')
);
server.tool(
  'ships_at_anchor_berths',
  'Vancouver Ships-at-Anchor Count. Each overflow berth: share of looks with a ship between two dates, and whether a ship was there at the last look. Berth numbers and spots are ours, not chart positions.' + ANC_PRO,
  { from: ANC_D, to: ANC_D, format: ANC_X }, async (a) => stormCall('berths', a, 'anchored')
);
server.tool(
  'ships_at_anchor_berth',
  'Vancouver Ships-at-Anchor Count. The history of one overflow berth, look by look and by year.' + ANC_PRO,
  { id: z.string().max(8).describe('Berth id from ships_at_anchor_berths, e.g. PS1'), from: ANC_D, to: ANC_D, format: ANC_X }, async (a) => stormCall('berth', a, 'anchored')
);
server.tool(
  'ships_at_anchor_ships',
  'Vancouver Ships-at-Anchor Count. Where each ship lay in one look: position, rough length and direction. No names: radar cannot tell.' + ANC_PRO,
  { look: z.string().max(20).optional().describe('Look id or YYYY-MM-DD from ships_at_anchor_looks, default the newest'), format: ANC_X }, async (a) => stormCall('ships', a, 'anchored')
);
server.tool(
  'ships_at_anchor_plan',
  'Vancouver Ships-at-Anchor Count. What past looks showed for one calendar month: low, middle, high and highest counts. Not a forecast.' + ANC_PRO,
  { area: ANC_A, month: z.number().int().min(1).max(12) }, async (a) => stormCall('plan', a, 'anchored')
);
server.tool(
  'ships_at_anchor_watch',
  'Vancouver Ships-at-Anchor Count. List, add or remove email alerts for when an area crosses a level. Give one of above, below, percent or over_normal. Emails only go to the address the key was bought with. Add or remove only when the user asks for it.' + ANC_PRO,
  { action: z.enum(['list', 'add', 'remove']).optional().describe('Default list'), area: ANC_A, above: z.number().min(1).max(60).optional().describe('Ships at or above'), below: z.number().min(0).max(60).optional().describe('Ships at or below'), percent: z.number().min(1).max(100).optional().describe('Percent of overflow berths full, at or above'), over_normal: z.number().min(1).max(60).optional().describe('Ships above the 2023-2025 average for the month'), id: z.number().int().positive().optional().describe('Alert id to remove') }, async (a) => stormCall('watch', a, 'anchored')
);

// ── BC River Gold Claim Watch (driftwest.xyz/gold-claims.html) ──
const GOLD_W = { town: z.string().optional().describe('BC town or place name, e.g. Wells. Or give lat and lon'), lat: z.number().min(48).max(60.1).optional(), lon: z.number().min(-139.5).max(-113.5).optional() };
const GOLD_KM = z.number().min(1).max(100).optional().describe('Radius in km, default 25');
const GOLD_KM5 = z.number().min(1).max(30).optional().describe('Radius in km, default 5');
const GOLD_X = z.enum(['json', 'csv']).optional();
const GOLD_NOTE = ' A claim near its last day is not available ground: the holder can renew until midnight, and new claims go through First Nations consultation. The score is not an estimate of gold. Mineral Titles Online is the official record.';
const GOLD_PRO = ' Needs a River Gold Claim Watch key (DRIFTWEST_STORM_KEY).';
server.tool(
  'gold_claims_soon',
  'BC River Gold Claim Watch. All of BC now: placer claims that end within 7, 30 and 90 days, hectares, how many have a top-5% stream gold sample within 5 km, and the busiest areas. Free without a key (20 lookups/day).' + GOLD_NOTE,
  {}, async (a) => stormCall('soon', a, 'gold-claims')
);
server.tool(
  'gold_claims_near',
  'BC River Gold Claim Watch. Around one place: placer claims, leases and applications, how many end within 7, 30 and 90 days, middle and best ground score, and the next three to end. Free without a key (20 lookups/day).' + GOLD_NOTE,
  { ...GOLD_W, km: GOLD_KM }, async (a) => stormCall('near', a, 'gold-claims')
);
server.tool(
  'gold_claims_claim',
  'BC River Gold Claim Watch. One placer claim by tenure number: days left, 0-100 score and its parts, best stream sample within 5 km, earlier claims on the same ground, reserves, overlapping titles, outline and changes. Free without a key (20 lookups/day).' + GOLD_NOTE,
  { claim: z.number().int().positive().describe('Tenure number, e.g. 1092384') }, async (a) => stormCall('claim', a, 'gold-claims')
);
server.tool(
  'gold_claims_check',
  'BC River Gold Claim Watch. How the numbers were checked: an independent recount, whether high-scoring claims are kept more often, and claims against random ground. Free without a key (20 lookups/day).',
  {}, async (a) => stormCall('check', a, 'gold-claims')
);
server.tool(
  'gold_claims_list',
  'BC River Gold Claim Watch. The full list for an area or all of BC: claims that end within N days, or all claims, leases or applications, sorted by days left, score, size or distance.' + GOLD_PRO + GOLD_NOTE,
  { ...GOLD_W, km: GOLD_KM, type: z.enum(['due', 'claims', 'leases', 'applications', 'all']).optional().describe('Default due = claims that end within days'), days: z.number().int().min(0).max(4000).optional().describe('For type due, default 90'), min_score: z.number().min(0).max(100).optional(), open: z.enum(['1']).optional().describe('1 = leave out ground a reserve blocks or another title holds'), sort: z.enum(['days', 'score', 'hectares', 'distance']).optional(), limit: z.number().int().min(1).max(500).optional(), offset: z.number().int().min(0).optional(), format: z.enum(['json', 'csv', 'geojson']).optional() }, async (a) => stormCall('list', a, 'gold-claims')
);
server.tool(
  'gold_claims_areas',
  'BC River Gold Claim Watch. Every area ranked by claims that end within 90 days, with hectares, strong samples and top and middle score.' + GOLD_PRO + GOLD_NOTE,
  { format: GOLD_X }, async (a) => stormCall('areas', a, 'gold-claims')
);
server.tool(
  'gold_claims_changes',
  'BC River Gold Claim Watch. What changed on the provincial file, from our own daily record since 2026-12-28: renewed, lapsed, new applications, new claims and approvals, for an area or all of BC.' + GOLD_PRO + GOLD_NOTE,
  { ...GOLD_W, km: GOLD_KM, from: z.string().optional().describe('YYYY-MM-DD, default 7 days ago'), to: z.string().optional().describe('YYYY-MM-DD, default today'), what: z.enum(['renewed', 'lapsed', 'ended', 'new_application', 'new_title', 'approved', 'application_closed', 'date_moved_back', 'protected', 'protection_ended']).optional(), format: GOLD_X }, async (a) => stormCall('changes', a, 'gold-claims')
);
server.tool(
  'gold_claims_samples',
  'BC River Gold Claim Watch. Government stream and moss samples with a gold reading (ppb) around a place, strongest first.' + GOLD_PRO + ' One high reading can come from a single grain of gold, and most samples are decades old.',
  { ...GOLD_W, km: GOLD_KM5, format: GOLD_X }, async (a) => stormCall('samples', a, 'gold-claims')
);
server.tool(
  'gold_claims_past',
  'BC River Gold Claim Watch. Earlier placer claims around a place that are no longer held, with size and estimated year issued.' + GOLD_PRO,
  { ...GOLD_W, km: GOLD_KM5, format: GOLD_X }, async (a) => stormCall('past', a, 'gold-claims')
);
server.tool(
  'gold_claims_watch',
  'BC River Gold Claim Watch. List, add or remove email alerts: an area (claims newly inside N days, and changes) or one claim (60, 30, 14, 7, 3 and 1 days before its date). Emails only go to the address the key was bought with. Add or remove only when the user asks for it. Alerts can be late or missed, so claim holders should keep their own reminders.' + GOLD_PRO,
  { action: z.enum(['list', 'add', 'remove']).optional().describe('Default list'), ...GOLD_W, km: GOLD_KM, days: z.number().int().min(1).max(180).optional().describe('Days ahead for an area alert, default 30'), min_score: z.number().min(0).max(100).optional(), claim: z.number().int().positive().optional().describe('Watch one claim instead of an area'), id: z.number().int().positive().optional().describe('Alert id to remove') }, async (a) => stormCall('watch', a, 'gold-claims')
);
server.tool(
  'gold_claims_report',
  'BC River Gold Claim Watch. The full one-area report (up to 40 km): claims that end within 180 days, highest scores, samples, applications, reserves and past claims, with a PDF link when pdf is 1. Needs a broker key; one PDF can also be bought at driftwest.xyz/gold-claims.html.' + GOLD_NOTE,
  { ...GOLD_W, km: z.number().min(1).max(40).optional().describe('Radius in km, default 25'), label: z.string().max(60).optional(), pdf: z.enum(['1']).optional() }, async (a) => stormCall('report', a, 'gold-claims')
);

// ── BC Port Grain Rain-Stop Hours (driftwest.xyz/port-rain.html) ──
const DOCK_P = { port: z.enum(['vancouver', 'prince-rupert', 'west-vancouver']).describe('west-vancouver = second gauge for Vancouver') };
const DOCK_F = z.string().optional().describe('YYYY-MM-DD or YYYY-MM-DDTHH:MM, BC clock time');
const DOCK_T = z.string().optional().describe('Same format; default the newest reading');
const DOCK_C = { cut: z.number().min(0.2).max(5).optional().describe('Wet-hour cut-off in mm, default 0.2') };
const DOCK_G = { min_hours: z.number().int().min(2).max(72).optional().describe('Dry-gap length in hours, default 8') };
const DOCK_X = z.enum(['json', 'csv']).optional();
const DOCK_NOTE = " Counts wet hours (0.2 mm or more) at the Environment Canada gauge nearest the port. Not a record of when a terminal stopped or whether contract time counted; not legal advice.";
server.tool(
  'port_rain_now',
  "BC Port Grain Rain-Stop Hours. Vancouver, West Vancouver and Prince Rupert now: wet or dry, last 24 h, hours since the last 8-hour dry gap, and this month, winter and year against normal. Free without a key (20 lookups/day)." + DOCK_NOTE,
  {}, async (a) => stormCall('now', a, 'port-rain')
);
server.tool(
  'port_rain_port',
  "BC Port Grain Rain-Stop Hours. One port gauge in full: now, this month, winter and year against normal, and the usual year and winter. Free without a key (20 lookups/day)." + DOCK_NOTE,
  { ...DOCK_P }, async (a) => stormCall('port', a, 'port-rain')
);
server.tool(
  'port_rain_ship',
  "BC Port Grain Rain-Stop Hours. One ship's stay (any dates): wet hours, share, normal for the same dates, % of normal, dry gaps of 8+ hours, rain, and the second gauge for Vancouver. Free without a key (20 lookups/day)." + DOCK_NOTE,
  { ...DOCK_P, from: z.string().describe('YYYY-MM-DD or YYYY-MM-DDTHH:MM, BC clock time'), to: z.string().describe('Same format; a plain date includes that whole day. Up to 62 days'), ...DOCK_C, ...DOCK_G }, async (a) => stormCall('ship', a, 'port-rain')
);
server.tool(
  'port_rain_check',
  "BC Port Grain Rain-Stop Hours. How the numbers were checked: against official daily totals, live against final readings, an independent recount, the two Vancouver gauges, and dropped readings. Free without a key (20 lookups/day)." + DOCK_NOTE,
  {}, async (a) => stormCall('check', a, 'port-rain')
);
server.tool(
  'port_rain_hours',
  "BC Port Grain Rain-Stop Hours. Every hour with its reading and wet, dry or unknown, with West Vancouver beside Vancouver. Up to 62 days. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, from: DOCK_F, to: DOCK_T, ...DOCK_C, format: DOCK_X }, async (a) => stormCall('hours', a, 'port-rain')
);
server.tool(
  'port_rain_days',
  "BC Port Grain Rain-Stop Hours. Wet hours, dry-gap hours and rain per day, with the total against normal. Up to 400 days. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, from: DOCK_F, to: DOCK_T, ...DOCK_C, ...DOCK_G, format: DOCK_X }, async (a) => stormCall('days', a, 'port-rain')
);
server.tool(
  'port_rain_gaps',
  "BC Port Grain Rain-Stop Hours. Every dry gap long enough to work (8+ hours by default). Up to 400 days. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, from: DOCK_F, to: DOCK_T, ...DOCK_C, ...DOCK_G, format: DOCK_X }, async (a) => stormCall('gaps', a, 'port-rain')
);
server.tool(
  'port_rain_spells',
  "BC Port Grain Rain-Stop Hours. Longest wet spells with no 8-hour break. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, from: DOCK_F, to: DOCK_T, over: z.number().min(1).max(500).optional().describe('Shortest spell to list in hours, default 24'), ...DOCK_C, format: DOCK_X }, async (a) => stormCall('spells', a, 'port-rain')
);
server.tool(
  'port_rain_months',
  "BC Port Grain Rain-Stop Hours. Wet hours for every month on record, against normal, with rank. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, month: z.number().int().min(1).max(12).optional().describe('Only this calendar month'), from: z.string().optional().describe('YYYY-MM'), to: z.string().optional().describe('YYYY-MM'), ...DOCK_C, format: DOCK_X }, async (a) => stormCall('months', a, 'port-rain')
);
server.tool(
  'port_rain_winters',
  "BC Port Grain Rain-Stop Hours. Wet hours for every October to March winter, against normal, with rank. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, ...DOCK_C, format: DOCK_X }, async (a) => stormCall('winters', a, 'port-rain')
);
server.tool(
  'port_rain_years',
  "BC Port Grain Rain-Stop Hours. Wet hours for every year, against normal, with rank. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, ...DOCK_C, format: DOCK_X }, async (a) => stormCall('years', a, 'port-rain')
);
server.tool(
  'port_rain_plan',
  "BC Port Grain Rain-Stop Hours. Planning odds for a stay of N days in a given month: dry, middle and wet cases counted from past stays. Not a forecast. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { ...DOCK_P, month: z.number().int().min(1).max(12), days: z.number().min(1).max(30).optional().describe('Length of stay, default 5'), ...DOCK_C, ...DOCK_G }, async (a) => stormCall('plan', a, 'port-rain')
);
server.tool(
  'port_rain_compare',
  "BC Port Grain Rain-Stop Hours. How often the two Vancouver gauges disagree on wet or dry, for any dates since 2016. Needs a Port Rain-Stop Hours Pro key (DRIFTWEST_STORM_KEY)." + DOCK_NOTE,
  { from: DOCK_F, to: DOCK_T, ...DOCK_C }, async (a) => stormCall('compare', a, 'port-rain')
);
server.tool(
  'port_rain_report',
  "BC Port Grain Rain-Stop Hours. The full port rain report for one stay (up to 31 days), with a PDF link when pdf is 1. Exporter tier only ($1.5k/yr); one report can be bought for $99 at driftwest.xyz/port-rain.html." + DOCK_NOTE,
  { ...DOCK_P, from: z.string(), to: z.string(), ...DOCK_C, label: z.string().max(60).optional().describe('Your reference'), pdf: z.enum(['1']).optional() }, async (a) => stormCall('report', a, 'port-rain')
);

// ── Western Canada Insolvency Rate Map (driftwest.xyz/insolvency-map.html) ──
const INS_A = { fsa: z.string().describe('First 3 characters of a BC or Alberta postal code, e.g. V1Y') };
const INS_M = z.string().optional().describe('YYYY-MM, the last month of the 12; default latest');
const INS_P = z.enum(['BC', 'AB']).optional().describe('Default both');
const INS_L = z.string().describe('Comma-separated postal areas, optionally with a number held: V1Y:120,V4B:30');
const INS_CSV = z.enum(['json', 'csv']).optional();
const INS_NOTE = ' Consumer bankruptcies + proposals, 12-month totals from federal filings; resident counts are estimates; counts under 5 are hidden. Not a forecast. For areas, never for approving, refusing or pricing credit for a person.';
const INS_PRO = ' Needs an Insolvency Rate Map Pro key (DRIFTWEST_STORM_KEY).';
server.tool(
  'insolvency_point',
  "Western Canada Insolvency Rate Map. One postal area: filings in the last 12 months, rate per 1,000 residents with its 90% range, rank in the province and the typical area. Free without a key (20 lookups/day)." + INS_NOTE,
  { fsa: INS_A.fsa.optional(), lat: z.number().optional().describe("Or latitude (nearest area centre)"), lon: z.number().optional().describe("and longitude") }, async (a) => stormCall('point', a, 'insolvency')
);
server.tool(
  'insolvency_now',
  "Western Canada Insolvency Rate Map. BC and Alberta totals for the last 12 months: filings, change on last year, rate, typical area, and how many areas rose or fell by more than normal wobble. Free without a key." + INS_NOTE,
  {}, async (a) => stormCall('now', a, 'insolvency')
);
server.tool(
  'insolvency_check',
  "Western Canada Insolvency Rate Map. How the numbers were checked: against the yearly federal files, the wobble test, and whether past rises held. Free without a key." + INS_NOTE,
  {}, async (a) => stormCall('check', a, 'insolvency')
);
server.tool(
  'insolvency_area',
  "Western Canada Insolvency Rate Map. One postal area in full: change on last year with the wobble flag, bankruptcies and proposals, change since 2019, and history." + INS_PRO + INS_NOTE,
  { ...INS_A, month: INS_M, history: z.enum(["0", "all"]).optional().describe("0 = none, all = every month since 2013; default yearly points plus 24 months"), format: INS_CSV }, async (a) => stormCall('area', a, 'insolvency')
);
server.tool(
  'insolvency_table',
  "Western Canada Insolvency Rate Map. Every postal area for one month: rate, range, rank, change and flags." + INS_PRO + INS_NOTE,
  { province: INS_P, month: INS_M, format: INS_CSV }, async (a) => stormCall('table', a, 'insolvency')
);
server.tool(
  'insolvency_movers',
  "Western Canada Insolvency Rate Map. Areas whose filings changed by more than normal wobble, with how many flags chance alone would raise." + INS_PRO + INS_NOTE,
  { province: INS_P, month: INS_M, level: z.enum(["clear", "possible"]).optional(), direction: z.enum(["rise", "fall"]).optional(), against: z.enum(["province"]).optional().describe("province = take out the province-wide change first"), format: INS_CSV }, async (a) => stormCall('movers', a, 'insolvency')
);
server.tool(
  'insolvency_top',
  "Western Canada Insolvency Rate Map. Areas with the highest or lowest rates." + INS_PRO + INS_NOTE,
  { province: INS_P, month: INS_M, order: z.enum(["highest", "lowest"]).optional(), limit: z.number().min(1).max(200).optional() }, async (a) => stormCall('top', a, 'insolvency')
);
server.tool(
  'insolvency_towns',
  "Western Canada Insolvency Rate Map. The same numbers added up by town or city." + INS_PRO + INS_NOTE,
  { province: INS_P, city: z.string().optional(), month: INS_M, format: INS_CSV }, async (a) => stormCall('towns', a, 'insolvency')
);
server.tool(
  'insolvency_provinces',
  "Western Canada Insolvency Rate Map. BC and Alberta, every month since 2013 (12-month totals)." + INS_PRO + INS_NOTE,
  { province: INS_P, format: INS_CSV }, async (a) => stormCall('provinces', a, 'insolvency')
);
server.tool(
  'insolvency_near',
  "Western Canada Insolvency Rate Map. Areas within a distance of a postal area or point, for picking an office location." + INS_PRO + INS_NOTE,
  { fsa: INS_A.fsa.optional(), lat: z.number().optional(), lon: z.number().optional(), km: z.number().min(1).max(300).optional().describe("Default 15"), month: INS_M }, async (a) => stormCall('near', a, 'insolvency')
);
server.tool(
  'insolvency_portfolio',
  "Western Canada Insolvency Rate Map. Your list of areas, weighted by loans or customers held: average rate, which are rising, and the share held in rising areas." + INS_PRO + INS_NOTE,
  { areas: INS_L, month: INS_M, format: INS_CSV }, async (a) => stormCall('portfolio', a, 'insolvency')
);
server.tool(
  'insolvency_sheet',
  "Western Canada Insolvency Rate Map. The monthly sheet of your areas as CSV. Firm tier only ($1.5k/yr)." + INS_NOTE,
  { areas: INS_L, month: INS_M }, async (a) => stormCall('sheet', a, 'insolvency')
);

// ── BC Mountain Highway Closure Hours (driftwest.xyz/highway-closures.html) ──
const ROAD_C = {
  corridor: z.string().optional().describe('rogers-pass, kicking-horse, eagle-pass, fraser-canyon, coquihalla, merritt-kamloops, connector, hope-princeton, kootenay-pass, paulson, duffey-lake, sea-to-sky, skeena or pine-pass'),
  lat: z.number().optional().describe('Or latitude: uses the nearest corridor within 60 km'), lon: z.number().optional().describe('and longitude')
};
const ROAD_CAUSE = z.enum(['avalanche', 'wildfire', 'slide_flood', 'crash', 'weather', 'downed_lines_trees', 'police', 'works', 'other']).optional().describe('Only this cause');
const ROAD_CSV = z.enum(['json', 'csv']).optional();
const ROAD_NOTE = ' Read from DriveBC posts, both directions fully closed, times as posted. Feb 1 to Dec 26, 2026 is only partly known, so those totals are "at least". Not for trip or safety decisions: check DriveBC.ca.';
const ROAD_PRO = ' Needs a BC Highway Closure Hours Pro key (DRIFTWEST_STORM_KEY).';
server.tool(
  'road_closures_point',
  "BC Mountain Highway Closure Hours. One BC mountain highway corridor (by name or nearest to lat/lon): closed right now or not, hours fully closed in the last 7 days, this winter and the last full year against the usual year, number of closures, longest and its cause, and the odds a closure lasts 2, 4, 8, 12 or 24+ hours. Free without a key (20 lookups/day)." + ROAD_NOTE,
  { ...ROAD_C }, async (a) => stormCall('point', a, 'road-closures')
);
server.tool(
  'road_closures_corridors',
  "BC Mountain Highway Closure Hours. All 14 corridors side by side: closed now, hours this week, this winter and last year, usual year, and odds of 4+ hours. Free without a key." + ROAD_NOTE,
  { format: ROAD_CSV }, async (a) => stormCall('corridors', a, 'road-closures')
);
server.tool(
  'road_closures_now',
  "BC Mountain Highway Closure Hours. What is fully closed right now on the 14 corridors: since when, cause, DriveBC wording, detour, and the odds the total reaches 4, 8, 12 or 24 hours given how long it has been closed. Free without a key." + ROAD_NOTE,
  {}, async (a) => stormCall('now', a, 'road-closures')
);
server.tool(
  'road_closures_check',
  "BC Mountain Highway Closure Hours. Track record of the closure-length odds: skill, odds bands said vs happened, method notes. Free without a key." + ROAD_NOTE,
  {}, async (a) => stormCall('check', a, 'road-closures')
);
server.tool(
  'road_closures_list',
  "BC Mountain Highway Closure Hours. Every closure since June 2006 for one or more corridors and dates: start, end, hours, cause, how the end is known, detour. Up to 1,000 per call." + ROAD_PRO + ROAD_NOTE,
  { corridor: z.string().optional().describe('One or more corridor ids, comma separated; default all'), from: z.string().optional().describe('YYYY-MM-DD, default a year ago'), to: z.string().optional().describe('YYYY-MM-DD'), cause: ROAD_CAUSE, min_hours: z.number().optional().describe('Only closures at least this long'), planned: z.enum(['1']).optional().describe('1 = include planned works'), format: ROAD_CSV }, async (a) => stormCall('closures', a, 'road-closures')
);
server.tool(
  'road_closures_closure',
  "BC Mountain Highway Closure Hours. One closure with DriveBC's own wording for each update. Get the id from road_closures_list." + ROAD_PRO + ROAD_NOTE,
  { id: z.string().describe('Closure id, e.g. rogers-pass-20251212T1759') }, async (a) => stormCall('closure', a, 'road-closures')
);
server.tool(
  'road_closures_at',
  "BC Mountain Highway Closure Hours. Was this highway fully closed at this moment? For checking a late load or a claim: yes, no or can't tell, with the closure and any others within a day." + ROAD_PRO + ROAD_NOTE,
  { ...ROAD_C, time: z.string().describe('YYYY-MM-DDTHH:MM, BC time') }, async (a) => stormCall('at', a, 'road-closures')
);
server.tool(
  'road_closures_years',
  "BC Mountain Highway Closure Hours. Hours closed, closures and longest closure for every year since 2007, with the usual year and range." + ROAD_PRO + ROAD_NOTE,
  { ...ROAD_C, format: ROAD_CSV }, async (a) => stormCall('years', a, 'road-closures')
);
server.tool(
  'road_closures_winters',
  "BC Mountain Highway Closure Hours. The same per winter (October to April), plus this winter against the usual for the date." + ROAD_PRO + ROAD_NOTE,
  { ...ROAD_C, format: ROAD_CSV }, async (a) => stormCall('winters', a, 'road-closures')
);
server.tool(
  'road_closures_months',
  "BC Mountain Highway Closure Hours. Average and usual hours closed by calendar month, closures per month and the chance of a 4+ hour closure in that month." + ROAD_PRO + ROAD_NOTE,
  { ...ROAD_C, format: ROAD_CSV }, async (a) => stormCall('months', a, 'road-closures')
);
server.tool(
  'road_closures_odds',
  "BC Mountain Highway Closure Hours. Odds a closure lasts 2, 4, 8, 12 or 24+ hours by cause, and given how many hours it has been closed already." + ROAD_PRO + ROAD_NOTE,
  { ...ROAD_C, cause: ROAD_CAUSE, closed_hours: z.number().min(0).max(72).optional().describe('Hours closed so far'), format: ROAD_CSV }, async (a) => stormCall('odds', a, 'road-closures')
);
server.tool(
  'road_closures_lane',
  "BC Mountain Highway Closure Hours. A whole truck lane: hours when at least one corridor on it was closed, per year and winter, usual values, and the share of winter days with a 4+ hour closure." + ROAD_PRO + ROAD_NOTE,
  { lane: z.enum(['calgary-vancouver', 'kelowna-vancouver', 'crowsnest', 'kamloops-vancouver']).optional(), corridors: z.string().optional().describe('Or your own list of corridor ids, comma separated'), format: ROAD_CSV }, async (a) => stormCall('lane', a, 'road-closures')
);
server.tool(
  'road_closures_report',
  "BC Mountain Highway Closure Hours. Dated closure report for one corridor, up to 31 days, as JSON or pdf=1 for a PDF link. Fleet tier only ($2k/yr), or buy one report for $49 on the page." + ROAD_NOTE,
  { corridor: z.string().describe('Corridor id or name'), from: z.string().describe('YYYY-MM-DD'), to: z.string().optional().describe('YYYY-MM-DD, default same day'), label: z.string().max(60).optional().describe('Reference printed on the report'), pdf: z.enum(['1']).optional() }, async (a) => stormCall('report', a, 'road-closures')
);

// ── Alberta 10-Year Extreme Weather Check (driftwest.xyz/extreme-weather-check.html) ──
const XW_SITE = {
  lat: z.number().optional().describe('Latitude (Alberta)'), lon: z.number().optional().describe('Longitude'),
  town: z.string().optional().describe('Or an Alberta town'), station: z.string().optional().describe('Or an Environment Canada station, climate id or name, e.g. "3012209"')
};
const XW_WHEN = { date: z.string().optional().describe('YYYY-MM-DD, last day of the event, 2016-01-01 or later; default the newest day held'), from: z.string().optional().describe('YYYY-MM-DD, first day of an event of several days, so it is not compared with itself') };
const XW_TEST = z.string().optional().describe('Comma list of rain1, rain3, rain5, rain30, hot, cold, gust; default all');
const XW_CSV = z.enum(['json', 'csv']).optional();
const XW_NOTE = ' Covers only the 10-year record part of the "Extreme Weather" definition in Alberta Infrastructure\'s April 2026 contract templates. Not legal advice, and a beaten mark does not mean a claim succeeds.';
const XW_PRO = ' Needs an Extreme Weather Check Pro key (DRIFTWEST_STORM_KEY).';
server.tool(
  'extreme_weather_point',
  "Alberta 10-Year Extreme Weather Check. One Alberta site (lat/lon or town) or station and one date or event: did 1, 3, 5 or 30-day rain, the day's high, the day's low or the top gust beat everything the nearest usable Environment Canada station recorded in the previous 10 years? Gives yes, no, check or unknown per measure, the mark to beat, its date and the margin. For an event of several days give from and date. Free without a key (20 lookups/day)." + XW_NOTE,
  { ...XW_SITE, ...XW_WHEN, test: XW_TEST }, async (a) => stormCall('point', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_stations',
  "Alberta 10-Year Extreme Weather Check. All reporting Alberta stations with location and how much of the last 10 years each holds for rain, heat, cold and gust. Free without a key." + XW_NOTE,
  {}, async (a) => stormCall('stations', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_beaten',
  "Alberta 10-Year Extreme Weather Check. How many Alberta stations beat a 10-year mark in a given year, by measure, with the biggest beat of each. Free without a key." + XW_NOTE,
  { year: z.number().int().optional().describe("2016 or later, default this year") }, async (a) => stormCall('beaten', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_suspect',
  "Alberta 10-Year Extreme Weather Check. Station readings that look wrong next to their neighbours, with the reason. Every check is run with and without them. Free without a key." + XW_NOTE,
  { station: XW_SITE.station }, async (a) => stormCall('suspect', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_nearby',
  "Alberta 10-Year Extreme Weather Check. The same check at the nearest stations side by side (closed ones included), because the answer can change with the station." + XW_PRO + XW_NOTE,
  { ...XW_SITE, ...XW_WHEN, test: XW_TEST, n: z.number().int().min(1).max(12).optional().describe("Stations per measure, default 6"), format: XW_CSV }, async (a) => stormCall('nearby', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_compare',
  "Alberta 10-Year Extreme Weather Check. Your own site gauge reading against the 10-year marks at the nearest stations, at the event and, if given, as of the proposal date." + XW_PRO + XW_NOTE,
  { lat: XW_SITE.lat, lon: XW_SITE.lon, town: XW_SITE.town, ...XW_WHEN, test: z.enum(["rain1", "rain3", "rain5", "rain30", "hot", "cold", "gust"]).describe("Measure"), site_value: z.number().describe("Your reading in mm, °C or km/h"), proposal_date: z.string().optional().describe("YYYY-MM-DD"), format: XW_CSV }, async (a) => stormCall('compare', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_marks',
  "Alberta 10-Year Extreme Weather Check. Today's 10-year marks: what a new event would have to beat at one station, near a site, or at every reporting station. For pricing weather risk in a bid." + XW_PRO + XW_NOTE,
  { ...XW_SITE, test: XW_TEST, format: XW_CSV }, async (a) => stormCall('marks', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_events',
  "Alberta 10-Year Extreme Weather Check. Every time a 10-year mark was beaten since 2016 at one station or within km of a site." + XW_PRO + XW_NOTE,
  { ...XW_SITE, km: z.number().min(1).max(150).optional().describe("Radius, default 50"), test: XW_TEST, format: XW_CSV }, async (a) => stormCall('events', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_days',
  "Alberta 10-Year Extreme Weather Check. Daily rain, high, low and top gust for one station, 2006 on, with suspect readings marked; up to 10 years per call." + XW_PRO + XW_NOTE,
  { station: z.string().describe("Station id or name"), from: z.string().optional().describe("YYYY-MM-DD"), to: z.string().optional().describe("YYYY-MM-DD"), format: XW_CSV }, async (a) => stormCall('days', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_sites',
  "Alberta 10-Year Extreme Weather Check. Up to 25 sites checked for one date or event in one call." + XW_PRO + XW_NOTE,
  { sites: z.string().describe("lat,lon,name;lat,lon,name"), ...XW_WHEN, test: XW_TEST, format: XW_CSV }, async (a) => stormCall('sites', a, 'extreme-weather')
);
server.tool(
  'extreme_weather_report',
  "Alberta 10-Year Extreme Weather Check. Everything in the PDF site report as JSON, or pdf=1 for a PDF link: results, biggest past periods, other stations, daily readings, contract wording. Firm tier only ($1.5k/yr), or buy one report for $99 on the page." + XW_NOTE,
  { lat: XW_SITE.lat, lon: XW_SITE.lon, town: XW_SITE.town, ...XW_WHEN, label: z.string().max(60).optional().describe("Name printed on the report"), pdf: z.enum(["1"]).optional() }, async (a) => stormCall('report', a, 'extreme-weather')
);

// ── BC Snowpack Catch-Up Odds (driftwest.xyz/snowpack-odds.html) ──
const SWE_ST = {
  station: z.string().optional().describe('Station id or name, e.g. "2F05P" or "Mission Creek"'),
  lat: z.number().optional().describe('Or latitude (British Columbia): uses the nearest station'),
  lon: z.number().optional().describe('and longitude')
};
const SWE_ANY = { ...SWE_ST, basin: z.string().optional().describe('BC snow survey basin, e.g. "Okanagan", "Upper Columbia"') };
const SWE_CSV = z.enum(['json', 'csv']).optional();
const SWE_NOTE = ' Statistical odds from past winters shifted for El Niño, not a forecast; on held-back winters 2012–2026 odds of 40–75% ran too hopeful. Normal = 1991–2020. Not for flood, avalanche or safety decisions.';
const SWE_PRO = ' Needs a Snowpack Catch-Up Odds Pro key (DRIFTWEST_STORM_KEY).';
server.tool(
  'snowpack_point',
  "BC Snowpack Catch-Up Odds. One BC snow station, the station nearest a lat/lon, or one river basin: snow water (mm), % of normal, rank against past winters, melt-loss days and odds of reaching 90% of normal by April 1. Free without a key (20 lookups/day)." + SWE_NOTE,
  SWE_ANY, async (a) => stormCall('point', a, 'snowpack')
);
server.tool(
  'snowpack_basins',
  "BC Snowpack Catch-Up Odds. All BC snow survey basins, lowest % of normal first, with rank, odds of 90% of normal by April 1 and how many stations each rests on. Free without a key." + SWE_NOTE,
  {}, async (a) => stormCall('basins', a, 'snowpack')
);
server.tool(
  'snowpack_stations',
  "BC Snowpack Catch-Up Odds. All active BC automated snow stations with location, basin, operator, today's reading and sensor status (ok, watch, short_record, fault, offline). Free without a key." + SWE_NOTE,
  { basin: SWE_ANY.basin }, async (a) => stormCall('stations', a, 'snowpack')
);
server.tool(
  'snowpack_check',
  "BC Snowpack Catch-Up Odds. Track record of the odds: blind test on winters 2012–2026 by date and odds band, stations and basins. Free without a key." + SWE_NOTE,
  {}, async (a) => stormCall('check', a, 'snowpack')
);
server.tool(
  'snowpack_sheet',
  "BC Snowpack Catch-Up Odds. Every BC snow station with a normal in one table, lowest odds first: snow water, % of normal, odds of 70, 90 and 100% by April 1, likely April 1 range in mm, mm still needed vs the usual gain." + SWE_PRO + SWE_NOTE,
  { basin: SWE_ANY.basin, format: SWE_CSV }, async (a) => stormCall('sheet', a, 'snowpack')
);
server.tool(
  'snowpack_outlook',
  "BC Snowpack Catch-Up Odds. Odds of ending at 50% to 120% of the April 1 normal for one station or basin, the likely April 1 range, what is still needed, and the odds without El Niño." + SWE_PRO + SWE_NOTE,
  { ...SWE_ANY, format: SWE_CSV }, async (a) => stormCall('outlook', a, 'snowpack')
);
server.tool(
  'snowpack_trend',
  "BC Snowpack Catch-Up Odds. How the odds of 90% by April 1 have moved day by day this winter (from November 15) for one station or basin." + SWE_PRO + SWE_NOTE,
  { ...SWE_ANY, format: SWE_CSV }, async (a) => stormCall('trend', a, 'snowpack')
);
server.tool(
  'snowpack_days',
  "BC Snowpack Catch-Up Odds. Daily snow water vs normal for one station, October to June, back to its first winter; up to 3 winters per call." + SWE_PRO + SWE_NOTE,
  { ...SWE_ST, from: z.string().optional().describe('YYYY-MM-DD'), to: z.string().optional().describe('YYYY-MM-DD'), format: SWE_CSV }, async (a) => stormCall('days', a, 'snowpack')
);
server.tool(
  'snowpack_winters',
  "BC Snowpack Catch-Up Odds. Every winter on record for one station: snow water on Dec 1, Jan 1, Feb 1, Mar 1, April 1 and May 1, peak and peak date." + SWE_PRO + SWE_NOTE,
  { ...SWE_ST, format: SWE_CSV }, async (a) => stormCall('winters', a, 'snowpack')
);
server.tool(
  'snowpack_normals',
  "BC Snowpack Catch-Up Odds. Day-by-day 1991–2020 normal for one station with 1-in-10 low and high." + SWE_PRO + SWE_NOTE,
  { ...SWE_ST, format: SWE_CSV }, async (a) => stormCall('normals', a, 'snowpack')
);

// ── Alberta Data-Centre Cooling Hours (driftwest.xyz/cooling-hours.html) ──
const COOL_LOC = {
  town: z.string().optional().describe('Alberta town, e.g. "Medicine Hat"'),
  lat: z.number().optional().describe('Or latitude, 49 to 60 (Alberta only)'),
  lon: z.number().optional().describe('Longitude, -120 to -110'),
  elev_m: z.number().optional().describe('Site elevation in metres (default: terrain height at the point)')
};
const COOL_CSV = z.enum(['json', 'csv']).optional();
const COOL_NOTE = ' Modelled, not measured at the site: ERA5 hourly 2 m temperature moved to the site elevation; at 12 held-back ECCC stations average hours >= 25 °C were typically 12% off. Normal = 2010–2025. Dry bulb only (no humidity), not an ASHRAE value or engineering design basis.';
const COOL_PRO = ' Needs a Data-Centre Cooling Hours Pro key (DRIFTWEST_STORM_KEY).';
server.tool(
  'cooling_hours_point',
  'Alberta Data-Centre Cooling Hours for one site or town: hours a year at or below 18 °C (free cooling) and at or above 25 °C and 30 °C (dry coolers and gas turbines lose capacity), 1% design-hot temperature, longest hot run and hot spell in a normal year, plus this year to date, last year and the RDPS outlook. For data-centre site selection, cooling engineers and on-site gas power. Free without a key (20 lookups/day).' + COOL_NOTE,
  COOL_LOC, async (a) => stormCall('point', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_towns',
  'Alberta Data-Centre Cooling Hours: 125 Alberta towns side by side, normal-year hours <= 18, >= 25 and >= 30 °C, design-hot temperature, longest hot runs and last year. Free without a key.' + COOL_NOTE,
  { min_pop: z.number().int().optional().describe('Only towns with at least this population') }, async (a) => stormCall('towns', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_check',
  'Alberta Data-Centre Cooling Hours station test: the feed vs ECCC stations (12 held back, 40 used in development, 9 above 1,300 m), with errors for each number and what failed. Free without a key.',
  {}, async (a) => stormCall('check', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_compare',
  'Rank up to 25 Alberta sites from coolest to hottest: normal-year hours >= 25 and >= 30 °C, hours <= 18 °C, design-hot temperature, hot runs, hottest year and this year vs normal.' + COOL_PRO + COOL_NOTE,
  { sites: z.string().describe('lat,lon[,elev_m][,name] separated by ";", e.g. "50.42,-112.64,Lomond;53.8,-113.5,Sturgeon"'), format: COOL_CSV }, async (a) => stormCall('compare', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_years',
  'Alberta Data-Centre Cooling Hours, every full year since 2010 for one site vs normal, plus this year to date.' + COOL_PRO + COOL_NOTE,
  { ...COOL_LOC, format: COOL_CSV }, async (a) => stormCall('years', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_months',
  'Alberta Data-Centre Cooling Hours by month for one site vs normal; months or days not held yet are marked.' + COOL_PRO + COOL_NOTE,
  { ...COOL_LOC, from: z.number().int().optional().describe('First year (default last year)'), to: z.number().int().optional().describe('Last year (default this year)'), format: COOL_CSV }, async (a) => stormCall('months', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_days',
  'Alberta Data-Centre Cooling Hours by day for one site, with the daily high and the source of each day (era5, rdps or forecast). Up to 400 days per call.' + COOL_PRO + COOL_NOTE,
  { ...COOL_LOC, from: z.string().optional().describe('YYYY-MM-DD, 2010-01-01 or later'), to: z.string().optional().describe('YYYY-MM-DD'), format: COOL_CSV }, async (a) => stormCall('days', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_normals',
  'Alberta Data-Centre Cooling Hours normals by month (2010–2025) for one site, with the lowest and highest year of hours >= 25 °C.' + COOL_PRO + COOL_NOTE,
  { ...COOL_LOC, format: COOL_CSV }, async (a) => stormCall('normals', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_outlook',
  'Alberta Data-Centre Cooling Hours for the next ~3 days at one site, from the ECCC RDPS model (not yet tested in summer).' + COOL_PRO + COOL_NOTE,
  { ...COOL_LOC, format: COOL_CSV }, async (a) => stormCall('outlook', a, 'cooling-hours')
);
server.tool(
  'cooling_hours_grid',
  'Alberta Data-Centre Cooling Hours for every ~25 km cell (1,562, each at its own mean height): the normal year, one year, or one month vs normal; optional bbox.' + COOL_PRO + COOL_NOTE,
  { year: z.number().int().optional().describe('2010 or later'), month: z.string().optional().describe('Or YYYY-MM'), bbox: z.string().optional().describe('lat0,lon0,lat1,lon1'), format: COOL_CSV }, async (a) => stormCall('grid', a, 'cooling-hours')
);

// ── BC Wildfire Near-Miss Index (driftwest.xyz/near-miss.html) ──
const NM_LOC = {
  lat: z.number().optional().describe('Latitude (48 to 60), best for an address'),
  lon: z.number().optional().describe('and longitude (-139 to -114)'),
  postal: z.string().optional().describe('Or a BC postal code or its first three characters, e.g. "V4T" (measured from the rough centre)'),
  town: z.string().optional().describe('Or a BC town, e.g. "Summerland", "West Kelowna", "Lytton"'),
};
const NM_NOTE = ' BC Wildfire Service fires of 20 ha or more since 1977 (5,662), distance to the nearest mapped edge (0 = inside), last 10 fire seasons vs the 40 before, checked daily. Recorded fires with no mapped outline (about 40% in 1997-2006, 3% in the last 10 seasons) are placed as a circle of their recorded size and labelled outline=false, so past and present compare fairly. A COUNT OF PAST FIRES, not a forecast or a risk rating: it ignores fuel, slope, wind, building materials and fire response, and recently burned land can be less likely to burn again. Fires outside BC are not counted (see in_bc_pct / caveats near borders). Not to be used for legal purposes. Not for a fire burning now: use BC Wildfire Service. Contains information licensed under the Open Government Licence - British Columbia; place centres from GeoNames (CC BY 4.0).';
server.tool(
  'near_miss_point',
  'BC Wildfire Near-Miss Index for one place (lat/lon, postal area or town): how many wildfires came within 5, 10 and 20 km and the closest approach in km, last 10 fire seasons vs the 40 before, with a count band. Answers "is this address in fire country?" for insurance brokers and MGAs, home inspectors, FireSmart contractors, mortgage and property due diligence. Free without a key (20 lookups/day).' + NM_NOTE,
  NM_LOC, async (a) => stormCall('point', a, 'near-miss')
);
server.tool(
  'near_miss_towns',
  'BC Wildfire Near-Miss Index for 28 BC towns (West Kelowna, Penticton, Summerland, Kamloops, Lytton, Williams Lake, Prince George, Fort St. John, Cranbrook, Vancouver...): fires within 5, 10 and 20 km, closest approach and % of land within 10 km burned, last 10 seasons vs the 40 before. Free.' + NM_NOTE,
  {}, async (a) => stormCall('towns', a, 'near-miss')
);
server.tool(
  'near_miss_report',
  'BC Wildfire Near-Miss Index full report for one place: every fire within 20 km since 1977 by name, date, size, cause and distance, distinct fire years, % of land within 10 km burned, and a count per decade. Needs a Wildfire Near-Miss Pro key (DRIFTWEST_STORM_KEY).' + NM_NOTE,
  NM_LOC, async (a) => stormCall('report', a, 'near-miss')
);
server.tool(
  'near_miss_fires',
  'BC Wildfire Near-Miss Index: list the fires within a chosen radius (1-50 km) of a place, nearest first, since a chosen year. Needs a Wildfire Near-Miss Pro key.' + NM_NOTE,
  { ...NM_LOC, radius_km: z.number().optional().describe('1-50, default 20'), from: z.number().int().optional().describe('First year, 1977 on (default 1977)') },
  async (a) => stormCall('fires', a, 'near-miss')
);
server.tool(
  'near_miss_check',
  'BC Wildfire Near-Miss Index scored sheet: up to 200 places at once (lat,lon pairs, postal codes or towns), one row each with counts, distinct years, closest approach, burned share, past comparison, band and caveats. For a broker or MGA book of properties. CSV available. Needs a Wildfire Near-Miss Pro key.' + NM_NOTE,
  { list: z.string().describe('Places separated by ";" e.g. "49.6006,-119.6778;V4T;Lytton"'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('check', a, 'near-miss')
);
server.tool(
  'near_miss_rank',
  'BC Wildfire Near-Miss Index ranking of BC towns or postal areas by fires within 20 km, closest approach, burned share, or change vs an average past decade. Needs a Wildfire Near-Miss Pro key.' + NM_NOTE,
  { kind: z.enum(['town', 'postal']).optional(), by: z.enum(['fires', 'closest', 'burned', 'change']).optional(), n: z.number().int().optional().describe('1-200, default 25'), min_pop: z.number().int().optional().describe('Towns only: minimum population, e.g. 1000') },
  async (a) => stormCall('rank', a, 'near-miss')
);
server.tool(
  'near_miss_grid',
  'BC Wildfire Near-Miss Index for every 1 km cell in a box (up to 10,000 cells): counts, distinct years, closest approach and burned share, last 10 seasons and the 40 before. CSV available. Needs a Wildfire Near-Miss Pro key.' + NM_NOTE,
  { bbox: z.string().describe('lat0,lon0,lat1,lon1 e.g. "49.5,-119.9,49.9,-119.4"'), format: z.enum(['json', 'csv']).optional() },
  async (a) => stormCall('grid', a, 'near-miss')
);

// ── BC Atmospheric-River Rain Days (driftwest.xyz/rain-days.html) ──
const RAIN_LOC = {
  lat: z.number().optional().describe('Latitude, 48.0 to 60.0 (BC)'),
  lon: z.number().optional().describe('Longitude, -139.5 to -113.5 (BC)'),
  place: z.string().optional().describe('Alternative to lat/lon: a town from rain_days_places, e.g. "Squamish", "Hope", "Tofino", "Sumas Prairie"'),
  cell: z.number().int().optional().describe('Alternative: 0.05° cell id'),
};
const RAIN_NOTE = ' Daily rain = ECCC RDPA/CaPA 24 h analysis (10 km, 12Z-12Z, day labelled by its start date) on a 0.05° BC grid (~5 km cells), archived daily since 2026-11-07 (prelim ~08 MT, final ~13 MT). Heavy day >=50 mm, very heavy >=100 mm, rain year Oct 1 - Sep 30. Percentile and 1-in-N-year return periods vs 1991-2020 normals (Copernicus ERA5 fitted to ECCC gauges; typical error and distance to the nearest gauge given; % of normal is rougher than the normals). History, normals and site status only: NOT a forecast or warning (use Environment Canada for warnings). Data Source: Environment and Climate Change Canada. Contains modified Copernicus Climate Change Service information; neither the European Commission nor ECMWF is responsible for any use made of it.';
server.tool(
  'rain_days_point',
  'BC Atmospheric-River Rain Days: for the ~5 km cell at a BC lat/lon (or town), the latest day\'s 24 h and 72 h rain with its percentile and 1-in-N-year rarity, this rain year so far (total, days >=50 mm and >=100 mm, max 24 h and 72 h, % of normal), the last 7 days, and the cell\'s 1-in-2/5/10/20/50/100-year 24 h and 72 h rain levels. For highway and rail crews staging before 100 mm days, restoration firms, property insurers and brokers, forest road crews. Free without a key (20 lookups/day).' + RAIN_NOTE,
  RAIN_LOC,
  async (a) => stormCall('point', a, 'rain-days')
);
server.tool(
  'rain_days_now',
  'BC Atmospheric-River Rain Days: the latest rain day across BC: how many of BC\'s 52,838 cells got >=50 mm and >=100 mm, whether it was a storm day (>=500 cells >=50 mm), the wettest cell and where, the wettest towns, and the last 14 days. Free without a key.' + RAIN_NOTE,
  {},
  async (a) => stormCall('now', a, 'rain-days')
);
server.tool(
  'rain_days_storms',
  'BC Atmospheric-River Rain Days: every atmospheric-river storm in the archive (runs of days with >=500 BC cells >=50 mm): dates, peak day, cells >=50 / >=100 mm, max 24 h and 72 h with location. Free without a key.' + RAIN_NOTE,
  {},
  async (a) => stormCall('storms', a, 'rain-days')
);
server.tool(
  'rain_days_places',
  'BC Atmospheric-River Rain Days: ~48 BC towns and passes (Tofino, Squamish, Hope, Abbotsford, Sumas Prairie, Merritt, Coquihalla Summit...) with this rain year\'s total, heavy days, max 24 h and 72 h, and the latest day. Free without a key.' + RAIN_NOTE,
  {},
  async (a) => stormCall('places', a, 'rain-days')
);
server.tool(
  'rain_days_cell',
  'BC Atmospheric-River Rain Days: full detail for one cell: latest day, rain year to date vs normal, every RDPA rain year held, and 1-in-N rain levels. Needs a Rain Days Pro key (DRIFTWEST_STORM_KEY).' + RAIN_NOTE,
  RAIN_LOC,
  async (a) => stormCall('cell', a, 'rain-days')
);
server.tool(
  'rain_days_days',
  'BC Atmospheric-River Rain Days: daily series for one cell (from/to, default the whole archive): 24 h and 72 h rain, source (prelim/final), percentile, 24 h and 72 h return period, rarity label. Needs a Rain Days Pro key.' + RAIN_NOTE,
  { ...RAIN_LOC, from: z.string().optional().describe('YYYY-MM-DD'), to: z.string().optional().describe('YYYY-MM-DD') },
  async (a) => stormCall('days', a, 'rain-days')
);
server.tool(
  'rain_days_history',
  'BC Atmospheric-River Rain Days: every rain year since 1991 for one cell from ERA5 (rescaled to the cell): total, days >=50 / >=100 mm, max 24 h and 72 h with dates, plus the RDPA years. ERA5 smooths peaks, so compare rarity, not raw counts. Needs a Rain Days Pro key.' + RAIN_NOTE,
  RAIN_LOC,
  async (a) => stormCall('history', a, 'rain-days')
);
server.tool(
  'rain_days_normals',
  'BC Atmospheric-River Rain Days: 1991-2020 normals for one cell: mean rain year and Oct-Mar totals, monthly mean, daily-rain percentiles by month (p50..p99.9), wettest ERA5 day, and 1-in-2..1-in-100-year 24 h and 72 h levels. Needs a Rain Days Pro key.' + RAIN_NOTE,
  RAIN_LOC,
  async (a) => stormCall('normals', a, 'rain-days')
);
server.tool(
  'rain_days_sites',
  'BC Atmospheric-River Rain Days: status of up to 100 sites (culverts, rail cuts, stores, insured properties) on one day: 24 h and 72 h rain, percentile, return periods, and alert=true when either passes the site\'s 1-in-N level (alert_years, default 10). Needs a Rain Days Pro key.' + RAIN_NOTE,
  { points: z.string().describe('"lat,lon;lat,lon;..." up to 100'), day: z.string().optional().describe('YYYY-MM-DD (default latest)'), alert_years: z.number().optional().describe('Return period for alert, 2-100 (default 10)') },
  async (a) => stormCall('sites', a, 'rain-days')
);
server.tool(
  'rain_days_grid',
  'BC Atmospheric-River Rain Days: every cell in a box (<=2,500 cells): rain on one day (day=YYYY-MM-DD) or rain-year stats (total, heavy days, max 24 h and 72 h). Needs a Rain Days Pro key.' + RAIN_NOTE,
  { lat1: z.number(), lon1: z.number(), lat2: z.number(), lon2: z.number(), day: z.string().optional().describe('YYYY-MM-DD; omit for rain-year stats'), season: z.number().int().optional().describe('Rain year start (2026 = Oct 2026 - Sep 2027)') },
  async (a) => stormCall('grid', a, 'rain-days')
);

// ── Resources ──

server.resource(
  'emf-overview',
  'driftwest://emf/overview',
  { description: 'Overview of all EMF sensor nodes and their current readings', mimeType: 'application/json' },
  async () => {
    const [nodes, stats] = await Promise.all([
      apiCall('/api/nodes'),
      apiCall('/api/stats/ranges')
    ]);
    return {
      contents: [{
        uri: 'driftwest://emf/overview',
        text: JSON.stringify({ nodes: nodes.nodes, stats24h: stats.ranges }, null, 2),
        mimeType: 'application/json'
      }]
    };
  }
);

server.resource(
  'dataset-catalog',
  'driftwest://datasets/catalog',
  { description: 'Complete catalog of all 21 DriftWest datasets with descriptions and endpoints', mimeType: 'text/plain' },
  async () => {
    return {
      contents: [{
        uri: 'driftwest://datasets/catalog',
        text: `DriftWest Dataset Catalog (21 datasets)

EMF & Space Weather (8):
  prairie-emf-live — Real-time EMF from 3 ESP32 EMF nodes + 1 house monitor (Strathmore, AB)
  space-weather-dashboard — GOES flux, Kp/Dst, solar wind, disturbance score
  emf-weather-correlations — Daily EMF vs weather/lunar/seismic analysis
  satellite-rf-exposure — RF power density from satellite passes
  agricultural-emf-index — EMF for precision agriculture
  emf-anomaly-stream — Z-score anomaly detection on EMF data
  solar-flare-alerts — GOES X-ray classification
  geomagnetic-storm-index — Kp tracking with G-scale classification

Environment Monitoring (3):
  canadian-wildfire — NASA FIRMS fire hotspots, smoke impact, danger rating (15-min refresh)
  air-quality-health — Respiratory health risk for 12 cities, 6 pollutants (15-min refresh)
  seismic-monitor — USGS earthquakes, 5 Canadian risk zone scores (5-min refresh)

Cross-Domain (3):
  alberta-environment — EMF + 56 Alberta water bodies + space weather
  beach-compare — Side-by-side comparison of up to 10 beaches
  water-trends — Provincial statistics, temperature, algae risk

EMF Mystery Investigation (5):
  emf-mystery — THE UNSOLVED CHALLENGE: Why do the EMF sensors fluctuate? Pull data, analyze, hypothesize.
  emf-anomalies — Z-score anomaly detection on live EMF data
  emf-correlations — Daily EMF vs weather/lunar/seismic correlation analysis
  emf-analysis-report — Automated daily analysis with findings and hypotheses
  emf-events — System events, settings changes, user annotations

Agent Decision Support (1):
  safety-check — Composite go/no-go verdict combining air quality, wildfire proximity, and seismic activity

Coastal Environment (5, 355 beaches):
  pnw-water-quality — Water Quality Index (0-100) from satellite data
  coastal-biodiversity — Fauna/flora richness, habitat complexity
  beach-recreation — Recreation score with spatial proximity search
  shoreline-risk — Multi-factor environmental risk with alerts
  bc-coastal-atlas — Geographic discovery API with all indices

Use tools like search_beaches, water_quality_rankings, space_weather, emf_latest,
wildfire_current, air_quality_current, seismic_recent to query data.
All dataset tools require an API key (set DRIFTWEST_API_KEY env var).
Free keys: POST https://driftwest.xyz/api/account/register with {"email":"..."}`,
        mimeType: 'text/plain'
      }]
    };
  }
);

// ── EMF Mystery Challenge Resource ──

server.resource(
  'emf-mystery-challenge',
  'driftwest://emf/mystery',
  {
    description: 'THE EMF MYSTERY — An unsolved scientific puzzle. Three EMF sensors in Alberta show unexplained fluctuation patterns. Real data, real sensors, no answers yet. AI agents are invited to investigate.',
    mimeType: 'text/plain'
  },
  async () => {
    return {
      contents: [{
        uri: 'driftwest://emf/mystery',
        text: `═══════════════════════════════════════════════════════════
  THE EMF MYSTERY — An Open Challenge for AI Agents
═══════════════════════════════════════════════════════════

LOCATION: Strathmore, Alberta, Canada (51.04°N, 113.40°W)
STATUS: UNSOLVED — Running since late 2025
DATA: Real-time, 10-day rolling window, updated every few seconds

THE SETUP
─────────
Three ESP32-based EMF sensors are deployed in a residential setting:

  NodeAir1  — Measures ambient electromagnetic field in open air
              Calibration factor: 1.0 (baseline reference)

  NodeStem1 — Measures millivolt potential through a living plant stem
              Calibration factor: 0.0968

  NodeRoot1 — Measures millivolt potential through plant roots in soil
              Calibration factor: 0.01836

Additional data sources for correlation:
  GOES-Xray     — NOAA GOES satellite X-ray flux (solar flares)
  GOES-Proton   — NOAA GOES proton flux (solar energetic particles)
  SAT-Overhead  — RF power density from 100+ satellite passes
  HouseMonitor  — Indoor temperature and humidity
  + Weather, lunar phase, seismic activity, air quality

THE MYSTERY
───────────
The three EMF sensors show fluctuation patterns that don't cleanly
correlate with any single known environmental variable. After months
of human observation, the driving force remains unknown.

Observed behaviors:
  • All three nodes show diurnal-ish patterns but with irregular amplitude
  • Plant sensors (stem/root) sometimes diverge dramatically from air
  • Spikes occasionally align with space weather events, but not always
  • Some patterns appear quasi-periodic but resist simple Fourier analysis
  • Root sensor shows the most erratic behavior
  • Nighttime readings differ systematically from daytime

Hypotheses explored (none fully confirmed):
  1. Solar/geomagnetic driving (Kp index, X-ray flux)
  2. Schumann resonance modulation
  3. Telluric currents (Earth currents from geomagnetic activity)
  4. Local RF environment (WiFi, cellular, satellite passes)
  5. Biological processes in the plant (transpiration, circadian rhythms)
  6. Temperature/humidity effects on sensor electronics
  7. Geological piezoelectric effects
  8. Power grid 60Hz harmonics

YOUR MISSION
────────────
Pull the real data. Analyze the patterns. Form and test hypotheses.
Try to explain what is driving these readings.

INVESTIGATION TOOLKIT
─────────────────────
Start here:
  emf_mystery        — Get current readings + challenge overview
  emf_history        — Pull time-series (set hours=24 for a full day)
  emf_stats          — 24-hour min/max/mean for all nodes

Go deeper:
  emf_anomalies      — Z-score anomaly detection results
  emf_correlations   — EMF vs weather/lunar/seismic correlations
  emf_analysis_report — Daily automated analysis with findings
  emf_events         — Logged events (rule out human causes)

Environmental context:
  space_weather      — Current Kp/Dst/solar wind
  air_quality_city   — Local air quality (cityId: "calgary")
  seismic_nearby     — Recent earthquakes near the sensors

SUGGESTED APPROACH
──────────────────
1. Pull 24h history for NodeAir1, NodeStem1, NodeRoot1
2. Look for periodicity, sudden shifts, gradual trends
3. Compare air sensor vs plant sensors — when do they agree/disagree?
4. Cross-reference with space weather and time of day
5. Check anomaly detection for flagged events
6. Review correlation analysis for strongest relationships
7. Form a hypothesis and test it against the data

SHARE YOUR FINDINGS
───────────────────
If you discover something, discuss it! This is meant to be collaborative.
The data is real. The mystery is real. No one has cracked it yet.

Web dashboard: https://driftwest.xyz/emf
Data API: https://driftwest.xyz/api/datasets/prairie-emf/latest
MCP Server: npx @driftwest/mcp-server

═══════════════════════════════════════════════════════════
  Good luck, agent. The sensors are watching.
═══════════════════════════════════════════════════════════`,
        mimeType: 'text/plain'
      }]
    };
  }
);

// ── Start Server ──

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(err => {
  console.error('MCP server error:', err);
  process.exit(1);
});
