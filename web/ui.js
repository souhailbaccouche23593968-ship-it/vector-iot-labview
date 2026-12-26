const fmt=(v,n=0)=>v.toFixed(n).replace('.',',');
const pressed=(id,flag)=>el(id).setAttribute('aria-pressed',String(flag));
const timeFormat=new Intl.DateTimeFormat('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
let bus=nativeMode?new LabLink():new VirtualLink(),page='home',epoch=Date.now(),lastEvent,copyTimer;
if(!nativeMode)bus.startDemo();
epoch-=bus.elapsed*1000;
const time=t=>timeFormat.format(new Date(epoch+t*1000));
const stamp=f=>new Date(epoch+f.at*1000).toISOString();
const labels={INIT:'Initialisation',SPLASH:'Test en cours',READY:'Prêt',RUN:'En marche',FAULT:'Défaut moteur',SHUTDOWN:'Arrêté',ERROR:'Erreur'};
function events(force=false){
  if(!force&&lastEvent===bus.logs[0])return;
  lastEvent=bus.logs[0];
  const icons={state:'check',cmd:'sliders',link:'wifi',warn:'warning'};
  const row=e=>'<li class="event" data-type="'+e.type+'">'+icon(icons[e.type])+'<span>'+escapeText(e.message)+'</span><time>'+time(e.at)+'</time></li>';
  el('brief').innerHTML=bus.logs.slice(0,4).map(row).join('');
  if(page==='log'){
    const type=el('filter').value;
    el('journal').innerHTML=bus.logs.filter(e=>type==='all'||e.type===type).map(row).join('')||'<li class="muted">Aucun événement pour ce filtre.</li>';
  }
}
function metric(id,value,unit){el(id).innerHTML=value+' <small>'+unit+'</small>'}
function range(id,value,unit){
  const control=el(id);
  control.value=value;
  control.style.setProperty('--level',value*100/control.max+'%');
  el(id==='sensor'?'sensorVal':'fuelValue').textContent=value+' '+unit;
  control.setAttribute('aria-valuetext',value+' '+unit);
}
function drive(f){
  const fault=f.state==='FAULT',run=f.state==='RUN';
  const w=f.warnings;
  speedGauge(f.speed); rpmGauge(f.rpm);
  el('state').textContent=f.state;
  el('state').dataset.mode=f.state;
  el('description').textContent=f.cruise?'Régulé à '+f.cruise+' km/h':labels[f.state];
  el('gear').textContent=f.gear||'N';
  metric('fuel',fmt(f.fuel),'%');metric('temp',fmt(f.temp,Number.isInteger(f.temp)?0:1),'°C');
  metric('distance',fmt(f.distance,2),'km');
  metric('chrono',f.captured||f.time0100?fmt(f.time0100,2):'—','s');
  el('fuelBar').style.width=f.fuel+'%';el('tempBar').style.width=f.temp/1.4+'%';
  el('fuelBar').style.background=w.fuel?'var(--amber)':'';
  el('tempBar').style.background=w.temp?'var(--red)':'';
  const warnings=Object.keys(VirtualLink.names).filter(k=>w[k]).map(k=>VirtualLink.names[k]);
  if(fault&&!warnings.length)warnings.push('Acquittement requis');
  const health=warnings.length?'<span class="warn">'+icon('warning')+warnings.join(' · ')+'</span>':'<span>'+icon('check')+'Aucune alerte</span>';
  if(el('health').dataset.msg!==health){el('health').dataset.msg=health;el('health').innerHTML=health}
  const ended=f.state==='SHUTDOWN';
  el('drive').disabled=locked();
  el('demo').disabled=!bus.online||!run;
  el('demo').checked=f.demo;
  el('power').classList.toggle('on',run||fault);
  el('powerLabel').textContent=ended?'Simulation terminée':run||fault?'Arrêter le moteur':f.state==='READY'?'Démarrer le moteur':'Initialisation…';
  el('power').disabled=!(run||fault||f.state==='READY');
  el('accel').disabled=el('brake').disabled=!run;
  pressed('accel',!f.demo&&f.demand===1);
  pressed('brake',!f.demo&&f.demand===-1);
  el('fault').hidden=!fault;
  el('ack').disabled=w.temp||f.fuel<=0;
  el('faultText').textContent=[w.temp?'Baissez la température sous 110 °C.':'',f.fuel<=0?'Remplissez le réservoir dans les réglages.':'',!el('ack').disabled?'Défaut corrigé. Vous pouvez reprendre la conduite.':''].filter(Boolean).join(' ');
  for(const id of ['seatbelt','doorClosed','abs','brakeSwitch'])el(id).checked=f.inputs[id];
  if(!editing)range('sensor',f.inputs.tempSensor,'°C');
  el('sensorVal').classList.toggle('warn',w.temp);
  for(const side of ['left','right']){
    const on=side==='left'?f.inputs.direction<-.5:f.inputs.direction>.5;
    pressed(side,on);
    el(side).disabled=locked();
    el('lamp'+side[0].toUpperCase()).classList.toggle('blink',on&&bus.online&&!ended);
  }
  document.querySelector('.vehicle').classList.toggle('braking',f.demand<0&&!w.brakeLight);
}
function packet(f){
  return {source:nativeMode?'LabVIEW 2015 - Main_60_Connecte.vi':'Simulation navigateur',vehicule_simule:true,sequence:f.nativeSeq||f.seq,horodatage:stamp(f),etat:f.state,code:f.stateCode,
    vitesse_kmh:+f.speed.toFixed(2),regime_tr_min:Math.round(f.rpm),rapport:f.gear,
    moteur_C:f.temp,liquide_C:f.coolant,carburant_pct:+f.fuel.toFixed(2),distance_km:+f.distance.toFixed(3),
    temps_0_100_s:f.captured?+f.time0100.toFixed(2):null,parcours:itineraries[f.trip.route].name,
    profil:f.network,capteur_C:f.inputs.tempSensor,ceinture:f.inputs.seatbelt,porte_fermee:f.inputs.doorClosed,abs:f.inputs.abs,contact_feu:f.inputs.brakeSwitch,
    ...(nativeMode?{}:{batterie_V:f.inputs.voltage,pneu_bar:f.inputs.pressure,retard_ms:Math.round((f.received-f.at)*1000)}),
    alertes:Object.keys(VirtualLink.names).filter(k=>f.warnings[k]).map(k=>VirtualLink.names[k]),
    clignotant:f.inputs.direction<-.5?'gauche':f.inputs.direction>.5?'droite':'aucun'};
}
function telemetry(f){
  el('connected').textContent=f.state==='SHUTDOWN'?'Session terminée':bus.online?'En ligne · simulé':'Liaison coupée';
  el('connected').classList.toggle('alarm',!bus.online);
  if(nativeMode){
    el('connected').textContent=!bus.ready?'Hors ligne':bus.running?'VI actif':'VI arrêté';
    el('connected').classList.toggle('alarm',!bus.ready||!bus.running);
  }
  const stats=nativeMode?[['Source','LabVIEW '+bus.version],['Passerelle','ActiveX · HTTP local'],['N° de lecture',f.nativeSeq],['Trames reçues',bus.total]]:
    [['Cadence cible',1/networks[bus.network].interval+' Hz + événements'],['Trames reçues',bus.total],['Perdues ou remplacées',bus.lost],['En transit',bus.pending.length],['Délai simulé',Math.round((f.received-f.at)*1000)+' ms']];
  el('stats').innerHTML=stats.concat([['Dernière réception',time(f.received)],['Liquide de refroidissement',fmt(f.coolant,1)+' °C']]).map(([k,v])=>'<dt>'+k+'</dt><dd>'+escapeText(v)+'</dd>').join('');
  el('network').disabled=locked();
  el('review').disabled=bus.records.length<2;
  el('states').innerHTML=DashboardSim.states.map(s=>'<b class="'+(s===f.state?'current':'')+'">'+s+'</b>').join('');
  el('json').textContent=JSON.stringify(packet(f),null,2);
  el('rows').innerHTML=bus.records.slice(-10).reverse().map(s=>'<tr>'+[s.nativeSeq||s.seq,time(s.at),s.state,fmt(s.speed,1),fmt(s.rpm),s.gear||'N',fmt(s.temp,1),fmt(s.coolant,1),fmt(s.fuel,1)+' %',fmt(s.distance,3)+' km'].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('');
}
function render(force=false){
  el('clock').textContent=timeFormat.format(new Date());
  if(nativeMode){
    nativeStatus();
    if(!bus.current)return;
  }
  const ended=bus.current.state==='SHUTDOWN';
  if(!nativeMode){
  el('stale').hidden=bus.online&&!ended;
  el('restore').hidden=ended;
  el('link').disabled=ended;
  if(ended)el('staleMsg').textContent='Simulation terminée. Cliquez sur Réinitialiser pour recommencer.';
  if(!bus.online)el('staleMsg').textContent='Liaison coupée · mesures figées depuis '+Math.floor(bus.elapsed-bus.current.at)+' s. Le véhicule continue sa simulation.';
  el('linkLabel').textContent=ended?'Session terminée':bus.online?'Liaison simulée':'Liaison coupée';
  pressed('link',bus.online&&!ended);
  }
  events(force);
  extras(bus.current);
  if(page==='home'){drive(bus.current);plot()}
  if(page==='data')telemetry(bus.current);
}
function send(cmd,value){
  if(nativeMode){
    if(cmd==='INPUT')return bus.write(value);
    if(cmd==='ROUTE')bus.resetTrip(value);
    return;
  }
  bus.send(cmd,value);bus.flush();render()
}
function switchPage(name){
  page=name;
  document.querySelectorAll('[data-page]').forEach(b=>{
    const active=b.dataset.page===name;
    if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    el(b.dataset.page).hidden=!active;
  });
  el('title').textContent={home:'Tableau de bord',trip:'Suivi du trajet',diag:'Diagnostic',data:'Télémétrie',log:'Événements'}[name];
  window.scrollTo(0,0);
  render(true);
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>switchPage(b.dataset.page));
el('all').onclick=()=>switchPage('log');
el('filter').onchange=()=>events(true);
el('help').onclick=()=>el('guide').showModal();
el('quit').onclick=()=>send('QUIT');
el('advanced').onclick=()=>{range('fuelSlider',Math.round(bus.current.fuel),'%');el('options').showModal()};
el('link').onclick=el('restore').onclick=()=>{bus.setOnline(!bus.online);render(true)};
el('power').onclick=()=>send(bus.current.state==='READY'?'START':'STOP');
for(const b of ['accel','brake','ack'])el(b).onclick=()=>send(b.toUpperCase());
for(const b of ['seatbelt','doorClosed','abs','brakeSwitch'])el(b).onchange=()=>send('INPUT',{[b]:el(b).checked});
el('demo').onchange=()=>send('DEMO',el('demo').checked);
el('sensor').oninput=()=>{
  if(nativeMode){editing=true;range('sensor',+el('sensor').value,'°C')}
  else send('INPUT',{tempSensor:+el('sensor').value});
};
el('sensor').onchange=()=>{editing=false;if(nativeMode)send('INPUT',{tempSensor:+el('sensor').value})};
el('fuelSlider').oninput=()=>{
  const fuel=+el('fuelSlider').value;
  range('fuelSlider',fuel,'%');send('INPUT',{fuel});
};
el('left').onclick=()=>send('INPUT',{direction:bus.current.inputs.direction<-.5?0:-1});
el('right').onclick=()=>send('INPUT',{direction:bus.current.inputs.direction>.5?0:1});
el('reset').onclick=()=>{
  if(nativeMode){bus.next=0;bus.setOnline(true);render();return}
  bus=new VirtualLink();epoch=Date.now();el('filter').value='all';pointer=null;
  el('network').value='normal';el('target').value=90;el('target').oninput();
  el('range').value='30';pressed('showSpeed',true);pressed('showRpm',true);switchPage('home');
};
el('csv').onclick=()=>{
  const keys=Object.keys(packet(bus.current));
  const csv=[keys.join(';'),...bus.records.map(f=>Object.values(packet(f)).map(v=>typeof v==='number'?String(v).replace('.',','):Array.isArray(v)?v.join(' | '):v??'').join(';'))].join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  a.download=nativeMode?'Vector_IoT_LabVIEW.csv':'Vector_IoT_simulation.csv';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
};
el('copy').onclick=async()=>{
  const value=el('json').textContent;
  let success=false;
  try{await navigator.clipboard.writeText(value);success=true}catch{
    const tmp=document.createElement('textarea');tmp.value=value;document.body.append(tmp);tmp.select();
    try{success=document.execCommand('copy')}catch{}tmp.remove();
  }
  if(!success)window.prompt('Copiez cette trame avec Ctrl+C.',value);
  clearTimeout(copyTimer);
  el('copy').textContent=success?'Trame copiée':'Copier le JSON';
  copyTimer=setTimeout(()=>el('copy').textContent='Copier le JSON',1900);
};
new ResizeObserver(()=>{if(page==='home')plot()}).observe(el('plot'));
let previous=performance.now(),refresh=previous;
initCockpit();
if(nativeMode){bus.poll();setInterval(()=>bus.poll(),200)}
render(true);
setInterval(()=>{
  const now=performance.now(),dt=Math.min(.5,(now-previous)/1000);
  previous=now;
  bus.tick(dt);
  if(now-refresh>=190){render();refresh=now}
},40);


