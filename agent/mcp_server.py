#!/usr/bin/env python3
"""Server MCP (Model Context Protocol) per il Pianificatore Settimanale + Garmin Connect.

Permette a qualsiasi agente AI compatibile con MCP di:
- Leggere e modificare il calendario (aggiungere, spostare, completare, eliminare attività)
- Leggere e aggiornare diario giornaliero (sonno, stress, energia, note)
- Avviare la sincronizzazione dei dati da Garmin Connect su richiesta
"""

from __future__ import annotations

import datetime as dt
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv()

try:
    from mcp.server.fastmcp import FastMCP
except ImportError as exc:
    raise SystemExit(
        "Libreria 'mcp' non trovata. Installa le dipendenze con:\n"
        "  pip install -r agent/requirements.txt"
    ) from exc

from planner_client import PlannerClient

mcp = FastMCP("pianificatore-settimanale")


def _client() -> PlannerClient:
    return PlannerClient()


@mcp.tool()
def list_categories() -> List[Dict[str, Any]]:
    """Restituisce tutte le categorie disponibili nel pianificatore."""
    return _client().list_categories()


@mcp.tool()
def list_activities(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Elenca le attività del calendario (date formato YYYY-MM-DD, status: planned | completed)."""
    return _client().list_activities(start_date=start_date, end_date=end_date, status=status)


@mcp.tool()
def add_activity(
    title: str,
    date: str,
    start_time: str,
    end_time: str,
    category: Optional[str] = None,
    status: str = "planned",
    notes: str = "",
) -> Dict[str, Any]:
    """Aggiunge una nuova attività nel calendario (date YYYY-MM-DD, orari HH:MM)."""
    return _client().add_activity(
        title=title,
        date=date,
        start_time=start_time,
        end_time=end_time,
        category_id=category,
        status=status,
        notes=notes,
        source="agent",
    )


@mcp.tool()
def update_activity(
    activity_id: str,
    title: Optional[str] = None,
    date: Optional[str] = None,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """Modifica titolo, data, orario, categoria, stato o note di un'attività esistente."""
    return _client().update_activity(
        activity_id,
        title=title,
        date=date,
        start_time=start_time,
        end_time=end_time,
        category_id=category,
        status=status,
        notes=notes,
    )


@mcp.tool()
def complete_activity(activity_id: str, completed: bool = True) -> Dict[str, Any]:
    """Segna un'attività come completata (True) o nuovamente pianificata (False)."""
    return _client().complete_activity(activity_id, completed=completed)


@mcp.tool()
def delete_activity(activity_id: str) -> Dict[str, Any]:
    """Elimina definitivamente un'attività dal calendario."""
    _client().delete_activity(activity_id)
    return {"deleted": activity_id}


@mcp.tool()
def get_daily_log(date: str) -> Dict[str, Any]:
    """Legge diario, sonno, stress, energia e metriche Garmin di una giornata (YYYY-MM-DD)."""
    return _client().get_daily_log(date) or {"date": date, "empty": True}


@mcp.tool()
def update_daily_log(
    date: str,
    sleep_hours: Optional[float] = None,
    sleep_quality: Optional[str] = None,
    stress_level: Optional[int] = None,
    energy_level: Optional[int] = None,
    note: Optional[str] = None,
) -> Dict[str, Any]:
    """Aggiorna il diario giornaliero (sleep_quality: ottimo|buono|sufficiente|scarso, stress/energy: 1..5)."""
    return _client().upsert_daily_log(
        date_str=date,
        sleep_hours=sleep_hours,
        sleep_quality=sleep_quality,
        stress_level=stress_level,
        energy_level=energy_level,
        note=note,
        source="agent",
    )


@mcp.tool()
def sync_garmin_data(days: int = 3, with_workouts: bool = False) -> Dict[str, Any]:
    """Scarica i dati degli ultimi N giorni da Garmin Connect e li salva nel pianificatore."""
    from garmin_sync import connect_garmin, fetch_garmin_day, sync_workouts

    garmin_api = connect_garmin()
    planner = _client()
    today = dt.date.today()
    dates = [(today - dt.timedelta(days=offset)).isoformat() for offset in range(days - 1, -1, -1)]
    synced = []
    for d in dates:
        entry = fetch_garmin_day(garmin_api, d)
        planner.upsert_daily_log(
            date_str=d,
            sleep_hours=entry["sleepHours"],
            sleep_quality=entry["sleepQuality"],
            stress_level=entry["stressLevel"],
            energy_level=entry["energyLevel"],
            garmin=entry["garmin"],
            source="garmin",
        )
        synced.append({"date": d, "sleepHours": entry["sleepHours"], "stressLevel": entry["stressLevel"], "energyLevel": entry["energyLevel"]})

    workouts_count = 0
    if with_workouts:
        workouts_count = sync_workouts(garmin_api, planner, dates[0], dates[-1], "Sport", dry_run=False)

    return {"syncedDays": synced, "workoutsImported": workouts_count}


if __name__ == "__main__":
    mcp.run()
