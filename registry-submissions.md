# DriftWest MCP Server - Registry Submission Content

Ready-to-paste content for each MCP registry. Copy the field values directly into each web form.

---

## 1. PulseMCP (https://www.pulsemcp.com/use-cases/submit)

**Server Name:**
```
DriftWest Environmental Data
```

**npm Package Name:**
```
@driftwest/mcp-server
```

**URL / Homepage:**
```
https://driftwest.xyz
```

**Category:**
```
Environmental / Data / Science
```

**Short Description:**
```
28 tools for real-time environmental monitoring across 6 domains: EMF sensor networks, space weather (GOES/Kp/Dst), 355 Pacific Northwest beaches with water quality and biodiversity indices, Canadian wildfire tracking via NASA FIRMS, air quality for 12 cities, and USGS seismic activity with Canadian risk zone scoring. Free tier available.
```

**Full Description:**
```
DriftWest provides AI agents with direct access to live environmental data through 28 MCP tools spanning 6 scientific domains:

- EMF Sensors: Real-time electromagnetic field readings from 3 ESP32 EMF nodes + 1 house monitor in Strathmore, Alberta — including air, soil, plant stem, and root measurements
- Space Weather: GOES X-ray flux, solar proton events, Kp/Dst geomagnetic indices, solar wind speed, and composite disturbance scoring (0-100)
- Coastal Environment: 355 beaches across British Columbia, Alberta, and Oregon with water quality indices, biodiversity hotspots, recreation scores, shoreline risk alerts, and algae bloom analysis
- Wildfire Monitoring: Active fire count, NASA FIRMS satellite hotspot detection, per-city smoke impact with AQI/PM2.5, and national danger ratings — refreshed every 15 minutes
- Air Quality: 12-city health risk assessment covering 6 pollutants (PM2.5, O3, NO2, PM10, SO2, CO) with UV index and safety ratings
- Seismic Activity: USGS earthquake feed, Canadian-specific monitoring, activity scores for 5 risk zones (Cascadia Subduction, St. Lawrence, Ottawa-Gatineau, Alberta induced seismicity, Arctic), and proximity search

Includes a composite safety_check tool that returns go/no-go verdicts for any lat/lon by combining air quality, wildfire proximity, and seismic data — designed for autonomous agent decision-making.

Install: npx @driftwest/mcp-server
Free API keys: POST https://driftwest.xyz/api/account/register
Docs: https://driftwest.xyz/llms.txt
```

**Tags / Keywords:**
```
environmental, mcp, emf, space-weather, beaches, water-quality, wildfire, air-quality, earthquake, seismic, ai-agent, monitoring, science, canada
```

---

## 2. mcp.so (https://mcp.so — submit via their site)

**Name:**
```
DriftWest Environmental Data
```

**Description:**
```
An MCP server that gives AI agents access to 28 environmental monitoring tools across 6 scientific domains. Query real-time EMF sensor networks, space weather indices, water quality for 355 Pacific Northwest beaches, Canadian wildfire conditions from NASA FIRMS, air quality health risk scores for 12 cities, and global seismic activity from USGS. Includes a composite safety assessment tool for autonomous agent decision-making. Free tier with API key registration.
```

**Features List:**
```
- 28 tools across 6 environmental domains
- Real-time EMF sensor data from 3 ESP32 EMF nodes + 1 house monitor (air, soil, plant stem, root)
- Space weather dashboard: GOES flux, Kp/Dst indices, solar wind, disturbance score
- 355 beach profiles with water quality, biodiversity, recreation, and risk indices
- Canadian wildfire monitoring: NASA FIRMS hotspots, smoke impact, danger ratings
- Air quality health risk for 12 cities with 6-pollutant breakdown
- USGS seismic feed with 5 Canadian risk zone activity scores
- Composite safety_check tool: go/no-go verdicts combining AQI + wildfire + seismic
- Beach comparison tool: side-by-side analysis of up to 10 beaches
- Algae bloom risk analysis with chlorophyll and cyanobacteria data
- Proximity-based search for beaches, earthquakes, and fire hotspots
- 15-minute refresh on wildfire and air quality data
- Free tier available — no credit card required
```

**Install Command:**
```
npx @driftwest/mcp-server
```

**Claude Desktop Config:**
```json
{
  "mcpServers": {
    "driftwest": {
      "command": "npx",
      "args": ["@driftwest/mcp-server"],
      "env": { "DRIFTWEST_API_KEY": "dw_your_key" }
    }
  }
}
```

**npm Package:**
```
@driftwest/mcp-server
```

**Repository:**
```
https://github.com/driftwest/mcp-server
```

**Homepage:**
```
https://driftwest.xyz
```

---

## 3. mcpservers.org (https://mcpservers.org/submit)

**Title:**
```
DriftWest Environmental Data
```

**Description:**
```
Connect AI agents to real-world environmental data with 28 MCP tools. DriftWest aggregates live data from EMF sensor networks, NOAA space weather feeds, 355 coastal beach profiles, NASA FIRMS wildfire detection, multi-city air quality monitoring, and USGS earthquake tracking into a single MCP server. Designed for researchers, environmental analysts, and AI agents that need to make location-aware decisions using current environmental conditions. Includes a safety_check tool that produces composite go/no-go assessments for any coordinate. Free API keys available.
```

**Installation:**
```
npx @driftwest/mcp-server

Or add to Claude Desktop config (claude_desktop_config.json):

{
  "mcpServers": {
    "driftwest": {
      "command": "npx",
      "args": ["@driftwest/mcp-server"],
      "env": { "DRIFTWEST_API_KEY": "dw_your_key" }
    }
  }
}

Get a free API key:
curl -X POST https://driftwest.xyz/api/account/register -H "Content-Type: application/json" -d '{"email":"you@example.com"}'
```

**Features:**
```
- 28 environmental monitoring tools via Model Context Protocol
- EMF Sensors: 3 ESP32 EMF nodes + 1 house monitor measuring air, soil, plant stem, and root electromagnetic fields in real time
- Space Weather: GOES X-ray/proton flux, Kp and Dst indices, solar wind, composite disturbance score (0-100)
- Coastal Atlas: 355 beaches (BC, Alberta, Oregon) with water quality index, biodiversity richness, recreation scores, and shoreline risk alerts
- Wildfire Tracking: Active fires, NASA FIRMS satellite hotspots, smoke impact on 10 Canadian cities, national danger rating
- Air Quality: AQI and 6-pollutant breakdown (PM2.5, O3, NO2, PM10, SO2, CO) for 12 cities, health risk scoring, UV index
- Seismic Monitoring: USGS global earthquakes, Canada-specific feed, 5 risk zone activity scores, proximity search
- Agent Decision Support: safety_check returns go/no-go verdict for any lat/lon
- Beach Comparison: Compare up to 10 beaches across all environmental indices
- Algae Risk: Bloom probability with chlorophyll and cyanobacteria levels
- Data refreshed every 5-15 minutes depending on domain
- Free tier — no payment required to start
```

**Categories:**
```
Environmental, Data, Science, Monitoring
```

**Author:**
```
Nimpact Environmental Ltd
```

**License:**
```
MIT
```

---

## 4. Glama.ai (https://glama.ai/mcp/servers)

**Server Name:**
```
DriftWest Environmental Data
```

**Package:**
```
@driftwest/mcp-server
```

**Description:**
```
MCP server providing 28 tools for querying live environmental data across 6 domains. Covers EMF sensor networks (3 ESP32 EMF nodes + 1 house monitor in Alberta), space weather conditions (GOES flux, geomagnetic indices, solar wind), a coastal atlas of 355 Pacific Northwest beaches with water quality and biodiversity scoring, Canadian wildfire monitoring via NASA FIRMS with smoke impact analysis, air quality health assessments for 12 cities across 6 pollutants, and USGS seismic activity with risk zone scoring for Canadian fault lines. Features a composite safety_check tool for autonomous agents to assess environmental hazards at any coordinate. Free tier — register for an API key at no cost.
```

**Install:**
```
npx @driftwest/mcp-server
```

**Configuration:**
```json
{
  "mcpServers": {
    "driftwest": {
      "command": "npx",
      "args": ["@driftwest/mcp-server"],
      "env": { "DRIFTWEST_API_KEY": "dw_your_key" }
    }
  }
}
```

**Homepage:**
```
https://driftwest.xyz
```

**Documentation:**
```
https://driftwest.xyz/llms.txt
```

**Repository:**
```
https://github.com/driftwest/mcp-server
```

**Categories:**
```
Environmental, Science, Data, Monitoring
```

**Key Capabilities:**
```
- 28 tools, 6 environmental domains, 355 beaches
- Real-time EMF sensor readings from IoT network
- NOAA/GOES space weather with disturbance scoring
- NASA FIRMS wildfire hotspot detection and smoke impact
- 12-city air quality with 6-pollutant health risk analysis
- USGS seismic feed + 5 Canadian risk zone activity scores
- Composite safety assessments for autonomous agents
- Free API tier available
```

---

## 5. MCP Server Finder (https://www.mcpserverfinder.com)

**Server Name:**
```
DriftWest Environmental Data
```

**Short Description (one-liner):**
```
28 environmental monitoring tools: EMF sensors, space weather, 355 beaches, wildfire tracking, air quality, and seismic activity via MCP.
```

**Full Description:**
```
DriftWest is an MCP server that exposes 28 tools for accessing real-time environmental data from multiple scientific sources. AI agents can query EMF sensor networks with 3 ESP32 EMF nodes + 1 house monitor measuring electromagnetic fields in air, soil, and plants; monitor space weather using GOES satellite flux and geomagnetic storm indices; explore 355 Pacific Northwest beaches with water quality, biodiversity, and recreation indices; track Canadian wildfires through NASA FIRMS with city-level smoke impact; check air quality across 12 cities with detailed pollutant breakdowns and health risk scoring; and access USGS earthquake data with specialized Canadian risk zone analysis.

The server includes a safety_check tool that combines air quality, wildfire proximity, and seismic data into a single go/no-go verdict for any geographic coordinate — built for autonomous agents making location-dependent decisions.

Data refreshes every 5 to 15 minutes. Free API keys available with no credit card required.
```

**npm Package:**
```
@driftwest/mcp-server
```

**Install Command:**
```
npx @driftwest/mcp-server
```

**Homepage URL:**
```
https://driftwest.xyz
```

**Documentation URL:**
```
https://driftwest.xyz/llms.txt
```

**GitHub Repository:**
```
https://github.com/driftwest/mcp-server
```

**Author:**
```
Nimpact Environmental Ltd <info@driftwest.xyz>
```

**License:**
```
MIT
```

**Categories / Tags:**
```
environmental, data, science, monitoring, weather, air-quality, wildfire, earthquake, water-quality, emf, space-weather, beaches
```

**Tool Count:**
```
28
```

**Pricing:**
```
Free tier available. Researcher plan: $29/month.
```

**Claude Desktop Configuration:**
```json
{
  "mcpServers": {
    "driftwest": {
      "command": "npx",
      "args": ["@driftwest/mcp-server"],
      "env": { "DRIFTWEST_API_KEY": "dw_your_key" }
    }
  }
}
```

---

## Complete Tool List (for any registry that asks)

```
EMF Sensors (4):
  emf_latest — Latest reading from any sensor node
  emf_stats — 24-hour statistics for all nodes
  emf_history — Historical time-series data
  sensor_nodes — List all nodes with online/offline status

Space Weather (2):
  space_weather — Current Kp/Dst, solar wind, GOES flux, disturbance score
  space_weather_alerts — Active NOAA alerts (storms, flares, radiation)

Coastal Environment (8):
  search_beaches — Search by location, province, or water type
  beach_detail — Complete beach dossier with all indices
  nearby_beaches — Proximity search sorted by recreation score
  water_quality_rankings — Beaches ranked by water quality index
  water_quality_summary — Aggregate stats across all 355 beaches
  biodiversity_hotspots — Top fauna/flora richness locations
  shoreline_risk_alerts — Active environmental risk alerts
  compare_beaches — Side-by-side comparison of up to 10 beaches
  algae_risk — Bloom probability with chlorophyll data

Wildfire (3):
  wildfire_current — Active fires, danger rating, city proximity
  wildfire_hotspots — NASA FIRMS satellite detections
  wildfire_smoke_impact — Per-city AQI and PM2.5 from smoke

Air Quality (4):
  air_quality_current — 12-city overview
  air_quality_city — Single city with full pollutant breakdown
  air_quality_rankings — Cities ranked by health risk
  air_quality_alerts — Cities exceeding AQI 100

Seismic (4):
  seismic_recent — Global earthquakes M2.5+
  seismic_canada — Canadian earthquakes M1.0+
  seismic_activity_score — 5 Canadian risk zone scores
  seismic_nearby — Earthquakes near a coordinate

Cross-Domain (2):
  alberta_environment — Combined EMF + water + space weather dashboard
  safety_check — Composite go/no-go environmental safety verdict
```

---

## API Key Registration (for any registry that asks for auth details)

```
Free API keys available. No credit card required.

Register: POST https://driftwest.xyz/api/account/register
Body: {"email": "you@example.com"}
Returns: {"apiKey": "dw_..."}

Set via environment variable: DRIFTWEST_API_KEY=dw_your_key

Tiers:
  - Free: Rate-limited access to all 28 tools
  - Researcher: $29/month — higher rate limits, priority support
```
