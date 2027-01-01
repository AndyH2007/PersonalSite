// Draw in whole pixels so the skyline stays sharp at small sizes.
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const sky = document.querySelector('.sky');
const orb = document.querySelector('.orb');
const clock = document.querySelector('time');
const preview = document.querySelector('.preview');
const zone = 'America/Los_Angeles';
const pacific = new Intl.DateTimeFormat('en-US', {hour:'numeric',minute:'2-digit',timeZone:zone});
const year = new Intl.DateTimeFormat('en-US', {year:'numeric',timeZone:zone});
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pointer = {x:0, y:0, active:false};
let hover=0, pan=0, lift=0, time=0, sail=0;

// NOAA solar position equations. Use UTC throughout, so a visitor's time zone
// and Seattle's daylight saving transitions don't change the solar angle.
// https://gml.noaa.gov/grad/solcalc/calcdetails.html
function seattleSun(date) {
  const rad=Math.PI/180;
  const latitude=47.6062*rad, longitude=-122.3321;
  const t=(date.getTime()/86400000-10957.5)/36525; // Julian centuries since J2000
  const L=(280.46646+t*(36000.76983+0.0003032*t))*rad;
  const M=(357.52911+t*(35999.05029-0.0001537*t))*rad;
  const e=0.016708634-t*(0.000042037+0.0000001267*t);
  const {sin,cos,asin,acos,tan}=Math;
  const center=sin(M)*(1.914602-t*(0.004817+0.000014*t))
    +sin(2*M)*(0.019993-0.000101*t)+sin(3*M)*0.000289;
  const omega=(125.04-1934.136*t)*rad;
  const lambda=L+(center-0.00569-0.00478*sin(omega))*rad;
  const tilt=(23.439291-0.0130042*t+0.00256*cos(omega))*rad;
  const decl=asin(sin(tilt)*sin(lambda));
  const y=tan(tilt/2)**2;
  const correction=4/rad*(y*sin(2*L)-2*e*sin(M)+4*e*y*sin(M)*cos(2*L)
    -0.5*y*y*sin(4*L)-1.25*e*e*sin(2*M));
  const minutes=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60;
  const angle=((minutes+4*longitude+correction+1440)%1440/4-180)*rad;
  const a=sin(latitude)*sin(decl), b=cos(latitude)*cos(decl);
  const altitude=asin(a+b*cos(angle))/rad;
  // Standard sunrise/sunset threshold accounts for refraction and disk radius.
  const horizon=acos((sin(-0.833*rad)-a)/b);
  const night=Math.abs(angle)>horizon;
  const progress=night
    ? ((angle<0 ? angle+2*Math.PI : angle)-horizon)/(2*(Math.PI-horizon))
    : (angle+horizon)/(2*horizon);
  return {night,altitude,progress,morning:angle<0};
}

const palettes = {
  day:   ['#faf9f6','#e3e2de','#fefefb','#adada9','#c8c8c3','#898a87','#484945','#242522','#f6f4eb','#ff592d'],
  dawn:  ['#fff2e8','#ebc7bf','#fffaf2','#c59da0','#d9b5ae','#957e8c','#574c65','#302b41','#ffd794','#ff833a'],
  dusk:  ['#ffebdb','#efb7a3','#ffe3cc','#b6858f','#cf9996','#885e78','#523855','#30243c','#ffcd78','#ff532b'],
  night: ['#17191f','#303443','#aeaec6','#626780','#474d66','#363847','#21242f','#0e1019','#ffcf7d','#ffc877']
};
function lighting({altitude,morning}) {
  const twilight=morning ? palettes.dawn : palettes.dusk;
  const [from,to]=altitude<0 ? [palettes.night,twilight] : [twilight,palettes.day];
  const mix=Math.max(0,Math.min(1,altitude<0 ? (altitude+9)/9 : altitude/12));
  return from.map((color,i)=>{
    const channels=[1,3,5].map(start=>{
      const a=parseInt(color.slice(start,start+2),16);
      const b=parseInt(to[i].slice(start,start+2),16);
      return Math.round(a+(b-a)*mix);
    });
    return 'rgb('+channels.join(',')+')';
  });
}

let scene, palette, previewUntil=0, clockTimer, orbPosition;
function syncSky() {
  clearTimeout(clockTimer);
  const now=new Date();
  const live=seattleSun(now);
  const remaining=previewUntil-now.getTime();
  const demo=remaining>0 && remaining<=6000;
  if (!demo) previewUntil=0;
  scene=demo ? {night:!live.night,altitude:live.night ? 45 : -30,progress:.56} : live;
  palette=lighting(scene);
  const root=document.documentElement;
  // Keep contrast high during twilight even when the scenery is mid-fade.
  root.dataset.theme=scene.night ? 'night' : 'day';
  if (scene.night) {
    const warmth=Math.max(0,(scene.altitude+9)/9);
    palette[0]='rgb('+[23+22*warmth,25+9*warmth,31+22*warmth].map(Math.round).join(',')+')';
  }
  root.style.setProperty('--paper',palette[0]);
  clock.dateTime=now.toISOString();
  clock.textContent=pacific.format(now);
  document.querySelector('#year').textContent=year.format(now);
  preview.hidden=!demo;
  preview.textContent=demo ? (scene.night ? ' · Night preview' : ' · Day preview') : '';
  orb.title=demo ? 'Return to Seattle time' : (live.night ? 'Preview daytime' : 'Preview nighttime');
  orb.setAttribute('aria-label',orb.title);
  landscape();
  // Anchor updates to the wall clock instead of accumulating timer drift.
  const interval=Math.abs(live.altitude+.833)<.25 ? 1000 : 60000;
  const next=interval-now.getTime()%interval;
  clockTimer=setTimeout(syncSky,demo ? Math.min(next,previewUntil-now.getTime()) : next);
}
orb.addEventListener('click',()=>{
  previewUntil=previewUntil>Date.now() ? 0 : Date.now()+6000;
  syncSky();
});

function landscape() {
  const {night,progress,altitude}=scene;
  let seed = 243;
  const random = n => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  };
  const [paper, mist, snow, rock, hills, shade, wall, ink, light, orange] = palette;

  function box(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function line(x,y,endX,endY,c) {
    const n = Math.max(Math.abs(endX-x), Math.abs(endY-y), 1);
    for (let i=0;i<=n;i++) box(x+(endX-x)*i/n, y+(endY-y)*i/n,1,1,c);
  }
  function disk(x,y,r,c) {
    for (let dy=-r;dy<=r;dy++) {
      const w=Math.round(Math.sqrt((r+.2)**2-dy**2));
      box(x-w,y+dy,2*w+1,1,c);
    }
  }
  function ridge(points,base,color) {
    for (let i=2;i<points.length;i+=2) {
      const [x,y,x2,y2] = points.slice(i-2,i+2);
      for(let j=x;j<x2;j++){
        const top=Math.round(y+(y2-y)*(j-x)/(x2-x));
        box(j,top,1,base-top,color);
      }
    }
  }
  ctx.clearRect(0,0,240,132);

  if (night) {
    for(let i=0;i<56;i++) {
      const x=10+random(218),y=3+random(64);
      box(x,y,1,1,i%4===0 ? snow : rock);
      if(i%11===0) {box(x-1,y,3,1,snow);box(x,y-1,1,3,snow)}
    }
    seed=243;
  }
  // Stylize the daily arc to fit the skyline, keeping the orbit above the rooftops.
  const arc=Math.sin(progress*Math.PI);
  const sunX=Math.round(78+progress*130+pan*9);
  const sunY=Math.round(Math.max(19,57-32*arc-hover*6+lift*4));
  if (orbPosition!==sunX+240*sunY) {
    orbPosition=sunX+240*sunY;
    orb.style.left=(100*sunX/240)+'%';
    orb.style.top=(100*sunY/132)+'%';
  }
  disk(sunX,sunY,17,orange);
  if (night) disk(sunX+6,sunY-4,15,paper);
  function cloud(x,y,k) {
    const w = k*3;
    box(x,y,w,1,mist);
    box(x+k,y-2,k+4,2,mist);
    box(x+k+3,y-3,k-3,1,mist);
    box(x+4,y-1,k,1,mist);
    box(x+w+2,y,3,1,mist);
  }
  ctx.save();
  ctx.translate(Math.round(-pan*10+hover*5*Math.sin(time)),Math.round(lift*-3));
  cloud(15,44,9); cloud(71,22,8); cloud(130,38,11); cloud(193,30,7);
  box(22,47,13,1,mist);box(123,38,5,1,mist);box(147,41,21,1,mist);
  box(187,44,27,1,paper);box(199,45,23,1,mist);
  ctx.restore();

  // Snowfields on Rainier, with two wooded ridges in front.
  ctx.save();
  ctx.translate(Math.round(-pan*4), Math.round(-lift*2));
  ridge([67,89,108,71,123,68,136,61,143,60,151,54,156,53,163,47,173,47,181,53,186,54,192,60,203,64,210,68,226,75],94,rock);
  ridge([105,74,133,64,142,62,151,55,157,54,164,48,172,48,181,54,186,55,191,61,200,64],78,snow);
  const faces=[
    [124,75,145,63,139,71,151,61,157,56,152,65,161,56,165,50,163,58,166,56,163,65,170,51,172,56,175,58,178,67,179,57,189,66,186,61,205,71],
    [135,78,156,67,154,70,162,65,161,70,170,58,172,67,176,69,174,64,183,72,180,64,203,74]
  ];
  for(const face of faces) {
    for(let i=0;i<face.length;i+=2) {
      const x=face[i],y=face[i+1];
      const lean=Math.round((x-170)*.52);
      ridge([x+Math.min(lean,-2),79,x,y,x+Math.max(lean,2),79],80,rock);
    }
  }
  ctx.restore();
  ridge([90,86,129,70,136,72,146,70,152,72,165,70,177,75,188,70,198,71,205,68,219,73,233,83],97,hills);
  ridge([7,95,16,86,33,80,70,86,104,91,143,83,150,80,159,79,172,84,184,82,199,77,211,78,223,83,235,91],98,shade);

  // Downtown. Windows catch the sky in daylight and light up at night.
  function tower(x,y,w,color,style=0) {
    box(x,y,w,98-y,color);
    box(x,y,Math.ceil(w*.35),98-y,color===shade?hills:shade);
    box(x,y,w,1,color);
    const windows = altitude<2 ? light : hills;
    for (let j=y+2;j<95;j+=3)
      for(let i=x+1;i<x+w-1;i+=2) {
        if(random(10)<(night?3:5))box(i,j,1,style===1?2:1,windows);
      }
    if(style===2) for(let i=x+2;i<x+w;i+=3) box(i,y+1,1,96-y,wall);
  }
  for(let x=20;x<148;x+=6) tower(x,69+random(14),5+random(6),shade);
  tower(60,59,9,wall,1); tower(73,53,8,wall,1);
  box(75,51,4,2,wall); box(76,47,1,5,wall);
  tower(88,46,9,wall,2); tower(95,39,11,ink,1);
  box(95,38,8,1,ink);box(99,36,1,2,ink);
  tower(108,56,8,wall); tower(119,51,7,wall,2);
  box(121,48,3,3,wall); line(122,47,122,44,wall);
  tower(130,64,10,shade); tower(144,73,7,wall,1);
  tower(23,76,7,wall);tower(30,71,8,wall,1);

  // Space Needle
  const nx=51;
  function deck(y,w,h,c) {box(nx-Math.floor(w/2),y,w,h,c)}
  deck(6,1,16,ink);deck(14,3,7,wall);deck(18,5,5,ink);
  deck(21,9,2,ink);deck(23,15,1,ink);deck(24,21,1,ink);
  deck(25,27,1,ink);deck(26,31,1,ink);deck(27,27,1,ink);
  deck(28,23,3,wall);deck(31,25,1,ink);
  for(let i=-10;i<=10;i+=3) box(nx+i,28,2,2,light);
  deck(32,19,1,ink);deck(33,15,1,wall);deck(34,11,2,ink);
  for(const sign of [-1,1]) {
    for(let i=0;i<2;i++) {
      line(nx+sign*(6-i),34,nx+sign*(2-i),55,ink);
      line(nx+sign*(2-i),55,nx+sign*(9-i),95,ink);
    }
  }
  deck(35,1,59,wall);deck(41,7,2,ink);deck(73,9,2,ink);
  if(night) deck(6,1,1,'#ff673e');
  for(let x=32;x<157;x+=7) tower(x,77+random(13),7+random(4),random(2)?wall:ink);
  tower(67,69,10,ink);tower(84,65,10,wall);tower(103,72,8,wall,1);

  function pine(x,y,h,c) {
    box(x,y-h,1,h,c);
    for(let j=3;j<h-1;j++){
      const w=Math.max(0,Math.floor(j*.23)-((h-j)%4===0?2:0));
      box(x-w,y-h+j,w*2+1,1,c);
      if(w>2) box(x+(j%2?w:-w),y-h+j+1,1,1,c);
    }
  }
  for(let x=152;x<234;x+=2) pine(x,98,8+Math.floor((x-152)/9)+random(6),wall);
  for(let x=9;x<42;x+=2) pine(x,98,5+random(11),wall);
  for(const [x,h] of [[10,10],[16,23],[23,32],[30,20],[35,14],[193,17],[200,25],[207,38],[214,26],[220,42],[226,27],[232,17]]) pine(x,99,h,ink);

  box(5,98,232,2,ink);
  for(let i=0;i<80;i++){
    const x=8+random(216);
    box(x,95+random(4),2+random(7),1,ink);
    if(i%4===0) box(x,96,1,1,light);
  }
  // A broken reflection and a tiny ferry crossing the bay.
  for(let i=0;i<220;i++){
    const y=random(24), inset=Math.floor(y*1.6);
    const x=inset+random(229-2*inset);
    const color=y<7?(random(2)?shade:rock):(random(3)?mist:hills);
    box(x+hover*2*Math.sin(time*3+y+x),101+y,1+random(10),1,color);
  }
  for(let i=0;i<30;i++) {
    const x=sunX-14+random(25)+hover*3*Math.sin(time*4+i),y=101+random(24);
    box(x,y,1+random(8),1,orange);
  }
  for (let i=0;i<15;i++) box(31+random(80),101+random(9),2+random(7),1,wall);
  box(5,103,21,1,wall);box(206,101,29,1,wall);
  const boat=114+Math.round(59*Math.sin(sail));
  ctx.save();
  ctx.translate(0, Math.round(hover*Math.sin(time*4)));
  if (hover>.2) {
    const direction=Math.sign(Math.cos(sail));
    for(let j=0;j<4;j++) {
      const distance=14+(j*5+time*12)%20;
      box(boat-direction*distance-2,113+j%3,5,1,rock);
    }
  }
  box(boat-14,109,32,5,paper);
  box(boat-12,111,25,1,ink);box(boat-10,112,21,2,ink);
  box(boat-9,107,18,1,ink);box(boat-8,108,16,3,snow);
  for(let x=-7;x<9;x+=3) box(boat+x,109,2,1,night?orange:wall);
  box(boat-5,105,9,2,wall);box(boat,102,1,3,ink);box(boat-4,104,2,2,orange);
  box(boat-10,115,17,1,shade);box(boat-4,117,6,1,hills);
  ctx.restore();

  for(const [startX,startY] of [[112,19],[120,15],[127,21],[31,59],[38,55]]) {
    const x=startX+hover*9*Math.sin(time*1.4+startY*.08)+pan*8;
    const y=startY-hover*(6+3*Math.sin(time*2+startX*.23))+lift*3;
    const flap=Math.round(Math.sin(time*8+startX)*hover);
    box(x,y,1,1,night?snow:wall);
    box(x-2,y-1+flap,2,1,night?snow:wall);box(x+1,y-1+flap,2,1,night?snow:wall);
  }
}

// Follow a mouse or a held fingertip without interfering with page scrolling.
function follow(event) {
  const rect=sky.getBoundingClientRect();
  pointer.x=(event.clientX-rect.left)/rect.width*2-1;
  pointer.y=(event.clientY-rect.top)/rect.height*2-1;
  if (!pointer.active) {
    pointer.active=true;
    last=performance.now();
    schedule();
  }
}
function release() {
  pointer.active=false;
  pointer.x=pointer.y=0;
}
sky.addEventListener('pointerenter',follow);
sky.addEventListener('pointermove',follow);
sky.addEventListener('pointerleave',release);
sky.addEventListener('pointercancel',release);
sky.addEventListener('pointerup',event=>{ if(event.pointerType==='touch') release() });
window.addEventListener('blur',release);

let visible=false, timer, last=performance.now();
function schedule() {
  clearTimeout(timer);
  if (!visible || document.hidden || reducedMotion.matches) return;
  timer=setTimeout(tick,pointer.active || hover>.01 ? 33 : 200);
}
function tick() {
  const now=performance.now();
  const dt=Math.min(.2,(now-last)/1000);
  last=now;
  const ease=1-Math.exp(-dt*6);
  hover+=(Number(pointer.active)-hover)*ease;
  pan+=(pointer.x-pan)*ease;
  lift+=(pointer.y-lift)*ease;
  time+=dt;
  sail+=dt*(1/78+.31*hover);
  landscape();
  schedule();
}
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  schedule();
}).observe(canvas);
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden) syncSky();
  schedule();
});
window.addEventListener('pageshow',syncSky);
window.addEventListener('focus',syncSky);
reducedMotion.addEventListener('change',()=>{
  hover=pan=lift=0;
  landscape();
  schedule();
});
syncSky();

// Include technical notes when printing, then restore the reader's choices.
let folded = [];
window.addEventListener('beforeprint', () => {
  folded = [...document.querySelectorAll('details:not([open])')];
  folded.forEach(item => item.open = true);
});
window.addEventListener('afterprint', () => {
  folded.forEach(item => item.open = false);
});
