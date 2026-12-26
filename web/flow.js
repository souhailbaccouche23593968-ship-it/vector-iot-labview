/* Séparation entre véhicule virtuel et dernière trame reçue. */
const itineraries={
  mix:{name:'Circuit mixte',km:2.4,pace:'Variations de 60 à 120 km/h',target(t){
    t=Math.max(0,t-13);return 89+21*Math.cos(t*.36)+7*Math.sin(t*.74);
  }},
  city:{name:'Ville',km:1.2,pace:'Arrêts réguliers et reprises',target(t){
    const s=t%36;return s<10?46:s<18?28:s<24?0:s<32?50:22;
  }},
  highway:{name:'Autoroute',km:4.8,pace:'Croisière de 105 à 130 km/h',target:t=>117.5+12.5*Math.sin(t*.16)},
  hills:{name:'Montagne',km:1.8,pace:'Virages et freinages fréquents',target:t=>54+21*Math.sin(t*.51)+8*Math.cos(t*.84)}
};
const networks={
  normal:{label:'Stable',interval:.2,lag:0,loss:0},
  eco:{label:'Économique',interval:1,lag:0,loss:0},
  rough:{label:'Perturbée',interval:.2,lag:.4,loss:4}
};
class VirtualLink {
  constructor(external=false){
    this.engine=external?null:new DashboardSim();
    this.records=[];
    this.logs=[];
    this.queue=[];
    this.online=true;
    this.demo=false;
    this.elapsed=0;
    this.seq=0;
    this.segment=0;
    this.total=0;
    this.phase=0;
    this.network='normal';this.pending=[];this.probes=0;this.lost=0;
    this.cruise=0;
    if(external)return;
    this.initTrip('mix');
    this.log('link','Liaison simulée établie');
    this.publish();
  }
  initTrip(id){
    this.route=id;
    this.base=this.engine.distance;
    this.duration=0;this.peak=0;this.used=0;this.phase=0;this.laps=0;
  }
  profile(key){
    if(!Object.hasOwn(networks,key)||!this.online||this.engine.state==='SHUTDOWN')return;
    this.dropPending();this.network=key;this.probes=0;
    this.log('link','Liaison · '+networks[key].label);
    this.publish();
  }
  dropPending(){
    this.lost+=this.pending.length;
    this.pending.length=0;
  }
  trip(){
    const distance=this.engine.distance-this.base;
    const average=this.duration?3600*distance/this.duration:0;
    const consumption=distance>=.05?100*this.used/distance:0;
    return {route:this.route,distance,average,consumption,duration:this.duration,peak:this.peak,used:this.used,
      range:consumption?this.engine.fuel*.5/consumption*100:null,laps:this.laps};
  }
  log(type,message) {
    this.logs.unshift({type,message,at:this.elapsed});
    if(this.logs.length>200)this.logs.pop();
  }
  send(command,value) {
    if(this.online&&this.engine.state!=='SHUTDOWN') this.queue.push({command,value});
  }
  setOnline(connected){
    if(this.online===connected||this.engine.state==='SHUTDOWN')return;
    this.flush();
    this.dropPending();
    this.online=connected;
    this.log('link',connected?'Liaison rétablie':'Liaison interrompue');
    if(connected){ this.segment++; this.publish(); }
  }
  flush() {
    for (const {command,value} of this.queue.splice(0)){
      if(command==='ROUTE'){
        if(!Object.hasOwn(itineraries,value))continue;
        this.initTrip(value);
        this.log('cmd','Départ · '+itineraries[value].name);
      } else if(command==='CRUISE'){
        if(this.engine.state!=='RUN'||!Number.isFinite(value))continue;
        this.demo=false;this.engine.dispatch('HOLD');
        this.cruise=value===0?0:Math.round(Math.min(130,Math.max(30,value)));
        this.log('cmd',this.cruise?'Régulateur · '+this.cruise+' km/h':'Régulateur coupé');
      } else if(command==='DEMO'){
        if(this.engine.state!=='RUN')continue;
        this.cruise=0;
        this.demo=value;
        this.phase=0;
        this.engine.dispatch('HOLD');
        this.log('cmd',value?'Démo activée':'Conduite manuelle');
      } else if(command==='INPUT'){
        this.engine.updateInputs(value);
      } else {
        if(['ACCEL','BRAKE','STOP','QUIT'].includes(command)){
          if(this.demo||this.cruise)this.engine.dispatch('HOLD');
          this.demo=false;this.cruise=0;
        }
        const previous=this.engine.state;
        const s=this.engine.dispatch(command);
        if(command==='ACCEL'||command==='BRAKE'){
          this.log('cmd',s.demand===1?'Accélération':s.demand===-1?'Freinage':'Vitesse maintenue');
        }
        if(command==='ACK'&&previous==='FAULT'&&s.state==='RUN')this.log('cmd','Défaut acquitté');
      }
      if(this.engine.state!=='RUN'){this.demo=false;this.cruise=0}
      this.publish(true);
    }
  }
  tick(dt) {
    this.flush();
    if(this.engine.state==='SHUTDOWN')return;
    if(!Number.isFinite(dt)||dt<0||dt>600)throw new RangeError('Durée incorrecte');
    while(dt>1e-9){
      const left=Math.max(.000001,this.lastSent+networks[this.network].interval-this.elapsed);
      const step=Math.min(left,dt,.2);
      this.move(step);dt-=step;
    }
  }
  move(dt){
    this.elapsed+=dt;
    const running=this.engine.state==='RUN';
    if((this.demo||this.cruise) && running){
      this.phase+=dt;
      const target=this.cruise||itineraries[this.route].target(this.phase);
      const diff=target-this.engine.speed;
      this.engine.demand=Math.max(-1,Math.min(1,diff/(dt*(diff>=0?100/11.96:18))));
    }
    const fuel=this.engine.fuel;
    this.engine.step(dt);
    if(running){
      this.duration+=dt;this.peak=Math.max(this.peak,this.engine.speed);
      this.used+=(fuel-this.engine.fuel)*.5;
      this.laps=Math.floor((this.engine.distance-this.base)/itineraries[this.route].km);
    }
    if(this.engine.state!=='RUN'){this.demo=false;this.cruise=0}
    while(this.pending.length&&this.pending[0].due<=this.elapsed+1e-9)this.receive(this.pending.shift());
    if(this.elapsed-this.lastSent>=networks[this.network].interval-1e-8) this.publish();
  }
  publish(extra=false) {
    if(!extra)this.lastSent=this.elapsed;
    this.seq++;
    if(!this.online){this.lost++;return}
    const net=networks[this.network];
    const direct=extra||!this.current||this.current.segment!==this.segment||this.current.network!==this.network;
    if(!direct && net.loss && ++this.probes%net.loss===0){this.lost++;return}
    const lag=direct?0:net.lag;
    const frame={...this.engine.snapshot(),seq:this.seq,at:this.elapsed,segment:this.segment,demo:this.demo,
      trip:this.trip(),cruise:this.cruise,network:this.network,due:this.elapsed+lag};
    if(lag){this.pending.push(frame);return}
    // Une commande prioritaire remplace les trames antérieures encore en transit.
    this.dropPending();
    this.receive(frame);
  }
  receive(frame){
    frame.received=this.elapsed;
    const prev=this.current;
    if(prev && prev.trip.route===frame.trip.route && frame.trip.laps>prev.trip.laps)this.log('state','Tour '+frame.trip.laps+' terminé');
    if(!prev || prev.state!==frame.state){
      const names={INIT:'Initialisation',SPLASH:'Test des instruments',READY:'Véhicule prêt',RUN:'Moteur en marche',FAULT:'Défaut moteur',SHUTDOWN:'Simulation terminée',ERROR:'Erreur'};
      this.log(frame.state==='FAULT'?'warn':'state',names[frame.state]+' · '+frame.state);
    }
    for(const key of Object.keys(VirtualLink.names)){
      const active=frame.warnings[key];
      if(prev && active!==prev.warnings[key])this.log(active?'warn':'state',(active?'':'Fin · ')+VirtualLink.names[key]);
    }
    if(prev && frame.inputs.direction!==prev.inputs.direction)this.log('cmd',frame.inputs.direction<-.5?'Clignotant gauche':frame.inputs.direction>.5?'Clignotant droit':'Clignotants éteints');
    if(prev && frame.captured && !prev.captured)this.log('state','0–100 en '+frame.time0100.toFixed(2).replace('.',',')+' s');
    this.current=frame;
    this.total++;
    this.records.push(frame);
    while(this.records.length>1500||this.records[0].at<this.elapsed-120-1e-7)this.records.shift();
  }
  startDemo(){
    this.tick(.02);
    for(let n=0;n<13;n++)this.tick(.2);
    this.send('START');this.send('DEMO',true);
    for(let n=0;n<155;n++)this.tick(.2);
  }
}
VirtualLink.names={temp:'Surchauffe',fuel:'Réserve carburant',door:'Porte ouverte',seatbelt:'Ceinture détachée',abs:'ABS désactivé',brakeLight:'Feu de frein HS',speed:'Excès de vitesse',battery:'Batterie faible',tyre:'Pneu sous-gonflé'};
VirtualLink.routes=itineraries;
VirtualLink.networks=networks;
if(typeof module!=='undefined'&&module.exports)module.exports=VirtualLink;
