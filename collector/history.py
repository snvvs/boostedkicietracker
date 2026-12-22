import os, json, time, itertools, sys
from track import Riot, resolve, public_id, pathpart, RiotError, compact_match
from pathlib import Path


api = Riot(os.environ['RIOT_API_KEY'])
state = json.loads(Path('data/state.json').read_text())
players = sorted((p for p in state['players'] if p['id'] in ('k3','k5')),key=lambda p:p['id'])
assert len(players)==2
base = '/lol/match/v5/matches/'
def save_local(name, data):
    Path(name+'.json').write_text(json.dumps(data))

if sys.argv[1]=='list':
    end=int(time.time())
    start=end-730*86400
    save_local("names",[p["riotId"] for p in players])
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
    save_local('inventory',[start,end,lists])
else:
    lists=json.loads(Path('ids.json').read_text())
    ids=list(dict.fromkeys(x for pair in itertools.zip_longest(*lists) for x in pair if x))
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
        if n%100==0: print('Pobieranie kolejnej partii meczów',flush=True)
    save_local('history',[results,skipped])

