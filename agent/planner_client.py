"""Client Python per accedere in tempo reale al Pianificatore Settimanale (Firestore).

Permette sia all'agente Garmin sia a qualsiasi agente AI di:
- Leggere, creare, modificare, spostare, completare ed eliminare attività nel calendario
- Leggere e aggiornare i diari giornalieri (sonno, stress, energia, note, metriche Garmin)
- Leggere le categorie configurate
"""

from __future__ import annotations

import datetime as dt
import json
import os
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

DAY_KEYS = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"]


def date_to_day_key(date_str: str) -> str:
    """Converte una data YYYY-MM-DD nel DayKey italiano ('lun'..'dom')."""
    d = dt.date.fromisoformat(date_str)
    return DAY_KEYS[d.weekday()]


def _to_firestore_value(value: Any) -> Dict[str, Any]:
    if value is None:
        return {"nullValue": None}
    if isinstance(value, bool):
        return {"booleanValue": value}
    if isinstance(value, int):
        return {"integerValue": str(value)}
    if isinstance(value, float):
        return {"doubleValue": value}
    if isinstance(value, str):
        return {"stringValue": value}
    if isinstance(value, list):
        return {"arrayValue": {"values": [_to_firestore_value(v) for v in value]}}
    if isinstance(value, dict):
        return {
            "mapValue": {
                "fields": {
                    str(k): _to_firestore_value(v)
                    for k, v in value.items()
                    if v is not None
                }
            }
        }
    return {"stringValue": str(value)}


def _from_firestore_value(val: Dict[str, Any]) -> Any:
    if "nullValue" in val:
        return None
    if "booleanValue" in val:
        return bool(val["booleanValue"])
    if "integerValue" in val:
        return int(val["integerValue"])
    if "doubleValue" in val:
        return float(val["doubleValue"])
    if "stringValue" in val:
        return str(val["stringValue"])
    if "timestampValue" in val:
        return str(val["timestampValue"])
    if "arrayValue" in val:
        return [_from_firestore_value(v) for v in val["arrayValue"].get("values", [])]
    if "mapValue" in val:
        fields = val["mapValue"].get("fields", {})
        return {k: _from_firestore_value(v) for k, v in fields.items()}
    return None


def _from_firestore_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    fields = doc.get("fields", {})
    out = {k: _from_firestore_value(v) for k, v in fields.items()}
    if "name" in doc:
        out.setdefault("id", doc["name"].rsplit("/", 1)[-1])
    return out


class PlannerClient:
    """Client REST autenticato su Firebase Auth + Cloud Firestore del Pianificatore."""

    def __init__(
        self,
        sync_code: Optional[str] = None,
        target_uid: Optional[str] = None,
        firebase_config_path: Optional[str] = None,
    ) -> None:
        cfg = self._load_firebase_config(firebase_config_path)
        self.api_key: str = os.getenv("FIREBASE_API_KEY") or cfg["apiKey"]
        self.project_id: str = os.getenv("FIREBASE_PROJECT_ID") or cfg["projectId"]
        self.database_id: str = (
            os.getenv("FIREBASE_DATABASE_ID")
            or cfg.get("firestoreDatabaseId")
            or "(default)"
        )
        self.sync_code = (sync_code or os.getenv("PLANNER_SYNC_CODE") or "").strip().upper()
        self.target_uid = (target_uid or os.getenv("PLANNER_TARGET_UID") or "").strip()

        self._id_token: Optional[str] = None
        self._session = requests.Session()
        self._authenticate_anonymous()

        if not self.target_uid:
            if not self.sync_code:
                raise ValueError(
                    "Devi impostare PLANNER_SYNC_CODE (il codice a 6 caratteri nella finestra 'Sincronizza -> Agente AI & Garmin') "
                    "oppure PLANNER_TARGET_UID."
                )
            resolved = self.resolve_sync_code(self.sync_code)
            if not resolved:
                raise ValueError(
                    f"Codice sincronizzazione '{self.sync_code}' non trovato nel cloud. "
                    "Apri prima il sito web così registra il codice."
                )
            self.target_uid = resolved

    @staticmethod
    def _load_firebase_config(config_path: Optional[str]) -> Dict[str, Any]:
        candidates = []
        if config_path:
            candidates.append(Path(config_path))
        here = Path(__file__).resolve().parent
        candidates.extend(
            [
                here.parent / "firebase-applet-config.json",
                Path.cwd() / "firebase-applet-config.json",
                here / "firebase-applet-config.json",
            ]
        )
        for path in candidates:
            if path.exists():
                return json.loads(path.read_text(encoding="utf-8"))
        return {
            "apiKey": os.getenv("FIREBASE_API_KEY", ""),
            "projectId": os.getenv("FIREBASE_PROJECT_ID", ""),
            "firestoreDatabaseId": os.getenv("FIREBASE_DATABASE_ID", "(default)"),
        }

    @property
    def _base_url(self) -> str:
        return (
            f"https://firestore.googleapis.com/v1/projects/{self.project_id}"
            f"/databases/{self.database_id}/documents"
        )

    @property
    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self._id_token}",
            "Content-Type": "application/json",
        }

    def _authenticate_anonymous(self) -> None:
        refresh_token = (os.getenv("FIREBASE_REFRESH_TOKEN") or "").strip()
        if refresh_token:
            url = f"https://securetoken.googleapis.com/v1/token?key={self.api_key}"
            resp = self._session.post(
                url,
                data={"grant_type": "refresh_token", "refresh_token": refresh_token},
                timeout=20,
            )
            resp.raise_for_status()
            data = resp.json()
            self._id_token = data["id_token"]
            if not self.target_uid and not self.sync_code and data.get("user_id"):
                self.target_uid = str(data["user_id"])
            return

        url = f"https://identitytoolkit.googleapis.com/v1/accounts:signUp?key={self.api_key}"
        resp = self._session.post(url, json={"returnSecureToken": True}, timeout=20)
        if resp.status_code == 400 and "ADMIN_ONLY_OPERATION" in resp.text:
            raise RuntimeError(
                "Autenticazione anonima disabilitata su Firebase (ADMIN_ONLY_OPERATION). "
                "Abilita 'Anonymous' in Firebase Console -> Authentication -> Sign-in method, "
                "oppure imposta il secret FIREBASE_REFRESH_TOKEN."
            )
        resp.raise_for_status()
        self._id_token = resp.json()["idToken"]

    def _get_doc(self, doc_path: str) -> Optional[Dict[str, Any]]:
        url = f"{self._base_url}/{doc_path}"
        resp = self._session.get(url, headers=self._headers, timeout=20)
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        return _from_firestore_doc(resp.json())

    def _list_collection(self, collection_path: str) -> List[Dict[str, Any]]:
        url = f"{self._base_url}/{collection_path}"
        docs: List[Dict[str, Any]] = []
        page_token: Optional[str] = None
        while True:
            params: Dict[str, Any] = {"pageSize": 300}
            if page_token:
                params["pageToken"] = page_token
            resp = self._session.get(url, headers=self._headers, params=params, timeout=20)
            if resp.status_code == 404:
                break
            resp.raise_for_status()
            payload = resp.json()
            for raw in payload.get("documents", []):
                docs.append(_from_firestore_doc(raw))
            page_token = payload.get("nextPageToken")
            if not page_token:
                break
        return docs

    def _set_doc(self, doc_path: str, data: Dict[str, Any]) -> Dict[str, Any]:
        url = f"{self._base_url}/{doc_path}"
        body = {"fields": {k: _to_firestore_value(v) for k, v in data.items()}}
        resp = self._session.patch(url, headers=self._headers, json=body, timeout=20)
        resp.raise_for_status()
        return _from_firestore_doc(resp.json())

    def _delete_doc(self, doc_path: str) -> None:
        url = f"{self._base_url}/{doc_path}"
        resp = self._session.delete(url, headers=self._headers, timeout=20)
        if resp.status_code not in (200, 404):
            resp.raise_for_status()

    # ------------------------------------------------------------------
    # Sync Code
    # ------------------------------------------------------------------
    def resolve_sync_code(self, code: str) -> Optional[str]:
        doc = self._get_doc(f"syncCodes/{code.strip().upper()}")
        if doc and doc.get("targetUid"):
            return str(doc["targetUid"])
        return None

    # ------------------------------------------------------------------
    # Categories
    # ------------------------------------------------------------------
    def list_categories(self) -> List[Dict[str, Any]]:
        return self._list_collection(f"users/{self.target_uid}/categories")

    def find_category_id(self, name_or_id: Optional[str], fallback: str = "cat-personale") -> str:
        if not name_or_id:
            return fallback
        low = name_or_id.strip().lower()
        if low.startswith("cat-"):
            return name_or_id
        defaults = {
            "lavoro": "cat-lavoro",
            "studio": "cat-studio",
            "sport": "cat-sport",
            "personale": "cat-personale",
            "relax": "cat-relax",
        }
        try:
            cats = self.list_categories()
            for c in cats:
                if str(c.get("id", "")).lower() == low or str(c.get("name", "")).lower() == low:
                    return str(c["id"])
            for c in cats:
                if low in str(c.get("name", "")).lower():
                    return str(c["id"])
        except Exception:
            pass
        for k, v in defaults.items():
            if k in low:
                return v
        return fallback

    # ------------------------------------------------------------------
    # Calendar Activities
    # ------------------------------------------------------------------
    def list_activities(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        acts = self._list_collection(f"users/{self.target_uid}/activities")
        filtered = []
        for a in acts:
            d = a.get("date", "")
            if start_date and (not d or d < start_date):
                continue
            if end_date and (not d or d > end_date):
                continue
            if status and a.get("status") != status:
                continue
            filtered.append(a)
        filtered.sort(key=lambda x: (x.get("date", ""), x.get("startTime", "")))
        return filtered

    def add_activity(
        self,
        title: str,
        date: str,
        start_time: str,
        end_time: str,
        category_id: Optional[str] = None,
        status: str = "planned",
        notes: str = "",
        recurring: bool = False,
        source: str = "agent",
        activity_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        act_id = activity_id or f"agent-{dt.datetime.now(dt.timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:6]}"
        resolved_cat = self.find_category_id(category_id)
        payload = {
            "id": act_id,
            "date": date,
            "day": date_to_day_key(date),
            "title": title,
            "startTime": start_time,
            "endTime": end_time,
            "categoryId": resolved_cat,
            "status": status if status in ("planned", "completed") else "planned",
            "notes": notes or "",
            "recurring": bool(recurring),
            "source": source,
            "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        }
        return self._set_doc(f"users/{self.target_uid}/activities/{act_id}", payload)

    def update_activity(self, activity_id: str, **updates: Any) -> Dict[str, Any]:
        path = f"users/{self.target_uid}/activities/{activity_id}"
        existing = self._get_doc(path)
        if not existing:
            raise KeyError(f"Attività '{activity_id}' non trovata.")

        merged = dict(existing)
        field_map = {
            "start_time": "startTime",
            "end_time": "endTime",
            "category_id": "categoryId",
        }
        for key, value in updates.items():
            if value is None:
                continue
            target_key = field_map.get(key, key)
            if target_key == "categoryId":
                value = self.find_category_id(str(value))
            merged[target_key] = value

        if merged.get("date"):
            merged["day"] = date_to_day_key(str(merged["date"]))
        merged["id"] = activity_id
        merged["updatedAt"] = dt.datetime.now(dt.timezone.utc).isoformat()
        return self._set_doc(path, merged)

    def complete_activity(self, activity_id: str, completed: bool = True) -> Dict[str, Any]:
        return self.update_activity(activity_id, status="completed" if completed else "planned")

    def delete_activity(self, activity_id: str) -> None:
        self._delete_doc(f"users/{self.target_uid}/activities/{activity_id}")

    # ------------------------------------------------------------------
    # Daily Logs (Sleep, Stress, Energy, Notes, Garmin)
    # ------------------------------------------------------------------
    def get_daily_log(self, date_str: str) -> Optional[Dict[str, Any]]:
        return self._get_doc(f"users/{self.target_uid}/dailyLogs/{date_str}")

    def upsert_daily_log(
        self,
        date_str: str,
        sleep_hours: Optional[float] = None,
        sleep_quality: Optional[str] = None,
        stress_level: Optional[int] = None,
        energy_level: Optional[int] = None,
        note: Optional[str] = None,
        garmin: Optional[Dict[str, Any]] = None,
        source: str = "agent",
    ) -> Dict[str, Any]:
        path = f"users/{self.target_uid}/dailyLogs/{date_str}"
        existing = self._get_doc(path) or {}

        merged_garmin = dict(existing.get("garmin") or {})
        if garmin:
            for k, v in garmin.items():
                if v is not None:
                    merged_garmin[k] = v

        payload: Dict[str, Any] = {
            "date": date_str,
            "note": note if note is not None else existing.get("note", ""),
            "sleepHours": sleep_hours if sleep_hours is not None else existing.get("sleepHours"),
            "sleepQuality": sleep_quality if sleep_quality is not None else existing.get("sleepQuality"),
            "stressLevel": stress_level if stress_level is not None else existing.get("stressLevel"),
            "energyLevel": energy_level if energy_level is not None else existing.get("energyLevel"),
            "attachments": existing.get("attachments") or [],
            "source": source,
            "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        }
        if merged_garmin:
            payload["garmin"] = merged_garmin

        return self._set_doc(path, payload)
