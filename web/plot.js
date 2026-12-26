let pointer=null;
function plot(){
  const chart=el('chart'),w=chart.clientWidth,h=chart.clientHeight;
  if(!w||!h)return;
  const seconds=Number(el('range').value);
  const speed=el('showSpeed').getAttribute('aria-pressed')==='true';
  const rpm=el('showRpm').getAttribute('aria-pressed')==='true';
  const left=speed?42:10,right=w-(rpm?45:10),bottom=h-27,top=27;
  const end=bus.current.at;
  const frames=bus.records.filter(f=>f.at>=end-seconds-1e-6);
  const vmax=frames.some(f=>f.speed>160)?240:160;
  const rmax=frames.some(f=>f.rpm>8000)?10000:8000;
  const x=f=>left+(right-left)*(1-(end-f.at)/seconds);
  const y=(f,k)=>bottom-(bottom-top)*f[k]/(k==='speed'?vmax:rmax);
  const text=(px,py,value,anchor='middle')=>'<text x="'+px+'" y="'+py+'" text-anchor="'+anchor+'">'+value+'</text>';
  const line=(a,b,c,d,color='#273445')=>'<path d="M'+a+' '+b+'L'+c+' '+d+'" stroke="'+color+'" stroke-dasharray="3 4"/>';
  let svg='';
  for(let j=0;j<=4;j++){
    const py=bottom-j*(bottom-top)/4;
    svg+=line(left,py,right,py);
    if(speed)svg+=text(left-9,py+4,j*vmax/4,'end');
    if(rpm)svg+=text(right+8,py+4,j*rmax/4,'start');
  }
  if(speed)svg+=text(0,12,'km/h','start');
  if(rpm)svg+=text(w,12,'tr/min','end');
  const ticks=w>480?6:3;
  for(let j=0;j<=ticks;j++){
    const px=left+(right-left)*j/ticks;
    svg+=line(px,top,px,bottom);
    svg+=text(px,h-4,j===ticks?'0 s':'−'+Math.round((ticks-j)*seconds/ticks)+' s',j===0?'start':j===ticks?'end':'middle');
  }
  const groups=[];
  for(const f of frames){
    if(!groups.length || groups.at(-1)[0].segment!==f.segment)groups.push([]);
    groups.at(-1).push(f);
  }
  for (const [key,show,color] of [['speed',speed,'#3be6bd'],['rpm',rpm,'#969fff']]){
    if(!show)continue;
    svg+='<defs><linearGradient id="'+key+'Fill" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".17"/><stop offset="1" stop-color="'+color+'" stop-opacity="0"/></linearGradient></defs>';
    for(const g of groups){
      const path='M'+g.map(f=>x(f).toFixed(1)+' '+y(f,key).toFixed(1)).join('L');
      svg+='<path d="'+path+'V'+bottom+'H'+x(g[0])+'Z" fill="url(#'+key+'Fill)"/>';
      svg+='<path d="'+path+'" stroke="'+color+'" fill="none" stroke-width="2.2" stroke-linejoin="round"/>';
    }
    svg+='<circle cx="'+right+'" cy="'+y(bus.current,key)+'" r="3.5" fill="'+color+'"/>';
  }
  const tip=el('hover');
  tip.hidden=true;
  if(pointer!==null && pointer>=left && pointer<=right){
    const f=frames.reduce((a,b)=>Math.abs(x(a)-pointer)<Math.abs(x(b)-pointer)?a:b);
    if(Math.abs(x(f)-pointer)<Math.max(6,(right-left)*.2/seconds)){
      svg+=line(x(f),top,x(f),bottom,'#9eaabb');
      tip.hidden=false;
      tip.innerHTML=time(f.at)+'<br>'+(speed?fmt(f.speed,1)+' km/h<br>':'')+(rpm?Math.round(f.rpm)+' tr/min':'');
      tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x(f)+9))+'px';
    }
  }
  chart.innerHTML=svg;
}
for(const id of ['showSpeed','showRpm'])el(id).onclick=()=>{
  const next=el(id).getAttribute('aria-pressed')!=='true';
  pressed(id,next);
  if(!next)pressed(id==='showSpeed'?'showRpm':'showSpeed',true);
  plot();
};
el('range').onchange=plot;
el('chart').onpointermove=e=>{pointer=e.clientX-el('chart').getBoundingClientRect().left;plot()};
el('chart').onpointerleave=()=>{pointer=null;plot()};
