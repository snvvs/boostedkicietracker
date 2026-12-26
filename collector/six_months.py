"""One-time ranked history import. Keep raw matches only in runner memory."""
import calendar
import os
from collections import Counter, defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo
from track import ROOT, Riot, RiotError, QUEUES, read, write_json, resolve, public_id, pathpart, compact_match

ZONE = ZoneInfo("Europe/Warsaw")

def summarize(rows, known):
    counts = Counter(known)
    names = {}
    for day, hero, win, k, d, a, mates in rows:
        counts.update(mates.keys())
        names.update(mates)
    # No match IDs, exact times, opponent details or one-off allies.
    keep = {key: name for key, name in names.items() if counts[key] >= 2}
    totals = defaultdict(lambda: [0]*5)
    for day, hero, win, k, d, a, mates in rows:
        partners = tuple(sorted(set(mates) & keep.keys()))
        v = totals[day, hero, partners]
        for i, n in enumerate((int(win), int(not win), k, d, a)):
            v[i] += n
    return {"names": keep, "groups": [[day,hero,partners,*v] for (day,hero,partners),v in totals.items()]}

def main():
    api = Riot(os.environ["RIOT_API_KEY"])
    state = read(ROOT/"data/state.json")
    accounts = {a["id"]:a for a in read(ROOT/"accounts.json")}
    today = datetime.now(ZONE)
    year, month = today.year - int(today.month <= 6), (today.month-7)%12+1
    start = datetime(year,month,min(today.day,calendar.monthrange(year,month)[1]),tzinfo=ZONE)
    result = {"from":start.date().isoformat(),"players":{}}
    wanted = defaultdict(list)
    rows, known = defaultdict(list), defaultdict(list)
    for p in state["players"]:
        uid = resolve(api,accounts[p["id"]])["puuid"]
        assert public_id(uid) == p["key"]
        result["players"][p["id"]] = {"key":p["key"]}
        for q,(queue,_) in QUEUES.items():
            ident = (p["id"],q)
            slot = p["queues"][q]
            for mid in slot["matchIds"]:
                m = state["matches"][mid]
                me = next(x for x in m["participants"] if x["id"]==p["key"])
                if not m["remake"] and m["end"] >= start.timestamp()*1000:
                    known[ident].extend(x["id"] for x in m["participants"] if x["team"]==me["team"] and x["id"]!=p["key"])
            end = slot["snapshots"][0]["at"]//1000
            offset = 0
            while end > start.timestamp():
                batch = api.get("europe","/lol/match/v5/matches/by-puuid/"+pathpart(uid)+"/ids",
                    dict(queue=queue,startTime=int(start.timestamp()),endTime=end,start=offset,count=100))
                for mid in batch:
                    if mid not in slot["matchIds"]:
                        wanted[mid].append((ident,p["key"],queue))
                if len(batch)<100: break
                offset += len(batch)
    print("Unique matches to process:",len(wanted),flush=True)
    missing = Counter()
    for i,(mid,targets) in enumerate(wanted.items()):
        m = state["matches"].get(mid)
        if not m:
            raw = api.get("europe","/lol/match/v5/matches/"+pathpart(mid),optional=True)
            m = compact_match(raw) if raw else None
        for ident,key,queue in set(targets):
            if not m or m["queue"]!=queue:
                missing[ident]+=1
                continue
            if m["remake"]: continue
            me = next((x for x in m["participants"] if x["id"]==key),None)
            if not me:
                missing[ident]+=1
                continue
            mates = {x["id"]:x["name"] for x in m["participants"] if x["team"]==me["team"] and x["id"] not in (key,public_id(""))}
            day = datetime.fromtimestamp(m["end"]/1000,ZONE).date().isoformat()
            rows[ident].append((day,me["champion"],me["win"],me["kills"],me["deaths"],me["assists"],mates))
        if i%100==99: print("Processed",i+1,flush=True)
    for pid,player in result["players"].items():
        for q in QUEUES:
            ident = (pid,q)
            player[q] = summarize(rows[ident],known[ident])
            player[q]["missing"] = missing[ident]
            print(pid,q,len(rows[ident]),"unavailable",missing[ident])
    write_json(ROOT/"data/six-months.json",result)

if __name__=="__main__":
    main()
