#!/usr/bin/env python3
"""Update desk-dashboard/stocks.json from Yahoo Finance.

Standard library only (urllib.request + json) — no pip dependencies.
Endpoint: https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=1mo
If a single symbol fails, its existing entry in stocks.json is preserved
untouched; other symbols still update.
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "stocks.json"

STOCKS = [
    {"symbol": "NVDA", "name": "NVIDIA", "currency": "USD"},
    {"symbol": "AAPL", "name": "Apple", "currency": "USD"},
    {"symbol": "MSFT", "name": "Microsoft", "currency": "USD"},
    {"symbol": "TSLA", "name": "Tesla", "currency": "USD"},
    {"symbol": "GOOGL", "name": "Alphabet", "currency": "USD"},
    {"symbol": "AMZN", "name": "Amazon", "currency": "USD"},
    {"symbol": "META", "name": "Meta", "currency": "USD"},
    {"symbol": "005930.KS", "name": "삼성전자", "currency": "KRW"},
    {"symbol": "000660.KS", "name": "SK하이닉스", "currency": "KRW"},
    {"symbol": "035420.KS", "name": "NAVER", "currency": "KRW"},
]

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
HOSTS = ("https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com")
SPARK_POINTS = 12


def fetch_chart(symbol: str) -> dict:
    encoded = urllib.parse.quote(symbol, safe="")
    path = f"/v8/finance/chart/{encoded}?interval=1d&range=1mo"
    last_err: Exception | None = None
    for host in HOSTS:
        req = urllib.request.Request(
            host + path,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                if resp.status != 200:
                    raise urllib.error.HTTPError(host + path, resp.status, "unexpected status", resp.headers, None)
                return json.loads(resp.read().decode("utf-8"))
        except Exception as exc:  # try the next host
            last_err = exc
            time.sleep(0.5)
    raise RuntimeError(f"chart request failed: {last_err}")


def resample(values: list[float], count: int = SPARK_POINTS) -> list[float]:
    if len(values) <= count:
        return [round(v, 2) for v in values]
    step = (len(values) - 1) / (count - 1)
    return [round(values[int(round(i * step))], 2) for i in range(count)]


def parse_chart(payload: dict, spec: dict) -> dict:
    results = ((payload.get("chart") or {}).get("result")) or []
    if not results:
        err = (payload.get("chart") or {}).get("error") or {}
        raise ValueError(f"empty chart result: {err.get('description') or err or 'unknown'}")
    result = results[0]
    meta = result.get("meta") or {}

    closes_raw = (((result.get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []
    closes = [float(c) for c in closes_raw if isinstance(c, (int, float))]

    price = meta.get("regularMarketPrice")
    if not isinstance(price, (int, float)) and closes:
        price = closes[-1]
    if not isinstance(price, (int, float)):
        raise ValueError("no price available")
    price = float(price)

    prev = meta.get("previousClose")
    if not isinstance(prev, (int, float)):
        # chartPreviousClose is the close before the 1-month window, not yesterday.
        # Use the previous trading day from the daily close series when possible.
        if len(closes) >= 2 and abs(closes[-1] - price) < 1e-6:
            prev = closes[-2]
        elif len(closes) >= 2:
            prev = closes[-2]
        else:
            prev = meta.get("chartPreviousClose")
    prev = float(prev) if isinstance(prev, (int, float)) else None

    change = (price - prev) if prev not in (None, 0) else None
    change_pct = (change / prev * 100.0) if change is not None and prev else None

    def num_or_none(value):
        return float(value) if isinstance(value, (int, float)) else None

    market_time = meta.get("regularMarketTime")
    market_iso = None
    if isinstance(market_time, (int, float)):
        market_iso = datetime.fromtimestamp(market_time, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    entry = {
        "symbol": spec["symbol"],
        "name": spec["name"],
        "currency": meta.get("currency") or spec["currency"],
        "price": round(price, 2),
        "previousClose": round(prev, 2) if prev is not None else None,
        "change": round(change, 2) if change is not None else None,
        "changePercent": round(change_pct, 2) if change_pct is not None else None,
        "dayLow": round(num_or_none(meta.get("regularMarketDayLow")), 2) if num_or_none(meta.get("regularMarketDayLow")) is not None else (round(min(closes[-1:]), 2) if closes else None),
        "dayHigh": round(num_or_none(meta.get("regularMarketDayHigh")), 2) if num_or_none(meta.get("regularMarketDayHigh")) is not None else (round(max(closes[-1:]), 2) if closes else None),
        "sparkline": resample(closes),
        "marketTime": market_iso,
    }
    return entry


def load_existing() -> dict[str, dict]:
    if not OUT.exists():
        return {}
    try:
        data = json.loads(OUT.read_text(encoding="utf-8"))
        items = data.get("stocks") if isinstance(data, dict) else data
        if isinstance(items, list):
            return {s["symbol"]: s for s in items if isinstance(s, dict) and s.get("symbol")}
    except Exception as exc:
        print(f"[warn] could not read existing stocks.json: {exc}", file=sys.stderr)
    return {}


def main() -> int:
    existing = load_existing()
    entries: list[dict] = []
    failures: list[str] = []
    updated = 0

    for spec in STOCKS:
        symbol = spec["symbol"]
        try:
            payload = fetch_chart(symbol)
            entry = parse_chart(payload, spec)
            entries.append(entry)
            updated += 1
            print(f"[ok] {symbol}: {entry['price']} ({entry['changePercent']}%)")
        except Exception as exc:
            failures.append(f"{symbol}: {exc}")
            print(f"[fail] {symbol}: {exc}", file=sys.stderr)
            preserved = existing.get(symbol)
            if preserved:
                entries.append(preserved)
                print(f"[keep] {symbol}: preserved previous entry")
            else:
                entries.append({
                    "symbol": symbol,
                    "name": spec["name"],
                    "currency": spec["currency"],
                    "price": None,
                    "previousClose": None,
                    "change": None,
                    "changePercent": None,
                    "dayLow": None,
                    "dayHigh": None,
                    "sparkline": [],
                    "marketTime": None,
                })
        time.sleep(0.35)

    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    data = {
        "updatedAt": now,
        "source": "Yahoo Finance",
        "stocks": entries,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUT} — updated {updated}/{len(STOCKS)} symbols, failures: {len(failures)}")
    if updated == 0:
        print("all symbols failed; stocks.json left with previous entries", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
