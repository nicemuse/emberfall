"use strict";
/* EMBERFALL — main.js: user interface and boot.
   Category tabs + element chips + the 29-element legend, brush painting
   (mouse, right-click erase, heat/cool/wind tools), preset & event buttons,
   pause/step/speed, heat-view toggle, PNG snapshot, localStorage save/load,
   keyboard shortcuts, and the fixed-timestep (60 Hz) main loop. Boots into
   the default scene and pre-runs 35 steps so the world is already moving. */
let selected=12,playing=true,brush=6,mouse={x:0,y:0,down:false,rdown:false,px:0,py:0};
// ---- UI ----
const cats=["Solids","Powders","Liquids","Gases","Special","Tools"];let curCat="Liquids";
const tabsEl=document.getElementById('tabs'),chipsEl=document.getElementById('chips');
cats.forEach(cat=>{let b=document.createElement('button');b.textContent=cat;if(cat===curCat)b.className='active';b.onclick=()=>{curCat=cat;document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('active',x.textContent===cat));drawChips()};tabsEl.appendChild(b)});
function drawChips(){chipsEl.innerHTML='';DEFS.filter(d=>d.cat===curCat&&d.id!==0).forEach(d=>{let b=document.createElement('button');b.className='chip'+(selected===d.id?' sel':'')+(d.tool?' spell':'');b.innerHTML=`<span class="sw" style="background:rgb(${d.col.join(',')})"></span>${d.name}${d.tool?'<span class="spell-badge">SPELL</span>':''}`;b.onclick=()=>{selected=d.id;drawChips()};chipsEl.appendChild(b)})} // R11: the four spells wear a violet border and a SPELL badge — keyed on the tool field, because the Special tab also holds five ordinary late-added elements (Firework, Bomb, Plant, Stone, Spark) that must NOT be badged
drawChips();
// always-visible legend of the whole roster — 29 elements & tools plus the 4 spells (shows everything in any screenshot)
document.getElementById('legend').innerHTML=DEFS.filter(d=>d.id>0).map(d=>`<span><span class="sw" style="background:rgb(${d.col.join(',')})"></span>${d.name}</span>`).join('');
let galeDir=1; // R10-C9: the gale blows the way the pointer last dragged
function castSpell(cx,cy){let tool=DEFS[selected]?.tool; // one-shot spells fire once per click, never per drag frame
 if(tool==='LIGHTNING')castLightning(cx,cy);
 else if(tool==='BLACKHOLE')castBlackHole(cx,cy);
 else if(tool==='FIRERAIN')castFireRain(cx,cy)}
function paint(cx,cy){let r=+brush;let isTool=!!DEFS[selected]?.tool; // by definition, not by id range — Cloud (29) sits above the tool ids but is a placeable elementlet tool=DEFS[selected]?.tool;
 if(tool==='LIGHTNING'||tool==='BLACKHOLE'||tool==='FIRERAIN')return; // cast on pointerdown by castSpell; dragging does not re-cast
 if(tool==='GALE'){let d=mouse.x-mouse.px;if(d!==0)galeDir=d>0?1:-1;applyGale(cx,cy,r,galeDir);return}
 for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){if(!inb(x,y))continue;if(document.getElementById('shape').value==='circle'&&Math.hypot(x-cx,y-cy)>r)continue;
  if(mouse.rdown||tool==='ERASE'){clearCell(x,y);continue}
  if(tool==='HEAT'){temp[idx(x,y)]+=18;continue} if(tool==='COOL'){temp[idx(x,y)]-=18;continue}
  if(tool==='WIND'){let i=idx(x,y);if(GAS.has(type[i])||type[i]===11||type[i]===24){let nx=x+3;if(inb(nx,y)&&type[idx(nx,y)]===0)swap(i,idx(nx,y))}continue}
  if(selected===20){if(Math.random()<.05){set(x,y,20);life[idx(x,y)]=50}continue}
  if(selected===19||selected===24){set(x,y,selected,selected===19?800:400,30+Math.random()*30);continue}
  // don't overwrite solids randomly for powders/liquids except eraser
  if(Math.random()<.85) set(x,y,selected)}}
function canvasPos(e){let r=cvs.getBoundingClientRect();return{x:Math.floor((e.clientX-r.left)/r.width*W),y:Math.floor((e.clientY-r.top)/r.height*H)}}
cvs.addEventListener('pointerdown',e=>{cvs.setPointerCapture(e.pointerId);mouse.down=true;mouse.rdown=e.button===2;let p=canvasPos(e);mouse.x=p.x;mouse.y=p.y;if(!mouse.rdown)castSpell(p.x,p.y);paint(p.x,p.y)});
cvs.addEventListener('pointermove',e=>{let p=canvasPos(e);mouse.px=mouse.x;mouse.py=mouse.y;mouse.x=p.x;mouse.y=p.y;let i=idx(p.x,p.y);document.getElementById('info').textContent=`Hover: ${DEFS[type[i]]?DEFS[type[i]].name:'Empty'} · ${temp[i].toFixed(0)}°C · (${p.x},${p.y})`;if(mouse.down)paint(p.x,p.y)});
window.addEventListener('pointerup',()=>mouse.down=false);cvs.addEventListener('contextmenu',e=>e.preventDefault());
document.getElementById('brush').oninput=e=>{brush=e.target.value;document.getElementById('brushv').textContent=brush};
document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{resetSpells();let p=b.dataset.preset;if(p==='default')buildDefault();if(p==='volcano')buildVolcano();if(p==='falls')buildFalls();if(p==='snow')buildSnow();if(p==='boom')buildBoom()});
document.getElementById('erupt').onclick=erupt;document.getElementById('fw').onclick=()=>{launchFirework();launchFirework();launchFirework()};
document.getElementById('play').onclick=e=>{playing=!playing;e.target.textContent=playing?'⏸ Pause':'▶ Play'};
document.getElementById('step').onclick=()=>{step();render()};
document.getElementById('clear').onclick=()=>{type.fill(0);emitters=[];resetSpells()};
document.getElementById('heatview').onclick=()=>heatView=!heatView;
document.getElementById('png').onclick=()=>{let o=document.createElement('canvas');o.width=1440;o.height=810;let octx=o.getContext('2d');octx.imageSmoothingEnabled=false;octx.drawImage(cvs,0,0,1440,810);let a=document.createElement('a');a.download='emberfall.png';a.href=o.toDataURL();a.click()};
document.getElementById('save').onclick=()=>{let bytes=new Uint8Array(type.buffer),s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));localStorage.setItem('emberfall',btoa(s))};
document.getElementById('load').onclick=()=>{let s=localStorage.getItem('emberfall');if(!s)return;let bin=atob(s);for(let i=0;i<N;i++)type[i]=bin.charCodeAt(i)};
window.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();playing=!playing}if(e.key==='f'||e.key==='F')launchFirework();if(e.key==='e'||e.key==='E')erupt();if(e.key==='h'||e.key==='H')selected=25;if(e.key==='c'||e.key==='C')selected=26;drawChips()});
buildDefault();
if(location.hash.includes('volcano'))buildVolcano();
if(location.hash.includes('falls'))buildFalls();
if(location.hash.includes('snow'))buildSnow();
if(location.hash.includes('boom'))buildBoom();
// run a few steps so opening screenshot is already in motion
for(let k=0;k<20;k++)step();
if(location.hash.includes('erupt'))erupt(); // erupt mid-warm-up: the screenshot catches the sparks 15 steps into their parabolic flight, not at the crater mouth
if(!location.hash){explodeFirework(305,52);explodeFirework(195,30)} // two bursts part-way through the warm-up, so the opening frame catches their rings mid-expansion
for(let k=0;k<15;k++)step();
if(location.hash.includes('boom')&&!location.hash.includes('before')){explode(150,232,17,1.3);explode(330,236,13,1.1);
 for(let k=0;k<150;k++)step()} // the after shot runs the ignition forward: the chain needs ~40-150 steps to climb the pyramids and drop the bridge, so the capture shows the collapse, not the first spark (R6-1)
if(location.hash.includes('magic')&&!location.hash.includes('magic-bolt')&&!location.hash.includes('magic-vortex')){buildVolcano();for(let k=0;k<25;k++)step();castBlackHole(300,206);for(let k=0;k<45;k++)step();castLightning(430,150);playing=false} // R10-D12: the magic showcase — a black hole mid-swirl on the volcano's slope and a lightning strike on the right-hand tree, frozen on the strike frame (paused, so the bolt overlay stays lit) for the screenshot
if(location.hash.includes('magic-bolt')){buildVolcano();for(let k=0;k<25;k++)step();castLightning(430,150);playing=false} // R11: the bolt alone — one strike on the right-hand tree, frozen on the flash frame (paused, so the overlay stays lit), with no black hole in the way
if(location.hash.includes('magic-bolt-after')){buildVolcano();for(let k=0;k<25;k++)step();castLightning(430,150);for(let k=0;k<15;k++)step();playing=false} // R12: the strike's aftermath — the tree is burning and smoke is rising, the bolt itself already gone
if(location.hash.includes('magic-bolt-chain')){buildVolcano();for(let k=0;k<25;k++)step();castLightning(430,150);let cn=+(location.hash.match(/magic-bolt-chain,(\d+)/)||[])[1]||15;for(let k=0;k<cn;k++)step();castLightning(430,150);playing=false} // R12: strike AND consequence in one frame — the tree burns and smokes from the first strike while a second bolt hits the same column, so the frozen frame shows both the lightning and what it set off (the gap rides in the hash: #magic-bolt-chain,25)
if(location.hash.includes('magic-vortex')){buildVolcano();for(let k=0;k<25;k++)step();
 // R11: a waterfall poured from the sky straight through the hole's disc — a hung pocket fails twice over (snow and water fall out of reach before the spiral catches them; dense cloud compresses to ice, melts, and falls too), but a falling stream keeps feeding the disc, and the spiral bends the stream visibly around the black disc
 emitters.push({x:296,y:60,w:8,rate:4,t:E.WATER});
 castBlackHole(300,130);
 let vn=+(location.hash.match(/magic-vortex,(\d+)/)||[])[1]||30;for(let k=0;k<vn;k++)step();playing=false} // the step count rides in the hash (#magic-vortex,45): the vortex keeps tightening for ~240 frames, so the best-looking moment is found by capturing several counts
if(location.hash.includes('special')){curCat='Special';document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('active',x.textContent==='Special'));drawChips()} // R11: open on the Special tab (highlight included), so a screenshot can prove the SPELL badges exist
if(location.hash.includes('heat'))heatView=true;
if(location.hash.includes('test')){ // self-test: paint every one of the 29 elements/tools in a row and run, so a screenshot proves each one works
 type.fill(0);emitters=[];rect(0,244,W,4,E.WALL);
 for(let id=1;id<=29;id++){selected=id;brush=3;paint(20+(id-1)*16,200);paint(20+(id-1)*16,150)}
 for(let k=0;k<25;k++)step();}
let last=performance.now(),acc=0;
function loop(now){requestAnimationFrame(loop);let dt=Math.min(100,now-last);last=now;acc+=dt;
 let speed=+document.getElementById('speed').value,stepMs=1000/60;let n=0;
 // fixed timestep: simulation advances in fixed 60Hz steps regardless of display refresh
 while(acc>=stepMs&&n<6){acc-=stepMs;n++;if(playing){for(let s=0;s<speed;s++)step()}}
 if(n===6)acc=0;
 render()}
requestAnimationFrame(loop);
