"use strict";
/* EMBERFALL — engine.js: the cellular-automaton simulation core.
   UPDATE MODEL: the grid is updated IN PLACE in a single buffer (no double
   buffering), so results depend on scan order by design — upd[] flags stop
   a cell moving twice per step and the alternating scan direction keeps
   flows unbiased. (Double buffering was reviewed and deferred in the fix
   instructions; do not change single cells without considering this.)
   480x270 grid (129,600 cells) in TypedArrays: type, temperature, life, aux.
   step() scans bottom-up with alternating left/right order per row; powders
   fall and pile, liquids fall and disperse, gases rise; density decides who
   displaces whom. react() holds the reaction table (lava+water -> stone+steam,
   acid dissolves / dilutes / detonates, salt melts ice, plants grow...),
   transitions() the phase changes (ice <-> water <-> steam, glass melts).
   Heat conduction is throttled to every 3rd frame per cell and explosions are
   capped per step, so the sim holds 60 fps even on a full screen. */
const W=480,H=270,N=W*H;
const type=new Uint8Array(N),temp=new Float32Array(N),life=new Int16Array(N),aux=new Uint8Array(N),upd=new Uint8Array(N),noise=new Uint8Array(N);
const vx=new Float32Array(N),vy=new Float32Array(N),fx=new Float32Array(N),fy=new Float32Array(N); // velocity + fractional position for ballistic particles (firework sparks, P0-3): only sparks use them, everything else stays a pure cellular automaton
const AMBIENT=new Float32Array(H); // air temperature by height (R6-2): a lapse rate — 20 C at the ground (y=240), colder with altitude, below freezing where the clouds live. Precomputed per row, so the per-step cost is one array lookup
for(let y=0;y<H;y++)AMBIENT[y]=20-Math.max(0,240-y)*0.13;
function ambientAt(y){return AMBIENT[Math.max(0,Math.min(H-1,y|0))]}
function resetTemps(){for(let y=0;y<H;y++){let a=AMBIENT[y];for(let x=0;x<W;x++)temp[y*W+x]=a}}
for(let i=0;i<N;i++){noise[i]=Math.random()*32|0;temp[i]=AMBIENT[(i/W)|0]}
let emitters=[],frame=0;
let structDirty=1,dgX0=1e9,dgY0=1e9,dgX1=-1,dgY1=-1,gravActive=true;
function markStruct(x,y){structDirty=1;if(x<dgX0)dgX0=x;if(x>dgX1)dgX1=x;if(y<dgY0)dgY0=y;if(y>dgY1)dgY1=y} // direct type writes (cloud->ice, lava crust) also register a structural change // R7-3: set whenever a solid cell is placed or removed (explosions, acid, building), with the bounding box of the change, so the structural pass only runs when the world actually changed — and only over the changed region
let cloudTotal=0,cloudCensusFrame=-9999; // R7-4: cloud-mass census for the saturation cap (recounted at most every 150 frames)
function recountClouds(){cloudTotal=0;for(let i=0;i<N;i++)if(type[i]===29)cloudTotal++;cloudCensusFrame=frame}
const idx=(x,y)=>y*W+x, inb=(x,y)=>x>=0&&x<W&&y>=0&&y<H;
function set(x,y,t,tmp,lf){x=Math.round(x);y=Math.round(y);if(!inb(x,y))return;let i=idx(x,y);if(SOLIDB[t]||SOLIDB[type[i]]){structDirty=1;let dx=i%W,dy=(i/W)|0;if(dx<dgX0)dgX0=dx;if(dx>dgX1)dgX1=dx;if(dy<dgY0)dgY0=dy;if(dy>dgY1)dgY1=dy}type[i]=t;temp[i]=tmp!==undefined?tmp:(t===15?1200:t===19?800:t===5||t===11?-8:t===17?110:(t===12||t===13||t===14||t===16)?20:AMBIENT[y]);life[i]=lf||0;aux[i]=Math.random()*7|0;vx[i]=0;vy[i]=0;fx[i]=0;fy[i]=0} // placed solids start at the local air temperature (R6-2); liquids keep their natural 20 C so a high waterfall source never freezes on the spot
function clearCell(x,y){x=Math.round(x);y=Math.round(y);if(!inb(x,y))return;let i=idx(x,y);if(SOLIDB[type[i]]){structDirty=1;let dx=i%W,dy=(i/W)|0;if(dx<dgX0)dgX0=dx;if(dx>dgX1)dgX1=dx;if(dy<dgY0)dgY0=dy;if(dy>dgY1)dgY1=dy}type[i]=0;temp[i]=AMBIENT[y];life[i]=0;vx[i]=0;vy[i]=0;fx[i]=0;fy[i]=0}
function swap(a,b){let t=type[a];type[a]=type[b];type[b]=t;let tt=temp[a];temp[a]=temp[b];temp[b]=tt;let l=life[a];life[a]=life[b];life[b]=l;let au=aux[a];aux[a]=aux[b];aux[b]=au;let f=vx[a];vx[a]=vx[b];vx[b]=f;f=vy[a];vy[a]=vy[b];vy[b]=f;f=fx[a];fx[a]=fx[b];fx[b]=f;f=fy[a];fy[a]=fy[b];fy[b]=f;
 if(type[a]===0)temp[a]=AMBIENT[(a/W)|0];if(type[b]===0)temp[b]=AMBIENT[(b/W)|0]} // R10-A4: air temperature belongs to the PLACE, not the parcel — a particle that moves vertically must not leave the destination row's ambient behind in the cell it vacated, or "empty" cells drift off their row's temperature and the heat view smears
function tryMove(x,y,nx,ny){if(!inb(nx,ny))return false;let a=idx(x,y),b=idx(nx,ny);if(upd[b])return false;if(type[b]===0){swap(a,b);upd[b]=1;return true}
 if((LIQUID.has(type[b])||GAS.has(type[b]))&&(DENS[type[a]]||0)>(DENS[type[b]]||0)){swap(a,b);upd[b]=1;return true}return false}
let boomsThisStep=0;const boomQueue=[]; // explosions past the per-step cap are queued for the next steps instead of being silently dropped (P2-1), so chain detonations always finish
function explode(cx,cy,r,power){if(boomsThisStep>=10){if(boomQueue.length<40)boomQueue.push([cx,cy,r,power]);return}doExplode(cx,cy,r,power)}
function doExplode(cx,cy,r,power){boomsThisStep++;for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){if(!inb(x,y))continue;let d=Math.hypot(x-cx,y-cy);if(d>r)continue;let i=idx(x,y),t=type[i];if(t===1||t===6)continue;if(t===3&&Math.random()<.6)continue;let p=1-d/r;if(Math.random()<p*power){if(Math.random()<.35)set(x,y,E.FIRE,900,20+Math.random()*30);else if(Math.random()<.25)set(x,y,E.SMOKE,300,60);else clearCell(x,y)}}} // R10-A4: no residual 600 C stamped on the cell afterwards — a cell the blast emptied keeps the ambient temperature clearCell gave it, so the heat view no longer shows hot air where the explosion passed
function ballisticCount(){let n=0;for(let i=0;i<N;i++)if(type[i]===24&&(vx[i]||vy[i]))n++;return n}
function explodeFirework(x,y){ // velocity-based burst (R4-3): three concentric rings, 200 sparks, placed as EXACT left-right mirror pairs with no random jitter — the opening instant is perfectly symmetric, and each ring's sparks sit ON the circle's line (dense enough to read as a line, not a dot cloud). After the opening, gravity takes them as before; fading trails are drawn in render.js
 let hue=Math.random()*6|0;const rings=[{n:84,sp:1.9,r:13},{n:64,sp:1.25,r:10},{n:52,sp:0.7,r:7}]; // spawn radii sized so the ring's circumference can actually hold its sparks (a radius-2 ring fits ~16 cells, not 84 — tight rings silently stacked and overwrote most sparks)
 const free=(px,py)=>inb(px,py)&&(type[idx(px,py)]===0||GAS.has(type[idx(px,py)]));
 const place=(px,py,pvx,pvy,life)=>{set(px,py,E.SPARK,120,life);let i=idx(px,py);aux[i]=hue;vx[i]=pvx;vy[i]=pvy};
 for(let rg of rings){let q=rg.n/4;
  for(let k=0;k<=q;k++){let a=k/q*Math.PI/2,dx=Math.cos(a),dy=Math.sin(a)*0.74; // ONE quadrant, mirrored into all four — exact symmetry on both axes
   let sp=rg.sp*(1+0.05*Math.cos(2*a)),life=70+Math.round(25*(1+Math.cos(2*a))); // speed and life are mirror-even functions of the angle, so every mirrored copy matches exactly
   let rx=Math.round(dx*rg.r),ry=Math.round(dy*rg.r);
   let cells=[[rx,ry,1,1]];if(rx!==0)cells.push([-rx,ry,-1,1]);if(ry!==0)cells.push([rx,-ry,1,-1]);if(rx!==0&&ry!==0)cells.push([-rx,-ry,-1,-1]);
   if(cells.every(c=>free(x+c[0],y+c[1])))for(let c of cells)place(x+c[0],y+c[1],dx*sp*c[2],dy*sp*c[3],life); // all-or-none: a blocked cell never breaks the symmetry
  }}}
function moveBallistic(x,y,i){ // one step of free flight for a spark with velocity: integrate, apply gravity + drag, walk whole cells via swap; blocked axis loses its velocity. Returns true while still ballistic
 fx[i]+=vx[i];fy[i]+=vy[i];vy[i]+=0.028;vx[i]*=0.985;vy[i]*=0.995;
 let cx=x,cy=y;
 while(fx[i]>=1||fx[i]<=-1){let d=fx[i]>0?1:-1,ni=idx(cx+d,cy);if(inb(cx+d,cy)&&(type[ni]===0||GAS.has(type[ni]))){swap(i,ni);upd[ni]=1;fx[ni]-=d;cx+=d;i=ni}else{vx[i]=0;fx[i]=0;break}} // note: the fraction lives at the spark's NEW index after swap — decrement it there, never at the old index
 while(fy[i]>=1||fy[i]<=-1){let d=fy[i]>0?1:-1,ni=idx(cx,cy+d);if(inb(cx,cy+d)&&(type[ni]===0||GAS.has(type[ni]))){swap(i,ni);upd[ni]=1;fy[ni]-=d;cy+=d;i=ni}else{vy[i]=0;fy[i]=0;break}}
 if(vx[i]*vx[i]+vy[i]*vy[i]<0.02){vx[i]=0;vy[i]=0;fx[i]=0;fy[i]=0;return false} return true}
function ignite(x,y){if(!inb(x,y))return;let i=idx(x,y),t=type[i];if(t===10){explode(x,y,10,1)}else if(t===21){explode(x,y,20,1.2)}else if(t===13||t===2||t===22){set(x,y,E.FIRE,800,40)}else if(t===20){life[i]=Math.min(life[i],3)}}
/* ---- R10-C: the four spells. They are TOOLS, not elements: the roster stays
   at 29 and react()/transitions() keep their shape. Lightning is a one-shot
   that writes heat, phase changes and sparks into the grid and leaves a
   polyline in spells.bolt for render.js to flash for a frame or two; the
   black hole and the fire rain keep small state objects here and act once
   per step() through spellStep(); the gale is a direct brush action. ---- */
let spells={bolt:null,hole:null,rain:null,nova:null,stats:{absorbed:0,returned:0}}; // R11: nova is the multi-wave return of a detonated hole (its queue drains over successive waves); stats counts what the hole ate and what the nova gave back, so mass conservation is measurable
let fireballs=[];
function resetSpells(){spells={bolt:null,hole:null,rain:null,nova:null,stats:{absorbed:0,returned:0}};fireballs=[]}
function surfaceAt(x){for(let y=0;y<H;y++){let t=type[idx(x,y)];if(t!==0&&!GAS.has(t))return y}return H-1}
function castLightning(x,y){ // R10-C7: a branched strike from the sky to the surface of the clicked column. One click, one bolt
 x=Math.max(2,Math.min(W-3,Math.round(x)));let gy=surfaceAt(x),topY=Math.max(0,gy-58);
 let segs=[],path=[],px=x;
 for(let yy=topY;yy<=gy;yy++){path.push([px,yy]);if(yy<gy&&Math.random()<.45)px+=Math.random()<.5?-1:1;if(px<x-1)px++;if(px>x+1)px--;px=Math.max(1,Math.min(W-2,px))}
 segs.push(path);
 let nb=2+(Math.random()<.5?1:0); // branches fork off the main channel and grope downward
 for(let b=0;b<nb;b++){let s0=path[(path.length*(0.3+Math.random()*0.4))|0];if(!s0)continue;let bp=[[s0[0],s0[1]]],bx=s0[0],by=s0[1],dir=Math.random()<.5?-1:1,len=8+Math.random()*10;
  for(let k=0;k<len;k++){by++;bx+=dir+(Math.random()<.4?(Math.random()<.5?-1:1):0);if(!inb(bx,by))break;bp.push([bx,by])}
  segs.push(bp)}
 for(let s of segs)for(let c of s){if(!inb(c[0],c[1]))continue;let i=idx(c[0],c[1]);if(type[i]===3)temp[i]=Math.min(1250,temp[i]+800);else if(type[i])temp[i]=Math.min(1250,temp[i]+500)} // the channel superheats what it touches; metal takes the pulse deepest
 for(let yy=gy-4;yy<=gy+4;yy++)for(let xx=x-4;xx<=x+4;xx++){if(!inb(xx,yy)||Math.hypot(xx-x,yy-gy)>4.5)continue;let i=idx(xx,yy),t=type[i];
  if(t===2||t===22||t===13||t===10||t===21)ignite(xx,yy); // wood, plant, oil catch; gunpowder and bombs go up through the usual chain
  else if(t===12||t===16)set(xx,yy,E.STEAM,150,90); // water flash-boils
  else if((t===7||t===8)&&Math.random()<.3)set(xx,yy,E.GLASS,500); // sand and dirt fuse into lightning glass
  else if(t===3){temp[i]=Math.min(1250,temp[i]+800);for(let d of[[1,0],[-1,0],[0,1],[0,-1]]){let nx=xx+d[0],ny=yy+d[1];if(inb(nx,ny))temp[idx(nx,ny)]+=300}}} // metal conducts the strike into its neighbours
 for(let k=0;k<14;k++){let sx=x+(Math.random()*5|0)-2,sy=gy-1-(Math.random()*3|0);if(inb(sx,sy)&&(type[idx(sx,sy)]===0||GAS.has(type[idx(sx,sy)]))){set(sx,sy,E.SPARK,120,30+Math.random()*20);let i=idx(sx,sy);vx[i]=(Math.random()-0.5)*1.6;vy[i]=-Math.random()*1.2}}
 spells.bolt={segs:segs,until:frame+2}; // render.js flashes the polyline for a frame or two, then it is gone — lightning does not linger
}
const HOLE_R=14,HOLE_LIFE=240;
const HOLE_TAKE=new Set([...POWDER,...LIQUID,...GAS,29]); // solids are exempt; cloud (29) is vapour, so the hole drinks it too
function castBlackHole(x,y){ // R10-C8: a placed field, one at a time. The affected-cell list is computed ONCE here and reused every step — no per-frame world scan
 if(spells.hole)novaHole(); // replacing a live hole detonates it first: what it ate is never silently lost
 let cells=[];
 for(let dy=-HOLE_R;dy<=HOLE_R;dy++)for(let dx=-HOLE_R;dx<=HOLE_R;dx++){let d2=dx*dx+dy*dy;if(d2<=HOLE_R*HOLE_R)cells.push([dx,dy,d2])}
 cells.sort((a,b)=>a[2]-b[2]); // innermost first, so the core clears space for the spiral behind it
 spells.hole={x:Math.round(x),y:Math.round(y),until:frame+HOLE_LIFE,cells:cells,counts:{}};
}
function novaHole(){let h=spells.hole;if(!h)return;spells.hole=null;
 const TRANSMUTE={12:17,16:17,17:24,18:24,19:24,29:11,13:19,10:24,15:23}; // R11: what the hole ate returns CHANGED — water and salt water as steam, steam/smoke/fire as sparks, cloud as snow, oil as flame, gunpowder as sparks, and now lava as STONE (molten rock cools into solid rock: the same phase-change logic as water becoming steam, so lava is no longer the one thing that comes back unchanged). Sand, dirt, salt, snow and acid return as themselves
 let out=[];
 for(let k in h.counts){let t=+k,nt=TRANSMUTE[t]!==undefined?TRANSMUTE[t]:t;for(let n=0;n<h.counts[k];n++)out.push(nt)}
 if(spells.nova){spells.nova.queue.push(...out);novaRing(h.x,h.y);return} // a nova is still draining from an earlier hole: the new meal joins its queue instead of overwriting it, so nothing is lost to a re-cast — but the ring still fires, so the detonation is visible every time (R12)
 spells.nova={x:h.x,y:h.y,queue:out,wave:0,at:frame,zero:0};
 novaWave(); // the first wave fires at once, so the detonation is visible the moment the hole ends
 novaRing(h.x,h.y);
}
function novaRing(x,y){for(let k=0;k<26;k++){let a=k/26*Math.PI*2,xx=x+Math.round(Math.cos(a)*(HOLE_R+2)),yy=y+Math.round(Math.sin(a)*(HOLE_R+2)); // a ring of sparks carries the nova visually even when the hole ate little
  if(inb(xx,yy)&&type[idx(xx,yy)]===0){set(xx,yy,E.SPARK,120,40);let i=idx(xx,yy);vx[i]=Math.cos(a)*1.1;vy[i]=Math.sin(a)*1.1}}}
function novaWave(){let nv=spells.nova;if(!nv)return; // R11: mass conservation — the old code capped one burst at 420 cells and dropped the rest, so a big meal vanished. The return now comes in waves of up to 420 every 30 frames, each wave's ring wider than the last, until the queue is empty: what the hole ate is what the nova gives back
 let R=HOLE_R+7+Math.min(24,nv.wave*10),placed=0,q=nv.queue;nv.queue=[];
 for(let t of q){if(placed>=420){nv.queue.push(t);continue}
  let done=false;
  for(let tries=0;tries<8&&!done;tries++){let a=Math.random()*Math.PI*2,r=3+Math.random()*R,xx=nv.x+Math.round(Math.cos(a)*r),yy=nv.y+Math.round(Math.sin(a)*r);
   if(inb(xx,yy)&&(type[idx(xx,yy)]===0||GAS.has(type[idx(xx,yy)]))){set(xx,yy,t);placed++;spells.stats.returned++;done=true}}
  if(!done)nv.queue.push(t)} // no room in this ring: kept for the next, wider wave — never dropped
 nv.wave++;
 if(!nv.queue.length){spells.nova=null;return}
 nv.zero=placed===0?nv.zero+1:0;
 if(nv.zero>=3){spells.nova=null;return} // safety valve: three waves in a row that place nothing means the sky is solid; the remainder is abandoned rather than stalling the game forever (unreachable in practice — the ring widens to r45)
 nv.at=frame+30;
}
function holeStep(){let h=spells.hole;if(!h)return;
 if(frame>=h.until){novaHole();return}
 for(let c of h.cells){let x=h.x+c[0],y=h.y+c[1];if(!inb(x,y))continue;let i=idx(x,y),t=type[i];if(!HOLE_TAKE.has(t))continue;
  if(c[2]<=4){h.counts[t]=(h.counts[t]||0)+1;spells.stats.absorbed++;clearCell(x,y);continue} // reached the core: absorbed, and counted by kind for the nova
  if(Math.random()<0.45)continue; // a stately spiral, not a teleport: each particle steps inward on a little over half the ticks
  let len=Math.sqrt(c[2]),ux=-c[0]/len,uy=-c[1]/len;
  let sx=Math.round(ux*0.72-uy*0.72),sy=Math.round(uy*0.72+ux*0.72); // inward + tangential = the spiral
  if(sx===0&&sy===0)sx=ux>0?1:-1;
  let nx=x+sx,ny=y+sy;if(!inb(nx,ny))continue;let j=idx(nx,ny),tt=type[j];
  if(tt===0||(GAS.has(tt)&&(POWDER.has(t)||LIQUID.has(t))))swap(i,j)} // powders and liquids also sink through vapour on their way in
}
function castFireRain(x,y){spells.rain={x:Math.round(x),y:Math.round(y),until:frame+90}} // R10-C10: ~90 frames of fireballs over a ~30-cell radius
function fireballImpact(cx,cy){ // small and direct: resolved here, never through the explosion queue, so a sky full of fireballs cannot flood the per-step explosion cap
 for(let y=cy-4;y<=cy+4;y++)for(let x=cx-4;x<=cx+4;x++){if(!inb(x,y))continue;let d=Math.hypot(x-cx,y-cy);if(d>4.5)continue;let i=idx(x,y),t=type[i];
  if(t===5||t===11){set(x,y,E.WATER,5);continue} // snow and ice melt on the spot
  if(t===2||t===22||t===13||t===10||t===21){ignite(x,y);continue}
  if(t===1||t===6)continue;
  if(d<2.5&&Math.random()<0.5)clearCell(x,y)}
 for(let k=0;k<3;k++){let x=cx+(Math.random()*3|0)-1,y=cy-1;if(inb(x,y)&&type[idx(x,y)]===0)set(x,y,E.FIRE,800,25)}
}
function rainStep(){let r=spells.rain;
 if(r){if(frame>=r.until)spells.rain=null;
  else for(let k=0;k<2;k++){if(fireballs.length<42)fireballs.push({x:r.x+(Math.random()*61-30),y:Math.max(0,r.y-40-Math.random()*10),vx:(Math.random()-0.5)*0.3,vy:1.2+Math.random()*0.6})}}
 for(let n=fireballs.length-1;n>=0;n--){let f=fireballs[n];f.vy+=0.09;f.x+=f.vx;f.y+=f.vy;
  let cx=Math.round(f.x),cy=Math.round(f.y);
  if(cy>=H-1){fireballs.splice(n,1);fireballImpact(cx,H-1);continue}
  if(!inb(cx,cy)){fireballs.splice(n,1);continue}
  let t=type[idx(cx,cy)];
  if(t!==0&&!GAS.has(t)){fireballs.splice(n,1);fireballImpact(cx,cy)}}
}
function applyGale(cx,cy,r,dir){ // R10-C9: the Wind tool's stronger sibling, cast by dragging. Gases, snow, sparks and clouds are shoved up to 5 cells sideways; liquid surfaces ripple; fire itself never moves, but fuel beside a fire catches more readily. A cloud can be herded across the sky and made to rain somewhere else — weather control
 dir=dir<0?-1:1;
 for(let y=cy-r;y<=cy+r;y++)for(let xi=0;xi<=2*r;xi++){let x=dir>0?cx+r-xi:cx-r+xi; // walk AGAINST the push, so a shoved cell is not met again and chain-shoved in the same pass
  if(!inb(x,y)||Math.hypot(x-cx,y-cy)>r)continue;let i=idx(x,y),t=type[i];
  if((GAS.has(t)&&t!==19)||t===11||t===24||t===29){
   let nx=x;for(let s=0;s<5;s++){let tx2=nx+dir;if(!inb(tx2,y)||type[idx(tx2,y)]!==0)break;nx=tx2}
   if(nx!==x)swap(i,idx(nx,y));continue}
  if(LIQUID.has(t)){
   if(y>0&&(type[idx(x,y-1)]===0||GAS.has(type[idx(x,y-1)]))&&Math.random()<0.35){let nx=x+dir*(1+(Math.random()<0.4?1:0));if(inb(nx,y)&&type[idx(nx,y)]===0)swap(i,idx(nx,y))}continue}
  if((t===2||t===13||t===22||t===10)&&Math.random()<0.06){
   let nearFire=false;for(let d of[[1,0],[-1,0],[0,1],[0,-1]])if(inb(x+d[0],y+d[1])&&type[idx(x+d[0],y+d[1])]===19)nearFire=true;
   if(nearFire)ignite(x,y)}}
}
function spellStep(){holeStep();rainStep();if(spells.nova&&frame>=spells.nova.at)novaWave()}
const INERT=new Set([1,6,7,8,23]); // wall, brick, sand, dirt, stone: no reactions of their own (other elements react with them), so step() skips their react() — a big saving on terrain-heavy screens
function react(x,y){let i=idx(x,y),t=type[i];if(!t)return;
 // ignition scan: any hot neighbour heats / ignites flammables & explosives reliably
 if(t===10||t===21||t===2||t===13||t===22){let hot=false;for(let d of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){let nx=x+d[0],ny=y+d[1];if(inb(nx,ny)){let nt2=type[idx(nx,ny)];if(nt2===19||nt2===15)hot=true}} // fire and lava ignite; firework sparks deliberately do not, so celebrations can't set off the player's (or the showcase's) gunpowder
  if(hot){temp[i]+=45; if(t===10&&Math.random()<.35){explode(x,y,11,1);return} if(t===21&&Math.random()<.2){explode(x,y,20,1.2);return} if((t===2||t===13||t===22)&&Math.random()<.12){ignite(x,y);return}}}
 // priority pre-scan (P1-2): the fast, dramatic pairs are checked against ALL four neighbours every step, so lava flashes water to stone on contact instead of waiting for the random pick below
 for(let d of[[1,0],[-1,0],[0,1],[0,-1]]){let nx=x+d[0],ny=y+d[1];if(!inb(nx,ny))continue;let j2=idx(nx,ny),nt2=type[j2];
  if((t===15&&nt2===12)||(t===12&&nt2===15)){let li=t===15?i:j2,wi=t===15?j2:i;set((li%W),(li/W|0),E.STONE,400);set((wi%W),(wi/W|0),E.STEAM,150,80);return}
  if(t===15&&(nt2===2||nt2===13||nt2===22||nt2===10)){ignite(nx,ny);return}
  if(t===14&&nt2===10&&Math.random()<.1){explode(x,y,9,.9);return}}
 // pick a random neighbor
 let dirs=[[1,0],[-1,0],[0,1],[0,-1]],d=dirs[Math.random()*4|0],nx=x+d[0],ny=y+d[1];if(!inb(nx,ny))return;let j=idx(nx,ny),nt=type[j];
 // heat conduction, throttled to every 3rd frame per cell (perf); air (empty) does not conduct, so ice/snow persist until something warm touches them
 if(nt!==0&&(frame+i)%3===0){let cond=(t===3?0.25:0.06); temp[i]+=(temp[j]-temp[i])*cond*Math.random()*3}
 // specific reactions
 if(t===15&&(nt===2||nt===13||nt===22||nt===10))ignite(nx,ny); // (lava+water is handled in the priority pre-scan above)
 if(t===14&&(nt===3||nt===2||nt===23||nt===8)){let violent=nt===3;if(Math.random()<(violent?.14:.06)){clearCell(nx,ny); // dissolving: bubbles + smoke, metal reacts violently with sparks
   if(Math.random()<.6)set(x,y,violent?E.SPARK:E.SMOKE,violent?500:80,violent?25:50);if(Math.random()<.4)clearCell(x,y)}}
 if(t===14&&nt===12){if(Math.random()<.05)set(x,y,E.WATER,30)} // acid diluted by water -> harmless
 if(t===14&&nt===10){if(Math.random()<.1)explode(x,y,9,.9)} // surprise: acid + gunpowder detonates
 if(t===14&&nt===13){if(Math.random()<.05){set(nx,ny,E.FIRE,700,30);set(x,y,E.SMOKE,200,60)}} // surprise: acid + oil ignites, toxic smoke
 if((t===9&&nt===12)||(t===12&&nt===9)){if(Math.random()<.08)set(t===12?i:j,E.SALTWATER,20)}
 if((t===9&&nt===5)||(t===5&&nt===9)){if(Math.random()<.05)set(t===5?i:j,E.WATER,2)}
 if(t===22&&nt===12){if(Math.random()<.03&&inb(x,y-1)&&type[idx(x,y-1)]===0)set(x,y-1,E.PLANT,20)}
 if(t===12&&nt===19){set(nx,ny,E.STEAM,120,60);clearCell(x,y)}
 // ignition by temperature / neighbours
 if((nt===19||nt===15)&&(t===2||t===13||t===22)){if(Math.random()<.08)ignite(x,y)} // fire/lava only — sparks (24) excluded on purpose, same rule as the ignition scan
 if(nt===19&&t===10&&Math.random()<.3)explode(x,y,11,1);
 if(nt===19&&t===21&&Math.random()<.2)explode(x,y,20,1.2);
}
const NO_PHASE=new Set([1,3,6,7,8,9,14,20,21,23,24]); // R10-B5: wall, metal, brick, sand, dirt, salt, acid, firework, bomb, stone, spark — no phase change, no ignition threshold and no special temperature model in transitions(); for these types the function below would run the whole branch chain, fire nothing, and apply only the generic ambient relax. Doing exactly that relax here and returning early is behaviour-identical (the regression suite's behaviour checks cover it) and skips the chain for the most common cells in the world (terrain)
function transitions(x,y){let i=idx(x,y),t=type[i],T=temp[i];
 if(NO_PHASE.has(t)){temp[i]+=(AMBIENT[y]-T)*0.002;return}
 if(t===29){ // CLOUD (R7-4): holds sub-zero cold like ice does; heated past freezing it turns to ice IN PLACE (keeping its heat, so the ice soon melts again — rain); a fully packed 5x5 heart of cloud is compressed into ice too
  temp[i]+=(Math.min(AMBIENT[y],-2)-T)*0.02;
  if(T>2){type[i]=E.ICE;markStruct(x,y);return}
  if((frame+i)%7===0){let full=true;for(let dy=-2;dy<=2&&full;dy++)for(let dx=-2;dx<=2;dx++){if(!inb(x+dx,y+dy)||type[idx(x+dx,y+dy)]!==29){full=false;break}}
   if(full&&Math.random()<.05){type[i]=E.ICE;temp[i]=-4;markStruct(x,y);return}}
 } else if(t===17&&y<=90){ // steam in the cold upper air (R7-4): it chills fast toward the sub-zero ambient, and once cold it condenses into CLOUD — the rising half of the water cycle. Gated to the cloud layer, so steam near the ground never clouds over. The sky saturates: a periodic census caps the total cloud mass, so a forever-steaming boiler grows a modest steam cloud, not an endless one
  temp[i]+=(AMBIENT[y]-T)*0.08;
  if(T<35&&Math.random()<.08){if(frame-cloudCensusFrame>150)recountClouds(); if(cloudTotal<1500){set(x,y,E.CLOUD);cloudTotal++;return}}
 }
 if(t===5&&T>2)set(x,y,E.WATER,5); else if(t===11&&T>2)set(x,y,E.WATER,5);
 else if((t===12||t===16)&&T>102)set(x,y,E.STEAM,115,90); else if((t===12||t===16)&&T<-2)set(x,y,E.ICE,-5);
 else if(t===17&&T<85){if(Math.random()<.02)set(x,y,E.WATER,80)}
 else if(t===17&&T>130){ // steam explosion: superheated steam boxed in by solids bursts out
   let solidN=0;for(let d of[[1,0],[-1,0],[0,1],[0,-1]]){let nx=x+d[0],ny=y+d[1];if(inb(nx,ny)&&SOLID.has(type[idx(nx,ny)]))solidN++}
   if(solidN>=3&&Math.random()<.03)explode(x,y,5,.9)}
 else if(t===4&&T>900)set(x,y,E.LAVA,1000);
 else if(t===2&&T>320)set(x,y,E.FIRE,800,50); else if(t===13&&T>220)set(x,y,E.FIRE,800,50);
 else if(t===10&&T>170)explode(x,y,11,1); else if(t===22&&T>280)set(x,y,E.FIRE,800,40);
 // cooling toward ambient slowly for non-lava; ice/snow are cold stores and hold their cold. CLOUD is exempt (R10-A3): it already relaxes toward its own sub-zero pin in the branch above, and applying this generic relax as well pulled it toward the (possibly warm) ambient a second time — the double relaxation kept low clouds hovering near 0 C instead of holding their designed sub-zero cold
 if(t===5||t===11) temp[i]+=(-8-T)*0.002; else if(t!==15&&t!==19&&t!==29) temp[i]+=(AMBIENT[y]-T)*0.002; // relax toward the air temperature AT THIS HEIGHT (R6-2), not a global 20 C — this is what used to warm the clouds' glass cores until the ice melted
 if(t===15){ // lava heat model (P2-2): a cell buried in lava (2+ lava neighbours) is held molten by the mass around it; surface and isolated lava loses heat and crusts into stone below 650 C — no more blanket re-pin, so cooling is a real path
   let ln=0;for(let d of[[1,0],[-1,0],[0,1],[0,-1]]){let nx=x+d[0],ny=y+d[1];if(inb(nx,ny)&&type[idx(nx,ny)]===15)ln++}
   if(ln>=2)temp[i]=1150+Math.random()*100; else {temp[i]-=2.2; if(temp[i]<650){type[i]=E.STONE;markStruct(x,y)}}}
 if(t===19)temp[i]=750+Math.random()*150;
}
const SOLIDB=new Uint8Array(256); SOLID.forEach(v=>SOLIDB[v]=1);
const supArr=new Uint8Array(N),gravSeen=new Uint8Array(N),compMark=new Uint8Array(N);
let needFull=false; // R10-A2: set by a windowed pass that deferred an edge-touching component; step() then runs a full pass on the next gravity tick
function gravityStep(full){ // structural gravity for solid blocks (R7-3), run every few frames: flood support from the bedrock band and from anything resting on powder (powders always count as ground — they settle themselves); support spreads through touching solids, so a house, a dam or a boiler stands as one body. Any solid component the flood cannot reach drops one cell per pass as a rigid body until it lands. Since R8-2, PLANT is included like any other material: vegetation whose ground gives way comes down with it
 const stack=[]; const solids=[];
 // windowed pass: when the structural change is localised, only that region (plus a margin) is re-evaluated — a blast under one corner of a house costs a neighbourhood scan, not a world scan. Direct calls (tests) and the slow backstop use the full pass
 let wx0=0,wy0=0,wx1=W-1,wy1=H-1;
 if(!full&&dgX1>=0){let mx0=Math.max(0,dgX0-24),my0=Math.max(0,dgY0-24),mx1=Math.min(W-1,dgX1+24),my1=Math.min(H-1,dgY1+24);
  if((mx1-mx0+1)*(my1-my0+1)<N*0.6){wx0=mx0;wy0=my0;wx1=mx1;wy1=my1}}
 for(let y=wy0;y<=wy1;y++)supArr.fill(0,y*W+wx0,y*W+wx1+1); // R10-B6: clear only the rows and columns this pass actually uses, not all N cells
 for(let y=wy0;y<=wy1;y++)for(let x=wx0;x<=wx1;x++){let i=y*W+x;let t=type[i];if(!SOLIDB[t])continue;solids.push(i);
  if(y>=H-8||(y+1<H&&POWDER.has(type[i+W]))||x===0||x===W-1||y===0||y===H-1){supArr[i]=1;stack.push(i)}} // R10-A2: only the WORLD's edges anchor a solid (a structure can lean on the border of the world itself). A window's interior edges no longer anchor: they used to hold up any long structure that merely crossed the scan window, so a bridge whose footing was cut outside the window never fell
 while(stack.length){let i=stack.pop(),x=i%W,y=(i/W)|0;
  if(x>wx0&&SOLIDB[type[i-1]]&&!supArr[i-1]){supArr[i-1]=1;stack.push(i-1)}
  if(x<wx1&&SOLIDB[type[i+1]]&&!supArr[i+1]){supArr[i+1]=1;stack.push(i+1)}
  if(y>wy0&&SOLIDB[type[i-W]]&&!supArr[i-W]){supArr[i-W]=1;stack.push(i-W)}
  if(y<wy1&&SOLIDB[type[i+W]]&&!supArr[i+W]){supArr[i+W]=1;stack.push(i+W)}}
 // R9-2 vegetation sag: ground cover (plant cells NOT connected to any wood) must hug the surface cell by cell. A draped grass band is a single component whose ends touch ground, so the component test calls the whole band supported even when settled powder drops away beneath its middle and the band hangs as an arc (the volcano dirt mound did exactly this while the audit passed). Wood-connected plant is exempt: branches are supposed to hold a crown's leaves over air.
 if(full){let woodLinked=new Uint8Array(N),wq=[]; // full passes only: in a windowed pass a crown whose trunk lies outside the window has no wood seed inside it, and its rim leaves would be misread as ground cover and sag off the tree (this stranded a leaf in the Falls scene)
  for(let si=0;si<solids.length;si++){let i=solids[si];if(type[i]===2&&!woodLinked[i]){woodLinked[i]=1;wq.push(i)}}
  while(wq.length){let c=wq.pop(),cx=c%W,cy=(c/W)|0;
   if(cx>0&&(type[c-1]===2||type[c-1]===22)&&!woodLinked[c-1]){woodLinked[c-1]=1;wq.push(c-1)}
   if(cx<W-1&&(type[c+1]===2||type[c+1]===22)&&!woodLinked[c+1]){woodLinked[c+1]=1;wq.push(c+1)}
   if(cy>0&&(type[c-W]===2||type[c-W]===22)&&!woodLinked[c-W]){woodLinked[c-W]=1;wq.push(c-W)}
   if(cy<H-1&&(type[c+W]===2||type[c+W]===22)&&!woodLinked[c+W]){woodLinked[c+W]=1;wq.push(c+W)}}
  let sagCells=[];
  for(let si=0;si<solids.length;si++){let i=solids[si];if(type[i]===22&&!woodLinked[i]&&i+W<N&&type[i+W]===0)sagCells.push(i)}
  sagCells.sort((a,b)=>b-a); // bottom rows first, so a settling mat stacks instead of swapping through itself
  for(let i of sagCells){if(type[i]===22&&type[i+W]===0){let t0=temp[i],l0=life[i],a0=aux[i];type[i]=0;temp[i]=AMBIENT[(i/W)|0]; // R10-A4: a vacated cell is air at the local ambient temperature, never a hot ghost of what left it
   type[i+W]=22;temp[i+W]=t0;life[i+W]=l0;aux[i+W]=a0;vx[i+W]=0;vy[i+W]=0;fx[i+W]=0;fy[i+W]=0;gravActive=true}}}
 const comps=[],seenList=[];
 for(let si=0;si<solids.length;si++){let i=solids[si];if(supArr[i]||gravSeen[i])continue;
  let cells=[],q=[i],bottom=0,edge=false;gravSeen[i]=1;seenList.push(i);
  while(q.length){let c=q.pop();cells.push(c);let cy=(c/W)|0;if(cy>bottom)bottom=cy;let cx=c%W;
   if((cx===wx0&&wx0>0)||(cx===wx1&&wx1<W-1)||(cy===wy0&&wy0>0)||(cy===wy1&&wy1<H-1))edge=true; // the component runs off the scan window through an interior edge: its support may live outside, so this pass cannot judge it
   if(cx>wx0&&SOLIDB[type[c-1]]&&!supArr[c-1]&&!gravSeen[c-1]){gravSeen[c-1]=1;seenList.push(c-1);q.push(c-1)}
   if(cx<wx1&&SOLIDB[type[c+1]]&&!supArr[c+1]&&!gravSeen[c+1]){gravSeen[c+1]=1;seenList.push(c+1);q.push(c+1)}
   if(cy>wy0&&SOLIDB[type[c-W]]&&!supArr[c-W]&&!gravSeen[c-W]){gravSeen[c-W]=1;seenList.push(c-W);q.push(c-W)}
   if(cy<wy1&&SOLIDB[type[c+W]]&&!supArr[c+W]&&!gravSeen[c+W]){gravSeen[c+W]=1;seenList.push(c+W);q.push(c+W)}}
  if(edge&&!full){needFull=true;continue} // R10-A2: defer edge-touching components to a full pass, which sees their whole body and their real support — a severed bridge spanning the window is dropped by that pass, an intact one is held by it
  comps.push({cells:cells,bottom:bottom})}
 for(let i of seenList)gravSeen[i]=0;
 comps.sort((a,b)=>b.bottom-a.bottom); // lowest components move first, so stacked debris cascades instead of interpenetrating
 let movedComps=0;
 for(let comp of comps){let cells=comp.cells;
  for(let c of cells)compMark[c]=1;
  let ok=true;
  for(let c of cells){let below=c+W;if(below>=N||(type[below]!==0&&type[below]!==29&&!compMark[below])){ok=false;break}}
  if(ok){let data=cells.map(c=>[type[c],temp[c],life[c],aux[c]]);
   let swaps=[]; // cloud cells in the way are pushed UP into the vacated cells (R7-4): ice formed inside a cloud sinks through it instead of lodging in the vapour. The cloud keeps its OWN temperature (R10-A3): set() would respawn it at the row's ambient — warm air — and the cloud would lose the sub-zero cold it is designed to hold
   for(let c of cells){if(type[c+W]===29)swaps.push([c,temp[c+W]])}
   for(let c of cells){type[c]=0;temp[c]=AMBIENT[(c/W)|0]} // R10-A4: as in the sag sweep — falling debris must not leave its heat behind in the air it vacated
   cells.forEach((c,k)=>{let d=c+W;type[d]=data[k][0];temp[d]=data[k][1];life[d]=data[k][2];aux[d]=data[k][3];vx[d]=0;vy[d]=0;fx[d]=0;fy[d]=0});
   for(let s of swaps)if(type[s[0]]===0)set(s[0],(s[0]/W)|0,29,s[1]);movedComps++}
  for(let c of cells)compMark[c]=0}
 gravActive=movedComps>0; structDirty=0; dgX0=1e9;dgY0=1e9;dgX1=-1;dgY1=-1;
}
function step(){
 upd.fill(0); boomsThisStep=0; frame++;
 if(frame%5===0&&(structDirty||gravActive||needFull)){gravityStep(needFull);needFull=false}else if(frame%120===0)gravityStep(true); // 2-second backstop (R8-2): settling powder can strand vegetation without ever touching a solid — the backstop bounds how long grass or debris can hover before the next full pass // throttled structural pass (R7-3): runs when solids changed, with a slow backstop for support lost to erosion; 1 cell per pass = a crumbling fall, not a teleport
 while(boomQueue.length&&boomsThisStep<10){let q=boomQueue.shift();doExplode(q[0],q[1],q[2],q[3])} // drain last step's overflow explosions first (P2-1)
 // emitters
 for(let e of emitters){for(let k=0;k<e.rate;k++){let x=e.x+(Math.random()*e.w|0),y=e.y;if(inb(x,y)&&(type[idx(x,y)]===0||LIQUID.has(type[idx(x,y)])))set(x,y,e.t)}}
 spellStep(); // R10-C: an active black hole pulls and an active fire rain falls, once per tick
 if(frame%150===0&&emitters.some(e=>e.fw)&&ballisticCount()<400){launchFirework();launchFirework()} // cap simultaneous bursts at ~3 (R2-4): skip the auto-launch while two bursts' sparks are still flying
 // bottom-up for falling, but gases handled in same pass with upd guard
 for(let y=H-1;y>=0;y--){let ltr=(frame+y)%2===0;
  for(let xi=0;xi<W;xi++){let x=ltr?xi:W-1-xi;let i=idx(x,y),t=type[i];if(!t||upd[i])continue;
   if(!INERT.has(t))react(x,y); transitions(x,y); t=type[i]; if(!t)continue;
   if(t===29){ // CLOUD drift (R7-4): barely moves — slow sideways wander, and the updraft below the cloud layer (y>95) lifts it back toward its layer; near the very top it slowly disperses, which caps the water cycle's cloud growth
     if(y<=10&&Math.random()<.002){clearCell(x,y);continue}
     if(y>95){if(Math.random()<.06)tryMove(x,y,x,y-1)}
     else if(y<22){if(Math.random()<.012)tryMove(x,y,x,y+1)}
     if(Math.random()<.015){let d=Math.random()<.5?-1:1;tryMove(x,y,x+d,y)}
     continue}
   if(SOLID.has(t)){ if(t===21&&temp[i]>200)explode(x,y,20,1.2); continue}
   if(t===24){ // spark: while it has burst velocity it flies ballistically (P0-3); once slow, it falls like glowing powder and fades
     life[i]--; if(life[i]<=0){clearCell(x,y);continue}
     if((vx[i]||vy[i])&&moveBallistic(x,y,i))continue;
     if(!tryMove(x,y,x,y+1)){let d=Math.random()<.5?-1:1; if(!tryMove(x,y,x+d,y+1)) tryMove(x,y,x+d,y)} continue}
   if(t===20){ life[i]--; if(Math.random()<.9&&inb(x,y+1)&&type[idx(x,y+1)]===0){set(x,y+1,E.SPARK,120,24);aux[idx(x,y+1)]=1}
     if(life[i]<=0){explodeFirework(x,y);clearCell(x,y);continue}
     // rise 2
     if(inb(x,y-2)&&type[idx(x,y-2)]===0){swap(i,idx(x,y-2));upd[idx(x,y-2)]=1}else if(inb(x,y-1)&&type[idx(x,y-1)]===0){swap(i,idx(x,y-1));upd[idx(x,y-1)]=1} continue}
   if(POWDER.has(t)){
     if(tryMove(x,y,x,y+1))continue; let d=Math.random()<.5?-1:1; if(tryMove(x,y,x+d,y+1))continue; if(tryMove(x,y,x-d,y+1))continue; continue}
   if(LIQUID.has(t)){
     let pr=MOVE_PROB[t]; if(pr&&(frame+i)%pr[1]>=pr[0])continue; // viscous liquids sit out most frames (P1-1)
     if(tryMove(x,y,x,y+1))continue; let d=Math.random()<.5?-1:1; if(tryMove(x,y,x+d,y+1))continue; if(tryMove(x,y,x-d,y+1))continue;
     let disp=DISP[t]||4;
     if(inb(x-1,y)&&type[idx(x-1,y)]===t&&inb(x+1,y)&&type[idx(x+1,y)]===t)disp=Math.max(1,disp>>1); // cohesion (P1-1): a cell hemmed in by its own liquid spreads less, so viscous liquids pile and mound instead of sheeting flat
     for(let s=1;s<=disp;s++){if(!tryMove(x,y,x+d*s,y))break; x+=d} continue}
   if(GAS.has(t)){
     if(t===19){life[i]--; temp[i]=800; if(life[i]<=0){if(Math.random()<.4)set(x,y,E.SMOKE,250,70);else clearCell(x,y);continue}
       // fire sitting on fuel stays and burns instead of drifting away, so a single spark reliably ignites gunpowder, wood, oil and plants below
       if(inb(x,y+1)&&[10,21,2,13,22].includes(type[idx(x,y+1)])&&Math.random()<.85)continue;
       // spread to flammables handled in react; rise
     } else if(t===17){life[i]--; if(life[i]<=-160){clearCell(x,y);continue}} // R10-A1: steam has a hard lifespan (created at 60-90, gone by -160: at most ~250 steps). Steam that reaches the cold layer still turns to cloud long before that, and steam that condenses still rains — but steam trapped somewhere warm, reheated by conduction and never condensing, now dissipates instead of drifting forever, so a long run always converges to zero stray steam
     else {life[i]--; if(life[i]<-400){clearCell(x,y);continue}}
     if(tryMove(x,y,x,y-1))continue; let d=Math.random()<.5?-1:1; if(tryMove(x,y,x+d,y-1))continue; if(tryMove(x,y,x-d,y-1))continue; if(tryMove(x,y,x+d,y))continue; if(tryMove(x,y,x-d,y))continue; continue}
  }}
}
