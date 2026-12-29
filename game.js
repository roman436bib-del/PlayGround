(() => {
  'use strict';
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const $ = id => document.getElementById(id);
  const ui = {
    clock: $('clock'), altitude: $('altitude'), speed: $('speed'), distance: $('distanceText'), markerDistance: $('markerDistance'),
    hull: $('hullText'), hullBar: $('hullBar'), fuel: $('fuelText'), fuelBar: $('fuelBar'), cargo: $('cargoText'), cargoBlocks: $('cargoBlocks'),
    ammo: $('ammoCount'), pirate: $('pirateText'), threat: $('threatState'), comms: $('commsText'), objective: $('objectiveText'),
    marker: $('objectiveMarker'), toast: $('toast'), start: $('startOverlay'), pause: $('pauseOverlay'), ending: $('endOverlay'),
    quality: $('qualitySelect'), touchToggle: $('touchToggle'), touchControls: $('touchControls'),
  };
  const game = {
    running:false, paused:false, finished:false, minutes:1, time:0, duration:60, distance:42, hull:100, fuel:82,
    cargo:6, ammo:24, kills:0, x:0, pitch:0, roll:0, speed:146, heading:42, enemies:[], bullets:[], particles:[], clouds:[], islands:[],
    spawnAt:7, fireAt:0, messageAt:0, impactAt:0, shake:0, quality:'high', sound:true, lastFrame:0, wingmanAt:19, wingmanKills:0,
  };
  const keys = new Set();
  let W=800,H=620,dpr=1,gameClock=0;
  const rand=(a,b)=>a+Math.random()*(b-a), clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const shade=(hex,alpha)=>hex+Math.round(alpha*255).toString(16).padStart(2,'0');

  function resize(){
    const r=canvas.getBoundingClientRect(); if(!r.width||!r.height)return;
    const cap=game.quality==='low'?1:game.quality==='balanced'?1.35:Math.min(2,window.devicePixelRatio||1);
    dpr=Math.min(cap,window.devicePixelRatio||1); W=r.width;H=r.height;
    canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  function reset(){
    game.running=true;game.paused=false;game.finished=false;game.time=0;game.duration=game.minutes*60;game.distance=42;game.hull=100;game.fuel=82;game.cargo=6;game.ammo=24;game.kills=0;game.x=0;game.pitch=0;game.roll=0;game.speed=146;game.heading=42;game.enemies=[];game.bullets=[];game.particles=[];game.spawnAt=7;game.fireAt=0;game.wingmanAt=19;game.wingmanKills=0;game.shake=0;
    ui.start.classList.add('hidden');ui.pause.classList.add('hidden');ui.ending.classList.add('hidden');ui.objective.textContent='DELIVER CARGO · MERIDIAN CAY';
    say("Flight systems green. Meridian Cay, we're inbound.");updateUI();
  }
  function start(){game.minutes=Number(document.querySelector('.duration.active')?.dataset.minutes||1);reset();}
  function say(text){ui.comms.innerHTML='<b>ROOK:</b> '+text;}
  function toast(text){ui.toast.textContent=text;ui.toast.classList.add('show');game.messageAt=game.time+2.2;}
  function formatTime(s){const n=Math.max(0,Math.floor(s));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
  function updateUI(){
    ui.clock.textContent=formatTime(game.time);ui.altitude.textContent=Math.round(2400+game.pitch*950).toLocaleString();ui.speed.textContent=Math.round(game.speed);
    const d=Math.max(0,game.distance);ui.distance.textContent=Math.ceil(d)+' nm';ui.markerDistance.textContent=Math.ceil(d)+' NM';
    ui.hull.textContent=Math.round(game.hull)+'%';ui.hullBar.style.width=game.hull+'%';ui.fuel.textContent=Math.round(game.fuel)+'%';ui.fuelBar.style.width=game.fuel+'%';ui.cargo.textContent=String(game.cargo).padStart(2,'0')+' / 06';ui.ammo.textContent=String(game.ammo).padStart(2,'0');
    ui.cargoBlocks.innerHTML=Array.from({length:6},(_,i)=>'<i class="'+(i>=game.cargo?'empty':'')+'"></i>').join('');
    $('altBar').style.width=clamp((2400+game.pitch*950)/4500*100,12,100)+'%';$('speedBar').style.width=clamp((game.speed-75)/140*100,18,100)+'%';
    $('heading').textContent=String(Math.round((game.heading+360)%360)).padStart(3,'0')+'°';$('compassNeedle').style.transform=`rotate(${game.heading}deg)`;
    ui.marker.style.left=(63-game.x*9)+'%';ui.marker.style.top=(30+game.pitch*8)+'%';
    const hostile=game.enemies.some(e=>!e.dead);ui.pirate.textContent=hostile?'HOSTILE NEAR':'SCANNING';ui.threat.textContent=hostile?'THREAT ACTIVE':'CLEAR';ui.threat.classList.toggle('alert',hostile);
  }
  function spawnEnemy(){
    const side=Math.random()<.5?-1:1;game.enemies.push({x:game.x+side*rand(1.5,3.4),z:rand(1.8,3.2),y:rand(-.2,.7),hp:1,age:0,side,phase:rand(0,6),dead:false});
    toast('PIRATE AIRCRAFT · HOSTILE CONTACT');say('Rook, bogey on your right! Stay sharp.');
  }
  function spawnClouds(){game.clouds=[];for(let i=0;i<24;i++)game.clouds.push({x:rand(-2,2),z:rand(.5,12),s:rand(.25,1.05),y:rand(-.02,.2),shade:rand(0,1)});}
  function spawnIslands(){game.islands=[];for(let i=0;i<11;i++)game.islands.push({x:rand(-2.2,2.2),z:rand(2,18),s:rand(.3,1.2),palm:Math.random()>.4});}

  function update(dt){
    if(!game.running||game.paused||game.finished)return;
    game.time+=dt;gameClock+=dt;
    let steer=0,pitch=0;
    if(keys.has('ArrowLeft')||keys.has('a'))steer-=1;if(keys.has('ArrowRight')||keys.has('d'))steer+=1;
    if(keys.has('ArrowUp')||keys.has('w'))pitch+=1;if(keys.has('ArrowDown')||keys.has('s'))pitch-=1;
    game.x=clamp(game.x+steer*dt*.72,-3.2,3.2);game.pitch=clamp(game.pitch+pitch*dt*.9,-.65,.65);game.roll+=(steer*.34-game.roll)*Math.min(1,dt*4);
    game.speed=clamp(game.speed+(keys.has('Shift')?34:0)-(game.speed-146)*dt*.42,80,220);
    const speedFactor=game.speed/146;
    game.distance=Math.max(0,42-(game.time/game.duration)*42*1.15*speedFactor);
    game.fuel=Math.max(0,82-game.time/(game.duration*1.25)*82-(keys.has('Shift')?dt*.16:0));
    game.clouds.forEach(c=>{c.z-=dt*(.65+speedFactor*.55);if(c.z<.25){c.z=12+Math.random()*8;c.x=rand(-2,2);}});
    game.islands.forEach(o=>{o.z-=dt*(.3+speedFactor*.32);if(o.z<.5){o.z=18+Math.random()*8;o.x=rand(-2.4,2.4);}});
    if(game.time>game.spawnAt&&game.distance>0){spawnEnemy();game.spawnAt=game.time+rand(10,15);}
    game.enemies.forEach(e=>{if(e.dead)return;e.age+=dt;e.z-=dt*(.7+speedFactor*.42);e.x+=Math.sin(e.age*1.7+e.phase)*dt*.12;e.x+=(game.x-e.x)*dt*.05;
      if(e.age>8.3){e.dead=true;game.hull=Math.max(0,game.hull-17);game.cargo=Math.max(0,game.cargo-1);game.shake=.42;game.impactAt=game.time;toast('PIRATE STRIKE · CARGO DAMAGED');say('Taking fire! Hold on, we lost one crate.');}
    });game.enemies=game.enemies.filter(e=>!e.dead&&e.z>.35);
    game.bullets.forEach(b=>{b.z+=dt*7;if(b.z>6)b.dead=true;game.enemies.forEach(e=>{if(!e.dead&&Math.abs(e.x-game.x)<.62&&Math.abs(b.z-e.z)<.32){e.dead=true;b.dead=true;game.kills++;game.ammo=Math.min(30,game.ammo+1);burst(e.x,e.y,e.z,'#ffc27d');toast('PIRATE DOWN · NICE SHOT');say('Bogey splashed! Clear skies for the moment.');}});});game.bullets=game.bullets.filter(b=>!b.dead);
    game.particles.forEach(p=>{p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;});game.particles=game.particles.filter(p=>p.life>0);
    if(game.time>game.wingmanAt&&game.enemies.length){const e=game.enemies[0];e.dead=true;game.kills++;game.wingmanKills++;burst(e.x,e.y,e.z,'#9deed0');toast('WINGMAN ASSIST · HOSTILE CLEARED');say('Wing 2 here — got that pirate off your tail.');game.wingmanAt=game.time+rand(25,36);}
    if(game.distance<=0){game.distance=0;game.cargo=game.cargo>0?game.cargo:0;finish(game.cargo>0?'win':'lose');}
    else if(game.time>=game.duration){finish('lose');}
    else if(game.hull<=0||game.fuel<=0){finish('lose');}
    if(game.messageAt&&game.time>game.messageAt)ui.toast.classList.remove('show');
    if(game.shake>0)game.shake=Math.max(0,game.shake-dt*1.5);
    updateUI();
  }
  function fire(){
    if(!game.running||game.paused||game.finished||game.time<game.fireAt)return;
    if(game.ammo<=0){toast('NO FLARES · EVASIVE ACTION');game.fireAt=game.time+.5;return;}
    game.ammo--;game.fireAt=game.time+.3;game.bullets.push({x:game.x,z:.5,y:0,dead:false});burst(0,0,.45,'#ffe3ad',3);updateUI();
    if(!game.enemies.length)toast('FLARE AWAY · NO HOSTILE LOCK');
  }
  function burst(x,y,z,color,count=10){for(let i=0;i<count;i++)game.particles.push({x,y,z,vx:rand(-.45,.45),vy:rand(-.4,.45),vz:rand(-.3,.5),life:rand(.25,.8),max:.8,color});}
  function finish(result){game.finished=true;game.running=false;ui.ending.classList.remove('hidden');const win=result==='win';$('endIcon').textContent=win?'✦':'⚠';$('endTitle').textContent=win?'Delivery complete!':'Mission lost';$('endCopy').textContent=win?(game.cargo===6?'Meridian Cay has all the supplies. Flawless flying, pilot.':`${game.cargo} crate${game.cargo===1?'':'s'} made it to Meridian Cay. Nice work, pilot.`):'The island will have to wait. Take a breath and fly again.';$('resultCargo').textContent=`${game.cargo} / 6`;$('resultKills').textContent=game.kills;$('resultTime').textContent=formatTime(game.time);say(win?'Supplies received. You got them through!':'Rook, abort the run. Get back to base.');}

  function project(x,y,z){const horizon=H*.41+game.pitch*H*.1;const focal=H*.82;const scale=focal/(z+1.15);return {x:W*.5+(x-game.x*.28)*scale,y:horizon-y*scale+scale*.13,scale,horizon};}
  function poly(points,fill,stroke){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
  function drawWorld(){
    const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#8ec9ce');grad.addColorStop(.39,'#d4e2ca');grad.addColorStop(.415,'#5facae');grad.addColorStop(1,'#145368');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
    const horizon=H*.41+game.pitch*H*.1;
    let sun=ctx.createRadialGradient(W*.75,H*.17,2,W*.75,H*.17,H*.38);sun.addColorStop(0,'#fff4cb56');sun.addColorStop(1,'#fff4cb00');ctx.fillStyle=sun;ctx.fillRect(0,0,W,H*.6);
    // distant layered island chain
    poly([[0,horizon+2],[W*.08,horizon-13],[W*.15,horizon-6],[W*.23,horizon-23],[W*.32,horizon-10],[W*.42,horizon-17],[W*.51,horizon-7],[W*.63,horizon-19],[W*.72,horizon-8],[W*.82,horizon-26],[W*.93,horizon-9],[W,horizon-15],[W,horizon+14],[0,horizon+14]],'#456e67');
    poly([[0,horizon+5],[W*.13,horizon-6],[W*.24,horizon-2],[W*.36,horizon-12],[W*.48,horizon-1],[W*.62,horizon-9],[W*.77,horizon-2],[W*.87,horizon-14],[W,horizon-2],[W,horizon+16],[0,horizon+16]],'#67866f');
    // sea reflective streaks
    ctx.save();ctx.globalAlpha=.26;for(let i=0;i<28;i++){const z=((i*137+game.time*80)%H);const yy=horizon+10+z*z/H*.7;if(yy>H)continue;const wide=(yy-horizon)*.33+rand(3,30);const xx=((i*97+game.time*(22+i%4*3))%(W+wide))-wide/2;ctx.fillStyle=i%3?'#c3e4cc':'#e5dfb6';ctx.fillRect(xx,yy,wide,rand(1,2));}ctx.restore();
    // clouds in parallax perspective
    game.clouds.forEach(c=>{const p=project(c.x*2,c.y,c.z);if(p.x<-150||p.x>W+150)return;const r=clamp(p.scale*c.s*.35,3,85);ctx.save();ctx.globalAlpha=clamp(.18+p.scale*.002,.18,.58);ctx.fillStyle=c.shade>.5?'#fff4d8':'#f2f5df';ctx.beginPath();ctx.ellipse(p.x,p.y-r*.12,r*1.25,r*.34,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(p.x-r*.2,p.y-r*.22,r*.55,r*.3,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(p.x+r*.24,p.y-r*.27,r*.42,r*.28,0,0,Math.PI*2);ctx.fill();ctx.restore();});
    // islands at varied distances, projected as layered tropical shapes
    game.islands.forEach((o,idx)=>{const p=project(o.x,o.y||0,o.z);const ww=clamp(p.scale*o.s*.48,4,W*.5),hh=ww*.18;if(p.y>H+hh||p.x<-ww||p.x>W+ww)return;
      ctx.save();ctx.globalAlpha=clamp(1.2-o.z*.035,.25,.95);
      ctx.fillStyle='#163e46';ctx.beginPath();ctx.ellipse(p.x,p.y+hh*.27,ww,hh*.72,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=idx%2?'#b6bf91':'#c3c496';ctx.beginPath();ctx.ellipse(p.x,p.y,ww*.91,hh*.55,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=idx%2?'#47765f':'#41725d';ctx.beginPath();ctx.ellipse(p.x-ww*.1,p.y-hh*.05,ww*.7,hh*.46,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#699177';ctx.beginPath();ctx.ellipse(p.x+ww*.13,p.y-hh*.15,ww*.36,hh*.26,0,0,Math.PI*2);ctx.fill();
      if(o.palm&&ww>24){for(let t=0;t<Math.min(7,Math.floor(ww/25));t++){const px=p.x+rand(-ww*.7,ww*.7),py=p.y-hh*.4;ctx.strokeStyle='#405e46';ctx.lineWidth=clamp(ww*.012,1,3);ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+rand(-3,3),py-hh*.9);ctx.stroke();ctx.fillStyle='#356b50';ctx.beginPath();ctx.ellipse(px,py-hh*.91,ww*.1,hh*.14,0,0,Math.PI*2);ctx.fill();}}
      ctx.restore();});
    // destination runway mark grows with approach
    const factor=1-clamp(game.distance/42,0,1);const dest=project(-game.x*.04,0,Math.max(.52,3.5-game.time/game.duration*2.5));const rw=clamp(15+factor*W*.16,20,W*.23),rh=clamp(3+factor*7,3,10);ctx.save();ctx.translate(dest.x,dest.y);ctx.fillStyle='#e6d4a7';ctx.globalAlpha=.72;poly([[-rw/2,-rh],[rw/2,-rh],[rw*.56,rh],[ -rw*.45,rh]],'#dfd8b6');ctx.fillStyle='#62836a';ctx.fillRect(-rw*.43,-1,rw*.86,2);ctx.restore();
  }
  function drawPlane(){
    const cx=W*.5+game.roll*W*.1,cy=H*.75+game.pitch*H*.04;const s=clamp(Math.min(W,H)/600,.67,1.18);
    ctx.save();ctx.translate(cx,cy);ctx.rotate(game.roll*.16);ctx.scale(s,s);
    // shadow
    ctx.fillStyle='#102b3152';ctx.beginPath();ctx.ellipse(0,28,94,12,0,0,Math.PI*2);ctx.fill();
    // An-28 wings / tail, view from behind
    poly([[-15,-20],[-131,-2],[-143,5],[-75,14],[-23,3],[23,3],[75,14],[143,5],[131,-2],[15,-20]],'#a4b6a0');
    poly([[-125,1],[-74,8],[-24,1],[0,5],[24,1],[74,8],[125,1],[79,14],[24,7],[0,10],[-24,7],[-79,14]],'#718d82');
    poly([[-58,-15],[-85,-31],[-91,-31],[-78,-12]],'#d1c7a4');poly([[58,-15],[85,-31],[91,-31],[78,-12]],'#d1c7a4');
    // engine nacelles
    [-1,1].forEach(side=>{const x=side*49;ctx.fillStyle='#435e5c';ctx.beginPath();ctx.ellipse(x,-4,11,22,side*.08,0,Math.PI*2);ctx.fill();ctx.fillStyle='#182d33';ctx.beginPath();ctx.ellipse(x,-17,7,4,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#bbd6c0';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,-23);ctx.lineTo(x,-11);ctx.moveTo(x-7,-17);ctx.lineTo(x+7,-17);ctx.stroke();});
    // tailfin + body
    poly([[-11,-31],[-8,-58],[0,-69],[8,-58],[11,-31],[5,0],[-5,0]],'#839b8d');
    poly([[-6,-46],[-4,-57],[0,-65],[4,-57],[6,-46]],'#c7d4b8');
    poly([[-8,-32],[-13,-3],[-7,18],[0,26],[7,18],[13,-3],[8,-32],[0,-41]],'#d0c9ad');
    poly([[-8,-26],[-4,-37],[0,-39],[4,-37],[8,-26],[4,-22],[-4,-22]],'#25525a');
    poly([[-13,-3],[-5,2],[0,3],[5,2],[13,-3],[8,15],[0,22],[-8,15]],'#a9b7a2');
    ctx.strokeStyle='#739083';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-2,-25);ctx.lineTo(-2,-4);ctx.moveTo(3,-25);ctx.lineTo(3,-4);ctx.stroke();
    // little nav lamps
    ctx.fillStyle='#ff806d';ctx.beginPath();ctx.arc(-133,2,2,0,7);ctx.fill();ctx.fillStyle='#7dffcb';ctx.beginPath();ctx.arc(133,2,2,0,7);ctx.fill();
    ctx.restore();
  }
  function drawEnemy(e){const p=project(e.x,e.y+Math.sin(e.age*3)*.08,e.z);const size=clamp(p.scale*.055,5,32);if(p.x<-60||p.x>W+60||p.y<-50||p.y>H+50)return;
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(size/20,size/20);ctx.rotate(Math.sin(e.age*2)*.12);
    // enemy light attack plane silhouette, wingspan, fuselage and red tail
    poly([[-2,-12],[-4,-2],[-20,3],[-18,6],[-4,4],[0,11],[4,4],[18,6],[20,3],[4,-2],[2,-12]],'#454c43');
    poly([[-2,-8],[0,-15],[2,-8],[2,5],[0,11],[-2,5]],'#8c513f');poly([[-3,-4],[-1,-7],[1,-7],[3,-4],[2,-1],[-2,-1]],'#a5c3af');
    ctx.strokeStyle='#e38368';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,22+Math.sin(game.time*8)*2,0,Math.PI*2);ctx.stroke();ctx.restore();
  }
  function draw(){
    if(!W||!H)return;ctx.save();if(game.shake){ctx.translate(rand(-1,1)*game.shake*8,rand(-1,1)*game.shake*7)}
    drawWorld();game.enemies.forEach(drawEnemy);
    game.bullets.forEach(b=>{const p=project(b.x,0,b.z);ctx.fillStyle='#ffdda0';ctx.shadowColor='#ffbd6c';ctx.shadowBlur=10;ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;});
    game.particles.forEach(p=>{const q=project(p.x,p.y,p.z);ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(q.x,q.y,clamp(q.scale*.012,1,5),0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1;
    drawPlane();ctx.restore();
  }
  function loop(ts){const dt=Math.min(.05,(ts-game.lastFrame)/1000||0);game.lastFrame=ts;update(dt);draw();requestAnimationFrame(loop);}

  document.querySelectorAll('.duration').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.duration').forEach(b=>b.classList.remove('active'));btn.classList.add('active');}));
  $('launchBtn').addEventListener('click',start);$('againBtn').addEventListener('click',()=>{ui.ending.classList.add('hidden');ui.start.classList.remove('hidden');});
  function pause(){if(!game.running||game.finished)return;game.paused=true;ui.pause.classList.remove('hidden');}
  function resume(){game.paused=false;ui.pause.classList.add('hidden');}
  $('pauseBtn').addEventListener('click',()=>game.paused?resume():pause());$('resumeBtn').addEventListener('click',resume);$('restartBtn').addEventListener('click',reset);
  $('settingsBtn').addEventListener('click',()=> $('settingsModal').classList.remove('hidden'));$('settingsBtn2').addEventListener('click',()=> $('settingsModal').classList.remove('hidden'));$('settingsBtn3').addEventListener('click',()=> $('settingsModal').classList.remove('hidden'));$('closeSettings').addEventListener('click',()=> $('settingsModal').classList.add('hidden'));
  $('settingsModal').addEventListener('click',e=>{if(e.target===$('settingsModal'))$('settingsModal').classList.add('hidden')});
  ui.quality.addEventListener('change',()=>{game.quality=ui.quality.value;document.body.classList.remove('quality-low','quality-balanced');if(game.quality!=='high')document.body.classList.add('quality-'+game.quality);resize();});
  ui.touchToggle.addEventListener('change',()=>ui.touchControls.classList.toggle('enabled',ui.touchToggle.checked));
  $('soundToggle').addEventListener('click',e=>{game.sound=!game.sound;e.currentTarget.style.color=game.sound?'':'#718589';toast(game.sound?'AUDIO ENABLED':'AUDIO MUTED');});
  $('inviteBtn').addEventListener('click',()=>{const text='Join my Skybound sortie! Flight room: ROOK-07';if(navigator.share)navigator.share({title:'Skybound Island Run',text}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(text).then(()=>toast('FLIGHT INVITE COPIED')).catch(()=>toast('ROOM CODE · ROOK-07'));else toast('ROOM CODE · ROOK-07');});
  window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());if(e.key===' ')fire();if(e.key==='Escape'){if(!$('settingsModal').classList.contains('hidden'))$('settingsModal').classList.add('hidden');else if(game.paused)resume();else pause();}});
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
  document.querySelectorAll('[data-control]').forEach(btn=>{const down=e=>{e.preventDefault();const k=btn.dataset.control;if(k==='fire'){fire();btn._fire=setInterval(fire,320);}else{const map={left:'a',right:'d',up:'w',down:'s'};keys.add(map[k]);}};const up=e=>{e.preventDefault();const k=btn.dataset.control;if(k==='fire'){clearInterval(btn._fire);}else{const map={left:'a',right:'d',up:'w',down:'s'};keys.delete(map[k]);}};btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointerleave',up);btn.addEventListener('pointercancel',up);});
  window.addEventListener('resize',resize);spawnClouds();spawnIslands();resize();requestAnimationFrame(loop);
})();
