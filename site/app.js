'use strict';
const data=window.TRACKER_DATA || {players:[],matches:{},updated:null,demo:false};
let players=data.players||[], matches=data.matches||{};
const colors=['#c7a2ff','#64d8cb','#e6bb79','#f88da0','#80a9ff','#a2d87d'];
const ranks={IRON:'#b7a89d',BRONZE:'#ce9671',SILVER:'#adc6d0',GOLD:'#f0c478',PLATINUM:'#77c9d2',EMERALD:'#5bd6a3',DIAMOND:'#91aafa',MASTER:'#d398f4',GRANDMASTER:'#f38b9b',CHALLENGER:'#e8d1a2'};
const tabs={overview:['Leaderboard','Kto climbuje, kto intuje, a kto jest dzis boostowany przez ciepka?'],matches:['Match history','Mecze, buildy, wyniki i wspólne gry.'],progress:['LP tracker','Czy booster ma dzis dobry dzien?'],duo:['Premade analytics','Konta potencjalnych boosterow'],profiles:['Player profiles','Kocie profile']};
const ui={tab:'overview',queue:'solo',range:'7',player:players[0]?.id||'',matchPlayer:'all',outcome:'all',sort:'rank',page:0,expanded:new Set(),hidden:new Set(),partners:'all'};
let assetVersion='', chartCleanup=()=>{};
const e=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const $=s=>document.querySelector(s);
const short=p=>p?.riotId?.split('#')[0]||'—';
const tag=p=>p?.riotId?.split('#').slice(1).join('#')||'';
const qs=p=>p.queues?.[ui.queue]||{rank:null,snapshots:[],matchIds:[],lpChanges:{}};
const part=(m,p)=>m?.participants?.find(x=>x.id===p.key);
const tracked=id=>players.find(p=>p.key===id);
const playerIndex=p=>Math.max(0,players.findIndex(x=>x.id===p.id));
const refTime=()=>data.demo?(data.updated||Date.now()):Date.now();
const startTime=()=>ui.range==='all'?0:refTime()-Number(ui.range)*86400000;
const fmtDate=ms=>ms?new Intl.DateTimeFormat('pl-PL',{dateStyle:'short',timeStyle:'short'}).format(ms):'—';
const duration=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const signed=n=>n===null||n===undefined?'—':(n>0?'+':'')+n+' LP';
const deltaClass=n=>n===null||n===undefined?'muted':n>0?'positive':n<0?'negative':'';
const rate=(w,l)=>w+l?Math.round(100*w/(w+l)):null;
const num=n=>n==null?'—':new Intl.NumberFormat('pl-PL').format(n);
const initials=name=>name.slice(0,2).toUpperCase();
const avatar=(p,large=false)=>'<span class="avatar '+(large?'large':'')+'" style="--pc:'+colors[playerIndex(p)]+'">'+e(initials(short(p)))+(/^k[1-6]$/.test(p.id)?'<img data-asset src="avatars/'+p.id+'.webp" alt="">':'')+'</span>';
function rankName(r){return r?r.tier[0]+r.tier.slice(1).toLowerCase()+(r.tier==='MASTER'||r.tier==='GRANDMASTER'||r.tier==='CHALLENGER'?'':' '+r.division):'Unranked'}
function rankHtml(r){return '<div class="rank-cell"><span class="rank-glyph" style="--rank:'+(ranks[r?.tier]||'#7c8294')+'">'+e(r?r.tier.slice(0,2):'—')+'</span><div><strong>'+e(rankName(r))+'</strong><small>'+(r?e(r.lp)+' LP':'Brak rangi')+'</small></div></div>'}
function img(path,alt){return assetVersion?'<img loading="lazy" src="https://ddragon.leagueoflegends.com/cdn/'+encodeURIComponent(assetVersion)+'/img/'+path+'" alt="'+e(alt)+'" data-asset>':''}
function champ(name){return '<span class="champ" title="'+e(name)+'">'+e(initials(name||'?'))+img('champion/'+encodeURIComponent(name)+'.png',name)+'</span>'}
function itemsHtml(items){return '<div class="items">'+(items||[]).slice(0,6).map(id=>'<span class="item" title="'+(id?'Item '+e(id):'Pusty slot')+'">'+(id?'•':'–')+(id?img('item/'+Number(id)+'.png','Item '+id):'')+'</span>').join('')+'</div>'}
function archived(p,filtered=true){return (qs(p).matchIds||[]).map(id=>matches[id]).filter(m=>m&&part(m,p)&&(!filtered||m.end>=startTime()));}
function stats(p){let w=0,l=0,k=0,d=0,a=0;const games=archived(p);for(const m of games){const x=part(m,p);if(m.remake)continue;x.win?w++:l++;k+=x.kills;d+=x.deaths;a+=x.assists}return {w,l,g:w+l,k,d,a,wr:rate(w,l),all:games}}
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
function matchRows(filterPlayer=ui.matchPlayer,filtered=true){
 return players.filter(p=>filterPlayer==='all'||p.id===filterPlayer).flatMap(p=>archived(p,filtered).map(m=>({m,p,x:part(m,p),lp:qs(p).lpChanges?.[m.id]??null}))).sort((a,b)=>b.m.end-a.m.end);
}
function allies(m,p){const x=part(m,p);return x?m.participants.filter(y=>y.team===x.team&&y.id!==p.key):[]}
function partnerStats(p,filtered=true){
 const out=new Map();
 for(const m of archived(p,filtered)){if(m.remake)continue;const x=part(m,p);
  for(const a of allies(m,p)){let v=out.get(a.id);if(!v){v={id:a.id,name:a.name,tracked:tracked(a.id),w:0,l:0,g:0,lp:0,known:0};out.set(a.id,v)}
   x.win?v.w++:v.l++;v.g++;const lp=qs(p).lpChanges?.[m.id];if(lp!=null){v.lp+=lp;v.known++}
  }
 }
 return [...out.values()].sort((a,b)=>b.g-a.g||b.w-a.w);
}
function candidates(m,p){
 const recurrent=new Map(partnerStats(p,false).map(x=>[x.id,x.g]));
 return allies(m,p).filter(x=>tracked(x.id)||(recurrent.get(x.id)||0)>=2);
}
function playerSelect(id,value,all=false){return '<select class="filter" id="'+id+'" aria-label="Wybierz gracza">'+(all?'<option value="all" '+(value==='all'?'selected':'')+'>Wszyscy gracze</option>':'')+players.map(p=>'<option value="'+e(p.id)+'" '+(value===p.id?'selected':'')+'>'+e(short(p))+'</option>').join('')+'</select>'}
function navigate(tab,player){if(player)ui.player=player;if(location.hash==='#'+tab){ui.tab=tab;ui.page=0;render()}else location.hash=tab}
function metric(label,value,sub,icon,cls=''){return '<div class="metric"><div class="metric-top">'+e(label)+'<span class="metric-icon">'+icon+'</span></div><h2 class="'+cls+'">'+e(value)+'</h2><small>'+e(sub)+'</small></div>'}
function empty(text){return '<div class="empty">'+e(text)+'</div>'}
function panel(title,sub,content,action=''){return '<section class="panel"><div class="panel-head"><div class="panel-title"><h2>'+e(title)+'</h2>'+(sub?'<p>'+e(sub)+'</p>':'')+'</div>'+action+'</div>'+content+'</section>'}
function bar(wr){return '<div class="bar"><i style="width:'+(wr??0)+'%"></i></div>'}
function chartPanel(list,title='LP progression'){
 return panel(title,'Zmiana LP względem pierwszej dostępnej obserwacji w okresie.',
 '<div class="chart-area"><div class="chart-legend">'+list.map(p=>'<button class="legend-item '+(ui.hidden.has(p.id)?'off':'')+'" data-legend="'+e(p.id)+'" style="--pc:'+colors[playerIndex(p)]+'" aria-pressed="'+(!ui.hidden.has(p.id))+'"><i></i>'+e(short(p))+'</button>').join('')+'</div><div class="chart-wrap"><canvas id="lp-chart" aria-label="Wykres zmian LP" role="img"></canvas><div class="tooltip" id="chart-tip" hidden></div></div><div class="chart-note">Punkty są rzeczywistymi obserwacjami stanu rangi'+(data.demo?' w symulacji':'')+'. Brak archiwalnych LP przed uruchomieniem trackera.</div></div>');
}
function overview(){
 const ordered=[...players].sort((a,b)=>ui.sort==='gain'?(gain(b)??-Infinity)-(gain(a)??-Infinity):(qs(b).rank?.score??-Infinity)-(qs(a).rank?.score??-Infinity)||((Object.keys(ranks).indexOf(qs(b).rank?.tier))-(Object.keys(ranks).indexOf(qs(a).rank?.tier))));
 const top=[...players].filter(p=>gain(p)!=null).sort((a,b)=>gain(b)-gain(a))[0];
 const all=players.map(stats), wins=all.reduce((a,x)=>a+x.w,0),losses=all.reduce((a,x)=>a+x.l,0);
 const uniqueGames=new Set(matchRows('all').map(r=>r.m.id)).size;
 const rows=ordered.map((p,i)=>{
 const r=qs(p).rank, st=stats(p), g=gain(p);
 return '<tr><td class="num">'+String(i+1).padStart(2,'0')+'</td><td><a class="player-cell" href="#profiles" data-profile="'+e(p.id)+'">'+avatar(p,true)+'<div><strong>'+e(short(p))+'</strong><small>#'+e(tag(p))+(p.error?' · błąd aktualizacji':'')+'</small></div></a></td><td>'+rankHtml(r)+'</td><td><div class="winrate"><span>'+(st.wr===null?'—':st.wr+'%')+'</span>'+bar(st.wr)+'<small>'+st.w+'W · '+st.l+'L</small></div></td><td><strong class="delta '+deltaClass(g)+'">'+signed(g)+'</strong></td><td>'+st.g+'</td><td><button class="outline" data-profile="'+e(p.id)+'">Profil ›</button></td></tr>'
 }).join('');
 const metrics='<div class="metrics">'+metric('Największy climb(booscik)',top?signed(gain(top)):'—',top?short(top):'Oczekiwanie na dane','↗',deltaClass(top?gain(top):null))+metric('Winrate patoekipy',rate(wins,losses)==null?'—':rate(wins,losses)+'%',wins+' wygranych · '+losses+' przegranych','◈')+metric('Zagrane mecze',String(uniqueGames),'Wybrany okres · '+(ui.queue==='solo'?'Solo/Duo':'Flex'),'☷')+'</div>';
 const table='<div class="table-wrap"><table class="leaderboard"><thead><tr><th>#</th><th>Gracz</th><th>Ranga</th><th>Win rate</th><th>Zmiana LP</th><th>Gry</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>';
 const sort='<select class="filter" id="sort" aria-label="Sortowanie rankingu"><option value="rank" '+(ui.sort==='rank'?'selected':'')+'>Według rangi</option><option value="gain" '+(ui.sort==='gain'?'selected':'')+'>Według przyrostu LP</option></select>';
 const recent=matchRows('all').slice(0,5).map(({m,p,x,lp})=>'<a class="recent" href="#matches"><span class="result-mark '+(x.win?'win':'')+'"></span>'+champ(x.champion)+'<div class="recent-main"><strong>'+e(short(p))+'</strong><small>'+e(x.champion)+' · '+fmtDate(m.end)+'</small></div><div class="recent-end"><span class="'+deltaClass(lp)+'">'+signed(lp)+'</span><small>'+e(x.kills+'/'+x.deaths+'/'+x.assists)+'</small></div></a>').join('');
 return metrics+panel('Ranking kici','Win rate i liczba gier z wybranego okresu.',table,sort)+'<div class="subgrid">'+chartPanel(players)+panel('Ostatnie mecze','Najnowsze gierki boos','<div class="recent-list">'+(recent||empty('Brak meczów w tym okresie.'))+'</div>','<button class="outline" data-nav="matches">Wszystkie ›</button>')+'</div>';
}
const laneOrder=['TOP','JUNGLE','MIDDLE','BOTTOM','UTILITY'];
const laneNames=['TOP','JG','MID','ADC','SUP'];
function scoreTable(m,team,focus){
 const lane=x=>laneOrder.indexOf(x.role)<0?5:laneOrder.indexOf(x.role);
 const roster=m.participants.filter(x=>x.team===team).sort((a,b)=>lane(a)-lane(b));
 const sum=key=>roster.reduce((n,x)=>n+(x[key]||0),0);
 const blue=team===100, name=blue?'Niebiescy':'Czerwoni';
 const result=m.remake?'Remake':roster[0]?.win?'Victory':'Defeat';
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
 return '<article class="match-card '+(m.remake?'':x.win?'win':'loss')+'"><button class="match-row" data-match="'+e(key)+'" aria-expanded="'+expanded+'"><div class="player-cell">'+champ(x.champion)+'<div><strong>'+e(short(p))+'</strong><small>'+e(x.champion)+' · '+fmtDate(m.end)+'</small></div></div><div><strong class="'+(m.remake?'muted':x.win?'positive':'negative')+'">'+(m.remake?'Remake':x.win?'Victory':'Defeat')+'</strong><small class="kda">'+x.kills+' / '+x.deaths+' / '+x.assists+' · '+x.cs+' CS</small></div>'+itemsHtml(x.items)+'<div class="partners"><strong>'+(!partners.length?'—':ui.queue==='solo'?'Potencjalne duo':'Wspólna drużyna')+'</strong><span class="partner-label">'+e(partners.map(a=>a.name.split('#')[0]).join(', ')||'Brak wykrytego partnera')+'</span></div><div><strong class="delta '+deltaClass(lp)+'">'+signed(lp)+'</strong><small class="duration">'+duration(m.duration)+'</small></div><span class="muted">'+(expanded?'⌃':'⌄')+'</span></button>'+(expanded?'<div class="match-details">'+matchup(m,p)+'</div>':'')+'</article>';
}
function matchHistory(profile=false){
 const chosen=profile?ui.player:ui.matchPlayer;
 let rows=matchRows(chosen).filter(r=>ui.outcome==='all'||(ui.outcome==='win'&&!r.m.remake&&r.x.win)||(ui.outcome==='loss'&&!r.m.remake&&!r.x.win)||(ui.outcome==='remake'&&r.m.remake));
 const maxPage=Math.max(0,Math.ceil(rows.length/15)-1);ui.page=Math.min(ui.page,maxPage);
 const filters='<div class="filters">'+(!profile?playerSelect('match-player',ui.matchPlayer,true):'')+'<select class="filter" id="outcome" aria-label="Wynik"><option value="all">Wszystkie wyniki</option><option value="win" '+(ui.outcome==='win'?'selected':'')+'>Victory</option><option value="loss" '+(ui.outcome==='loss'?'selected':'')+'>Defeat</option><option value="remake" '+(ui.outcome==='remake'?'selected':'')+'>Remake</option></select></div>';
 return '<div class="panel"><div class="panel-head"><div class="panel-title"><h2>Historia meczów</h2><p>'+rows.length+' gier kotek · aktualizowane na biezaco</p></div>'+filters+'</div></div>'+ (rows.length?rows.slice(ui.page*15,ui.page*15+15).map(matchCard).join(''):'<div class="panel">'+empty('Brak meczów spełniających filtry.')+'</div>')+(rows.length>15?'<div class="pagination"><button class="outline" data-page="-1" '+(ui.page===0?'disabled':'')+'>‹ Poprzednia</button> '+(ui.page+1)+' / '+(maxPage+1)+' <button class="outline" data-page="1" '+(ui.page===maxPage?'disabled':'')+'>Następna ›</button></div>':'');
}
function progress(){
 const rows=players.map(p=>{const s=series(p),r=qs(p).rank;const peak=validSnaps(p).reduce((a,b)=>!a||a.score<b.rank.score?b.rank:a,null);
 return '<tr><td><a class="player-cell" href="#profiles" data-profile="'+e(p.id)+'">'+avatar(p,true)+'<strong>'+e(short(p))+'</strong></a></td><td>'+rankHtml(s[0]?.rank)+'</td><td>'+rankHtml(r)+'</td><td class="delta '+deltaClass(gain(p))+'">'+signed(gain(p))+'</td><td>'+rankHtml(peak)+'</td><td>'+s.length+'</td></tr>'}).join('');
 return chartPanel(players)+panel('Porównanie LP','Peak z zapisanych obserwacji, nie z całej historii konta.','<div class="table-wrap"><table class="leaderboard"><thead><tr><th>Gracz</th><th>Początek obserwacji w okresie</th><th>Aktualnie</th><th>Zmiana</th><th>Peak</th><th>Punkty</th></tr></thead><tbody>'+rows+'</tbody></table></div>');
}
function duo(){
 const p=players.find(x=>x.id===ui.player)||players[0];if(!p)return empty('Brak skonfigurowanych kont.');
 const history=partnerStats(p,false);
 const partners=partnerStats(p).filter(x=>x.tracked||history.find(h=>h.id===x.id)?.g>=2).filter(x=>ui.partners==='all'||(ui.partners==='tracked'?x.tracked:!x.tracked));
 const cards=partners.map(x=>'<article class="duo-card"><div class="duo-names">'+(x.tracked?avatar(x.tracked,true):'<span class="avatar large" style="--pc:#9fa8bf">'+e(initials(x.name))+'</span>')+'<div class="names"><strong>'+e(x.name.split('#')[0])+'</strong><small>'+e(x.name.includes('#')?'#'+x.name.split('#').slice(1).join('#'):'')+' · '+(x.tracked?'Obserwowane konto':'Powtarzający się sojusznik')+'</small></div></div><div class="duo-meta"><div><strong>'+x.g+'</strong><small>Wspólne gry</small></div><div><strong>'+rate(x.w,x.l)+'%</strong><small>'+x.w+'W · '+x.l+'L</small></div><div><strong class="'+deltaClass(x.known?x.lp:null)+'">'+signed(x.known?x.lp:null)+'</strong><small>'+x.known+'/'+x.g+' zmian LP znanych</small></div></div>'+bar(rate(x.w,x.l))+'</article>').join('');
 return panel('Partnerzy '+short(p),'API nie ujawnia party ID. Algo moze sie mylic ):','', '<div class="filters">'+playerSelect('duo-player',p.id)+'<select class="filter" id="partners" aria-label="Rodzaj partnera"><option value="all">Wszyscy partnerzy</option><option value="tracked" '+(ui.partners==='tracked'?'selected':'')+'>Obserwowana szóstka</option><option value="external" '+(ui.partners==='external'?'selected':'')+'>Inni sojusznicy</option></select></div>')+(cards?'<div class="duo-grid">'+cards+'</div>':'<div class="panel">'+empty('Brak powtarzających się sojuszników w tym okresie.')+'</div>');
}
function profile(){
 const p=players.find(x=>x.id===ui.player)||players[0];if(!p)return empty('Brak kont.');
 const s=stats(p);const rank=qs(p).rank, byChamp=new Map();
 s.all.forEach(m=>{if(m.remake)return;const x=part(m,p);const c=byChamp.get(x.champion)||{name:x.champion,w:0,l:0,k:0,d:0,a:0};x.win?c.w++:c.l++;c.k+=x.kills;c.d+=x.deaths;c.a+=x.assists;byChamp.set(c.name,c)});
 const championRows=[...byChamp.values()].sort((a,b)=>(b.w+b.l)-(a.w+a.l)).slice(0,6).map(c=>'<div class="champ-row">'+champ(c.name)+'<strong>'+e(c.name)+'</strong><small>'+(c.w+c.l)+' gier</small><small>'+rate(c.w,c.l)+'% WR</small><small>'+((c.k+c.a)/Math.max(c.d,1)).toFixed(2)+' KDA</small></div>').join('');
 return '<div class="panel"><div class="profile-top">'+avatar(p,true)+'<div style="flex:1;min-width:0"><h2>'+e(short(p))+'</h2><p>#'+e(tag(p))+' · EUNE'+(p.error?' · '+e(p.error):'')+'</p></div>'+playerSelect('profile-player',p.id)+'</div></div><div class="metrics">'+metric('Aktualna ranga',rankName(rank),rank?rank.lp+' LP':'Brak rangi','◈')+metric('Zmiana LP',signed(gain(p)),'Wybrany okres','↗',deltaClass(gain(p)))+metric('Win rate',s.wr==null?'—':s.wr+'%',s.w+'W · '+s.l+'L','☷')+'</div><div class="subgrid">'+chartPanel([p])+panel('Najczęściej grane postacie','Wybrany okres.',championRows||empty('Brak danych.'))+'</div>'+matchHistory(true);
}
function makeChart(list){
 const canvas=$('#lp-chart');if(!canvas)return;
 const plotted=list.filter(p=>!ui.hidden.has(p.id)).map(p=>{const s=series(p);if(!s.length)return null;const arr=s.map(x=>({x:x.at,y:x.rank.score-s[0].rank.score}));const last=arr.at(-1),until=Math.min(refTime(),qs(p).lastChecked||last.x);if(until>last.x)arr.push({x:until,y:last.y});return {p,arr}}).filter(Boolean);
 const tip=$('#chart-tip');let geometry;
 function draw(hoverX){
  const rect=canvas.getBoundingClientRect();const w=rect.width,h=rect.height,dpr=devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);const left=48,right=w-15,top=16,bottom=h-32;
  const flat=plotted.flatMap(p=>p.arr);let minX=Math.min(...flat.map(p=>p.x)),maxX=Math.max(...flat.map(p=>p.x)),minY=Math.min(0,...flat.map(p=>p.y)),maxY=Math.max(0,...flat.map(p=>p.y));
  if(!flat.length){ctx.fillStyle='#959db3';ctx.font='13px system-ui';ctx.textAlign='center';ctx.fillText('Brak zapisanych zmian LP.',w/2,h/2);geometry=null;return}
  if(maxX===minX){minX-=43200000;maxX+=43200000}
  const tick=Math.max(25,Math.ceil((maxY-minY)/4/25)*25);minY=Math.floor(minY/tick)*tick;maxY=Math.ceil(maxY/tick)*tick;if(minY===maxY)maxY+=tick;
  const px=x=>left+(x-minX)/(maxX-minX)*(right-left),py=y=>bottom-(y-minY)/(maxY-minY)*(bottom-top);
  geometry={minX,maxX,left,right,top,bottom,px,py};
  ctx.font='10px system-ui';ctx.textAlign='right';ctx.textBaseline='middle';
  for(let y=minY;y<=maxY;y+=tick){ctx.strokeStyle=y===0?'#4b536b':'#303546';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,py(y));ctx.lineTo(right,py(y));ctx.stroke();ctx.fillStyle='#969eb2';ctx.fillText((y>0?'+':'')+y,left-8,py(y))}
  ctx.textAlign='center';ctx.textBaseline='top';const ticks=w<450?4:6;
  for(let i=0;i<ticks;i++){const t=minX+(maxX-minX)*i/(ticks-1);ctx.fillStyle='#969eb2';ctx.fillText(new Intl.DateTimeFormat('pl-PL',{day:'numeric',month:'short'}).format(t),px(t),bottom+10)}
  for(const line of plotted){const c=colors[playerIndex(line.p)];ctx.strokeStyle=c;ctx.lineWidth=2;ctx.lineJoin='round';ctx.beginPath();line.arr.forEach((v,i)=>{if(!i)ctx.moveTo(px(v.x),py(v.y));else{ctx.lineTo(px(v.x),py(line.arr[i-1].y));ctx.lineTo(px(v.x),py(v.y))}});ctx.stroke();const end=line.arr.at(-1);ctx.fillStyle=c;ctx.beginPath();ctx.arc(px(end.x),py(end.y),3,0,Math.PI*2);ctx.fill()}
  if(hoverX!=null){ctx.strokeStyle='#7d859a';ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(hoverX,top);ctx.lineTo(hoverX,bottom);ctx.stroke();ctx.setLineDash([])}
 }
 draw();
 function move(ev){if(!geometry)return;const rect=canvas.getBoundingClientRect(),x=Math.max(geometry.left,Math.min(geometry.right,ev.clientX-rect.left)),time=geometry.minX+(x-geometry.left)/(geometry.right-geometry.left)*(geometry.maxX-geometry.minX);
  draw(x);tip.hidden=false;tip.innerHTML='<strong>'+fmtDate(time)+'</strong>'+plotted.map(line=>{const at=line.arr.filter(v=>v.x<=time).at(-1);return '<div style="color:'+colors[playerIndex(line.p)]+'">'+e(short(line.p))+' · '+signed(at?.y??null)+'</div>'}).join('');tip.style.left=Math.max(0,Math.min(x+8,canvas.clientWidth-tip.offsetWidth-5))+'px';tip.style.top='12px';
 }
 function leave(){tip.hidden=true;draw()}
 canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerleave',leave);const ro=new ResizeObserver(()=>draw());ro.observe(canvas);
 chartCleanup=()=>{ro.disconnect();canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave)};
}
function bindAssets(){document.querySelectorAll('img[data-asset]').forEach(x=>{x.addEventListener('error',()=>x.remove(),{once:true});if(x.complete&&!x.naturalWidth)x.remove()})}
function render(){
 chartCleanup();chartCleanup=()=>{};
 const [title,desc]=tabs[ui.tab];$('#page-title').textContent=title;$('#page-description').textContent=desc;$('#breadcrumb').textContent=title;
 document.querySelectorAll('[data-tab]').forEach(n=>{n.classList.toggle('active',n.dataset.tab===ui.tab);if(n.dataset.tab===ui.tab)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current')});
 document.querySelectorAll('[data-queue]').forEach(n=>{n.classList.toggle('selected',n.dataset.queue===ui.queue);n.setAttribute('aria-pressed',String(n.dataset.queue===ui.queue))});
 $('#range').value=ui.range;let view;
 switch(ui.tab){case 'matches':view=matchHistory();break;case 'progress':view=progress();break;case 'duo':view=duo();break;case 'profiles':view=profile();break;default:view=overview()}
 $('#view').innerHTML=view;bindAssets();
 if(ui.tab==='overview'||ui.tab==='progress')makeChart(players);
 if(ui.tab==='profiles')makeChart(players.filter(p=>p.id===ui.player));
}
function playerLinks(){$('#player-nav').innerHTML=players.map(p=>'<a class="player-link" href="#profiles" data-profile="'+e(p.id)+'">'+avatar(p)+'<span>'+e(short(p))+'</span></a>').join('');}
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
    minutes>=60?'Ostatnia synchronizacja: '+fmtDate(data.updated)+'. Nowsze mecze mogą jeszcze nie być widoczne.':'';
  const action=stale||failed||errors.length?'<a class="sync-link" href="https://github.com/snvvs/boostedkicietracker/actions/workflows/tracker.yml" target="_blank" rel="noopener">Pobierz z Riot przez GitHub ↗</a>':'';
  if(message||action) notice.innerHTML='<div class="notice"><span>'+e(message||'Czekamy na nowszy zapis. Osoba z dostępem do repozytorium może wybrać Run workflow.')+'</span>'+action+'</div>';
 }
}
function applyLatest(next){
 if(next.demo||next.schema!==data.schema||!Number.isFinite(next.updated)||!Array.isArray(next.players)||!next.players.length||!next.matches)throw Error('Invalid snapshot');
 if(next.updated<=(data.updated||0))return false;
 Object.assign(data,next);
 players=next.players;matches=next.matches;
 playerLinks();render();return true;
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
playerLinks();showFreshness();
if(!data.demo&&/^https?:$/.test(location.protocol)){
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPublished()});
 window.addEventListener('pageshow',refreshPublished);
 window.addEventListener('online',refreshPublished);
 setInterval(refreshPublished,60000);
}
document.addEventListener('click',ev=>{
 const btn=ev.target.closest('[data-queue],[data-profile],[data-nav],[data-match],[data-page],[data-legend]');
 if(!btn)return;const d=btn.dataset;
 if(d.queue){ui.queue=d.queue;ui.page=0;ui.expanded.clear();render()}
 if(d.profile){ev.preventDefault();ui.player=d.profile;ui.page=0;ui.outcome='all';navigate('profiles',d.profile)}
 if(d.nav)navigate(d.nav);
 if(d.match){const y=window.scrollY;ui.expanded.has(d.match)?ui.expanded.delete(d.match):ui.expanded.add(d.match);render();window.scrollTo(0,y)}
 if(d.page){ui.page+=Number(d.page);render();$('#view').scrollIntoView({block:'start'})}
 if(d.legend){ui.hidden.has(d.legend)?ui.hidden.delete(d.legend):ui.hidden.add(d.legend);render()}
});
document.addEventListener('change',ev=>{
 const x=ev.target;
 const map={range:'range',sort:'sort','match-player':'matchPlayer',outcome:'outcome','duo-player':'player','profile-player':'player',partners:'partners'};
 if(map[x.id]){ui[map[x.id]]=x.value;ui.page=0;ui.expanded.clear();render()}
});
$('#refresh').addEventListener('click',()=>data.demo?location.reload():refreshPublished(true));
window.addEventListener('hashchange',()=>{let t=location.hash.slice(1);ui.tab=tabs[t]?t:'overview';ui.page=0;ui.expanded.clear();ui.hidden.clear();render();window.scrollTo(0,0)});
const initial=location.hash.slice(1);ui.tab=tabs[initial]?initial:'overview';render();
fetch('https://ddragon.leagueoflegends.com/api/versions.json').then(r=>r.ok?r.json():[]).then(v=>{if(Array.isArray(v)&&typeof v[0]==='string'&&/^\d+\.\d+\.\d+$/.test(v[0])){assetVersion=v[0];render()}}).catch(()=>{});

