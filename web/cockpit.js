let editing=false,showMap=true,previousPath='',reviewFrames=[],playAt=0,playTimer=null;
const escapeText=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const locked=()=>!bus.online||!bus.current||bus.current.state==='SHUTDOWN'||(nativeMode&&(!bus.ready||!bus.running||bus.writing));
const roads={
 mix:'M171 314L171 252 131 164Q124 144 143 136L283 73Q320 57 360 69L604 153Q670 182 614 219L540 273Q528 280 507 280L171 314Z',
 city:'M171 314L171 251 118 135 220 89 248 151 310 125 339 188 271 219 297 275 258 306Z',
 highway:'M76 296L260 279C351 271 401 263 468 226L643 115Q709 67 615 57L441 52Q411 52 395 72L360 119Q342 144 307 146Q271 148 237 174L76 276Q60 292 76 296Z',
 hills:'M383 297L467 274Q544 244 552 215T604 184Q668 191 672 141T614 105L509 141Q457 168 475 188T420 228Q324 247 355 215T307 176Q265 174 285 213L327 292Q340 317 383 297Z'
};
const checks=[
 ['temp','Moteur','tempSensor',115,85,150,75,220,68],
 ['door','Portière','doorClosed',false,true,137,166,158,176],
 ['seatbelt','Ceinture','seatbelt',false,true,134,223,198,207],
 ['abs','ABS','abs',false,true,127,281,154,262],
 ['brakeLight','Feu de frein','brakeSwitch',false,true,314,318,254,313],
 ['fuel','Réservoir','fuel',8,74,311,231,262,247],
 ['tyre','Pneu AV','pressure',1.5,2.4,311,110,287,96],
 ['battery','Batterie','voltage',11.3,13.8,311,46,248,79]
];
function val(f,key){
 const i=f.inputs;
 return {temp:fmt(f.temp,1)+' °C',door:i.doorClosed?'Fermée':'Ouverte',seatbelt:i.seatbelt?'Attachée':'Détachée',
    abs:i.abs?'Actif':'Inactif',brakeLight:i.brakeSwitch?'Contact actif':'Contact coupé',fuel:fmt(f.fuel,1)+' %',
    tyre:typeof i.pressure==='number'?fmt(i.pressure,1)+' bar':'',battery:typeof i.voltage==='number'?fmt(i.voltage,1)+' V':''}[key]
}
function clockSpan(s){return [Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(x=>String(x).padStart(2,'0')).join(':')}
function nativeStatus(){
  const stale=!bus.ready||!bus.online||!bus.running;
  el('sourceName').textContent=bus.ready?'LabVIEW '+bus.version:'LabVIEW · en attente';
  el('linkLabel').textContent=!bus.online?'Lecture suspendue':bus.ready?(bus.running?'VI connecté':'VI arrêté'):'VI indisponible';
  el('link').title='Suspendre ou reprendre la lecture du VI';
  el('link').disabled=!!bus.writing;
  pressed('link',bus.online);
  el('labStatus').hidden=!stale&&!bus.writeError;
  el('labStatus').textContent=(bus.onlineNote||bus.writeError||'')+(stale&&bus.current?' · Dernière lecture '+time(bus.current.at):'');
  el('nativeVersion').textContent=bus.ready?'LabVIEW '+bus.version+' · Main_60_Connecte.vi · '+bus.total+' lectures reçues.':bus.onlineNote;
  document.body.classList.toggle('waiting',!bus.current);
  document.body.classList.toggle('noSignal',stale);
  el('connectTitle').textContent=bus.ready?'VI relié':'Connexion';
  el('brakeSwitch').disabled=locked();
  el('reset').disabled=!!bus.writing;
}
function initCockpit(){
  el('connect').onclick=()=>el('connection').showModal();
  el('mini').onclick=()=>{showMap=true;render(true)};
  el('curves').onclick=()=>{showMap=false;render(true)};
  el('expand').onclick=()=>switchPage('trip');
  el('clearTrip').onclick=()=>send('ROUTE',bus.current.trip.route);
  el('network').onchange=()=>{bus.profile(el('network').value);render(true)};
  el('autodrive').onclick=()=>send('DEMO',!bus.demo);
  el('regulate').onclick=()=>send('CRUISE',bus.cruise?0:+el('target').value);
  el('target').oninput=()=>{
    const v=Number(el('target').value);
    el('setpoint').textContent=v+' km/h';el('target').style.setProperty('--level',(v-30)+'%');
  };
  el('target').oninput();el('target').onchange=()=>{if(bus.cruise)send('CRUISE',+el('target').value)};
  el('routes').innerHTML=Object.entries(itineraries).map(([key,r])=>'<button data-id="'+key+'"><b>'+r.name+'</b><small>'+fmt(r.km,1)+' km</small></button>').join('');
  for(const btn of el('routes').children)btn.onclick=()=>send('ROUTE',btn.dataset.id);
  if(nativeMode){
    el('sensor').max=120;el('inputTitle').textContent='Entrées LabVIEW';
    document.querySelector('footer').textContent='VECTOR IoT · Acquisition LabVIEW · Véhicule simulé';
    el('resetText').textContent='Reconnecter';
    el('dataSource').textContent='Lecture du VI Main_60_Connecte.vi sur ce PC. La passerelle interroge les indicateurs LabVIEW via ActiveX. Le navigateur demande une lecture toutes les 200 ms.';
    el('diagSource').textContent='Les tests écrivent dans les entrées du VI. Utilisez ACK sur la face avant une fois la cause du défaut corrigée.';
    el('diagSource').parentNode.querySelector('h2').textContent='Capteurs du VI';
    el('repair').hidden=true;
    el('reset').title='Relancer la lecture sans réinitialiser LabVIEW';
    el('linkLabel').textContent='Connexion au VI';
    el('data').querySelector('h2').innerHTML=icon('plug')+'Passerelle LabVIEW';
  }
  const shown=checks.filter(([key])=>!nativeMode||!['battery','tyre'].includes(key));
  el('sensorPins').innerHTML=shown.map(([key,name,,,,x,y,a,b])=>'<g id="pin-'+key+'"><path d="M'+x+' '+y+'L'+a+' '+b+'" stroke="currentColor" stroke-width="1.5"/><circle cx="'+a+'" cy="'+b+'" r="6" fill="currentColor" stroke="#101e28" stroke-width="2"/><text x="'+(x+(x<220?-6:6))+'" y="'+(y+5)+'" text-anchor="'+(x<220?'end':'start')+'" fill="currentColor">'+name+'</text></g>').join('');
  el('checks').innerHTML=shown.map(([key,name])=>'<div class="check" id="check-'+key+'"><span><b></b>'+name+'</span><strong></strong><button></button></div>').join('');
  for(const [key,name,prop,fail,pass] of shown){
    const btn=el('check-'+key).querySelector('button');
    if(nativeMode&&key==='fuel'){btn.hidden=true;continue}
    btn.onclick=()=>send('INPUT',{[prop]:triggered(bus.current,key)?pass:fail});
  }
  el('repair').onclick=()=>{
    const patch={};
    for(const [key,,field,,ok] of checks)if(triggered(bus.current,key))patch[field]=ok;
    if(Object.keys(patch).length)send('INPUT',patch);
  };
  el('diagAck').onclick=()=>send('ACK');
  el('review').onclick=()=>{stopPlay();reviewFrames=bus.records.slice();el('seek').max=reviewFrames.length-1;review(0);el('replay').showModal()};
  el('seek').oninput=()=>{stopPlay();review(+el('seek').value)};
  el('replay').onclose=stopPlay;
  el('play').onclick=()=>{
    if(playTimer!==null){stopPlay();return}
    if(playAt===reviewFrames.length-1)review(0);
    el('play').textContent='Pause';
    let cursor=reviewFrames[playAt].at,prev=performance.now();
    playTimer=setInterval(()=>{
      const now=performance.now();cursor+=(now-prev)/1000*Number(el('pace').value);prev=now;
      while(playAt<reviewFrames.length-1&&reviewFrames[playAt+1].at<=cursor)playAt++;
      review(playAt);
      if(playAt===reviewFrames.length-1)stopPlay();
    },80);
  };
}
function stopPlay(){clearInterval(playTimer);playTimer=null;el('play').textContent='Lire'}
function review(index){
  playAt=index;const f=reviewFrames[index],end=reviewFrames.length-1;
  el('seek').value=index;el('seek').style.setProperty('--level',100*index/Math.max(1,end)+'%');
  el('elapsed').textContent=time(f.at)+' · '+(index+1)+' / '+(end+1);
  const alerts=Object.keys(VirtualLink.names).filter(k=>f.warnings[k]).map(k=>VirtualLink.names[k]);
  el('replayFrame').innerHTML='<b>'+f.state+' · '+fmt(f.speed,1)+' km/h</b><br>'+fmt(f.rpm)+' tr/min · '+fmt(f.temp,1)+' °C · '+fmt(f.distance,2)+' km<br><span class="warn">'+(alerts.join(' · ')||'Aucune alerte')+'</span>';
}
function drawMap(f){
  const t=f.trip,r=itineraries[t.route],map=el('roadMap'),place=el(page==='home'?'smallMap':'bigMap');
  if(map.parentNode!==place)place.appendChild(map);
  const path=el('track');
  if(previousPath!==t.route){
    previousPath=t.route;
    path.setAttribute('d',roads[t.route]);el('passed').setAttribute('d',roads[t.route]);
    const start=path.getPointAtLength(0);
    el('startPin').setAttribute('transform','translate('+start.x+' '+start.y+')');
  }
  const fraction=(t.distance%r.km)/r.km,length=path.getTotalLength(),pos=path.getPointAtLength(length*fraction);
  const next=path.getPointAtLength((length*fraction+2)%length);
  const angle=Math.atan2(next.y-pos.y,next.x-pos.x)*180/Math.PI;
  el('pin').setAttribute('transform','translate('+pos.x+' '+pos.y+') rotate('+angle+')');
  el('passed').setAttribute('stroke-dasharray',100*fraction+' 100');
  el('summary').innerHTML='<strong>'+r.name+'</strong><span>Tour '+(t.laps+1)+' · '+fmt(fraction*100)+' %</span><div class="bar"><b style="width:'+fraction*100+'%"></b></div><span>'+fmt(t.distance,2)+' km · '+clockSpan(t.duration)+'</span><small>Parcours fictif</small>';
  if(page!=='trip')return;
  el('routeTitle').textContent=r.name;el('routeMode').textContent=nativeMode?'LabVIEW':f.demo?'Démo':f.cruise?'Régulateur':'Manuel';
  el('progressTitle').textContent='Tour '+(t.laps+1)+' · '+fmt(fraction*r.km,2)+' / '+fmt(r.km,1)+' km';
  el('routeBar').style.width=fraction*100+'%';
  el('tripStats').innerHTML=[['Vitesse',fmt(f.speed)+' km/h'],['Durée',clockSpan(t.duration)],['Moyenne',fmt(t.average)+' km/h'],['Maximum',fmt(t.peak)+' km/h']].map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('');
  for(const btn of el('routes').children){
    btn.setAttribute('aria-pressed',String(btn.dataset.id===t.route));btn.disabled=locked()||btn.dataset.id===t.route;
  }
  el('routeInfo').textContent=nativeMode?'La position utilise la distance du VI. Changer de carte redémarre le suivi local et laisse le VI intact.':r.pace+' en démo. Changer de circuit remet les statistiques du trajet à zéro.';
  el('autodrive').disabled=el('regulate').disabled=el('target').disabled=locked()||f.state!=='RUN';
  el('clearTrip').disabled=locked();
  el('autodrive').textContent=f.demo?'Passer en manuel':'Activer la démo';
  el('regulate').textContent=f.cruise?'Désactiver le régulateur':'Activer le régulateur';
  el('tripNotes').innerHTML='<span>Distance du trajet <b>'+fmt(t.distance,2)+' km</b></span>'+(nativeMode?'<span>Compteur du VI <b>'+fmt(f.distance,2)+' km</b></span>':'<span>Conso. moyenne <b>'+(t.consumption?fmt(t.consumption,1)+' L/100 km':'—')+'</b></span><span>Autonomie estimée <b>'+(t.range===null?'—':fmt(t.range)+' km')+'</b></span><small>Réservoir virtuel de 50 L · calcul après 50 m</small>');
}
function triggered(f,key){
  if(key==='temp')return f.inputs.tempSensor>=110||f.warnings.temp;
  if(key==='brakeLight')return !f.inputs.brakeSwitch;
  if(key==='door')return !f.inputs.doorClosed;
  if(key==='seatbelt')return !f.inputs.seatbelt;
  return f.warnings[key]
}
function extras(f){
  const alerts=Object.keys(VirtualLink.names).filter(k=>f.warnings[k]).map(k=>VirtualLink.names[k]);
  el('count').hidden=alerts.length===0;el('count').textContent=alerts.length;
  if(page==='home'){
    el('compact').hidden=el('expand').hidden=!showMap;
    el('plot').hidden=el('chartLegend').hidden=showMap;
    pressed('mini',showMap);pressed('curves',!showMap);
  }
  if(page==='trip'||(page==='home'&&showMap))drawMap(f);
  if(page!=='diag')return;
  let problems=0,repairable=0;
  for(const [key,name] of checks){
    const row=el('check-'+key);if(!row)continue;
    const issue=triggered(f,key);
    if(issue){problems++;if(!nativeMode||key!=='fuel')repairable++}
    el('pin-'+key).classList.toggle('issue',issue);
    row.classList.toggle('issue',issue);
    row.querySelector('strong').textContent=val(f,key);
    const button=row.querySelector('button');
    button.disabled=locked();button.textContent=issue?'Corriger':'Tester';
    button.setAttribute('aria-label',button.textContent+' · '+name);
  }
  el('diagState').textContent=f.state;el('diagState').classList.toggle('alarm',f.state==='FAULT');
  el('diagTotal').textContent=problems?problems+' à vérifier':'Aucun défaut détecté';
  el('diagTotal').classList.toggle('alarm',problems>0);
  el('diagHelp').textContent=f.state==='FAULT'?'Corrigez la température ou le niveau de carburant, puis acquittez le défaut.':alerts.length?alerts.join(' · '):'Aucun voyant d’alerte actif sur le tableau de bord.';
  el('repair').disabled=locked()||!repairable;
  el('diagAck').disabled=locked()||f.state!=='FAULT'||f.temp>=110||f.fuel<=0;
  el('why').textContent=labels[f.state];
  el('steps').innerHTML=DashboardSim.states.map((s,i)=>'<b class="'+(s===f.state?'active':'')+'">'+i+' · '+s+'</b>').join('');
}


