/* Modèle pédagogique local. Chaque commande est traitée dans l'ordre de réception. */
(function (root) {
  'use strict';
  const states = ['INIT','SPLASH','READY','RUN','FAULT','ERROR','SHUTDOWN'];
  const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
  class DashboardSim {
    constructor() {
      this.inputs = {seatbelt:true,doorClosed:true,abs:true,brakeSwitch:true,tempSensor:85,direction:0,voltage:13.8,pressure:2.4};
      this.fuel=74;
      this.distance=0;
      this.time=0;
      this.enter('INIT');
    }
    enter(name) {
      this.state=name;
      this.age=0;
      this.demand=0;
      if (name!=='RUN') {
        this.speed=0;
        this.time0100=0;
        this.captured=false;
      }
    }
    updateInputs(partial) {
      if (!partial || this.state==='SHUTDOWN') return this.snapshot();
      for (const key of Object.keys(this.inputs)) {
        const v=partial[key];
        if (key==='tempSensor' && Number.isFinite(v)) this.inputs[key]=clamp(v,0,140);
        else if(key==='pressure' && Number.isFinite(v))this.inputs[key]=clamp(v,0,4);
        else if(key==='voltage' && Number.isFinite(v))this.inputs[key]=clamp(v,0,16);
        else if (key==='direction' && Number.isFinite(v)) this.inputs[key]=Math.round(clamp(v,-1,1));
        else if (typeof this.inputs[key]==='boolean' && typeof v==='boolean') this.inputs[key]=v;
      }
      if (Number.isFinite(partial.fuel)) this.fuel=clamp(partial.fuel,0,100);
      this.check();
      return this.snapshot();
    }
    check() {
      if (this.state==='RUN' && (this.inputs.tempSensor>=110 || this.fuel<=0)) this.enter('FAULT');
    }
    dispatch(action) {
      if (action==='RESET') Object.assign(this,new DashboardSim());
      else if (this.state!=='SHUTDOWN') {
        if (action==='QUIT') this.enter('SHUTDOWN');
        else if (action==='STOP') this.enter('READY');
        else if (this.state==='READY' && action==='START') this.enter('RUN');
        else if (this.state==='FAULT' && action==='ACK' && this.inputs.tempSensor<110 && this.fuel>0) this.enter('RUN');
        else if (this.state==='RUN') {
          if (action==='ACCEL') this.demand=this.demand===1?0:1;
          if (action==='BRAKE') this.demand=this.demand===-1?0:-1;
          if (action==='HOLD') this.demand=0;
        }
        this.check();
      }
      return this.snapshot();
    }
    advance(dt) {
      if (this.state==='SHUTDOWN') return;
      if (this.state==='INIT') this.enter('SPLASH');
      this.age+=dt;
      this.time+=dt;
      if(this.state==='SPLASH' && this.age>=2.5-1e-9) this.enter('READY');
      if(this.state!=='RUN') return;
      const v=this.speed;
      // La consigne neutre maintient la vitesse. Calibration pédagogique du 0-100.
      const rate=this.demand>0 ? this.demand*(100/11.96)*Math.min(1,Math.max(.26,(250-v)/135))
                  : this.demand*18;
      this.speed=clamp(v+rate*dt,0,240);
      const km=(v+this.speed)*.5*dt/3600;
      this.distance+=km;
      this.fuel=Math.max(0,this.fuel-km*(this.demand>0?.23:.14)-dt*.00045);
      if (!this.captured && this.speed>0) {
        if (this.speed>=100-1e-8 && rate>0) {
          this.time0100+=clamp((100-v)/rate,0,dt);
          this.captured=true;
        } else this.time0100+=dt;
      }
      if (this.speed===0 && !this.captured) this.time0100=0;
      this.check();
    }
    step(seconds) {
      if (!Number.isFinite(seconds) || seconds<0 || seconds>600) throw new RangeError('Pas temporel invalide');
      while(seconds>1e-10) { const dt=Math.min(.02,seconds); this.advance(dt); seconds-=dt; }
      return this.snapshot();
    }
    snapshot() {
      const i=this.inputs, v=this.speed, run=this.state==='RUN';
      const gear=run?1+[21,42,64,88,124].filter(t=>v>=t).length:0;
      const rpm=run?Math.min(9000,Math.max(850,v*[0,240,128,85,61,45,33][gear]+Math.max(this.demand,0)*240)):0;
      return {
        state:this.state,stateCode:states.indexOf(this.state),speed:v,rpm,fuel:this.fuel,
        temp:i.tempSensor,coolant:Math.max(0,i.tempSensor-4),distance:this.distance,gear,
        time0100:this.time0100,captured:this.captured,timestamp:this.time,
        inputs:{...i},demand:this.demand,
        warnings:{door:!i.doorClosed,seatbelt:!i.seatbelt,temp:i.tempSensor>=110,
          speed:v>130,fuel:this.fuel<12,abs:!i.abs,brakeLight:!i.brakeSwitch,
          battery:i.voltage<12,tyre:i.pressure<1.9,
          left:i.direction===-1,right:i.direction===1}
      };
    }
  }
  DashboardSim.states=Object.freeze(states);
  if(typeof module!=='undefined' && module.exports) module.exports=DashboardSim;
  else root.DashboardSim=DashboardSim;
})(globalThis);
