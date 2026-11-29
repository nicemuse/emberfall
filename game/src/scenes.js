"use strict";
/* EMBERFALL — scenes.js: construction kit and preset scenes.
   rect/line/house/tree/volcano/rock builders compose the five playable
   presets: the default living showcase (cliff with a big boiler and acid
   tank, waterfall + pond, house, a large volcano with an ice ledge melting
   into its lava pool, clouds and fireworks), Volcano Village, Great Falls
   & Forest, Snowy Town and the Demolition sand castle. Rock is built with
   jagged edges, sunk into the ground and given dirt skirts so terrain looks
   grown, not placed. Emitters keep waterfalls, lava, mist and the boiler's
   steam plume flowing forever. */
// ---- building helpers ----
function rect(x0,y0,w,h,t){for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)set(x,y,t)}
function line(x0,y0,x1,y1,t,th=1){let steps=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));for(let s=0;s<=steps;s++){let x=Math.round(x0+(x1-x0)*s/steps),y=Math.round(y0+(y1-y0)*s/steps);rect(x-th,y-th,th*2,th*2,t)}}
function groundHeight(x){return 244+Math.round(Math.sin(x*0.045)*1.2)} // THE ground line: every builder grounds itself through this one function, so terrain and structures can never disagree about where the surface is
function removeStranded4(x0,y0,x1,y1){ // R7-3: a stricter sweep than removeIsolatedStone — a rock cell with no 4-connected rock neighbour is stranded for structural gravity even if it touches rock diagonally (the lava stream can sever a rim cluster exactly that way)
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let t=type[idx(x,y)];if(t!==E.STONE&&t!==E.WALL)continue;let n=0;for(let d of[[1,0],[-1,0],[0,1],[0,-1]]){let nx=x+d[0],ny=y+d[1];if(inb(nx,ny)&&(type[idx(nx,ny)]===E.STONE||type[idx(nx,ny)]===E.WALL))n++}if(n===0)clearCell(x,y)}}
function removeIsolatedStone(x0,y0,x1,y1){ // delete stone cells with no solid 4-neighbour (P0-2 acceptance: zero isolated rock)
 for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++){if(!inb(xx,yy)||type[idx(xx,yy)]!==E.STONE)continue;let sup=false;for(let d of[[1,0],[-1,0],[0,1],[0,-1]]){let nx=xx+d[0],ny=yy+d[1];if(inb(nx,ny)&&SOLID.has(type[idx(nx,ny)]))sup=true}if(!sup)clearCell(xx,yy)}}
function rock(x,y,w,h,opts={}){ // rock mass with a SHARP silhouette (R3-2): a 60%-wide neck at the top, a fast flare to 112% by the peak (a visible shoulder, not a slow diagonal), a near-vertical mid-body with STAIRCASE steps (1-2 cell jogs every 2-3 rows — no straight run), and a strong talus flare over the bottom 20% (+1.2 cells/row). Left and right profiles peak at different heights (>=30% apart). Offsets are clamped monotone downward (R1: no ledge cell ever has air under it inside the ground zone) and every column reaches 10+ cells below groundHeight (P0-1)
 const peakL=opts.peakL??0.35,peakR=opts.peakR??0.58,talus=Math.min(24,Math.round(h*0.15)),flatTopTo=opts.flatTopTo??-1;
 const prof=(f,peak)=>f<0.15?0.70:f<peak?0.70+0.42*((f-0.15)/(peak-0.15)):1.12; // neck 70% of the reference width at top, fast flare to a 112% shoulder, flat-ish mid
 const tops=[];for(let xx=0;xx<w;xx++)tops[xx]=xx<=flatTopTo?0:Math.round(2+2*Math.sin(xx*0.33+x)); // ragged skyline, flat only where structures sit
 let prevL=1e9,prevR=-1e9;const edges=[];
 for(let yy=0;yy<Math.max(h+16,272-y);yy++){let f=Math.min(1,yy/h);
  let wl=w*prof(f,peakL),wr=w*prof(f,peakR),te=f>0.8?talus*((f-0.8)/0.2):0;
  let stepL=((yy*7+x)%5)-2,stepR=((yy*11+x*3)%5)-2; // staircase jogs: the outline steps in and out by 1-2 cells every couple of rows
  let rL=Math.round(x+(w-wl)/2-te*0.5+stepL),rR=Math.round(x+w-(w-wr)/2+te*0.5+stepR);
  rL=Math.min(rL,prevL);rR=Math.max(rR,prevR);prevL=rL;prevR=rR;
  if(opts.pinL){rL=x;rR=x+Math.round(wr+te*0.5)} // pinned side flush: ALL the narrowing happens on the free side, so the top really measures 70% wide
  if(opts.pinR){rR=x+w;rL=x+w-Math.round(wl+te*0.5)}
  edges.push([rL,rR]); // monotone widening downward: left edge never moves right, right edge never moves left
  for(let xx=rL;xx<rR;xx++){if(yy<tops[xx-x])continue;if(y+yy<=269){set(xx,y+yy,E.STONE);if(y+yy<groundHeight(xx)-2&&Math.random()<.06)set(xx,y+yy,E.DIRT)}}} // every column runs down to y=269, INTO the bedrock band (R4-2): cliff rock and bedrock read as one continuous mass, no dirt seam between them (flecks only well above the ground line)
 // strata ledges (R3-2): VISIBLE shelves — 3 cells out, 4 rows deep, dirt-capped with grass tufts, so a waterfall lands on them and visibly steps down
 for(let lg of (opts.ledges||[])){let yy=Math.round(lg.f*h),out=lg.out||3,rows=lg.rows||4;
  for(let r=0;r<rows;r++){if(yy+r>=edges.length)break;let e=edges[yy+r];
   for(let k=1;k<=out;k++){let xx=lg.side==='L'?e[0]-k:e[1]-1+k;set(xx,y+yy+r,r===0?E.DIRT:E.STONE)}}
  let ex=lg.side==='L'?edges[yy][0]-1:edges[yy][1];if(Math.random()<.8)set(ex,y+yy-1,E.PLANT)}
 removeIsolatedStone(x-20,y,x+w+20,y+h+16);
 skirt(x-4,groundHeight(x),10);skirt(x+w-6,groundHeight(x+w),10)}
function surfaceGrass(x0,x1,yTop){ // grass draped INTO the rock/dirt surface with a 1-3-2-4 pattern (no two neighbours equal, so the band's lower edge never runs straight for 3 cells) plus irregular tufts 1-2 cells ABOVE the surface, so the top edge is ragged too (R3-2)
 const pat=[1,3,2,4,2,1,3,2];let prevBot=-99,run=0;for(let xx=x0;xx<=x1;xx++){let sy=-1;for(let yy=yTop-6;yy<yTop+7;yy++){if(inb(xx,yy)&&(type[idx(xx,yy)]===E.STONE||type[idx(xx,yy)]===E.DIRT)){sy=yy;break}}
  if(sy<0)continue;let t=pat[xx%8],bot=sy+t-1;
  if(bot===prevBot){run++;if(run>=2){t=t<4?t+1:t-1;bot=sy+t-1;run=0}}else run=0; // never let the band's lower edge run straight for 3 cells
  prevBot=bot;for(let k=0;k<t;k++)set(xx,sy+k,E.PLANT);
  if(Math.random()<.3){set(xx,sy-1,E.PLANT);if(Math.random()<.4)set(xx,sy-2,E.PLANT)}}} // tufts are chained (R8-2): the 2-up cell only grows on top of the 1-up cell, so every grass cell is supported from the moment it is placed
function groundSeal(x0,x1,yFrom){ // fill any gap between a flat-built floor (bottom at yFrom) and the undulating ground, per column — flat builders over wavy ground are the classic float/seam bug (P0-1)
 for(let xx=x0;xx<=x1;xx++)for(let yy=yFrom;yy<=groundHeight(xx)+2;yy++)if(inb(xx,yy)&&type[idx(xx,yy)]===0)set(xx,yy,E.STONE)}
function skirt(cx,ybase,spread){for(let k=0;k<160;k++){let x=cx+(Math.random()*spread*2-spread)|0,y=ybase-Math.random()*5;if(inb(x,y)&&type[idx(x,y)]===0)set(x,y,Math.random()<.5?E.DIRT:E.SAND)}}
function cloud(x,y){ // clouds are the CLOUD element now (R7-4): 4-5 overlapping blobby discs (R2-5 shape, kept) at ~70% density — a soft, patchy mass with no block speckle and nothing to melt into dots. The element itself holds sub-zero cold, drifts slowly, and is held at its layer by the updraft in engine.js
 const blobs=[[0,0,5],[9,-2,4],[18,0,5],[5,3,4],[14,3,4]];
 for(let [bx,by,br] of blobs)for(let dy=-br;dy<=br;dy++)for(let dx=-br;dx<=br;dx++){if(dx*dx+dy*dy>br*br)continue;let xx=x+bx+dx,yy=y+by+dy;if(!inb(xx,yy))continue;
   let edge=dx*dx+dy*dy>(br-1)*(br-1);
   if(Math.random()<(edge?.45:.28))continue; // thin, nibbled rim; airy interior — and safely under the density where compression would start icing it
   set(xx,yy,E.CLOUD)}}
let buildLog=[]; // R5-1 placement audit trail: every house/tree placement decision is recorded here for the build-time overlap check
const BLOCKERS=new Set([1,2,3,4,6,15,23]); // solids a new placement must not overlap: wall, wood, metal, glass, brick, lava, stone
function blocked(x0,y0,x1,y1){for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++)if(inb(xx,yy)&&BLOCKERS.has(type[idx(xx,yy)]))return true;return false}
function house(x){let y=groundHeight(x+22)-26;
 if(blocked(x,y,x+43,groundHeight(x+22)-3)||blocked(x-3,y-13,x+47,y+2))buildLog.push(['house',x,'OVERLAP with terrain above ground']);else buildLog.push(['house',x,'ok']); // scan follows the house's real silhouette: body rectangle + roof triangle zone
 rect(x,y,44,28,E.WALL); // a real wall now (R8-1): pale plaster fills the whole body, so nothing inside the house can float — the base sits 2 cells into the ground at its centre column
 rect(x,y,3,28,E.WOOD);rect(x+41,y,3,28,E.WOOD);rect(x,y,44,3,E.WOOD);rect(x,y+25,44,3,E.WOOD); // timber frame: corner posts and top/bottom beams over the plaster
 rect(x+7,y+8,11,10,E.WOOD);rect(x+8,y+9,9,8,E.GLASS);rect(x+26,y+8,11,10,E.WOOD);rect(x+27,y+9,9,8,E.GLASS); // windows INSET in the wall: a wood frame set into the plaster, glass inside the frame — a window reads as an opening in a wall, never as a floating pane
 rect(x+18,y+14,8,14,E.WOOD); // door
 line(x-3,y+2,x+22,y-13,E.BRICK,1);line(x+22,y-13,x+47,y+2,E.BRICK,1); // brick roof
 for(let gx=x-3;gx<=x+47;gx++){let d=Math.min(gx-(x-3),(x+47)-gx),ly=Math.round(y+2-d*(15/25));for(let yy=ly;yy<=y+2;yy++)if(inb(gx,yy)&&type[idx(gx,yy)]===0)set(gx,yy,E.WALL)}} // plaster gable filling the triangle INSIDE the roof lines (R9-1): the fill height is measured from the EAVES (full 15 at the ridge, 0 at the eaves) — the first version measured from the ridge and inverted the triangle, leaving plaster ears outside the slopes and air under the ridge
function leafDisc(cx,cy,r){for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(dx*dx+dy*dy>r*r)continue;if(Math.random()<.18)continue;let xx=cx+dx,yy=cy+dy;if(inb(xx,yy)&&type[idx(xx,yy)]===0)set(xx,yy,E.PLANT)}}
function tree(x){ // a real tree now (R8-3): a trunk, WOOD branches reaching diagonally up through the crown, and leaf discs centred on the branch tips and forks — every leaf mass hangs on a branch, so cutting the trunk drops the whole tree and cutting a branch drops its leaves. Placement priority is unchanged (R5-1): the footprint is checked first, the tree shifts or is skipped, never intersects a building
 for(let dx of[0,-6,6,-12,12,-18,18,-24,24]){let tx=x+dx,gy=groundHeight(tx)+2;
  if(!blocked(tx-13,gy-34,tx+15,gy-1)){
   rect(tx,gy-17,3,19,E.WOOD); // trunk, sunk 2 into the ground
   line(tx+1,gy-15,tx-7,gy-25,E.WOOD,1);line(tx+1,gy-16,tx+9,gy-27,E.WOOD,1);line(tx+1,gy-17,tx+2,gy-28,E.WOOD,1); // three main branches up-left, up-right, and up the middle
   line(tx+1,gy-12,tx-9,gy-19,E.WOOD,1);line(tx+1,gy-13,tx+10,gy-20,E.WOOD,1); // two lower side branches
   leafDisc(tx-7,gy-26,4);leafDisc(tx+9,gy-28,5);leafDisc(tx+2,gy-29,4);leafDisc(tx-9,gy-20,4);leafDisc(tx+10,gy-21,4);leafDisc(tx+1,gy-23,5); // leaf masses on the tips and the crown's heart — the outline follows the branching, never a rectangle
   {let seen=new Set(),qq=[];for(let yy=gy-34;yy<=gy;yy++)for(let xx=tx-13;xx<=tx+15;xx++){if(inb(xx,yy)&&type[idx(xx,yy)]===E.WOOD){let i0=idx(xx,yy);if(!seen.has(i0)){seen.add(i0);qq.push(i0)}}} // prune by connectivity (R8-3): flood from the trunk and branches through wood+leaves — any leaf the flood cannot reach is not hanging on the tree and is removed at build, pairs and diagonal chains included
    while(qq.length){let c=qq.pop(),cx=c%W,cy=(c/W)|0;for(let d of[[1,0],[-1,0],[0,1],[0,-1]]){let nx=cx+d[0],ny=cy+d[1];if(nx<tx-13||nx>tx+15||ny<gy-34||ny>gy||!inb(nx,ny))continue;let ni=idx(nx,ny);if(!seen.has(ni)&&(type[ni]===E.PLANT||type[ni]===E.WOOD)){seen.add(ni);qq.push(ni)}}}
    for(let yy=gy-34;yy<=gy;yy++)for(let xx=tx-13;xx<=tx+15;xx++)if(inb(xx,yy)&&type[idx(xx,yy)]===E.PLANT&&!seen.has(idx(xx,yy)))clearCell(xx,yy)} // the clear covers the flood's whole range (the side discs' bottom row is gy-16, one row below the old canopy loop's bound — an off-by-one that let stray leaves survive at exactly that row)
   buildLog.push(['tree',x,dx===0?'planted at '+tx:'shifted to '+tx]);return}}
 buildLog.push(['tree',x,'SKIPPED (no clear spot)'])}
function volcano(x,ybase,halfW=86){ // ASYMMETRIC cone (R2-3), 78 high, sunk 30 below ground at full base width (P0-1). The summit sits ~7% right of centre; the LEFT slope is steep and crumbly (wide jitter, dirt/sand grains at its foot), the RIGHT slope is gentle and carries the lava stream. Each side's width is clamped monotone, so neither slope has floating ledges
 const shift=Math.round(halfW*0.09),LW0=Math.round(halfW*0.88),RW0=Math.round(halfW*1.15); // summit offset 9% of the half-width (R3-3): 8 cells at halfW 86 — a visibly off-centre crater, not an ambiguous nudge
 let pL=LW0,pR=RW0;const eL={},eR={};
 for(let yy=-30;yy<78;yy++){let lw,rw;
  if(yy<0){lw=LW0;rw=RW0}else{lw=Math.min(LW0-(LW0-5)*(yy/78)+(Math.random()*6-3),pL);rw=Math.min(RW0-(RW0-5)*(yy/78)+(Math.random()*2.4-1.2),pR);pL=lw;pR=rw}
  let lx=Math.round(x+shift-lw);rect(lx,ybase-yy,Math.round(lw+rw),1,E.STONE);eL[yy]=lx;eR[yy]=lx+Math.round(lw+rw)-1;
  if(Math.random()<.3)rect(lx,ybase-yy,2,1,E.WALL)} // pale rock flecks on the surface — rock family only (R4-8: no dirt/sand layers inside the mountain)
 // strata bands (R4-8): ROCK bands (pale WALL stone) running PARALLEL TO EACH SLOPE — each band is the slope's own curve shifted inward by a constant depth, so it follows the slope angle instead of lying flat. Depths are uneven per side, and a band only appears where the cone is wide enough, so bands come and go along the slope
 for(let yy=8;yy<74;yy++){let wid=eR[yy]-eL[yy];
  for(let d of[12,24,39])if(wid>d+22){for(let k=0;k<2;k++){let bx=eL[yy]+d+k;if(type[idx(bx,ybase-yy)]===E.STONE)set(bx,ybase-yy,E.WALL)}}
  for(let d of[16,29,41])if(wid>d+22){for(let k=0;k<2;k++){let bx=eR[yy]-d-k;if(type[idx(bx,ybase-yy)]===E.STONE)set(bx,ybase-yy,E.WALL)}}}
 // exposed-rock outcrops (R4-8): pale-rock clusters, same family as the bands; a third sit ON the silhouette edge
 for(let k=0;k<19;k++){let yy=5+Math.random()*68|0,lw=LW0-(LW0-5)*(yy/78),rw=RW0-(RW0-5)*(yy/78);
  let ox,edge=k%3===0;if(edge)ox=Math.round(x+shift+(Math.random()<.5?-lw:rw)-1);else ox=Math.round(x+shift-lw+4+Math.random()*(lw+rw-8));
  let oy=ybase-yy;if(inb(ox,oy)&&type[idx(ox,oy)]===E.STONE){set(ox,oy,E.WALL);set(ox+1,oy,E.WALL);set(ox,oy+1,E.WALL);if(Math.random()<.7)set(ox+1,oy+1,E.WALL);if(Math.random()<.5)set(ox+2,oy,E.WALL)}}
 // magma chamber + conduit (R4-7): a lava pool in the bedrock directly under the crater, joined to the crater by a gently wandering 3-wide lava conduit — one connected system in cross-section. Nothing flammable or explosive is anywhere near it in any preset
 for(let dx=-17;dx<=17;dx++)for(let dy=-7;dy<=7;dy++){if((dx*dx)/(17*17)+(dy*dy)/(7*7)<=1)set(x+shift+dx,ybase+16+dy,E.LAVA)}
 for(let yy=-22;yy<=74;yy++){let cx2=x+shift+Math.round(Math.sin(yy*0.11)*2);for(let k=-1;k<=1;k++)set(cx2+k,ybase-yy,E.LAVA)}
 // crumbly scree scattered on the ground at the foot of the steep (left) slope — sitting on the grass, never floating beside the slope
 for(let k=0;k<7;k++){let gx=Math.round(x+shift-LW0)-2-k*2;if(inb(gx,groundHeight(gx)-1)&&type[idx(gx,groundHeight(gx)-1)]===0)set(gx,groundHeight(gx)-1,Math.random()<.5?E.DIRT:E.SAND)}
 rect(x+shift-7,ybase-78,15,7,E.LAVA);
 for(let k=0;k<8;k++){let side=k%2?1:-1,rx=x+shift+side*(9+(Math.random()*5|0)),ry=ybase-84;while(ry<ybase&&type[idx(rx,ry)]!==E.STONE)ry++;rect(rx,ry-2,2,2,E.STONE)} // crater rim rocks: each 2x2 cluster is sat ON the cone's measured surface just OUTSIDE the crater lips (R7-3) — over the crater itself the seating scan fell through the lava to a pocket inside the cone, and blind placement used to hover beside the rim
 rect(x+shift-12,ybase-81,5,10,E.STONE); // raised left crater lip in the mountain's own stone (R4-4, option B): terrain, not a brick stick — lava spills only down the right slope
 skirt(x+shift-LW0-2,ybase,14);skirt(x+shift+RW0-6,ybase,14);
 emitters.push({x:x+shift+1,y:ybase-76,w:6,rate:2,t:E.LAVA});
 emitters.push({x:x+shift-5,y:ybase-84,w:9,rate:1,t:E.SMOKE});
 lastCone={cx:x,ybase:ybase,eR:eR}} // the volcano always smokes; its measured right edge is kept for lavaFlow (R5-2)
let lastCone=null;
function volcanoRight(yy,halfW=86){return Math.round(halfW*1.15)-(Math.round(halfW*1.15)-5)*(yy/78)} // right-slope half width at height yy — shared by volcano() and lavaFlow() so the stream hugs the gentle slope
function groundBase(){ // gently undulating ground from groundHeight(): grass, banded dirt, bedrock — never three flat stripes
 for(let x=0;x<W;x++){let top=groundHeight(x);rect(x,top,1,3,E.PLANT);rect(x,top+3,1,261-top,E.DIRT);rect(x,262,1,8,E.STONE)}}
function lavaFlow(cx,ybase,withPool=true,halfW=86){ // thick lava stream (4 cells) down the gentle right slope (+ pool at base unless withPool=false; the default scene lets the stream pond against the ice pedestal instead). R5-2: the stream follows the cone's MEASURED right edge (recorded by volcano() in lastCone), row by row — not the ideal curve — so it never buries itself inside a jitter bump or floats off the surface as a detached red plate
 let shift=Math.round(halfW*0.09);
 for(let s=0;s<74;s++){let y=ybase-74+s,yy=ybase-y;
  let edge=(lastCone&&lastCone.cx===cx&&lastCone.ybase===ybase&&lastCone.eR[yy]!==undefined)?lastCone.eR[yy]:Math.round(cx+shift+volcanoRight(yy,halfW));
  let x=edge+1; set(x,y,E.LAVA); set(x+1,y,E.LAVA); set(x+2,y,E.LAVA); set(x+3,y,E.LAVA);
  if(yy>=68)for(let bx=cx+shift+8;bx<x;bx++)set(bx,y,E.LAVA)} // bridge the crater rim at the top rows: the stream starts inside the crater lava, not behind a 1-cell stone neck
 if(!withPool)return null;
 let px=Math.min(cx+72,W-24); rect(px,ybase-6,22,2,E.LAVA); rect(px-2,ybase-8,2,8,E.STONE); rect(px+22,ybase-8,2,8,E.STONE); rect(px,ybase-4,22,4,E.STONE); groundSeal(px-2,px+24,ybase);
 for(let k=0;k<80;k++)set(px+Math.random()*20,ybase-6,E.LAVA);
 removeIsolatedStone(cx-95,ybase-85,cx+100,ybase); removeStranded4(cx-95,ybase-85,cx+100,ybase); // the stream can sever cone-edge tips where it carves through a wide row — sweep them up (P0-2), including cells left touching rock only diagonally (R7-3)
 return {px:px,py:ybase-8}}
function buildDefault(){type.fill(0);resetTemps();emitters=[];buildLog=[];
 groundBase();
 cloud(120,34);cloud(300,20);cloud(408,52);
 // left cliff with a sharp silhouette (R3-2): 60% neck at top, fast flare to a 112% shoulder, staircase mid-body, strong talus flare at the base; left side pinned to the screen edge
 rock(0,88,130,162,{pinL:true,flatTopTo:80,ledges:[{f:0.62,side:'R',out:3,rows:4},{f:0.70,side:'R',out:3,rows:4},{f:0.78,side:'R',out:3,rows:4}]});
 surfaceGrass(0,124,88);
 // boiler, scaled up: lava heats water through a metal plate -> permanent steam plume (phase change on show). Floors sit at y=84, grounded on the cliff-top surface (88)
 rect(5,84,36,4,E.BRICK);rect(5,66,3,18,E.BRICK);rect(38,66,3,18,E.BRICK);rect(9,79,28,5,E.LAVA);rect(9,78,28,1,E.METAL); // lava 5 deep so it rests ON the brick floor (79..83 over floor 84) — a 1-cell air gap used to leave the boiler's charge floating at buildrect(9,69,28,9,E.WATER);
 emitters.push({x:12,y:63,w:16,rate:1,t:E.STEAM});
 // glass acid tank, scaled up: green acid against the sky, next to the boiler
 rect(48,84,28,4,E.GLASS);rect(48,69,3,15,E.GLASS);rect(73,69,3,15,E.GLASS);rect(51,74,22,10,E.ACID);
 emitters.push({x:94,y:62,w:8,rate:4,t:E.WATER}); // waterfall source OUTSIDE the cliff's top edge (x=91, R4-1): the water falls through air, lands on the shoulder, and cascades down the face — never inside the rock
 emitters.push({x:150,y:230,w:14,rate:1,t:E.STEAM}); // mist where the cascade reaches the pond
 // pond basin centre-left: stone floor + dam on the right (R4-5: a stepped dry face and a wide footing, so it reads as a dam — wet vertical face on the pond side, steps down to the dry ground on the other)
 rect(172,240,50,4,E.STONE); groundSeal(172,221,244); rect(222,224,6,20,E.STONE); rect(222,224,14,4,E.BRICK);
 rect(228,234,5,10,E.STONE); rect(228,242,9,2,E.STONE); // dry-side steps + footing, ground-continuous
 // big volcano right (base spans roughly x=302..474)
 volcano(352,244,74); lavaFlow(352,244,false,74); // slightly smaller cone so the pedestal stands clear of its base; the stream ponds against the pedestal (R2-1)
 // house middle on grass, trees
 house(240); tree(236); rect(228,218,8,6,E.WOOD);rect(230,220,4,3,E.GUNPOWDER); set(224,223,E.BOMB); set(226,223,E.BOMB); // gunpowder crate + bombs on the pond dam (the big barrel lives in the Demolition scene)
 // ice cap on its own pedestal beside the volcano (R2-1 plan A): melts, drips into the pedestal's lava bowl -> steam + stone, forever
 pedestal(450);
 // prefill: a short free-falling column in the open air above the cliff top, a face-hugging cascade below it, and a full pond (surface ~y226, just under the dam crest at 224, R4-5)
 for(let k=0;k<400;k++)set(94+Math.random()*8,66+Math.random()*24,E.WATER);
 hugFalls(0,170,92,238);
 for(let k=0;k<800;k++)set(176+Math.random()*42,226+Math.random()*13,E.WATER);
 removeIsolatedStone(0,0,W,H); sealFloaters(); // the prefill column nibbles the cliff face — clear any stranded stone tips so the presented scene has none
 emitters.push({fw:true}); launchFirework(120); launchFirework(210); set(160,190,E.FIREWORK,20,55); life[idx(160,190)]=55;
 explodeFirework(310,54); explodeFirework(200,34); explodeFirework(90,80);
}
function buildVolcano(){type.fill(0);resetTemps();emitters=[];buildLog=[];groundBase();
 // dirt mound (R2-3): a low trapezoid hill with sloped corners and a grass top, drawn BEFORE the cone so its right side merges into the slope — no free-standing box
 for(let yy2=0;yy2<9;yy2++)rect(140+yy2*2,238-yy2,44-yy2*4,1,E.DIRT);
 for(let mx=140;mx<184;mx++){let gy=groundHeight(mx);for(let yy=239;yy<=gy+2;yy++)set(mx,yy,E.DIRT)} // R9-2: a dirt skirt down to the ground surface — without it the trapezoid's bottom row hovered ~5 cells over the ground line, its dirt rained down at boot and the grass band chased it; the skirt makes the built shape the settled shape
 volcano(240,244);lavaFlow(240,244);house(56);house(348);tree(36);tree(428);tree(108);
 // the right-hand house now TOUCHES the cone's foot (R3-3): a dirt ramp joins its left wall to the slope, and its two top corners are cut diagonally, so it reads as a house built into the hillside, not a free-standing box
 for(let k=0;k<5;k++)rect(342+k,242-k,2,1,E.DIRT);rect(342,243,6,1,E.DIRT); // shifted right so it laps over the cone's edge cells instead of isolating one
 {let hy=groundHeight(348+22)-26;clearCell(348,hy);clearCell(349,hy);clearCell(390,hy);clearCell(391,hy)} // top corners cut diagonally (2 cells each side)
 // firebreak (R8 audit catch): the lava stream's foot lands just left of this house, and the grass cover carried the fire along the ground into its wooden frame — the house burned and its burnt-out upper half audited as floating. A stone apron replaces the grass/dirt cover on the approach, and a low stone dyke ponds the stream's foot before it can reach the ramp
 for(let fx=330;fx<=356;fx++){let gy=groundHeight(fx);rect(fx,gy,1,4,E.STONE);for(let yy=gy-3;yy<gy;yy++)if(type[idx(fx,yy)]===E.PLANT)clearCell(fx,yy)}
 for(let fx=343;fx<=344;fx++){let gy=groundHeight(fx);rect(fx,gy-3,1,3,E.STONE)}
 rect(348,groundHeight(370)-26,3,28,E.STONE); // and the house's volcano-side end is clad in stone: the stream's foot lava walks down the dirt ramp steps and reaches the house at ground level — with a stone gable end there is nothing at the contact face left to burn
 removeIsolatedStone(0,0,W,H); // the ramp/stream carving can strand a cone-edge cell — sweep it (P0-2)
 surfaceGrass(144,168,234);
 emitters.push({fw:true})}
function buildFalls(){type.fill(0);resetTemps();emitters=[];buildLog=[];groundBase();
 // two cliffs with DIFFERENT silhouettes (R3-2): cliff 1 is tall and left-pinned (120x214) with two big ledges on its falls face; cliff 2 is shorter, narrower and lower (100x190, top at y=60) with one mid ledge — no mirrored twins
 rock(0,36,120,214,{pinL:true,peakL:0.30,peakR:0.55,ledges:[{f:0.62,side:'R',out:3,rows:4},{f:0.70,side:'R',out:3,rows:4},{f:0.78,side:'R',out:3,rows:4}]});
 surfaceGrass(0,116,36);
 rock(210,60,100,190,{peakL:0.58,peakR:0.30,ledges:[{f:0.5,side:'R',out:3,rows:4}]});
 surfaceGrass(214,306,60);
 emitters.push({x:86,y:40,w:9,rate:5,t:E.WATER});emitters.push({x:298,y:64,w:9,rate:4,t:E.WATER}); // both sources OUTSIDE their cliff's top edge (84 / 296, R4-1)
 emitters.push({x:140,y:232,w:12,rate:1,t:E.STEAM});emitters.push({x:310,y:232,w:12,rate:1,t:E.STEAM}); // mist at both landings
 cloud(330,26);house(404); // R5-1 priority order: the house (structure) is placed BEFORE the trees (nature)
 hugFalls(0,170,44,240); hugFalls(190,340,68,240); // the whole cascade hugs the face from outside (R4-1): no vertical prefill column — a straight column would carve into the flaring shoulder and leave water enclosed inside the rock
 for(let k=0;k<500;k++)set(162+Math.random()*26,230+Math.random()*9,E.WATER); // pond between the cliffs only — never inside rock
 for(let k=0;k<500;k++){let wx=332+Math.random()*128,wy=230+Math.random()*9;if(wx>400&&wx<452&&wy>215&&wy<247)continue;set(wx,wy,E.WATER)} // the pond prefill skips the house's footprint (R7-3 catch: it used to punch water holes through the house's walls and windows, stranding glass cells for gravity to drop)
 tree(334);tree(362);tree(390); // the waterside trees are planted AFTER the pond prefill (R8 catch): the prefill used to punch water holes through their trunks at y230-238, severing trunk from crown — invisible while PLANT was gravity-exempt, a falling trunk the moment it was not. Planted last, the trunks stand continuous from the ground through the shallow pond
 removeIsolatedStone(0,0,W,H); sealFloaters(); // same face-nibble cleanup as the default scene
 emitters.push({fw:true})}
function buildSnow(){type.fill(0);resetTemps();emitters=[];buildLog=[];rect(0,248,W,22,E.SNOW);rect(0,244,W,4,E.SNOW);house(76);house(196);house(316);tree(172);tree(292);for(let k=0;k<1500;k++)set(Math.random()*W,Math.random()*120,E.SNOW);rect(390,230,50,14,E.ICE);emitters.push({fw:true});launchFirework(240)}
function buildBoom(){type.fill(0);resetTemps();emitters=[];buildLog=[];groundBase();
 // sand castle: two stepped pyramids (powder-stable) joined by a dirt bridge, gunpowder heart, bombs at the feet
 for(let yy=0;yy<64;yy++){let wdt=64-yy;rect(150-wdt,244-yy,wdt*2,1,E.SAND);if(yy%16===0)rect(150-wdt,244-yy,wdt*2,1,E.DIRT)}
 for(let yy=0;yy<44;yy++){let wdt=46-yy;rect(330-wdt,244-yy,wdt*2,1,E.SAND)}
 // a bridge built to fall (R6-1): two wood planks with a GUNPOWDER core sandwiched between them, spanning slope to slope with no pillars. Gunpowder columns inside each pyramid wire the core to that pyramid's gunpowder heart, so the standard ignition chains up and the whole deck detonates and drops — nothing is left floating
 rect(148,206,185,1,E.WOOD); rect(148,207,185,1,E.GUNPOWDER); rect(148,208,185,1,E.WOOD);
 rect(150,209,1,19,E.GUNPOWDER); rect(330,209,1,13,E.GUNPOWDER);
 rect(138,228,24,14,E.GUNPOWDER);rect(316,222,28,20,E.GUNPOWDER);
 set(118,240,E.BOMB);set(182,240,E.BOMB);set(296,240,E.BOMB);set(364,240,E.BOMB);
 // summit pool (R7-2): a small dish carved into the left pyramid's top, holding water — the brick block that used to sit up here is gone (R7-1)
 for(let dy=0;dy<=6;dy++){let hw=6-dy;for(let xx=150-hw;xx<=150+hw;xx++)if(type[idx(xx,181+dy)]===E.SAND)clearCell(xx,181+dy)}
 for(let dy=3;dy<=6;dy++){let hw=6-dy;for(let xx=150-hw;xx<=150+hw;xx++)set(xx,181+dy,E.WATER)}
 tree(60);tree(455);house(391);
 emitters.push({fw:true});launchFirework(240)}
function pedestal(px){ // R3-1 (plan A, redone): a LOW rock slab, 14 wide and 6 high, standing on the ground 8-12 cells clear of the volcano slope — a pedestal you can SEE is a pedestal, not a tower. Shallow lava bowl carved into its top; a chunky ice block overhangs the bowl from the slab's edge
 const top=238; // slab top; ground here is ~244, so the slab is 6 high
 for(let k=0;k<14;k++){let tx=px+k,tt=top+((k<2||k>11)?1:0); // ends one step lower: the top is not a flat 3+ run
  for(let yy=tt;yy<=269;yy++)set(tx,yy,E.STONE)} // down into the bedrock, like the cliffs (R4-2)
 for(let xx=px+3;xx<px+11;xx++)for(let yy=238;yy<=241;yy++)clearCell(xx,yy); // carve the bowl (8 wide)
 for(let xx=px+3;xx<px+11;xx++)for(let yy=240;yy<=241;yy++)set(xx,yy,E.LAVA); // lava surface at y=240
 emitters.push({x:px+4,y:239,w:5,rate:1,t:E.LAVA});
 // ice block 12x9, sitting on the slab's right half, its bottom row reaching left over the bowl; corners cut, perimeter notched (never a rectangle)
 let ix=px+2,iy=229,iw=12,ih=9;rect(ix,iy,iw,ih,E.ICE);
 for(let xx=ix;xx<ix+iw;xx++)for(let yy=iy;yy<iy+ih;yy++){let border=xx===ix||yy===iy||xx===ix+iw-1||yy===iy+ih-1;
  let corner=(xx===ix||xx===ix+iw-1)&&(yy===iy||yy===iy+ih-1);
  if(border&&(corner?Math.random()<.8:Math.random()<.28))clearCell(xx,yy)}
 rect(ix,iy+ih-1,iw,1,E.ICE); rect(ix,iy,iw,1,E.ICE); // the block's bottom AND top rows are restored after carving (R7-3): the carve could strand a corner cell diagonally (seen in ~2/30 builds), and the bottom row is what the whole block stands on — the sides keep their carved notches
 for(let xx=px;xx<ix;xx++)set(xx,iy+ih-1,E.ICE); // bottom row overhang toward the bowl
 set(ix+2,iy+ih,E.ICE);set(ix+2,iy+ih+1,E.ICE);set(ix+8,iy+ih,E.ICE); // drip teeth reaching the lava
 // fallen shards, four DIFFERENT sizes: 2x2, 3x2, 2x3, 4x2
 rect(px+16,groundHeight(px+17)-1,2,2,E.ICE);rect(px+20,groundHeight(px+21)-2,3,2,E.ICE);rect(px+24,groundHeight(px+25)-3,2,3,E.ICE);rect(px-4,groundHeight(px-3)-2,4,2,E.ICE)}
function sealFloaters(){ // build-time insurance for the R1 zero-float rule: any terrain cell near the ground with air under it gets a stone patch down to the next solid cell (random prefills can nibble a support cell in rare builds)
 const TER=new Set([1,2,3,4,6,23]);
 for(let x=0;x<W;x++)for(let y=Math.max(0,groundHeight(x)-8);y<H-1;y++){let t=type[idx(x,y)];if(TER.has(t)&&type[idx(x,y+1)]===0){let yy=y+1;while(yy<H&&type[idx(x,yy)]===0){set(x,yy,E.STONE);yy++}}}}
function hugFalls(x0,x1,y0,y1){ // R4-1: pre-fill a cascade that hugs the cliff face FROM OUTSIDE — for each row, find the face (rightmost stone) and lay water 1-3 cells beyond it, so no falling water ever sits inside the rock
 for(let y=y0;y<=y1;y++){let e=-1;for(let x=x0;x<=x1;x++)if(type[idx(x,y)]===E.STONE)e=x;
  if(e<0)continue;for(let k=1;k<=3;k++){let xx=e+k;if(inb(xx,y)&&type[idx(xx,y)]===0)set(xx,y,E.WATER)}}}
function launchFirework(x){if(ballisticCount()>600)return; // burst cap (R2-4): never stack more than ~3 bursts' worth of flying sparks
 let fx=x||(60+Math.random()*360|0);set(fx,242,E.FIREWORK,20,45+Math.random()*25);life[idx(fx,242)]=45+Math.random()*25}
function erupt(){let v=emitters.find(e=>e.t===E.LAVA);let cx=v?v.x+5:395,cy=v?v.y:176;for(let k=0;k<250;k++)set(cx-8+Math.random()*16,cy-5,E.LAVA);
 // 200 sparks (1.5x the R2 count) fanned within ±25 degrees of vertical, faster, so the eruption reads as dense parabolic streamers, not a scatter (R3-3)
 for(let k=0;k<200;k++){let sx=cx-6+Math.random()*12,sy=cy-16;set(sx,sy,E.SPARK,600,60);let i=idx(sx,sy);let a=(Math.random()-.5)*0.87,sp=1.4+Math.random()*1.2;vx[i]=Math.sin(a)*sp;vy[i]=-Math.cos(a)*sp}
 explode(cx,cy,10,.5)}
