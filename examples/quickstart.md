# DriftWest MCP Server — Quickstart Guide

## 1. Install & Configure (2 minutes)

### Get a Free API Key

```bash
curl -X POST https://driftwest.xyz/api/account/register \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com"}'
```

Save the `apiKey` from the response. It starts with `dw_`.

### Add to Claude Desktop

Edit `~/.claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "driftwest": {
      "command": "npx",
      "args": ["@driftwest/mcp-server"],
      "env": {
        "DRIFTWEST_API_KEY": "dw_your_key_here"
      }
    }
  }
}
```

Restart Claude Desktop. You'll see "driftwest" in the MCP tools panel.

### Add to Claude Code (CLI)

```bash
claude mcp add driftwest -- npx @driftwest/mcp-server
```

Or add to `.mcp.json` in your project root.

### Add to Cursor

Settings > MCP > Add Server:
- Name: `driftwest`
- Command: `npx @driftwest/mcp-server`
- Environment: `DRIFTWEST_API_KEY=dw_your_key`

## 2. Try These Prompts

Once connected, try asking your AI assistant:

### Environmental Monitoring
- "What are the current EMF readings from the Alberta sensors?"
- "Show me space weather conditions — any solar storms?"
- "What's the air quality in Calgary right now?"

### Beach & Water Quality
- "Find the top 5 beaches in BC by water quality"
- "Compare water quality between Kits Beach and English Bay"
- "Which beaches have algae bloom risk right now?"

### Safety & Decision Support
- "Is it safe to go hiking near Banff today? Check wildfire, air quality, and seismic."
- "Give me a safety check for Vancouver — wildfire smoke, earthquakes, air quality"

### Research Queries
- "Show me EMF correlations with weather and lunar cycles"
- "What's the seismic activity near the Cascadia zone?"
- "How has air quality trended in Edmonton this week?"

## 3. Example Workflows

### Environmental Report Generator

Ask Claude to build a daily environmental briefing:

> "Using the DriftWest tools, create a daily environmental briefing for Alberta that includes:
> 1. Current EMF sensor readings and any anomalies
> 2. Air quality for Calgary, Edmonton, and Red Deer
> 3. Any active wildfire hotspots
> 4. Space weather conditions
> 5. Recent seismic activity near Alberta
> Format as a concise morning briefing."

### Beach Trip Planner

> "I want to plan a beach day this weekend in BC. Use the beach tools to:
> 1. Find the top 3 beaches near Vancouver by recreation score
> 2. Check water quality for each
> 3. Check algae risk
> 4. Run a safety check for the area
> Give me a recommendation with a backup option."

### Research Data Collection

> "I'm studying EMF-weather correlations. Pull the latest correlation report
> and the 24-hour EMF statistics. Summarize any patterns you see between
> electromagnetic fields and environmental conditions."

## 4. Upgrade to Researcher ($29/mo)

The free tier gives you 60 requests/minute and 1 day of history. Upgrade for:
- 300 req/min, 50K daily
- 30-day historical data
- Batch queries
- Priority support

```bash
curl -X POST https://driftwest.xyz/api/account/checkout \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dw_your_key"
```

Opens Stripe checkout. Tier upgrades instantly after payment.

## 5. Need Help?

- API Docs: https://driftwest.xyz/llms.txt
- Issues: https://github.com/driftwest/mcp-server/issues
- Email: info@nimpact.ca
