const Z='Europe/Lisbon', colors={M:'10',T:'6',N:'9',MT:'3',TN:'5',NM:'7'};
function doGet(){
 return HtmlService.createHtmlOutputFromFile('Turnos').setTitle('NurseTime').addMetaTag('viewport','width=device-width, initial-scale=1');
}
function calendar_(){
 const list=CalendarApp.getCalendarsByName('TURNOS');
 if(list.length!==1 || list[0].getName()!=='TURNOS'||!list[0].isOwnedByMe()) throw Error('É necessário um único calendário TURNOS na tua conta.');
 return list[0].getId();
}
function readMonth(m){
 return events_(calendar_(),m);
}
function events_(id,m){
 if(!/^20\d\d-(0[1-9]|1[012])$/.test(m)) throw Error('Mês inválido');
 const date=Date.parse(m+'-01T00:00:00Z'), day=86400000;
 let token, rows=[];
 do {
 const r=Calendar.Events.list(id,{timeMin:new Date(date-2*day).toISOString(),timeMax:new Date(date+34*day).toISOString(),singleEvents:true,pageToken:token,maxResults:500});
 for(const e of r.items||[]){
 if(!Object.keys(colors).includes(e.summary)||!e.start.dateTime||!e.end.dateTime) continue;
 const fmt=t=>Utilities.formatDate(new Date(t.dateTime),Z,'yyyy-MM-dd HH:mm');
 const a=fmt(e.start), b=fmt(e.end);
 if(a.slice(0,7)!==m)continue;
 rows.push({id:e.id,v:e.etag,d:+a.slice(8,10),k:e.summary,a:a.slice(11),b:b.slice(11),note:e.description||'',locked:!!(e.summary==='NM'||e.recurringEventId||e.attendees||e.locked||e.eventType&&e.eventType!=='default'||Date.parse(e.end.dateTime)-Date.parse(e.start.dateTime)>=86400000||a.slice(11)===b.slice(11))});
 }
 token=r.nextPageToken;
 }while(token);
 return rows;
}
function googleColors_(){
 const selected=pref_().data?.colors;
 if(!selected)return {...colors,MT:'2',TN:'5'};
 const palette=Calendar.Colors.get().event;
 const ids=Object.keys(palette);
 const rgb=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16));
 const out={...colors};
 for(const k of ['M','T','N']){
 if(selected[k].toLowerCase()===({M:'#42c996',T:'#ffab42',N:'#719bf6'})[k])continue;
 const target=rgb(selected[k]);
 const distance=id=>rgb(palette[id].background).reduce((sum,v,i)=>sum+(target[i]-v)**2,0);
 out[k]=ids.sort((a,b)=>distance(a)-distance(b))[0]
 }
 const used=new Set([out.M,out.T,out.N]);
 for(const pair of ['MT','TN']){
  const base=rgb(palette[out[pair[0]]].background);
  const target=base.map(v=>.7*v+.3*255);
  const dist=id=>rgb(palette[id].background).reduce((sum,v,i)=>sum+(target[i]-v)**2,0);
  const available=ids.filter(id=>!used.has(id));
  const preferred=pair==='MT'?'2':'5';
  out[pair]=out[pair[0]]===colors[pair[0]]&&available.includes(preferred)?preferred:available.sort((a,b)=>dist(a)-dist(b))[0]||preferred;
  used.add(out[pair])
 }
 return out
}
function prepare_(id,selectedColors,{m,before:original,after:rows},changes,removals){
 const now=events_(id,m);
 const ids=rows.filter(x=>x.id).map(x=>x.id);
 if(new Set(ids).size!==ids.length)throw Error('Evento repetido.');
 const versions=l=>JSON.stringify(l.map(x=>[x.id,x.v]).sort());
 if(versions(original)!==versions(now))throw Error('A escala mudou. Reabre a página e confirma os turnos.');
 const seen=new Set();
 for(const x of rows){
 const old=now.find(y=>y.id===x.id);
 if(x.id&&!old)throw Error('Evento desconhecido');
 if(old&&['k','a','b','d','note'].every(p=>x[p]===old[p]))continue;
 const first=new Date(m+'-01T00:00:00Z'),end=new Date(first);end.setUTCMonth(end.getUTCMonth()+1);
 const date=new Date(first.getTime()+(x.d-1)*86400000).toISOString().slice(0,10);
 if(x.d<1||date>=end.toISOString().slice(0,10))throw Error('Dia inválido');
 if(x.k==="NM"||old?.locked||!Number.isInteger(x.d)||new Date(date).toISOString().slice(0,10)!==date||!Object.keys(colors).includes(x.k)||![x.a,x.b].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||x.a===x.b||typeof x.note!=='string')throw Error('Confirma os dados do turno.');
 if((!old||old.k!==x.k||old.a!==x.a||old.b!==x.b)&&x.k.endsWith('N')!==(x.b<x.a))throw Error('Confirma as horas. Só N e TN terminam no dia seguinte.');
 const key=date+x.k;
 if(seen.has(key)||rows.some(y=>y!==x&&y.d===x.d&&y.k===x.k))throw Error('Turno repetido.');
 seen.add(key);
 const when=(t,next)=>({dateTime:new Date(Date.parse(date)+next*86400000).toISOString().slice(0,10)+'T'+t+':00',timeZone:Z});
 const data={summary:x.k,description:x.note,start:when(x.a,0),end:when(x.b,Number(x.b<x.a))};
 if(!old||old.k!==x.k)data.colorId=selectedColors[x.k];
 if(old&&old.a===x.a&&old.b===x.b&&old.d===x.d){delete data.start;delete data.end}
 changes.push(()=>old?Calendar.Events.patch(data,id,x.id,{}, {'If-Match':old.v}):Calendar.Events.insert(data,id));
 }
 for(const o of now)if(!rows.some(x=>x.id===o.id)){
 if(o.locked)throw Error('Evento protegido');
 removals.push(()=>Calendar.Events.remove(id,o.id,{}, {'If-Match':o.v}));
 }
 return now
}
function testarLigacao() {
  const id = calendar_();
  Calendar.Events.list(id, {maxResults: 1, fields: 'timeZone'});
  console.log('Ligação confirmada ao TURNOS. Nenhum evento alterado.');
}

function listSwaps(){
 const props=PropertiesService.getUserProperties().getProperties();
 return Object.keys(props).filter(k=>k.startsWith('nt22.swap.')).map(k=>JSON.parse(props[k])).sort((a,b)=>b.modified-a.modified)
}
function record_(x,snapshot){
 const props=PropertiesService.getUserProperties();
 if(!x||!Array.isArray(x.legs)||!x.legs.length)throw Error('Troca inválida.');
 const id=x.id||Utilities.getUuid();
 if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Identificador inválido.');
 const key='nt22.swap.'+id,prev=JSON.parse(props.getProperty(key)||'null');
 if((x.id&&!prev)||x.rev!==(prev?.rev||0))throw Error('Registo alterado. Fecha e volta a abrir Trocas.');
 const str=(s,n=45)=>{if(typeof s!=='string'||s.length>n)throw Error('Verifica o tamanho do texto.');return s.trim()};
 const legs=x.legs.map(l=>{
 const from=str(l.from),to=str(l.to),k=str(l.k),date=str(l.date);
 if(!from||!to||from.toLowerCase()===to.toLowerCase()||!['','M','T','N','MT','TN'].includes(k)||date&&(!/^20\d\d-\d\d-\d\d$/.test(date)||new Date(date).toISOString().slice(0,10)!==date))throw Error('Revê os participantes, o turno e a data.');
 return {from,to,k,date,origin:str(l.origin)}
 });
 const owner=prev?(prev.owner??''):(pref_().data?.number??'');
 if(x.owner!==undefined&&x.owner!==owner)throw Error('O perfil mudou. Atualiza a página.');
 const pending=snapshot?(x.pending||''):(prev?.pending||'');
 if(owner!==(pref_().data?.number??''))throw Error('Seleciona o perfil desta troca.');
 if(pending&&(!['give','take'].includes(pending)||legs.length!==1||!legs[0].date||!legs[0].k||(pending==='give'?legs[0].from:legs[0].to)!=='Eu'))throw Error('Troca pendente inválida.');
 const data=JSON.stringify({id,owner,pending,restore:snapshot||prev?.restore,impact:snapshot?x.impact:prev?.impact,rev:x.rev+1,legs,paper:!!x.paper,author:x.paper?str(x.author):'',memo:str(x.memo,1800),modified:Date.now()});
 if(Utilities.newBlob(data).getBytes().length>8400)throw Error('Registo demasiado longo. Encurta as notas.');

 return {key,data,id}
}
function locked_(fn){
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{return fn()}finally{lock.releaseLock()}
}
function openSchedule(m){
 return locked_(()=>({rows:readMonth(m),previous:readMonth(shiftMonth_(m,-1)),list:listSwaps(),settings:pref_()}))
}
function writeSwap(x){
 return locked_(()=>{
 if(!x.id)throw Error('Registo em falta.');
 const r=record_(x);
 PropertiesService.getUserProperties().setProperty(r.key,r.data);
 return listSwaps()
 })
}
function syncSchedule(packet){
 return locked_(()=>{
 const {months,swap,undo}=packet;
 const id=calendar_(),changes=[],removals=[],props=PropertiesService.getUserProperties();
 if(!Array.isArray(months)||months.length<1||months.length>2||new Set(months.map(v=>v.m)).size!==months.length)throw Error('Meses inválidos.');
 const selectedColors=googleColors_();
 for(const m of months)m.before=prepare_(id,selectedColors,m,changes,removals);
 if(undo)throw Error('Usa Gerir troca.');
 let prior=null;
 if(swap){
  const fresh=swap.legs;
  if(!Array.isArray(fresh)||fresh.length!==(swap.pending||swap.id?1:2))throw Error('Troca inválida.');
  swap.impact=impact_(id,months);
  if(swap.id){
   prior=JSON.parse(props.getProperty('nt22.swap.'+swap.id)||'null');
   if(!prior?.pending||prior.rev!==swap.rev||swap.pending||inspectSwap_(prior,m=>events_(id,m)).blocked)throw Error('A escala ou a troca mudou. Reabre a aplicação.');
   const take=prior.pending==='give',l=fresh[0],old=prior.legs[0];
   if(l.to!==old.from||l.from!==old.to||l.date===old.date&&l.k===old.k)throw Error('Confirma o turno e o colega.');
   for(const [k,n] of Object.entries(prior.impact))swap.impact[k]=(swap.impact[k]||0)+n;
  }
 }
 const snap=swap?snapshot_(months,swap.legs):null;
 if(prior){
  const old=prior.restore.days[0],same=snap.days.find(t=>t.date===old.date);
  if(same)same.before=old.before;else snap.days.push(old);
  swap.legs=prior.pending==='give'?[...swap.legs,...prior.legs]:[...prior.legs,...swap.legs];
  snap.incoming=swap.legs[0].k;snap.outgoing=swap.legs[1].k;
  if(snap.days[0].date!==swap.legs[0].date)snap.days.reverse();
 }
 const r=swap?record_(swap,snap):null;
 if(r&&!undo)props.setProperty(r.key,r.data);
 let started=false;
 try{
 for(const op of changes.concat(removals)){op();started=true}
 if(undo&&r)props.deleteProperty(r.key);
 const result={};
 for(const item of months)result[item.m]=events_(id,item.m);
 if(prior)for(const t of snap.days)if(!result[t.m])result[t.m]=events_(id,t.m);
 if(snap&&!verifySnapshot_(snap,result))throw Error('Os turnos lidos diferem da previsão.');
 if(snap){
  const saved=JSON.parse(r.data);saved.restore=snap;
  const data=JSON.stringify(saved);
  if(Utilities.newBlob(data).getBytes().length>8400)throw Error('A cópia dos turnos excede o espaço disponível.');
  props.setProperty(r.key,data)
 }
 return {result,list:listSwaps(),id:r?r.id:''}
 }catch(e){
 if(r&&!started){if(prior)props.setProperty(r.key,JSON.stringify(prior));else props.deleteProperty(r.key)}
 throw Error('A sincronização foi interrompida. Confirma a escala e o histórico antes de repetir. '+e.message)
 }
 })
}
function shiftMonth_(m,offset){
 const [year,num]=m.split('-').map(Number);
 return new Date(Date.UTC(year,num-1+offset,1)).toISOString().slice(0,7)
}
function pref_(){
 return JSON.parse(PropertiesService.getUserProperties().getProperty('nt19.settings')||'{"rev":0,"data":null}')
}
function savePreferencesCloud(input){
 return locked_(()=>{
 calendar_();
 const p=input.data,current=pref_();
 if(input.rev!==current.rev)throw Error('Definições alteradas noutro dispositivo. Reabre a página.');
 const clock=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
 if(!p||!['auto','light','dark'].includes(p.theme)||typeof p.display!=='string'||p.display.length>36||typeof p.number!=='string'||!/^([0-9]{4,8})?$/.test(p.number)||!Number.isFinite(p.weekly)||p.weekly<1||p.weekly>168||!Number.isInteger(4*p.weekly)||!clock(p.from)||!clock(p.to)||p.from===p.to)throw Error('Confirma o perfil e o período noturno.');
 for(const k of ['M','T','N','MT','TN']){
 const [a,b]=p.times[k];
 if(!clock(a)||!clock(b)||a===b||k.endsWith('N')!==(b<a))throw Error('Horário inválido.');
 if(k.length===1&&!/^#[a-f0-9]{6}$/i.test(p.colors[k]))throw Error('Cor inválida.');
 }
 if(p.pay){
 const v=p.pay;
 if(![v.Base,v.Meal,v.Week,v.Day,v.Night].every(n=>Number.isFinite(n)&&n>=0)||!v.Base||!clock(v.Sat)||!['0','1'].includes(v.Lag)||!['split','start'].includes(v.Split))throw Error('Verifica as regras de vencimento.');
 }
 const next={rev:current.rev+1,data:p},str=JSON.stringify(next);
 if(str.length>1800)throw Error('Definições demasiado longas.');
 PropertiesService.getUserProperties().setProperty('nt19.settings',str);
 return next
 })
}
function impact_(id,months){
 const map={},keys=new Set(),diff={};
 for(const item of months){map[item.m]=item;keys.add(item.m);keys.add(shiftMonth_(item.m,1))}
 function get(m,side){
 if(!map[m]){const data=events_(id,m);map[m]={before:data,after:data}}
 return map[m][side]
 }
 const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
 for(const m of keys){
 const previous=shiftMonth_(m,-1),limit=new Date(shiftMonth_(m,1)+'-01T00:00:00Z').getTime()/60000;
 function sum(side){
 let end=Date.parse(m+'-01T00:00:00Z')/60000,total=0;
 const spans=[];
 for(const k of [previous,m])for(const x of get(k,side)){
 const a=Date.parse(k+'-01T00:00:00Z')/60000+(x.d-1)*1440+minute(x.a);
 spans.push([a,a+(minute(x.b)-minute(x.a)+1440)%1440])
 }
 for(const [a,b] of spans.sort((x,y)=>x[0]-y[0])){
 total+=Math.max(0,Math.min(limit,b)-Math.max(end,a));end=Math.max(end,b)
 }
 return total
 }
 const delta=sum('after')-sum('before');
 if(delta||months.some(x=>x.m===m))diff[m]=delta
 }
 return diff
}

function swapSignature_(rows,ids=false){
 return JSON.stringify(rows.map(r=>JSON.stringify([r.k,r.a,r.b,r.note||'',!!r.locked,...(ids?[r.id,r.v]:[])])).sort())
}
function snapshot_(months,legs){
 const received=legs.find(l=>l.to==='Eu'),given=legs.find(l=>l.from==='Eu');
 const days=[...new Set(legs.map(l=>l.date))].map(date=>{
  const m=date.slice(0,7),d=Number(date.slice(-2)),month=months.find(t=>t.m===m);
  if(!month)throw Error('Confirma os meses da troca.');
  const at=list=>list.filter(r=>r.d===d).map(({id,v,d,k,a,b,note,locked})=>({id,v,d,k,a,b,note,locked}));
  return {date,m,d,before:at(month.before),after:at(month.after)}
 });
 return {days,incoming:received?.k,outgoing:given?.k,ready:false}
}
function verifySnapshot_(snap,result){
 const actual=snap.days.map(t=>result[t.m].filter(x=>x.d===t.d));
 if(snap.days.some((t,i)=>swapSignature_(t.after)!==swapSignature_(actual[i])))return false;
 snap.days.forEach((t,i)=>t.after=actual[i]);
 snap.ready=true;return true
}
function inspectSwap_(swap,get){
 const days=swap.restore?.ready?swap.restore.days:[];
 const state=days.map(t=>{
  const rows=get(t.m).filter(r=>r.d===t.d);
  return {date:t.date,rows,changed:swapSignature_(rows,true)!==swapSignature_(t.after,true)}
 });
 return {blocked:!days.length||state.some(t=>t.changed),state,stamp:JSON.stringify(state.map(t=>[t.date,swapSignature_(t.rows,true)]))}
}
function restorePlan_(snap,get){
 if(!snap?.ready)throw Error('Não há uma cópia confirmada dos turnos. Revê a escala manualmente.');
 const months={};
 for(const t of snap.days){
  if(!months[t.m]){
   const before=get(t.m);
   months[t.m]={m:t.m,before,after:before.slice()}
  }
  const month=months[t.m],current=month.before.filter(x=>x.d===t.d);
  if(swapSignature_(current,true)!==swapSignature_(t.after,true))throw Error('O dia '+t.date.split('-').reverse().join('/')+' mudou depois da troca. Confere a escala e desfaz primeiro eventuais trocas posteriores.');
  const restored=t.before.map(x=>{
   const live=x.id&&current.find(y=>y.id===x.id);
   if(live)return {...x,v:live.v};
   const row={...x};delete row.id;delete row.v;return row
  });
  month.after=month.after.filter(x=>x.d!==t.d).concat(restored)
 }
 return Object.values(months)
}
function restoreSwap(x){
 return locked_(()=>{
  if(!x||typeof x.id!=='string'||!/^[a-f0-9-]{36}$/i.test(x.id))throw Error('Troca inválida.');
  const props=PropertiesService.getUserProperties(),key='nt22.swap.'+x.id;
  const swap=JSON.parse(props.getProperty(key)||'null');
  if(!swap||swap.id!==x.id||swap.rev!==x.rev||(swap.owner??'')!==(pref_().data?.number??''))throw Error('A troca ou o perfil mudou. Atualiza a página.');
  const id=calendar_(),recent={};
 const get=m=>recent[m]||(recent[m]=events_(id,m));
 const review=inspectSwap_(swap,get);
 const target=swap.pending==='give'?null:cleanupTarget_(swap,review,listSwaps(),false,x.part);
 if(x.part){
  if(!target||!['M','T','N'].includes(x.part)||target.row.k.length!==2||!target.row.k.includes(x.part))throw Error('Não foi possível separar este turno. Revê a escala.');
  const {row,k}=target,day=swap.restore.days[0],other=row.k.replace(x.part,'');
  const old=day.before.find(r=>r.k===other&&!r.locked&&r.id===row.id);
  const times=pref_().data?.times?.[other]||({M:['08:00','15:30'],T:['15:00','23:00'],N:['22:30','08:30']})[other];
  target.retain=k===other;
  target.onlyDrop=k.length===2||!old;
  if(target.retain&&(review.state.slice(1).some(d=>d.changed)||day.before.some(r=>r.id===row.id&&r.k!==x.part)))throw Error('Revê primeiro as outras alterações desta troca.');
  if(x.action==='restore'&&(target.retain||target.onlyDrop))throw Error('Usa a remoção parcial.');
  const note=(row.note||'').split('\n').filter(line=>target.retain?line.startsWith(other+' · Troca com '):!line.startsWith(k+' · Troca com ')).join('\n');
  target.keep=old?{...old,v:row.v}:{...row,k:other,a:row.k[0]===other?row.a:times[0],b:row.k[1]===other?row.b:times[1],note};
  if(target.retain&&x.action==='drop'){
   day.before=day.before.filter(r=>r.id!==row.id);
   const months=restorePlanForImpact_(swap.restore,get,target);
   swap.impact=impact_(id,months);
  }
 }
 if(x.action==='drop'||x.action==='cleanup'){
  const drop=x.action==='drop';
  if((drop?!target:!review.blocked||target)||review.stamp!==x.stamp)throw Error('A escala mudou. Atualiza a página e volta a verificar a troca.');
  if(!/^20\d\d-(0[1-9]|1[012])$/.test(x.month))throw Error('Mês inválido.');
  get(x.month);get(shiftMonth_(x.month,-1));
  if(drop){
   const {row,keep,m}=target;
   const before=get(m),after=before.filter(r=>r.id!==row.id);
   if(keep)after.push(keep);
   const changes=[],removals=[];
   prepare_(id,keep?googleColors_():{}, {m,before,after},changes,removals);
   const ops=changes.concat(removals);
   if(ops.length!==1)throw Error('Não foi possível isolar o turno recebido.');
   ops[0]();
   try{
    recent[m]=events_(id,m);
    const current=recent[m].filter(r=>r.id===row.id);
    if(swapSignature_(current)!==swapSignature_(keep?[keep]:[]))throw Error();
   }catch(e){throw Error('A alteração foi enviada. Confirma o calendário antes de repetir. O registo foi mantido.')}
  }
  if(drop&&target.retain){
   const day=swap.restore.days[0];
   day.after=recent[day.m].filter(r=>r.d===day.d);
   swap.rev++;swap.modified=Date.now();
   props.setProperty(key,JSON.stringify(swap));
   return {retained:true,dropped:true,result:recent,list:listSwaps()}
  }
  props.deleteProperty(key);
  return {cleaned:true,dropped:drop,result:recent,list:listSwaps()}
 }
 if(x.action==='restore'&&(review.blocked||review.stamp!==x.stamp))throw Error('A escala mudou. Abre a troca de novo.');
 if(review.blocked||x.action==='preview')return {...review,target,preview:true};
 if(x.action!=='restore')throw Error('Ação inválida. Atualiza a página.');
 const months=restorePlan_(swap.restore,get);

  const changes=[],removals=[],palette=googleColors_();
  for(const month of months)prepare_(id,palette,month,changes,removals);
  const result={};
  try{
   for(const op of changes.concat(removals))op();
   for(const month of months)result[month.m]=events_(id,month.m);
   for(const t of swap.restore.days)if(swapSignature_(result[t.m].filter(r=>r.d===t.d))!==swapSignature_(t.before))throw Error('Confirma os dias da troca.');
   props.deleteProperty(key)
  }catch(e){throw Error('Reposição interrompida. Pode haver alterações parciais. Atualiza a página e verifica os dias antes de continuar. '+e.message)}
  return {result,list:listSwaps()}
 })
}
function restorePlanForImpact_(snap,get,target){
 return [...new Set(snap.days.map(d=>d.m))].map(m=>{
  const days=snap.days.filter(d=>d.m===m);
  const after=get(m).map(r=>m===target.m&&r.id===target.row.id?target.keep:r);
  const before=after.filter(r=>!days.some(d=>d.d===r.d)).concat(...days.map(d=>d.before));
  return {m,before,after}
 })
}
function cleanupTarget_(swap,review,list,local=false,part=''){
 const snap=swap.restore,t=snap?.days?.[0],k=snap?.incoming;
 if(!snap?.ready||!t||!k||!review.state.length)return null;
 const matches=t.after.filter(r=>r.k.includes(k)&&r.note?.includes('Troca com '));
 if(matches.length!==1)return null;
 const expected=matches[0];
 if(expected.locked||(!local&&!expected.id))return null;
 const same=(a,b)=>a.id===b.id&&swapSignature_([a])===swapSignature_([b]);
 const live=review.state[0].rows.filter(r=>same(r,expected)||(part&&expected.k===k&&k.length===1&&r.k.length===2&&r.k.includes(k)&&r.id===expected.id&&!r.locked&&r.note===expected.note));
 if(live.length!==1)return null;
 const row=live[0];
 if(list.some(x=>x.id!==swap.id&&x.restore?.days?.some(d=>d.date===t.date&&d.after.some(r=>r.id&&r.id===row.id&&r.v===row.v))))return null;
 const keep=null;
 if(t.before.some(r=>r.id===row.id&&r.k===row.k))return null;
 return {row,keep,k,m:t.m,date:t.date}
}
