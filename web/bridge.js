const nativeMode=document.body.dataset.source==='labview';
class LabLink extends VirtualLink{
  constructor(){
    super(true);
    this.online=true;this.ready=false;this.running=false;this.route='mix';
    this.version='';this.since=performance.now();this.writing=false;this.reading=false;
    this.onlineNote='Connexion à la passerelle…';this.session=0;
    this.current=null;this.chronometer=null;this.network='LabVIEW';
    this.log('link','Ouverture de la liaison LabVIEW');
  }
  tick(){this.elapsed=(performance.now()-this.since)/1000}
  setOnline(enabled){
    this.session++;this.online=enabled;this.ready=false;
    this.onlineNote=enabled?'Synchronisation…':'Lecture suspendue. Le VI reste indépendant.';
    this.log('link',this.onlineNote);
    if(enabled)this.poll();
  }
  async request(url,method='GET'){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),3000);
    try{
      const response=await fetch(url,{method,headers:{'X-Vector-IoT':'V60'},cache:'no-store',signal:controller.signal,redirect:'error'});
      if(!response.ok)throw Error('HTTP '+response.status);
      const result=await response.json();
      if(!result.ok)throw Error(result.error||'Lecture refusée');
      return result;
    }finally{clearTimeout(timeout)}
  }
  resetTrip(id){
    this.route=id;this.origin=null;
    this.log('cmd','Nouveau trajet · '+itineraries[id].name);
  }
  accept(data){
    const v=data.values;
    if(data.source!=='LabVIEW'||!Number.isSafeInteger(data.seq)||!v||!v.inputs||!v.warnings||
       !Number.isInteger(v.stateCode)||!DashboardSim.states[v.stateCode]||
       ![v.speed,v.rpm,v.gear,v.fuel,v.temp,v.coolant,v.distance,v.time0100,v.inputs.tempSensor,v.inputs.direction].every(Number.isFinite))
      throw Error('Trame LabVIEW incomplète');
    if(data.seq===this.lastId)throw Error('Mesure non renouvelée');
    this.tick();
    const prev=this.current;
    const restarted=prev&&(data.seq<this.lastId||v.distance+1e-5<prev.distance||(!this.running&&data.running));
    this.version=data.version;this.lastId=data.seq;
    if(!this.ready||restarted){
      this.segment++;this.log('link','LabVIEW '+this.version+' · liaison active');
    }
    if(!this.origin||restarted){
      this.origin={distance:v.distance,at:this.elapsed,peak:0};
      this.chronometer=null;
    }
    if(v.time0100<=0)this.chronometer=null;
    if(v.speed>=100&&v.time0100>0&&this.chronometer===null)this.chronometer=v.time0100;
    const distance=Math.max(0,v.distance-this.origin.distance),duration=this.elapsed-this.origin.at;
    this.origin.peak=Math.max(this.origin.peak,v.speed);
    const trip={route:this.route,distance,duration,peak:this.origin.peak,average:duration?distance*3600/duration:0,
      range:null,consumption:0,used:null,laps:Math.floor(distance/itineraries[this.route].km)};
    const frame={...v,seq:++this.seq,nativeSeq:data.seq,at:this.elapsed,due:this.elapsed,segment:this.segment,
      state:DashboardSim.states[v.stateCode],trip,demo:false,cruise:0,network:'LabVIEW',captured:this.chronometer!==null};
    this.running=!!data.running;this.ready=true;
    this.onlineNote=this.running?'':'VI arrêté. Relancez la flèche Exécuter dans LabVIEW.';
    this.receive(frame);
  }
  async poll(){
    if(!this.online||this.reading||this.writing||performance.now()<(this.next||0))return;
    const ticket=this.session;
    this.reading=true;
    try{
      const data=await this.request('/api/mesures');
      if(this.session===ticket && this.online)this.accept(data);
    }catch(err){
      if(ticket===this.session){
        if(this.ready)this.log('link','Réception interrompue');
        this.ready=false;
        this.onlineNote='Liaison indisponible · '+err.message+' · Vérifiez la console et le VI. Nouvelle tentative automatique.';
        this.next=performance.now()+1100;
      }
    }finally{this.reading=false}
  }
  async write(patch){
    if(!this.online||!this.ready||!this.running||this.writing)return;
    this.writing=true;this.session++;this.writeError='';
    render();
    try{
      for(const [name,x] of Object.entries(patch)){
        if(!['direction','tempSensor','doorClosed','abs','seatbelt','brakeSwitch'].includes(name)||!Number.isFinite(+x))throw Error('Capteur non disponible');
        await this.request('/api/capteur/'+name+'/'+Number(x),'POST');
      }
      this.log('cmd','Capteur relu dans le VI');
    }catch(e){this.writeError='Écriture non confirmée · '+e.message;this.log('warn','Écriture non confirmée')}
    finally{this.writing=false;await this.poll();render(true)}
  }
}
