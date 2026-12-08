#!/usr/bin/env python3
"""Agente automatico Garmin Connect -> Pianificatore Settimanale.

Scarica da Garmin Connect:
- Sonno (ore, Sleep Score, fasi profondo/REM/leggero)
- Stress (medio, massimo -> mappato automaticamente 1..5)
- Body Battery (min/max/caricato/consumato -> mappato automaticamente energia 1..5)
- Frequenza cardiaca a riposo, HRV, Passi, Calorie
- (Opzionale) Allenamenti Garmin aggiunti direttamente al calendario come completati

Uso rapido:
  python garmin_sync.py --days 7
  python garmin_sync.py --date 2026-12-08 --with-workouts
  python garmin_sync.py --days 7 --export-json garmin_export.json --dry-run
"""

from __future__ import annotations

import argparse
import datetime as dt
import getpass
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

try:
    from garminconnect import Garmin
except ImportError as exc:
    raise SystemExit(
        "Libreria 'garminconnect' non trovata. Installa le dipendenze con:\n"
        "  pip install -r agent/requirements.txt"
    ) from exc

from planner_client import PlannerClient


def _map_sleep_quality(sleep_score: Optional[int], sleep_hours: Optional[float]) -> Optional[str]:
    if sleep_score is not None:
        if sleep_score >= 85:
            return "ottimo"
        if sleep_score >= 70:
            return "buono"
        if sleep_score >= 55:
            return "sufficiente"
        return "scarso"
    if sleep_hours is not None:
        if sleep_hours >= 7.5:
            return "ottimo"
        if sleep_hours >= 6.5:
            return "buono"
        if sleep_hours >= 5.5:
            return "sufficiente"
        return "scarso"
    return None


def _map_stress_level(stress_avg: Optional[int]) -> Optional[int]:
    if stress_avg is None or stress_avg < 0:
        return None
    if stress_avg <= 25:
        return 1
    if stress_avg <= 40:
        return 2
    if stress_avg <= 55:
        return 3
    if stress_avg <= 75:
        return 4
    return 5


def _map_energy_level(bb_high: Optional[int]) -> Optional[int]:
    if bb_high is None or bb_high < 0:
        return None
    if bb_high >= 85:
        return 5
    if bb_high >= 70:
        return 4
    if bb_high >= 50:
        return 3
    if bb_high >= 30:
        return 2
    return 1


def connect_garmin() -> Garmin:
    tokenstore = Path(os.getenv("GARMIN_TOKENSTORE") or Path.home() / ".garminconnect").expanduser()

    # 1. Prova prima con i token salvati (evita di rifare login/2FA ogni volta)
    if tokenstore.exists():
        try:
            api = Garmin()
            api.login(str(tokenstore))
            return api
        except Exception:
            pass

    email = os.getenv("GARMIN_EMAIL") or input("Email Garmin Connect: ").strip()
    password = os.getenv("GARMIN_PASSWORD") or getpass.getpass("Password Garmin Connect: ")

    api = Garmin(email=email, password=password, is_cn=False, prompt_mfa=lambda: input("Codice MFA/2FA Garmin: ").strip())
    api.login()
    try:
        tokenstore.mkdir(parents=True, exist_ok=True)
        if hasattr(api, "garth") and hasattr(api.garth, "dump"):
            api.garth.dump(str(tokenstore))
        elif hasattr(api, "client") and hasattr(api.client, "dump"):
            api.client.dump(str(tokenstore))
    except Exception:
        pass
    return api


def fetch_garmin_day(api: Garmin, date_str: str) -> Dict[str, Any]:
    """Estrae tutte le metriche Garmin di una singola giornata."""
    garmin_metrics: Dict[str, Any] = {
        "syncedAt": dt.datetime.now(dt.timezone.utc).isoformat()
    }
    sleep_hours: Optional[float] = None

    # --- 1. Sonno ---
    try:
        sleep = api.get_sleep_data(date_str) or {}
        dto = sleep.get("dailySleepDTO") or {}
        sleep_sec = dto.get("sleepTimeSeconds")
        if isinstance(sleep_sec, (int, float)) and sleep_sec > 0:
            sleep_hours = round(sleep_sec / 3600.0, 2)

        scores = dto.get("sleepScores") or {}
        overall_score = (scores.get("overall") or {}).get("value")
        if overall_score is not None:
            garmin_metrics["sleepScore"] = int(overall_score)

        for src_key, dst_key in [
            ("deepSleepSeconds", "sleepDeepMin"),
            ("lightSleepSeconds", "sleepLightMin"),
            ("remSleepSeconds", "sleepRemMin"),
            ("awakeSleepSeconds", "sleepAwakeMin"),
        ]:
            sec = dto.get(src_key)
            if isinstance(sec, (int, float)) and sec >= 0:
                garmin_metrics[dst_key] = int(round(sec / 60.0))
    except Exception as e:
        print(f"  [avviso] Sonno non disponibile per {date_str}: {e}")

    # --- 2. Stress ---
    try:
        stress = api.get_stress_data(date_str) or {}
        avg_s = stress.get("avgStressLevel")
        max_s = stress.get("maxStressLevel")
        if isinstance(avg_s, (int, float)) and avg_s >= 0:
            garmin_metrics["stressAvg"] = int(round(avg_s))
        if isinstance(max_s, (int, float)) and max_s >= 0:
            garmin_metrics["stressMax"] = int(round(max_s))
    except Exception as e:
        print(f"  [avviso] Stress non disponibile per {date_str}: {e}")

    # --- 3. Statistiche giornaliere (Passi, FC riposo, Body Battery, Calorie) ---
    try:
        stats = api.get_stats(date_str) or {}
        if isinstance(stats.get("totalSteps"), (int, float)):
            garmin_metrics["steps"] = int(stats["totalSteps"])
        if isinstance(stats.get("totalKilocalories"), (int, float)):
            garmin_metrics["calories"] = int(round(stats["totalKilocalories"]))
        if isinstance(stats.get("restingHeartRate"), (int, float)) and stats["restingHeartRate"] > 0:
            garmin_metrics["restingHr"] = int(stats["restingHeartRate"])
        if isinstance(stats.get("bodyBatteryHighestValue"), (int, float)):
            garmin_metrics["bodyBatteryHigh"] = int(stats["bodyBatteryHighestValue"])
        if isinstance(stats.get("bodyBatteryLowestValue"), (int, float)):
            garmin_metrics["bodyBatteryLow"] = int(stats["bodyBatteryLowestValue"])
        if isinstance(stats.get("bodyBatteryChargedValue"), (int, float)):
            garmin_metrics["bodyBatteryCharged"] = int(stats["bodyBatteryChargedValue"])
        if isinstance(stats.get("bodyBatteryDrainedValue"), (int, float)):
            garmin_metrics["bodyBatteryDrained"] = int(stats["bodyBatteryDrainedValue"])
        if "stressAvg" not in garmin_metrics and isinstance(stats.get("averageStressLevel"), (int, float)) and stats["averageStressLevel"] >= 0:
            garmin_metrics["stressAvg"] = int(round(stats["averageStressLevel"]))
        if "stressMax" not in garmin_metrics and isinstance(stats.get("maxStressLevel"), (int, float)) and stats["maxStressLevel"] >= 0:
            garmin_metrics["stressMax"] = int(round(stats["maxStressLevel"]))
    except Exception as e:
        print(f"  [avviso] Statistiche giornaliere non disponibili per {date_str}: {e}")

    # --- 4. HRV ---
    try:
        hrv = api.get_hrv_data(date_str) or {}
        summary = hrv.get("hrvSummary") or {}
        last_night = summary.get("lastNightAvg") or summary.get("weeklyAvg")
        if isinstance(last_night, (int, float)) and last_night > 0:
            garmin_metrics["hrvAvg"] = int(round(last_night))
        if summary.get("status"):
            garmin_metrics["hrvStatus"] = str(summary["status"])
    except Exception:
        pass

    return {
        "date": date_str,
        "sleepHours": sleep_hours,
        "sleepQuality": _map_sleep_quality(garmin_metrics.get("sleepScore"), sleep_hours),
        "stressLevel": _map_stress_level(garmin_metrics.get("stressAvg")),
        "energyLevel": _map_energy_level(garmin_metrics.get("bodyBatteryHigh")),
        "garmin": garmin_metrics,
        "source": "garmin",
    }


def sync_workouts(
    api: Garmin,
    client: Optional[PlannerClient],
    start_date: str,
    end_date: str,
    category_name: str,
    dry_run: bool,
) -> int:
    count = 0
    try:
        workouts = api.get_activities_by_date(start_date, end_date) or []
    except Exception as e:
        print(f"[avviso] Impossibile leggere gli allenamenti Garmin: {e}")
        return 0

    for w in workouts:
        start_local = w.get("startTimeLocal")  # es. "2026-12-08 07:30:00"
        duration_sec = w.get("duration") or 1800
        if not start_local:
            continue
        try:
            start_dt = dt.datetime.strptime(start_local[:19], "%Y-%m-%d %H:%M:%S")
        except ValueError:
            continue
        end_dt = start_dt + dt.timedelta(seconds=max(900, int(duration_sec)))
        date_str = start_dt.strftime("%Y-%m-%d")
        start_hhmm = start_dt.strftime("%H:%M")
        end_hhmm = end_dt.strftime("%H:%M")
        if end_dt.date() != start_dt.date():
            end_hhmm = "23:55"

        name = w.get("activityName") or (w.get("activityType") or {}).get("typeKey") or "Allenamento Garmin"
        dist_km = round((w.get("distance") or 0) / 1000.0, 2)
        cals = int(round(w.get("calories") or 0))
        avg_hr = w.get("averageHR")
        notes_parts = [f"Importato da Garmin Connect ({int(round(duration_sec / 60))} min)"]
        if dist_km > 0:
            notes_parts.append(f"Distanza: {dist_km} km")
        if cals > 0:
            notes_parts.append(f"Calorie: {cals} kcal")
        if avg_hr:
            notes_parts.append(f"FC media: {int(round(avg_hr))} bpm")

        act_id = f"garmin-act-{w.get('activityId')}"
        print(f"  [Allenamento] {date_str} {start_hhmm}-{end_hhmm} • {name}")
        if not dry_run and client is not None:
            client.add_activity(
                title=f"⌚ {name}",
                date=date_str,
                start_time=start_hhmm,
                end_time=end_hhmm,
                category_id=category_name,
                status="completed",
                notes=" | ".join(notes_parts),
                source="garmin",
                activity_id=act_id,
            )
        count += 1
    return count


def main() -> None:
    load_dotenv(Path(__file__).resolve().parent / ".env")
    load_dotenv()

    parser = argparse.ArgumentParser(description="Sincronizza Garmin Connect -> Pianificatore Settimanale")
    parser.add_argument("--date", help="Data singola da sincronizzare (YYYY-MM-DD)")
    parser.add_argument("--days", type=int, default=3, help="Numero di giorni fino a oggi (default: 3)")
    parser.add_argument("--sync-code", help="Codice Agente del pianificatore (sovrascrive PLANNER_SYNC_CODE)")
    parser.add_argument("--with-workouts", action="store_true", help="Importa anche gli allenamenti Garmin nel calendario")
    parser.add_argument("--workout-category", default="Sport", help="Nome/ID categoria per gli allenamenti Garmin")
    parser.add_argument("--export-json", help="Salva i dati anche in un file JSON importabile dal browser")
    parser.add_argument("--dry-run", action="store_true", help="Mostra i dati senza inviarli al sito")
    args = parser.parse_args()

    if args.date:
        dates = [args.date]
    else:
        today = dt.date.today()
        dates = [(today - dt.timedelta(days=offset)).isoformat() for offset in range(args.days - 1, -1, -1)]

    print("Connessione a Garmin Connect...")
    garmin_api = connect_garmin()
    print("Connesso a Garmin Connect!")

    planner: Optional[PlannerClient] = None
    if not args.dry_run:
        planner = PlannerClient(sync_code=args.sync_code)
        print(f"Connesso al Pianificatore Settimanale (UID: {planner.target_uid})")

    exported: List[Dict[str, Any]] = []
    for d in dates:
        print(f"\nScaricamento dati Garmin per {d}...")
        entry = fetch_garmin_day(garmin_api, d)
        exported.append(entry)
        g = entry["garmin"]
        print(
            f"  Sonno: {entry['sleepHours']}h ({entry['sleepQuality']}, score {g.get('sleepScore')}) | "
            f"Stress: {g.get('stressAvg')} (liv. {entry['stressLevel']}/5) | "
            f"Body Battery: {g.get('bodyBatteryHigh')}/{g.get('bodyBatteryLow')} (energia {entry['energyLevel']}/5) | "
            f"Passi: {g.get('steps')}"
        )
        if not args.dry_run and planner is not None:
            planner.upsert_daily_log(
                date_str=d,
                sleep_hours=entry["sleepHours"],
                sleep_quality=entry["sleepQuality"],
                stress_level=entry["stressLevel"],
                energy_level=entry["energyLevel"],
                garmin=g,
                source="garmin",
            )
            print(f"  ✓ Sincronizzato sul sito per {d}")

    if args.with_workouts:
        print(f"\nSincronizzazione allenamenti Garmin ({dates[0]} -> {dates[-1]})...")
        n_w = sync_workouts(garmin_api, planner, dates[0], dates[-1], args.workout_category, args.dry_run)
        print(f"  ✓ {n_w} allenamenti elaborati")

    if args.export_json:
        out_path = Path(args.export_json)
        out_path.write_text(json.dumps({"dailyLogs": exported}, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"\nFile JSON salvato in: {out_path}")

    print("\nSincronizzazione completata!")


if __name__ == "__main__":
    main()
