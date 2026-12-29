# @driftwest/mcp-server

[![npm version](https://img.shields.io/npm/v/@driftwest/mcp-server)](https://www.npmjs.com/package/@driftwest/mcp-server)
[![MCP Server](https://img.shields.io/badge/MCP-Server-blue)](https://modelcontextprotocol.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)

Model Context Protocol server for DriftWest data. Gives AI agents (Claude, Cursor, Windsurf, etc.) **334 tools**: BC gold-river low-water days (when gravel bars show, by river gauge, against normal), ships waiting at anchor off Vancouver and the Gulf Islands (satellite radar counts against normal), BC river gold (placer) claims by days left and ground score with area alerts, BC port grain rain-stop hours (wet hours and dry gaps at Vancouver and Prince Rupert for any ship's dates), the Western Canada insolvency rate map (consumer filings per 1,000 residents by postal area), Alberta farm and hazard data feeds (storm days, wildfire smoke, dry lightning, field greenness, harvest weather), BC snowpack catch-up odds (snow water, % of normal and odds of recovery by April 1), Alberta data-centre cooling hours (free-cooling and hot hours at any site), the BC wildfire near-miss index (fires within 5, 10 and 20 km of any address since 1977), BC coast workable sea days, whale strike-risk grid, marine heatwave days, Alberta river low-flow days, the BC burn-scar hazard grid, Western Canada snow-cover days, BC floodplain radar flood days, Salish Sea storm-surge days, BC coast algal bloom days, Alberta hail-likely days by town and postal area, Alberta cold-calm wind drought hours (hub-height calm when it is -20 °C), Alberta gas flare nights (NASA VIIRS steady flare and plant sites, new / gone-quiet), the Alberta frost-thaw haul index (thaw index, freezing index, freeze-thaw days and a spring road-ban haul signal per 25 km cell) Western Canada gas egress squeeze days (how often NGTL, Alliance, Foothills and Westcoast export gates run full, from CER filings) the Alberta crop yield nowcast (wheat, canola and barley bu/ac by StatCan region from Sentinel-2 greenness, months before StatCan) and BC atmospheric-river rain days (days of 50 mm and 100 mm rain per 5 km cell, 72 h totals, percentile and 1-in-N years vs 1991–2020) and prairie grain delivery pace (crop-year-to-date deliveries, elevator stocks, weeks of cover and port terminal stocks by province and crop as % of normal, from Canadian Grain Commission weekly stats) and Alberta heating degree-days (daily HDD18 and hours at or below -30 °C per 25 km cell and population-weighted region vs the 2011–2025 normal, with a 3-day outlook) and the Alberta township crop mix (share of cropland in canola, wheat, barley, peas, lentils and more per ATS township 2011–2025, too-wet-to-seed, fallow and canola-on-canola rotation vs the 2015–2024 normal, from the AAFC 30 m crop map) and BC coast fog hours (hours with visibility under 1 km and under 3.2 km, and fog days, per month and winter at 16 BC coast airports and harbour stations 1991→ vs the 1991–2020 normal, updated hourly) and Alberta river ice season days (ice days, first ice, freeze-up, break-up and break-up peak flow per river gauge and winter 1975/76→ vs the 1991–2020 normal, with live freeze/break status) and Alberta seed field land history (years since each crop was last grown on every farmed Alberta quarter section, by legal land description, with same-crop-last-year flags and contract land-list checks, 2011–2025 from the AAFC 30 m crop map) and Alberta seed-lot frost risk (killing-frost date, frost hours before Sep 15, harvest wet days and hail-likely days vs normal and a seed-quality risk score per 25 km cell and harvest 2010→, with lot-list checks by legal land description), plus live environmental data (EMF sensors, space weather, 355 beaches, wildfire, air quality, earthquakes).

## Try it on Glama

[![ziehro/mcp-server MCP server](https://glama.ai/mcp/servers/ziehro/mcp-server/badges/score.svg)](https://glama.ai/mcp/servers/ziehro/mcp-server)

The [Glama listing](https://glama.ai/mcp/servers/ziehro/mcp-server) lets you browse every tool, check the server's quality score, and test it online in [MCP Inspector](https://glama.ai/mcp/inspector) before installing.

## Quick Setup

### Claude Desktop

Add to `~/.claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "driftwest": {
      "command": "npx",
      "args": ["@driftwest/mcp-server"],
      "env": {
        "DRIFTWEST_API_KEY": "dw_your_key_here",
        "DRIFTWEST_STORM_KEY": "sdi_your_pro_key (optional)"
      }
    }
  }
}
```

### Claude Code (CLI)

Add to `.mcp.json` in your project or `~/.claude.json`:

```json
{
  "mcpServers": {
    "driftwest": {
      "command": "npx",
      "args": ["@driftwest/mcp-server"],
      "env": {
        "DRIFTWEST_API_KEY": "dw_your_key_here",
        "DRIFTWEST_STORM_KEY": "sdi_your_pro_key (optional)"
      }
    }
  }
}
```

### Get an API Key (Free)

```bash
curl -X POST https://driftwest.xyz/api/account/register \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com"}'
```

Save the `apiKey` from the response — it cannot be retrieved later.

### API Tiers

| Tier | Rate Limit | Daily Limit | History | Batch | Price |
|------|-----------|-------------|---------|-------|-------|
| Anonymous | 30/min | 1,000 | 1 day | No | Free |
| Free | 60/min | 5,000 | 1 day | No | Free (register) |
| Researcher | 300/min | 50,000 | 30 days | Yes | $29/mo CAD |
| Enterprise | 1,000/min | 500,000 | 365 days | Yes | Contact us |

**Upgrade to Researcher** ($29/mo CAD):

```bash
curl -X POST https://driftwest.xyz/api/account/checkout \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dw_your_key" \
  | jq .checkoutUrl
```

Opens a Stripe checkout page. Your tier upgrades automatically after payment.

## Data Feeds (40 tools)

Daily-updated history for every ~5 km cell (or quarter section) in Alberta, for 18 ECCC buoys and every 5 km cell on the BC coast, built from public satellite, weather and buoy data. **Point lookups are free** (no key, 20/day). Season history and area grids need a Pro key in `DRIFTWEST_STORM_KEY`, from the Subscribe button on each feed's page.

| Feed | What it measures | History | Pro plan |
|------|------------------|---------|----------|
| [Prairie Storm-Day Index](https://driftwest.xyz/storm-days.html) | Thunderstorm (lightning) days per summer vs normal, from GOES GLM | 2018– | $29/mo |
| [Prairie Smoke-Day Index](https://driftwest.xyz/smoke-days.html) | Days with medium/heavy wildfire smoke **overhead** (not air quality), from NOAA HMS | 2006– | $29/mo, or $39/mo with Storm |
| [Dry Lightning Days](https://driftwest.xyz/dry-lightning.html) | Lightning days with <2.5 mm rain over 48 h: the wildfire-start setup | 2018– | $49/mo (with Storm) |
| [Field Greenness Anomaly](https://driftwest.xyz/field-greenness.html) | Sentinel-2 NDVI per quarter section vs its own 5-season normal, every 5 days | 2020– | $99/mo |
| [Harvest Weather Window](https://driftwest.xyz/harvest-window.html) | Harvest-ready days Aug 15–Oct 31 (rain-only weather window, not grain moisture) vs normal | 2018– | $29/mo, or $39/mo with Storm |
| [BC Coast Workable Sea Days](https://driftwest.xyz/sea-days.html) | Workable days (waves <1.5 m, wind <20 kt all day) and storm-wave days (4 m+) per month at 18 ECCC buoys vs the 1993–2020 normal | 1987– | $29/mo |
| [BC Whale Strike-Risk Grid](https://driftwest.xyz/whale-risk.html) | Modelled humpback, fin, Dall's and harbour porpoise per 100 km² per 5 km cell (DFO PRISMM) × coast median, season curve, Happywhale + clean-licence sightings, sightings vs normal, humpback season dates, 2026 SRKW zones | 2018 model + sightings 1990– | $49/mo |
| [BC Coast Marine Heatwave Days](https://driftwest.xyz/marine-heat.html) | Surface marine heatwave days (Hobday: 5+ days over the cell's own 90th percentile) and SST anomaly vs 2003–2025 per 5 km cell, daily, from NOAA Coral Reef Watch | 2003– | $29/mo, or $39/mo with Sea Days |
| [Alberta River Low-Flow Days](https://driftwest.xyz/river-lowflow.html) | Days each Alberta ECCC gauge ran below its own 10th percentile (and above its 90th) vs 1991–2020, monthly + yearly, plus today's % of median. HYDAT stitched to archived real-time | 1976– | $29/mo, or $39/mo with Harvest Window |
| [BC Burn-Scar Hazard Grid](https://driftwest.xyz/burn-scar.html) | Per 5 km BC cell: % burned at moderate-high/high severity in the last 5 fire seasons (own Sentinel-2 dNBR, every BCWS fire ≥20 ha), vegetation recovery %, daily heavy-rain-on-burn-scar flag (ECCC RDPA). Screening only | 2017– | $49/mo |
| [Western Canada Snow-Cover Days](https://driftwest.xyz/snow-days.html) | Per 4 km BC + Alberta land cell: snow on the ground today, streak, season-to-date and monthly snow-cover days vs the 2004/05–2024/25 normal, snow-free stretches (NOAA/USNIC IMS). Not snowfall or snowpack | 2004– | $29/mo |
| [BC Floodplain Radar Flood Days](https://driftwest.xyz/flood-days.html) | Per 100 m valley-floor cell in 15 southern BC floodplains (Fraser Valley, Sumas Prairie, Squamish, Merritt, Princeton, Grand Forks...): days seen under water by Sentinel-1 radar by month/season/year vs the 2017–2025 normal, flood events with max extent, gauge peaks and rain. Parcels and corridors. Observed flood days only | 2017– | $49/mo |
| [Salish Sea Storm-Surge Days](https://driftwest.xyz/storm-surge.html) | Storm-surge days (30 cm+ over the predicted tide) and high-water days (30 cm+ over MHHW) per month and storm season at 11 open NOAA tide gauges ringing the BC coast vs the 1996–2025 normal, peaks, hourly surge and a 400-day king-tide calendar. Past water levels, not a flood warning | 1996– | $29/mo, or $39/mo with Sea Days or Marine Heat |
| [Alberta Frost-Thaw Haul Index](https://driftwest.xyz/frost-thaw.html) | Per ~25 km Alberta cell: thaw index (MnDOT-style, from Feb 1), winter freezing index, above-zero runs and freeze-thaw days vs the 2010–2025 normal, plus a haul signal checked against posted spring road bans. ERA5 history + live ECCC RDPS/stations + 3-day outlook | 2010– | $29/mo, or $39/mo with Snow-Cover Days |
| [Western Canada Gas Egress Squeeze Days](https://driftwest.xyz/egress-squeeze.html) | Per gas key point (NGTL East/West Gate, oil sands Kirby/Liege, Alliance, Foothills, Westcoast, TC Mainline): days at ≥95% of reported capacity, utilization and spare capacity vs the 2016–2025 normal, runs of full days, rankings. CER filings, quarterly | 2006– | $49/mo |
| [Alberta Crop Yield Nowcast](https://driftwest.xyz/crop-yield.html) | Expected wheat, canola and barley yield (bu/ac) and % vs the 2000–2025 normal for Alberta's 8 StatCan Small Area Data Regions from Sentinel-2 field greenness, every 5 days Jun 20 – Aug 29, with a ± leave-one-out error, backtests vs StatCan and StatCan regional yields since 1976 | 2018– | $49/mo, or $79/mo with Field Greenness |
| [BC Atmospheric-River Rain Days](https://driftwest.xyz/rain-days.html) | Per 5 km BC cell: days with ≥50 mm and ≥100 mm of rain in 24 h, the biggest 72 h total, percentile and 1-in-N-year rarity vs ERA5 1991–2020 normals, storms, towns, and site alerts for up to 100 assets (ECCC RDPA archived daily) | 2026– (ERA5 1991–) | $49/mo, +$39/mo with Flood Days, Burn-Scar or Storm-Surge |
| [Alberta Heating Degree-Days](https://driftwest.xyz/heating-dd.html) | Daily heating degree-days (HDD18) and hours ≤ −30 °C per ~25 km Alberta cell and population-weighted region (Calgary, Edmonton, South, Central, Northeast, Northwest) vs the 2011–2025 normal; month- and winter-to-date; ERA5 history + live ECCC RDPS/stations + 3-day outlook; checked against 22 ECCC stations | 2010– | $39/mo, or $59/mo with Wind Drought Hours |
| [Alberta Township Crop Mix](https://driftwest.xyz/crop-mix.html) | Share of cropland in each crop (canola, spring/winter wheat, barley, peas, lentils, corn…) per farmed Alberta ATS township, plus too-wet-to-seed, fallow and canola-on-canola rotation vs the 2015–2024 normal; trade-area roll-ups; AAFC Annual Crop Inventory 30 m, checked against StatCan | 2011– | $39/mo, or $59/mo with Crop Yield Nowcast |
| [BC Coast Fog Hours](https://driftwest.xyz/fog-hours.html) | Fog (< 1 km) and low-visibility (< 3.2 km) hours and fog days per month and Oct–Mar winter at 16 BC coast airports and harbour stations (Victoria to Stewart) vs each station's 1991–2020 normal, with rank and hour-of-day fog odds; ECCC hourly observations, old and new station IDs stitched, live SWOB hourly | 1991– | $29/mo, or $39/mo with Sea Days or Storm-Surge |
| [Alberta River Ice Season Days](https://driftwest.xyz/river-ice.html) | Ice-affected days, first ice, stable freeze-up, break-up and break-up peak flow per Alberta river gauge (621 with ice records) and winter vs the 1991–2020 normal, all-Alberta winter index, live daily freeze/break status from real-time gauges; ECCC HYDAT + real-time hydrometric | 1975/76– | $29/mo, or $39/mo with River Low-Flow |
| [Alberta Seed Field Land History](https://driftwest.xyz/seed-land.html) | Per Alberta quarter section (320,796 quarters by legal land description): years since each crop kind (canola, wheat, barley, oats, peas, lentils, faba, flax…) was last grown, same-crop-last-year flag and % of the quarter, full crop sequence, and land-list checks for pedigreed seed contracts; AAFC Annual Crop Inventory 30 m. A pre-screen, not proof | 2011– | $39/mo |
| [BC Gold River Low-Water Days](https://driftwest.xyz/gold-river.html) | Days per May-October season that 127 BC river gauges near placer claims run at or below their own low-water mark, against the 1991-2020 normal, with first low day, last big flood, planning dates, claim-to-gauge matching and email alerts. Counts and percentages only, no raw flows. Low water is not permission to dig | 1960– (where a gauge goes back that far) | $19/mo, or $39/mo with Gold Claim Watch |
| [Vancouver Ships-at-Anchor Count](https://driftwest.xyz/ships-at-anchor.html) | Big ships waiting at anchor in English Bay and at the 32 Southern Gulf Islands overflow berths: count, percent of berths full, difference from normal for the month, by berth, with email alerts. Counted from Sentinel-1 radar every few days; radar cannot name a ship or its cargo | 2016– | $49/mo, or $69/mo with Port Rain-Stop Hours |
| [BC River Gold Claim Watch](https://driftwest.xyz/gold-claims.html) | Every BC placer claim with days left, a 0-100 ground score (best stream gold sample within 5 km, earlier claims on the same ground), reserve checks, daily changes and email alerts by area. A claim near its last day is not available ground; the score does not measure gold | today; change log from Dec 28, 2026 | $29/mo, or $49 for one PDF report |
| [BC Port Grain Rain-Stop Hours](https://driftwest.xyz/port-rain.html) | Hours too wet to load grain at Vancouver and Prince Rupert for any ship's dates, month, winter or year against normal, dry gaps of 8+ hours, wet spells, planning odds, and a second Vancouver gauge. Rain at a gauge, not a record of when a terminal stopped | 2014– (Vancouver hours from 2009, low before Dec 2013) | $49/mo, or $99 for one PDF report |
| [Western Canada Insolvency Rate Map](https://driftwest.xyz/insolvency-map.html) | Consumer bankruptcies + proposals per 1,000 residents over 12 months for 345 postal areas in BC and Alberta: range, rank, change on last year and a flag when it is bigger than chance. Resident counts are estimates. Not a forecast; not for judging a person | 2013– | $49/mo |
| [BC Mountain Highway Closure Hours](https://driftwest.xyz/highway-closures.html) | Per BC mountain highway corridor (14, from Rogers Pass to Pine Pass): hours fully closed this week, this winter and per year vs the usual year, closures, longest, cause, and the odds a closure lasts 4+ hours; checked every 5 minutes. Read from DriveBC posts. Not live road status for driving | 2006– (part of 2026 missing) | $49/mo, or $49 for one PDF report |
| [Alberta 10-Year Extreme Weather Check](https://driftwest.xyz/extreme-weather-check.html) | For any Alberta site and date since 2016: did rain (1, 3, 5, 30 days), heat, cold or wind beat everything the nearest usable Environment Canada station recorded in the previous 10 years, with the mark to beat and the margin. Covers the record part of a contract definition only; not legal advice | 2016– (records from 2006) | $39/mo, or $99 for one PDF report |
| [BC Snowpack Catch-Up Odds](https://driftwest.xyz/snowpack-odds.html) | Per BC automated snow station and river basin, daily Oct–Jun: snow water (mm), % of the 1991–2020 normal, rank, loss days and the odds of reaching 90% of normal by April 1, adjusted for El Niño, with sensor-fault checks and a published blind test. Statistical odds, not a forecast | 1967– | $49/mo, or $79/mo with Rain Days |
| [Alberta Data-Centre Cooling Hours](https://driftwest.xyz/cooling-hours.html) | For any Alberta site: hours a year ≤ 18 °C and ≥ 25 / 30 °C, 1% design-hot temperature and longest hot runs vs the 2010–2025 normal, at the site's elevation; site ranking; 3-day RDPS outlook. ERA5 hourly, tested on ECCC stations. Dry bulb only, not an engineering design basis | 2010– | $49/mo, or $79/mo with Wind Drought Hours |
| [BC Wildfire Near-Miss Index](https://driftwest.xyz/near-miss.html) | For any BC address, town, postal area or 1 km cell: wildfires of 20 ha+ within 5, 10 and 20 km, distinct years, closest approach and % of land within 10 km burned, last 10 fire seasons vs the 40 before; 5,662 BC Wildfire Service fires, with unmapped ones filled in from incident records; lists of up to 200 places. A count of past fires, not a forecast | 1977– | $49/mo, or $79/mo with Burn-Scar |
| [Alberta Seed-Lot Frost Risk](https://driftwest.xyz/seed-frost.html) | Per ~25 km Alberta cell (1,562) and harvest: first killing frost (≤ −2 °C) and light frost, frost hours Aug 1–Sep 15, wet and soak days Aug 15–Oct 15 and hail-likely days vs normal, and a 0–100 seed-quality risk score with a vigour-test flag; lot lists by legal land description; Aug–Oct RDPS frost outlook. ERA5 hourly + GOES GLM + ECCC RDPS. A screen, not a germination result | 2010– | $29/mo, or $49/mo with Harvest Window |

The feeds are built and run by an automated pipeline (code written with AI help). Results are spot-checked, not reviewed row by row by a person: treat them as statistics, not measurements, and not for safety-critical decisions. The marine feeds are not for navigation or marine safety. See the [data feed terms](https://driftwest.xyz/data-terms.html).

### Storm-Day Index
| Tool | Description |
|------|-------------|
| `storm_days_point` | Storm days and strong-storm days per summer at a lat/lon, vs normal (free) |
| `storm_days_season` | Every storm day in one summer with flash counts (Pro) |
| `storm_days_grid` | Storm days for every cell in a bounding box, up to 2,500 cells (Pro) |

### Smoke-Day Index
| Tool | Description |
|------|-------------|
| `smoke_days_point` | Smoke-overhead days per fire season at a lat/lon, vs normal (free) |
| `smoke_days_season` | Every smoke day in one season with light/medium/heavy density (Pro) |
| `smoke_days_grid` | Smoke days for every cell in a bounding box (Pro) |

### Dry Lightning Days
| Tool | Description |
|------|-------------|
| `dry_lightning_point` | Dry lightning days per season at a lat/lon, vs normal (free) |
| `dry_lightning_season` | Every lightning day in a season with rain that day and over 48 h (Pro) |
| `dry_lightning_grid` | Dry lightning days and dry share for every cell in a bounding box (Pro) |
| `dry_lightning_recent` | Where dry lightning landed in the last 1–14 days (Pro) |

### Field Greenness Anomaly
| Tool | Description |
|------|-------------|
| `greenness_quarter` | Latest NDVI for a quarter section (e.g. `SE-4-24-24-W4`) vs its normal (free) |
| `greenness_history` | Every 5-day reading for a quarter, one season or all since 2020 (Pro) |
| `greenness_township` | Every quarter in a township at one reading (Pro) |
| `greenness_recent` | Quarters running furthest below their own normal, worst first (Pro) |

### Harvest Weather Window
| Tool | Description |
|------|-------------|
| `harvest_window_point` | Harvest-ready days per season at a lat/lon, vs normal |
| `harvest_window_season` | Every day Aug 15–Oct 31 with rain and ready flag |
| `harvest_window_grid` | Ready days for every cell in a bounding box |
| `harvest_window_recent` | Share of Alberta harvest-ready on each recent day |

### BC Coast Workable Sea Days
| Tool | Description |
|------|-------------|
| `sea_days_buoy` | Monthly workable/storm-wave normals, last 13 months and this month at one buoy (id or nearest lat/lon) |
| `sea_days_month` | Every day of a month with max wave, max wind and flags (Pro) |
| `sea_days_history` | Full monthly record for a buoy, or one month across years (Pro) |
| `sea_days_recent` | Last 1–31 days at all 18 buoys (Pro) |

### BC Whale Strike-Risk Grid
| Tool | Description |
|------|-------------|
| `whale_risk_point` | Large-whale + humpback density and × median for a 5 km cell, 2026 SRKW zones, nearest buoy (free) |
| `whale_risk_cell` | All four species with CV, season curves, nearby clean sightings, zones (Pro) |
| `whale_risk_grid` | Every cell in a bbox: route corridors and EA study areas (Pro) |
| `whale_risk_sightings` | CC0 / CC BY GBIF cetacean sightings near a point or in a bbox, with licence + rights holder (Pro) |
| `whale_risk_anomaly` | Sightings vs the 2015–2024 normal per spot or per 5 km cell (humpback, grey, all), Happywhale + GBIF (Pro) |
| `whale_risk_arrival` | Humpback arrive / peak / depart dates per BC coast area, each year vs normal (Pro) |

### BC Coast Marine Heatwave Days
| Tool | Description |
|------|-------------|
| `marine_heat_point` | Today's SST, anomaly, heatwave threshold + status, this year's heatwave days vs normal for a 5 km cell or named spot (free) |
| `marine_heat_cell` | Every year since 2003, last 24 months, recent events (Pro) |
| `marine_heat_history` | Monthly heatwave days + anomaly since 2003 with monthly normals (Pro) |
| `marine_heat_grid` | Every cell in a bbox: today, a month or a year (Pro) |

### Alberta River Low-Flow Days
| Tool | Description |
|------|-------------|
| `river_lowflow_gauge` | Latest flow class, % of median, Q10/Q50/Q90, streaks, YTD + last 3 years of low/high-flow days for a gauge (free) |
| `river_lowflow_now` | Alberta today: gauges low / normal / high by basin, list of low gauges (free) |
| `river_lowflow_history` | Monthly low/high-flow days since 1976 vs normal, worst years (Pro) |
| `river_lowflow_year` | Every gauge ranked by low-flow days for a year or month, by basin (Pro) |
| `river_lowflow_recent` | Daily low/normal/high class + % of median, up to 3 years (Pro) |
| `burn_scar_point` | Screening class, % moderate-high+high (last 5 seasons), fires, today's rain flag for a BC cell (free) |
| `burn_scar_now` | Burned cells flagged for heavy rain on the latest day, last 14 days (free) |
| `burn_scar_cell` | Per-fire severity split, recovery %, rain history and flag days for a cell (Pro) |
| `burn_scar_fire` | One fire: mapped ha, severity split, recovery, every cell it covers (Pro) |
| `burn_scar_corridor` | Screen a rail / road / pipeline / power-line path with a buffer (Pro) |
| `burn_scar_grid` | Every burned cell in a bbox (≤2,500) (Pro) |
| `snow_days_point` | Snow or bare today, streak, season-to-date snow-cover days vs normal for a BC/AB cell or named site (free) |
| `snow_days_region` | Share of BC / Alberta snow-covered by day vs normal, every season to the same date (free) |
| `snow_days_sites` | ~58 towns and ski hills: today's state and season to date vs normal (free) |
| `snow_days_cell` | Every season since 2004: snow days, first/last snow, longest bare stretch; this season by month (Pro) |
| `snow_days_history` | Monthly snow-cover days since 2004 vs normal (Pro) |
| `snow_days_daily` | Daily snow/bare series with the normal chance per day, ≤400 days (Pro) |
| `snow_days_stretches` | Snow-free stretches Nov–Mar with how unusual each was (Pro) |
| `snow_days_grid` | Every cell in a bbox (≤2,500): today, a month or a season (Pro) |
| `flood_days_point` | Flood days in the last 12 months vs normal, events, last seen under water, latest pass for a 100 m BC floodplain cell (free) |
| `flood_days_areas` | 15 BC floodplain areas: latest pass water share vs usual, events since 2017 (free) |
| `flood_days_events` | Flood events since 2017 with peak / above-normal / max-extent km² (free) |
| `flood_days_cell` | Monthly, seasonal and yearly flood days vs normal since 2017, every wet date, events (Pro) |
| `flood_days_parcel` | Polygon / bbox / radius parcel: flood days per ha by year, share of parcel per event (Pro) |
| `flood_days_corridor` | Rail, highway or pipeline path + buffer: km with water per event, flood days by year (Pro) |
| `flood_days_event` | One event: pass-by-pass series, gauge peaks, rain, every flooded cell (Pro) |
| `flood_days_grid` | Every 100 m cell in a bbox (≤50,000): flood days vs expected for a period (Pro) |
| `surge_days_gauge` | One BC-coast tide gauge (id, BC place or lat/lon): monthly normals, season to date vs every year, last 13 months, next 30 days of tides (free) |
| `surge_days_now` | Last 1–14 days at all 11 gauges: max surge, peak water, flags (free) |
| `surge_days_kingtides` | King-tide calendar: 30 days free, up to 400 days with Pro |
| `surge_days_month` | Every day of a month at a gauge with summary vs normal and rank (Pro) |
| `surge_days_window` | Any date window in every year since 1996: target year vs normal, record, rank (Pro) |
| `surge_days_seasons` | Every Oct–Mar storm season since 1996-97, ranked (Pro) |
| `surge_days_hours` | Hourly observed, predicted and surge for up to 31 days (Pro) |
| `bloom_days_point` | BC-coast 4 km cell: last clear-day chlorophyll vs normal, bloom days last 30 days and this year vs normal (free) |
| `bloom_days_areas` | Regions + DFO shellfish areas: latest bloom share, this year vs normal; or search licensed shellfish sites (free) |
| `bloom_days_cell` | Bloom/clear days every year since 2012, last 24 months vs normal, or monthly history (Pro) |
| `bloom_days_area` | Region or DFO area: monthly bloom days vs normal since 2012 + last 60 days (Pro) |
| `bloom_days_site` | One DFO-licensed shellfish site: monthly bloom days vs normal + last 60 days (Pro) |
| `bloom_days_grid` | Every 4 km cell in a bbox (≤2,500): a month or a day (Pro) |
| `hail_days_point` | Alberta town or point: hail-likely days every summer vs 2019–2025 normal, rank, report days (free) |
| `hail_days_towns` | Every Alberta town: hail-likely days this summer vs normal (free) |
| `hail_days_season` | Every hail-likely day at a place in a summer + hail reports that day (Pro) |
| `hail_days_fsa` | Postal area (FSA) by year, or every Alberta FSA for a year (Pro) |
| `hail_days_reports` | Ground hail reports 2005–2024 near a place, with size and lightning that day (Pro) |
| `hail_days_grid` | Every 5 km cell in a bbox (≤2,500): a year or the normal (Pro) |
| `hail_days_recent` | Latest days: Alberta cells, towns and FSAs hail-likely (next-morning alerts, Pro) |
| `wind_drought_point` | Alberta town or point: winter calm share overall vs below -20 °C, P90 lull, record lull (free) |
| `wind_drought_towns` | Every Alberta town: calm-when-cold share, ratio, P90 winter lull (free) |
| `wind_drought_live` | Live ECCC stations: calm/cold-calm hours, calm streak now (free) |
| `wind_drought_months` | Monthly calm, cold-calm hours and longest lull vs normal, 2010– (Pro) |
| `wind_drought_winters` | Every winter at a place vs normal (Pro) |
| `wind_drought_lulls` | Every calm run ≥24 h with cold hours and min temperature (Pro) |
| `wind_drought_sites` | Up to 25 sites → calm-run and cold-calm table, CSV (Pro) |
| `wind_drought_grid` | 0.25° cells in a bbox: a month, a winter or the normal (Pro) |
| `wind_drought_province` | Fleet-wide calm hours by month, or hourly for any window (Pro) |
| `flare_nights_point` | Alberta point: steady flare / plant sites nearby, flare nights 12 m vs normal (free) |
| `flare_nights_areas` | 19 Alberta areas (Montney, oil sands, Heartland …): flare nights vs normal (free) |
| `flare_nights_live` | Last 7 nights of VIIRS hot spots: steady site / new candidate / fire-like (free, top 5) |
| `flare_nights_sites` | Persistent-site list with status new/up/down/quiet, CSV (Pro) |
| `flare_nights_site` | One site's monthly flare nights and FRP vs normal (Pro) |
| `flare_nights_changes` | Monthly new-site / back / gone-quiet report (Pro) |
| `flare_nights_cell` | One 5 km cell: monthly flare nights + FRP since 2012 vs normal (Pro) |
| `flare_nights_area` | Area or all-Alberta monthly roll-up (Pro) |
| `flare_nights_grid` | Every cell in a bbox (≤2,500): a month or a year (Pro) |

### Alberta Frost-Thaw Haul Index
| Tool | Description |
|------|-------------|
| `frost_thaw_point` | One place: season so far, haul signal / MnDOT / 7-day run vs normal, 3-day outlook (free) |
| `frost_thaw_towns` | Every Alberta town: freezing index % of normal, thaw index, haul signal (free) |
| `frost_thaw_zones` | South / central / north: % of cells past the haul signal now + every spring since 2010 (free) |
| `frost_thaw_season` | Every spring since 2010 at a place, with normals and extremes (Pro) |
| `frost_thaw_grid` | 0.25° cells in a bbox: now or any past season, CSV (Pro) |
| `frost_thaw_outlook` | 3-day RDPS outlook for a place or bbox: freeze-thaw days, signals forecast (Pro) |

### Western Canada Gas Egress Squeeze Days
| Tool | Description |
|------|-------------|
| `egress_squeeze_points` | Every key point: last 3 months full days, utilization, spare vs normal, current run (free) |
| `egress_squeeze_point` | One point: last 6 months, year to date vs last year, current run (free) |
| `egress_squeeze_months` | Monthly series back to 2006 vs normal, CSV (Pro) |
| `egress_squeeze_years` | Every year since 2006 with the longest run (Pro) |
| `egress_squeeze_days` | Day by day capacity / throughput / full flag, ≤366 days (Pro) |
| `egress_squeeze_runs` | Every run of full days in a row (Pro) |
| `egress_squeeze_rank` | All points ranked for a month, quarter or year (Pro) |
| `egress_squeeze_spare` | Spare room at the export gates by month vs normal (Pro) |

### Alberta Crop Yield Nowcast
| Tool | Description |
|------|-------------|
| `crop_yield_regions` | This season's wheat / canola / barley nowcast for all 8 StatCan regions, ± and % vs normal (free) |
| `crop_yield_region` | One region (or township / lat-lon): nowcast, range, normal, fit quality (free) |
| `crop_yield_season` | The nowcast path cut by cut through any season since 2018, CSV (Pro) |
| `crop_yield_history` | Every season vs StatCan with the leave-one-out backtest, CSV (Pro) |
| `crop_yield_fits` | Skill by region, crop and cutoff date (Pro) |
| `crop_yield_yields` | StatCan regional yields, acres and production since 1976, CSV (Pro) |

### BC Atmospheric-River Rain Days
| Tool | Description |
|------|-------------|
| `rain_days_point` | One BC cell or town: latest day with percentile and rarity, rain year so far, 1-in-N levels (free) |
| `rain_days_now` | Latest day across BC: cells ≥50 / ≥100 mm, wettest cell and towns (free) |
| `rain_days_storms` | Atmospheric-river storms in the archive (free) |
| `rain_days_places` | ~48 BC towns: rain year totals and heavy days (free) |
| `rain_days_cell` | Full cell detail incl. every rain year held (Pro) |
| `rain_days_days` | Daily series with percentile and return period (Pro) |
| `rain_days_history` | Rain years since 1991 from ERA5, rescaled to the cell (Pro) |
| `rain_days_normals` | 1991–2020 normals, monthly percentiles, 1-in-N levels (Pro) |
| `rain_days_sites` | Up to 100 sites with 1-in-N alerts (Pro) |
| `rain_days_grid` | Every cell in a box, one day or rain-year stats (Pro) |

### Prairie Grain Delivery Pace
Contains information licensed under the Open Government Licence - Canada (Canadian Grain Commission); not endorsed by CGC.

| Tool | Description |
|------|-------------|
| `grain_pace_now` | This crop year's delivery pace, AB/SK/MB/Prairies x main grains, % of normal (free) |
| `grain_pace_meta` | Crop years, latest grain week, grains, regions, ports, metrics (free) |
| `grain_pace_pace` | One region x grain: every metric vs normal, low, high, rank (Pro) |
| `grain_pace_table` | Every region x grain for one metric at one week (Pro) |
| `grain_pace_season` | One crop year week by week vs the normal band (Pro) |
| `grain_pace_history` | Every crop year since 2017-18 at the same grain week (Pro) |
| `grain_pace_cover` | Elevator stocks, 4-week shipments, weeks of cover (Pro) |
| `grain_pace_ports` | Vancouver, Prince Rupert and other terminal stocks vs normal (Pro) |
| `grain_pace_movers` | Series furthest off normal this week, the 20% alert list (Pro) |
| `grain_pace_share` | Alberta share of the crop sold, with the Crop Yield Nowcast (Pro + Crop Yield) |

### Alberta Heating Degree-Days
Contains modified Copernicus Climate Change Service information; neither the European Commission nor ECMWF is responsible for any use made of it. Live layer: Data Source: Environment and Climate Change Canada.

| Tool | Description |
|------|-------------|
| `heating_dd_point` | One town, point or region: last day, month/winter-to-date HDD + cold hours vs normal, 3-day total (free) |
| `heating_dd_regions` | Population-weighted regions vs the area mean, winter-to-date (free) |
| `heating_dd_towns` | Every Alberta town, winter-to-date HDD % of normal (free) |
| `heating_dd_bias` | Grid vs 22 ECCC stations over 10 winters (free) |
| `heating_dd_outlook` | 3-day RDPS HDD + cold hours by region and cell (Pro) |
| `heating_dd_days` | Daily series with source per day, CSV (Pro) |
| `heating_dd_months` | Monthly totals vs normal since 2010, CSV (Pro) |
| `heating_dd_winters` | Every winter since 2010/11 vs normal (Pro) |
| `heating_dd_grid` | All 1,562 cells for a day, month or winter, CSV (Pro) |
| `heating_dd_normals` | 2011–2025 monthly and day-of-year normals (Pro) |

### Alberta Township Crop Mix
Contains information licensed under the Open Government Licence – Canada (AAFC Annual Crop Inventory). Township outlines: Alberta Township System (Open Government Licence – Alberta).

| Tool | Description |
|------|-------------|
| `crop_mix_township` | One township (or town/point): crop shares vs normal, too-wet, fallow, canola-on-canola, latest year (free) |
| `crop_mix_alberta` | Alberta by crop vs normal, plus every year 2011→ (free) |
| `crop_mix_regions` | The 8 StatCan crop regions: top crops, too-wet, canola-on-canola (free) |
| `crop_mix_history` | Every year 2011→ for a township with rotation rates and normals, CSV (Pro) |
| `crop_mix_area` | Trade-area / draw-area roll-up: radius, bbox, region or Alberta, with trend (Pro) |
| `crop_mix_rotation` | What was on this year's canola/wheat/peas last year, township or area (Pro) |
| `crop_mix_grid` | Every farmed township for one crop and year, CSV (Pro) |
| `crop_mix_rank` | Top townships by share, change vs normal or canola-on-canola (Pro) |
| `crop_mix_compare` | Two years side by side for a township or area (Pro) |

### BC Gold River Low-Water Days

Data Source: Environment and Climate Change Canada (Open Government Licence – Canada; Data Server End-use Licence). Contains information licensed under the Open Government Licence – British Columbia. Not endorsed by either. Not for river safety.

| Tool | What it returns |
|---|---|
| `gold_river_now` | The season across all gauges. (free) |
| `gold_river_near` | The 5 gauges nearest a town or point. (free) |
| `gold_river_gauge` | One gauge: low days against normal, last big flood, flow now. (free) |
| `gold_river_check` | How it was checked. (free) |
| `gold_river_list` | All gauges for one season. (Pro) |
| `gold_river_history` | Every season at one gauge. (Pro) |
| `gold_river_days` | Day by day, percent of the low-water mark. (Pro) |
| `gold_river_plan` | How often the river was low on your dates. (Pro) |
| `gold_river_floods` | Big floods and yearly peaks. (Pro) |
| `gold_river_match` | The gauge for a placer claim. (Pro) |
| `gold_river_claims` | Claims that use one gauge. (Pro) |
| `gold_river_watch` | List, add or remove email alerts. (Pro) |

### Vancouver Ships-at-Anchor Count

Contains modified Copernicus Sentinel data. Radar images: Microsoft and Catalyst, CC BY 4.0. Not endorsed by them, the port or the pilotage authority. Not for navigation or late-ship claims.

| Tool | What it returns |
|---|---|
| `ships_at_anchor_now` | Latest look: overflow berths and English Bay against normal. (free) |
| `ships_at_anchor_areas` | Each overflow area now. (free) |
| `ships_at_anchor_check` | How the counts were checked. (free) |
| `ships_at_anchor_looks` | Every look between two dates. (Pro) |
| `ships_at_anchor_months` | Monthly averages against normal. (Pro) |
| `ships_at_anchor_years` | Averages by year. (Pro) |
| `ships_at_anchor_berths` | How often each berth has a ship. (Pro) |
| `ships_at_anchor_berth` | One berth, look by look. (Pro) |
| `ships_at_anchor_ships` | Ship positions in one look. (Pro) |
| `ships_at_anchor_plan` | What past looks showed for a month. (Pro) |
| `ships_at_anchor_watch` | List, add or remove email alerts. (Pro) |

### BC River Gold Claim Watch

Contains information licensed under the Open Government Licence – British Columbia. Town names: GeoNames, CC BY 4.0. Not endorsed by the Province. Not legal or investment advice.

| Tool | What it returns |
|---|---|
| `gold_claims_soon` | All of BC: claims that end within 7, 30 and 90 days, and the busiest areas. (free) |
| `gold_claims_near` | Around one place: counts, scores and the next three to end. (free) |
| `gold_claims_claim` | One claim by tenure number: days left, score, samples, past claims, reserves, outline. (free) |
| `gold_claims_check` | How the numbers were checked. (free) |
| `gold_claims_list` | The full list for an area or all of BC, as JSON, CSV or GeoJSON. (Pro) |
| `gold_claims_areas` | Areas ranked by claims that end within 90 days. (Pro) |
| `gold_claims_changes` | Renewed, lapsed, new and approved, day by day. (Pro) |
| `gold_claims_samples` | Stream samples with a gold reading around a place. (Pro) |
| `gold_claims_past` | Earlier claims no longer held around a place. (Pro) |
| `gold_claims_watch` | List, add or remove email alerts. (Pro) |
| `gold_claims_report` | One-area report with a PDF link. (Broker) |

### BC Port Grain Rain-Stop Hours

Data Source: Environment and Climate Change Canada. Contains information licenced under the Data Server End-use Licence of Environment and Climate Change Canada. Not endorsed by ECCC, the ports or the terminals. Not legal advice.

| Tool | What it returns |
|---|---|
| `port_rain_now` | Vancouver, West Vancouver and Prince Rupert now: wet or dry, last 24 h, hours since the last 8-hour dry gap, and this month, winter and year against normal. (free) |
| `port_rain_port` | One port gauge in full: now, this month, winter and year against normal, and the usual year and winter. (free) |
| `port_rain_ship` | One ship's stay (any dates): wet hours, share, normal for the same dates, % of normal, dry gaps of 8+ hours, rain, and the second gauge for Vancouver. (free) |
| `port_rain_check` | How the numbers were checked: against official daily totals, live against final readings, an independent recount, the two Vancouver gauges, and dropped readings. (free) |
| `port_rain_hours` | Every hour with its reading and wet, dry or unknown, with West Vancouver beside Vancouver. Up to 62 days. (Pro) |
| `port_rain_days` | Wet hours, dry-gap hours and rain per day, with the total against normal. Up to 400 days. (Pro) |
| `port_rain_gaps` | Every dry gap long enough to work (8+ hours by default). Up to 400 days. (Pro) |
| `port_rain_spells` | Longest wet spells with no 8-hour break. (Pro) |
| `port_rain_months` | Wet hours for every month on record, against normal, with rank. (Pro) |
| `port_rain_winters` | Wet hours for every October to March winter, against normal, with rank. (Pro) |
| `port_rain_years` | Wet hours for every year, against normal, with rank. (Pro) |
| `port_rain_plan` | Planning odds for a stay of N days in a given month: dry, middle and wet cases counted from past stays. Not a forecast. (Pro) |
| `port_rain_compare` | How often the two Vancouver gauges disagree on wet or dry, for any dates since 2016. (Pro) |
| `port_rain_report` | The full port rain report for one stay (up to 31 days), with a PDF link when pdf is 1. (Exporter) |

### Western Canada Insolvency Rate Map

Contains information licensed under the Open Government Licence – Canada (Office of the Superintendent of Bankruptcy). Adapted from Statistics Canada, Tables 98-10-0019-01, 17-10-0155-01 and 17-10-0009-01; this does not constitute an endorsement by Statistics Canada of this product. Area names: GeoNames, CC BY 4.0. Not for approving, refusing or pricing credit for a person.

| Tool | What it returns |
|---|---|
| `insolvency_point` | One postal area: filings in the last 12 months, rate per 1,000 residents with its 90% range, rank in the province and the typical area (free) |
| `insolvency_now` | BC and Alberta totals for the last 12 months: filings, change on last year, rate, typical area, and how many areas rose or fell by more than normal wobble (free) |
| `insolvency_check` | How the numbers were checked: against the yearly federal files, the wobble test, and whether past rises held (free) |
| `insolvency_area` | One postal area in full: change on last year with the wobble flag, bankruptcies and proposals, change since 2019, and history (Pro) |
| `insolvency_table` | Every postal area for one month: rate, range, rank, change and flags (Pro) |
| `insolvency_movers` | Areas whose filings changed by more than normal wobble, with how many flags chance alone would raise (Pro) |
| `insolvency_top` | Areas with the highest or lowest rates (Pro) |
| `insolvency_towns` | The same numbers added up by town or city (Pro) |
| `insolvency_provinces` | BC and Alberta, every month since 2013 (12-month totals) (Pro) |
| `insolvency_near` | Areas within a distance of a postal area or point, for picking an office location (Pro) |
| `insolvency_portfolio` | Your list of areas, weighted by loans or customers held: average rate, which are rising, and the share held in rising areas (Pro) |
| `insolvency_sheet` | The monthly sheet of your areas as CSV (Firm) |

### BC Mountain Highway Closure Hours

Contains information licensed under the Open Government Licence – British Columbia. Not endorsed by the Province. Not for trip or safety decisions: check DriveBC.ca.

| Tool | What it returns |
|---|---|
| `road_closures_point` | One corridor: closed now, hours vs usual, odds (free) |
| `road_closures_corridors` | All 14 corridors side by side (free) |
| `road_closures_now` | What is closed right now, with odds (free) |
| `road_closures_check` | Track record of the odds (free) |
| `road_closures_list` | Every closure since 2006 (Pro) |
| `road_closures_closure` | One closure with DriveBC's wording (Pro) |
| `road_closures_at` | Was it closed at this time? (Pro) |
| `road_closures_years` | Every year with normals (Pro) |
| `road_closures_winters` | Every winter, and this one so far (Pro) |
| `road_closures_months` | By calendar month (Pro) |
| `road_closures_odds` | Odds by cause and hours already closed (Pro) |
| `road_closures_lane` | A whole truck lane (Pro) |
| `road_closures_report` | Dated report as JSON or PDF (Fleet) |

### Alberta 10-Year Extreme Weather Check

Was the weather worse than the last 10 years on record? `from` and `date` set the event.

| Tool | What it returns |
|---|---|
| `extreme_weather_point` | One site or station and date: beaten or not, mark, margin (free) |
| `extreme_weather_stations` | Reporting stations and how complete each is (free) |
| `extreme_weather_beaten` | Marks beaten in a year, by measure (free) |
| `extreme_weather_suspect` | Readings that look wrong (free) |
| `extreme_weather_nearby` | Nearest stations side by side (Pro) |
| `extreme_weather_compare` | Your own gauge against the marks, also as of a proposal date (Pro) |
| `extreme_weather_marks` | Today's marks to beat (Pro) |
| `extreme_weather_events` | Every beaten mark since 2016 (Pro) |
| `extreme_weather_days` | Daily station readings (Pro) |
| `extreme_weather_sites` | Up to 25 sites at once (Pro) |
| `extreme_weather_report` | Full report as JSON or PDF (Firm) |

### BC Snowpack Catch-Up Odds
Contains information licensed under the Open Government Licence – British Columbia. El Niño index: NOAA Climate Prediction Center. Not endorsed by either. Statistical odds from past winters shifted for El Niño, not a forecast; on held-back winters 2012–2026 odds of 40–75% ran too hopeful. Normal = 1991–2020. Not for flood, avalanche or safety decisions.

| Tool | Description |
|------|-------------|
| `snowpack_point` | One station, nearest station or basin: snow water, % of normal, rank, odds (free) |
| `snowpack_basins` | All basins: % of normal, rank, odds (free) |
| `snowpack_stations` | All stations with today's reading and sensor status (free) |
| `snowpack_check` | Track record on 15 held-back winters (free) |
| `snowpack_sheet` | Every station's odds in one table, CSV (Pro) |
| `snowpack_outlook` | Odds from 50% to 120% of normal and April 1 range (Pro) |
| `snowpack_trend` | Odds day by day this winter (Pro) |
| `snowpack_days` | Daily snow water vs normal (Pro) |
| `snowpack_winters` | Every winter on record (Pro) |
| `snowpack_normals` | Day-by-day normal (Pro) |

### Alberta Data-Centre Cooling Hours
Contains modified Copernicus Climate Change Service information (ERA5); neither the European Commission nor ECMWF is responsible for any use made of it. Data Source: Environment and Climate Change Canada (RDPS, station test). Site elevation: MRDEM-30, contains information licensed under the Open Government Licence – Canada. Modelled screening data, not site measurements.

| Tool | Description |
|------|-------------|
| `cooling_hours_point` | One site or town: normal year, this year to date, last year, outlook (free) |
| `cooling_hours_towns` | 125 Alberta towns side by side (free) |
| `cooling_hours_check` | Feed vs ECCC stations, including what failed (free) |
| `cooling_hours_compare` | Rank up to 25 sites, coolest first, CSV (Pro) |
| `cooling_hours_years` | Every year since 2010 vs normal (Pro) |
| `cooling_hours_months` | Monthly hours vs normal (Pro) |
| `cooling_hours_days` | Daily hours and highs with source (Pro) |
| `cooling_hours_normals` | Monthly normals with lowest and highest year (Pro) |
| `cooling_hours_outlook` | Next ~3 days from RDPS (Pro) |
| `cooling_hours_grid` | All 1,562 cells for a year, month or normal, CSV (Pro) |

### BC Wildfire Near-Miss Index
Contains information licensed under the Open Government Licence – British Columbia (BC Wildfire Service). Place centres: [GeoNames](https://www.geonames.org), CC BY 4.0. A count of past fires, not a forecast or risk rating. Not to be used for legal purposes.

| Tool | Description |
|------|-------------|
| `near_miss_point` | One place (lat/lon, postal area, town): fires within 5/10/20 km and closest approach, last 10 seasons vs the 40 before (free) |
| `near_miss_towns` | 28 BC towns side by side (free) |
| `near_miss_report` | Every fire within 20 km since 1977, burned share, decade history (Pro) |
| `near_miss_fires` | Fires within 1–50 km of a place (Pro) |
| `near_miss_check` | Scored sheet for ≤200 places, CSV (Pro) |
| `near_miss_rank` | Rank towns or postal areas (Pro) |
| `near_miss_grid` | Every 1 km cell in a box, CSV (Pro) |

### Alberta Seed-Lot Frost Risk
Contains modified Copernicus Climate Change Service information (ERA5); neither the European Commission nor ECMWF is responsible for any use made of it. Hail-likely days: NOAA GOES GLM (public domain). Live: Data Source: Environment and Climate Change Canada. A screen for which lots to vigour-test, not a germination result.

| Tool | Description |
|------|-------------|
| `seed_frost_point` | One place (lat/lon, LLD, township, town): frost/rain/hail normals + latest harvest (free) |
| `seed_frost_towns` | 18 seed-area towns for a harvest year (free) |
| `seed_frost_season` | Every harvest 2010→ for a cell, with the Aug–Oct frost outlook (Pro) |
| `seed_frost_days` | Daily tmin, frost hours and rain Aug 1–Oct 31 (Pro) |
| `seed_frost_check` | Screen ≤200 seed lots by origin, vigour-test flag (Pro) |
| `seed_frost_grid` | All cells for a harvest year, CSV (Pro) |
| `seed_frost_rank` | Highest-risk cells for a harvest year (Pro) |
| `seed_frost_province` | Province + region summary per harvest year (Pro) |

### Alberta Seed Field Land History
Contains information licensed under the Open Government Licence – Canada (AAFC Annual Crop Inventory). Quarter outlines: Alberta Township System (Open Government Licence – Alberta). A satellite-map pre-screen, not proof of land use; does not apply CSGA Circular 6 for you.

| Tool | Description |
|------|-------------|
| `seed_land_quarter` | One quarter (LLD or lat/lon): latest-map crops, same-crop-last-year flag (free) |
| `seed_land_stats` | Alberta or region: % of each crop on a 1/2/3/4+ year break (free) |
| `seed_land_since` | Years since each crop kind was last grown on a quarter (Pro) |
| `seed_land_history` | Year-by-year crop sequence 2011→ for a quarter (Pro) |
| `seed_land_check` | Screen a contract land list (≤200 quarters) for one crop, CSV (Pro) |
| `seed_land_township` | Every quarter in a township for one crop (Pro) |

### Alberta River Ice Season Days
Contains information licensed under the Open Government Licence – Canada (ECCC Water Survey of Canada). Not a flood forecast or ice-safety rating.

| Tool | Description |
|------|-------------|
| `river_ice_gauge` | One gauge: normals, live state, latest HYDAT winter (free) |
| `river_ice_now` | Live status of every real-time gauge (free) |
| `river_ice_winters` | Every winter since 1975/76 vs normal, CSV (Pro) |
| `river_ice_breakup` | Break-up dates and biggest break-up peaks (Pro) |
| `river_ice_winter` | All gauges for one winter + Alberta index, CSV (Pro) |
| `river_ice_province` | All-Alberta winter index 1975/76→ (Pro) |

### BC Coast Fog Hours
Contains information licenced under the Data Server End-use Licence of Environment and Climate Change Canada. Not for flight planning.

| Tool | Description |
|------|-------------|
| `fog_hours_station` | One station: latest class, last 24 h, month- and winter-to-date vs normal (free) |
| `fog_hours_stations` | All 16 stations this month vs normal (free) |
| `fog_hours_months` | Monthly history 1991→ with % of normal and rank, CSV (Pro) |
| `fog_hours_winters` | Every Oct–Mar winter vs normal (Pro) |
| `fog_hours_hours` | Fog chance by hour of day per month (Pro) |
| `fog_hours_rank` | All stations for a month ranked by % of normal (Pro) |
| `fog_hours_days` | Daily fog / low-vis hours, CSV (Pro) |

Data is provided best effort, without an uptime guarantee: see [data feed terms](https://driftwest.xyz/data-terms.html).

## Environmental Tools (41)

### EMF & Space Weather
| Tool | Description |
|------|-------------|
| `emf_latest` | Latest reading from any sensor node |
| `emf_stats` | 24-hour statistics for all nodes |
| `emf_history` | Historical time-series data |
| `sensor_nodes` | List all nodes with online/offline status |
| `space_weather` | Current Kp/Dst, solar wind, disturbance score |
| `space_weather_alerts` | Active NOAA space weather alerts |

### Coastal Environment (355 beaches)
| Tool | Description |
|------|-------------|
| `search_beaches` | Geographic beach search with all indices |
| `beach_detail` | Complete beach dossier |
| `water_quality_rankings` | Beaches ranked by WQI |
| `biodiversity_hotspots` | Beaches ranked by biodiversity |
| `nearby_beaches` | Find nearby beaches by location |
| `shoreline_risk_alerts` | Beaches by environmental risk level |
| `compare_beaches` | Side-by-side comparison of up to 10 beaches |
| `water_quality_summary` | Provincial water quality statistics |
| `algae_risk` | Algae bloom risk analysis |

### Wildfire Monitoring
| Tool | Description |
|------|-------------|
| `wildfire_current` | Active fires, danger level, city proximity scores |
| `wildfire_hotspots` | Fire hotspot locations from NASA FIRMS |
| `wildfire_smoke_impact` | Per-city smoke impact with AQI and PM2.5 |

### Air Quality (12 cities)
| Tool | Description |
|------|-------------|
| `air_quality_current` | All cities with AQI and health risk scores |
| `air_quality_city` | Detailed pollutant breakdown for one city |
| `air_quality_rankings` | Cities ranked by health risk score |
| `air_quality_alerts` | Cities exceeding AQI 100 |

### Seismic Activity
| Tool | Description |
|------|-------------|
| `seismic_recent` | Recent global earthquakes (M2.5+) from USGS |
| `seismic_canada` | Canadian earthquakes only (M1.0+) |
| `seismic_activity_score` | Risk zone scores for 5 Canadian zones |
| `seismic_nearby` | Earthquakes near a geographic point |

### Cross-Domain
| Tool | Description |
|------|-------------|
| `alberta_environment` | EMF + water quality + space weather dashboard |

### Agent Decision Support
| Tool | Description |
|------|-------------|
| `safety_check` | Composite go/no-go verdict combining air quality, wildfire proximity, and seismic activity for a location |

## Resources

- `driftwest://sensors/overview` — All sensor nodes and 24h stats
- `driftwest://datasets/catalog` — Full dataset catalog description

## Data Sources

- **Alberta feeds**: NOAA GOES GLM lightning, NOAA HMS smoke analysis, ERA5 reanalysis + ECCC RDPA precipitation, ESA Copernicus Sentinel-2
- **EMF Sensors**: 3 ESP32 EMF nodes + 1 house monitor + 2 GOES satellite feeds in Alberta (sub-minute resolution)
- **Space Weather**: NOAA GOES satellites, Kp/Dst indices
- **Coastal**: 355 beaches across BC, Alberta, Oregon (Sentinel-2, Landsat 8/9)
- **Wildfire**: NASA FIRMS satellite fire detection (15-min refresh)
- **Air Quality**: Open-Meteo for 12 cities, 6 pollutants (15-min refresh)
- **Seismic**: USGS earthquake data, 5 Canadian risk zones (5-min refresh)

## Links

- API Docs: https://driftwest.xyz/llms.txt
- OpenAPI Spec: https://driftwest.xyz/.well-known/openapi.json
- Data feeds: https://driftwest.xyz/pages.html
- Homepage: https://driftwest.xyz

## License

MIT, see [LICENSE](LICENSE). This covers the client code only, not the data served by the DriftWest API.
