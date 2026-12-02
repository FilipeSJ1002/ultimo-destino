{
const $=id=>document.getElementById(id);
const ren=new THREE.WebGLRenderer({canvas:$('c'),antialias:true,powerPreference:'high-performance'});
ren.setPixelRatio(Math.min(devicePixelRatio,1.75));ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;
const cam=new THREE.PerspectiveCamera(64,1,0.3,1500);
const fxc=$('fx'),fxg=fxc.getContext('2d');
function resize(){ren.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();fxc.width=innerWidth;fxc.height=innerHeight;}
addEventListener('resize',resize);resize();
const keys={};
addEventListener('keydown',e=>{keys[e.code]=true;if(/Arrow|Space/.test(e.code)&&state!=='menu')e.preventDefault();if(e.code==='KeyR')restartPhase();if(e.code==='KeyG'){graphViz.visible=!graphViz.visible;}});
addEventListener('keyup',e=>{keys[e.code]=false;});
const k=c=>!!keys[c];
let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;const pick=a=>a[Math.floor(rnd()*a.length)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

/* ---------- geometry + merging ---------- */
const GC=new Map();const cache=(k,f)=>GC.get(k)||GC.set(k,f()).get(k);
const BX=(w,h,d)=>cache('b'+w+','+h+','+d,()=>new THREE.BoxGeometry(w,h,d));
const CY=(a,b,h,s=10)=>cache('c'+a+','+b+','+h+','+s,()=>new THREE.CylinderGeometry(a,b,h,s));
const CO=(r,h,s=8)=>cache('o'+r+','+h+','+s,()=>new THREE.ConeGeometry(r,h,s));
const IC=r=>cache('i'+r,()=>new THREE.IcosahedronGeometry(r,0));
const MV=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
const winTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,128,128);
  for(let r=0;r<4;r++)for(let q=0;q<4;q++){const x=q*32+6,y=r*32+7,lit=rnd()<0.22;g.fillStyle='#d9d4cc';g.fillRect(x-2,y-2,24,23);g.fillStyle=lit?'#ffe39a':'#2d3a58';g.fillRect(x,y,20,19);if(!lit){g.fillStyle='#53698f';g.fillRect(x,y,20,6);}g.fillStyle='#d9d4cc';g.fillRect(x+9,y,2,19);}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;})();
const MW=new THREE.MeshLambertMaterial({vertexColors:true,map:winTex});
const MCL=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
const noShadow=new Set([MCL]);
const _o=new THREE.Object3D();
function xf(geo,col,x,y,z,ry=0,rx=0,rz=0,s){_o.position.set(x,y,z);_o.rotation.set(rx,ry,rz);if(s)_o.scale.set(s[0],s[1],s[2]);else _o.scale.set(1,1,1);_o.updateMatrix();
  const g=geo.index?geo.toNonIndexed():geo.clone();g.applyMatrix4(_o.matrix);const c=new THREE.Color(col),n=g.attributes.position.count,a=new Float32Array(n*3);
  for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;}
function merge(gs){let n=0;for(const g of gs)n+=g.attributes.position.count;const out=new THREE.BufferGeometry();
  for(const[name,sz]of[['position',3],['normal',3],['color',3],['uv',2]]){const arr=new Float32Array(n*sz);let o=0;for(const g of gs){const at=g.attributes[name];if(at)arr.set(at.array,o);o+=g.attributes.position.count*sz;}out.setAttribute(name,new THREE.BufferAttribute(arr,sz));}
  out.computeBoundingSphere();return out;}
const BK=new Map();
function put(mat,geo,col,x,y,z,ry,rx,rz,s){const g=xf(geo,col,x,y,z,ry,rx,rz,s);if(!BK.has(mat))BK.set(mat,[]);BK.get(mat).push(g);}
const V=(geo,col,x,y,z,ry,rx,rz,s)=>put(MV,geo,col,x,y,z,ry,rx,rz,s);
function putR(mat,geo,col,bx,by,bz,ry,lx,ly,lz){V;put(mat,geo,col,bx+lx*Math.cos(ry)+lz*Math.sin(ry),by+ly,bz-lx*Math.sin(ry)+lz*Math.cos(ry),ry);}
function flush(sc){for(const[mat,gs]of BK){const m=new THREE.Mesh(merge(gs),mat);m.castShadow=!noShadow.has(mat);m.receiveShadow=true;sc.add(m);}BK.clear();}
function model(parts){return new THREE.Mesh(merge(parts.map(p=>xf(...p))),MV);}
function winBox(w,h,d){const g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv;for(let f=0;f<6;f++)for(let v=0;v<4;v++){const i=f*4+v;let u=uv.getX(i),t=uv.getY(i);
  if(f===2||f===3){u=0.005;t=0.995;}else{u*=(f<2?d:w)/16;t*=h/16;}uv.setXY(i,u,t);}return g;}
const lighter=(c,a=0.35)=>new THREE.Color(c).lerp(new THREE.Color(0xffffff),a).getHex();
const darker=(c,a=0.3)=>new THREE.Color(c).lerp(new THREE.Color(0x000000),a).getHex();
function skyTex(top,bot){const c=document.createElement('canvas');c.width=4;c.height=256;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,top);gr.addColorStop(0.75,bot);gr.addColorStop(1,bot);g.fillStyle=gr;g.fillRect(0,0,4,256);return new THREE.CanvasTexture(c);}
function setupScene(top,hor,near,far){const sc=new THREE.Scene();sc.background=skyTex(top,hor);sc.fog=new THREE.Fog(hor,near,far);
  sc.add(new THREE.HemisphereLight(0xfff4e0,0x6a4a6a,0.74));const d=new THREE.DirectionalLight(0xffe2b8,0.92);d.castShadow=true;d.shadow.mapSize.set(2048,2048);d.shadow.bias=-0.0006;
  const s=d.shadow.camera;s.left=s.bottom=-95;s.right=s.top=95;s.far=420;sc.add(d,d.target);sc.userData.sun=d;return sc;}
function sun(sc,x,z){const d=sc.userData.sun;d.position.set(x+90,170,z-60);d.target.position.set(x,0,z);}
function textTex(t,bg,fg,sub){const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,512,128);g.strokeStyle=fg;g.lineWidth=6;g.strokeRect(8,8,496,112);
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font=(sub?'46px':'54px')+' Bungee, sans-serif';g.fillText(t,256,sub?52:68);if(sub){g.font='800 24px Rubik, sans-serif';g.fillText(sub,256,96);}return new THREE.CanvasTexture(c);}
function sign(sc,t,w,h,x,y,z,ry,sub){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:textTex(t,'#2a1838','#ffb320',sub),fog:true}));m.position.set(x,y,z);m.rotation.y=ry;sc.add(m);return m;}

/* ---------- models ---------- */
const GLASS=0x8fc6e8;
function coffinGeo(len,h,g=0){const s=new THREE.Shape(),a=0.6+g,b=0.85+g,hl=len/2+g;s.moveTo(-a*0.8,-hl);s.lineTo(a*0.8,-hl);s.lineTo(b,hl*0.45);s.lineTo(a,hl);s.lineTo(-a,hl);s.lineTo(-b,hl*0.45);s.closePath();
  const e=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false});e.rotateX(-Math.PI/2);return e;}
function coffinParts(len){const p=[[coffinGeo(len,0.75),0x7a3b1d,0,-0.4,0],[coffinGeo(len,0.08,0.08),0xd9b15a,0,0.33,0],[coffinGeo(len,0.2,0.05),0x5c2a12,0,0.38,0],
  [BX(0.16,0.06,1.5),0xd9b15a,0,0.6,-len*0.18],[BX(0.8,0.06,0.16),0xd9b15a,0,0.6,-len*0.28]];
  for(const s of[-1,1])for(const z of[-0.28,0.05,0.3])p.push([BX(0.14,0.14,0.8),0xd9b15a,s*0.86,0,z*len]);
  [0xffb320,0xfff7ea,0xff4d5e,0xffb320,0xfff7ea].forEach((c,i)=>p.push([IC(0.2),c,-0.4+i*0.2,0.66,len*0.22+(i%2)*0.2]));return p;}
function hearseModel(tc=0xffb320){const g=new THREE.Group();g.rotation.order='YXZ';
  const B=0x15121b,C=0xd6d6e0,p=[[BX(4.3,1.0,9.6),B,0,1.0,0],[BX(4.0,1.5,6.4),0x1d1826,0,2.25,-1.3],[BX(4.2,0.45,2.7),B,0,1.7,3.45],[BX(3.75,1.25,0.15),GLASS,0,2.25,1.95,0,-0.45],
    [BX(4.06,0.8,1.5),GLASS,0,2.4,0.95],[BX(4.06,0.8,3.4),0x6a2c70,0,2.4,-2.2],[BX(4.06,0.8,0.14),0x6a2c70,0,2.4,-4.48],[BX(4.36,0.12,9.7),C,0,1.5,0],
    [BX(4.12,0.14,1.1),C,0,2.6,-3.6,0,0,0],[BX(3,0.7,0.12),C,0,1.25,4.82],[BX(4.5,0.35,0.45),C,0,0.62,4.85],[BX(4.5,0.35,0.45),C,0,0.62,-4.85],
    [BX(0.75,0.35,0.1),0xfff3b0,-1.55,1.3,4.84],[BX(0.75,0.35,0.1),0xfff3b0,1.55,1.3,4.84],[BX(0.7,0.4,0.1),0xff3344,-1.6,1.3,-4.82],[BX(0.7,0.4,0.1),0xff3344,1.6,1.3,-4.82],
    [BX(0.5,0.3,0.4),B,-2.25,2.35,1.7],[BX(0.5,0.3,0.4),B,2.25,2.35,1.7],[BX(0.15,0.15,6.4),C,-1.6,3.05,-1.3],[BX(0.15,0.15,6.4),C,1.6,3.05,-1.3],
    [BX(4.1,0.1,0.32),tc,0,3.92,-2.6],[BX(4.1,0.1,0.32),tc,0,3.92,0.0],[new THREE.TorusGeometry(0.5,0.16,6,12),tc,0,1.35,4.98],[BX(4.38,0.3,3),tc,0,1.0,-3.2],[CY(0.05,0.05,2.4,4),0x333333,-1.7,4.2,-4],[BX(0.05,0.7,1.1),tc,-1.7,5,-3.5],[new THREE.TorusGeometry(0.5,0.08,4,12),0xfff7ea,0,1.35,5.02]];
  g.add(model(p));g.children[0].castShadow=true;
  const cf=model(coffinParts(5));cf.position.set(0,3.6,-1.3);cf.castShadow=true;g.add(cf);g.userData.coffin=cf;
  const wheels=[];for(const[x,z]of[[-2.05,3.05],[2.05,3.05],[-2.05,-3.05],[2.05,-3.05]]){const piv=new THREE.Group();piv.position.set(x,0.95,z);const w=model([[CY(0.95,0.95,0.7,12),0x121214,0,0,0,0,0,Math.PI/2],[CY(0.5,0.5,0.74,8),0xc9c9d4,0,0,0,0,0,Math.PI/2]]);w.castShadow=true;piv.add(w);g.add(piv);wheels.push({piv,w,front:z>0});}
  g.userData.wheels=wheels;
  const fl=[];for(const x of[-1.2,1.2]){const f=new THREE.Mesh(CO(0.35,1.8,6),new THREE.MeshBasicMaterial({color:0xff8a1f}));f.rotation.x=-Math.PI/2;f.position.set(x,0.75,-5.8);f.visible=false;g.add(f);fl.push(f);}
  g.userData.flames=fl;return g;}
const carCache=new Map();
function carMesh(type,col){const key=type+col;if(!carCache.has(key)){let p;const wh=(x,z,r=0.65)=>[[CY(r,r,0.5,10),0x1a1a1a,x,r,z,0,0,Math.PI/2],[CY(r*0.55,r*0.55,0.54,8),0xbfc3cc,x,r,z,0,0,Math.PI/2]];
  if(type==='bus'){p=[[BX(4.2,3.2,15),col,0,2.25,0],[BX(4.26,1.1,13.2),GLASS,0,2.8,-0.4],[BX(3.8,1.3,0.12),GLASS,0,2.7,7.52],[BX(4.26,0.3,15.05),0xfff7ea,0,1.4,0],[BX(2.6,0.5,0.12),0x111111,0,3.55,7.53],
      [BX(0.7,0.35,0.1),0xfff6c8,-1.5,1.1,7.52],[BX(0.7,0.35,0.1),0xfff6c8,1.5,1.1,7.52],[BX(0.6,0.5,0.1),0xff3040,-1.6,1.3,-7.52],[BX(0.6,0.5,0.1),0xff3040,1.6,1.3,-7.52],...wh(-2,5,0.75),...wh(2,5,0.75),...wh(-2,-4.5,0.75),...wh(2,-4.5,0.75)];}
  else if(type==='van'){p=[[BX(3.8,2.5,6.8),col,0,1.95,0],[BX(3.4,1.0,0.12),GLASS,0,2.6,3.42],[BX(3.86,0.8,2),GLASS,0,2.6,2.1],[BX(3.9,0.4,6.9),darker(col),0,0.75,0],
      [BX(0.6,0.35,0.1),0xfff6c8,-1.3,1.2,3.42],[BX(0.6,0.35,0.1),0xfff6c8,1.3,1.2,3.42],[BX(0.6,0.45,0.1),0xff3040,-1.4,1.3,-3.42],[BX(0.6,0.45,0.1),0xff3040,1.4,1.3,-3.42],...wh(-1.8,2.3),...wh(1.8,2.3),...wh(-1.8,-2.3),...wh(1.8,-2.3)];}
  else{p=[[BX(3.6,1.0,6.4),col,0,1.0,0],[BX(3.2,0.9,3.3),col,0,1.95,-0.4],[BX(3.26,0.55,3.38),GLASS,0,2.0,-0.4],[BX(3.7,0.35,0.3),0x2a2a30,0,0.65,3.25],[BX(3.7,0.35,0.3),0x2a2a30,0,0.65,-3.25],
      [BX(0.7,0.3,0.1),0xfff6c8,-1.1,1.15,3.21],[BX(0.7,0.3,0.1),0xfff6c8,1.1,1.15,3.21],[BX(0.7,0.3,0.1),0xff3040,-1.1,1.15,-3.21],[BX(0.7,0.3,0.1),0xff3040,1.1,1.15,-3.21],...wh(-1.7,2.1),...wh(1.7,2.1),...wh(-1.7,-2.1),...wh(1.7,-2.1)];
    if(type==='taxi')p.push([BX(1.2,0.42,0.6),0xfff3b0,0,2.62,-0.4],[BX(3.62,0.2,6.42),0x111111,0,1.25,0]);}
  carCache.set(key,merge(p.map(q=>xf(...q))));}
  const m=new THREE.Mesh(carCache.get(key),MV);m.castShadow=true;return m;}
function person(o){const g=new THREE.Group(),suit=o.suit||0x1c1c24;
  const leg=x=>{const l=model([[BX(0.4,1.0,0.44),suit,0,-0.5,0],[BX(0.44,0.22,0.62),0x0d0d10,0,-1.0,0.08]]);l.position.set(x,1.05,0);g.add(l);return l;};
  const arm=x=>{const a=model([[BX(0.3,1.0,0.32),suit,0,-0.45,0],[BX(0.3,0.26,0.3),o.skin||0xf1c7a0,0,-1.02,0]]);a.position.set(x,2.05,0);g.add(a);return a;};
  const p=[[BX(1.05,1.1,0.62),suit,0,1.6,0],[BX(1.12,0.3,0.68),darker(suit,0.2),0,1.1,0],[BX(0.72,0.72,0.72),o.skin||0xf1c7a0,0,2.52,0]];
  if(o.dress)p.push([CY(0.5,0.75,1.1,8),suit,0,0.6,0]);
  if(o.tie){p.push([BX(0.34,0.6,0.05),0xffffff,0,1.84,0.32],[BX(0.14,0.55,0.06),o.tie,0,1.76,0.34]);}
  if(o.robe)p.push([BX(1.1,1.6,0.66),0xfff7ea,0,1.0,0],[BX(0.3,0.12,0.06),0xffffff,0,2.12,0.33]);
  p.push([BX(0.76,0.24,0.76),o.hair||0x2b1a10,0,2.92,-0.02]);
  if(o.glasses)p.push([BX(0.66,0.16,0.06),0x0b0b0b,0,2.62,0.37]);
  if(o.hat)p.push([CY(0.34,0.38,0.38,10),0x111111,0,3.2,0],[CY(0.56,0.56,0.06,12),0x111111,0,3.02,0]);
  if(o.veil)p.push([CY(0.6,0.62,0.06,12),0x111111,0,3.05,0],[BX(0.7,0.4,0.04),0x333344,0,2.65,0.39]);
  if(o.umbrella)p.push([CY(0.04,0.04,2.2,4),0x333333,0.55,2.6,0.25],[CO(1.5,0.7,8),0x15121b,0.55,3.95,0.25]);
  g.add(model(p));g.children.forEach(c=>c.castShadow=true);
  return{g,legL:o.dress?null:leg(-0.22),legR:o.dress?null:leg(0.22),armL:arm(-0.68),armR:arm(0.68)};}

/* ======================= PHASE 1: CITY ======================= */
const P=100,W=26,N=7,SZ=N*P,A=8,SW=5;
const city=setupScene('#5fb6f0','#ffd9b0',160,560);
const BCOL=[0xe8746a,0xf2c14e,0x6cc3b0,0x8e7dd6,0xf3e9d8,0x5aa0e0,0xd96aa7,0xa7d36b,0xf49d6e,0x9ad1e6,0xc9b8f0,0xe9a6a6];
const SHOP=[0x3d2f4f,0x5b3b2e,0x2f4b4b,0x6b2d3c,0x334466,0x48364f];
const AWN=[0xe63946,0x2a9d8f,0xffb703,0x8338ec,0xfb8500,0x06d6a0,0xff6b9a];
const ASPH=0x34313d,SIDE=0xcac1b5,LINE=0xf4efe4,YEL=0xf2c14e;
const solids=[],CG=new Map();
const cgk=(x,z)=>Math.floor(x/20)+','+Math.floor(z/20);
function addCircle(x,z,r,h=99){const c={x,z,r,h},k2=cgk(x,z);if(!CG.has(k2))CG.set(k2,[]);CG.get(k2).push(c);}
function nearCircles(x,z){const out=[],gx=Math.floor(x/20),gz=Math.floor(z/20);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=CG.get((gx+a)+','+(gz+b));if(l)for(const c of l)out.push(c);}return out;}
V(BX(SZ+900,1,SZ+900),ASPH,SZ/2,-0.5,SZ/2);

function building(x0,x1,z0,z1,simple){const w=x1-x0,d=z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2,fl=3+Math.floor(rnd()**1.5*14),h=fl*4+4,col=pick(BCOL);
  put(MW,winBox(w-0.5,h-4,d-0.5),col,cx,4+(h-4)/2,cz);
  V(BX(w-0.3,0.5,d-0.3),lighter(col),cx,4.25,cz);
  V(BX(w+0.3,0.7,d+0.3),lighter(col,0.45),cx,h+0.35,cz);V(BX(w-1.4,0.2,d-1.4),0x8d8996,cx,h+0.62,cz);
  if(simple)return;
  V(BX(w-0.6,4,d-0.6),pick(SHOP),cx,2,cz);V(BX(w-0.5,2.3,d-0.5),0x223044,cx,1.55,cz);
  const aw=pick(AWN);V(BX(w+1.4,0.22,d+1.4),aw,cx,3.55,cz);V(BX(w+1.5,0.5,d+1.5),lighter(aw,0.2),cx,3.3,cz,0,0,0,[1,1,1]);
  if(fl>9&&rnd()<0.6){const w2=w*0.62,d2=d*0.62,h2=4*(2+Math.floor(rnd()*5)),c2=rnd()<0.5?col:pick(BCOL);put(MW,winBox(w2,h2,d2),c2,cx,h+0.7+h2/2,cz);V(BX(w2+0.3,0.6,d2+0.3),lighter(c2,0.45),cx,h+0.7+h2+0.3,cz);
    if(rnd()<0.6){V(CY(0.1,0.14,9,4),0x777788,cx,h+h2+5.5,cz);V(BX(0.4,0.4,0.4),0xff3b3b,cx,h+h2+10,cz);}return;}
  for(let i=0,n=1+Math.floor(rnd()*3);i<n;i++){const ax=cx+(rnd()-0.5)*(w-5),az=cz+(rnd()-0.5)*(d-5);V(BX(2.2,1.3,1.8),0xb8bcc6,ax,h+1.3,az);V(BX(1.4,0.1,1.4),0x6a6e78,ax,h+2,az);}
  if(rnd()<0.35){const tx=cx+(rnd()-0.5)*(w-6),tz=cz+(rnd()-0.5)*(d-6);V(CY(1.3,1.3,2.4,10),0x8b5a3c,tx,h+3.4,tz);V(CO(1.45,1,10),0x6b4430,tx,h+5.1,tz);for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]])V(BX(0.2,1.6,0.2),0x444444,tx+a*0.8,h+1.4,tz+b*0.8);}}
function buildings(x0,x1,z0,z1,solid=true,simple=false,cell=22){if(solid)solids.push({x0,x1,z0,z1,h:99});const w=x1-x0,d=z1-z0,nx=Math.max(1,Math.round(w/cell)),nz=Math.max(1,Math.round(d/cell));
  for(let a=0;a<nx;a++)for(let b=0;b<nz;b++)building(x0+a*w/nx,x0+(a+1)*w/nx,z0+b*d/nz,z0+(b+1)*d/nz,simple);}
function lamp(x,z,ry){V(CY(0.16,0.22,8,6),0x2b2b35,x,4,z);putR(MV,BX(0.18,0.18,2.6),0x2b2b35,x,8,z,ry,0,0,1.2);putR(MV,BX(0.9,0.3,1.3),0xfff1b8,x,7.85,z,ry,0,0,2.4);V(BX(0.6,0.3,0.6),0x2b2b35,x,0.4,z);addCircle(x,z,0.45);}
function tree(x,z,s=1){V(CY(0.28*s,0.4*s,3*s,6),0x6b4430,x,1.6*s,z);const g=pick([0x3f9b4f,0x58b15a,0x2f8a55,0x6fbf5a]);V(IC(2.2*s),g,x,4.4*s,z,rnd()*3);V(IC(1.6*s),lighter(g,0.12),x+0.5*s,5.7*s,z-0.3*s,rnd()*3);addCircle(x,z,0.8*s);}
function edgeProps(x0,x1,z0,z1,skip){const sides=[[x0+1.6,'z',z0,z1,Math.PI*1.5],[x1-1.6,'z',z0,z1,Math.PI/2],[z0+1.6,'x',x0,x1,Math.PI],[z1-1.6,'x',x0,x1,0]];
  for(const[c,ax,a0,a1,ry]of sides){let t=0;for(let u=a0+9;u<a1-8;u+=12,t++){if(skip&&skip.ax===ax&&Math.abs(u-skip.c)<A/2+3)continue;const x=ax==='z'?c:u,z=ax==='z'?u:c;
    if(t%2===0)lamp(x,z,ry);else if(rnd()<0.8){V(BX(2.2,0.05,2.2),0x5a4030,x,0.28,z);tree(x,z,0.9);}else{V(CY(0.3,0.35,1,8),0xe63946,x,0.75,z);V(CY(0.2,0.3,0.3,8),0xe63946,x,1.35,z);addCircle(x,z,0.45);}}}}
// graph containers
const nodes=[],nodeKey=new Map(),edges=[],edgeKind=new Map();
const vLines=[...Array(N+1)].map(()=>new Set()),hLines=[...Array(N+1)].map(()=>new Set());const alleyEdges=[];
for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){vLines[i].add(j*P);hLines[j].add(i*P);}
const types={};types['0,0']='fun';types[(N-1)+','+(N-1)]='cem';types['3,3']='park';types['1,5']='park';types['5,2']='park';
const parkPonds=[];
for(let i=0;i<N;i++)for(let j=0;j<N;j++){const x0=i*P+W/2,x1=(i+1)*P-W/2,z0=j*P+W/2,z1=(j+1)*P-W/2,cx=(x0+x1)/2,cz=(z0+z1)/2,t=types[i+','+j];
  V(BX(x1-x0,0.3,z1-z0),SIDE,cx,0.15,cz);V(BX(x1-x0+0.3,0.18,z1-z0+0.3),0x9a948c,cx,0.09,cz);
  if(t==='cem'){cemetery(x0,x1,z0,z1,cx,cz);continue;}
  if(t==='fun'){funeraria(x0,x1,z0,z1,cx,cz);edgeProps(x0,x1,z0,z1);continue;}
  if(t==='park'){park(x0,x1,z0,z1,cx,cz);continue;}
  const r=rnd();let skip=null;
  if(r<0.38){skip={ax:'x',c:cz};vLines[i].add(cz);vLines[i+1].add(cz);alleyEdges.push([i*P,cz,(i+1)*P,cz]);
    V(BX(x1-x0+0.6,0.32,A),0x2c2934,cx,0.16,cz);buildings(x0+SW,x1-SW,z0+SW,cz-A/2);buildings(x0+SW,x1-SW,cz+A/2,z1-SW);alley('x',cz,x0+SW,x1-SW);}
  else if(r<0.76){skip={ax:'z',c:cx};hLines[j].add(cx);hLines[j+1].add(cx);alleyEdges.push([cx,j*P,cx,(j+1)*P]);
    V(BX(A,0.32,z1-z0+0.6),0x2c2934,cx,0.16,cz);buildings(x0+SW,cx-A/2,z0+SW,z1-SW);buildings(cx+A/2,x1-SW,z0+SW,z1-SW);alley('z',cx,z0+SW,z1-SW);}
  else buildings(x0+SW,x1-SW,z0+SW,z1-SW);
  edgeProps(x0,x1,z0,z1,skip);}
function alley(ax,c,a0,a1){const pt=(u,v)=>ax==='x'?[u,v]:[v,u],R=ax==='x'?0:Math.PI/2;
  const P2=(geo,col,u,y,v,ry=0)=>{const[x,z]=pt(u,v);V(geo,col,x,y,z,ry+R);};
  for(let n=0;n<2;n++){const u=a0+10+rnd()*(a1-a0-20),side=rnd()<0.5?-1:1,v=c+side*(A/2-0.85);P2(BX(3,1.8,1.6),0x2f6b3a,u,1.2,v);P2(BX(3.1,0.2,1.7),0x245430,u,2.2,v);
    const[x,z]=pt(u,v);const[hx,hz]=ax==='x'?[1.6,0.85]:[0.85,1.6];solids.push({x0:x-hx,x1:x+hx,z0:z-hz,z1:z+hz,h:2.4});
    const u2=u+(rnd()<0.5?-3:3);P2(BX(1.2,1.2,1.2),0xa0703c,u2,0.9,v+side*0.1);P2(BX(1,1,1),0xb7864a,u2,2,v+side*0.1,0.4);const[x2,z2]=pt(u2,v);addCircle(x2,z2,0.9,2.5);}
  for(let u=a0+6;u<a1-4;u+=9){const cols=[0xffb320,0xff4d5e,0x3ee0c0,0xfff7ea,0x8338ec];P2(BX(0.06,0.06,A),0x222222,u,7.5,c);for(let q=0;q<5;q++)P2(IC(0.2),cols[(q+u)%5],u,7.3,c-A/2+0.8+q*1.6);}
  for(let u=a0+12;u<a1-10;u+=16){for(const s of[-1,1]){P2(BX(4,0.15,1.1),0x3b3b44,u,8+((u|0)%3)*4,c+s*(A/2-0.55));P2(BX(4,0.7,0.06),0x3b3b44,u,8.4+((u|0)%3)*4,c+s*(A/2-1.1));}}
  for(let q=0;q<3;q++){const u=a0+8+rnd()*(a1-a0-16),s=rnd()<0.5?-1:1;const[x,z]=pt(u,c+s*(A/2-0.06));const m=new THREE.Mesh(new THREE.PlaneGeometry(3.5+rnd()*2,1.6),new THREE.MeshLambertMaterial({color:pick([0xff4d5e,0x3ee0c0,0xffb320,0x8338ec,0xff6b9a])}));m.position.set(x,2.9,z);m.rotation.y=(ax==='x'?(s<0?0:Math.PI):(s<0?Math.PI/2:-Math.PI/2));city.add(m);}
  P2(CY(1.6,1.6,0.04,12),0x55637a,a0+(a1-a0)*0.4,0.34,c+1);}
function park(x0,x1,z0,z1,cx,cz){V(BX(x1-x0-2*SW,0.34,z1-z0-2*SW),0x6fbf5a,cx,0.17,cz);V(BX(x1-x0,0.36,7),0xd8cfc2,cx,0.18,cz);V(BX(7,0.36,z1-z0),0xd8cfc2,cx,0.18,cz);
  for(let q=0;q<40;q++)V(BX(2+rnd()*4,0.36,2+rnd()*4),0x63b04f,x0+SW+3+rnd()*(x1-x0-2*SW-6),0.175,z0+SW+3+rnd()*(z1-z0-2*SW-6));
  const px=cx-17,pz=cz+17;V(CY(9,9,0.37,18),0x3a8ed8,px,0.19,pz);V(CY(9.6,9.6,0.3,18),0xb8a890,px,0.16,pz);parkPonds.push({x:px,z:pz,r:9});
  for(let q=0;q<7;q++)V(CY(0.8,0.8,0.06,8),0x3f9b4f,px+(rnd()-0.5)*12,0.4,pz+(rnd()-0.5)*12);
  V(CY(6,6.4,1,18),0xcfc6ba,cx,0.5,cz);V(CY(5.2,5.2,1.05,18),0x4aa3e8,cx,0.55,cz);V(CY(0.8,1,4,8),0xcfc6ba,cx,2.5,cz);V(CY(2,1.6,0.5,10),0xcfc6ba,cx,4.3,cz);V(CY(0.4,0.6,1.2,8),0x9fd8ff,cx,5.1,cz);addCircle(cx,cz,6.4,3);
  for(let q=0;q<16;q++){let x=x0+SW+4+rnd()*(x1-x0-2*SW-8),z=z0+SW+4+rnd()*(z1-z0-2*SW-8);if(Math.abs(x-cx)<7||Math.abs(z-cz)<7||Math.hypot(x-px,z-pz)<11)continue;tree(x,z,1.1+rnd()*0.4);}
  for(const[x,z,ry]of[[cx+12,cz-5,0],[cx-12,cz+5,Math.PI],[cx+5,cz+14,Math.PI/2],[cx-5,cz-14,-Math.PI/2]]){putR(MV,BX(2.6,0.2,0.8),0xa0703c,x,0.85,z,ry,0,0,0);putR(MV,BX(2.6,0.7,0.15),0xa0703c,x,1.3,z,ry,0,0,-0.4);putR(MV,BX(0.15,0.6,0.7),0x333333,x,0.5,z,ry,-1.1,0,0);putR(MV,BX(0.15,0.6,0.7),0x333333,x,0.5,z,ry,1.1,0,0);}
  for(let q=0;q<60;q++){const a=rnd()*6.28,r=8+rnd()*2;V(IC(0.35),pick([0xff4d5e,0xffb320,0xfff7ea,0xd96aa7]),cx+Math.cos(a)*r,0.55,cz+Math.sin(a)*r);}
  for(const[a,b]of[[x0,z0],[x1,z0],[x0,z1],[x1,z1]])lamp(a+(a<cx?2:-2),b+(b<cz?2:-2),0);}
function funeraria(x0,x1,z0,z1,cx,cz){solids.push({x0:x0+SW,x1:x1-SW,z0:z0+SW,z1:z1-SW,h:99});solids.push({x0:x1-SW,x1:x1-1.8,z0:cz-18,z1:cz+18,h:99});
  const fx=x1-SW;V(BX(30,18,40),0x4b2a5e,fx-15,9,cz);V(BX(31,1.2,41),0x2a1838,fx-15,18.6,cz);V(BX(28,3,38),0x5c3570,fx-15,20.5,cz);
  for(let y=0;y<3;y++)for(let q=-3;q<=3;q++)if(q!==0||y>0)V(BX(0.2,2.4,2.2),y===0?0x2a1838:0xffe39a,fx+0.02,4+y*4.5,cz+q*5);
  V(BX(5,0.6,36),0xe8e2d6,fx+1.6,0.6,cz);V(BX(4,0.4,34),0xe8e2d6,fx+1.4,1.1,cz);
  for(const z of[-14,-7,7,14]){V(CY(0.8,0.9,11,10),0xfff7ea,fx+2.6,6.4,cz+z);V(BX(1.8,0.6,1.8),0xfff7ea,fx+2.6,12,cz+z);}
  V(BX(3.6,1.4,34),0xfff7ea,fx+2.4,12.9,cz);V(BX(3.4,3.2,22,),0xfff7ea,fx+2.4,15,cz,0,0,0,[1,1,1]);
  V(BX(0.3,6,5),0x3a1f12,fx+0.15,3.6,cz);V(BX(0.32,0.3,5.4),0xd9b15a,fx+0.2,6.7,cz);
  for(const z of[-17,17]){V(CY(0.9,0.6,1.2,8),0x8a4b22,fx+3.4,1.6,cz+z);V(IC(1),0xffb320,fx+3.4,2.7,cz+z);}
  sign(city,'FUNERÁRIA',24,5,fx+4.25,15.2,cz,Math.PI/2,'DESCANSE EM PAZ · DESDE 1987');
  buildings(x0+SW,fx-30,z0+SW,z1-SW,false);buildings(fx-30,fx,z0+SW,cz-20,false);buildings(fx-30,fx,cz+20,z1-SW,false);}
function cemetery(x0,x1,z0,z1,cx,cz){solids.push({x0,x1,z0,z1,h:99});V(BX(x1-x0-1,0.4,z1-z0-1),0x6fbf5a,cx,0.2,cz);
  const wall=(x,z,w,d)=>{V(BX(w,1.6,d),0x9a94a6,x,0.8,z);V(BX(w+0.3,0.25,d+0.3),0xbdb7c8,x,1.7,z);};
  wall(cx,z0+0.5,x1-x0,1);wall(cx,z1-0.5,x1-x0,1);wall(x1-0.5,cz,1,z1-z0);wall(x0+0.5,z0+(cz-7-z0)/2,1,cz-7-z0);wall(x0+0.5,z1-(z1-cz-7)/2,1,z1-cz-7);
  for(let u=x0+1;u<x1;u+=2.2){V(BX(0.12,1.6,0.12),0x222222,u,2.6,z0+0.5);V(BX(0.12,1.6,0.12),0x222222,u,2.6,z1-0.5);}
  for(let u=z0+1;u<z1;u+=2.2){V(BX(0.12,1.6,0.12),0x222222,x1-0.5,2.6,u);if(Math.abs(u-cz)>7.5)V(BX(0.12,1.6,0.12),0x222222,x0+0.5,2.6,u);}
  V(BX(x1-x0-2,0.42,8),0xd8cfc2,cx,0.21,cz);
  for(const s of[-1,1]){V(BX(2.4,9,2.4),0x8f8a99,x0+0.5,4.5,cz+s*7.5);V(BX(2.8,0.8,2.8),0xbdb7c8,x0+0.5,9.3,cz+s*7.5);V(IC(0.8),0xffb320,x0+0.5,10.2,cz+s*7.5);}
  V(BX(2,1.6,17.4),0x8f8a99,x0+0.5,8.2,cz);sign(city,'CEMITÉRIO',14,3.6,x0-0.55,8.3,cz,-Math.PI/2,'DA SAUDADE');
  for(let x=x0+7;x<x1-5;x+=6)for(let z=z0+6;z<z1-4;z+=7){if(Math.abs(z-cz)<6||(x>cx+12&&z<cz-10))continue;const g=0xb8b6c4-((rnd()*3)|0)*0x0a0a0a,t=rnd();
    if(t<0.5){V(BX(1.6,1.5,0.4),g,x,1.15,z);V(CY(0.8,0.8,0.4,10),g,x,1.9,z,0,Math.PI/2);}else if(t<0.8){V(BX(0.32,2.6,0.32),g,x,1.7,z);V(BX(1.5,0.32,0.32),g,x,2.3,z);}else{V(BX(1.1,0.6,1.1),g,x,0.7,z);V(CO(0.55,3,4),g,x,2.5,z,Math.PI/4);}
    V(BX(1.8,0.12,2.6),0x8d8577,x,0.46,z+1.5);if(rnd()<0.6)V(IC(0.3),pick([0xff4d5e,0xffb320,0xfff7ea]),x+0.4,0.7,z+0.5);}
  const mx=cx+22,mz=cz-22;V(BX(12,7,10),0xc9c3d4,mx,3.9,mz);V(CO(8.6,4,4),0x8f8a99,mx,9.4,mz,Math.PI/4,0,0,[1,1,0.85]);V(BX(0.2,4.4,3),0x3a2a4a,mx-6.05,2.6,mz);
  for(const s of[-1,1])V(CY(0.4,0.45,6.6,8),0xfff7ea,mx-6.6,3.7,mz+s*3.3);
  for(let z=z0+6;z<z1-4;z+=9)for(const s of[-1,1]){if(Math.abs(z-cz)<5)continue;V(CY(0.3,0.4,2,6),0x6b4430,cx+s*5,1.4,z);V(CO(1.5,9,7),0x245f3a,cx+s*5,6.5,z);}
  for(let q=0;q<6;q++){const m=person({suit:pick([0x1c1c24,0x2a2233,0x222831]),skin:pick([0xf1c7a0,0xc98d5e,0x8d5a3b]),hat:q%3===0,veil:q%3===1,umbrella:q%2===0,dress:q%3===1});m.g.position.set(x0+4+(q%2)*2.2,0.4,cz-4+q*1.6);m.g.rotation.y=-Math.PI/2;city.add(m.g);}}
// outer ring of buildings (scenery)
for(const s of[[-W/2-SW,-W/2,-W/2-SW,SZ+W/2+SW],[SZ+W/2,SZ+W/2+SW,-W/2-SW,SZ+W/2+SW],[-W/2,SZ+W/2,-W/2-SW,-W/2],[-W/2,SZ+W/2,SZ+W/2,SZ+W/2+SW]])V(BX(s[1]-s[0],0.3,s[3]-s[2]),SIDE,(s[0]+s[1])/2,0.15,(s[2]+s[3])/2);
buildings(-W/2-SW-60,-W/2-SW,-W/2-SW-60,SZ+W/2+SW+60,false,true,30);buildings(SZ+W/2+SW,SZ+W/2+SW+60,-W/2-SW-60,SZ+W/2+SW+60,false,true,30);
buildings(-W/2-SW,SZ+W/2+SW,-W/2-SW-60,-W/2-SW,false,true,30);buildings(-W/2-SW,SZ+W/2+SW,SZ+W/2+SW,SZ+W/2+SW+60,false,true,30);
// road markings, crosswalks
for(let L=0;L<=N;L++)for(let sgm=0;sgm<N;sgm++){const a0=sgm*P+W/2+6,a1=(sgm+1)*P-W/2-6,mid=(a0+a1)/2,len=a1-a0,c=L*P;
  for(const ax of['z','x']){const at=(off,y,along,geo,col)=>ax==='z'?V(geo,col,c+off,y,along):V(geo,col,along,y,c+off,Math.PI/2);
    at(-0.35,0.02,mid,BX(0.25,0.04,len),YEL);at(0.35,0.02,mid,BX(0.25,0.04,len),YEL);
    for(let u=a0+2;u<a1;u+=9){at(-7,0.02,u,BX(0.3,0.04,3.5),LINE);at(7,0.02,u,BX(0.3,0.04,3.5),LINE);}
    at(-12.2,0.02,mid,BX(0.3,0.04,len+10),LINE);at(12.2,0.02,mid,BX(0.3,0.04,len+10),LINE);
    for(const e of[a0-3.2,a1+3.2])for(let q=-10.5;q<=10.5;q+=2.6)at(q,0.02,e,BX(1.3,0.04,3.4),LINE);}}
// traffic lights
const LM={};for(const ax of['ns','ew'])for(const[c,col]of[['r',0xff3030],['y',0xffc020],['g',0x30ff70]])LM[ax+c]=Object.assign(new THREE.MeshBasicMaterial({vertexColors:true}),{userData:{on:col}});
for(const m of Object.values(LM))noShadow.add(m);
for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const X=i*P,Z=j*P,o=W/2+1.6;
  for(const[sx,sz,ry,ax]of[[-1,-1,0,'ns'],[1,1,Math.PI,'ns'],[-1,1,Math.PI/2,'ew'],[1,-1,-Math.PI/2,'ew']]){const x=X+sx*o,z=Z+sz*o;if(x<0||x>SZ||z<0||z>SZ)continue;
    V(CY(0.16,0.2,6.6,6),0x2b2b35,x,3.3,z);addCircle(x,z,0.45);putR(MV,BX(0.9,2.3,0.7),0x1f1f26,x,5.6,z,ry,0,0,0);
    [['r',0.7],['y',0],['g',-0.7]].forEach(([c,dy])=>putR(LM[ax+c],BX(0.5,0.5,0.1),0xffffff,x,5.6+dy,z,ry,0,0,-0.38));}}
// ramps
const ramps=[];
{const sh=new THREE.Shape();sh.moveTo(-6,0);sh.lineTo(6,0);sh.lineTo(6,2.2);sh.closePath();const rg=new THREE.ExtrudeGeometry(sh,{depth:6,bevelEnabled:false});rg.translate(0,0,-3);rg.rotateY(-Math.PI/2);
  for(const[ax,L,s]of[['z',1,1.5],['z',3,3.5],['x',2,2.5],['x',4,4.5],['z',5,1.5],['x',6,3.5],['z',2,5.5],['x',5,5.5],['z',6,2.5]]){const c=L*P,u=s*P,x=ax==='z'?c:u,z=ax==='z'?u:c,ry=(ax==='z'?0:Math.PI/2)+(rnd()<0.5?0:Math.PI);
    V(rg,0xff8a1f,x,0,z,ry);putR(MV,BX(6.2,0.3,0.5),0x1c1c24,x,2.1,z,ry,0,0,6);putR(MV,BX(0.4,2.4,0.4),0xffd23f,x,1.2,z,ry,-3.2,0,6);putR(MV,BX(0.4,2.4,0.4),0xffd23f,x,1.2,z,ry,3.2,0,6);ramps.push({x,z,ax});}}
// clouds
for(let q=0;q<26;q++){const x=-200+rnd()*(SZ+400),z=-200+rnd()*(SZ+400),y=150+rnd()*60;for(let b=0;b<4;b++)put(MCL,IC(8+rnd()*8),0xffffff,x+b*9-14,y+rnd()*4,z+(rnd()-0.5)*8,rnd()*3);}
flush(city);

/* ---------- graph (vertices + edges) ---------- */
function node(x,z){const k2=Math.round(x)+','+Math.round(z);if(!nodeKey.has(k2)){nodeKey.set(k2,nodes.length);nodes.push({id:nodes.length,x,z,adj:[]});}return nodeKey.get(k2);}
function edge(a,b,kind){const A1=nodes[a],B1=nodes[b],len=Math.hypot(A1.x-B1.x,A1.z-B1.z);edges.push({a,b,len,kind});A1.adj.push([b,len]);B1.adj.push([a,len]);edgeKind.set(a+'-'+b,kind);edgeKind.set(b+'-'+a,kind);}
const GOAL={x:(N-1)*P+W/2-4,z:(N-1)*P+P/2};vLines[N-1].add(GOAL.z);
for(let i=0;i<=N;i++){const zs=[...vLines[i]].sort((a,b)=>a-b);for(let q=0;q<zs.length-1;q++)edge(node(i*P,zs[q]),node(i*P,zs[q+1]),'av');}
for(let j=0;j<=N;j++){const xs=[...hLines[j]].sort((a,b)=>a-b);for(let q=0;q<xs.length-1;q++)edge(node(xs[q],j*P),node(xs[q+1],j*P),'alley'===0?'':'av');}
for(const[a,b,c,d]of alleyEdges)edge(node(a,b),node(c,d),'alley');
const goalId=node((N-1)*P,GOAL.z);
const dist=new Array(nodes.length).fill(Infinity),nxt=new Array(nodes.length).fill(-1);
{const done=new Array(nodes.length).fill(false);dist[goalId]=0;for(;;){let u=-1,b=Infinity;for(let i=0;i<nodes.length;i++)if(!done[i]&&dist[i]<b){b=dist[i];u=i;}if(u<0)break;done[u]=true;for(const[v,l]of nodes[u].adj)if(dist[u]+l<dist[v]){dist[v]=dist[u]+l;nxt[v]=u;}}}
const graphViz=new THREE.Group();graphViz.visible=false;city.add(graphViz);
{const pos=[];for(const e of edges){const a=nodes[e.a],b=nodes[e.b];pos.push(a.x,2,a.z,b.x,2,b.z);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  graphViz.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x3ee0c0})));const dm=new THREE.InstancedMesh(new THREE.SphereGeometry(1.4,8,6),new THREE.MeshBasicMaterial({color:0xfff7ea}),nodes.length);
  nodes.forEach((n,i)=>{_o.position.set(n.x,2,n.z);_o.rotation.set(0,0,0);_o.scale.set(1,1,1);_o.updateMatrix();dm.setMatrixAt(i,_o.matrix);});graphViz.add(dm);}
const routeLine=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(600*3),3)),new THREE.LineBasicMaterial({color:0xff4d5e}));routeLine.position.y=2.6;graphViz.add(routeLine);
function routeFrom(x,z){let best=null;for(const e of edges){const a=nodes[e.a],b=nodes[e.b],dx=b.x-a.x,dz=b.z-a.z;let t=((x-a.x)*dx+(z-a.z)*dz)/(e.len*e.len);t=clamp(t,0,1);const qx=a.x+dx*t,qz=a.z+dz*t,d=Math.hypot(x-qx,z-qz)+(e.kind==='alley'?3:0);if(!best||d<best.d)best={d,e,t,qx,qz};}
  const{e,t,qx,qz}=best;let n=e.len*t+dist[e.a]<e.len*(1-t)+dist[e.b]?e.a:e.b;const pts=[{x:qx,z:qz}];let guard=0;while(n>=0&&guard++<400){pts.push(nodes[n]);if(n===goalId)break;n=nxt[n];}pts.push(GOAL);return pts;}

/* ---------- route chevrons, skids, debris ---------- */
const chev=(()=>{const s=new THREE.Shape();s.moveTo(0,1.4);s.lineTo(1.6,-0.4);s.lineTo(0.9,-0.9);s.lineTo(0,0.2);s.lineTo(-0.9,-0.9);s.lineTo(-1.6,-0.4);s.closePath();const g=new THREE.ShapeGeometry(s);g.rotateX(Math.PI/2);
  const m=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:0xffb320,transparent:true,opacity:0.85,side:THREE.DoubleSide,depthWrite:false,fog:true}),180);m.count=0;m.frustumCulled=false;city.add(m);return m;})();
const skid=(()=>{const g=new THREE.PlaneGeometry(0.75,1.5);g.rotateX(-Math.PI/2);const m=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:0x111015,transparent:true,opacity:0.5,depthWrite:false}),700);
  _o.scale.set(0,0,0);_o.updateMatrix();for(let i=0;i<700;i++)m.setMatrixAt(i,_o.matrix);m.frustumCulled=false;city.add(m);return m;})();let skidI=0,skidT=0;
const debris=(()=>{const m=new THREE.InstancedMesh(new THREE.BoxGeometry(0.5,0.5,0.5),new THREE.MeshLambertMaterial({color:0xffffff}),90);m.frustumCulled=false;const parts=[];
  for(let i=0;i<90;i++){parts.push({x:0,y:-10,z:0,vx:0,vy:0,vz:0,t:0});m.setColorAt(i,new THREE.Color(0xffffff));}city.add(m);return{m,parts,i:0};})();
function burst(x,y,z,col,n=12){for(let q=0;q<n;q++){const p=debris.parts[debris.i];debris.m.setColorAt(debris.i,new THREE.Color(q%3?col:0xffb320));debris.i=(debris.i+1)%90;Object.assign(p,{x,y,z,vx:(rnd()-0.5)*26,vy:6+rnd()*14,vz:(rnd()-0.5)*26,t:1.6});}debris.m.instanceColor.needsUpdate=true;}
function updDebris(dt){debris.parts.forEach((p,i)=>{if(p.t>0){p.t-=dt;p.vy-=35*dt;p.x+=p.vx*dt;p.y=Math.max(0.25,p.y+p.vy*dt);p.z+=p.vz*dt;if(p.y<=0.25){p.vx*=0.9;p.vz*=0.9;}}const s=p.t>0?Math.min(1,p.t*2):0;_o.position.set(p.x,p.y,p.z);_o.rotation.set(p.t*7,p.t*5,0);_o.scale.set(s,s,s);_o.updateMatrix();debris.m.setMatrixAt(i,_o.matrix);});debris.m.instanceMatrix.needsUpdate=true;}
const beacon=new THREE.Mesh(new THREE.CylinderGeometry(5,5,90,24,1,true),new THREE.MeshBasicMaterial({color:0xffb320,transparent:true,opacity:0.22,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));beacon.position.set(GOAL.x,45,GOAL.z);city.add(beacon);
const ring=new THREE.Mesh(new THREE.TorusGeometry(6,0.5,8,32),new THREE.MeshBasicMaterial({color:0xffb320}));ring.rotation.x=Math.PI/2;ring.position.set(GOAL.x,0.6,GOAL.z);city.add(ring);
let hearse=hearseModel();city.add(hearse);
const TEAMC=[0xff4d5e,0x3a8ed8,0x3ee0c0,0xffb320],TEAMH=['#ff4d5e','#3a8ed8','#3ee0c0','#ffb320'],TEAMN=['Vermelha','Azul','Verde','Dourada'];
function tagSprite(t,txt){const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.fillStyle=TEAMH[t];g.beginPath();g.roundRect?g.roundRect(4,4,248,56,16):g.rect(4,4,248,56);g.fill();
  g.fillStyle='#2a1838';g.font='30px Bungee, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,128,35);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));s.scale.set(6,1.5,1);s.renderOrder=9;return s;}

/* ---------- traffic ---------- */
const lanes=[];const TCOL=[0xe63946,0x2a9d8f,0xf4a261,0x457b9d,0xfff7ea,0x8ac926,0x6a4c93,0xffca3a,0x1d3557,0xff6b9a];
for(let L=0;L<=N;L++)for(const ax of['z','x'])for(const dir of[1,-1])for(const off of[4.5,9.5])lanes.push({ax,c:L*P+(ax==='z'?-dir*off:dir*off),dir,cars:[],cruise:off<5?26:19});
const traffic=[];
function spawnCar(lane,s){const r=rnd(),type=r<0.08?'bus':r<0.25?'van':r<0.4?'taxi':'sedan',col=type==='taxi'?0xffc93c:type==='bus'?pick([0xff8a1f,0x2a9d8f,0x3a6fd8]):pick(TCOL),m=carMesh(type,col);city.add(m);
  const len=type==='bus'?15:type==='van'?6.8:6.4,c={lane,s,v:lane.cruise,len,type,col,m,x:0,z:0,y:0,fly:null,offs:type==='bus'?[-5,0,5]:[-1.7,1.7],r:type==='bus'?2.3:2.0};lane.cars.push(c);traffic.push(c);}
for(const ln of lanes){spawnCar(ln,rnd()*SZ);if(rnd()<0.35)spawnCar(ln,rnd()*SZ);}
let lightT=0;
function updLights(dt){lightT=(lightT+dt)%16;const ns=lightT<7?'g':lightT<8.5?'y':'r',ew=lightT<8?'r':lightT<15?'g':'y';
  for(const[ax,st]of[['ns',ns],['ew',ew]])for(const c of['r','y','g'])LM[ax+c].color.setHex(c===st?LM[ax+c].userData.on:0x2a2a2a);return{z:ns==='g',x:ew==='g'};}
function updTraffic(dt){const g=updLights(dt);
  for(const ln of lanes){ln.cars.sort((a,b)=>(b.s-a.s)*ln.dir);
    for(let q=0;q<ln.cars.length;q++){const c=ln.cars[q];let tv=ln.cruise;
      if(!g[ln.ax]){const kk=ln.dir>0?Math.ceil((c.s+W/2+3)/P)*P:Math.floor((c.s-W/2-3)/P)*P,stop=kk-ln.dir*(W/2+3),dd=(stop-c.s)*ln.dir;if(dd>0&&dd<35&&kk>0&&kk<SZ)tv=Math.min(tv,dd*0.9);}
      if(q>0){const f=ln.cars[q-1],gap=(f.s-c.s)*ln.dir-(f.len+c.len)/2-3;if(gap<60)tv=Math.min(tv,Math.max(0,gap*1.3));}
      c.v+=clamp(tv-c.v,-40*dt,12*dt);c.v=Math.max(0,c.v);c.s+=ln.dir*c.v*dt;
      if(c.s>SZ+40)c.s=-40;if(c.s<-40)c.s=SZ+40;
      c.x=ln.ax==='z'?ln.c:c.s;c.z=ln.ax==='z'?c.s:ln.c;c.m.position.set(c.x,0,c.z);c.m.rotation.set(0,ln.ax==='z'?(ln.dir>0?0:Math.PI):(ln.dir>0?Math.PI/2:-Math.PI/2),0);}}
  for(const c of traffic){if(!c.fly)continue;const f=c.fly;f.t+=dt;f.vy-=40*dt;c.x+=f.vx*dt;c.z+=f.vz*dt;c.y=Math.max(0,c.y+f.vy*dt);if(c.y===0){f.vx*=0.96;f.vz*=0.96;if(f.vy<0)f.vy*=-0.3;}
    c.m.rotation.x+=f.sp*dt;c.m.rotation.z+=f.sp*0.7*dt;c.m.position.set(c.x,c.y,c.z);
    if(f.t>5){c.fly=null;c.y=0;let s;do{s=rnd()*SZ;}while(Math.abs(s-(c.lane.ax==='z'?car.z:car.x))<150);c.s=s;c.lane.cars.push(c);}}}
function carHitsTraffic(){const fx=Math.sin(car.a),fz=Math.cos(car.a);
  for(const c of traffic){if(c.fly||car.y>3)continue;if(Math.abs(c.x-car.x)>14||Math.abs(c.z-car.z)>14)continue;const ln=c.lane,ux=ln.ax==='x'?ln.dir:0,uz=ln.ax==='z'?ln.dir:0;
    for(const o1 of[2.4,-2.4])for(const o2 of c.offs){const px=car.x+fx*o1,pz=car.z+fz*o1,qx=c.x+ux*o2,qz=c.z+uz*o2,dx=px-qx,dz=pz-qz,d=Math.hypot(dx,dz);if(d>=2.2+c.r||c.fly)continue;
      const nx=dx/(d||1),nz=dz/(d||1),rel=Math.hypot(car.vx-ux*c.v,car.vz-uz*c.v);
      if(rel>20&&c.type!=='bus'||rel>45){ln.cars.splice(ln.cars.indexOf(c),1);c.fly={vx:car.vx*0.8-nx*10,vz:car.vz*0.8-nz*10,vy:14+rel*0.4,sp:(rnd()-0.5)*14,t:0};car.vx*=0.82;car.vz*=0.82;hurt(rel*0.1,'STRIKE! '+pick(quips));burst(qx,1.5,qz,c.col,16);shake+=0.6;}
      else{const pen=2.2+c.r-d;car.x+=nx*pen;car.z+=nz*pen;const vn=car.vx*nx+car.vz*nz;if(vn<0){car.vx-=1.5*vn*nx;car.vz-=1.5*vn*nz;}c.v*=0.3;hurt(c.type==='bus'?10:3,c.type==='bus'?'PAROU NO ÔNIBUS!':'BI-BI!');burst(px,1.2,pz,c.col,5);}}}}

/* ---------- driving ---------- */
const car={};let cdT=0,dTime=0,integ=100,hurtCD=0,shake=0,camYaw=0,camDist=22,camY=11,routePts=[],routeT=0,lastFwd=0,inPond=false;
const quips=['O DEFUNTO SENTIU ESSA!','AI, MEU CAIXÃO!','SEGURO NÃO COBRE ISSO','DESCULPA, SR. ARLINDO!','ELE TÁ BEM. ACHO.','A VIÚVA VAI SABER DISSO'];
function resetDrive(){const t=NET.online?Math.max(0,NET.team):0;Object.assign(car,{x:P-6-(t%2)*5,z:P/2-10+t*9,y:0,a:0,vx:0,vz:0,vy:0,nitro:1});dTime=0;integ=100;camYaw=0;camDist=22;
  for(const c of traffic)if(!c.fly&&Math.hypot(c.x-car.x,c.z-car.z)<70){c.s+=c.lane.dir*120;}}
function hurt(v,t){integ=Math.max(0,integ-v);shake=Math.min(1.4,shake+v/12);if(hurtCD<=0&&t){pop(t);hurtCD=0.7;}}
function collideCar(){const fx=Math.sin(car.a),fz=Math.cos(car.a),CR=2.2;let hv=0;
  for(const off of[2.4,-2.4]){let px=car.x+fx*off,pz=car.z+fz*off;
    for(const s of solids){if(car.y>s.h||px<s.x0-3||px>s.x1+3||pz<s.z0-3||pz>s.z1+3)continue;const qx=clamp(px,s.x0,s.x1),qz=clamp(pz,s.z0,s.z1);let dx=px-qx,dz=pz-qz,d=Math.hypot(dx,dz);if(d>=CR)continue;
      if(d<1e-4){const e=[px-s.x0,s.x1-px,pz-s.z0,s.z1-pz],m=Math.min(...e),ix=e.indexOf(m);dx=[-1,1,0,0][ix];dz=[0,0,-1,1][ix];d=-m;}else{dx/=d;dz/=d;}
      const pen=CR-d;car.x+=dx*pen;car.z+=dz*pen;px+=dx*pen;pz+=dz*pen;hv=Math.max(hv,bounce(dx,dz));}
    for(const c of nearCircles(px,pz)){if(car.y>c.h)continue;const dx=px-c.x,dz=pz-c.z,d=Math.hypot(dx,dz);if(d>=CR+c.r||d<1e-4)continue;const pen=CR+c.r-d;car.x+=dx/d*pen;car.z+=dz/d*pen;px+=dx/d*pen;pz+=dz/d*pen;hv=Math.max(hv,bounce(dx/d,dz/d));}}
  if(hv>10){hurt(hv*0.28,pick(quips));burst(car.x+fx*4,1.5,car.z+fz*4,0xcac1b5,6);}}
function bounce(nx,nz){const vn=car.vx*nx+car.vz*nz;if(vn<0){car.vx-=1.35*vn*nx;car.vz-=1.35*vn*nz;car.vx*=0.95;car.vz*=0.95;return -vn;}return 0;}
function updDrive(dt){hurtCD-=dt;
  if(cdT>0){const b0=Math.ceil(cdT);cdT-=dt;const b1=Math.ceil(cdT);if(b1!==b0)banner(b1>0?String(b1):'VAI!',b1>0?'mão no volante':'siga o GPS até o cemitério');}else dTime+=dt;
  const RL=roles(),fr=cdT>0||!RL.driver,pn=!!(partner&&P_(partner).nit);let acc=0;
  const up=!fr&&(k('KeyW')||k('ArrowUp')),dn=!fr&&(k('KeyS')||k('ArrowDown')),lf=!fr&&(k('KeyA')||k('ArrowLeft')),rt=!fr&&(k('KeyD')||k('ArrowRight')),hb=!fr&&k('Space'),bo=(k('ShiftLeft')||k('ShiftRight')||pn)&&car.nitro>0.02&&up;
  let fx=Math.sin(car.a),fz=Math.cos(car.a),rx=Math.cos(car.a),rz=-Math.sin(car.a);
  let fwd=car.vx*fx+car.vz*fz,lat=car.vx*rx+car.vz*rz;const onG=car.y<=0.01,st=(lf?1:0)-(rt?1:0);
  if(!RL.driver)followDriver(dt);else{
  if(onG){if(up)fwd+=(bo?80:42)*dt*(fwd<0?2:1);if(dn)fwd-=(fwd>0?70:30)*dt;if(!up&&!dn)fwd*=1-0.65*dt;if(hb)fwd*=1-0.7*dt;
    fwd=clamp(fwd,-24,bo?108:74);car.a+=st*(hb?2.9:2.1)*Math.min(1,Math.abs(fwd)/14)*Math.sign(fwd)*(1-Math.min(0.35,Math.abs(fwd)/300))*dt;lat*=Math.exp(-(hb?1.0:7)*dt);}
  else car.a+=st*0.8*dt;
  car.nitro=bo?Math.max(0,car.nitro-0.38*dt):Math.min(1,car.nitro+0.07*dt);
  inPond=false;for(const p of parkPonds)if(Math.hypot(car.x-p.x,car.z-p.z)<p.r&&onG){inPond=true;fwd*=1-2.5*dt;if(Math.abs(fwd)>15&&rnd()<0.2)burst(car.x,0.8,car.z,0x9fd8ff,3);}
  acc=(fwd-lastFwd)/dt;lastFwd=fwd;
  fx=Math.sin(car.a);fz=Math.cos(car.a);rx=Math.cos(car.a);rz=-Math.sin(car.a);
  car.vx=fx*fwd+rx*lat;car.vz=fz*fwd+rz*lat;car.x+=car.vx*dt;car.z+=car.vz*dt;
  car.vy-=42*dt;car.y+=car.vy*dt;if(car.y<0){if(car.vy<-24){hurt(-car.vy*0.22,'ATERRISSAGEM DE BARRIGA!');burst(car.x,0.5,car.z,0x888888,8);}car.y=0;car.vy=0;}
  if(onG&&Math.abs(fwd)>18)for(const r of ramps){const al=r.ax==='z'?car.z-r.z:car.x-r.x,cr=r.ax==='z'?car.x-r.x:car.z-r.z;if(Math.abs(al)<6&&Math.abs(cr)<3.3){car.vy=Math.abs(fwd)*0.3+4;car.y=0.05;pop('VOOU!');break;}}
  collideCar();carHitsTraffic();hitRemote();
  car.x=clamp(car.x,-W/2+2.4,SZ+W/2-2.4);car.z=clamp(car.z,-W/2+2.4,SZ+W/2-2.4);}
  if(!RL.driver){fx=Math.sin(car.a);fz=Math.cos(car.a);rx=Math.cos(car.a);rz=-Math.sin(car.a);fwd=car.vx*fx+car.vz*fz;lat=car.vx*rx+car.vz*rz;}
  const boV=RL.driver?bo:!!(partner&&P_(partner).h&&P_(partner).h[6]);
  updTraffic(dt);updDebris(dt);remoteHearses(dt);
  // visuals
  const sp=Math.hypot(car.vx,car.vz);
  hearse.position.set(car.x,car.y,car.z);hearse.rotation.y=car.a;hearse.rotation.z=clamp(-lat*0.01,-0.22,0.22);hearse.rotation.x=car.y>0.05?clamp(-car.vy*0.01,-0.4,0.4):clamp(-acc*0.0015,-0.06,0.06);
  for(const w of hearse.userData.wheels){w.w.rotation.x+=fwd*dt/0.95;if(w.front)w.piv.rotation.y=st*0.42;}
  hearse.userData.flames.forEach(f=>{f.visible=boV;f.scale.set(1,0.7+rnd()*0.8,1);});
  const cf=hearse.userData.coffin,t=performance.now();cf.position.y=3.6+Math.abs(Math.sin(t/40))*shake*0.7;cf.rotation.z=Math.sin(t/55)*shake*0.25;cf.rotation.x=Math.sin(t/47)*shake*0.15;shake=Math.max(0,shake-dt*1.5);
  skidT-=dt;if(onG&&(Math.abs(lat)>7||(hb&&sp>12))&&skidT<=0){skidT=0.035;for(const s of[-1,1]){_o.position.set(car.x-fx*3+rx*s*2.05,0.04,car.z-fz*3+rz*s*2.05);_o.rotation.set(0,car.a,0);_o.scale.set(1,1,1);_o.updateMatrix();skid.setMatrixAt(skidI,_o.matrix);skidI=(skidI+1)%700;}skid.instanceMatrix.needsUpdate=true;}
  // camera: high chase, follows the direction of travel
  const ty=sp>8?Math.atan2(car.vx,car.vz):car.a;let dy=ty-camYaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));camYaw+=dy*Math.min(1,(sp>8?2.6:4)*dt);
  let want=21+sp*0.1;const cyw=Math.sin(camYaw),cyz=Math.cos(camYaw);
  for(let q=1;q<=14;q++){const d2=want*q/14,px=car.x-cyw*d2,pz=car.z-cyz*d2;if(solids.some(s=>s.h>20&&px>s.x0-1&&px<s.x1+1&&pz>s.z0-1&&pz<s.z1+1)){want=Math.max(7,d2-2);break;}}
  camDist=want<camDist?want:camDist+(want-camDist)*Math.min(1,1.5*dt);const hy=10+sp*0.045+(22-Math.min(22,camDist))*0.25;camY+=(hy+car.y*0.6-camY)*Math.min(1,4*dt);
  cam.position.set(car.x-cyw*camDist+(rnd()-0.5)*shake*0.8,camY+(rnd()-0.5)*shake*0.8,car.z-cyz*camDist);
  cam.lookAt(car.x+cyw*(9+sp*0.12),car.y+1.5,car.z+cyz*(9+sp*0.12));cam.fov=clamp(66+sp*0.17,66,86)+(boV?4:0);cam.updateProjectionMatrix();sun(city,car.x,car.z);
  // GPS
  routeT-=dt;if(routeT<=0){routeT=0.12;routePts=routeFrom(car.x,car.z);updChevrons();updRouteLine();}
  ring.rotation.z+=dt;beacon.material.opacity=0.16+Math.sin(t/300)*0.06;
  const gd=Math.hypot(GOAL.x-car.x,GOAL.z-car.z);
  gpsHud();drawMap();speedLines(sp,boV);netDrive(RL);
  $('timer').textContent=fmt(dTime);$('sub').textContent=NET.online?'Equipe '+TEAMN[NET.team]:'meta 0:45';$('obj').textContent=!RL.driver?'Você é o copiloto: segure Shift pra dar nitro!':inPond?'Isso é um lago. O Sr. Arlindo não sabe nadar.':'Leve o Sr. Arlindo até o Cemitério da Saudade';
  $('intv').textContent=Math.round(integ)+'%';$('intb').style.width=integ+'%';$('intb').style.background=integ<40?'#ff4d5e':'#3ee0c0';
  $('b2v').textContent=Math.round(car.nitro*100)+'%';$('b2b').style.width=car.nitro*100+'%';$('b2b').style.background='#ffb320';$('spd').innerHTML=Math.round(sp*3.2)+'<small>km/h</small>';
  if(RL.driver?gd<9:P_(partner).ph==='carry')startCarry();}
function updChevrons(){let n=0,carry=6;const pts=[{x:car.x,z:car.z},...routePts];
  for(let q=0;q<pts.length-1&&n<180;q++){const a=pts[q],b=pts[q+1],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);if(l<0.01)continue;const yw=Math.atan2(dx,dz);let u=carry;
    for(;u<l&&n<180;u+=7){_o.position.set(a.x+dx*u/l,0.09,a.z+dz*u/l);_o.rotation.set(0,yw,0);_o.scale.set(1,1,1);_o.updateMatrix();chev.setMatrixAt(n++,_o.matrix);}carry=u-l;}
  chev.count=n;chev.instanceMatrix.needsUpdate=true;}
function updRouteLine(){const a=routeLine.geometry.attributes.position;let n=0;for(const p of[{x:car.x,z:car.z},...routePts]){if(n>=600)break;a.setXYZ(n++,p.x,0,p.z);}routeLine.geometry.setDrawRange(0,n);a.needsUpdate=true;}
function gpsHud(){const pts=routePts;if(pts.length<2)return;let total=Math.hypot(pts[0].x-car.x,pts[0].z-car.z),cum=total,type='goal',at=0,alley=false;
  for(let q=0;q<pts.length-1;q++)total+=Math.hypot(pts[q+1].x-pts[q].x,pts[q+1].z-pts[q].z);
  let s0=1;while(s0<pts.length&&Math.hypot(pts[s0].x-pts[0].x,pts[s0].z-pts[0].z)<1)s0++;
  const fx=Math.sin(car.a),fz=Math.cos(car.a);let found=false;
  if(s0<pts.length){const dx=pts[s0].x-pts[0].x,dz=pts[s0].z-pts[0].z,l=Math.hypot(dx,dz);if((fx*dx+fz*dz)/l<-0.5&&Math.hypot(car.vx,car.vz)>3){type='uturn';at=0;found=true;}}
  if(!found)for(let q=1;q<pts.length-1;q++){const a=pts[q-1],b=pts[q],c=pts[q+1],ix=b.x-a.x,iz=b.z-a.z,ox=c.x-b.x,oz=c.z-b.z,li=Math.hypot(ix,iz),lo=Math.hypot(ox,oz);cum+=li;if(li<0.5||lo<0.5)continue;
    if((ix*ox+iz*oz)/(li*lo)<0.7){type=(ix*oz-iz*ox)<0?'left':'right';at=cum;alley=c.id!==undefined&&b.id!==undefined&&edgeKind.get(b.id+'-'+c.id)==='alley';found=true;break;}}
  if(!found){type=total>60?'straight':'goal';at=total;}
  const txt={left:alley?'Entre no beco à esquerda':'Vire à esquerda',right:alley?'Entre no beco à direita':'Vire à direita',straight:'Siga em frente',uturn:'Faça o retorno',goal:'Cemitério à frente'}[type];
  $('tdist').textContent=type==='uturn'?'Agora':Math.round(at*1.5)+' m';$('ttext').textContent=txt+' · '+(total*1.5/1000).toFixed(1)+' km';drawIcon(type);}
let lastIcon='';
function drawIcon(type){if(type===lastIcon)return;lastIcon=type;const g=$('ticon').getContext('2d');g.clearRect(0,0,92,92);g.strokeStyle=g.fillStyle='#ffb320';g.lineWidth=11;g.lineCap='round';g.lineJoin='round';
  const head=(x,y,a)=>{g.beginPath();g.moveTo(x+Math.cos(a)*16,y+Math.sin(a)*16);g.lineTo(x+Math.cos(a+2.3)*16,y+Math.sin(a+2.3)*16);g.lineTo(x+Math.cos(a-2.3)*16,y+Math.sin(a-2.3)*16);g.closePath();g.fill();};
  g.beginPath();
  if(type==='straight'){g.moveTo(46,84);g.lineTo(46,34);g.stroke();head(46,24,-Math.PI/2);}
  else if(type==='left'||type==='right'){const s=type==='left'?-1:1;g.moveTo(46-s*12,84);g.lineTo(46-s*12,44);g.lineTo(46+s*12,44);g.stroke();head(46+s*22,44,s>0?0:Math.PI);}
  else if(type==='uturn'){g.moveTo(62,84);g.lineTo(62,40);g.arc(46,40,16,0,Math.PI,true);g.lineTo(30,54);g.stroke();head(30,64,Math.PI/2);}
  else{g.lineWidth=6;g.moveTo(26,86);g.lineTo(26,10);g.stroke();for(let r=0;r<3;r++)for(let c=0;c<4;c++){g.fillStyle=(r+c)%2?'#fff7ea':'#ffb320';g.fillRect(29+c*12,10+r*12,12,12);}}}
const mm=$('mm'),mg=mm.getContext('2d');
function drawMap(){const S=mm.width,c=S/2,sc=S/2/240;mg.clearRect(0,0,S,S);mg.save();mg.beginPath();mg.arc(c,c,c,0,7);mg.clip();mg.fillStyle='#1d1228';mg.fillRect(0,0,S,S);
  const a=camYaw,fx=Math.sin(a),fz=Math.cos(a),rx=-Math.cos(a),rz=Math.sin(a),T=(x,z)=>{const dx=x-car.x,dz=z-car.z;return[c+(dx*rx+dz*rz)*sc,c-(dx*fx+dz*fz)*sc];};
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const t=types[i+','+j];if(!t)continue;mg.fillStyle=t==='park'?'#3f7d3a':t==='cem'?'#6b5a2a':'#4b2a5e';mg.beginPath();for(const[x,z]of[[i*P+W/2,j*P+W/2],[(i+1)*P-W/2,j*P+W/2],[(i+1)*P-W/2,(j+1)*P-W/2],[i*P+W/2,(j+1)*P-W/2]]){const[sx,sy]=T(x,z);mg.lineTo(sx,sy);}mg.fill();}
  mg.lineCap='round';for(const e of edges){const A1=nodes[e.a],B1=nodes[e.b];if(Math.abs(A1.x-car.x)>420&&Math.abs(B1.x-car.x)>420)continue;const[x1,y1]=T(A1.x,A1.z),[x2,y2]=T(B1.x,B1.z);mg.strokeStyle=e.kind==='alley'?'#5d4a70':'#857199';mg.lineWidth=(e.kind==='alley'?A:W)*sc;mg.beginPath();mg.moveTo(x1,y1);mg.lineTo(x2,y2);mg.stroke();}
  mg.strokeStyle='#ffb320';mg.lineWidth=Math.max(7,9*sc);mg.lineJoin='round';mg.beginPath();const[sx,sy]=T(car.x,car.z);mg.moveTo(sx,sy);for(const p of routePts){const[x,y]=T(p.x,p.z);mg.lineTo(x,y);}mg.stroke();
  for(const[t,R]of NET.remote)if(R.m.visible){const[x,y]=T(R.x,R.z);mg.fillStyle=TEAMH[t];mg.strokeStyle='#2a1838';mg.lineWidth=3;mg.beginPath();mg.arc(clamp(x,12,S-12),clamp(y,12,S-12),10,0,7);mg.fill();mg.stroke();}
  mg.fillStyle='#fff7ea';for(const n of nodes){const[x,y]=T(n.x,n.z);if(x>-5&&x<S+5&&y>-5&&y<S+5){mg.beginPath();mg.arc(x,y,3.2,0,7);mg.fill();}}
  const[gx,gy]=T(GOAL.x,GOAL.z);const gx2=clamp(gx,22,S-22),gy2=clamp(gy,22,S-22);mg.fillStyle='#ff4d5e';mg.beginPath();mg.arc(gx2,gy2,13,0,7);mg.fill();mg.fillStyle='#fff7ea';mg.font='bold 17px Rubik';mg.textAlign='center';mg.textBaseline='middle';mg.fillText('✝',gx2,gy2+1);
  mg.translate(c,c);mg.rotate(-(car.a-camYaw));mg.fillStyle='#fff7ea';mg.strokeStyle='#2a1838';mg.lineWidth=4;mg.beginPath();mg.moveTo(0,-17);mg.lineTo(12,13);mg.lineTo(0,6);mg.lineTo(-12,13);mg.closePath();mg.stroke();mg.fill();mg.restore();}
function speedLines(sp,bo){const w=fxc.width,h=fxc.height;fxg.clearRect(0,0,w,h);const f=clamp((sp-48)/50,0,1)+(bo?0.35:0);if(f<=0)return;
  fxg.strokeStyle='rgba(255,247,234,'+(0.18*f+0.05)+')';fxg.lineWidth=2;const cx=w/2,cy=h*0.45,R=Math.min(w,h)*0.42;fxg.beginPath();
  for(let q=0;q<26*f+6;q++){const a=rnd()*6.283,r1=R*(0.85+rnd()*0.5),r2=r1+40+rnd()*120*f;fxg.moveTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1*0.7);fxg.lineTo(cx+Math.cos(a)*r2,cy+Math.sin(a)*r2*0.7);}fxg.stroke();}

/* ======================= PHASE 2: CORTEJO ======================= */
const L=6.2;
const yard=setupScene('#ff9a76','#ffd2a8',70,240);
{V(BX(46,1,30),0x7cc76a,0,-0.5,13);V(BX(46,1,140),0x7cc76a,0,-0.5,132);
  for(let q=0;q<70;q++){const z=rnd()<0.2?rnd()*26:64+rnd()*124;V(BX(2+rnd()*4,0.04,2+rnd()*4),pick([0x6ab85a,0x8ad276]),(rnd()-0.5)*40,0.01,z);}
  V(BX(40,6,16),0xc9b48f,0,-3.1,8,0,0,0,[1,0.02/6,1]);for(let x=-8;x<=8;x+=4)V(BX(0.2,0.03,5),0xfff7ea,x,0.02,6);
  const w=new THREE.Mesh(new THREE.PlaneGeometry(220,34),new THREE.MeshLambertMaterial({color:0x3a8ed8}));w.rotation.x=-Math.PI/2;w.position.set(0,-2.2,45);yard.add(w);yard.userData.water=w;
  V(BX(46,2.4,0.8),0x7a5a3a,0,-1.2,28.2);V(BX(46,2.4,0.8),0x7a5a3a,0,-1.2,61.8);
  for(let q=0;q<26;q++)V(CY(0.9,0.9,0.05,10),0x4fae4a,(rnd()<0.5?-1:1)*(4+rnd()*18),-2.15,30+rnd()*30);
  for(let q=0;q<12;q++)V(IC(0.7+rnd()*0.8),0x8f8a99,(rnd()<0.5?-1:1)*(5+rnd()*16),-2,30+rnd()*30);
  for(let z=28.9;z<61.5;z+=1.75)V(BX(4.6+rnd()*0.4,0.3,1.5),pick([0x9c6b3e,0x8a5c33,0xa8784a]),(rnd()-0.5)*0.2,-0.15,z,(rnd()-0.5)*0.06);
  for(const s of[-1,1]){V(BX(0.35,0.35,34),0x5e3b1d,s*1.9,-0.55,45);for(const z of[28.5,61.5]){V(CY(0.22,0.22,2.2,6),0x5e3b1d,s*2.5,0.6,z);V(IC(0.3),0xffb320,s*2.5,1.8,z);}}
  for(let z=66;z<190;z+=2.6)V(BX(5,0.06,2.2),pick([0xd8cfc2,0xcfc6ba,0xe2d9cc]),0,0.03,z,(rnd()-0.5)*0.05);
  for(let z=68;z<190;z+=12)for(const s of[-1,1]){V(CY(0.12,0.16,3.4,6),0x2b2b35,s*3.4,1.7,z);V(BX(0.6,0.7,0.6),0xffe39a,s*3.4,3.6,z);V(BX(0.8,0.15,0.8),0x2b2b35,s*3.4,4,z);}
  for(let z=66;z<190;z+=3)for(const s of[-1,1]){V(BX(1.4,1.3,2.8),pick([0x3f8f3f,0x468f42]),s*13.6,0.65,z);V(BX(0.12,2.2,0.12),0x222222,s*15,1.1,z);}
  for(const s of[-1,1])V(BX(0.1,0.1,124),0x222222,s*15,2.1,128);
  for(let t=0;t<34;t++){const s=t%2?1:-1,x=s*(17+rnd()*8),z=66+rnd()*122,g=pick([0xc8c6d4,0xb8b6c4,0xa9a7b8]);if(rnd()<0.6){V(BX(1.5,1.4,0.4),g,x,0.7,z);V(CY(0.75,0.75,0.4,10),g,x,1.4,z,0,Math.PI/2);}else{V(BX(0.3,2.4,0.3),g,x,1.2,z);V(BX(1.3,0.3,0.3),g,x,1.7,z);}V(IC(0.3),pick([0xff4d5e,0xffb320,0xfff7ea]),x+0.3,0.25,z+0.6);}
  for(let z=70;z<190;z+=10)for(const s of[-1,1]){V(CY(0.3,0.4,2,6),0x6b4430,s*26,1,z+rnd()*4);V(CO(1.6,10,7),0x245f3a,s*26,6.5,z+2);}
  V(CY(4,4,0.03,16),0x5aa84a,0,0.03,85);V(CY(0.6,0.8,1.6,8),0x555566,0,0.8,85);
  for(const[x0,x1]of[[-20,-1.9],[1.9,20]]){const cx=(x0+x1)/2,w2=x1-x0;V(BX(w2,4.4,1.4),0x8f8a99,cx,2.2,110);V(BX(w2+0.3,0.4,1.7),0xbdb7c8,cx,4.6,110);for(let q=0;q<5;q++)V(BX(1.2+rnd(),1+rnd()*1.5,0.1),0x3f8f3f,x0+2+rnd()*(w2-4),1.5+rnd()*2,109.25);}
  for(const s of[-1,1]){V(BX(1.2,6.4,1.8),0xbdb7c8,s*2.2,3.2,110);V(IC(0.5),0xffb320,s*2.2,6.8,110);}V(BX(5.6,1,1.8),0xbdb7c8,0,6.1,110);
  for(let r=0;r<5;r++)for(let q=0;q<4;q++)for(const s of[-1,1]){const x=s*(9.6+q*0.0),z=122+r*9+q*1.6;V(BX(0.9,0.1,0.9),0xfff7ea,x,0.9,z);V(BX(0.9,0.9,0.1),0xfff7ea,x+s*0.4,1.35,z,Math.PI/2);for(const[a,b]of[[-0.38,-0.38],[0.38,-0.38],[-0.38,0.38],[0.38,0.38]])V(BX(0.08,0.9,0.08),0xdddddd,x+a,0.45,z+b);}
  V(BX(3.6,0.06,5.6),0x150d0a,0,0.02,178);V(BX(4.2,0.3,0.5),0x6b4a2b,0,0.15,175);V(BX(4.2,0.3,0.5),0x6b4a2b,0,0.15,181);
  for(let q=0;q<9;q++)V(IC(0.9+rnd()*0.6),0x6b4a2b,-4.4+rnd()*1.2,0.4,175+q*0.8);V(CY(0.06,0.06,2.2,5),0x8a5c33,-4.6,1.6,181,0,0.3);V(BX(0.6,0.8,0.08),0x9a9aa8,-4.9,0.6,181.2);
  for(const s of[-1,1])V(BX(0.15,0.15,6),0xd9b15a,s*2.1,0.5,178);
  V(BX(2.6,3.4,0.6),0xcfcfd8,0,1.7,184.5);V(CY(1.3,1.3,0.6,12),0xcfcfd8,0,3.4,184.5,0,Math.PI/2);
  for(const s of[-1,1]){V(BX(0.1,2.6,0.1),0x6b4430,s*4.6,1.3,183,0,0.15);const t2=new THREE.TorusGeometry(0.9,0.28,6,14);V(t2,0xffb320,s*4.6,2.4,182.8);V(new THREE.TorusGeometry(0.9,0.12,4,14),0xfff7ea,s*4.6,2.4,182.7);}
  V(BX(0.1,2.2,0.1),0x6b4430,5.2,1.1,176);V(BX(1.6,2,0.1),0x2a1838,5.2,2.2,176.1,0,-0.1);}
sign(yard,'BOA VIAGEM, ARLINDO',7.6,1.9,0,4.1,184.17,Math.PI);
sign(yard,'SR. ARLINDO',1.5,1.5,5.2,2.2,176.05,Math.PI,'1941-2026').scale.set(1,1.2,1);
flush(yard);
const parkedHearse=hearseModel();parkedHearse.position.set(10,0,9);parkedHearse.rotation.y=-0.4;yard.add(parkedHearse);
const sprk=new THREE.Group();sprk.add(model([[BX(20,0.45,0.45),0x3ee0c0,0,1.6,0],[BX(0.7,0.7,0.7),0x3a8ed8,10,1.6,0],[BX(0.7,0.7,0.7),0x3a8ed8,-10,1.6,0],[CY(0.4,0.4,0.6,8),0x2a9d8f,0,1.6,0]]));
const drops=[];for(let q=0;q<24;q++){const d=new THREE.Mesh(BX(0.2,0.2,0.2),new THREE.MeshBasicMaterial({color:0xbfe8ff,transparent:true,opacity:0.8}));sprk.add(d);drops.push(d);}
sprk.position.set(0,0,85);yard.add(sprk);
const walls=[{x0:-20,x1:-1.6,z0:109.3,z1:110.7},{x0:1.6,x1:20,z0:109.3,z1:110.7},{x0:-0.8,x1:0.8,z0:84.2,z1:85.8}];
const family=[];const FAM=[{suit:0x1c1c24,hat:1,umbrella:1},{suit:0x2a2233,veil:1,dress:1},{suit:0x222831,glasses:1},{suit:0x1c1c24,veil:1,dress:1,umbrella:1},{suit:0x2b2b2b,hat:1},{suit:0x241a2e,dress:1},{suit:0x1c1c24,glasses:1,umbrella:1},{suit:0x332233,veil:1,dress:1},{suit:0x1f2430,hat:1},{suit:0x281e1e,dress:1,umbrella:1}];
FAM.forEach((o,t)=>{const s=t%2?1:-1,m=person({...o,skin:pick([0xf1c7a0,0xc98d5e,0x8d5a3b,0xe0b08a]),hair:pick([0x2b1a10,0x6b4430,0xd8d0c0,0x111111])});m.g.position.set(s*7.6,0,124+Math.floor(t/2)*9);m.g.rotation.y=-s*Math.PI/2;m.armL.rotation.x=-0.3;yard.add(m.g);family.push(m);});
const vovo=person({suit:0x6a2c70,dress:1,hair:0xe8e4dc,veil:0,glasses:1});vovo.g.scale.set(0.85,0.78,0.85);yard.add(vovo.g);family.push(vovo);
const padre=person({suit:0x1c1c24,robe:1,hair:0xd8d0c0});padre.g.position.set(3.5,0,180.5);padre.g.rotation.y=Math.PI;padre.armL.rotation.x=-1.2;padre.armR.rotation.x=-1.2;yard.add(padre.g);
const pl=[{tie:0xff4d5e},{tie:0x3a8ed8}];for(const p of pl){p.p=person({tie:p.tie,glasses:1,hair:p.tie===0xff4d5e?0x2b1a10:0x6b4430});p.p.armL.rotation.x=p.p.armR.rotation.x=-1.15;yard.add(p.p.g);}
const coffin=model(coffinParts(L-1.4));coffin.castShadow=true;const coffinG=new THREE.Group();coffinG.add(coffin);yard.add(coffinG);
const arm=model([[BX(0.3,0.3,1.4),0xa8d8a0,0,0,0.7],[BX(0.42,0.42,0.42),0xa8d8a0,0,0,1.5]]);arm.position.set(0.85,0.1,0.4);coffinG.add(arm);
const corpse=model([[BX(1,0.5,2.4),0x1c1c24,0,0,0],[BX(0.3,0.06,1),0xffffff,0,0.27,0.6],[BX(0.7,0.6,0.7),0xa8d8a0,0,0.1,1.55],[BX(0.75,0.2,0.75),0xd8d0c0,0,0.45,1.55],[IC(0.3),0xffb320,0,0.35,0.3]]);yard.add(corpse);
const cps=[3,67,114,150];let cp=0,cTime=0,tt=0,wob=0,strainT=0,susp=0,dropsN=0,dropT=0,graveT=0,lastYaw=0,scandal=false,walkT=0;
function resetCarry(){const z=cps[cp],ox=(NET.online?(Math.max(0,NET.team)-1.5)*6:0)*(cp===0?1:0.7);pl[0].x=ox;pl[0].z=z+L/2;pl[1].x=ox;pl[1].z=z-L/2;for(const p of pl){p.vx=p.vz=0;p.y=0;p.vy=0;p.fall=false;}
  wob=0;strainT=0;dropT=0;graveT=0;corpse.visible=false;coffinG.rotation.set(0,0,0);lastYaw=0;}
function dropCoffin(why,mine=true){if(mine){NET.myDr++;pres({dr:NET.myDr});}dropsN=NET.myDr+NET.pdr;dropT=2.3;banner('O DEFUNTO CAIU!',why);corpse.visible=true;
  const mx=(pl[0].x+pl[1].x)/2,mz=(pl[0].z+pl[1].z)/2;corpse.position.set(mx,1.4,mz);corpse.userData={vx:(rnd()-0.5)*8,vy:9,vz:4,r:(rnd()-0.5)*10};if(nearFamily(mx,mz,10))susp=Math.min(100,susp+22);}
function nearFamily(x,z,r){return family.some(f=>Math.hypot(f.g.position.x-x,f.g.position.z-z)<r);}
function pushWalls(o,r){let cx=0,cz=0;for(const w of walls){const px=clamp(o.x,w.x0,w.x1),pz=clamp(o.z,w.z0,w.z1),dx=o.x-px,dz=o.z-pz,d=Math.hypot(dx,dz);
  if(d<r){if(d<1e-4){const s=o.z<(w.z0+w.z1)/2?-1:1;cz+=s*(r+(s<0?o.z-w.z0:w.z1-o.z));}else{cx+=dx/d*(r-d);cz+=dz/d*(r-d);}}}return[cx,cz];}
function animPerson(m,speed){walkT+=0;const sw=Math.sin(tt*11)*Math.min(1,speed/5)*0.7;if(m.legL){m.legL.rotation.x=sw;m.legR.rotation.x=-sw;}}
function updCarry(dt){cTime+=dt;tt+=dt;
  const th=tt*1.25;sprk.rotation.y=-th;const ux=Math.cos(th),uz=Math.sin(th);
  drops.forEach((d,i)=>{const s=i%2?1:-1,ph=((tt*1.5+i*0.13)%1);d.position.set(s*(10+ph*4),1.6+Math.sin(ph*3.14)*2.5-ph*1.5,(i%5-2)*0.3*ph);d.material.opacity=0.8*(1-ph);});
  vovo.g.position.set(Math.sin(tt*0.5)*9,Math.abs(Math.sin(tt*6))*0.12,140);vovo.g.rotation.y=Math.cos(tt*0.5)>0?Math.PI/2:-Math.PI/2;animPerson(vovo,3);
  const mx0=(pl[0].x+pl[1].x)/2,mz0=(pl[0].z+pl[1].z)/2;
  family.forEach((f,i)=>{if(f===vovo)return;f.g.position.y=Math.abs(Math.sin(tt*3+i))*0.06;if(Math.abs(f.g.position.z-mz0)<14){const want=Math.atan2(mx0-f.g.position.x,mz0-f.g.position.z);f.g.rotation.y+=(Math.atan2(Math.sin(want-f.g.rotation.y),Math.cos(want-f.g.rotation.y)))*Math.min(1,3*dt);}});
  yard.userData.water.position.y=-2.2+Math.sin(tt*1.5)*0.05;
  carryOthers(dt);const RL=roles(),mi=RL.solo?-1:NET.seat;
  if(partner){const pd=P_(partner).dr||0;if(pd>NET.pdr){NET.pdr=pd;if(dropT<=0)return dropCoffin('o parceiro vacilou',false);}if(P_(partner).ph==='done')return finish();}
  if(dropT>0){dropT-=dt;const u=corpse.userData;u.vy-=30*dt;corpse.position.x+=u.vx*dt;corpse.position.z+=u.vz*dt;corpse.position.y=Math.max(0.3,corpse.position.y+u.vy*dt);corpse.rotation.x+=u.r*dt*(corpse.position.y>0.31?1:0);
    coffinG.position.y=Math.max(0.4,coffinG.position.y-6*dt);coffinG.rotation.z=Math.min(1.4,coffinG.rotation.z+3*dt);if(dropT<=0)resetCarry();carryCam(dt);hud2();return;}
  const ctl=[['KeyW','KeyS','KeyA','KeyD'],['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']];let hit=0;const K=c=>c.some(k);
  pl.forEach((p,i)=>{if(mi>=0&&mi!==i){followPl(p,i,dt);return;}const c=mi>=0?[0,1,2,3].map(j=>[ctl[0][j],ctl[1][j]]):ctl[i].map(x=>[x]);if(p.fall){p.vy-=28*dt;p.y+=p.vy*dt;p.x+=p.vx*dt;p.z+=p.vz*dt;return;}
    let tx=(K(c[2])?1:0)-(K(c[3])?1:0),tz=(K(c[0])?1:0)-(K(c[1])?1:0);const n=Math.hypot(tx,tz)||1;tx/=n;tz/=n;
    p.vx+=(tx*7-p.vx)*Math.min(1,9*dt);p.vz+=(tz*7-p.vz)*Math.min(1,9*dt);
    const rx=p.x,rz=p.z-85,al=rx*ux+rz*uz,pd=rx*-uz+rz*ux;if(Math.abs(al)<10.3&&Math.abs(pd)<1.2){const s=Math.sign(al);p.vx+=-uz*s*18;p.vz+=ux*s*18;hit+=0.9;pop('IRRIGADOR!');}
    p.x+=p.vx*dt;p.z+=p.vz*dt;
    const vp=vovo.g.position,g=Math.hypot(p.x-vp.x,p.z-vp.z);if(g<1.4&&g>0){p.x+=(p.x-vp.x)/g*(1.4-g);p.z+=(p.z-vp.z)/g*(1.4-g);hit+=0.05;}
    for(const[ox,oz]of NET.othPos){const g2=Math.hypot(p.x-ox,p.z-oz);if(g2<1.2&&g2>0){p.x+=(p.x-ox)/g2*(1.2-g2);p.z+=(p.z-oz)/g2*(1.2-g2);hit+=0.08;}}
    const[wx,wz]=pushWalls(p,0.7);p.x+=wx;p.z+=wz;p.x=clamp(p.x,-12.5,12.5);p.z=clamp(p.z,-3,186);
    if(p.z>28&&p.z<62&&Math.abs(p.x)>2.5){p.fall=true;p.vy=2;}});
  const dx=pl[1].x-pl[0].x,dz=pl[1].z-pl[0].z,d=Math.hypot(dx,dz)||1,e=d-L,strain=Math.abs(e);
  const l0=mi<0||mi===0?1:0,l1=mi<0||mi===1?1:0;
  if(!pl[0].fall&&!pl[1].fall){const c=e*Math.min(1,10*dt)*0.5;pl[0].x+=dx/d*c*l0;pl[0].z+=dz/d*c*l0;pl[1].x-=dx/d*c*l1;pl[1].z-=dz/d*c*l1;
    for(let s=1;s<6;s++){const t=s/6,o={x:pl[0].x+dx*t,z:pl[0].z+dz*t},[cx,cz]=pushWalls(o,0.6);if(cx||cz){pl[0].x+=cx*(1-t)*l0;pl[0].z+=cz*(1-t)*l0;pl[1].x+=cx*t*l1;pl[1].z+=cz*t*l1;hit+=0.06;}}}
  strainT=strain>2.1?strainT+dt:Math.max(0,strainT-dt*2);
  const yaw=Math.atan2(dx,dz);let dy=yaw-lastYaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));lastYaw=yaw;
  wob+=(clamp(strain*0.45+Math.abs(dy/dt)*0.12,0,2)-wob)*Math.min(1,4*dt)+hit;wob=clamp(wob,0,2);
  const mx=(pl[0].x+pl[1].x)/2,mz=(pl[0].z+pl[1].z)/2,my=(pl[0].y+pl[1].y)/2;
  if(wob>0.4&&nearFamily(mx,mz,9)){susp=Math.min(100,susp+(wob-0.4)*dt*45);if(susp>=100&&!scandal){scandal=true;banner('ESCÂNDALO!','a família viu tudo');}}
  if(pl.some((p,i)=>p.y<-1.6&&(mi<0||mi===i)))return dropCoffin('alguém caiu da ponte');
  if(strainT>0.35&&mi<1)return dropCoffin(e>0?'esticaram demais':'espremeram o caixão');
  while(cp<cps.length-1&&mz>cps[cp+1]+2)cp++;
  for(const p of pl){p.p.g.position.set(p.x,p.y,p.z);p.p.g.rotation.y=Math.atan2(mx-p.x,mz-p.z);animPerson(p.p,Math.hypot(p.vx,p.vz));}
  coffinG.position.set(mx,1.6+my,mz);coffinG.rotation.set(Math.sin(tt*17)*wob*0.06,yaw,Math.sin(tt*22)*wob*0.12);
  arm.visible=wob>0.7;arm.rotation.y=Math.sin(tt*9)*0.8;
  if(Math.hypot(mx,mz-178)<2.6&&Math.hypot(pl[0].vx,pl[0].vz)<2&&Math.hypot(pl[1].vx,pl[1].vz)<2){graveT+=dt;if(graveT>1)return finish();}else graveT=0;
  carryCam(dt);hud2();netCarry();}
let cpos=new THREE.Vector3(0,17,-15);
function carryCam(dt){const mx=(pl[0].x+pl[1].x)/2,mz=(pl[0].z+pl[1].z)/2;cpos.lerp(new THREE.Vector3(mx*0.7,18,mz-16),Math.min(1,5*dt));cam.position.copy(cpos);cam.lookAt(mx*0.85,0,mz+5);cam.fov=55;cam.updateProjectionMatrix();sun(yard,mx,mz);}
function hud2(){const mz=(pl[0].z+pl[1].z)/2;$('timer').textContent=fmt(cTime);$('sub').textContent='quedas: '+dropsN;
  $('obj').textContent=mz<62?'Atravessem a ponte em fila. Quem pisar fora cai na água.':mz<100?'Passem pelo irrigador giratório sem levar uma rasteira.':mz<116?'Porta estreita: entrem um atrás do outro.':mz<168?'Família à vista! Nada de balançar o caixão.':'Parem os dois sobre a cova.';
  const st=Math.min(100,Math.abs(Math.hypot(pl[1].x-pl[0].x,pl[1].z-pl[0].z)-L)/2.1*100);
  $('intv').textContent=Math.round(st)+'%';$('intb').style.width=st+'%';$('intb').style.background=st>70?'#ff4d5e':'#3ee0c0';
  $('b2v').textContent=Math.round(susp)+'%';$('b2b').style.width=susp+'%';$('b2b').style.background='#ff4d5e';$('spd').textContent=wob>0.7?'BALANÇANDO!':'FIRME';}

/* ======================= ONLINE (salas via js/net-supabase.js) ======================= */
const ART=location.origin+location.pathname;
const NET={lobby:null,r:null,code:'',team:-1,seat:-1,mine:{},online:false,goSeen:0,last:0,myDr:0,pdr:0,remote:new Map(),oth:new Map(),othPos:[],joinedAt:0,sig:''};
let partner=null,lobbyDirty=true;
const P_=p=>(p&&p.presence)||{};
const r2=v=>Math.round(v*100)/100;
function others(){try{return NET.r?NET.r.peers().filter(p=>!p.sameTab):[];}catch(e){return[];}}
function everyone(){return[{peer:myPeer(),presence:NET.mine,me:true},...others()];}
function myPeer(){try{const m=NET.r&&NET.r.peers().find(p=>p.sameTab);return m?m.peer:'~';}catch(e){return'~';}}
function roles(){partner=null;if(NET.online&&NET.team>=0)partner=others().find(p=>{const q=P_(p);return q.t===NET.team&&q.s!==NET.seat&&q.ph&&q.ph!=='lobby';})||null;return{solo:!partner,driver:!partner||NET.seat===0};}
function pres(patch){Object.assign(NET.mine,patch);if(NET.r)NET.r.presence(patch).catch(()=>{});}
function throttled(){const n=performance.now();if(n-NET.last<50)return false;NET.last=n;return true;}
function netDrive(RL){if(!NET.online||!throttled())return;if(RL.driver)pres({h:[r2(car.x),r2(car.z),r2(car.y),r2(car.a),r2(car.vx),r2(car.vz),hearse.userData.flames[0].visible?1:0],ig:Math.round(integ)});else pres({nit:(k('ShiftLeft')||k('ShiftRight'))?1:0});}
function netCarry(){if(!NET.online||!throttled())return;pres({c:[pl[0].x,pl[0].z,pl[0].y,pl[1].x,pl[1].z,pl[1].y].map(r2),cp});}
function followDriver(dt){const q=P_(partner),h=q.h;if(!h)return;const k2=Math.min(1,dt*14);car.x+=(h[0]+h[4]*0.08-car.x)*k2;car.z+=(h[1]+h[5]*0.08-car.z)*k2;car.y+=(h[2]-car.y)*k2;
  let da=h[3]-car.a;da=Math.atan2(Math.sin(da),Math.cos(da));car.a+=da*k2;car.vx=h[4];car.vz=h[5];if(q.ig!=null)integ=q.ig;}
function followPl(p,i,dt){const c=P_(partner).c;if(!c)return;const k2=Math.min(1,dt*14),ox=p.x,oz=p.z;p.x+=(c[i*3]-p.x)*k2;p.z+=(c[i*3+1]-p.z)*k2;p.y+=(c[i*3+2]-p.y)*k2;
  p.vx=(p.x-ox)/Math.max(dt,1e-3);p.vz=(p.z-oz)/Math.max(dt,1e-3);p.fall=c[i*3+2]<-0.05;}
function teamsIn(ph){const m=new Map();for(const p of others()){const q=P_(p);if(typeof q.t!=='number'||q.t<0||q.t>3||q.t===NET.team||q.ph!==ph)continue;const cur=m.get(q.t);if(!cur||(ph==='drive'?(q.h&&!cur.h):q.s===0))m.set(q.t,q);}return m;}
function remoteHearses(dt){const m=teamsIn('drive');
  for(const[t,q]of m){const h=q.h;if(!Array.isArray(h)||h.length<7)continue;let R=NET.remote.get(t);
    if(!R){R={m:hearseModel(TEAMC[t]),x:h[0],z:h[1],y:0,a:h[3]};const s=tagSprite(t,'EQUIPE '+(t+1));s.position.y=9;R.m.add(s);city.add(R.m);NET.remote.set(t,R);}
    const k2=Math.min(1,dt*12);R.x+=(h[0]+h[4]*0.08-R.x)*k2;R.z+=(h[1]+h[5]*0.08-R.z)*k2;R.y+=(h[2]-R.y)*k2;let da=h[3]-R.a;da=Math.atan2(Math.sin(da),Math.cos(da));R.a+=da*k2;
    R.m.position.set(R.x,R.y,R.z);R.m.rotation.y=R.a;R.m.visible=true;R.m.userData.flames.forEach(f=>{f.visible=!!h[6];f.scale.set(1,0.7+rnd()*0.8,1);});for(const w of R.m.userData.wheels)w.w.rotation.x+=Math.hypot(h[4],h[5])*dt;}
  for(const[t,R]of NET.remote)if(!m.has(t))R.m.visible=false;}
function hitRemote(){const fx=Math.sin(car.a),fz=Math.cos(car.a);for(const R of NET.remote.values()){if(!R.m.visible||Math.abs(R.y-car.y)>3)continue;const gx=Math.sin(R.a),gz=Math.cos(R.a);
  for(const o1 of[2.4,-2.4])for(const o2 of[2.4,-2.4]){const dx=car.x+fx*o1-(R.x+gx*o2),dz=car.z+fz*o1-(R.z+gz*o2),d=Math.hypot(dx,dz);if(d>=4.4||d<1e-4)continue;
    const nx=dx/d,nz=dz/d;car.x+=nx*(4.4-d);car.z+=nz*(4.4-d);const vn=car.vx*nx+car.vz*nz;if(vn<0){car.vx-=1.6*vn*nx;car.vz-=1.6*vn*nz;}car.vx+=nx*5;car.vz+=nz*5;hurt(4,'BATIDA DE RABECÃO!');}}}
function carryOthers(dt){const m=teamsIn('carry');NET.othPos=[];
  for(const[t,q]of m){const c=q.c;if(!Array.isArray(c)||c.length<6)continue;let O=NET.oth.get(t);
    if(!O){O={a:person({tie:TEAMC[t],glasses:1}),b:person({tie:TEAMC[t],glasses:1}),cf:new THREE.Group(),p:c.slice(0,6)};O.cf.add(model(coffinParts(L-1.4)));for(const s of[O.a,O.b])s.armL.rotation.x=s.armR.rotation.x=-1.15;
      const s=tagSprite(t,'EQUIPE '+(t+1));s.position.y=3.2;O.cf.add(s);yard.add(O.a.g,O.b.g,O.cf);NET.oth.set(t,O);}
    const k2=Math.min(1,dt*12),mv=Math.hypot(c[0]-O.p[0],c[1]-O.p[1]);for(let i=0;i<6;i++)O.p[i]+=(c[i]-O.p[i])*k2;
    const[x0,z0,y0,x1,z1,y1]=O.p,mx=(x0+x1)/2,mz=(z0+z1)/2,sw=Math.sin(tt*11)*Math.min(1,mv*4)*0.6;
    O.a.g.position.set(x0,y0,z0);O.b.g.position.set(x1,y1,z1);O.a.g.rotation.y=Math.atan2(mx-x0,mz-z0);O.b.g.rotation.y=Math.atan2(mx-x1,mz-z1);
    for(const s of[O.a,O.b]){s.legL.rotation.x=sw;s.legR.rotation.x=-sw;}O.cf.position.set(mx,1.6+(y0+y1)/2,mz);O.cf.rotation.y=Math.atan2(x1-x0,z1-z0);
    O.a.g.visible=O.b.g.visible=O.cf.visible=true;NET.othPos.push([x0,z0],[x1,z1]);}
  for(const[t,O]of NET.oth)if(!m.has(t))O.a.g.visible=O.b.g.visible=O.cf.visible=false;}
function netMsg(t){$('netmsg').textContent=t;}
const seatOf=q=>typeof q.t==='number'&&q.t>=0&&q.t<4&&(q.s===0||q.s===1)?q.t*2+q.s:-1;
function takeSeat(t,s){NET.team=t;NET.seat=s;pres({t,s});lobbyDirty=true;}
function autoSeat(){const taken=new Set(others().map(p=>seatOf(P_(p))));for(let i=0;i<8;i++)if(!taken.has(i)){takeSeat(i>>1,i&1);return;}takeSeat(0,1);}
function renderLobby(){if(!NET.r)return;const occ={},me=myPeer();
  for(const p of everyone()){const s=seatOf(P_(p));if(s<0)continue;(occ[s]=occ[s]||[]).push(p);}
  const mine=occ[NET.team*2+NET.seat]||[];if(NET.team>=0&&mine.some(p=>!p.me&&p.peer<me)){autoSeat();return;}
  const sig=JSON.stringify(Object.entries(occ).map(([s,l])=>[s,l.map(p=>[P_(p).n,P_(p).ph,!!p.me])]));if(sig===NET.sig)return;NET.sig=sig;
  const box=$('teams');box.textContent='';
  for(let t=0;t<4;t++){const d=document.createElement('div');d.className='team';d.style.setProperty('--tc',TEAMH[t]);const h=document.createElement('h3');h.textContent='Equipe '+TEAMN[t];d.appendChild(h);
    for(let s=0;s<2;s++){const o=(occ[t*2+s]||[])[0],b=document.createElement('button');b.className='seat'+(o?(o.me?' me':''):' free');b.textContent=o?(String(P_(o).n||'Jogador').slice(0,14)+(o.me?' (você)':'')):'Vaga livre';
      const sm=document.createElement('small');sm.textContent=(s?'Copiloto · trás do caixão':'Motorista · frente do caixão')+(o&&P_(o).ph&&P_(o).ph!=='lobby'?' · na corrida':'');b.appendChild(sm);
      b.onclick=()=>{if(!o)takeSeat(t,s);};d.appendChild(b);}box.appendChild(d);}
  $('start').disabled=NET.team<0;}
function maxGo(){let m=0;for(const p of everyone()){const g=P_(p).go;if(typeof g==='number')m=Math.max(m,g);}return m;}
async function joinRoom(code){code=String(code||'').toLowerCase().trim();if(!/^sala-[a-z0-9]{3,12}$/.test(code)){netMsg('Código inválido. Use o formato sala-xxxxx.');return;}
  if(!NET.lobby){netMsg('Online indisponível nesta visualização.');return;}
  netMsg('Entrando na '+code+'…');try{NET.r=await NET.lobby.join(code);}catch(e){netMsg('Não deu pra entrar na sala ('+((e&&e.code)||'erro')+').');return;}
  NET.code=code;NET.online=true;try{if(location.hash!=='#'+code)location.hash=code;}catch(e){}
  const nick=($('nick').value||'').trim().slice(0,14)||'Coveiro '+(1+Math.floor(Math.random()*99));$('nick').value=nick;try{localStorage.setItem('dep-nick',nick);}catch(e){}
  NET.mine={};NET.team=-1;NET.seat=-1;NET.sig='';pres({n:nick,ph:'lobby',t:-1,s:-1});NET.r.onPeers(()=>{lobbyDirty=true;});
  NET.joinedAt=performance.now();NET.goSeen=maxGo();setTimeout(()=>{if(NET.online&&NET.team<0)autoSeat();},1500);showLobby();}
function showLobby(){state='lobby';cur=city;showHud(false,false);$('menu').hidden=true;$('result').hidden=true;$('lobby').hidden=false;
  $('lcode').textContent=NET.code.toUpperCase();$('llink').textContent=ART+'#'+NET.code;NET.sig='';lobbyDirty=true;pres({ph:'lobby',fin:null,h:null,c:null,nit:0});}
function leaveRoom(){try{NET.r&&NET.r.leave();}catch(e){}NET.r=null;NET.online=false;NET.team=-1;NET.code='';for(const R of NET.remote.values())R.m.visible=false;
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}$('lobby').hidden=true;$('menu').hidden=false;state='menu';netMsg('Crie uma sala ou cole o código que recebeu.');}
function startRace(){$('lobby').hidden=true;NET.myDr=0;NET.pdr=0;pres({ph:'drive',dr:0,fin:null,h:null,c:null,nit:0});startDrive();}
function renderBoard(){const el=$('board');if(!el)return;const tm=new Map();
  for(const p of everyone()){const q=P_(p);if(typeof q.t!=='number'||q.t<0||q.t>3||!q.ph||q.ph==='lobby')continue;const e=tm.get(q.t)||{t:q.t,names:[],fin:null,ph:q.ph,mine:false};e.names.push(String(q.n||'Jogador').slice(0,14));if(Array.isArray(q.fin))e.fin=q.fin;if(p.me)e.mine=true;if(q.ph==='carry'&&e.ph==='drive')e.ph='carry';tm.set(q.t,e);}
  const list=[...tm.values()].sort((a,b)=>(a.fin?a.fin[0]:1e9)-(b.fin?b.fin[0]:1e9));const sig=JSON.stringify(list);if(sig===el.dataset.sig)return;el.dataset.sig=sig;el.textContent='';
  list.forEach((e,i)=>{const li=document.createElement('li');li.style.setProperty('--tc',TEAMH[e.t]);if(e.mine)li.className='mine';const a=document.createElement('span');a.className='pos';a.textContent=e.fin?(i+1)+'º':'…';
    const b=document.createElement('span');b.textContent='Equipe '+TEAMN[e.t]+' · '+e.names.join(' + ');const c=document.createElement('span');c.className='t';c.textContent=e.fin?fmt(e.fin[0])+' · R$ '+e.fin[1]:(e.ph==='carry'?'carregando o caixão':'na estrada');li.append(a,b,c);el.appendChild(li);});}

/* ======================= FLOW ======================= */
let state='menu',cur=city,last=performance.now(),bannerT=0;
function fmt(s){return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');}
function pop(t){const d=document.createElement('div');d.textContent=t;$('pops').appendChild(d);setTimeout(()=>d.remove(),1300);}
function banner(t,s){$('banner').textContent='';const a=document.createElement('div');a.textContent=t;$('banner').appendChild(a);if(s){const b=document.createElement('div');b.style.cssText='font:800 20px Rubik,sans-serif;color:#fff7ea';b.textContent=s;$('banner').appendChild(b);}$('banner').style.opacity=1;bannerT=2;}
function showHud(v,gps){['tl','tr','bl'].forEach(i=>$(i).hidden=!v);$('gps').hidden=!gps;}
function startDrive(){city.remove(hearse);hearse=hearseModel(NET.online?TEAMC[Math.max(0,NET.team)]:0xffb320);city.add(hearse);resetDrive();cdT=3.2;cur=city;state='drive';$('menu').hidden=true;$('result').hidden=true;$('lobby').hidden=true;showHud(true,true);lastIcon='';routeT=0;
  $('phase').textContent=NET.online?'Corrida · Rabecão':'Fase 1 · Rabecão';$('b1l').textContent='Integridade do defunto';$('b2l').textContent='Nitro';banner('PREPARA','');}
function startCarry(){cur=yard;state='carry';cp=0;cTime=0;susp=0;dropsN=0;scandal=false;NET.myDr=0;NET.pdr=0;if(NET.online)pres({ph:'carry',dr:0,c:null,h:null});resetCarry();cpos.set(0,17,-15);showHud(true,false);fxg.clearRect(0,0,fxc.width,fxc.height);
  $('phase').textContent='Fase 2 · Cortejo';$('b1l').textContent='Tensão do caixão';$('b2l').textContent='Suspeita da família';banner('CHEGAMOS!','agora levem o caixão até a cova, juntos');}
function restartPhase(){if(state==='drive'&&!NET.online)startDrive();else if(state==='carry')resetCarry();}
function finish(){if(state==='result')return;state='result';showHud(false,false);
  const rows=[['Pagamento do contrato',1500],['Atraso na estrada ('+fmt(dTime)+')',-Math.round(Math.max(0,dTime-45)*10)],['Dano ao defunto ('+Math.round(100-integ)+'%)',-Math.round((100-integ)*6)],
    ['Demora no cortejo ('+fmt(cTime)+')',-Math.round(Math.max(0,cTime-50)*5)],['Quedas do caixão ('+dropsN+')',-dropsN*150],['Suspeita da família ('+Math.round(susp)+'%)',-Math.round(susp*8)]];
  const tot=Math.max(0,rows.reduce((a,r)=>a+r[1],0)),stars=tot>1200?5:tot>900?4:tot>600?3:tot>300?2:tot>0?1:0;
  const aw=[];if(integ<50)aw.push('Motorista do Ano: o Sr. Arlindo nunca viajou tanto');if(dropsN>=2)aw.push('Mãos de Manteiga: '+dropsN+' quedas');if(susp>70)aw.push('Novela das Oito: a família vai processar');if(!aw.length)aw.push('Profissionais! Ninguém percebeu nada');
  const c=$('rcard');c.innerHTML='<h1>Relatório<small>Família satisfeita: '+'★'.repeat(stars)+'☆'.repeat(5-stars)+'</small></h1><table>'+rows.map(r=>'<tr><td>'+r[0]+'</td><td>'+(r[1]>=0?'':'−')+'R$ '+Math.abs(r[1])+'</td></tr>').join('')+'<tr class="tot"><td>Total</td><td>R$ '+tot+'</td></tr></table>'+aw.map(a=>'<div class="award">'+a+'</div>').join('')+
    (NET.online?'<h1 style="font-size:24px;margin-top:18px">Corrida</h1><ol class="board" id="board"></ol><button id="again">Voltar ao lobby</button>':'<p></p><button id="again">Novo enterro</button>');
  $('result').hidden=false;if(NET.online){pres({ph:'done',fin:[Math.round((dTime+cTime)*10)/10,tot]});renderBoard();$('again').onclick=showLobby;}else $('again').onclick=startDrive;}
$('go').onclick=()=>{if(NET.online)leaveRoom();startDrive();};
$('mk').onclick=()=>{const a='abcdefghjkmnpqrstuvwxyz23456789';let s='sala-';for(let i=0;i<5;i++)s+=a[Math.floor(Math.random()*a.length)];$('code').value=s;joinRoom(s);};
$('join').onclick=()=>joinRoom($('code').value);
$('code').addEventListener('keydown',e=>{if(e.key==='Enter')joinRoom($('code').value);});
$('start').onclick=()=>{if(NET.team<0)return;pres({go:Math.max(maxGo()+1,Date.now())});};
$('leave').onclick=leaveRoom;
$('copy').onclick=()=>{const t=ART+'#'+NET.code,b=$('copy');try{navigator.clipboard.writeText(t).then(()=>{b.textContent='Copiado!';setTimeout(()=>b.textContent='Copiar link',1500);},()=>{b.textContent='Selecione e copie';});}catch(e){b.textContent='Selecione e copie';}};
try{$('nick').value=localStorage.getItem('dep-nick')||'';}catch(e){}
$('mk').disabled=$('join').disabled=true;
(()=>{const r=window.UD_ROOM||null;NET.lobby=r;$('mk').disabled=$('join').disabled=!r;
  netMsg(r?'Crie uma sala ou cole o código que recebeu.':'Online indisponível: não foi possível carregar o servidor de salas.');
  const h=(location.hash||'').slice(1);if(r&&/^sala-[a-z0-9]{3,12}$/.test(h)){$('code').value=h;joinRoom(h);}})();
addEventListener('hashchange',()=>{const h=(location.hash||'').slice(1);if(NET.lobby&&state==='menu'&&/^sala-[a-z0-9]{3,12}$/.test(h)&&h!==NET.code){$('code').value=h;joinRoom(h);}});
let uiT=0;
resetDrive();
function loop(now){const dt=Math.min(0.033,(now-last)/1000);last=now;
  if(state==='drive')updDrive(dt);else if(state==='carry')updCarry(dt);
  else if(cur===city){updTraffic(dt);const t=now/14000;cam.position.set(SZ/2+Math.cos(t)*300,170,SZ/2+Math.sin(t)*300);cam.lookAt(SZ/2,0,SZ/2);cam.fov=55;cam.updateProjectionMatrix();sun(city,SZ/2,SZ/2);hearse.position.set(car.x,0,car.z);}
  if(state==='lobby'){const g=maxGo();if(performance.now()-NET.joinedAt<2500)NET.goSeen=Math.max(NET.goSeen,g);else if(g>NET.goSeen){NET.goSeen=g;if(NET.team>=0)startRace();}}
  uiT-=dt;if(uiT<=0){uiT=0.4;if(state==='lobby'&&lobbyDirty){lobbyDirty=false;renderLobby();}if(state==='result'&&NET.online)renderBoard();}
  if(bannerT>0){bannerT-=dt;if(bannerT<=0)$('banner').style.opacity=0;}
  ren.render(cur,cam);requestAnimationFrame(loop);}
requestAnimationFrame(loop);
}
