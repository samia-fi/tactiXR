import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {VRButton} from 'three/addons/webxr/VRButton.js';
import {createTacticalImport} from './tactical-import.js';

const $=s=>document.querySelector(s), V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.xr.enabled=true;
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene(), sky=new THREE.Color(0x071333), fog=new THREE.Fog(sky,70,170);
scene.background=sky;scene.fog=fog;
const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.1,500);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
const world=new THREE.Group(), stadium=new THREE.Group();scene.add(world);world.add(stadium);
let tacticalImport=null;

const std=(color,o={})=>new THREE.MeshStandardMaterial({color,roughness:.65,...o});
const basic=(o)=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,...o});
function mesh(geo,mat,parent=world,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=!mat.transparent;parent.add(m);return m;}
function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
function flat(w,d,mat,x,y,z,parent=world){const m=mesh(new THREE.PlaneGeometry(w,d),mat,parent,x,y,z);m.rotation.x=-Math.PI/2;m.castShadow=false;return m;}

// Pitch: 16 px per metre, covering x -38..38 and z -5..55
const turf=tex(1216,960,(g,w,h)=>{const X=x=>(x+38)*16,Y=z=>(z+5)*16;
 for(let i=0;i<11;i++){g.fillStyle=i%2?'#2f8a3c':'#267533';g.fillRect(0,i*88,w,88);}
 for(let i=0;i<45000;i++){g.fillStyle=Math.random()<.5?'#ffffff0c':'#00000018';g.fillRect(Math.random()*w,Math.random()*h,2,4);}
 g.strokeStyle='#f4fff4';g.lineWidth=3;
 const box=(a,b,c,d)=>g.strokeRect(X(a),Y(b),(c-a)*16,(d-b)*16);
 box(-34,0,34,52.5);box(-20.16,0,20.16,16.5);box(-9.16,0,9.16,5.5);
 const arc=(x,z,r,a,b)=>{g.beginPath();g.arc(X(x),Y(z),r*16,a,b);g.stroke();};
 arc(0,11,9.15,.65,Math.PI-.65);arc(0,11,.15,0,7);arc(34,0,1,Math.PI/2,Math.PI);arc(-34,0,1,0,Math.PI/2);arc(0,52.5,9.15,Math.PI,2*Math.PI);});
flat(76,60,std(0xffffff,{map:turf,roughness:.95}),0,0,25).receiveShadow=true;

// Goal with diamond net
const metal=std(0xf5f7ff,{metalness:.7,roughness:.25});
function rod(a,b,r,parent=world,mat=metal){const d=b.clone().sub(a),m=mesh(new THREE.CylinderGeometry(r,r,d.length(),12),mat,parent);m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return m;}
for(const x of[-3.66,3.66]){rod(V(x),V(x,2.44),.07);rod(V(x,2.44),V(x,2,-2),.04);rod(V(x),V(x,0,-2),.04);rod(V(x,0,-2),V(x,2,-2),.04);}
rod(V(-3.66,2.44),V(3.66,2.44),.07);rod(V(-3.66,2,-2),V(3.66,2,-2),.04);
const netMeshes=[];function net(p){const g=new THREE.BufferGeometry().setFromPoints([p[0],p[1],p[2],p[0],p[2],p[3]]);
 const t=tex(32,32,c=>{c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.moveTo(0,0);c.lineTo(32,32);c.moveTo(32,0);c.lineTo(0,32);c.stroke();});
 t.wrapS=t.wrapT=THREE.RepeatWrapping;const w=p[0].distanceTo(p[1])*4,h=p[1].distanceTo(p[2])*4;
 g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,w,0,w,h,0,0,w,h,0,h],2));netMeshes.push(mesh(g,basic({map:t,opacity:.7})));}
const L=-3.66,R=3.66;
net([V(L,0,-2),V(R,0,-2),V(R,2,-2),V(L,2,-2)]);net([V(L,2,-2),V(R,2,-2),V(R,2.44),V(L,2.44)]);
for(const x of[L,R])net([V(x),V(x,0,-2),V(x,2,-2),V(x,2.44)]);

// Corner flags
const flags=[-34,34].map(x=>{rod(V(x),V(x,1.6),.03);const g=new THREE.PlaneGeometry(.7,.45,12,1);g.translate(.35,0,0);return mesh(g,std(0xffd21f,{side:THREE.DoubleSide}),world,x,1.37,0);});

// Stadium: LED boards, crowd stands, floodlights
const led=tex(1024,64,g=>{g.fillStyle='#061a55';g.fillRect(0,0,1024,64);g.fillStyle='#35e6ff';g.font='bold 40px sans-serif';g.fillText("AI4FC'26 | TactiXR",20,46);g.fillText("AI4FC'26 | TactiXR",532,46);});
led.wrapS=THREE.RepeatWrapping;led.repeat.x=3;
const crowd=tex(512,128,g=>{g.fillStyle='#0a1535';g.fillRect(0,0,512,128);for(let i=0;i<2600;i++){g.fillStyle=`hsl(${200+Math.random()*60},60%,${15+Math.random()*45}%)`;g.fillRect(Math.random()*512,Math.floor(Math.random()*8)*16+4,4,7);}});
for(const [x,z,ry,len] of[[0,-5,0,76],[-38,24,Math.PI/2,58],[38,24,-Math.PI/2,58]]){
 const s=new THREE.Group();s.position.set(x,0,z);s.rotation.y=ry;stadium.add(s);
 mesh(new THREE.PlaneGeometry(len,1.1),new THREE.MeshBasicMaterial({map:led,toneMapped:false}),s,0,.6,0);
 const stand=mesh(new THREE.PlaneGeometry(len+8,15),new THREE.MeshBasicMaterial({map:crowd,side:THREE.DoubleSide}),s,0,6,-7);stand.rotation.x=-.7;}
const glow=tex(128,128,g=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'#fff');r.addColorStop(.15,'#cfe4ffcc');r.addColorStop(1,'#0000');g.fillStyle=r;g.fillRect(0,0,128,128);});
scene.add(new THREE.HemisphereLight(0x9fc4ff,0x173018,1));
const sun=new THREE.DirectionalLight(0xe8f0ff,1.7);sun.position.set(18,30,24);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45});world.add(sun);
for(const [x,z] of[[-40,-10],[40,-10],[-40,50],[40,50]]){
 rod(V(x,0,z),V(x,22,z),.3,stadium);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,blending:THREE.AdditiveBlending,fog:false}));s.position.set(x,22,z);s.scale.set(12,12,1);stadium.add(s);
 if(z<0){const l=new THREE.SpotLight(0xdbe9ff,1.4,0,.6,.7,0);l.position.set(x,22,z);l.target.position.set(0,0,12);world.add(l,l.target);}}

// Volumetric floodlight beams
const beamTex=tex(4,64,(g,w,h)=>{const r=g.createLinearGradient(0,0,0,h);r.addColorStop(0,'#fff');r.addColorStop(1,'#000');g.fillStyle=r;g.fillRect(0,0,w,h);});
for(const [x,z] of[[-40,-10],[40,-10],[-40,50],[40,50]]){const top=V(x,22,z),aim=V(x*.15,0,22),dir=top.clone().sub(aim),len=dir.length();
 const b=new THREE.Mesh(new THREE.CylinderGeometry(.7,10,len,32,1,true),new THREE.MeshBasicMaterial({color:0xcfe4ff,alphaMap:beamTex,transparent:true,opacity:.1,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
 b.position.copy(top).add(aim).multiplyScalar(.5);b.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());stadium.add(b);}
// Articulated footballers (facing +z)
const blob=tex(64,64,g=>{const r=g.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'#000b');r.addColorStop(1,'#0000');g.fillStyle=r;g.fillRect(0,0,64,64);});
function footballer(id,num,base,accent,short,skin){
 const p=new THREE.Group(),body=new THREE.Group();p.add(body);world.add(p);
 const sk=std(skin),kit=std(base),sh=std(short),sock=std(accent),boot=std(0x111318,{roughness:.3});
 const shirt=tex(1024,512,g=>{g.fillStyle=base;g.fillRect(0,0,1024,512);g.fillStyle=accent;for(let x=64;x<1024;x+=128)g.fillRect(x,0,34,512);
  g.font='900 170px Arial';g.textAlign='center';g.textBaseline='middle';g.lineWidth=18;g.strokeStyle='#07102a';g.fillStyle='#fff';
  for(const [x,y] of[[0,215],[1024,215],[512,240]]){g.strokeText(num,x,y);g.fillText(num,x,y);}});
 const profile=[[.17,0],[.18,.15],[.24,.38],[.27,.5],[.2,.59],[.08,.63]].map(a=>new THREE.Vector2(...a));
 const torso=mesh(new THREE.LatheGeometry(profile,32),std(0xffffff,{map:shirt}),body,0,.98,0);torso.scale.z=.65;
 const ball=(r,m,par,x,y,z)=>mesh(new THREE.SphereGeometry(r,20,16),m,par,x,y,z);
 const limb=(r,len,m,par)=>mesh(new THREE.CapsuleGeometry(r,len-r,4,10),m,par,0,-len/2,0);
 const joint=(par,x,y)=>{const j=new THREE.Group();j.position.set(x,y,0);par.add(j);return j;};
 mesh(new THREE.CylinderGeometry(.175,.18,.17,20),sh,body,0,.94,0).scale.z=.7;
 mesh(new THREE.CylinderGeometry(.065,.075,.12,12),sk,body,0,1.65,0);
 ball(.13,sk,body,0,1.81,0).scale.set(.92,1.12,1);ball(.027,sk,body,0,1.8,.13);
 mesh(new THREE.SphereGeometry(.138,20,12,0,7,0,1.25),std(0x1c120c),body,0,1.84,-.012).rotation.x=-.25;
 for(const x of[-.045,.045]){ball(.018,std(0xffffff),body,x,1.835,.11);ball(.009,boot,body,x,1.835,.127);mesh(new THREE.BoxGeometry(.045,.011,.015),std(0x1c120c),body,x,1.866,.118);}
 for(const x of[-.12,.12])ball(.028,sk,body,x,1.81,0).scale.z=.6;
 mesh(new THREE.BoxGeometry(.052,.011,.01),std(0x7a3b35),body,0,1.752,.115);ball(.075,sk,body,0,1.755,.035).scale.set(1.05,.75,1);
 const trim=(r,y)=>{const m=mesh(new THREE.TorusGeometry(r,.014,8,28),sock,body,0,y,0);m.rotation.x=Math.PI/2;return m;};trim(.085,1.605);trim(.175,1.01).scale.y=.68;
 const limbs=[-1,1].map(s=>{
  const hip=joint(body,s*.11,.94);limb(.092,.28,sh,hip);limb(.07,.45,sk,hip);const knee=joint(hip,0,-.45);limb(.064,.42,sock,knee);
  ball(.067,sk,knee,0,0,0);ball(.08,new THREE.MeshPhysicalMaterial({color:0x111318,roughness:.25,clearcoat:1}),knee,0,-.44,.06).scale.set(.95,.7,1.9);
  mesh(new THREE.BoxGeometry(.13,.025,.28),std(accent),knee,0,-.49,.065);mesh(new THREE.TorusGeometry(.066,.012,6,20),kit,knee,0,-.06,0).rotation.x=Math.PI/2;
  const arm=joint(body,s*.29,1.49);arm.rotation.z=s*.13;ball(.083,kit,arm,0,0,0);limb(.065,.28,kit,arm);const el=joint(arm,0,-.29);limb(.047,.28,sk,el);ball(.05,sk,el,0,-.3,0).scale.set(.8,1.2,.65);ball(.022,sk,el,-s*.035,-.29,.025);
  return{s,hip,knee,arm,el};});
 flat(1.3,1.3,basic({map:blob}),0,.015,0,p);
 const ring=flat(1.3,1.3,basic({color:accent,opacity:.8}),0,.02,0,p);ring.geometry=new THREE.RingGeometry(.48,.58,40);
 p.userData={id,body,torso,limbs,phase:Math.random()*6};p.traverse(o=>o.userData.player=p);return p;}
function animate(p,t,run){const u=p.userData;u.torso.scale.x=1+Math.sin(t*2+u.phase)*.018;
 for(const l of u.limbs){const a=Math.sin(t*11)*l.s*run;const id=1-run;l.hip.rotation.x=a*.85-id*(l.s>0?.14:-.06);l.knee.rotation.x=run*(.5+Math.cos(t*11)*l.s*.6)+id*.22;l.arm.rotation.x=-a*.9-id*.3;l.el.rotation.x=-.15-run*1.2-id*.7;}
 u.body.rotation.x=run*.12+(1-run)*.07;for(const l of u.limbs)l.arm.rotation.z=l.s*.13;u.body.position.y=run*Math.abs(Math.sin(t*11))*.07;}

const skins=['#e0ac7e','#8d5a3b','#c68a5e','#5c3a26'];
const AT=[[2,6],[-1,7],[4,8],[-3,9],[0,10],[6,11],[-5,12]], DF=[[0,1.5,'GK'],[-2.5,3.5],[2.5,3.5],[0,5],[-4,6],[4,6],[0,8],[-1.5,10]];
const players={};
const spawn=(id,n,x,z,def,gk)=>{const p=footballer(id,n,gk?'#e9b800':def?'#c4213a':'#1557d6',gk?'#222222':def?'#ffffff':'#35e6ff',def?'#f2f2f2':'#0a1b4d',skins[n%4]);p.position.set(x,0,z);return players[id]=p;};
const att=AT.map(([x,z],i)=>spawn('A'+(i+1),i+5,x,z));
const def=DF.map(([x,z,r],i)=>{const p=spawn(r||'D'+i,i+1,x,z,true,r);p.userData.role=r||'';return p;});
const taker=spawn('T',10,35,-.7);taker.rotation.y=-1.1;
const football=mesh(new THREE.IcosahedronGeometry(.14,2),std(0xffffff,{map:tex(128,64,g=>{g.fillStyle='#fff';g.fillRect(0,0,128,64);g.fillStyle='#111';for(let i=0;i<12;i++)g.fillRect((i%6)*22+(i>5?11:0),i>5?34:8,16,16);})}),world,33.8,.2,.2);football.scale.setScalar(1.45);
const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xffe27a,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));halo.scale.set(.7,.7,1);football.add(halo);

// Heatmap, lanes, runs and ball arc
const heatCanvas=document.createElement('canvas');heatCanvas.width=41;heatCanvas.height=17;
const heatTex=new THREE.CanvasTexture(heatCanvas);heatTex.colorSpace=THREE.SRGBColorSpace;
const heat=flat(40.32,16.5,basic({map:heatTex,opacity:.52}),0,.025,8.25);
const marks=new THREE.Group(),arcs=new THREE.Group();world.add(marks,arcs);
const clear=g=>{for(const m of[...g.children]){m.geometry.dispose();m.material.dispose();g.remove(m);}};
function tube(curve,color,r,g){for(const [k,o] of[[1,1],[3.2,.18]])mesh(new THREE.TubeGeometry(curve,48,r*k,8),basic({color,opacity:o,blending:THREE.AdditiveBlending}),g);
 const tip=mesh(new THREE.ConeGeometry(r*4,r*10,12),basic({color}),g);tip.position.copy(curve.getPoint(1));tip.quaternion.setFromUnitVectors(V(0,1,0),curve.getTangent(1));}
const bez=d=>new THREE.CubicBezierCurve3(...d.points.map((p,i)=>i?V(...p):V(Math.sign(p[0])*33.8,.2,.2)));

let cur='A',res={},layout={A:att.map(p=>p.position.clone()),B:null},editedB=false,sim=null,side=1,tween=null,view='orbit',seq=0;
async function post(pos){const body={corner:side>0?'right':'left',attackers:att.map((p,i)=>({id:p.userData.id,x:pos[i].x,z:pos[i].z})),defenders:def.map(p=>({id:p.userData.id,role:p.userData.role,x:p.position.x,z:p.position.z}))};
 if(!offline)try{const r=await fetch('/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(r.status);return await r.json();}catch(e){offline=true;toast('Standalone mode: AI engine running on this device.',5000);}
 return localAnalyze(body);}
async function refresh(){if(tacticalImport?.active)return;const n=++seq;$('#play').disabled=true;$('#status').textContent='Analysing corner…';
 try{const a=await post(layout.A);if(n!==seq)return;let b=a.scenario_b,posB=layout.B;
  if(editedB){b=await post(posB);if(n!==seq)return;}else posB=b.attackers.map(p=>V(p.x,0,p.z));
  res={A:a,B:b};layout.B=posB;show();$('#status').textContent='Drag any player to reshape the corner'+(offline?' · standalone engine':'');$('#play').disabled=false;
 }catch(e){$('#status').textContent='Analysis failed. Check that main.py is running, then drag a player to retry.';}}
function count(el,to){const from=+el.textContent||0,t0=performance.now();(function f(t){const k=Math.min(Math.max((t-t0)/600,0),1);el.textContent=Math.round(from+(to-from)*k);if(k<1)requestAnimationFrame(f);})(t0);}
function show(){const r=res[cur];att.forEach((p,i)=>p.position.copy(layout[cur][i]));
 document.querySelectorAll('[data-s]').forEach(b=>b.classList.toggle('on',b.dataset.s===cur));
 if(!r)return;
 count($('#threat'),r.threat_score);count($('#space'),r.free_space_score);count($('#lanes'),r.open_lanes);
 if(!$('#compare').children.length)$('#compare').innerHTML=['A','B'].map(k=>`<span id="t${k}"></span><i id="b${k}"></i>`).join('');
 for(const k of['A','B']){$('#t'+k).textContent=`Scenario ${k} threat: ${res[k].threat_score}`;$('#b'+k).style.width=res[k].threat_score+'%';}
 $('#head').textContent=r.recommendation.headline;
 $('#notes').innerHTML=['pros','cons'].flatMap(k=>r.recommendation[k].map(s=>`<li class="${k.slice(0,3)}">${s}</li>`)).join('');
 const h=res.A.heatmap,g=heatCanvas.getContext('2d');
 h.values.forEach((row,z)=>row.forEach((v,x)=>{g.fillStyle=`hsl(${v*150},95%,52%)`;g.fillRect(x,z,1,1);}));heatTex.needsUpdate=true;
 clear(marks);clear(arcs);
 r.lanes.forEach((l,i)=>{const p=layout[cur][i];tube(new THREE.LineCurve3(V(34*side,.06,0),V(p.x,.06,p.z)),l.open?0x45ffb0:0xff4660,.018,marks);});
 for(const u of activePlay?[]:r.runs){const a=V(u.from.x,.12,u.from.z),b=V(u.to.x,.12,u.to.z);if(a.distanceTo(b)<.5)continue;const m=a.clone().lerp(b,.5);m.x+=(b.z-a.z)*.2;m.z-=(b.x-a.x)*.2;tube(new THREE.QuadraticBezierCurve3(a,m,b),0x35d8ff,.05,marks);}
 tube(bez(r.delivery),0xffd447,.06,arcs);radar();updateGame();drawPlay();updateGhosts();}
function radar(){const c=$('#radar'),g=c.getContext('2d'),X=x=>(x+34)*4,Y=z=>(z+2)*4;
 g.fillStyle='#0d3b2a';g.fillRect(0,0,272,132);g.strokeStyle='#fff8';g.strokeRect(X(-20.16),Y(0),161,66);g.strokeRect(X(-9.16),Y(0),73,22);
 for(const [list,col] of[[att,'#35e6ff'],[def,'#ff5268'],[[taker],'#ffd447']])for(const p of list){g.fillStyle=col;g.beginPath();g.arc(THREE.MathUtils.clamp(X(p.position.x),4,268),Math.max(Y(p.position.z),4),4,0,7);g.fill();}}

// Drag and drop
const ray=new THREE.Raycaster(),ground=new THREE.Plane(V(0,1,0),0),el=renderer.domElement;let drag=null;
const aim=e=>ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);
el.addEventListener('pointerdown',e=>{if(tacticalImport?.active||sim||tween||(view!=='orbit'&&view!=='cam')||(mode==='coach'&&!game.active))return;aim(e);const hit=ray.intersectObjects([...att,...def],true).find(h=>!h.object.userData.hit||e.pointerType!=='mouse');if(hit){drag=hit.object.userData.player;controls.enabled=false;el.setPointerCapture(e.pointerId);}},true);
el.addEventListener('pointermove',e=>{if(!drag)return;aim(e);const p=V();ground.constant=-world.position.y;if(ray.ray.intersectPlane(ground,p)){world.updateMatrixWorld();world.worldToLocal(p);drag.position.set(THREE.MathUtils.clamp(p.x,-33,33),0,THREE.MathUtils.clamp(p.z,.5,29));radar();updatePreview();}});
function drop(){if(!drag)return;activePlay=null;clearPreview();const i=att.indexOf(drag);if(i>=0){layout[cur][i]=drag.position.clone();if(cur==='B')editedB=true;}drag=null;controls.enabled=true;clear(marks);clear(arcs);refresh();}
el.addEventListener('pointerup',drop);el.addEventListener('pointercancel',drop);

function reset(){trailPts.length=0;if(sim)sim.home.forEach((v,i)=>def[i].position.copy(v));sim=null;
 football.position.set(33.8*side,.2,.2);taker.position.set(35*side,0,-.7);taker.rotation.y=-1.1*side;
 att.forEach((p,i)=>{p.position.copy(layout[cur][i]);p.rotation.y=Math.PI;});def.forEach(p=>{p.position.y=0;p.rotation.y=0;p.rotation.z=0;});}
function play(){if(tacticalImport?.active||!res[cur]||drag||tween||(mode==='coach'&&!game.active))return;reset();const r=res[cur],curve=bez(r.delivery),end=curve.getPoint(1);
 const dir=end.clone().sub(football.position).setY(0).normalize(),left=V(dir.z,0,-dir.x);
 const plant=football.position.clone().setY(0).addScaledVector(dir,-.35).addScaledVector(left,.16);
 const from=plant.clone().addScaledVector(dir,-3).addScaledVector(left,1.2),free=new Set(att);
 const mark=def.map((d,i)=>{if(!i)return null;let best=null;for(const p of free)if(!best||d.position.distanceTo(p.position)<d.position.distanceTo(best.position))best=p;free.delete(best);return best;});
 sim={t:0,r,curve,end,dir,plant,from,mark,home:def.map(p=>p.position.clone())};sim.verdict=mode==='coach'?judge():null;sound.whistle();}
$('#side').onclick=()=>{if(drag||tween||!res.A)return;reset();side=-side;seq++;clear(marks);clear(arcs);$('#play').disabled=true;
 const flip=v=>V(-v.x,0,v.z);prevA=null;activePlay=null;layout.A=layout.A.map(flip);layout.B=layout.B.map(flip);
 const moves=[...att.map((p,i)=>[p,layout[cur][i]]),...def.map(p=>[p,flip(p.position)])].map(([p,to])=>({p,from:p.position.clone(),to}));
 tween={t:0,moves};taker.position.x=35*side;taker.rotation.y=-1.1*side;football.position.x=33.8*side;
 $('#side').textContent='Corner: '+(side>0?'Right':'Left');setView(view);};
$('#play').onclick=()=>tacticalImport?.active?tacticalImport.play():play();
document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{if(!res.A||drag||tween)return;cur=b.dataset.s;activePlay=null;reset();show();if(view!=='orbit')setView(view);});
$('#heat').onchange=e=>heat.visible=e.target.checked;
$('#lane').onchange=e=>marks.visible=e.target.checked;

// Camera views: broadcast orbit, or eye level with drag-to-look
function setView(v){view=v;[...att,...def,taker].forEach(p=>p.visible=true);
 const orbit=v==='orbit';controls.enableZoom=controls.enablePan=orbit;controls.rotateSpeed=orbit?1:-.35;controls.maxPolarAngle=orbit?1.45:Math.PI;
 camera.fov=orbit?48:72;camera.updateProjectionMatrix();
 if(orbit){camera.position.set(side*(innerWidth<720?28:20),19,38);controls.target.set(3*side,0,8);}else{
  const who=v==='taker'?taker:v==='keeper'?def[0]:players[res[cur]?.delivery.target_id||'A1'];who.visible=false;
  camera.position.set(who.position.x,1.75,who.position.z);const look=v==='striker'?V(34*side,1.2,0):v==='taker'?V(0,1,9):V(18*side,1.4,8);
  controls.target.copy(camera.position).addScaledVector(look.sub(camera.position).normalize(),.1);}
 controls.update();document.querySelectorAll('[data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===v));tacticalImport?.syncVisibility();}
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{if(xr)exitXR();setView(b.dataset.v);});

// WebXR: tabletop AR and life-size VR; controller trigger or screen tap plays the kick
renderer.xr.setReferenceSpaceType('local-floor');
if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>ok&&$('#xr').append(VRButton.createButton(renderer))).catch(()=>{});

renderer.xr.addEventListener('sessionstart',()=>{setView('orbit');
 if(renderer.xr.getSession().environmentBlendMode!=='opaque'){scene.background=scene.fog=null;stadium.visible=false;world.scale.setScalar(.024);world.position.set(0,-.45,-1.1);}
 else world.position.set(0,0,-22);});
renderer.xr.addEventListener('sessionend',()=>{scene.background=sky;scene.fog=fog;stadium.visible=true;world.scale.setScalar(1);world.position.set(0,0,0);renderer.xr.setReferenceSpaceType('local-floor');setView('orbit');});

// Synthesised audio (starts on the first user gesture)
const sound={ctx:null,muted:false,
 init(){if(this.ctx){this.ctx.resume();return;}const c=this.ctx=new AudioContext();this.out=c.createGain();this.out.gain.value=this.muted?0:1;this.out.connect(c.destination);
  this.noise=c.createBuffer(1,c.sampleRate*3,c.sampleRate);const d=this.noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  this.brown=this.noise;},
 hiss(freq,vol,dur,loop){const c=this.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;s.loop=!!loop;f.type='bandpass';f.frequency.value=freq;f.Q.value=.7;g.gain.value=vol;
  s.connect(f).connect(g).connect(this.out);s.start();if(dur){g.gain.exponentialRampToValueAtTime(.001,c.currentTime+dur);s.stop(c.currentTime+dur);}return g;},
 tone(type,f0,f1,vol,dur){const c=this.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.setValueAtTime(vol,t+dur*.7);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g).connect(this.out);o.start(t);o.stop(t+dur);},
 whistle(){this.init();this.tone('square',2750,2850,.045,.4);this.tone('sine',3150,3200,.07,.4);},
 kick(){this.init();this.tone('sine',120,36,.95,.24);this.hiss(700,.4,.06);},
 roar(){},
 cheer(){this.init();const c=this.ctx,t=c.currentTime;[261.6,329.6,392,523.3,659.3].forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain(),s=t+i*.07;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(0,s);g.gain.linearRampToValueAtTime(.09,s+.05);g.gain.exponentialRampToValueAtTime(.001,s+1.9);o.connect(g).connect(this.out);o.start(s);o.stop(s+2);});this.hiss(2600,.12,.9);},
 groan(){}};
addEventListener('pointerdown',()=>sound.init(),{once:true});
$('#mute').onclick=e=>{sound.muted=!sound.muted;sound.init();sound.out.gain.value=sound.muted?0:1;e.target.textContent=sound.muted?'Unmute sound':'Mute sound';e.target.setAttribute('aria-pressed',sound.muted);};

// Hologram: fresnel rim and scanline shader plus wireframe overlay
const time={value:0};let holo=false;
const rim=hex=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time,color:{value:new THREE.Color(hex)}},
 vertexShader:'varying vec3 n,e;varying float h;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=-m.xyz;h=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*m;}',
 fragmentShader:'uniform vec3 color;uniform float time;varying vec3 n,e;varying float h;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(e))),2.);float s=.8+.2*sin(h*70.-time*6.);gl_FragColor=vec4(color*s,.12+f*.85);}'});
const cyan=rim(0x22e8ff),emerald=rim(0x20ff9a),wire=[cyan,emerald].map(m=>basic({color:m.uniforms.color.value,wireframe:true,opacity:.12}));
const solid=[];for(const p of[...Object.values(players),football]){const d=def.includes(p);p.traverse(o=>{if(o.isMesh&&!o.material.transparent)solid.push({o,d,mat:o.material});});}
for(const s of solid){s.wire=new THREE.Mesh(s.o.geometry,wire[+s.d]);s.wire.userData.player=s.o.userData.player;s.wire.visible=false;s.o.add(s.wire);}
const pitch=world.children.find(o=>o.material?.map===turf),grid=new THREE.GridHelper(76,38,0x20ff9a,0x0d6f73);grid.position.set(0,.012,25);grid.scale.z=60/76;grid.visible=false;world.add(grid);
const isAR=()=>renderer.xr.isPresenting&&renderer.xr.getSession().environmentBlendMode!=='opaque';
function look(){for(const s of solid){s.o.material=holo?(s.d?emerald:cyan):s.mat;s.o.castShadow=!holo;s.wire.visible=holo;}
 pitch.material.color.set(holo?0x137d8c:0xffffff);grid.visible=holo;stadium.visible=!holo&&!isAR();sky.set(holo?0x010a12:0x071333);}
$('#holo').onclick=e=>{holo=!holo;e.target.classList.toggle('on',holo);e.target.setAttribute('aria-pressed',holo);look();};
renderer.xr.addEventListener('sessionstart',look);renderer.xr.addEventListener('sessionend',look);

const KICK=1.8,clamp=THREE.MathUtils.clamp,ease=THREE.MathUtils.smoothstep;
const key=(t,k)=>{let i=1;while(i<k.length-1&&t>k[i][0])i++;const[a,x]=k[i-1],[b,y]=k[i];return x+(y-x)*clamp((t-a)/(b-a),0,1);};
const face=(p,v)=>p.rotation.y=Math.atan2(v.x,v.z);
const clock=new THREE.Clock();
renderer.setAnimationLoop((_t,frame)=>{const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;time.value=t;tickGame(dt);
 const running=new Set(),jumps=new Map();
 if(tween){tween.t+=dt/.8;const k=ease(tween.t,0,1);for(const m of tween.moves){m.p.position.lerpVectors(m.from,m.to,k);running.add(m.p);}if(tween.t>=1){tween=null;radar();refresh();}}
 if(sim){const was=sim.t;if(!sim.hold)sim.t+=dt;const s=sim,d=s.r.delivery,flight=Math.max(d.flight_time*1.3,1.2),k=clamp((s.t-KICK)/flight,0,1);
  const run=clamp((s.t-.4)/1.1,0,1);taker.position.lerpVectors(s.from,s.plant,run);
  if(run>0&&run<1){running.add(taker);face(taker,s.plant.clone().sub(s.from));}else face(taker,s.dir);
  if(was<KICK&&s.t>=KICK)sound.kick();
  if(s.t>=KICK){football.position.copy(s.curve.getPoint(k));if(k<1)football.rotation.x+=dt*14;}
  if(k===1&&!s.roared){s.roared=true;if(s.verdict)startMini(s);else startShot(s);}
  const u=(s.t-(KICK+flight-.4))/.8,hop=u>0&&u<1?Math.sin(u*Math.PI):0;
  const m=ease(s.t,1.2,KICK+flight);
  s.r.runs.forEach((r,i)=>{const p=att[i],v=V(r.to.x-r.from.x,0,r.to.z-r.from.z);p.position.set(r.from.x+v.x*m,0,r.from.z+v.z*m);
   if(m>0&&m<1&&v.length()>.5){face(p,v);running.add(p);}if(r.id===d.target_id)jumps.set(p,hop);});
  def.forEach((p,i)=>{let goal;
   if(!i)goal=V(clamp(s.end.x*.5,-3,3),0,s.home[0].z+.8);
   else if(s.mark[i]){const a=s.mark[i].position;goal=a.clone().setY(0).addScaledVector(V(-a.x,0,-a.z).normalize(),.8).lerp(V(s.end.x,0,s.end.z),k*.3);}
   else goal=V(s.end.x,0,Math.max(s.end.z-1.2,1));
   p.position.y=0;const v=goal.sub(p.position),len=v.length();
   if(s.t>1.35+i*.06&&len>.25&&u<0){p.position.addScaledVector(v.normalize(),Math.min(len,(i?4.8:3)*dt));face(p,v);running.add(p);}
   if(Math.hypot(p.position.x-s.end.x,p.position.z-s.end.z)<(i?3.5:6))jumps.set(p,hop*(i?.85:1));});
  if(s.t>KICK+flight+1.8)reset();}
 for(const p of Object.values(players)){animate(p,t,running.has(p)?1:0);
  if(!running.has(p)&&p!==taker)face(p,football.position.clone().sub(p.position));
  const j=jumps.get(p);if(j){p.position.y=j*.6;for(const l of p.userData.limbs){l.arm.rotation.x=-2.4*j;l.arm.rotation.z=l.s*(.13+.5*j);l.knee.rotation.x=.9*j;}}}
 if(sim&&sim.t>1.4&&sim.t<2.7){const s=sim.t,[right,left]=taker.userData.limbs;
  right.hip.rotation.x=key(s,[[1.4,0],[1.7,1.1],[KICK,-.35],[2.1,-1.5],[2.7,0]]);right.knee.rotation.x=key(s,[[1.4,0],[1.7,1.7],[KICK,.15],[2.1,.1],[2.7,0]]);
  const w=key(s,[[1.4,0],[1.6,1],[2.3,1],[2.7,0]]);left.hip.rotation.x=-.25*w;left.knee.rotation.x=.35*w;left.arm.rotation.z=1.2*w;right.arm.rotation.x=.7*w;
  taker.userData.body.rotation.x=key(s,[[1.4,0],[1.7,.15],[2.1,-.18],[2.7,0]]);}
 for(const f of flags){const a=f.geometry.attributes.position;for(let i=0;i<a.count;i++)a.setZ(i,Math.sin(a.getX(i)*8-t*6)*a.getX(i)*.16);a.needsUpdate=true;}
 led.offset.x=t*.04;if(arcs.children[1])arcs.children[1].material.opacity=.16+Math.sin(t*4)*.09;
 xrFrame(dt,frame);});
// Coach Challenge (serious-game mode)
const S0=[[-15,9],[-13,11],[-16,13],[-12,14],[-10,8],[-14,6],[-11,16]];
const LV=[
{name:'Level 1: 90th minute equaliser',brief:'Dense defence. Move 2+ attackers into space and reach 72%.',time:45,target:72,att:S0,
 def:[[0,1.5,'GK'],[-1.5,3.5],[1.5,3.5],[0,5],[-2.5,6],[2.5,6],[0,7.5],[-1,9]]},
{name:'Level 2: aerial disadvantage',brief:'Tall defenders. Add an edge-of-box option with an open lane and reach 75%.',time:60,target:75,tall:1,att:S0,
 def:[[0,1.5,'GK'],[-3,2.5],[-1,4],[1,4],[3,2.5],[-4.5,5],[4.5,5],[0,5.2]]},
{name:'Level 3: counter-attack shield',brief:'Keep 2 attackers back at the box edge and still reach 70%.',time:60,target:70,att:S0,
 def:[[0,1.5,'GK'],[-2,3],[2,3],[-4,4.5],[4,4.5],[0,5],[-1.5,7],[1.5,7]]}];
let mode='sandbox',snap=null,hintMark=null;const game={level:0,active:false,left:0,start:[],hints:0};
const edge=p=>p.z>16.5&&p.z<26&&Math.abs(p.x)<=24;
function checks(){const lv=LV[game.level],r=res.A,pos=layout.A,out=[];
 out.push({ok:r.threat_score>=lv.target,text:`Threat Score ${r.threat_score}% / ${lv.target}%`});
 if(game.level===0){const n=pos.filter((p,i)=>p.distanceTo(game.start[i])>1).length;out.push({ok:n>=2,text:`Attackers moved: ${n} / 2`});}
 if(game.level===1)out.push({ok:pos.some((p,i)=>edge(p)&&r.lanes[i].open),text:'Edge-of-box option with an open lane'});
 if(game.level===2){const n=pos.filter(edge).length;out.push({ok:n>=2,text:`Attackers back at the box edge: ${n} / 2`});}
 return out;}
function updateGame(){if(mode!=='coach'||!res.A||!game.start.length)return;const lv=LV[game.level],c=checks();
 $('#gscore').textContent=c[0].text;$('#gbar i').style.width=res.A.threat_score+'%';$('#gbar b').style.left=lv.target+'%';$('#gbar').classList.toggle('pass',c[0].ok);
 $('#gcheck').innerHTML=c.slice(1).map(x=>`<li class="${x.ok?'pro':'con'}">${x.text}</li>`).join('');}
function clearHint(){if(hintMark){world.remove(hintMark);hintMark.geometry.dispose();hintMark.material.dispose();hintMark=null;}$('#ghint').textContent='';}
function loadLevel(i){if((sim&&!sim.hold)||tween)return;reset();game.level=i;const lv=LV[i];cur='A';editedB=false;activePlay=null;lastV=null;seq++;res={};clearHint();$('#banner').hidden=true;
 layout.A=lv.att.map(([x,z])=>V(x*side,0,z));layout.B=layout.A.map(p=>p.clone());game.start=layout.A.map(p=>p.clone());
 def.forEach((p,k)=>{p.position.set(lv.def[k][0]*side,0,lv.def[k][1]);p.scale.setScalar(lv.tall?1.12:1);});
 game.left=lv.time;game.active=false;game.hints=0;reset();$('#gt').textContent=lv.name;$('#gb').textContent=lv.brief;
 document.querySelectorAll('[data-l]').forEach(b=>b.classList.toggle('on',+b.dataset.l===i));$('#gcheck').innerHTML='';$('#game').classList.remove('run');$('#gtime').textContent=lv.time.toFixed(1)+'s';refresh();showBrief(i);}
function judge(){const lv=LV[game.level],c=checks(),sc=res.A.threat_score,win=c.every(x=>x.ok);game.active=false;
 let stars=win?1+(sc>=lv.target+5)+(game.left>=lv.time*.4):0;if(game.hints)stars=Math.min(stars,2);
 const lines=win?[`Threat ${sc}% vs target ${lv.target}%`,`${game.left.toFixed(0)}s left`+(game.hints?`, ${game.hints} hint(s) used`:'')]
  :[...c.filter(x=>!x.ok).map(x=>'✕ '+x.text),...res.A.recommendation.cons.slice(0,1)];
 return{win,stars,lines};}
function showVerdict(v){const b=$('#banner'),l=game.level;lastV=v;
 const title=v.title||(v.win?['GOAL! Job Done · 1 Star','GOAL! Great Coaching · 2 Stars','GOAL! Tactical Master · 3 Stars'][v.stars-1]:'SAVED!');vrMsg=title;if(v.win&&!v.xp){v.xp=60*(l+1)+40*v.stars;const up=addXP(v.xp);v.lines=[...v.lines,`+${v.xp} XP`+(up?` · Rank up: ${RANKS[rankOf(xp)][0]}`:'')];}
 b.innerHTML=`<h2>${title}</h2>${v.lines.map(x=>`<p>${x}</p>`).join('')}<div class="row"><button data-a="retry">Retry</button>${v.win&&l<2?'<button class="go" data-a="next">Next Level →</button>':''}<button data-a="exit">✕ Exit to Sandbox</button></div>`;
 b.hidden=false;b.querySelector('[data-a=retry]').onclick=()=>loadLevel(l);b.querySelector('[data-a=exit]').onclick=exitCoach;
 const n=b.querySelector('[data-a=next]');if(n)n.onclick=()=>loadLevel(l+1);}
function tickGame(dt){if(mode!=='coach'||!game.active||sim||tween)return;game.left=Math.max(0,game.left-dt);
 $('#gtime').textContent=game.left.toFixed(1)+'s';$('#gtime').classList.toggle('low',game.left<10);
 if(!game.left){game.active=false;sound.groan();showVerdict({win:false,title:'FULL TIME!',lines:['Time is up.']});}}
$('#hint').onclick=()=>{if(!game.active||!res.A)return;game.hints++;clearHint();const c=checks(),pos=layout.A;let to=null,msg;
 if(game.level>0&&!c[1].ok){const spots=[V(-7*side,0,19),V(7*side,0,19)],s=spots.find(q=>!pos.some(p=>edge(p)&&p.distanceTo(q)<4))||spots[0];
  const k=pos.map((p,j)=>j).filter(j=>!edge(pos[j])).sort((a,b)=>pos[a].distanceTo(s)-pos[b].distanceTo(s))[0];to=s;msg=`Send ${att[k].userData.id} to the edge of the box${game.level===1?' with a clear lane':''}.`;}
 else{const b=res.A.scenario_b.attackers,d=pos.map((p,j)=>p.distanceTo(V(b[j].x,0,b[j].z))),k=d.indexOf(Math.max(...d));
  if(d[k]>1){to=V(b[k].x,0,b[k].z);msg=`Move ${att[k].userData.id} into the glowing free space.`;}else msg=`Fine-tune: ${res.A.recommendation.headline}`;}
 $('#ghint').textContent='Hint: '+msg;
 if(to){hintMark=mesh(new THREE.RingGeometry(.5,.8,40),basic({color:0xffd447,opacity:.95,blending:THREE.AdditiveBlending}),world,to.x,.05,to.z);hintMark.rotation.x=-Math.PI/2;hintMark.castShadow=false;const m=hintMark;setTimeout(()=>{if(hintMark===m)clearHint();},9000);}};
$('#retry').onclick=()=>loadLevel(game.level);
document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>loadLevel(+b.dataset.l));
function setMode(m){if(m===mode||drag)return;if(m==='sandbox'){exitCoach();return;}if(sim||tween||!res.A)return;
 if(m==='coach'){snap={A:layout.A.map(p=>p.clone()),B:layout.B.map(p=>p.clone()),defs:def.map(p=>p.position.clone()),editedB,cur};mode='coach';document.body.classList.add('coach');$('#game').hidden=false;loadLevel(game.level);}
 else{mode='sandbox';game.active=false;document.body.classList.remove('coach');$('#game').hidden=true;$('#banner').hidden=true;clearHint();
  layout.A=snap.A;layout.B=snap.B;def.forEach((p,i)=>{p.position.copy(snap.defs[i]);p.scale.setScalar(1);});editedB=snap.editedB;cur=snap.cur;activePlay=null;seq++;reset();refresh();}
 document.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===m));}
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>setMode(b.dataset.m));

// ===== HUD, XR options, mission briefing, header mini-game, AI playbook =====
let activePlay=null,playIdx=0,xr=null,stream=null,split=false,parts=null;
const keys={},gyro={on:false,e:null},mini={on:false,p:0,aim:0,gk:0,phase:'',t:0};
$('#amin').onclick=e=>{const a=$('aside');a.classList.toggle('min');e.target.textContent=a.classList.contains('min')?'▾':'▴';};
$('#hudbtn').onclick=e=>{e.target.textContent=document.body.classList.toggle('nohud')?'Show HUD':'Clean View';};
function toast(h,ms=15000){const t=$('#toast');t.innerHTML=h;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,ms);}
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;keys[e.code]=true;if(e.code==='KeyH')$('#hudbtn').click();if(e.code==='Space'&&mini.on){e.preventDefault();headIt();}});
addEventListener('keyup',e=>keys[e.code]=false);

// Mission briefing: the clock only starts on "Start Mission"
function showBrief(i){const lv=LV[i],b=$('#banner');
 b.innerHTML=`<h2>${lv.name}</h2><p>${lv.brief}</p><p>Time ${lv.time}s · Target ${lv.target}%+</p><div class="row"><button class="go" data-a="start">Start Mission</button><button data-a="exit">✕ Exit to Sandbox</button></div>`;
 b.hidden=false;b.querySelector('[data-a=exit]').onclick=exitCoach;
 const go=()=>{b.hidden=true;game.active=true;$('#game').classList.add('run');};b.querySelector('[data-a=start]').onclick=go;if(renderer.xr.isPresenting)go();}
function exitCoach(){if(mode!=='coach')return;if(sim)reset();tween=null;mode='sandbox';game.active=false;document.body.classList.remove('coach','slowmo');
 $('#game').hidden=true;$('#banner').hidden=true;$('#mini').hidden=true;mini.on=false;mini.phase='';clearHint();
 layout.A=snap.A;layout.B=snap.B;def.forEach((p,i)=>{p.position.copy(snap.defs[i]);p.scale.setScalar(1);});editedB=snap.editedB;cur=snap.cur;activePlay=null;seq++;reset();refresh();
 document.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m==='sandbox'));}
$('#gexit').onclick=exitCoach;
// Header mini-game, smart goalkeeper, goal replay
const ringScale=p=>2.4-1.4*p;
function startMini(s){mini.on=true;mini.phase='';mini.p=0;mini.aim=0;mini.s=s;s.hold=true;
 document.querySelectorAll('#aim button').forEach(b=>b.classList.toggle('on',b.dataset.x==='0'));$('#mini').hidden=false;document.body.classList.add('slowmo');}
document.querySelectorAll('#aim button').forEach(b=>b.onclick=()=>{mini.aim=+b.dataset.x;document.querySelectorAll('#aim button').forEach(x=>x.classList.toggle('on',x===b));});
$('#hit').onclick=()=>headIt();
function headIt(){if(!mini.on||mini.phase)return;const v=mini.s.verdict,diff=Math.abs(ringScale(mini.p)-1),q=diff<.1?'perfect':diff<.25?'good':'ok';
 mini.on=false;$('#mini').hidden=true;let stars=v.win?(q==='perfect'?3:q==='good'?2:1):0;if(game.hints)stars=Math.min(stars,2);
 launch(v.win,mini.aim,{win:v.win,stars,lines:v.win?[`Timing: ${q}`,...v.lines]:v.lines});}
function launch(goal,aim,v){mini.v=v;mini.goal=goal;mini.from=football.position.clone();const gx=def[0].position.x;
 let ax=aim||(Math.random()<.5?-1:1);if(goal)ax=gx>.3?-1:gx<-.3?1:ax;
 mini.to=goal?V(ax*3,1.2,-1.75):V(clamp(ax*1.4,-1.5,1.5),1,.5);
 mini.c=mini.from.clone().lerp(mini.to,.5);mini.c.y+=goal?.9:.4;mini.c.x+=(mini.to.x<mini.from.x?1:-1)*1.4;
 mini.phase='shot';mini.t=0;mini.fx=false;mini.rep=null;}
function startShot(s){mini.s=s;s.hold=true;document.body.classList.add('slowmo');launch(res[cur].threat_score>=68,Math.random()<.5?-1:1,null);}
function goalFx(){const g=$('#goal');g.hidden=false;g.style.animation='none';void g.offsetWidth;g.style.animation='';clearTimeout(goalFx.t);goalFx.t=setTimeout(()=>g.hidden=true,2600);}
function burst(p){const N=200,pos=new Float32Array(N*3),col=new Float32Array(N*3),vel=[],cs=[0xffd447,0xffb300,0xffffff,0xffe27a].map(h=>new THREE.Color(h));
 for(let i=0;i<N;i++){pos.set([p.x,p.y,p.z],i*3);const c=cs[i%4];col.set([c.r,c.g,c.b],i*3);vel.push(V((Math.random()-.5)*9,3+Math.random()*7,Math.random()*7));}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));
 const pts=new THREE.Points(g,new THREE.PointsMaterial({size:.3,vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));world.add(pts);parts={pts,vel,age:0};}
function shotPose(k,dt){const e=k*k*(3-2*k),u=1-e,f=mini.from,c=mini.c,o=mini.to,g=def[0];
 football.position.set(u*u*f.x+2*u*e*c.x+e*e*o.x,u*u*f.y+2*u*e*c.y+e*e*o.y,u*u*f.z+2*u*e*c.z+e*e*o.z);
 const tx=clamp(football.position.x,-3.3,3.3);if(e>.25)g.position.x+=clamp(tx-g.position.x,-2.4*dt,2.4*dt);
 const dive=ease(e,.3,.95);g.rotation.z=-Math.sign(tx||1)*1.3*dive;g.position.y=Math.sin(dive*Math.PI)*.5;
 for(const l of g.userData.limbs){l.arm.rotation.x=-2.7*dive;l.arm.rotation.z=l.s*.5*dive;}
 return e;}
function endShot(){mini.phase='done';mini.t=2.2;document.body.classList.remove('slowmo');if(mini.v)showVerdict(mini.v);}
function miniFrame(dt){
 if(parts){parts.age+=dt;const a=parts.pts.geometry.attributes.position;for(let i=0;i<a.count;i++){parts.vel[i].y-=9.8*dt;a.setXYZ(i,a.getX(i)+parts.vel[i].x*dt,Math.max(0,a.getY(i)+parts.vel[i].y*dt),a.getZ(i)+parts.vel[i].z*dt);}
  a.needsUpdate=true;parts.pts.material.opacity=Math.max(0,1-parts.age/2.4);if(parts.age>2.4){world.remove(parts.pts);parts.pts.geometry.dispose();parts.pts.material.dispose();parts=null;}}
 if(!sim&&(mini.on||mini.phase)){if(mini.phase==='replay'&&mini.rep){camera.position.copy(mini.rep.cam);controls.target.copy(mini.rep.tgt);}
  mini.on=false;mini.phase='';$('#mini').hidden=true;$('#rp').hidden=true;document.body.classList.remove('slowmo');}
 const g=def[0];
 if(mini.on){mini.p+=dt/1.8;$('#ring i').style.transform=`scale(${Math.max(ringScale(mini.p),.3)})`;g.position.x+=(mini.aim*1.1-g.position.x)*Math.min(1,dt*1.5);if(mini.p>1.4)headIt();}
 else if(mini.phase==='shot'){mini.t+=dt;const e=shotPose(Math.min(mini.t/1.7,1),dt);
  if(e>.9&&!mini.fx){mini.fx=true;if(mini.goal){burst(mini.to);sound.cheer();goalFx();mini.shake=1;}}
  if(mini.t>2.2){if(mini.goal&&!renderer.xr.isPresenting&&!xr){mini.rep={t:0,fx:false,cam:camera.position.clone(),tgt:controls.target.clone()};mini.phase='replay';$('#rp').hidden=false;}else endShot();}}
 else if(mini.phase==='replay'){const r=mini.rep;r.t+=dt*.4;shotPose(Math.min(r.t/1.7,1),dt*.4);camera.position.set(mini.to.x*.4,1.5,-6.5);controls.target.copy(football.position);
  if(r.t>1.1&&!r.fx){r.fx=true;burst(mini.to);mini.shake=1;}
  if(r.t>2.7){camera.position.copy(r.cam);controls.target.copy(r.tgt);$('#rp').hidden=true;endShot();}}
 else if(mini.phase==='done'){mini.t+=dt;shotPose(1,dt);if(!mini.v&&mini.t>3.6)reset();}
 if(mini.shake>0){mini.shake=Math.max(0,mini.shake-dt*.8);const a=mini.shake*.07;for(const m of netMeshes)m.position.set((Math.random()-.5)*a,(Math.random()-.5)*a,(Math.random()-.5)*a);}
}

// AI playbook: named routines, ranked by the offline engine
const PLAYS=[
{n:'Near-Post Flick Overload',why:'Four runners crowd the near post; a flick-on finds the back post.',a:[[4.5,8],[7.5,8],[2.5,11],[5.5,11],[0,13],[0,17],[-3,13.5]]},
{n:'Edge-of-Box Volley Trap',why:'Decoys pull the centre-backs in; the ball drops to a free volleyer.',a:[[0,17],[-3,17],[3.5,10],[.5,10],[1,13],[6.5,9],[3.5,4.5]]},
{n:'Back-Post Decoy Screen',why:'A screen blocks the keeper while the real target arrives at the back post.',a:[[-5.5,10],[-3,8],[3.5,10],[.5,10],[1,13],[0,17],[6.5,9]]},
{n:'Short-Corner Overlap',why:'A short pass and overlap open a cut-back lane into the arc.',a:[[28,4],[22,9],[3.5,10],[.5,10],[1,13],[0,17],[-3,17]]}
].map(p=>({...p,r:p.a.map(([x,z])=>z<15&&x<20?[[x*.85,Math.max(z-2.5,2.5)]]:[])}));
function drawPlay(){if(!activePlay)return;const rs=res[cur]?.runs;
 activePlay.r.forEach((w,i)=>{const s=layout[cur][i];if(!w.length){if(rs)rs[i].to={...rs[i].from};return;}
  const pts=[V(s.x,.15,s.z),...w.map(([x,z])=>V(x*side,.15,z))];tube(new THREE.CatmullRomCurve3(pts),0x6ff5c2,.06,marks);if(rs)rs[i].to={x:pts[pts.length-1].x,z:pts[pts.length-1].z};});}
async function genPlay(){if(sim||tween||drag||mode==='coach')return;const btn=$('#genplay');btn.disabled=true;$('#status').textContent='AI is evaluating corner routines…';
 try{const sc=await Promise.all(PLAYS.map(async p=>({p,s:(await post(p.a.map(([x,z])=>V(x*side,0,z)))).threat_score})));
  sc.sort((a,b)=>b.s-a.s);const pick=sc[playIdx++%sc.length];if(!activePlay)prevA=layout.A.map(p=>p.clone());activePlay=pick.p;cur='A';editedB=false;
  layout.A=pick.p.a.map(([x,z])=>V(x*side,0,z));seq++;await refresh();
  toast(`<b>${pick.p.n}</b> · Threat ${pick.s}<br>${pick.p.why}`);
 }catch(e){$('#status').textContent='Could not generate a play. Is main.py running?';}
 btn.disabled=false;}
$('#genplay').onclick=genPlay;

// XR options: phone QR, webcam AR, 360° free-roam, split-screen
function qrMatrix(text){const bytes=[...new TextEncoder().encode(text)],caps=[0,17,32,53,78,106],dcw=[0,19,34,55,80,108],ecw=[0,7,10,15,20,26];
 let v=1;while(v<5&&bytes.length>caps[v])v++;if(bytes.length>caps[v])return null;
 const bits=[],put=(n,l)=>{for(let i=l-1;i>=0;i--)bits.push(n>>i&1);};put(4,4);put(bytes.length,8);bytes.forEach(b=>put(b,8));
 const cap=dcw[v]*8;put(0,Math.min(4,cap-bits.length));while(bits.length%8)bits.push(0);for(let p=0xEC;bits.length<cap;p^=0xEC^0x11)put(p,8);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2));
 const exp=[],log=[];let x=1;for(let i=0;i<255;i++){exp[i]=x;log[x]=i;x<<=1;if(x&256)x^=285;}for(let i=255;i<512;i++)exp[i]=exp[i-255];
 const mul=(a,b)=>a&&b?exp[log[a]+log[b]]:0,ec=ecw[v];let gen=[1];
 for(let i=0;i<ec;i++){const t=[...gen,0];for(let j=0;j<gen.length;j++)t[j+1]^=mul(gen[j],exp[i]);gen=t;}
 const rem=new Array(ec).fill(0);for(const d of data){const f=d^rem.shift();rem.push(0);for(let j=0;j<ec;j++)rem[j]^=mul(gen[j+1],f);}
 const all=[];for(const cw of[...data,...rem])for(let i=7;i>=0;i--)all.push(cw>>i&1);
 const n=17+4*v,m=Array.from({length:n},()=>Array(n).fill(null)),set=(r,c,val)=>{if(r>=0&&c>=0&&r<n&&c<n)m[r][c]=val;};
 const finder=(r,c)=>{for(let i=-1;i<=7;i++)for(let j=-1;j<=7;j++){const d=Math.max(Math.abs(i-3),Math.abs(j-3));set(r+i,c+j,d<=1||d===3?1:0);}};
 finder(0,0);finder(0,n-7);finder(n-7,0);for(let i=8;i<n-8;i++)m[6][i]=m[i][6]=i%2===0?1:0;
 if(v>1){const c=[0,0,18,22,26,30][v];for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)m[c+i][c+j]=Math.max(Math.abs(i),Math.abs(j))!==1?1:0;}
 let r=8;for(let i=0;i<10;i++)r=(r<<1)^((r>>9)*0x537);const fb=((8<<10)|r)^0x5412,bit=i=>fb>>i&1;
 for(let i=0;i<=5;i++)m[i][8]=bit(i);m[7][8]=bit(6);m[8][8]=bit(7);m[8][7]=bit(8);for(let i=9;i<15;i++)m[8][14-i]=bit(i);
 for(let i=0;i<8;i++)m[8][n-1-i]=bit(i);for(let i=8;i<15;i++)m[n-15+i][8]=bit(i);m[n-8][8]=1;
 let bi=0;for(let c=n-1,up=true;c>0;c-=2,up=!up){if(c===6)c--;for(let k=0;k<n;k++){const rr=up?n-1-k:k;for(const cc of[c,c-1])if(m[rr][cc]===null){let b=all[bi++]||0;if((rr+cc)%2===0)b^=1;m[rr][cc]=b;}}}
 return m;}
function drawQR(){const m=qrMatrix($('#qrurl').value),c=$('#qrc'),g=c.getContext('2d'),s=6,q=4;if(!m){c.width=c.height=10;return;}
 c.width=c.height=(m.length+q*2)*s;g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#000';m.forEach((row,r)=>row.forEach((b,x)=>b&&g.fillRect((x+q)*s,(r+q)*s,s,s)));}
$('#qrbtn').onclick=()=>{$('#qrurl').value=location.href;$('#qr').hidden=false;$('#xrmenu').hidden=true;$('#qrwarn').hidden=!/^(localhost|127\.)/.test(location.hostname);drawQR();};
$('#qrurl').oninput=drawQR;$('#qrclose').onclick=()=>$('#qr').hidden=true;$('#xrbtn').onclick=()=>$('#xrmenu').hidden=!$('#xrmenu').hidden;

const camEl=document.createElement('video');camEl.id='cam';camEl.autoplay=camEl.muted=camEl.playsInline=true;camEl.hidden=true;document.body.prepend(camEl);
let gyroAsked=false;
async function initGyro(){if(gyroAsked)return;gyroAsked=true;try{if(window.DeviceOrientationEvent?.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return;
 addEventListener('deviceorientation',e=>{if(e.alpha!=null&&e.beta!=null){gyro.on=true;gyro.e=e;}});}catch(e){}}
const _e=new THREE.Euler(),_q1=new THREE.Quaternion(-Math.sqrt(.5),0,0,Math.sqrt(.5)),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion();
function gyroQ(){const e=gyro.e,d=Math.PI/180;_e.set(e.beta*d,(e.alpha-(gyro.a0??(gyro.a0=e.alpha)))*d,-e.gamma*d,'YXZ');return _q.setFromEuler(_e).multiply(_q1).multiply(_q2.setFromAxisAngle(V(0,0,1),-(screen.orientation?.angle||0)*d));}
async function enterXR(kind){if(sim||tween)return;exitXR(true);xr=kind;view=kind;$('#xrexit').hidden=false;$('#xrmenu').hidden=true;[...att,...def,taker].forEach(p=>p.visible=true);gyro.a0=undefined;gyro.init=false;$('#recenter').hidden=false;await initGyro();
 if(kind==='cam'){try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});camEl.srcObject=stream;camEl.hidden=false;try{camEl.play&&camEl.play().catch(()=>{});}catch(e){}}
  catch(e){toast('Camera unavailable. Allow access (it needs localhost or HTTPS). Showing the virtual tabletop instead.');}
  scene.background=scene.fog=null;stadium.visible=false;controls.enabled=false;world.scale.setScalar(.032);world.position.set(0,-.4,-1.15);
  camera.fov=60;camera.updateProjectionMatrix();camera.position.set(0,0,0);camera.rotation.set(-.45,0,0);toast('Drag to spin the pitch (or move your phone). Press Play kick to watch the routine in AR.',8000);}
 else{controls.enabled=true;controls.enableZoom=controls.enablePan=false;controls.rotateSpeed=-.35;controls.maxPolarAngle=Math.PI;camera.fov=72;camera.updateProjectionMatrix();
  camera.position.set(0,1.75,26);controls.target.set(0,1.5,25.9);controls.update();toast(matchMedia('(pointer:coarse)').matches?'Tilt and turn your phone to look around':'Drag to look · W A S D to walk',6000);}}
function exitXR(quiet){if(!xr&&!quiet)return;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}camEl.hidden=true;camEl.srcObject=null;
 scene.background=sky;scene.fog=fog;world.scale.setScalar(1);world.position.set(0,0,0);world.rotation.set(0,0,0);split=false;xr=null;
 document.body.classList.remove('split');$('#xrexit').hidden=true;$('#recenter').hidden=true;controls.enabled=true;look();setView('orbit');}
$('#walk').onclick=()=>{if(xr==='walk')exitXR();else enterXR('walk');};$('#xrexit').onclick=()=>{if(arSession)arSession.end();else exitXR();};
el.addEventListener('pointermove',e=>{if(xr==='cam'&&!gyro.on&&!drag&&e.buttons)world.rotation.y+=e.movementX*.01;});
function walk(dt){const f=camera.getWorldDirection(V());f.y=0;f.normalize();const r=V(-f.z,0,f.x),
  a=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),b=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);if(!a&&!b)return;
 const d=f.multiplyScalar(a).add(r.multiplyScalar(b)).multiplyScalar(5*dt),p=camera.position;d.set(clamp(p.x+d.x,-36,36)-p.x,0,clamp(p.z+d.z,-3,54)-p.z);camera.position.add(d);controls.target.add(d);}
const stereo=new THREE.StereoCamera();
function renderSplit(){const w=innerWidth,h=innerHeight;camera.updateMatrixWorld();stereo.aspect=.5;stereo.update(camera);renderer.setScissorTest(true);
 renderer.setViewport(0,0,w/2,h);renderer.setScissor(0,0,w/2,h);renderer.render(scene,stereo.cameraL);
 renderer.setViewport(w/2,0,w/2,h);renderer.setScissor(w/2,0,w/2,h);renderer.render(scene,stereo.cameraR);renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);}
function xrFrame(dt,frame){hitScale();arFrame(frame);miniFrame(dt);updateTrail();vrFrame(dt);tacticalImport?.update(dt,clock.elapsedTime);tacticalImport?.syncVisibility();const real=renderer.xr.isPresenting;
 if(!real){if(xr==='walk')walk(dt);if(xr&&gyro.on){const tq=gyroQ();if(gyro.snap||!gyro.init){camera.quaternion.copy(tq);gyro.init=true;gyro.snap=false;}else camera.quaternion.slerp(tq,1-Math.exp(-dt*16));}else if(xr!=='cam')controls.update();}
 if(split&&!real)renderSplit();else renderer.render(scene,camera);}

// ===== Standalone engine: JavaScript port of main.py (used when /analyze is unreachable) =====
const E={HW:34,BHW:20.16,BD:16.5},cl=(v,a,b)=>Math.min(b,Math.max(a,v));
function evalPts(P,D,GK,C){return P.map(([x,z])=>{
 const zone=Math.exp(-((x/8)**2+((z-8)/6.5)**2));let sep=10,clear=3,ang=90,blk=-1,gkf=1;
 if(D.length){let dm=1e9,gm=1e9;D.forEach((d,j)=>{const q=Math.hypot(x-d[0],z-d[1]);dm=Math.min(dm,q);if(GK[j])gm=Math.min(gm,q);});sep=dm;
  const vx=x-C[0],vz=z-C[1],len=Math.max(Math.hypot(vx,vz),1e-6),ux=vx/len,uz=vz/len;let best=Infinity,bj=-1,am=90;
  D.forEach((d,j)=>{const wx=d[0]-C[0],wz=d[1]-C[1],al=ux*wx+uz*wz,pp=Math.abs(ux*wz-uz*wx);
   if(al>1&&al<len-.5){const gap=pp-(GK[j]?2.5:cl(.5+.03*al,.5,1.5));if(gap<best){best=gap;bj=j;}am=Math.min(am,Math.atan2(pp,Math.max(al,1e-6))*180/Math.PI);}});
  clear=Math.min(best,3);ang=Math.min(am,90);blk=clear<=0?bj:-1;if(GK.some(Boolean)&&gm<3)gkf=.5;}
 const op=cl((clear+.5)/2,0,1);
 return{sep,open:clear>0,openness:op,angle:ang,blocker:blk,quality:zone*(.55*cl(sep/4,0,1)+.45*op)*gkf,length:Math.hypot(x-C[0],z-C[1])};});}
function heatGrid(D){const cols=41,rows=17,vals=[];let sw=0,sf=0;
 for(let r=0;r<rows;r++){const z=r*E.BD/(rows-1),row=[];for(let c=0;c<cols;c++){const x=-E.BHW+c*2*E.BHW/(cols-1),n=D.length?Math.min(...D.map(d=>Math.hypot(x-d[0],z-d[1]))):6,f=cl(n/6,0,1),w=Math.exp(-((x/11)**2+((z-8)/7)**2));sw+=w;sf+=f*w;row.push(Math.round(f*1000)/1000);}vals.push(row);}
 return[{x_min:-E.BHW,x_max:E.BHW,z_min:0,z_max:E.BD,cols,rows,values:vals},Math.round(sf/sw*1000)/10];}
function planRuns(P,D,GK,C){const offs=[[0,0]];for(const r of[1.5,3,4.5])for(let k=0;k<24;k++){const a=k*Math.PI/12;offs.push([r*Math.cos(a),r*Math.sin(a)]);}
 const taken=[];return P.map(p=>{const cand=offs.map(o=>[cl(p[0]+o[0],-E.HW+1,E.HW-1),cl(p[1]+o[1],1.5,52)]),ev=evalPts(cand,D,GK,C);let bi=0,bv=-1e9;
  cand.forEach((c,i)=>{let v=ev[i].quality-.01*Math.hypot(c[0]-p[0],c[1]-p[1]);for(const t of taken)if(Math.hypot(c[0]-t[0],c[1]-t[1])<2)v-=1;if(v>bv){bv=v;bi=i;}});taken.push(cand[bi]);return cand[bi];});}
function recommend(lanes,fs,P,cx){const best=lanes.reduce((a,l)=>l.quality>a.quality?l:a,lanes[0]),oc=lanes.filter(l=>l.open).length,sg=Math.sign(cx);
 const inb=P.filter(p=>Math.abs(p[0])<=E.BHW&&p[1]<=E.BD),near=inb.filter(p=>p[0]*sg>3).length,far=inb.filter(p=>p[0]*sg<-3).length,edge=P.filter(p=>p[1]>E.BD&&p[1]<24).length,pros=[],cons=[];
 if(best.open&&best.separation>=2)pros.push(`${best.attacker_id} has an open lane and ${best.separation} m of space.`);else cons.push('The best target is marked tightly or has a blocked delivery lane.');
 (oc>=lanes.length/2?pros:cons).push(`${oc} of ${lanes.length} passing lanes are open.`);(fs>=45?pros:cons).push(`Weighted free space in the box is ${fs}/100.`);
 (far?pros:cons).push(far?'Far-post presence stretches the defence.':'No runner threatens the far post.');(near?pros:cons).push(near?'Near-post runner offers a flick-on.':'No near-post option for a flick-on.');
 (edge?pros:cons).push(edge?'Edge-of-box player covers second balls.':'Nobody covers the edge of the box.');
 return{headline:best.open?`Deliver to ${best.attacker_id}.`:'Move a runner out of the blocked lane or play it short.',target_id:best.attacker_id,pros,cons};}
function scoreLayout(ids,P,D,GK,dids,C,fs){const ev=evalPts(P,D,GK,C),r2=(v,n)=>+v.toFixed(n);
 const lanes=ids.map((id,i)=>({attacker_id:id,open:ev[i].open,openness:r2(ev[i].openness,2),interception_angle_deg:r2(ev[i].angle,1),blocker_id:ev[i].blocker>=0?dids[ev[i].blocker]:null,distance:r2(ev[i].length,1),separation:r2(ev[i].sep,1),quality:r2(ev[i].quality,3)}));
 const T=planRuns(P,D,GK,C),af=evalPts(T,D,GK,C),q=ev.map((e,i)=>Math.max(e.quality,af[i].quality)).sort((a,b)=>b-a),k=Math.min(3,q.length),m3=q.slice(0,k).reduce((a,b)=>a+b,0)/k;
 const threat=100*(.5*q[0]+.2*m3+.2*fs/100+.1*ev.filter(e=>e.open).length/ev.length);
 let r=0;af.forEach((e,i)=>{if(e.quality>af[r].quality)r=i;});
 const s=[C[0],.11,C[1]],en=[T[r][0],2.1,T[r][1]],pts=[s];
 for(const f of[1/3,2/3]){const p=s.map((v,i)=>v+(en[i]-v)*f);p[1]=5.8;p[2]=Math.max(p[2]+1.5,.3);pts.push(p);}pts.push(en);
 return{threat_score:Math.round(cl(threat,0,100)),free_space_score:fs,open_lanes:ev.filter(e=>e.open).length,lanes,
  runs:ids.map((id,i)=>({id,from:{x:r2(P[i][0],2),z:r2(P[i][1],2)},to:{x:r2(T[i][0],2),z:r2(T[i][1],2)}})),
  delivery:{target_id:ids[r],points:pts.map(p=>p.map(v=>r2(v,2))),flight_time:r2(Math.hypot(en[0]-s[0],en[1]-s[1],en[2]-s[2])/22,2)},recommendation:recommend(lanes,fs,P,C[0])};}
function optimise(P,D,GK,C){const cand=[];for(let z=3;z<=16.1;z+=.75)for(let x=-14;x<=14.1;x+=.75)cand.push([x,z]);
 const ev=evalPts(cand,D,GK,C),val=ev.map(e=>e.quality+.1*cl(e.sep/4,0,1)),n=P.length,spots=[];
 if(n>=4){const ed=[];for(let k=0;k<33;k++)ed.push([-8+k*.5,18]);const es=evalPts(ed,D,GK,C);let bi=0;es.forEach((e,i)=>{if(e.sep>es[bi].sep)bi=i;});spots.push(ed[bi]);}
 while(spots.length<n){let bi=0,bv=-Infinity;cand.forEach((c,i)=>{let v=val[i];if(spots.some(s=>Math.hypot(c[0]-s[0],c[1]-s[1])<3.5))v=-1;if(v>bv){bv=v;bi=i;}});spots.push(cand[bi]);}
 const dist=P.map(p=>spots.map(s=>Math.hypot(p[0]-s[0],p[1]-s[1]))),out=P.map(p=>p.slice());
 for(let k=0;k<n;k++){let bi=0,bj=0,bv=Infinity;dist.forEach((row,i)=>row.forEach((d,j)=>{if(d<bv){bv=d;bi=i;bj=j;}}));out[bi]=spots[bj];dist[bi]=dist[bi].map(()=>Infinity);dist.forEach(row=>row[bj]=Infinity);}return out;}
function localAnalyze(body){const atk=body.attackers.filter(p=>(p.role||'').toUpperCase()!=='TAKER'),A=atk.length?atk:body.attackers;
 const ids=A.map(p=>p.id),P=A.map(p=>[p.x,p.z]),D=body.defenders.map(p=>[p.x,p.z]),GK=body.defenders.map(p=>(p.role||'').toUpperCase()==='GK'),dids=body.defenders.map(p=>p.id),C=[body.corner==='right'?34:-34,0];
 const [grid,fs]=heatGrid(D),cur=scoreLayout(ids,P,D,GK,dids,C,fs);let bp=optimise(P,D,GK,C),alt=scoreLayout(ids,bp,D,GK,dids,C,fs);const improved=alt.threat_score>cur.threat_score;if(!improved){bp=P;alt=cur;}
 return{...cur,heatmap:grid,scenario_b:{...alt,improved,threat_delta:alt.threat_score-cur.threat_score,attackers:A.map((p,i)=>({id:p.id,role:p.role||'',x:+bp[i][0].toFixed(2),z:+bp[i][1].toFixed(2)}))}};}

let offline=false;

// ===== Live drag preview: trajectory arc and threat delta =====
const preview=new THREE.Group();world.add(preview);let pvT=0;
const lblC=document.createElement('canvas');lblC.width=256;lblC.height=96;const lblT=new THREE.CanvasTexture(lblC);lblT.colorSpace=THREE.SRGBColorSpace;
const lbl=new THREE.Sprite(new THREE.SpriteMaterial({map:lblT,depthTest:false,transparent:true}));lbl.scale.set(2.4,.9,1);lbl.renderOrder=10;lbl.visible=false;world.add(lbl);
function clearPreview(){clear(preview);lbl.visible=false;}
function updatePreview(){const i=att.indexOf(drag);if(i<0||!res[cur])return;const now=performance.now();if(now-pvT<50)return;pvT=now;
 const P=att.map((p,k)=>k===i?[drag.position.x,drag.position.z]:[layout[cur][k].x,layout[cur][k].z]),D=def.map(p=>[p.position.x,p.position.z]),GK=def.map(p=>p.userData.role==='GK'),C=[34*side,0],[,fs]=heatGrid(D);
 const sc=scoreLayout(att.map(p=>p.userData.id),P,D,GK,def.map(p=>p.userData.id),C,fs).threat_score,dl=sc-res[cur].threat_score,col=dl>=0?'#45ffb0':'#ff4660';
 const s=V(C[0]*.99,.2,.2),e=V(drag.position.x,2.1,drag.position.z),c1=s.clone().lerp(e,1/3),c2=s.clone().lerp(e,2/3);c1.y=c2.y=5.8;c1.z=Math.max(c1.z+1.5,.3);c2.z=Math.max(c2.z+1.5,.3);
 clear(preview);tube(new THREE.CubicBezierCurve3(s,c1,c2,e),dl>=0?0x45ffb0:0xff4660,.05,preview);
 const g=lblC.getContext('2d');g.clearRect(0,0,256,96);g.fillStyle='#08142fe0';g.beginPath();g.roundRect(8,8,240,80,24);g.fill();g.strokeStyle=col;g.lineWidth=5;g.stroke();
 g.fillStyle=col;g.font='bold 48px sans-serif';g.textAlign='center';g.fillText((dl>=0?'+':'−')+Math.abs(dl)+'%',128,63);lblT.needsUpdate=true;
 lbl.position.set(drag.position.x,2.9,drag.position.z);lbl.visible=true;}

// ===== Tactical rank + XP =====
const RANKS=[['Academy Coach',0],['Pro Tactician',300],['Mastermind',700]];
let xp=0;try{xp=+localStorage.getItem('tactixr_xp')||0;}catch(e){}
const rankOf=x=>RANKS.reduce((r,q,i)=>x>=q[1]?i:r,0);
function drawRank(){const r=rankOf(xp),nx=RANKS[r+1],lo=RANKS[r][1];$('#rank b').textContent=RANKS[r][0];$('#rank span').textContent=nx?`${xp} / ${nx[1]} XP`:`${xp} XP · max rank`;$('.xp i').style.width=(nx?(xp-lo)/(nx[1]-lo)*100:100)+'%';}
function addXP(n){const b=rankOf(xp);xp+=n;try{localStorage.setItem('tactixr_xp',xp);}catch(e){}drawRank();return rankOf(xp)>b;}
drawRank();

// ===== Mobile: no page scroll while dragging, gyroscope look =====
el.style.touchAction='none';

// ===== Ghost overlay: translucent silhouettes of the original Scenario A =====
let ghostOn=true,prevA=null;
const ghostMat=new THREE.MeshBasicMaterial({color:0x35e6ff,transparent:true,opacity:.28,depthWrite:false,blending:THREE.AdditiveBlending});
const ghosts=att.map(()=>{const g=new THREE.Group(),part=(geo,x,y,z)=>{const m=new THREE.Mesh(geo,ghostMat);m.position.set(x,y,z);g.add(m);};
 part(new THREE.CapsuleGeometry(.2,.55,4,10),0,1.15,0);part(new THREE.SphereGeometry(.14,14,10),0,1.8,0);part(new THREE.CapsuleGeometry(.08,.7,4,8),-.11,.45,0);part(new THREE.CapsuleGeometry(.08,.7,4,8),.11,.45,0);
 const ring=new THREE.Mesh(new THREE.RingGeometry(.5,.62,32),ghostMat);ring.rotation.x=-Math.PI/2;ring.position.y=.03;g.add(ring);g.visible=false;world.add(g);return g;});
function updateGhosts(){const src=mode==='coach'||!ghostOn?null:activePlay?prevA:(cur==='B'?layout.A:null);
 ghosts.forEach((g,i)=>{const p=src&&src[i];g.visible=!!p;if(p){g.position.set(p.x,0,p.z);g.rotation.y=Math.PI;}});$('#ghost').classList.toggle('on',ghostOn);}
$('#ghost').onclick=()=>{ghostOn=!ghostOn;$('#ghost').setAttribute('aria-pressed',ghostOn);updateGhosts();};

// ===== Start AR: WebXR immersive-ar (hit-test reticle + DOM overlay), else rear-camera passthrough =====
let arSession=null,hitSrc=null,placed=true;
const reticle=new THREE.Mesh(new THREE.RingGeometry(.12,.16,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x35e6ff,side:THREE.DoubleSide,transparent:true,opacity:.95}));
reticle.matrixAutoUpdate=false;reticle.visible=false;scene.add(reticle);
function arFrame(frame){if(!frame||!hitSrc||placed){reticle.visible=false;return;}
 const hits=frame.getHitTestResults(hitSrc);
 if(hits.length){const pose=hits[0].getPose(renderer.xr.getReferenceSpace());if(pose){reticle.visible=true;reticle.matrix.fromArray(pose.transform.matrix);return;}}
 reticle.visible=false;}
function placeAR(){if(placed||!reticle.visible)return;const hp=V().setFromMatrixPosition(reticle.matrix),cp=V();camera.getWorldPosition(cp);
 const th=Math.atan2(cp.x-hp.x,cp.z-hp.z),s=world.scale.x;world.rotation.y=th;world.position.set(hp.x-Math.sin(th)*12*s,hp.y,hp.z-Math.cos(th)*12*s);
 world.visible=true;placed=true;reticle.visible=false;$('#replace').hidden=false;toast('Stadium placed. Drag players and use the buttons.',3500);}
document.body.addEventListener('beforexrselect',e=>{if(e.target&&e.target.closest&&e.target.closest('button,aside,#bar,#game,#banner,#mini,#qr,#toast,#xrmenu,input'))e.preventDefault();});
async function startWebXRAR(){exitXR(true);
 const s=await navigator.xr.requestSession('immersive-ar',{optionalFeatures:['hit-test','dom-overlay'],domOverlay:{root:document.body}});
 renderer.xr.setReferenceSpaceType('local');await renderer.xr.setSession(s);arSession=s;
 document.body.classList.add('ar');$('#xrexit').hidden=false;s.addEventListener('select',placeAR);
 placed=true;hitSrc=null;
 try{const vs=await s.requestReferenceSpace('viewer');hitSrc=await s.requestHitTestSource({space:vs});placed=false;world.visible=false;toast('Move your phone slowly, then tap a surface to place the stadium.',6000);}
 catch(e){toast('Surface detection unavailable: stadium placed in front of you.',4000);}}
async function startAR(){if(sim||tween||arSession||xr==='cam')return;$('#xrmenu').hidden=true;
 let ok=false;try{ok=!!(navigator.xr&&await navigator.xr.isSessionSupported('immersive-ar'));}catch(e){}
 if(ok){try{await startWebXRAR();return;}catch(e){arSession=null;toast('Native AR unavailable: using camera AR.',3500);}}
 await enterXR('cam');}
renderer.xr.addEventListener('sessionend',()=>{document.body.classList.remove('ar');world.visible=true;world.rotation.set(0,0,0);reticle.visible=false;hitSrc=null;arSession=null;placed=true;$('#xrexit').hidden=true;$('#replace').hidden=true;});
$('#startar').onclick=startAR;
$('#replace').onclick=()=>{placed=false;world.visible=false;$('#replace').hidden=true;toast('Aim at a surface and tap to place.',3000);};

// ===== Touch hitboxes, recenter =====
const hitBoxes=att.map(p=>{const hb=new THREE.Mesh(new THREE.SphereGeometry(1.1,8,6),new THREE.MeshBasicMaterial({visible:false}));hb.position.y=.9;hb.userData.player=p;hb.userData.hit=true;p.add(hb);return hb;});
let lastHS=0;
function hitScale(){const s=world.scale.x;if(s===lastHS)return;lastHS=s;const k=clamp(.06/s,1.1,2.2)/1.1;hitBoxes.forEach(hb=>hb.scale.setScalar(k));}
function recenterVR(){const f=V();camera.getWorldDirection(f);f.y=0;if(f.lengthSq()<1e-6)return;f.normalize();const th=Math.atan2(-f.x,-f.z),p=V();camera.getWorldPosition(p);
 world.rotation.y=th;world.position.set(p.x-Math.sin(th)*22,0,p.z-Math.cos(th)*22);}
function recenter(){if(renderer.xr.isPresenting&&!isAR()){recenterVR();return;}
 if(xr&&gyro.on&&gyro.e){gyro.a0=undefined;gyro.snap=true;}
 else if(xr==='walk'){camera.position.set(0,1.75,26);controls.target.set(0,1.5,25.9);controls.update();}
 else if(xr==='cam'){camera.rotation.set(-.45,0,0);world.rotation.y=0;}
 toast('View recentred.',1500);}
$('#recenter').onclick=recenter;

// ===== Ball trail, VR spatial panel and controller lasers =====
const TN=48,tp=new Float32Array(TN*12),tc=new Float32Array(TN*12),trailPts=[],tg=new THREE.BufferGeometry();
tg.setAttribute('position',new THREE.BufferAttribute(tp,3));tg.setAttribute('color',new THREE.BufferAttribute(tc,3));
{const ix=[];for(let i=0;i<TN-1;i++)for(let s=0;s<2;s++){const a=i*4+s*2;ix.push(a,a+1,a+4,a+1,a+5,a+4);}tg.setIndex(ix);}
const trail=new THREE.Mesh(tg,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));trail.frustumCulled=false;world.add(trail);
function updateTrail(){const p=football.position;if(!trailPts.length||p.distanceTo(trailPts[0])>.003)trailPts.unshift(p.clone());else trailPts.pop();if(trailPts.length>TN)trailPts.pop();
 const n=trailPts.length,up=V(0,1,0);
 for(let i=0;i<TN;i++){const q=trailPts[Math.min(i,n-1)]||p,nx=trailPts[Math.min(i+1,n-1)]||q,t=q.clone().sub(nx);if(t.lengthSq()<1e-8)t.set(1,0,0);t.normalize();
  const sd=t.clone().cross(up);if(sd.lengthSq()<1e-6)sd.set(1,0,0);sd.normalize();const w=.16*(1-i/TN*.75),f=i<n&&n>1?Math.pow(1-i/TN,1.3):0,o=i*12;
  [q.clone().addScaledVector(sd,w),q.clone().addScaledVector(sd,-w),q.clone().addScaledVector(up,w),q.clone().addScaledVector(up,-w)].forEach((v,k)=>{tp.set([v.x,v.y,v.z],o+k*3);tc.set([f,.78*f,.25*f],o+k*3);});}
 tg.attributes.position.needsUpdate=tg.attributes.color.needsUpdate=true;}

let vrMsg='',lastV=null,hover=-1,vrT=0;
const PW=768,PH=384,pc=document.createElement('canvas');pc.width=PW;pc.height=PH;const pctx=pc.getContext('2d'),ptex=new THREE.CanvasTexture(pc);ptex.colorSpace=THREE.SRGBColorSpace;
const panel=new THREE.Mesh(new THREE.PlaneGeometry(1,.5),new THREE.MeshBasicMaterial({map:ptex,transparent:true,toneMapped:false}));panel.position.set(-.75,1.25,-1.1);panel.rotation.y=.5;panel.visible=false;scene.add(panel);
const nextLv=()=>lastV?.win&&game.level<2;
const BT=[{x:24,y:210,w:230,h:70,l:()=>'Play Kick',f:()=>play()},
 {x:269,y:210,w:230,h:70,l:()=>mode==='coach'?(nextLv()?'Next Level →':'Retry'):'Scenario '+(cur==='A'?'B':'A'),f:()=>mode==='coach'?loadLevel(nextLv()?game.level+1:game.level):$(`[data-s=${cur==='A'?'B':'A'}]`).click()},
 {x:24,y:295,w:350,h:70,l:()=>mode==='coach'?'✕ Exit Coach':'Coach Challenge',f:()=>mode==='coach'?exitCoach():setMode('coach')},
 {x:514,y:210,w:230,h:70,l:()=>'Recenter',f:()=>recenter()},{x:394,y:295,w:350,h:70,l:()=>'Hologram: '+(holo?'on':'off'),f:()=>$('#holo').click()}];
function drawVR(){const r=res[cur]||{},g=pctx;g.clearRect(0,0,PW,PH);g.fillStyle='#08142fe6';g.beginPath();g.roundRect(0,0,PW,PH,28);g.fill();g.strokeStyle='#35e6ff';g.lineWidth=4;g.stroke();
 g.fillStyle='#fff';g.font='bold 30px sans-serif';g.fillText('TactiXR · '+(mode==='coach'?LV[game.level].name.split(':')[0]+(game.active?' · '+game.left.toFixed(0)+'s':''):'Scenario '+cur),24,50);
 g.font='bold 64px sans-serif';g.fillStyle='#6ff5c2';g.fillText(r.threat_score??'–',24,130);g.fillText((r.free_space_score??'–')+'%',270,130);g.fillText(r.open_lanes??'–',540,130);
 g.font='22px sans-serif';g.fillStyle='#9fc4ff';g.fillText('Threat',24,160);g.fillText('Free space',270,160);g.fillText('Open lanes',540,160);
 g.fillStyle='#ffd447';g.fillText(vrMsg||'Point a laser: grab players or press a button',24,195);
 BT.forEach((b,i)=>{g.fillStyle=i===hover?'#19d3ff':'#14254d';g.beginPath();g.roundRect(b.x,b.y,b.w,b.h,16);g.fill();g.fillStyle=i===hover?'#031025':'#fff';g.font='bold 28px sans-serif';g.textAlign='center';g.fillText(b.l(),b.x+b.w/2,b.y+45);g.textAlign='left';});ptex.needsUpdate=true;}
const rc=new THREE.Raycaster(),tm=new THREE.Matrix4(),grabbed=[null,null],gplane=new THREE.Plane(V(0,1,0),0);
const aimC=c=>{tm.identity().extractRotation(c.matrixWorld);rc.ray.origin.setFromMatrixPosition(c.matrixWorld);rc.ray.direction.set(0,0,-1).applyMatrix4(tm);};
const btnAt=ph=>{const px=ph.uv.x*PW,py=(1-ph.uv.y)*PH;return BT.findIndex(b=>px>b.x&&px<b.x+b.w&&py>b.y&&py<b.y+b.h);};
for(const i of[0,1]){const c=renderer.xr.getController(i);scene.add(c);
 c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(),V(0,0,-4)]),new THREE.LineBasicMaterial({color:0x35e6ff})));
 c.addEventListener('selectstart',()=>{if(tacticalImport?.active||isAR())return;aimC(c);const ph=rc.intersectObject(panel)[0];if(ph){const k=btnAt(ph);if(k>=0)BT[k].f();return;}
  if(sim||tween||(mode==='coach'&&!game.active))return;const hit=rc.intersectObjects([...att,...def],true)[0];if(hit?.object.userData.player)grabbed[i]=hit.object.userData.player;});
 c.addEventListener('selectend',()=>{if(grabbed[i]){drag=grabbed[i];grabbed[i]=null;drop();}});}
function vrFrame(dt){const on=!tacticalImport?.active&&renderer.xr.isPresenting&&!isAR();panel.visible=on;if(!on)return;let hv=-1;
 [0,1].forEach(i=>{aimC(renderer.xr.getController(i));const ph=rc.intersectObject(panel)[0];if(ph){const k=btnAt(ph);if(k>=0)hv=k;}
  const p=grabbed[i],pt=V();if(p&&rc.ray.intersectPlane(gplane,pt)){world.worldToLocal(pt);p.position.set(clamp(pt.x,-33,33),0,clamp(pt.z,.5,29));}});
 vrT+=dt;if(hv!==hover||vrT>.3){hover=hv;vrT=0;drawVR();}}

addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
tacticalImport=createTacticalImport({THREE,world,renderer,animatePlayer:animate,ballTexture:football.material.map,
 createPlayer:(p,team,i)=>{const g=footballer(p.id,i+1,p.role==='GK'?'#e9b800':team==='defense'?'#c4213a':'#1557d6',team==='defense'?'#ffffff':'#35e6ff',team==='defense'?'#f2f2f2':'#0a1b4d',skins[i%skins.length]);g.removeFromParent();return g;},
 originalObjects:()=>[...att,...def,taker,football,heat,marks,arcs,...ghosts,preview,lbl,trail],sharedTextures:[blob,glow,football.material.map],
 canImport:()=>!sim&&!tween&&!drag&&!renderer.xr.isPresenting&&(tacticalImport?.active||(mode==='sandbox'&&!$('#play').disabled&&!$('#genplay').disabled&&!!res.A&&!!res.B)),
 onEnter:()=>{if(mode==='coach')exitCoach();reset();seq++;clearPreview();panel.visible=false;},
 onExit:()=>{seq++;if(xr)exitXR();setView('orbit');show();}
});
tacticalImport.setCameraProvider(()=>camera);
setView('orbit');reset();radar();refresh();
