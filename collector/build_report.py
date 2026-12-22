import os,base64,json,datetime,zoneinfo,pathlib
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
root=pathlib.Path(__file__).parent
zone=zoneinfo.ZoneInfo("Europe/Warsaw")
def date(t):return datetime.datetime.fromtimestamp(t/1000,zone).strftime("%Y-%m-%d %H:%M")
qs={400:'Normal Draft',420:'Solo/Duo',430:'Blind Pick',440:'Flex',450:'ARAM',480:'Swiftplay',490:'Quickplay',700:'Clash',720:'Clash ARAM',870:'Boty',880:'Boty',890:'Boty',900:'ARURF',1020:'One for All',1400:'Ultimate Spellbook',1700:'Arena',1710:'Arena',1900:'URF',2300:'Brawl',2400:'ARAM Mayhem'}
start,end,lists=json.load(open('inventory.json'))
results,skipped=json.load(open('history.json'))
out=[]
for name,ids,rows in zip(json.load(open('names.json')),lists,results):
 rows.sort(key=lambda r:r[2]-r[3]*1000)
 assert len(set(r[0] for r in rows))==len(rows)
 users={}
 games=[]
 for j,(mid,q,t,d,r,w,c,k,de,a,team) in enumerate(rows):
  assert mid in ids
  # Arena teamId does not uniquely identify a pair.
  if q in (1700,1710) or len(team)>4:team=[]
  mates=[]
  for key,tag,champ in team:
   if not key:continue
   u=users.setdefault(key,dict(i=len(users),names=[],solo=0))
   if tag not in u['names']:u['names'].append(tag)
   u['name']=tag
   if q==420:u['solo']+=1
   mates.append([u['i'],champ,tag])
  games.append(dict(i=j,id=mid,q=qs.get(q,'Tryb '+str(q)),t=t-d*1000,end=t,date=date(t-d*1000),d=d,w='R' if r else 'W' if w else 'L',c=c,kda=f'{k}/{de}/{a}',team=mates))
 out.append(dict(name=name,total=len(ids),games=games,users=list(users.values())))
key=AESGCM.generate_key(256)
iv=os.urandom(12)
pub=serialization.load_pem_public_key((root/'report.pub').read_bytes())
wrapped=pub.encrypt(key,padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None))
def encode(b):return base64.b64encode(b).decode()
raw=json.dumps(dict(players=out,start=date(start*1000),end=date(end*1000)),ensure_ascii=False,separators=(',',':')).encode()
cipher=AESGCM(key).encrypt(iv,raw,None)
html=(root/'report.html').read_text().replace('WRAPPED_KEY',encode(wrapped)).replace('SEALED_DATA',encode(iv+cipher))
pathlib.Path('Duo.html').write_text(html)
