'use strict';
const bios={
 k1:'pregnant kicia', // strzygyatt
 k2:'farming simulator final boss', // douchebagbby
 k3:'best (boosted) kassadin eune', // milfica
 k4:'"dojrzala pani psycholog" 🤓', // KochamDisaMasno
 k5:'best (boosted) kassadin eune', // sedation
 k6:'savrzyca enjoyer' // YokyChrzan
};
const data=window.TRACKER_DATA || {players:[],matches:{},updated:null,demo:false};
let players=data.players||[], matches=data.matches||{};
const colors=['#c7a2ff','#64d8cb','#e6bb79','#f88da0','#80a9ff','#a2d87d'];
const ranks={IRON:'#b7a89d',BRONZE:'#ce9671',SILVER:'#adc6d0',GOLD:'#f0c478',PLATINUM:'#77c9d2',EMERALD:'#5bd6a3',DIAMOND:'#91aafa',MASTER:'#d398f4',GRANDMASTER:'#f38b9b',CHALLENGER:'#e8d1a2'};
const ui={queue:'solo',range:'6m',tab:'ranking',duoPlayer:null,player:null,page:0,expanded:new Set()};
let assetVersion='16.24.1';
const e=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const $=s=>document.querySelector(s);
const short=p=>p?.riotId?.split('#')[0]||'—';
const tag=p=>p?.riotId?.split('#').slice(1).join('#')||'';
const qs=p=>p.queues?.[ui.queue]||{rank:null,snapshots:[],matchIds:[],lpChanges:{}};
const part=(m,p)=>m?.participants?.find(x=>x.id===p.key);
const tracked=id=>players.find(p=>p.key===id);
const playerIndex=p=>Math.max(0,players.findIndex(x=>x.id===p.id));
const refTime=()=>data.demo?(data.updated||Date.now()):Date.now();
const warsawHour=new Intl.DateTimeFormat('pl-PL',{timeZone:'Europe/Warsaw',hour:'numeric',hourCycle:'h23'});
const warsawDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Warsaw',year:'numeric',month:'2-digit',day:'2-digit'});
function sixMonthsAgo(now){
 const [year,month,day]=warsawDate.format(now).split('-').map(Number);
 const last=new Date(Date.UTC(year,month-6,0));
 last.setUTCDate(Math.min(day,last.getUTCDate()));
 return last.toISOString().slice(0,10);
}
function startTime(){
 if(ui.range!=='6m')return refTime()-Number(ui.range)*86400000;
 const day=sixMonthsAgo(refTime()),utc=Date.parse(day+'T00:00:00Z');
 const hour=Number(warsawHour.format(utc));
 return utc-hour*3600000;
}
function summary(p){
 const snap=data.archive?.players?.[p.id];
 return snap?.key===p.key?snap?.[ui.queue]:null;
}
function groups(p,filtered=true){
 const archive=summary(p);
 if(!archive)return [];
 if(filtered&&ui.range==='1')return [];
 const from=filtered&&ui.range!=='6m'?warsawDate.format(startTime()):sixMonthsAgo(refTime());
 return archive.groups.filter(g=>g[0]>=from);
}
const fmtDate=ms=>ms?new Intl.DateTimeFormat('pl-PL',{dateStyle:'short',timeStyle:'short'}).format(ms):'—';
const duration=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const signed=n=>n===null||n===undefined?'—':(n>0?'+':'')+n+' LP';
const deltaClass=n=>n===null||n===undefined?'muted':n>0?'positive':n<0?'negative':'';
const rate=(w,l)=>w+l?Math.round(100*w/(w+l)):null;
const num=n=>n==null?'—':new Intl.NumberFormat('pl-PL').format(n);
const initials=name=>name.slice(0,2).toUpperCase();
const avatar=(p,large=false)=>'<span class="avatar '+(large?'large':'')+'" style="--pc:'+colors[playerIndex(p)]+'">'+e(initials(short(p)))+(/^k[1-6]$/.test(p.id)?'<img data-asset src="avatars/'+p.id+'.webp" alt="">':'')+'</span>';
function rankName(r){return r?r.tier[0]+r.tier.slice(1).toLowerCase()+(r.tier==='MASTER'||r.tier==='GRANDMASTER'||r.tier==='CHALLENGER'?'':' '+r.division):'Unranked'}
function rankHtml(r){
 const tier=r?.tier?.toLowerCase();
 const icon=tier?'<img class="crest" data-asset data-fallback="https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-emblem/emblem-'+e(tier)+'.png" src="ranks/'+e(tier)+'.png" alt="">':'';
 return '<div class="rank-cell">'+icon+'<div><strong>'+e(rankName(r))+'</strong><small>'+(r?e(r.lp)+' LP':'Brak rangi')+'</small></div></div>';
}
function img(path,alt){return assetVersion?'<img loading="lazy" src="https://ddragon.leagueoflegends.com/cdn/'+encodeURIComponent(assetVersion)+'/img/'+path+'" alt="'+e(alt)+'" data-asset>':''}
function champ(name){return '<span class="champ" title="'+e(name)+'">'+e(initials(name||'?'))+img('champion/'+encodeURIComponent(name)+'.png',name)+'</span>'}
function itemsHtml(items){return '<div class="items">'+(items||[]).slice(0,6).map(id=>'<span class="item" title="'+(id?'Item '+e(id):'Pusty slot')+'">'+(id?'•':'–')+(id?img('item/'+Number(id)+'.png','Item '+id):'')+'</span>').join('')+'</div>'}
function archived(p,filtered=true){const since=filtered?startTime():Date.parse(sixMonthsAgo(refTime())+'T00:00:00Z')-7200000;return (qs(p).matchIds||[]).map(id=>matches[id]).filter(m=>m&&part(m,p)&&m.end>=since);}
function stats(p){let w=0,l=0,k=0,d=0,a=0;
 for(const [,,,wins,losses,kills,deaths,assists] of groups(p)){w+=wins;l+=losses;k+=kills;d+=deaths;a+=assists}
 const games=archived(p);for(const m of games){const x=part(m,p);if(m.remake)continue;x.win?w++:l++;k+=x.kills;d+=x.deaths;a+=x.assists}return {w,l,g:w+l,k,d,a,wr:rate(w,l),all:games}}
function validSnaps(p){
 const raw=qs(p).snapshots||[];let start=0;
 for(let i=1;i<raw.length;i++){
  const prev=raw[i-1].rank,next=raw[i].rank;
  if(!prev||!next||next.wins<prev.wins||next.losses<prev.losses)start=i;
 }
 return raw.slice(start).filter(s=>s.rank?.score!=null);
}
function series(p){
 const s=validSnaps(p);if(!s.length)return [];
 const from=startTime();if(!from)return s;
 let baseline=s[0], found=false;
 for(const x of s){if(x.at<=from){baseline=x;found=true}else break}
 const output=s.filter(x=>x.at>Math.max(from,baseline.at));
 return [{...baseline,at:found?from:baseline.at},...output];
}
function gain(p){const s=series(p);const r=qs(p).rank;return s.length&&r?s[s.length-1].rank.score-s[0].rank.score:null}
function matchRows(filterPlayer=ui.player,filtered=true){
 return players.filter(p=>filterPlayer==='all'||p.id===filterPlayer).flatMap(p=>archived(p,filtered).map(m=>({m,p,x:part(m,p),lp:qs(p).lpChanges?.[m.id]??null}))).sort((a,b)=>b.m.end-a.m.end);
}
function allies(m,p){const x=part(m,p);return x?m.participants.filter(y=>y.team===x.team&&y.id!==p.key):[]}
function partnerStats(p,filtered=true){
 const out=new Map(),names=summary(p)?.names||{};
 for(const [,,ids,w,l] of groups(p,filtered)){
  for(const id of ids){
   const a=out.get(id)||{id,name:names[id],tracked:tracked(id),g:0,w:0,l:0,lp:0,known:0};
   a.g+=w+l;a.w+=w;a.l+=l;out.set(id,a);
  }
 }
 for(const m of archived(p,filtered)){if(m.remake)continue;const x=part(m,p);
  for(const a of allies(m,p)){let v=out.get(a.id);if(v&&!v.recent){v.name=a.name;v.recent=true}if(!v){v={recent:true,id:a.id,name:a.name,tracked:tracked(a.id),w:0,l:0,g:0,lp:0,known:0};out.set(a.id,v)}
   x.win?v.w++:v.l++;v.g++;const lp=qs(p).lpChanges?.[m.id];if(lp!=null){v.lp+=lp;v.known++}
  }
 }
 return [...out.values()].sort((a,b)=>b.g-a.g||b.w-a.w);
}
function candidates(m,p){
 const recurrent=new Map(partnerStats(p,false).map(x=>[x.id,x.g]));
 return allies(m,p).filter(x=>tracked(x.id)||(recurrent.get(x.id)||0)>=2);
}
function empty(text){return '<div class="empty">'+e(text)+'</div>'}
function bar(wr){return '<div class="bar"><i style="width:'+(wr??0)+'%"></i></div>'}
function liveBadge(p){
 const l=p.live;
 if(!l?.active||Date.now()-l.checked>600000)return '';
 const queue=({420:'Solo/Duo',440:'Flex',450:'ARAM'})[l.queue]||'W grze';
 return '<b class="live" data-until="'+(l.checked+600000)+'" title="'+queue+' · sprawdzono '+fmtDate(l.checked)+'">LIVE</b>';
}
function form(p){
 const games=archived(p,false).filter(m=>!m.remake).map(m=>part(m,p).win);
 let n=0;
 while(n<games.length&&games[n]===games[0])n++;
 const tiles=Array.from({length:5},(_,i)=>games[4-i]).map(w=>w===undefined?'<i></i>':'<i class="'+(w?'won':'lost')+'" title="'+(w?'Wygrana':'Porażka')+'">'+(w?'W':'L')+'</i>').join('');
 return '<div class="form" title="Ostatnie gry w kolejce, najnowsza po prawej">'+tiles+'<b class="'+(!n?'muted':games[0]?'positive':'negative')+'">'+(n?n+(games[0]?'W':'L'):'—')+'</b></div>';
}
function awards(){
 const list=players.map(p=>({p,g:gain(p),n:stats(p).g}));
 const up=list.filter(x=>x.g>0).sort((a,b)=>b.g-a.g)[0];
 const down=list.filter(x=>x.g<0).sort((a,b)=>a.g-b.g)[0];
 const active=list.filter(x=>x.n).sort((a,b)=>b.n-a.n)[0];
 const card=(title,x,path,games=false)=>'<button class="award" '+(x?'data-player="'+e(x.p.id)+'"':'disabled')+'>'+
 '<span class="award-label"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'+title+'</span>'+
 (x?'<span class="winner">'+avatar(x.p)+'<strong>'+e(short(x.p))+'</strong><b>'+(games?x.n+(x.n===1?' gra':x.n%10>=2&&x.n%10<=4&&!(x.n%100>=12&&x.n%100<=14)?' gry':' gier'):signed(x.g))+'</b></span>':'<span class="winner muted">'+(games?'Brak gier':title.includes('spadek')?'Nikt nie stracił LP':'Brak wzrostu LP')+'</span>')+'</button>';
 return card('Największy climb',up,'M3 18L10 11L14 15L22 6M15 6H22V13')+card('Największy spadek',down,'M3 6L10 13L14 9L22 18M15 18H22V11')+card('Największy no-life',active,'M8 3H16M12 3V6M20 14A8 8 0 1 1 4 14A8 8 0 1 1 20 14M12 14L15 10',true);
}
function graph(p){
 const points=series(p);
 if(points.length<2)return '<p class="muted">Wykres pojawi się po kolejnym pomiarze LP.</p>';
 const base=points[0].rank.score, values=points.map(x=>x.rank.score-base);
 const low=Math.min(...values), high=Math.max(...values), t=points[0].at;
 const end=Math.max(t+1,qs(p).lastChecked||points.at(-1).at);
 const x=v=>8+324*(v-t)/(end-t), y=v=>high===low?50:88-76*(v-low)/(high-low);
 const path=points.map((a,i)=>(i?'H'+x(a.at)+'V':'M8 ')+y(values[i])).join('')+'H332';
 return '<svg class="graph" viewBox="0 0 340 106" role="img" aria-label="Zmiana LP od '+fmtDate(t)+', od '+low+' do '+high+' LP"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".35"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="'+path+'V104H8Z" fill="url(#fade)"/><path d="'+path+'" stroke="currentColor" stroke-width="2" fill="none"/>'+
 points.map((a,i)=>'<circle cx="'+x(a.at)+'" cy="'+y(values[i])+'" r="3" fill="currentColor"><title>'+fmtDate(a.at)+' · '+e(rankName(a.rank))+' '+a.rank.lp+' LP · '+signed(values[i])+'</title></circle>').join('')+'</svg><div class="axis"><span>'+fmtDate(t).split(',')[0]+'</span><span>'+signed(low)+' do '+signed(high)+'</span></div>';
}
function profile(p){
 const pool=new Map();
 for(const m of archived(p)){
  if(m.remake)continue;
  const a=part(m,p),c=pool.get(a.champion)||{name:a.champion,g:0,w:0,k:0,d:0};
  c.g++;c.w+=Number(a.win);c.k+=a.kills+a.assists;c.d+=a.deaths;pool.set(c.name,c);
 }
 for(const [,name,,w,l,k,d,a] of groups(p)){
  const c=pool.get(name)||{name,g:0,w:0,k:0,d:0};
  c.g+=w+l;c.w+=w;c.k+=k+a;c.d+=d;pool.set(name,c);
 }
 const top=[...pool.values()].sort((a,b)=>b.g-a.g).slice(0,3);
 const duo=partnerStats(p).filter(x=>x.g>=2).slice(0,3);
 const line=(x,icon,info)=>'<div class="statline">'+icon+'<div><strong title="'+e(x.name)+'">'+e(x.name)+'</strong><small>'+info+'</small></div><b>'+Math.round(100*x.w/x.g)+'%</b></div>';
 const pic=top.length?'<img data-asset alt="" src="https://ddragon.leagueoflegends.com/cdn/img/champion/splash/'+encodeURIComponent(top[0].name)+'_0.jpg">':'';
 return '<div class="hero">'+pic+avatar(p,true)+'<div><strong>'+e(p.riotId)+liveBadge(p)+'</strong>'+(bios[p.id]?'<p class="player-bio">'+e(bios[p.id])+'</p>':'')+rankHtml(qs(p).rank)+'</div></div>'+
 '<div class="insights"><section><h3>Zmiana LP <span class="'+deltaClass(gain(p))+'">'+signed(gain(p))+'</span></h3>'+graph(p)+'</section>'+
 '<section><h3>Top postacie</h3>'+(top.map(c=>line(c,champ(c.name),c.w+'W · '+(c.g-c.w)+'L · '+(c.k/Math.max(1,c.d)).toFixed(2)+' KDA')).join('')||'<small>Brak gier w tym okresie.</small>')+'</section>'+
 '<section><h3>'+(ui.queue==='solo'?'Potencjalne duo':'Współgracze')+'</h3>'+(duo.map(a=>line(a,a.tracked?avatar(a.tracked):'<span class="initial">'+e(initials(a.name))+'</span>',a.w+'W · '+a.l+'L')).join('')||'<small>Brak powtarzających się współgraczy.</small>')+'</section></div>';
}
const picks=new Map();
let memoryOnly=false;
function selections(p){
 const key='boosted-kicie:duo:'+p.key+':'+ui.queue;
 if(!picks.has(key)){
  let ids=[];
  try{const saved=JSON.parse(localStorage.getItem(key));if(Array.isArray(saved))ids=saved}
  catch{memoryOnly=true}
  picks.set(key,new Set(ids));
 }
 return picks.get(key);
}
function compare(p,chosen){
 const sides=[{w:0,l:0},{w:0,l:0}];
 function add(ids,w,l){
  const side=sides[Number(ids.some(id=>chosen.has(id)))];
  side.w+=w;side.l+=l;
 }
 for(const [, ,ids,w,l] of groups(p))add(ids,w,l);
 for(const m of archived(p)){
  if(m.remake)continue;
  const won=part(m,p).win;
  add(allies(m,p).map(x=>x.id),Number(won),Number(!won));
 }
 return sides;
}
function duoView(){
 const p=players.find(x=>x.id===ui.duoPlayer)||players[0];
 if(!p)return empty('Brak kont.');
 const chosen=selections(p);
 const names=partnerStats(p,false).filter(x=>x.g>=2);
 const current=new Map(partnerStats(p).map(x=>[x.id,x]));
 const [without,withTeam]=compare(p,chosen);
 const card=(title,s)=>{
  const value=rate(s.w,s.l);
  return '<div class="compare"><span>'+title+'</span><strong>'+(value===null?'—':value+'%')+'</strong><small>'+s.w+'W · '+s.l+'L</small>'+(value===null?'':bar(value))+'</div>';
 };
 const buttons=players.map(x=>'<button data-duo="'+e(x.id)+'" aria-pressed="'+(x===p)+'">'+avatar(x)+'<span>'+e(short(x))+'</span></button>').join('');
 const rows=names.map(a=>{
  const v=current.get(a.id)||{w:0,l:0,g:0},wr=rate(v.w,v.l);
  return '<label class="mate"><input type="checkbox" data-pick="'+e(a.id)+'" '+(chosen.has(a.id)?'checked':'')+'><span>'+e(a.name)+'</span><small>'+v.w+'W · '+v.l+'L</small><b>'+(wr==null?'—':wr+'%')+'</b></label>';
 }).join('');
 const a=rate(withTeam.w,withTeam.l),b=rate(without.w,without.l);
 const diff=a===null||b===null?'':(' · Różnica '+(a>b?'+':'')+(a-b)+' p.p.');
 return '<section class="duo-page"><div class="roster">'+buttons+'</div><h2>'+e(short(p))+' · '+(ui.queue==='solo'?'Solo/Duo':'Flex')+'</h2>'+
 '<p>'+(!chosen.size?'Zaznacz poniżej, kogo liczysz jako „boostera”.':'Wybrano '+chosen.size+diff)+'</p>'+
 '<div class="comparison">'+card('Z boosterami',withTeam)+card('Bez boosterów',without)+'</div>'+
 '<div class="pick-head"><h3>Współgracze</h3><button data-reset="1">Wyczyść wybór</button></div>'+
 '<p>Minimum 2 wspólne gry w tej kolejce w ciągu pół roku. Bilans dotyczy wybranego okresu. Wspólny skład nie potwierdza duo ani boostingu.</p>'+
 (names.length?'<input type="search" id="find-mate" aria-label="Szukaj nicku" placeholder="Szukaj nicku…" maxlength="60"><div class="mates">'+rows+'</div>':empty('Brak powtarzających się współgraczy.'))+
 '<p>'+(memoryOnly?'Wybór jest dostępny tylko do przeładowania strony.':'Wybór zapisujesz na tym urządzeniu osobno dla każdego gracza i kolejki.')+' Wystarczy jedna zaznaczona osoba w drużynie. Każdy mecz liczymy raz, pomijamy remake’i.</p></section>';
}
function changePick(id){
 const p=players.find(x=>x.id===ui.duoPlayer)||players[0],set=selections(p);
 if(!id)set.clear();else if(set.has(id))set.delete(id);else set.add(id);
 try{localStorage.setItem('boosted-kicie:duo:'+p.key+':'+ui.queue,JSON.stringify([...set]))}catch{memoryOnly=true}
 const search=$('#find-mate')?.value||'',scroll=$('.mates')?.scrollTop||0;
 render();
 if($('#find-mate')){
  $('#find-mate').value=search;filterMates(search);$('.mates').scrollTop=scroll;
  if(id)document.querySelector('[data-pick="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
 }
}
function filterMates(query){
 document.querySelectorAll('.mate').forEach(el=>{el.hidden=!el.querySelector('span').textContent.toLowerCase().includes(query.trim().toLowerCase())});
}
function overview(){
 const ordered=[...players].sort((a,b)=>(qs(b).rank?.score??-Infinity)-(qs(a).rank?.score??-Infinity)||Object.keys(ranks).indexOf(qs(b).rank?.tier)-Object.keys(ranks).indexOf(qs(a).rank?.tier));
 const rows=ordered.map((p,i)=>{
  const st=stats(p),g=gain(p);
  return '<tr data-player="'+e(p.id)+'"><td class="num">'+'<span>'+(i+1)+'</span></td>'+
   '<td><button class="player-cell" aria-haspopup="dialog" aria-label="Historia meczów – '+e(p.riotId)+'">'+avatar(p,true)+'<span><strong>'+e(short(p))+liveBadge(p)+'</strong><small>#'+e(tag(p))+(p.error?' · błąd':'')+'</small></span></button></td>'+
   '<td>'+rankHtml(qs(p).rank)+'</td><td><strong class="delta '+deltaClass(g)+'">'+signed(g)+'</strong></td>'+
   '<td><div class="winrate"><span>'+(st.wr===null?'—':st.wr+'%')+'</span>'+(st.wr===null?'':bar(st.wr))+'<small>'+st.w+'W · '+st.l+'L</small></div></td><td class="recent-form">'+form(p)+'</td><td aria-hidden="true">›</td></tr>';
 }).join('');
 return '<table class="leaderboard"><thead><tr><th>#</th><th>Gracz</th><th>Ranga</th><th>Zmiana LP</th><th>Winrate</th><th class="recent-form">Forma · 5 gier</th><th></th></tr></thead><tbody>'+rows+'</tbody></table>';
}
const laneOrder=['TOP','JUNGLE','MIDDLE','BOTTOM','UTILITY'];
const laneNames=['TOP','JG','MID','ADC','SUP'];
function scoreTable(m,team,focus){
 const lane=x=>laneOrder.indexOf(x.role)<0?5:laneOrder.indexOf(x.role);
 const roster=m.participants.filter(x=>x.team===team).sort((a,b)=>lane(a)-lane(b));
 const sum=key=>roster.reduce((n,x)=>n+(x[key]||0),0);
 const blue=team===100, name=blue?'Niebiescy':'Czerwoni';
 const result=m.remake?'Remake':roster[0]?.win?'Wygrana':'Porażka';
 const total=['kills','deaths','assists'].map(sum).join(' / ');
 const rows=roster.map(x=>{
  const kda='<b class="positive">'+x.kills+'</b> / <b class="negative">'+x.deaths+'</b> / <b class="gold">'+x.assists+'</b>';
  const caption=e(x.champion)+' · '+(laneNames[lane(x)]||'—');
  const identity='<div class="score-id">'+champ(x.champion)+'<div><strong title="'+e(x.name)+'">'+e(x.name)+'</strong><small>'+caption+'</small></div></div>';
  const stats='<div class="score-stats"><div>'+kda+'</div><small title="'+num(x.gold)+' gold · '+num(x.damage)+' damage">'+x.cs+' CS · '+(x.gold/1000).toFixed(1)+'k gold</small><small>'+num(x.damage)+' DMG</small></div>';
  return '<tr><td><div class="score-entry '+(x.id===focus?'focus ':'')+(tracked(x.id)?'tracked':'')+'">'+identity+stats+itemsHtml(x.items)+'</div></td></tr>';
 }).join('');
 return '<section class="team-block '+(blue?'blue':'red')+'"><div class="score-head"><strong>'+name+'</strong><span class="'+(m.remake?'muted':roster[0]?.win?'positive':'negative')+'">'+result+'</span><span>'+total+'</span></div><table class="score-table"><tbody>'+rows+'</tbody></table></section>';
}
function matchup(m,p){
 const group=e('side-'+p.id+'-'+m.id), blue=part(m,p)?.team===100;
 const toggle=(side,label,on)=>'<label><input type="radio" name="'+group+'" value="'+side+'" '+(on?'checked':'')+'><span>'+label+'</span></label>';
 return '<div class="team-toggle">'+toggle('blue','Niebiescy',blue)+toggle('red','Czerwoni',!blue)+'</div><div class="team-grid">'+scoreTable(m,100,p.key)+scoreTable(m,200,p.key)+'</div>';
}
function matchCard({m,p,x,lp}){
 const key=p.id+'-'+m.id;const expanded=ui.expanded.has(key);const partners=candidates(m,p);
 return '<article class="match-card '+(m.remake?'':x.win?'win':'loss')+'"><button class="match-row" data-match="'+e(key)+'" aria-expanded="'+expanded+'"><div class="player-cell">'+champ(x.champion)+'<div><strong>'+e(x.champion)+'</strong><small>'+fmtDate(m.end)+'</small></div></div><div><strong class="'+(m.remake?'muted':x.win?'positive':'negative')+'">'+(m.remake?'Remake':x.win?'Wygrana':'Porażka')+'</strong><small class="kda">'+x.kills+' / '+x.deaths+' / '+x.assists+' · '+x.cs+' CS</small></div>'+itemsHtml(x.items)+'<div class="partners"><strong>'+(!partners.length?'—':ui.queue==='solo'?'Potencjalne duo':'Wspólna drużyna')+'</strong><span class="partner-label">'+e(partners.map(a=>a.name.split('#')[0]).join(', ')||'')+'</span></div><div><strong class="delta '+deltaClass(lp)+'">'+signed(lp)+'</strong><small class="duration">'+duration(m.duration)+'</small></div><span class="muted">'+(expanded?'⌃':'⌄')+'</span></button>'+(expanded?'<div class="match-details">'+matchup(m,p)+'</div>':'')+'</article>';
}
function renderGames(){
 const p=players.find(p=>p.id===ui.player);
 if(!p)return;
 $('#profile').innerHTML=profile(p);
 $('#history-title').textContent=short(p);
 $('#period').textContent=(ui.queue==='solo'?'Solo/Duo':'Flex')+' · '+({1:'24 h',7:'7 dni',30:'30 dni','6m':'6 miesięcy'})[ui.range]+' · '+signed(gain(p));
 const rows=matchRows(), pages=Math.max(1,Math.ceil(rows.length/12));
 ui.page=Math.min(ui.page,pages-1);
 const nav=pages>1?'<div class="pagination"><button class="outline" data-page="-1" '+(!ui.page?'disabled':'')+'>‹ Poprzednia</button> '+(ui.page+1)+' / '+pages+' <button class="outline" data-page="1" '+(ui.page>=pages-1?'disabled':'')+'>Następna ›</button></div>':'';
 $('#games').innerHTML=rows.length?rows.slice(ui.page*12,ui.page*12+12).map(matchCard).join('')+nav:empty('Brak meczów w tym okresie.');
 bindAssets();
}
function bindAssets(){
 document.querySelectorAll('img[data-asset]').forEach(x=>{
  x.removeAttribute('data-asset');
  const fail=()=>{
   if(!x.dataset.fallback){x.remove();return}
   x.src=x.dataset.fallback;delete x.dataset.fallback;
  };
  x.addEventListener('error',fail);
  if(x.complete&&!x.naturalWidth)fail();
 });
}
function render(){
 document.querySelectorAll('[data-queue]').forEach(n=>{
  n.classList.toggle('selected',n.dataset.queue===ui.queue);
  n.setAttribute('aria-pressed',String(n.dataset.queue===ui.queue));
 });
 $('#range').value=ui.range;
 const ranking=ui.tab==='ranking';
 document.querySelectorAll('[data-tab]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.tab===ui.tab)));
 $('#awards').hidden=!ranking;
 $('#awards').innerHTML=ranking?awards():'';
 $('#view').innerHTML=ranking?overview():duoView();
 const first=players.map(p=>qs(p).snapshots?.[0]?.at).filter(Boolean);
 const missing=players.reduce((n,p)=>n+(summary(p)?.missing||0),0);
 $('#coverage').textContent=(first.length?'LP od '+fmtDate(Math.min(...first)).split(',')[0]+'. ':'')+
 (ui.range==='6m'&&!data.demo?(!data.archive?'Trwa uzupełnianie statystyk. ':'Starsze gry wliczamy do statystyk bez publikowania składów. ')+(missing?'Brak danych dla '+missing+' meczów.':''):'');
 if(ui.player)renderGames();else bindAssets();
}
function showFreshness(failed=false){
 const minutes=data.updated?Math.max(0,Math.floor((Date.now()-data.updated)/60000)):null;
 const errors=players.filter(p=>p.error);
 const stale=minutes===null||minutes>=15;
 $('#status-dot').classList.toggle('demo',failed||data.demo||stale||!!errors.length);
 $('#status-text').textContent=data.demo?'Tryb demo':minutes===null?'Brak danych':stale?'Dane sprzed '+minutes+' min':'Dane: '+fmtDate(data.updated);
 $('#status-text').title=fmtDate(data.updated);
 const notice=$('#notice');
 notice.innerHTML='';
 if(data.demo)$('#notice').innerHTML='<div class="notice"><b>⚠ DANE DEMONSTRACYJNE</b><span>Wyniki są fikcyjne. Prawdziwe dane pojawią się po skonfigurowaniu Riot API i włączeniu trackowania.</span></div>';
 else {
  let message=failed?'Nie udało się sprawdzić nowych danych. Wyświetlam ostatni zapis.':
    errors.length?'Nie udało się odświeżyć kont: '+errors.map(short).join(', '):
    minutes===null?'Oczekiwanie na pierwszą synchronizację.':
    minutes>=60?'Ostatnia synchronizacja: '+fmtDate(data.updated):'';
  const action=stale||failed||errors.length?'<a class="sync-link" href="https://github.com/snvvs/boostedkicietracker/actions/workflows/tracker.yml" target="_blank" rel="noopener">GitHub Actions ↗</a>':'';
  if(message||action) notice.innerHTML='<div class="notice"><span>'+e(message||'Dane mogą być nieaktualne.')+'</span>'+action+'</div>';
 }
}
function applyLatest(next){
 if(next.demo||next.schema!==data.schema||!Number.isFinite(next.updated)||!Array.isArray(next.players)||!next.players.length||!next.matches)throw Error('Invalid snapshot');
 if(next.updated<=(data.updated||0))return false;
 Object.assign(data,next);
 players=next.players;matches=next.matches;
 render();return true;
}
let pending=null,toastTimer;
function feedback(message){
 const box=$('#toast');
 clearTimeout(toastTimer);
 box.textContent=message;
 box.hidden=false;
 toastTimer=setTimeout(()=>{box.hidden=true},6500);
}
async function checkPublished(manual,controller){
 const timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const read=async file=>{
   const response=await fetch(file+'?v='+Date.now(),{cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('Snapshot request failed');
   return response.json();
  };
  if(!manual){
   const stamp=await read('updated.json');
   if(!Number.isFinite(stamp.updated))throw Error('Invalid timestamp');
   if(stamp.updated<=(data.updated||0))return false;
  }
  const next=await read('state.json');
  if(controller.signal.aborted)throw Error('Cancelled');
  return applyLatest(next);
 }finally{clearTimeout(timeout)}
}
async function refreshPublished(manual=false){
 manual=manual===true;
 if(data.demo||document.hidden)return;
 if(pending){
  if(!manual||pending.manual)return;
  pending.controller.abort();
 }
 const button=$('#refresh');
 const request={manual,controller:new AbortController()};
 pending=request;
 if(manual){
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  feedback('Sprawdzam dostępne dane…');
 }
 try{
  const changed=await checkPublished(manual,request.controller);
  if(pending!==request)return;
  showFreshness();
  if(manual)feedback((changed?'Wczytano nowe dane. ':'Brak nowszych danych na stronie. ')+'Ostatni zapis: '+fmtDate(data.updated));
 }catch{
  if(pending!==request)return;
  showFreshness(true);
  if(manual)feedback('Nie udało się pobrać danych. Spróbuj ponownie.');
 }finally{
  if(pending===request){
   pending=null;
   button.disabled=false;
   button.removeAttribute('aria-busy');
  }
 }
}
showFreshness();
if(!data.demo&&/^https?:$/.test(location.protocol)){
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPublished()});
 window.addEventListener('pageshow',refreshPublished);
 window.addEventListener('online',refreshPublished);
 setInterval(refreshPublished,60000);
 const expire=()=>document.querySelectorAll('[data-until]').forEach(el=>{if(Date.now()>Number(el.dataset.until))el.remove()});
 setInterval(expire,10000);
 document.addEventListener('visibilitychange',expire);
}
const dialog=$('#history');
dialog.addEventListener('close',()=>{ui.player=null;ui.expanded.clear();$('#games').innerHTML=''});
$('#close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',ev=>{
 if(ev.target===dialog){
  const r=dialog.getBoundingClientRect();
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close();
 }
});
document.addEventListener('click',ev=>{
 const btn=ev.target.closest('[data-tab],[data-duo],[data-reset],[data-queue],[data-player],[data-match],[data-page]');
 if(!btn)return;
 const d=btn.dataset;
 if(d.tab){ui.tab=d.tab;render();return}
 if(d.duo){ui.duoPlayer=d.duo;render();return}
 if(d.reset){changePick(null);return}
 if(d.queue){ui.queue=d.queue;render()}
 if(d.player){
  ui.player=d.player;ui.page=0;ui.expanded.clear();
  renderGames();dialog.showModal();dialog.scrollTop=0;
 }
 if(d.match){
  ui.expanded.has(d.match)?ui.expanded.delete(d.match):ui.expanded.add(d.match);
  renderGames();
  document.querySelector('[data-match="'+CSS.escape(d.match)+'"]')?.focus({preventScroll:true});
 }
 if(d.page){ui.page+=Number(d.page);renderGames();$('#games').scrollIntoView({block:'start'})}
});
document.addEventListener('change',ev=>{if(ev.target.dataset.pick)changePick(ev.target.dataset.pick)});
document.addEventListener('input',ev=>{if(ev.target.id==='find-mate')filterMates(ev.target.value)});
$('#range').addEventListener('change',ev=>{ui.range=ev.target.value;render()});
$('#refresh').addEventListener('click',()=>data.demo?location.reload():refreshPublished(true));
render();
fetch('https://ddragon.leagueoflegends.com/api/versions.json').then(r=>r.ok?r.json():[]).then(v=>{if(Array.isArray(v)&&typeof v[0]==='string'&&/^\d+\.\d+\.\d+$/.test(v[0])){assetVersion=v[0];if(ui.player)renderGames()}}).catch(()=>{});

