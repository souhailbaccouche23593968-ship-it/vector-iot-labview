'use strict';
const el=id=>document.getElementById(id);
const paths={
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  tool:'M21 5l-5 5-3-3 5-5a6 6 0 0 0-8 8l-7 7a2.9 2.9 0 0 0 4 4l7-7A6 6 0 0 0 21 5Z',
  plug:'M9 3v5m6-5v5M5 8h14M7 8v5a5 5 0 0 0 10 0V8M12 18v4',
  grid:'M3 3h7v7H3z M14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  pulse:'M2 12h5l3-9 4 18 3-9h5', list:'M8 5h13M8 12h13M8 19h13M3 5h.6M3 12h.6M3 19h.6',
  wifi:'M2 8q10-9 20 0M5.5 12q6.5-6 13 0M9 16q3-3 6 0M12 20h.1',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.8q-1 .3-1 2M12 17h.1',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 .6 6',dial:'M3 18a10 10 0 1 1 18 0z M12 14l5-6M6 12h1m5-6v1m5 5h1',
  arrow:'M2 12l10-9v5h10v8H12v5z', fuel:'M2 21h13M4 21V4q0-1 1-1h8q1 0 1 1v17M4 10h10M14 13h2q1 0 1 1v3a2 2 0 0 0 4 0V9l-4-5M21 10h-2V7',
  temp:'M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0M12 17v-7M18 6h3m-3 4h2',
  road:'M7 3 2 21M17 3l5 18M12 3v3m0 4v4m0 4v3',timer:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 14l3-4M9 2h6M12 2v4M18 8l2-2',
  sliders:'M3 6h4m4 0h10M3 18h10m4 0h4M3 12h10m4 0h4 M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  power:'M12 2v10M6 5a9 9 0 1 0 12 0', fast:'M4 17l8-7 8 7M4 11l8-7 8 7',
  brake:'M7 12a5 5 0 1 1 10 0 5 5 0 1 1-10 0M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M12 10v4',
  settings:'M10 2h4l.7 2.7 2 .9 2.5-1.2 2.1 3.3-1.8 2.2.2 2.4 2.3 1.9-1.5 3.6-2.9-.3-1.8 1.6-.5 2.6h-5.1l-.9-2.5-2.3-1.5-2.8.5-2-3.8 2.1-2.1.1-2.3-1.7-2.2 2.3-3.4L7.6 5.6l1.9-.9zM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',
  belt:'M14.5 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M5 16l14-7M5 17l14 2M7 21v-8q0-3 4-3h3q3 0 3 3v8',
  door:'M3 11l7-8h10v18H3zM4 11h16m-6 4h3',abs:'M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M6 12a6 6 0 1 1 12 0 6 6 0 1 1-12 0M10 14l2-5 2 5m-3-1h2',
  check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7 12l3 3 7-7',
  warning:'M10.5 4a1.7 1.7 0 0 1 3 0L22 19q.5 2-2 2H4q-2.5 0-2-2zM12 9v5m0 3h.1',
  code:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18',download:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',close:'M5 5l14 14M19 5 5 19'
};
function icon(name){return '<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg></i>'}
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));
function polar(angle,r){
  const rad=(angle-90)*Math.PI/180;
  return [140+r*Math.cos(rad),140+r*Math.sin(rad)].map(v=>v.toFixed(2)).join(' ');
}
function arc(a,b,r){return 'M'+polar(a,r)+' A'+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+polar(b,r)}
function gauge(id,max,count,accent,caption,unit){
  const box=el(id+'Gauge');
  let parts='<svg viewBox="0 0 280 256" aria-hidden="true"><defs><radialGradient id="'+id+'Halo"><stop stop-color="'+accent+'" stop-opacity=".095"/><stop offset=".9" stop-color="'+accent+'" stop-opacity="0"/></radialGradient></defs>';
  parts+='<circle cx="140" cy="140" r="135" fill="url(#'+id+'Halo)"/>';
  const ring=arc(-130,130,126);
  parts+='<path d="'+ring+'" fill="none" stroke="#2a384b" stroke-width="9" stroke-linecap="round"/>';
  if(id==='rpm') parts+='<path d="'+arc(82,130,126)+'" fill="none" stroke="#f86574" stroke-width="9" stroke-linecap="round"/>';
  parts+='<path id="'+id+'Ring" pathLength="100" fill="none" d="'+ring+'" stroke="'+accent+'" stroke-width="9" stroke-dasharray="0 100" stroke-linecap="round"/>';
  for(let j=0;j<=count*5;j++){
    const a=-130+260*j/(count*5), major=j%5===0;
    parts+='<path d="M'+polar(a,114)+'L'+polar(a,major?103:109)+'" stroke="'+(major?'#b3c3d4':'#546478')+'" stroke-width="'+(major?1.9:1.2)+'"/>';
    if(major){
      const [x,y]=polar(a,88).split(' ');
      parts+='<text x="'+x+'" y="'+(+y+4)+'">'+(j/5)*(id==='speed'?20:1)+(id==='rpm'&&j>0?'k':'')+'</text>';
    }
  }
  parts+='<g class="needle" id="'+id+'Pin"><path d="M137 11L140 47 143 11z" fill="white"/><circle cx="140" cy="14" r="4" fill="white"/></g>';
  parts+='<text x="140" y="150" class="figure" id="'+id+'Value"></text><text x="140" y="176" class="unit">'+unit+'</text><text x="140" y="231" class="caption">'+caption+'</text></svg>';
  box.innerHTML=parts;
  return value=>{
    let fraction=Math.min(1,Math.max(0,value/max));
    el(id+'Value').textContent=Math.round(value);
    el(id+'Ring').setAttribute('stroke-dasharray',(100*fraction)+' 100');
    el(id+'Pin').style.transform='rotate('+(-130+260*fraction)+'deg)';
    box.setAttribute('aria-label',caption+' '+Math.round(value)+' '+unit);
  }
}
const speedGauge=gauge('speed',240,12,'#3be6bd','Vitesse','km/h');
const rpmGauge=gauge('rpm',9000,9,'#969fff','Régime','tr/min');
