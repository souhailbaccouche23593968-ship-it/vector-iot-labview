const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
global.DashboardSim=require('./engine.js');
const VirtualLink=require('./flow.js');
const context={document:{body:{dataset:{source:'labview'}}},VirtualLink,itineraries:VirtualLink.routes,DashboardSim,performance};
vm.runInNewContext(fs.readFileSync(__dirname+'/bridge.js','utf8')+'\nthis.Bridge=LabLink;',context);
test('Lecture des données externes sans moteur de simulation local',()=>{
  const b=new context.Bridge();
  assert.equal(b.current,null);assert.equal(b.engine,null);
  const v=new DashboardSim();v.step(3);v.dispatch('START');v.dispatch('ACCEL');
  const sample={source:'LabVIEW',version:'essai unitaire',running:true,seq:100,values:v.step(3)};
  b.accept(sample);assert.equal(b.current.speed,v.speed);
  assert.equal(b.current.trip.distance,0);assert.equal(b.current.state,'RUN');
  assert.throws(()=>b.accept(sample));
  assert.throws(()=>b.accept({...sample,seq:101,values:{}}));
  assert.throws(()=>b.accept({...sample,seq:102,source:'autre'}));
  b.accept({...sample,seq:103,values:v.step(1)});
  assert.ok(b.current.trip.distance>0);
  b.setOnline(false);const frame=b.current;b.tick();assert.equal(b.current,frame);
  assert.equal(b.total,2);assert.equal(b.online,false);
});
test('Profil perturbé, délai, pertes, messages prioritaires et changement de profil',()=>{
  const b=new VirtualLink();b.startDemo();b.profile('rough');
  const before=b.seq;b.tick(2);
  assert.equal(b.seq-before,10);assert.equal(b.lost,2);assert.equal(b.pending.length,2);
  assert.equal(b.seq,b.total+b.lost+b.pending.length);
  assert.ok(Math.abs(b.current.received-b.current.at-.4)<1e-6);
  b.send('STOP');b.flush();assert.equal(b.current.state,'READY');assert.equal(b.pending.length,0);
  b.tick(.5);assert.equal(b.current.state,'READY');
  b.profile('eco');const s=b.seq;b.tick(5);assert.equal(b.seq-s,5);
  assert.equal(b.seq,b.total+b.lost);
});
test('Quatre parcours, régulation et reprise en main',()=>{
 const b=new VirtualLink();b.startDemo();
 for(const id of Object.keys(VirtualLink.routes)){
    b.send('ROUTE',id);b.flush();assert.equal(b.current.trip.distance,0);
    b.tick(12);assert.ok(b.current.trip.distance>0);assert.equal(b.current.trip.route,id);
    assert.ok(b.current.trip.used>0);assert.ok(b.current.trip.average>0);
 }
 b.send('CRUISE',90);b.tick(20);assert.ok(Math.abs(b.current.speed-90)<.01);
 b.send('BRAKE');b.flush();assert.equal(b.current.cruise,0);assert.equal(b.current.demand,-1);
 b.send('INPUT',{pressure:1.5,voltage:11});b.flush();
 assert.ok(b.current.warnings.tyre&&b.current.warnings.battery);
});
test('Le lanceur change seulement la source du document et ne remplace aucun style',()=>{
 const doc=fs.readFileSync(__dirname+'/../index.html','utf8');
 assert.equal(doc.split('data-source="demo"').length,2);
 assert.ok(doc.includes('<body data-source="demo">'));
});

test('Les noms utilisés par la passerelle correspondent aux commandes et indicateurs du VI',()=>{
 const labels=JSON.parse(fs.readFileSync(__dirname+'/commandes.json','utf8'));
 const cs=fs.readFileSync(__dirname+'/../Passerelle.cs','utf8');
 const keys=new Set(Array.from(cs.matchAll(/(?:[BN]\(|label=)"([^"]+)"/g),m=>m[1]));
 assert.ok(keys.size>=23);
 for(const key of keys)assert.ok(labels.includes(key),key);
});
test('Lecture de la trame issue du VI de démonstration',()=>{
 const sample=JSON.parse(fs.readFileSync(__dirname+'/../Exemple_mesure_LabVIEW.json','utf8'));
 const b=new context.Bridge();
 b.accept(sample);
 assert.equal(b.current.state,'RUN');
 assert.equal(b.current.gear,5);
 assert.equal(b.current.speed,sample.values.speed);
 assert.ok(Math.abs(b.current.time0100-11.96)<.001);
});
