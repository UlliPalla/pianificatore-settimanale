# Agente Garmin Connect & Controllo Calendario

Questa cartella contiene l'agente che collega **Garmin Connect** e gli **agenti AI** direttamente al tuo **Pianificatore Settimanale** in tempo reale tramite il database cloud Firebase già integrato nell'app.

## 1. Installazione rapida

```bash
cd agent
python3 -m venv .venv
source .venv/bin/activate   # Su Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Apri il sito web → clicca **Sincronizza** → scheda **Agente AI & Garmin**, copia il tuo **Codice Agente** (`PLANNER_SYNC_CODE`) e incollalo in `agent/.env` insieme alle credenziali di Garmin Connect.

---

## 2. Sincronizzazione automatica da Garmin Connect

Sincronizza gli ultimi 7 giorni di **Sonno, Stress, Body Battery, HRV, FC a riposo, Passi e Calorie**:
```bash
python garmin_sync.py --days 7
```

Per importare **anche gli allenamenti Garmin** come attività già completate nel calendario:
```bash
python garmin_sync.py --days 7 --with-workouts --workout-category Sport
```

Per fare solo una prova senza scrivere nulla sul sito:
```bash
python garmin_sync.py --days 3 --dry-run
```

> Al primo avvio effettua il login (supporta anche la verifica in due fattori 2FA) e salva automaticamente il token in `~/.garminconnect`, così le esecuzioni successive saranno completamente automatiche.

---

## 3. Controllo del Calendario da Agente / Terminale (`planner_cli.py`)

```bash
# Verifica connessione
python planner_cli.py status

# Elenca attività di una settimana
python planner_cli.py list --from 2026-12-07 --to 2026-12-13

# Aggiungi una nuova attività
python planner_cli.py add --date 2026-12-08 --start 09:00 --end 10:30 --title "Studio" --category Studio

# Segna un'attività come completata
python planner_cli.py complete <activity_id>

# Sposta o modifica un'attività
python planner_cli.py update <activity_id> --date 2026-12-09 --start 15:00 --end 16:30 --notes "Spostato"

# Elimina un'attività
python planner_cli.py delete <activity_id>

# Aggiorna il diario giornaliero
python planner_cli.py log --date 2026-12-08 --sleep 7.5 --stress 2 --energy 4 --note "Ottima giornata"
```

---

## 4. Integrazione con Agenti AI (Server MCP)

`agent/mcp_server.py` espone nativamente tutti gli strumenti (`list_activities`, `add_activity`, `update_activity`, `complete_activity`, `delete_activity`, `get_daily_log`, `update_daily_log`, `sync_garmin_data`) tramite **Model Context Protocol (MCP)**.

Esempio di configurazione MCP:
```json
{
  "mcpServers": {
    "pianificatore-settimanale": {
      "command": "python3",
      "args": ["/percorso/assoluto/pianificatore-settimanale/agent/mcp_server.py"],
      "env": {
        "PLANNER_SYNC_CODE": "TUO_CODICE"
      }
    }
  }
}
```
