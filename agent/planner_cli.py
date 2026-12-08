#!/usr/bin/env python3
"""CLI per controllare in tempo reale il Pianificatore Settimanale (calendario + diario).

Esempi:
  python planner_cli.py status
  python planner_cli.py categories
  python planner_cli.py list --from 2026-12-07 --to 2026-12-13
  python planner_cli.py add --date 2026-12-08 --start 09:00 --end 10:30 --title "Studio" --category Studio
  python planner_cli.py complete <activity_id>
  python planner_cli.py update <activity_id> --date 2026-12-09 --start 15:00 --end 16:30 --notes "Spostato"
  python planner_cli.py delete <activity_id>
  python planner_cli.py log --date 2026-12-08 --sleep 7.5 --stress 2 --energy 4 --note "Ottima giornata"
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from dotenv import load_dotenv

from planner_client import PlannerClient


def _pp(data) -> None:
    print(json.dumps(data, indent=2, ensure_ascii=False))


def main() -> None:
    load_dotenv(Path(__file__).resolve().parent / ".env")
    load_dotenv()

    parser = argparse.ArgumentParser(description="Agente CLI per il Pianificatore Settimanale")
    parser.add_argument("--sync-code", help="Codice Agente (sovrascrive PLANNER_SYNC_CODE)")
    parser.add_argument("--uid", help="UID Calendario diretto (sovrascrive PLANNER_TARGET_UID)")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("status", help="Verifica la connessione al cloud e mostra l'UID collegato")
    sub.add_parser("categories", help="Elenca le categorie del calendario")

    p_list = sub.add_parser("list", help="Elenca le attività del calendario")
    p_list.add_argument("--from", dest="start_date", help="Data inizio (YYYY-MM-DD)")
    p_list.add_argument("--to", dest="end_date", help="Data fine (YYYY-MM-DD)")
    p_list.add_argument("--status", choices=["planned", "completed"], help="Filtra per stato")

    p_add = sub.add_parser("add", help="Aggiunge una nuova attività nel calendario")
    p_add.add_argument("--title", required=True, help="Titolo attività")
    p_add.add_argument("--date", required=True, help="Data (YYYY-MM-DD)")
    p_add.add_argument("--start", required=True, help="Ora inizio (HH:MM)")
    p_add.add_argument("--end", required=True, help="Ora fine (HH:MM)")
    p_add.add_argument("--category", help="Nome o ID categoria")
    p_add.add_argument("--status", default="planned", choices=["planned", "completed"])
    p_add.add_argument("--notes", default="", help="Note aggiuntive")

    p_upd = sub.add_parser("update", help="Modifica un'attività esistente")
    p_upd.add_argument("activity_id", help="ID attività")
    p_upd.add_argument("--title")
    p_upd.add_argument("--date", help="Nuova data (YYYY-MM-DD)")
    p_upd.add_argument("--start", help="Nuova ora inizio (HH:MM)")
    p_upd.add_argument("--end", help="Nuova ora fine (HH:MM)")
    p_upd.add_argument("--category", help="Nuova categoria")
    p_upd.add_argument("--status", choices=["planned", "completed"])
    p_upd.add_argument("--notes")

    p_comp = sub.add_parser("complete", help="Segna un'attività come completata (o pianificata con --undo)")
    p_comp.add_argument("activity_id", help="ID attività")
    p_comp.add_argument("--undo", action="store_true", help="Riporta lo stato a 'planned'")

    p_del = sub.add_parser("delete", help="Elimina un'attività dal calendario")
    p_del.add_argument("activity_id", help="ID attività")

    p_get_log = sub.add_parser("get-log", help="Legge il diario / dati Garmin di una giornata")
    p_get_log.add_argument("--date", required=True, help="Data (YYYY-MM-DD)")

    p_log = sub.add_parser("log", help="Aggiorna diario / sonno / stress / energia di una giornata")
    p_log.add_argument("--date", required=True, help="Data (YYYY-MM-DD)")
    p_log.add_argument("--sleep", type=float, help="Ore di sonno (es. 7.5)")
    p_log.add_argument("--sleep-quality", choices=["ottimo", "buono", "sufficiente", "scarso"])
    p_log.add_argument("--stress", type=int, choices=[1, 2, 3, 4, 5], help="Livello stress 1-5")
    p_log.add_argument("--energy", type=int, choices=[1, 2, 3, 4, 5], help="Livello energia 1-5")
    p_log.add_argument("--note", help="Nota sulla giornata")

    args = parser.parse_args()
    client = PlannerClient(sync_code=args.sync_code, target_uid=args.uid)

    if args.command == "status":
        _pp({"connected": True, "projectId": client.project_id, "targetUid": client.target_uid})
    elif args.command == "categories":
        _pp(client.list_categories())
    elif args.command == "list":
        _pp(client.list_activities(args.start_date, args.end_date, args.status))
    elif args.command == "add":
        _pp(
            client.add_activity(
                title=args.title,
                date=args.date,
                start_time=args.start,
                end_time=args.end,
                category_id=args.category,
                status=args.status,
                notes=args.notes,
            )
        )
    elif args.command == "update":
        _pp(
            client.update_activity(
                args.activity_id,
                title=args.title,
                date=args.date,
                start_time=args.start,
                end_time=args.end,
                category_id=args.category,
                status=args.status,
                notes=args.notes,
            )
        )
    elif args.command == "complete":
        _pp(client.complete_activity(args.activity_id, completed=not args.undo))
    elif args.command == "delete":
        client.delete_activity(args.activity_id)
        _pp({"deleted": args.activity_id})
    elif args.command == "get-log":
        _pp(client.get_daily_log(args.date) or {"date": args.date, "empty": True})
    elif args.command == "log":
        _pp(
            client.upsert_daily_log(
                date_str=args.date,
                sleep_hours=args.sleep,
                sleep_quality=args.sleep_quality,
                stress_level=args.stress,
                energy_level=args.energy,
                note=args.note,
            )
        )


if __name__ == "__main__":
    main()
