"""EUNE ranked collector. Python 3.11+, standard library only."""
import argparse
import hashlib
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
QUEUES = {"solo": (420, "RANKED_SOLO_5x5"), "flex": (440, "RANKED_FLEX_SR")}
TIERS = "IRON BRONZE SILVER GOLD PLATINUM EMERALD DIAMOND MASTER GRANDMASTER CHALLENGER".split()
DIVS = ["IV", "III", "II", "I"]
BASE = "https://{}.api.riotgames.com"

def now():
    return int(time.time() * 1000)

def iso(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat()

def read(path, default=None):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))

def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temp.replace(path)

def public_id(puuid):
    return hashlib.sha256(puuid.encode()).hexdigest()[:24]

def score(rank):
    if not rank or rank.get("tier") not in TIERS:
        return None
    tier = TIERS.index(rank["tier"])
    div = DIVS.index(rank["division"]) if tier < 7 else 0
    return min(tier, 7) * 400 + div * 100 + rank["lp"]

def rank_data(entry):
    if not entry:
        return None
    rank = {"tier": entry["tier"], "division": entry.get("rank", "I"),
            "lp": entry.get("leaguePoints", 0), "wins": entry.get("wins", 0),
            "losses": entry.get("losses", 0)}
    rank["score"] = score(rank)
    return rank

class RiotError(RuntimeError):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status

class Riot:
    def __init__(self, key):
        self.key = key
        self.requests = defaultdict(deque)

    def get(self, region, path, query=None, optional=False):
        url = BASE.format(region) + path
        if query:
            url += "?" + urllib.parse.urlencode(query)
        history = self.requests[region]
        for attempt in range(5):
            while history and time.monotonic() - history[0] >= 120:
                history.popleft()
            if len(history) >= 90:
                time.sleep(max(0, 120.2 - (time.monotonic() - history[0])))
                while history and time.monotonic() - history[0] >= 120:
                    history.popleft()
            time.sleep(.12)
            history.append(time.monotonic())
            try:
                req = urllib.request.Request(url, headers={"X-Riot-Token": self.key, "User-Agent":"BoostedKicieTracker/1.0"})
                with urllib.request.urlopen(req, timeout=25) as res:
                    return json.load(res)
            except urllib.error.HTTPError as error:
                if error.code == 404 and optional:
                    return None
                if error.code == 429:
                    time.sleep(min(120, max(1, int(error.headers.get("Retry-After", "10")))) + 1)
                    continue
                if error.code in (500, 502, 503, 504) and attempt < 4:
                    time.sleep(2**attempt)
                    continue
                raise RiotError(error.code, f"Riot API HTTP {error.code} ({region})") from None
            except (urllib.error.URLError, TimeoutError) as error:
                if attempt == 4:
                    raise RiotError(0, f"Problem połączenia z Riot ({region})") from None
                time.sleep(2**attempt)
        raise RiotError(429, f"Przekroczony limit prób API ({region})")

def pathpart(value):
    return urllib.parse.quote(value, safe="")

def resolve(api, account):
    name, tag = account["riotId"].rsplit("#", 1)
    return api.get("europe", f"/riot/account/v1/accounts/by-riot-id/{pathpart(name)}/{pathpart(tag)}")

def compact_match(data):
    info = data["info"]
    end = info.get("gameEndTimestamp") or (info["gameStartTimestamp"] + info.get("gameDuration", 0) * 1000)
    duration = info.get("gameDuration", 0)
    if duration > 100000:  # pre-11.20 data used milliseconds
        duration //= 1000
    parts = []
    for p in info.get("participants", []):
        name = p.get("riotIdGameName") or p.get("summonerName") or "Unknown"
        tag = p.get("riotIdTagline")
        parts.append({"id": public_id(p["puuid"]), "name": name + ("#" + tag if tag else ""),
                      "team": p["teamId"], "champion": p.get("championName", ""),
                      "kills":p.get("kills",0), "deaths":p.get("deaths",0), "assists":p.get("assists",0),
                      "cs":p.get("totalMinionsKilled",0)+p.get("neutralMinionsKilled",0),
                      "gold":p.get("goldEarned",0), "damage":p.get("totalDamageDealtToChampions",0),
                      "win":bool(p.get("win")), "items":[p.get(f"item{i}",0) for i in range(7)],
                      "role":p.get("teamPosition") or p.get("individualPosition") or "",
                      "spells":[p.get("summoner1Id",0),p.get("summoner2Id",0)]})
    version = info.get("gameVersion", "").split(".")
    return {"id":data["metadata"]["matchId"],"queue":info.get("queueId"),"end":end,
            "duration":duration,"patch":".".join(version[:2]),"remake":bool(duration < 300 or any(p.get("gameEndedInEarlySurrender") for p in info.get("participants",[]))),"participants":parts}

def player_part(match, player):
    return next((p for p in match["participants"] if p["id"] == player["key"]), None)

def get_match_ids(api, puuid, queue, known, started):
    # First sync: latest 10 per queue. Later: all new pages until a known ID,
    # with a bounded 500-match catch-up and explicit truncation warning.
    all_ids = []
    page_size = 100 if started else 10
    for start in range(0, 500 if started else 10, page_size):
        batch = api.get("europe", f"/lol/match/v5/matches/by-puuid/{pathpart(puuid)}/ids",
                        {"queue":queue,"start":start,"count":page_size})
        for mid in batch:
            if mid in known:
                return all_ids
            all_ids.append(mid)
        if len(batch) < page_size:
            return all_ids
    return all_ids

def attribute_lp(prev, current, new_matches, player, sampled_at, previous_time):
    """Only mark per-game LP if the counters and one observed finished game agree."""
    if not prev or not current or len(new_matches) != 1:
        return None
    match = new_matches[0]
    part = player_part(match, player)
    if not part or match["remake"] or not (previous_time < match["end"] <= sampled_at):
        return None
    dw = current["wins"] - prev["wins"]
    dl = current["losses"] - prev["losses"]
    if (dw, dl) != ((1, 0) if part["win"] else (0, 1)):
        return None
    return current["score"] - prev["score"]

def new_state(accounts):
    return {"schema":1,"demo":False,"updated":None,"players":[
        {"id":a["id"],"riotId":a["riotId"],"key":None,"platform":a["platform"],"queues":{},"error":None}
        for a in accounts],"matches":{}}

def live_status(api, platform, puuid):
    try:
        game = api.get(platform, "/lol/spectator/v5/active-games/by-summoner/" + pathpart(puuid), optional=True)
    except RiotError as exc:
        print(f"Spectator unavailable: HTTP {exc.status}", flush=True)
        return None
    if game is None:
        return {"checked": now(), "active": False}
    if not isinstance(game, dict) or not game.get("gameId"):
        return None
    return {"checked": now(), "active": True, "queue": game.get("gameQueueConfigId")}

def collect(api, state, accounts):
    by_id = {p["id"]:p for p in state["players"]}
    for account in accounts:
        if account["id"] not in by_id:
            by_id[account["id"]] = new_state([account])["players"][0]
    state["players"] = [by_id[a["id"]] for a in accounts]
    for account, p in zip(accounts,state["players"]):
        p["live"] = None
        try:
            riot_account = resolve(api, account)
            puuid = riot_account["puuid"]
            key = public_id(puuid)
            if p["key"] and p["key"] != key:
                raise ValueError("Riot ID wskazuje inne konto; zmień id w accounts.json, aby nie mieszać historii.")
            p["key"] = key
            p["riotId"] = riot_account["gameName"]+"#"+riot_account["tagLine"]
            p["error"] = None
            # Match archive first, then rank. If a match finishes between these
            # calls, rank counters won't agree and no individual delta is guessed.
            pending = {}
            for q, (queue_id, league_type) in QUEUES.items():
                qstate = p["queues"].setdefault(q, {"rank":None,"snapshots":[],"matchIds":[],"lpChanges":{},"synced":False})
                mids = get_match_ids(api, puuid, queue_id, set(qstate["matchIds"]), qstate["synced"])
                fresh = []
                for mid in mids:
                    if mid not in state["matches"]:
                        raw = api.get("europe", f"/lol/match/v5/matches/{pathpart(mid)}")
                        state["matches"][mid] = compact_match(raw)
                    m = state["matches"][mid]
                    if m["queue"] == queue_id and player_part(m, p):
                        fresh.append(m)
                pending[q] = fresh
            ranks = api.get(account["platform"],f"/lol/league/v4/entries/by-puuid/{pathpart(puuid)}")
            at = now()
            for q, (queue_id, league_type) in QUEUES.items():
                qs = p["queues"][q]
                rank = rank_data(next((x for x in ranks if x["queueType"] == league_type),None))
                old = qs["rank"]
                fresh = pending[q]
                previous_time = qs.get("lastChecked",0)
                changes = qs["lpChanges"]
                if qs["synced"]:
                    delta = attribute_lp(old, rank, fresh, p, at, previous_time)
                    if delta is not None:
                        changes[fresh[0]["id"]] = delta
                # A snapshot on changed rank/counters only; periodic no-change
                # samples are unnecessary, lastChecked records current freshness.
                if not qs["snapshots"] or old != rank:
                    qs["snapshots"].append({"at":at,"rank":rank})
                qs["rank"] = rank
                qs["matchIds"] = sorted(set(qs["matchIds"]) | {m["id"] for m in fresh},
                                       key=lambda mid: state["matches"][mid]["end"],reverse=True)
                qs["synced"] = True
                qs["lastChecked"] = at
            p["live"] = live_status(api, account["platform"], puuid)
            print(f"OK: {p['riotId']}", flush=True)
        except (RiotError, ValueError, KeyError) as error:
            p["error"] = str(error) if isinstance(error,(RiotError,ValueError)) else "Nieoczekiwany format odpowiedzi Riot API"
            print(f"ERROR: {account['riotId']}: {p['error']}",flush=True)
            if isinstance(error,RiotError) and error.status in (401,403):
                # Stop the run on globally invalid/expired credentials.
                raise
    print("Spectator checks:", sum(p.get("live") is not None for p in state["players"]), flush=True)
    state["updated"] = now()
    return state

def export_site(state, target):
    # A JS file allows opening the dashboard straight from Finder / Explorer.
    # No secret or original PUUID is ever written to disk.
    data = json.dumps(state,ensure_ascii=False,separators=(",",":")).replace("</","<\\/")
    target.write_text("window.TRACKER_DATA = "+data+";\n",encoding="utf-8")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--export-only",action="store_true")
    parser.add_argument("--state",type=Path,default=ROOT/"data/state.json")
    parser.add_argument("--output",type=Path,default=ROOT/"site/data.js")
    args = parser.parse_args()
    accounts = read(ROOT/"accounts.json")
    state = read(args.state,new_state(accounts))
    if state.get("demo"):
        raise SystemExit("Demo is never accepted as live state")
    if not args.export_only:
        key = os.environ.get("RIOT_API_KEY")
        if not key:
            raise SystemExit("Missing RIOT_API_KEY. Add a GitHub Actions secret.")
        state = collect(Riot(key),state,accounts)
        if all(p.get("error") for p in state["players"]):
            raise SystemExit("Riot API: brak danych dla wszystkich kont. Sprawdź błędy powyżej.")
        write_json(args.state,state)
    export_site(state,args.output)

if __name__ == "__main__":
    main()
