"use strict";
/* EMBERFALL — render.js: draws the grid into one ImageData buffer per frame
   (bulk transfer, never per-cell fillRect). Normal view colours each element
   with per-cell noise texture and a heat glow above 300 C; heat view maps
   temperature to a blue-red ramp. Also counts live particles for the HUD. */
const cvs=document.getElementById('c'),ctx=cvs.getContext('2d'),img=ctx.createImageData(W,H),data=img.data;
let heatView=false;
const sparkCols=[[255,60,60],[255,160,0],[255,240,80],[80,255,120],[80,180,255],[220,120,255]];
const trailSparks=[];
function render(){let cnt=0;trailSparks.length=0;for(let i=0;i<N;i++){let t=type[i];if(t)cnt++;let r,g,b;
 if(heatView){let T=Math.max(-20,Math.min(1200,temp[i]));let f=(T+20)/1220;r=f*255;g=80-Math.abs(f-.5)*80;b=(1-f)*255;if(!t){r=10;g=10;b=30}}
 else if(!t){ // sky gradient by y; a 1-cell gap in a falling liquid stream is drawn as liquid, so waterfalls read as continuous ribbons, not dotted lines
   let y=i/W|0,x=i%W;r=100+(y/H)*42; g=183; b=235;
   if(y>0&&y<H-1){let a=type[i-W],bl=type[i+W];
     if(a===bl&&(a===12||a===16||a===14||a===13||a===15)){let def=DEFS[a];r=def.col[0];g=def.col[1];b=def.col[2];if(a===15){r=230;g=80;b=10}}
     else{ // waterfall edge wobble (R3-5, visual only): the stream's edge bulges out by 1 cell in slow, alternating stretches (a sine of y, drifting slowly with the frame), and detached spray droplets appear 2 cells out — the column's width visibly varies along its fall instead of running ruler-straight
       let st=0,side=0;if(x>0&&(type[i-1]===12||type[i-1]===16||type[i-1]===14||type[i-1]===13||type[i-1]===15)&&type[i-1-W]===type[i-1]){st=type[i-1];side=-1}
       else if(x<W-1&&(type[i+1]===12||type[i+1]===16||type[i+1]===14||type[i+1]===13||type[i+1]===15)&&type[i+1-W]===type[i+1]){st=type[i+1];side=1}
       if(st){let wob=Math.sin(y*0.45+(frame>>4)*0.6);let spray=((x*374761393)^(y*668265263)^((frame>>3)*974711))>>>0;
         if((side<0&&wob>0.25)||(side>0&&wob<-0.25)){let def=DEFS[st];r=def.col[0]+18;g=def.col[1]+18;b=def.col[2]+18;if(st===15){r=235;g=95;b=20}}
         else if(spray%100<8){let def=DEFS[st];r=def.col[0]+40;g=def.col[1]+40;b=def.col[2]+40}}}}}
 else{let def=DEFS[t];let n=noise[i];r=def.col[0]+n-16;g=def.col[1]+n-16;b=def.col[2]+n-16;let y=i/W|0,x=i%W;
   if(t===29){ // CLOUD (R7-4): soft white with almost no grain, and edge cells blend toward the sky so the mass reads as vapour, not blocks — no speckle, no dots
     r=247-(n>>2);g=250-(n>>2);b=253-(n>>3);
     if(type[i-1]===0||type[i+1]===0||type[i-W]===0||type[i+W]===0){let sr=100+(y/H)*42;r=r*.55+sr*.45;g=g*.55+183*.45;b=b*.55+235*.45}}
   if(t===24&&(vx[i]||vy[i]))trailSparks.push(i);
   if(t===23||t===8){ // coarse tonal patches (R3-4): discrete 6x6-cell blotches, ~45% of blocks shifted hard (-25 dark or +18 light) and the rest untouched, so patches read as visible blotches on top of the fine 1-cell grain; the sign flips with the strata-band parity, so patches follow the band boundaries instead of blanketing the surface evenly
     let hsh=(((x>>3)*73856093)^((y>>3)*19349663)^(((y>>3)%2)*7919))>>>0;hsh=(hsh^(hsh>>13))%100;
     if(hsh<30){r-=25;g-=25;b-=25}else if(hsh<45){r+=18;g+=18;b+=18}}
   if(t===23){ // stone: strata bands + darker with depth, so rock reads as layered bedrock, not flat grey
     let shade=-(y*0.22)-(((y>>3)%2)?10:0);r+=shade;g+=shade;b+=shade+4}
   if(t===8){let shade=-(((y>>4)%2)?12:0)-(y*0.08);r+=shade;g+=shade;b+=shade} // dirt: soft sedimentary bands
   if(t===19){r=255;g=90+Math.random()*140;b=0}
   if(t===15){ // lava: bright molten core, dark crust at the edges of the flow
     let edge=(type[i-1]!==15||type[i+1]!==15||type[i-W]!==15||type[i+W]!==15);
     if(edge){r=168+n;g=48;b=8}else{r=255;g=105+Math.random()*70;b=15}}
   if(t===24){let cc=sparkCols[aux[i]%6];r=cc[0];g=cc[1];b=cc[2]}
   if(t===12||t===16||t===14||t===13){if(frame%20<10&&(noise[i]>26)){r+=30;g+=30;b+=30}}
   if(temp[i]>300&&!GAS.has(t)&&t!==15){r=255;g=Math.min(g+60,200)}}
 data[i*4]=r;data[i*4+1]=g;data[i*4+2]=b;data[i*4+3]=255}
 // firework trails (R2-4): each flying spark paints two fading pixels behind it along its velocity, in its own hue — points become short streaks and the ring reads as a continuous outline
 if(!heatView)for(let s of trailSparks){let cc=sparkCols[aux[s]%6],sx=s%W,sy=s/W|0;
   for(let k=1;k<=2;k++){let tx=sx-Math.round(vx[s]*k*1.7),ty=sy-Math.round(vy[s]*k*1.7);if(tx<0||ty<0||tx>=W||ty>=H)continue;let ti=ty*W+tx;if(type[ti])continue;let f=k===1?0.45:0.22;
     data[ti*4]=data[ti*4]*(1-f)+cc[0]*f;data[ti*4+1]=data[ti*4+1]*(1-f)+cc[1]*f;data[ti*4+2]=data[ti*4+2]*(1-f)+cc[2]*f}}
 ctx.putImageData(img,0,0);
 // R10-C spell overlays, drawn over the grid: the black hole as a dark disc with a bright rim, fireballs as glowing dots, and the lightning bolt as a polyline that lives only for the strike's frame or two
 if(spells.hole){let h=spells.hole;ctx.beginPath();ctx.arc(h.x,h.y,14,0,7);ctx.fillStyle='#07030f';ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle='rgba(190,160,255,.9)';ctx.stroke();
  ctx.beginPath();ctx.arc(h.x,h.y,10.5+2.5*Math.sin(frame*0.35),0,7);ctx.lineWidth=1;ctx.strokeStyle='rgba(120,220,255,.55)';ctx.stroke()}
 if(fireballs.length){ctx.fillStyle='#ffb03a';for(let f of fireballs){ctx.fillRect(Math.round(f.x)-1,Math.round(f.y)-1,3,3)}ctx.fillStyle='#fff3b0';for(let f of fireballs)ctx.fillRect(Math.round(f.x),Math.round(f.y),1,1)}
 if(spells.bolt&&frame<=spells.bolt.until){ctx.lineCap='round';for(let pass=0;pass<2;pass++){ctx.beginPath();ctx.lineWidth=pass===0?3:1.2;ctx.strokeStyle=pass===0?'rgba(120,190,255,.55)':'rgba(255,255,240,.98)';
   for(let s of spells.bolt.segs){ctx.moveTo(s[0][0],s[0][1]);for(let k=1;k<s.length;k++)ctx.lineTo(s[k][0],s[k][1])}ctx.stroke()}}
 document.getElementById('stats').textContent=`Particles: ${cnt.toLocaleString()} · Frame: ${frame}`;
}
