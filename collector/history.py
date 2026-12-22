import os, json, time, subprocess, gzip, sys
from track import Riot, resolve, public_id, pathpart, RiotError, compact_match
from pathlib import Path
from datetime import datetime, timezone

api = Riot(os.environ['RIOT_API_KEY'])
state = json.loads(Path('data/state.json').read_text())
players = [p for p in state['players'] if p['id'] in ('k3','k5')]
assert len(players)==2
base = '/lol/match/v5/matches/'
def seal(name, data):
    subprocess.run(['openssl','cms','-encrypt','-binary','-aes256','-outform','DER',
                    '-out',name+'.cms','report.pem'],
                   input=gzip.compress(json.dumps(data).encode()),check=True)

if sys.argv[1]=='list':
    end=int(time.time())
    start=int(datetime(2024,12,22,tzinfo=timezone.utc).timestamp())
    lists=[]
    for p in players:
        uid=resolve(api,p)['puuid']
        assert public_id(uid)==p['key']
        ids=[]
        for offset in range(0,100000,100):
            batch=api.get('europe',base+'by-puuid/'+pathpart(uid)+'/ids',
                          dict(startTime=start,endTime=end,start=offset,count=100))
            ids.extend(batch)
            if len(batch)<100: break
        lists.append(list(dict.fromkeys(ids)))
    Path('ids.json').write_text(json.dumps(lists))
    seal('inventory',[start,end,lists])
else:
    lists=json.loads(Path('ids.json').read_text())
    ids=list(dict.fromkeys(x for pair in __import__('itertools').zip_longest(*lists) for x in pair if x))
    results=[[],[]]
    skipped=[]
    for n,mid in enumerate(ids):
        m=state['matches'].get(mid)
        if not m:
            try:
                raw=api.get('europe',base+pathpart(mid),optional=True)
                if not raw:
                    skipped.append(mid)
                    continue
                m=compact_match(raw)
            except (KeyError,TypeError,ValueError):
                skipped.append(mid)
                continue
            except RiotError as exc:
                if exc.status in (401,403,429): raise
                skipped.append(mid)
                continue
        for i,p in enumerate(players):
            me=next((x for x in m['participants'] if x['id']==p['key']),None)
            if not me: continue
            team=[[x['id'],x['name'],x['champion']] for x in m['participants']
                  if x['team']==me['team'] and x['id']!=me['id'] and x['id']!=public_id('')]
            results[i].append([mid,m['queue'],m['end'],m['duration'],m['remake'],me['win'],
                               me['champion'],me['kills'],me['deaths'],me['assists'],team])
        if n%100==0: seal('history',[results,skipped])
    seal('history',[results,skipped])
