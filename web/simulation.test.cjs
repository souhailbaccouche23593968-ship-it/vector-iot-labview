const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
global.DashboardSim=require('./engine.js');
const VirtualLink=require('./flow.js');
function start(){
 const e=new DashboardSim();e.step(2.5);e.dispatch('START');return e
}
test('Sept états et démarrage',()=>{
 const e=new DashboardSim();
 assert.equal(DashboardSim.states.length,7);
 assert.equal(e.snapshot().stateCode,0);
 assert.equal(e.step(.1).state,'SPLASH');
 assert.equal(e.step(2.4).state,'READY');
 assert.equal(e.dispatch('START').state,'RUN');
 assert.equal(e.dispatch('STOP').state,'READY');
 assert.equal(e.dispatch('QUIT').state,'SHUTDOWN');
 assert.equal(e.dispatch('START').state,'SHUTDOWN');
 assert.equal(e.dispatch('RESET').state,'INIT');
});
test('Accélération, quatre passages, temps et freinage',()=>{
 const e=start();e.dispatch('ACCEL');
 let shifts=0,last=1;
 for(let j=0;j<600;j++){let frame=e.step(.02);if(frame.gear>last)shifts++;last=frame.gear}
 assert.equal(shifts,4);assert.ok(Math.abs(e.snapshot().time0100-11.96)<.001);
 assert.ok(e.snapshot().captured);
 assert.equal(e.step(90).speed,240);
 e.dispatch('BRAKE');assert.equal(e.step(20).speed,0);
 assert.ok(e.snapshot().distance>0);
});
test('Défaut de température, acquittement et réserve',()=>{
 const e=start();
 assert.equal(e.updateInputs({tempSensor:109}).state,'RUN');
 assert.equal(e.updateInputs({tempSensor:110}).state,'FAULT');
 assert.equal(e.dispatch('ACK').state,'FAULT');
 e.updateInputs({tempSensor:85});
 assert.equal(e.dispatch('ACK').state,'RUN');
 assert.ok(e.updateInputs({fuel:10}).warnings.fuel);
 assert.equal(e.updateInputs({fuel:0}).state,'FAULT');
 assert.equal(e.dispatch('ACK').state,'FAULT');
 e.updateInputs({fuel:20});assert.equal(e.dispatch('ACK').state,'RUN');
});
test('Capteurs et indépendance des trames',()=>{
 const e=start(),s=e.updateInputs({doorClosed:false,seatbelt:false,abs:false,brakeSwitch:false,direction:1});
 assert.ok(s.warnings.door&&s.warnings.seatbelt&&s.warnings.abs&&s.warnings.brakeLight&&s.warnings.right&&!s.warnings.left);
 s.inputs.abs=true;assert.equal(e.snapshot().inputs.abs,false);
 assert.equal(e.updateInputs({direction:-1}).warnings.left,true);
});
test('Coupure de liaison, état figé, reconnexion et interruption de la courbe',()=>{
 const b=new VirtualLink();b.startDemo();
 assert.ok(b.current.speed>0&&b.current.demo);
 assert.ok(b.current.captured&&Math.abs(b.current.time0100-11.96)<.001);
 b.setOnline(false);const f=b.current,num=b.total;
 b.send('STOP');for(let k=0;k<20;k++)b.tick(.2);
 assert.equal(b.current,f);assert.equal(b.total,num);assert.ok(b.engine.distance>f.distance);
 assert.equal(b.engine.state,'RUN');b.setOnline(true);
 assert.ok(b.current.at>f.at);assert.ok(b.current.segment>f.segment);assert.equal(b.seq-b.total,20);
});
test('File de commandes et bornes de mémoire',()=>{
 const b=new VirtualLink();b.startDemo();
 b.send('STOP');b.send('START');b.send('ACCEL');b.flush();
 assert.ok(!b.demo&&b.current.demand===1);
 for(let i=0;i<750;i++){b.send('INPUT',{abs:i%2===1});b.tick(.2)}
 assert.equal(b.logs.length,200);assert.ok(b.records.length<=1500);
 assert.ok(b.current.at-b.records[0].at<120.01);
});
test('Tous les identifiants HTML nécessaires sont présents dans la livraison',()=>{
 const source=fs.readFileSync(__dirname+'/../index.html','utf8');
 const html=source.split('<script>')[0],ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const [,key] of source.matchAll(/el\('([A-Za-z0-9]+)'\)/g))assert.ok(ids.includes(key),key);
 assert.ok(!source.includes('<script src=')&&!source.includes('rel="stylesheet"'));
 assert.ok(source.includes("connect-src 'self'"));
});
