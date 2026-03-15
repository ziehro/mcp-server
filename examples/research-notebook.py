#!/usr/bin/env python3
"""
DriftWest MCP Server — Research Data Examples
==============================================
Shows how to use the DriftWest API directly from Python
for research data collection and analysis.

API Base: https://driftwest.xyz/api
Auth: X-API-Key header with your dw_ key

These are the same endpoints the MCP server uses internally.
Use these for building custom pipelines, dashboards, or datasets.
"""

import requests
import json
from datetime import datetime

API_BASE = "https://driftwest.xyz/api"
# Replace with your API key (register at /api/account/register)
API_KEY = "dw_your_key_here"

headers = {
    "Content-Type": "application/json",
    "X-API-Key": API_KEY
}


def example_emf_latest():
    """Get the latest EMF sensor readings from all nodes."""
    print("\n=== EMF Latest Readings ===")
    res = requests.get(f"{API_BASE}/emf/latest", headers=headers)
    data = res.json()
    for node in data.get("nodes", []):
        print(f"  {node['name']}: {node.get('emf', 'N/A')} uT | "
              f"Temp: {node.get('temperature', 'N/A')}C | "
              f"Status: {'online' if node.get('online') else 'offline'}")


def example_beach_search():
    """Search for beaches by location and quality."""
    print("\n=== Top Beaches in BC ===")
    res = requests.get(f"{API_BASE}/beaches/search", headers=headers, params={
        "province": "BC",
        "limit": 5,
        "sort": "wqi"
    })
    data = res.json()
    for i, beach in enumerate(data.get("beaches", []), 1):
        print(f"  {i}. {beach['name']} — WQI: {beach.get('wqi', 'N/A')}, "
              f"Biodiversity: {beach.get('biodiversity_score', 'N/A')}")


def example_air_quality():
    """Get current air quality for all monitored cities."""
    print("\n=== Air Quality Rankings ===")
    res = requests.get(f"{API_BASE}/air-quality/rankings", headers=headers)
    data = res.json()
    for city in data.get("cities", [])[:5]:
        aqi = city.get("aqi", "N/A")
        risk = city.get("health_risk", "N/A")
        print(f"  {city['name']}: AQI {aqi} (Risk: {risk})")


def example_safety_check():
    """Run a composite safety check for a location."""
    print("\n=== Safety Check: Calgary ===")
    res = requests.get(f"{API_BASE}/safety/check", headers=headers, params={
        "lat": 51.0447,
        "lon": -114.0719
    })
    data = res.json()
    print(f"  Verdict: {data.get('verdict', 'N/A')}")
    print(f"  Air Quality: {data.get('air_quality', {}).get('status', 'N/A')}")
    print(f"  Wildfire: {data.get('wildfire', {}).get('status', 'N/A')}")
    print(f"  Seismic: {data.get('seismic', {}).get('status', 'N/A')}")


def example_space_weather():
    """Check current space weather conditions."""
    print("\n=== Space Weather ===")
    res = requests.get(f"{API_BASE}/space-weather/current", headers=headers)
    data = res.json()
    print(f"  Kp Index: {data.get('kp', 'N/A')}")
    print(f"  Dst Index: {data.get('dst', 'N/A')} nT")
    print(f"  Solar Wind: {data.get('solar_wind_speed', 'N/A')} km/s")
    print(f"  Disturbance: {data.get('disturbance_score', 'N/A')}/10")


def example_build_dataset():
    """
    Build a research dataset combining multiple data sources.
    This demonstrates how to create cross-domain environmental datasets.
    """
    print("\n=== Building Cross-Domain Dataset ===")

    dataset = {
        "timestamp": datetime.now().isoformat(),
        "emf": {},
        "air_quality": {},
        "space_weather": {},
        "seismic": {}
    }

    # Collect EMF data
    try:
        res = requests.get(f"{API_BASE}/emf/stats", headers=headers)
        dataset["emf"] = res.json()
        print("  [x] EMF stats collected")
    except Exception as e:
        print(f"  [ ] EMF: {e}")

    # Collect air quality
    try:
        res = requests.get(f"{API_BASE}/air-quality/current", headers=headers)
        dataset["air_quality"] = res.json()
        print("  [x] Air quality collected")
    except Exception as e:
        print(f"  [ ] Air quality: {e}")

    # Collect space weather
    try:
        res = requests.get(f"{API_BASE}/space-weather/current", headers=headers)
        dataset["space_weather"] = res.json()
        print("  [x] Space weather collected")
    except Exception as e:
        print(f"  [ ] Space weather: {e}")

    # Collect seismic
    try:
        res = requests.get(f"{API_BASE}/seismic/recent", headers=headers)
        dataset["seismic"] = res.json()
        print("  [x] Seismic data collected")
    except Exception as e:
        print(f"  [ ] Seismic: {e}")

    # Save dataset
    filename = f"driftwest_snapshot_{datetime.now().strftime('%Y%m%d_%H%M')}.json"
    with open(filename, "w") as f:
        json.dump(dataset, f, indent=2)
    print(f"\n  Saved to {filename}")


if __name__ == "__main__":
    print("DriftWest Environmental Data — Research Examples")
    print("=" * 50)
    print(f"API: {API_BASE}")
    print(f"Time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    # Uncomment the examples you want to run:
    # example_emf_latest()
    # example_beach_search()
    # example_air_quality()
    # example_safety_check()
    # example_space_weather()
    # example_build_dataset()

    print("\nUncomment the examples above to run them.")
    print("Get your API key: curl -X POST https://driftwest.xyz/api/account/register -H 'Content-Type: application/json' -d '{\"email\":\"you@example.com\"}'")
