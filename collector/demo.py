"""Generate clearly synthetic UI sample data; never used by live collector."""
import random
from track import ROOT, read, new_state, export_site, score, now, TIERS, DIVS

rng = random.Random(72)
accounts = read(ROOT/"accounts.json")
state = new_state(accounts)
state["demo"] = True
state["updated"] = now()
names = ["Syndra","Naafiri","Ahri","Jinx","Thresh","LeeSin","Ryze","Nami","Ezreal","Viego","Lux","Gwen","Jhin","Kaisa","Yasuo","Lulu"]
tiers = ["DIAMOND","EMERALD","EMERALD","PLATINUM","DIAMOND","GOLD"]
rank_lp = [65,82,18,76,23,89]
days = 86400000
for i,p in enumerate(state["players"]):
    p["key"] = p["id"]
    for q in ["solo","flex"]:
        tier = tiers[i] if q=="solo" else ["EMERALD","PLATINUM","GOLD"][i%3]
        rank = {"tier":tier,"division": ["II","I","III","IV","IV","I"][i], "lp":rank_lp[i], "wins":rng.randint(23,78),"losses":rng.randint(19,60)}
        rank["score"]=score(rank)
        offsets=[-115,-80,-96,-52,-68,-18,0] if i in (0,1,4) else [30,60,35,10,28,12,0] if i==3 else [-50,-65,-29,-42,-14,-30,0]
        snaps=[]
        for d,off in enumerate(offsets):
            r=rank.copy()
            s=rank["score"]+off
            t=min(s//400,7)
            r.update({"score":s,"tier": TIERS[t],"division": DIVS[(s%400)//100] if t<7 else "I","lp":s%100 if t<7 else s-2800})
            snaps.append({"at":state["updated"]-(6-d)*days,"rank":r})
        p["queues"][q]={"rank":rank,"snapshots":snaps,"matchIds":[],"lpChanges":{},"synced":True,"lastChecked":state["updated"]}
for q,queue in [("solo",420),("flex",440)]:
    for m in range(54):
        group = [m%6]
        if m%3!=0: group.append((m%6+1)%6)
        if q=="flex" and m%4==0: group.append((m%6+2)%6)
        end=state["updated"]-(m*3+1)*3600000
        win=rng.random()>.43
        mid=f"DEMO_{queue}_{m}"
        roster=[]
        for j in range(10):
            team=100 if j<5 else 200
            if j<len(group):
                p=state["players"][group[j]]
                key,name=p["key"],p["riotId"]
            else:
                key,name=f"demo-guest-{(m+j)%21}",f"DemoPlayer{(m+j)%21}#TEST"
            roster.append({"id":key,"name":name,"team":team,"champion":names[(m+j*3)%len(names)],
                           "kills":rng.randint(1,13),"deaths":rng.randint(1,10),"assists":rng.randint(2,17),
                           "cs":rng.randint(80,270),"gold":rng.randint(7500,18000),"damage":rng.randint(8000,40000),
                           "win":win if team==100 else not win,"items":[6655,3020,3089,3157,0,0,3340],
                           "role":["TOP","JUNGLE","MIDDLE","BOTTOM","UTILITY"][j%5],"spells":[4,14]})
        state["matches"][mid]={"id":mid,"queue":queue,"end":end,"duration":rng.randint(1500,2300),"patch":"demo","remake":False,"participants":roster}
        for idx in group:
            player=state["players"][idx]
            qs=player["queues"][q]
            qs["matchIds"].append(mid)
            qs["lpChanges"][mid]=rng.randint(22,29) if win else -rng.randint(18,25)
export_site(state,ROOT/"site/data.js")
