{
const $=id=>document.getElementById(id);
const ren=new THREE.WebGLRenderer({canvas:$('c'),antialias:true,powerPreference:'high-performance'});
ren.setPixelRatio(Math.min(devicePixelRatio,1.75));ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;
const cam=new THREE.PerspectiveCamera(64,1,0.3,4600);
const fxc=$('fx'),fxg=fxc.getContext('2d');
function resize(){ren.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();fxc.width=innerWidth;fxc.height=innerHeight;}
addEventListener('resize',resize);resize();
const keys={};
addEventListener('keydown',e=>{keys[e.code]=true;if(/Arrow|Space/.test(e.code)&&state!=='menu')e.preventDefault();if(e.code==='Escape'||(e.code==='KeyP'&&!e.repeat)){if(!e.repeat)pauseGame(!PAUSED);return;}if(PAUSED)return;if(e.code==='KeyR')restartPhase();if(e.code==='KeyH'&&!e.repeat&&/drive|carry|garage/.test(state))horn();if(e.code==='KeyM'&&!e.repeat&&!/INPUT/.test((e.target&&e.target.tagName)||''))toggleMute();if(e.code==='KeyG'){graphViz.visible=!graphViz.visible;}});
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
// geometria agrupada por material E por região (pedaços de CHK m): o que está longe/fora da tela nem é desenhado
const BK=new Map(),CHK=500,CHM=[];
function put(mat,geo,col,x,y,z,ry,rx,rz,s){const g=xf(geo,col,x,y,z,ry,rx,rz,s),ck=mat.fog===false?'*':Math.floor(x/CHK)+','+Math.floor(z/CHK);let m=BK.get(mat);if(!m)BK.set(mat,m=new Map());let a=m.get(ck);if(!a)m.set(ck,a=[]);a.push(g);}
const V=(geo,col,x,y,z,ry,rx,rz,s)=>put(MV,geo,col,x,y,z,ry,rx,rz,s);
function putR(mat,geo,col,bx,by,bz,ry,lx,ly,lz){V;put(mat,geo,col,bx+lx*Math.cos(ry)+lz*Math.sin(ry),by+ly,bz-lx*Math.sin(ry)+lz*Math.cos(ry),ry);}
function flush(sc,cull){for(const[mat,mm]of BK)for(const gs of mm.values()){const g=merge(gs),m=new THREE.Mesh(g,mat);m.castShadow=!noShadow.has(mat);m.receiveShadow=true;sc.add(m);
  if(cull&&mat.fog!==false){const b=g.boundingSphere;CHM.push({m,x:b.center.x,z:b.center.z,r:b.radius});}}BK.clear();}
// esconde pedaços que estão além da neblina (eles seriam desenhados mesmo invisíveis)
function updCull(sc){const f=sc.fog?sc.fog.far+40:1e9,x=cam.position.x,z=cam.position.z;for(const c of CHM)c.m.visible=Math.hypot(c.x-x,c.z-z)-c.r<f;for(const m of FARL)m.visible=Math.hypot(m.position.x-x,m.position.z-z)<f;}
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
const FARL=[];
function sign(sc,t,w,h,x,y,z,ry,sub){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:textTex(t,'#2a1838','#ffb320',sub),fog:true}));m.position.set(x,y,z);m.rotation.y=ry;sc.add(m);if(sc!==yard)FARL.push(m);return m;}

/* ---------- models ---------- */
const GLASS=0x8fc6e8;
const VAN0={body:0xf4efe4,acc:0xffb320,rim:0xc9c9d4,roof:0,spoiler:0,decal:0,horn:0,kind:0};
function vanCfg(o){const c={...VAN0};if(o&&typeof o==='object')for(const k2 in VAN0){const v=o[k2];if(typeof v==='number'&&isFinite(v))c[k2]=clamp(Math.floor(v),0,/body|acc|rim/.test(k2)?0xffffff:k2==='kind'?3:4);}return c;}
const SET=(()=>{let s={};try{s=JSON.parse(localStorage.getItem('ud-set')||'{}')||{};}catch(e){}return{mode:['expressa','corrida','livre','policia'].includes(s.mode)?s.mode:'manual',stars:s.stars==null?3:clamp(s.stars|0,1,5),bots:s.bots==null?2:clamp(s.bots|0,0,3),diff:s.diff==null?1:clamp(s.diff|0,0,2),van:vanCfg(s.van)};})();
function saveSet(){try{localStorage.setItem('ud-set',JSON.stringify(SET));}catch(e){}}
let MODE='manual';const XP=()=>MODE==='expressa';
function vanModel(cfg){cfg=vanCfg(typeof cfg==='number'?{acc:cfg}:cfg);return cfg.kind?vehModel(cfg):vanBody(cfg);}
function vanBody(cfg){const tc=cfg.acc,g=new THREE.Group();g.rotation.order='YXZ';
  const Wt=cfg.body,D=0x23202b,C=0xd6d6e0,p=[[BX(4.3,0.9,9.6),D,0,0.95,0],[BX(4.3,3.4,6.6),Wt,0,3.0,-1.3],[BX(4.2,2.4,2.8),Wt,0,2.25,3.4],[BX(3.75,1.15,0.15),GLASS,0,2.75,4.78,0,-0.28],
    [BX(4.26,0.95,1.5),GLASS,0,2.8,3.6],[BX(4.36,0.55,6.62),tc,0,2.15,-1.3],[BX(4.36,0.18,6.62),tc,0,4.55,-1.3],[BX(4.24,0.3,2.82),tc,0,1.55,3.4],
    [BX(4.36,1.5,1.5),0xc8935a,0,3.3,-0.2],[BX(4.38,0.2,1.55),0xe9d3a6,0,3.62,-0.2],[BX(4.38,1.52,0.22),0xe9d3a6,0,3.3,-0.2],
    [BX(3.9,3.0,0.05),0x2a2433,0,3.0,-4.62],[BX(0.12,0.2,6),0x333333,-1.9,4.82,-1.3],[BX(0.12,0.2,6),0x333333,1.9,4.82,-1.3],
    [BX(4.5,0.35,0.45),C,0,0.62,4.85],[BX(4.5,0.35,0.45),C,0,0.62,-4.85],[BX(3,0.6,0.12),D,0,1.3,4.82],
    [BX(0.75,0.35,0.1),0xfff3b0,-1.55,1.35,4.84],[BX(0.75,0.35,0.1),0xfff3b0,1.55,1.35,4.84],[BX(0.6,0.4,0.1),0xff3344,-1.6,1.05,-4.84],[BX(0.6,0.4,0.1),0xff3344,1.6,1.05,-4.84],
    [BX(0.5,0.3,0.4),D,-2.25,2.75,4.2],[BX(0.5,0.3,0.4),D,2.25,2.75,4.2]];
  // teto: giroflex, sirene, alto-falantes, antena, caixa gigante
  if(cfg.roof===0)p.push([BX(1.8,0.32,0.6),0xff8a1f,0,3.6,3.1]);
  else if(cfg.roof===1)p.push([BX(3.4,0.3,0.7),0x2b2b35,0,3.6,3.1],[BX(1.5,0.42,0.62),0xff3344,-0.8,3.9,3.1],[BX(1.5,0.42,0.62),0x3a8ed8,0.8,3.9,3.1]);
  else if(cfg.roof===2)for(const x of[-1,1])p.push([CO(0.75,1.6,10),0xd6d6e0,x,4.25,3.0,0,Math.PI/2],[CY(0.12,0.12,0.8,6),D,x,3.75,2.6]);
  else if(cfg.roof===3)p.push([CY(0.06,0.06,5,5),0x2b2b35,1.6,5.9,3.6],[BX(0.06,1.1,1.7),tc,1.6,7.8,2.8],[SPH(0.2,6,4),0xffd23f,1.6,8.5,3.6]);
  else p.push([BX(4.5,2.6,4.6),0xc8935a,0,6.7,-1.6],[BX(4.56,0.4,1.2),0xe9d3a6,0,6.7,-1.6],[BX(1.6,1.0,0.06),0xfff7ea,0,6.9,0.73],[BX(1,0.25,0.07),0xff4d5e,0,7.1,0.76]);
  if(cfg.spoiler)p.push([BX(4.6,0.18,1.1),tc,0,5.45,-4.45,0,0.12],[BX(0.22,0.75,0.6),D,-1.7,5.0,-4.4],[BX(0.22,0.75,0.6),D,1.7,5.0,-4.4],[BX(0.2,1.1,1.3),tc,-2.3,5.6,-4.45],[BX(0.2,1.1,1.3),tc,2.3,5.6,-4.45]);
  if(cfg.decal===1)for(const x of[-0.55,0.55])p.push([BX(0.5,0.06,2.82),tc,x,3.48,3.4],[BX(0.5,0.36,0.06),tc,x,1.3,4.84]);
  else if(cfg.decal===2)for(const s of[-1,1])[[0xff4d5e,2.0,-0.5],[0xff8a1f,2.55,-1.1],[0xffd23f,3.1,-1.7]].forEach(([c,y,z],q)=>{p.push([BX(0.06,0.42,3.6-q*0.6),c,s*2.17,y,z+1.2,0,0.3]);p.push([BX(0.06,0.32,1.6),c,s*2.17,y-0.2,z-1.3,0,-0.45]);});
  else if(cfg.decal===3)for(const s of[-1,1])for(const[y,z]of[[2.0,-3.6],[3.5,-2.6],[2.4,-1.6],[3.7,-0.2],[2.0,1.0],[3.2,1.2]])p.push([CY(0.42,0.42,0.06,12),z>0&&y>3?0xfff7ea:tc,s*2.17,y,z,0,0,Math.PI/2]);
  g.add(model(p));g.children[0].castShadow=true;
  const cg=model([[BX(1.6,1.0,1.6),0xc8935a,-0.95,0.5,-0.6],[BX(1.3,0.85,1.3),0xb7864a,0.9,0.43,-1.9],[BX(1.1,0.8,1.2),0xd9a66b,-0.7,1.4,-0.5],[BX(1.2,0.9,1.0),0xd9a66b,1.0,0.45,0.4],
    [BX(4.0,0.08,0.14),tc,0,1.02,-0.6],[BX(4.0,0.08,0.14),tc,0,0.9,0.4],[BX(0.9,0.6,0.9),0xff4d5e,0.95,1.2,-1.8]]);cg.position.set(0,4.8,-1.3);cg.userData.y=4.8;cg.castShadow=true;cg.visible=cfg.roof!==4;g.add(cg);g.userData.cargo=cg;
  const doors=[];for(const s of[-1,1]){const piv=new THREE.Group();piv.position.set(s*2.12,3.0,-4.7);const d=model([[BX(2.1,3.3,0.1),Wt,-s*1.05,0,0],[BX(2.12,0.5,0.12),tc,-s*1.05,-0.85,0],[BX(0.1,0.5,0.14),0x888888,-s*1.9,0,0]]);d.castShadow=true;piv.add(d);g.add(piv);doors.push({piv,s});}
  g.userData.doors=doors;
  const wheels=[];for(const[x,z]of[[-2.05,3.05],[2.05,3.05],[-2.05,-3.05],[2.05,-3.05]]){const piv=new THREE.Group();piv.position.set(x,0.95,z);const w=model([[CY(0.95,0.95,0.7,12),0x121214,0,0,0,0,0,Math.PI/2],[CY(0.5,0.5,0.74,8),cfg.rim,0,0,0,0,0,Math.PI/2],[BX(0.76,0.16,0.7),darker(cfg.rim,0.35),0,0,0]]);w.castShadow=true;piv.add(w);g.add(piv);wheels.push({piv,w,front:z>0});}
  g.userData.wheels=wheels;g.userData.sig=JSON.stringify(cfg);
  const fl=[];for(const x of[-1.2,1.2]){const f=new THREE.Mesh(CO(0.35,1.8,6),new THREE.MeshBasicMaterial({color:0xff8a1f}));f.rotation.x=-Math.PI/2;f.position.set(x,0.75,-5.8);f.visible=false;g.add(f);fl.push(f);}
  g.userData.flames=fl;return g;}
// tipos de veículo: 0 van, 1 esportivo, 2 camionete, 3 moto (todos com as mesmas opções de garagem)
const VKN=['Van','Esportivo','Camionete','Moto'];
const VP=[{acc:42,top:74,bo:108,turn:2.1,grip:7,len:2.4,cr:2.2,dmg:1,cam:1,yb:5},{acc:54,top:88,bo:122,turn:2.35,grip:8.5,len:2.2,cr:2.1,dmg:1.15,cam:0.9,yb:3},
  {acc:46,top:79,bo:112,turn:2.0,grip:6.6,len:2.5,cr:2.2,dmg:0.7,cam:1,yb:4},{acc:58,top:84,bo:116,turn:2.9,grip:9.5,len:1.5,cr:1.3,dmg:1.3,cam:0.82,yb:3}];
const vp=()=>VP[myCfg().kind]||VP[0];
// acessórios de teto, numa altura y e posição z, com escala k
function roofParts(cfg,y,z,k=1){const tc=cfg.acc,D=0x23202b,p=[];
  if(cfg.roof===0)p.push([BX(1.6*k,0.32,0.6*k),0xff8a1f,0,y+0.16,z]);
  else if(cfg.roof===1)p.push([BX(3*k,0.3,0.7*k),0x2b2b35,0,y+0.15,z],[BX(1.35*k,0.42,0.62*k),0xff3344,-0.72*k,y+0.45,z],[BX(1.35*k,0.42,0.62*k),0x3a8ed8,0.72*k,y+0.45,z]);
  else if(cfg.roof===2)for(const x of[-0.9*k,0.9*k])p.push([CO(0.65*k,1.4*k,10),0xd6d6e0,x,y+0.7,z,0,Math.PI/2],[CY(0.1,0.1,0.6,6),D,x,y+0.25,z-0.3]);
  else if(cfg.roof===3)p.push([CY(0.06,0.06,4.5*k,5),0x2b2b35,1.2*k,y+2.25*k,z],[BX(0.06,1*k,1.5*k),tc,1.2*k,y+3.8*k,z-0.75*k],[SPH(0.2,6,4),0xffd23f,1.2*k,y+4.5*k,z]);
  return p;}
function decalParts(cfg,sx,y0,y1,z0,z1,top){const tc=cfg.acc,p=[],L=z1-z0,zm=(z0+z1)/2;
  if(cfg.decal===1){for(const x of[-0.5,0.5])p.push([BX(0.45,0.06,L),tc,x,top+0.02,zm]);}
  else if(cfg.decal===2)for(const s of[-1,1])[[0xff4d5e,y0+0.15,0],[0xff8a1f,(y0+y1)/2,-0.4],[0xffd23f,y1-0.1,-0.8]].forEach(([c,y,dz])=>p.push([BX(0.06,0.3,L*0.55),c,s*sx,y,z0+L*0.35+dz,0,0.25]));
  else if(cfg.decal===3)for(const s of[-1,1])for(let q=0;q<3;q++)p.push([CY(0.3,0.3,0.06,12),q%2?0xfff7ea:tc,s*sx,(y0+y1)/2+(q%2?0.15:-0.15),z0+L*(0.25+q*0.25),0,0,Math.PI/2]);
  return p;}
function wheelSet(g,cfg,list,r,w){const wheels=[];for(const[x,z,front]of list){const piv=new THREE.Group();piv.position.set(x,r,z);
    const m=model([[CY(r,r,w,12),0x121214,0,0,0,0,0,Math.PI/2],[CY(r*0.52,r*0.52,w+0.04,8),cfg.rim,0,0,0,0,0,Math.PI/2],[BX(w+0.06,r*0.17,r*0.74),darker(cfg.rim,0.35),0,0,0]]);m.castShadow=true;piv.add(m);g.add(piv);wheels.push({piv,w:m,front});}
  g.userData.wheels=wheels;}
function flamesAt(g,pts){const fl=[];for(const[x,y,z]of pts){const f=new THREE.Mesh(CO(0.3,1.6,6),new THREE.MeshBasicMaterial({color:0xff8a1f}));f.rotation.x=-Math.PI/2;f.position.set(x,y,z);f.visible=false;g.add(f);fl.push(f);}g.userData.flames=fl;}
function cargoBox(g,y,z,tc,s=1){const cg=model([[BX(1.3*s,0.9*s,1.3*s),0xc8935a,-0.5*s,0.45*s,0],[BX(1.1*s,0.8*s,1.1*s),0xd9a66b,0.65*s,0.4*s,0.2*s],[BX(2.5*s,0.08,0.14),tc,0,0.92*s,0],[BX(0.7*s,0.5*s,0.7*s),0xff4d5e,0.55*s,1.05*s,0.1*s]]);
  cg.position.set(0,y,z);cg.userData.y=y;cg.castShadow=true;g.add(cg);g.userData.cargo=cg;return cg;}
function vehModel(cfg){const k=cfg.kind,B=cfg.body,tc=cfg.acc,D=0x23202b,C=0xd6d6e0,g=new THREE.Group();g.rotation.order='YXZ';let p;
  if(k===1){// esportivo: baixo, em cunha, com aerofólio grande opcional
    p=[[BX(4.2,0.75,9.2),B,0,0.85,0],[BX(4.0,0.5,3.0),B,0,1.3,2.9,0,0.12],[BX(3.5,0.85,3.6),B,0,1.62,-0.7],[BX(3.3,0.78,0.12),GLASS,0,1.65,1.12,0,-0.5],[BX(3.56,0.6,3.0),GLASS,0,1.66,-0.7],[BX(3.2,0.6,0.12),GLASS,0,1.6,-2.5,0,0.45],
      [BX(4.3,0.22,9.3),D,0,0.42,0],[BX(4.4,0.16,1.2),tc,0,0.4,4.55],[BX(4.28,0.18,7.2),tc,0,0.8,0],[BX(3.4,0.3,0.4),D,0,0.75,-4.62],
      [BX(1.1,0.22,0.1),0xfff3b0,-1.45,1.0,4.62],[BX(1.1,0.22,0.1),0xfff3b0,1.45,1.0,4.62],[BX(3.8,0.18,0.1),0xff3344,0,1.05,-4.62],[CY(0.18,0.18,0.3,8),0x8f8a99,-0.6,0.6,-4.7,0,Math.PI/2],[CY(0.18,0.18,0.3,8),0x8f8a99,0.6,0.6,-4.7,0,Math.PI/2]];
    p.push(...roofParts(cfg,2.05,-0.7,0.8));if(cfg.roof===4)p.push([BX(3.3,1.6,3.2),0xc8935a,0,2.85,-0.8],[BX(3.36,0.3,0.9),0xe9d3a6,0,2.85,-0.8]);
    if(cfg.spoiler)p.push([BX(4.4,0.16,1.0),tc,0,2.2,-4.1,0,0.1],[BX(0.2,0.9,0.5),D,-1.5,1.7,-4.1],[BX(0.2,0.9,0.5),D,1.5,1.7,-4.1],[BX(0.15,0.7,1.1),tc,-2.2,2.3,-4.1],[BX(0.15,0.7,1.1),tc,2.2,2.3,-4.1]);
    p.push(...decalParts(cfg,2.12,0.6,1.15,-3.8,4.2,1.22));g.add(model(p));wheelSet(g,cfg,[[-2.0,3.05,1],[2.0,3.05,1],[-2.0,-2.9,0],[2.0,-2.9,0]],0.82,0.75);cargoBox(g,2.06,-0.8,tc,0.75);
    g.userData.cargo.visible=cfg.roof!==4&&cfg.roof!==3;flamesAt(g,[[-0.6,0.6,-5.6],[0.6,0.6,-5.6]]);}
  else if(k===2){// camionete: cabine alta e caçamba aberta com as caixas
    p=[[BX(4.4,0.8,10),D,0,1.1,0],[BX(4.4,1.5,3.0),B,0,2.1,3.4],[BX(4.3,2.4,3.6),B,0,2.9,0.6],[BX(3.9,1.0,0.12),GLASS,0,3.4,2.45,0,-0.3],[BX(4.36,0.9,2.6),GLASS,0,3.45,0.6],
      [BX(4.4,1.3,0.3),B,0,2.1,-4.8],[BX(0.3,1.3,5.2),B,-2.05,2.1,-2.3],[BX(0.3,1.3,5.2),B,2.05,2.1,-2.3],[BX(3.8,0.2,5.2),0x3a3540,0,1.55,-2.3],[BX(4.46,0.35,10),tc,0,1.6,-0.6],
      [BX(4.6,0.5,0.5),C,0,1.1,4.95],[BX(3.4,0.8,0.12),D,0,2.0,4.93],[BX(0.8,0.4,0.1),0xfff3b0,-1.55,2.25,4.93],[BX(0.8,0.4,0.1),0xfff3b0,1.55,2.25,4.93],[BX(0.5,0.6,0.1),0xff3344,-1.85,2.2,-4.96],[BX(0.5,0.6,0.1),0xff3344,1.85,2.2,-4.96],
      [BX(0.4,0.3,0.4),D,-2.35,3.3,1.9],[BX(0.4,0.3,0.4),D,2.35,3.3,1.9]];
    p.push(...roofParts(cfg,4.1,0.6,1));if(cfg.roof===4)p.push([BX(3.9,2.4,4.6),0xc8935a,0,3.4,-2.3],[BX(3.95,0.4,1.2),0xe9d3a6,0,3.4,-2.3]);
    if(cfg.spoiler)p.push([BX(0.25,2.0,0.25),D,-1.9,3.6,-0.9],[BX(0.25,2.0,0.25),D,1.9,3.6,-0.9],[BX(4.0,0.25,0.25),D,0,4.6,-0.9],[BX(0.8,0.5,0.4),0xfff3b0,-0.9,4.95,-0.9],[BX(0.8,0.5,0.4),0xfff3b0,0.9,4.95,-0.9]);
    p.push(...decalParts(cfg,2.21,1.7,2.6,-4.6,4.6,4.12));g.add(model(p));wheelSet(g,cfg,[[-2.1,3.3,1],[2.1,3.3,1],[-2.1,-3.1,0],[2.1,-3.1,0]],1.1,0.85);cargoBox(g,1.65,-2.4,tc,1);
    g.userData.cargo.visible=cfg.roof!==4;flamesAt(g,[[-1.3,0.9,-5.6],[1.3,0.9,-5.6]]);}
  else{// moto de entrega com baú e piloto
    p=[[BX(0.5,0.5,2.6),D,0,1.0,0],[BX(0.8,0.6,1.3),B,0,1.55,0.5],[BX(0.7,0.25,1.2),0x23202b,0,1.62,-0.5],[BX(0.9,0.3,0.9),tc,0,1.2,1.3,0,-0.3],[BX(0.12,1.0,0.12),C,0,1.6,1.55,0,-0.35],
      [BX(1.2,0.1,0.1),D,0,2.15,1.35],[BX(0.6,0.3,0.1),0xfff3b0,0,1.75,1.75],[BX(0.4,0.2,0.1),0xff3344,0,1.25,-1.9],[CY(0.1,0.1,1.3,6),0x8f8a99,0.35,0.75,-1.0,0,Math.PI/2],
      [BX(1.5,1.3,1.4),B,0,2.35,-1.45],[BX(1.54,0.3,1.44),tc,0,2.3,-1.45],[BX(0.9,0.5,0.06),0xfff7ea,0,2.45,-0.73]];
    if(cfg.spoiler)p.push([BX(0.8,0.7,0.08),GLASS,0,2.4,1.55,0,-0.4]);if(cfg.decal)p.push([BX(0.84,0.1,1.32),cfg.decal===2?0xff8a1f:cfg.decal===3?0xfff7ea:tc,0,1.86,0.5]);
    p.push(...roofParts(cfg,3.0,-1.45,0.45));if(cfg.roof===4)p.push([BX(1.9,1.4,1.8),0xc8935a,0,3.7,-1.45],[BX(1.94,0.3,0.6),0xe9d3a6,0,3.7,-1.45]);
    g.add(model(p));wheelSet(g,cfg,[[0,1.6,1],[0,-1.5,0]],0.72,0.36);
    const rd=person({shirt:tc,suit:0x34405a,cap:B,badge:1});rd.g.scale.setScalar(0.82);rd.g.position.set(0,0.85,-0.35);rd.legL.rotation.x=rd.legR.rotation.x=-1.25;rd.armL.rotation.x=rd.armR.rotation.x=-1.2;rd.g.rotation.x=0.18;g.add(rd.g);
    const cg=new THREE.Group();cg.position.set(0,0,0);cg.userData.y=0;g.add(cg);g.userData.cargo=cg;flamesAt(g,[[0.35,0.75,-1.9]]);}
  g.children.forEach(c=>c.castShadow=true);g.userData.doors=[];g.userData.sig=JSON.stringify(cfg);g.userData.kind=k;return g;}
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
const SPH=(r,w=12,h=9)=>cache('s'+r+','+w+','+h,()=>new THREE.SphereGeometry(r,w,h));
const DOME=r=>cache('d'+r,()=>new THREE.SphereGeometry(r,16,8,0,Math.PI*2,0,Math.PI/2));
const TOR=(r,t,arc=Math.PI*2)=>cache('t'+r+','+t+','+arc,()=>new THREE.TorusGeometry(r,t,6,14,arc));
const MP=new THREE.MeshLambertMaterial({vertexColors:true});
const modelP=parts=>new THREE.Mesh(merge(parts.map(p=>xf(...p))),MP);
// boneco arredondado: cabeça grande, olhos com brilho, bochechas e sorriso
function person(o){const g=new THREE.Group(),suit=o.suit||0x1c1c24,top=o.shirt||suit,sk=o.skin||0xf1c7a0,hr=o.hair||0x2b1a10,Z=[1,1,0.8];
  const leg=x=>{const l=modelP([[SPH(0.17,10,7),suit,0,0,0],[CY(0.17,0.14,0.84,10),suit,0,-0.42,0],[SPH(0.19,10,7),o.shoe||0x22222c,0,-0.88,0.09,0,0,0,[1,0.62,1.5]]]);l.position.set(x,1.02,0);g.add(l);return l;};
  const arm=x=>{const a=modelP([[SPH(0.16,10,7),top,0,0,0],[CY(0.145,0.12,0.72,10),top,0,-0.38,0],[SPH(0.145,10,7),sk,0,-0.82,0]]);a.position.set(x,1.98,0);g.add(a);return a;};
  const p=[[CY(0.4,0.45,0.82,16),top,0,1.6,0,0,0,0,Z],[SPH(0.4,16,10),top,0,1.99,0,0,0,0,[1.12,0.5,0.82]],[CY(0.46,0.44,0.32,16),suit,0,1.1,0,0,0,0,Z],[SPH(0.44,14,8),suit,0,0.98,0,0,0,0,[1,0.45,0.8]],
    [CY(0.47,0.47,0.09,16),darker(suit,0.35),0,1.25,0,0,0,0,Z],[CY(0.13,0.15,0.22,10),sk,0,2.2,0],
    [SPH(0.52,18,14),sk,0,2.7,0,0,0,0,[1,0.96,0.94]],[SPH(0.11,8,6),sk,-0.5,2.66,0],[SPH(0.11,8,6),sk,0.5,2.66,0],
    [SPH(0.085,10,8),0x1b1b24,-0.18,2.74,0.43,0,0,0,[1,1.25,0.7]],[SPH(0.085,10,8),0x1b1b24,0.18,2.74,0.43,0,0,0,[1,1.25,0.7]],[SPH(0.03,6,4),0xffffff,-0.15,2.79,0.49],[SPH(0.03,6,4),0xffffff,0.21,2.79,0.49],
    [SPH(0.1,8,6),0xff8f86,-0.31,2.58,0.37,0,0,0,[1,0.6,0.5]],[SPH(0.1,8,6),0xff8f86,0.31,2.58,0.37,0,0,0,[1,0.6,0.5]],[SPH(0.065,8,6),darker(sk,0.08),0,2.66,0.49],
    [TOR(0.1,0.026,Math.PI),0x7a2e2e,0,2.55,0.45,0,0,Math.PI],
    [BX(0.17,0.04,0.05),darker(hr,0.1),-0.18,2.91,0.45,0,0,0.12],[BX(0.17,0.04,0.05),darker(hr,0.1),0.18,2.91,0.45,0,0,-0.12]];
  if(!o.cap)p.push([DOME(0.555),hr,0,2.72,-0.03,0,-0.32]);
  if(o.long||o.dress)p.push([SPH(0.5,14,10),hr,0,2.5,-0.14,0,0,0,[1.06,1.15,0.78]],[SPH(0.2,10,7),hr,0,2.95,-0.42]);else if(!o.cap)p.push([SPH(0.5,14,10),hr,0,2.64,-0.1,0,0,0,[1.04,0.85,0.85]]);
  if(o.dress)p.push([CY(0.42,0.74,1.0,16),suit,0,0.78,0]);
  if(o.cap)p.push([DOME(0.565),o.cap,0,2.98,-0.03,0,-0.18],[CY(0.36,0.36,0.05,16),o.cap,0,3.02,0.52,0,-0.12,0,[1,1,1.25]],[SPH(0.07,8,6),lighter(o.cap,0.4),0,3.54,-0.12],[CY(0.555,0.56,0.14,18),o.cap,0,2.97,-0.03],[SPH(0.5,14,10),hr,0,2.6,-0.16,0,0,0,[1,0.7,0.7]]);
  if(o.badge)p.push([CY(0.13,0.13,0.05,12),0xfff7ea,0.22,1.82,0.35,0,Math.PI/2],[CY(0.08,0.08,0.06,10),0xc8935a,0.22,1.82,0.37,0,Math.PI/2]);
  if(o.glasses)p.push([TOR(0.13,0.025),0x1b1b24,-0.18,2.74,0.46],[TOR(0.13,0.025),0x1b1b24,0.18,2.74,0.46],[BX(0.1,0.03,0.03),0x1b1b24,0,2.76,0.47]);
  if(o.bag)p.push([BX(0.5,0.55,0.25),o.bag,0.58,1.1,0.05],[TOR(0.14,0.025,Math.PI),o.bag,0.58,1.4,0.05]);
  const body=modelP(p);g.add(body);g.children.forEach(c=>c.castShadow=true);
  return{g,legL:o.dress?null:leg(-0.21),legR:o.dress?null:leg(0.21),armL:arm(-0.56),armR:arm(0.56)};}

/* ======================= PHASE 1: CITY ======================= */
const P=100,W=26,N=20,SZ=N*P,A=8,SW=5;
const city=setupScene('#5fb6f0','#ffd9b0',170,620);
const BCOL=[0xe8746a,0xf2c14e,0x6cc3b0,0x8e7dd6,0xf3e9d8,0x5aa0e0,0xd96aa7,0xa7d36b,0xf49d6e,0x9ad1e6,0xc9b8f0,0xe9a6a6];
const SHOP=[0x3d2f4f,0x5b3b2e,0x2f4b4b,0x6b2d3c,0x334466,0x48364f];
const AWN=[0xe63946,0x2a9d8f,0xffb703,0x8338ec,0xfb8500,0x06d6a0,0xff6b9a];
const ASPH=0x34313d,SIDE=0xcac1b5,LINE=0xf4efe4,YEL=0xf2c14e;
const solids=[],CG=new Map();
const cgk=(x,z)=>Math.floor(x/20)+','+Math.floor(z/20);
function addCircle(x,z,r,h=99){const c={x,z,r,h},k2=cgk(x,z);if(!CG.has(k2))CG.set(k2,[]);CG.get(k2).push(c);}
function nearCircles(x,z){const out=[],gx=Math.floor(x/20),gz=Math.floor(z/20);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=CG.get((gx+a)+','+(gz+b));if(l)for(const c of l)out.push(c);}return out;}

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
function alley(ax,c,a0,a1){const pt=(u,v)=>ax==='x'?[u,v]:[v,u],R=ax==='x'?0:Math.PI/2;
  const P2=(geo,col,u,y,v,ry=0)=>{const[x,z]=pt(u,v);V(geo,col,x,y,z,ry+R);};
  for(let n=0;n<2;n++){const u=a0+10+rnd()*(a1-a0-20),side=rnd()<0.5?-1:1,v=c+side*(A/2-0.85);P2(BX(3,1.8,1.6),0x2f6b3a,u,1.2,v);P2(BX(3.1,0.2,1.7),0x245430,u,2.2,v);
    const[x,z]=pt(u,v);const[hx,hz]=ax==='x'?[1.6,0.85]:[0.85,1.6];solids.push({x0:x-hx,x1:x+hx,z0:z-hz,z1:z+hz,h:2.4});
    const u2=u+(rnd()<0.5?-3:3);P2(BX(1.2,1.2,1.2),0xa0703c,u2,0.9,v+side*0.1);P2(BX(1,1,1),0xb7864a,u2,2,v+side*0.1,0.4);const[x2,z2]=pt(u2,v);addCircle(x2,z2,0.9,2.5);}
  for(let u=a0+6;u<a1-4;u+=9){const cols=[0xffb320,0xff4d5e,0x3ee0c0,0xfff7ea,0x8338ec];P2(BX(0.06,0.06,A),0x222222,u,7.5,c);for(let q=0;q<5;q++)P2(IC(0.2),cols[(q+u)%5],u,7.3,c-A/2+0.8+q*1.6);}
  for(let u=a0+12;u<a1-10;u+=16){for(const s of[-1,1]){P2(BX(4,0.15,1.1),0x3b3b44,u,8+((u|0)%3)*4,c+s*(A/2-0.55));P2(BX(4,0.7,0.06),0x3b3b44,u,8.4+((u|0)%3)*4,c+s*(A/2-1.1));}}
  for(let q=0;q<3;q++){const u=a0+8+rnd()*(a1-a0-16),s=rnd()<0.5?-1:1;const[x,z]=pt(u,c+s*(A/2-0.06));V(BX(3.5+Math.round(rnd()*2),1.6,0.08),pick([0xff4d5e,0x3ee0c0,0xffb320,0x8338ec,0xff6b9a]),x,2.9,z,(ax==='x'?0:Math.PI/2));}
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
function deposito(x0,x1,z0,z1,cx,cz){solids.push({x0:x0+SW,x1:x1-SW,z0:z0+SW,z1:z1-SW,h:99});solids.push({x0:x1-SW,x1:x1-1.8,z0:cz-18,z1:cz+18,h:99});
  const fx=x1-SW;V(BX(30,14,40),0x3d6fa8,fx-15,7,cz);V(BX(31,1,41),0x2a1838,fx-15,14.5,cz);
  for(let z=-19;z<=19;z+=1.6)V(BX(0.16,13,0.3),0x34609a,fx+0.06,6.6,cz+z);
  V(BX(3.2,1.3,36),0x9a948c,fx+1.6,0.65,cz);V(BX(0.3,0.25,36),0xffd23f,x1-1.95,1.32,cz);
  for(const q of[-12,-4,4,12]){V(BX(0.2,6,6.4),0xd7dbe2,fx+0.12,4.3,cz+q);for(let y=1.6;y<7;y+=0.6)V(BX(0.24,0.06,6.4),0xaab2bf,fx+0.14,y,cz+q);
    V(BX(0.26,0.5,7),0xffd23f,fx+0.14,7.6,cz+q);V(BX(1.6,0.3,1.6),0xa0703c,fx+1.7,1.45,cz+q+2.2);V(BX(1.3,1.1,1.3),0xc8935a,fx+1.7,2.15,cz+q+2.2);V(BX(1,0.8,1),0xd9a66b,fx+1.7,3.1,cz+q+2.2,0.3);}
  V(BX(0.8,6,26),0x2a1838,fx-0.6,18,cz);sign(CB,'ÚLTIMO DESTINO',24,5,fx-0.15,18,cz,Math.PI/2,'ENTREGAS EXPRESSAS · DESDE 1987');
  for(const z of[-17,17]){V(CO(0.5,1.4,8),0xff8a1f,fx+3.4,0.7,cz+z);V(BX(0.6,0.2,0.6),0xfff7ea,fx+3.4,0.5,cz+z);}
  buildings(x0+SW,fx-30,z0+SW,z1-SW,false);buildings(fx-30,fx,z0+SW,cz-20,false);buildings(fx-30,fx,cz+20,z1-SW,false);}
function destino(x0,x1,z0,z1,cx,cz){solids.push({x0,x1,z0,z1,h:99});V(BX(x1-x0-1,0.4,z1-z0-1),0x7cc76a,cx,0.2,cz);
  for(let q=0;q<50;q++)V(BX(2+rnd()*4,0.42,2+rnd()*4),pick([0x6ab85a,0x8ad276]),x0+3+rnd()*(x1-x0-6),0.2,z0+3+rnd()*(z1-z0-6));
  const fence=(x,z,w,d)=>{V(BX(w,1.3,d),0xfff7ea,x,0.85,z);V(BX(w+0.2,0.16,d+0.2),0xffffff,x,1.55,z);};
  fence(cx,z0+0.5,x1-x0,0.4);fence(cx,z1-0.5,x1-x0,0.4);fence(x1-0.5,cz,0.4,z1-z0);fence(x0+0.5,z0+(cz-6-z0)/2,0.4,cz-6-z0);fence(x0+0.5,z1-(z1-cz-6)/2,0.4,z1-cz-6);
  V(BX(16,0.44,3.6),0xd8cfc2,x0+9,0.22,cz);for(let q=0;q<24;q++)V(IC(0.35),pick([0xff4d5e,0xffb320,0xfff7ea,0xd96aa7]),x0+2+rnd()*14,0.6,cz+(rnd()<0.5?-1:1)*(2.6+rnd()*1.2));
  const hx=x0+30;V(BX(18,9,24),0xf49d6e,hx,4.9,cz);V(CO(13.5,7,4),0xb5473a,hx,12.9,cz,Math.PI/4,0,0,[1,1,1.3]);
  V(BX(4,0.5,14),0xb8875a,x0+19,0.45,cz);V(BX(0.2,4.2,2.8),0x6b3a1f,x0+20.95,2.5,cz);
  for(const s of[-1,1]){V(BX(0.2,2.6,3.4),GLASS,x0+20.95,5,cz+s*7);V(BX(0.3,0.3,3.8),0xfff7ea,x0+20.9,3.6,cz+s*7);V(BX(0.4,5,0.4),0xfff7ea,x0+17.3,2.9,cz+s*6.5);V(BX(0.6,6.5,0.6),0xfff7ea,x0+0.5,3.25,cz+s*5);}
  V(BX(4.4,0.4,14),0xfff7ea,x0+19,5.6,cz);V(BX(0.6,1.4,10.6),0xfff7ea,x0+0.5,6.8,cz);
  sign(CB,ROUND.cust.name.toUpperCase(),9,2.2,x0+0.16,6.8,cz,-Math.PI/2,ROUND.addr.toUpperCase());
  V(CY(0.1,0.1,1.6,5),0x6b4430,x0+2.4,1.2,cz-7.5);V(BX(0.8,0.6,1.2),0x3a8ed8,x0+2.4,2.2,cz-7.5);
  for(const zz of[z0+14,z1-14]){V(BX(16,7,14),pick(BCOL),x1-16,3.9,zz);V(CO(11,5,4),0x8a3b2a,x1-16,9.9,zz,Math.PI/4,0,0,[1,1,0.85]);V(BX(0.2,3.4,2.2),0x6b3a1f,x1-24.05,2.1,zz);}
  for(let q=0;q<14;q++){const x=x0+4+rnd()*(x1-x0-8),z=z0+4+rnd()*(z1-z0-8);if(x<x0+42&&Math.abs(z-cz)<15)continue;if(x>x1-26&&(Math.abs(z-z0-14)<9||Math.abs(z-z1+14)<9))continue;tree(x,z,0.9+rnd()*0.4);}
  for(const[x,z]of[[x0+18.2,cz-4.6],[x0+18.6,cz+4.4],[x0+18.4,cz+5.6]])V(BX(1.1,0.95,1.1),0xc8935a,x,1.15,z,rnd());
  const c=person(ROUND.cust.f?{shirt:0xd96aa7,suit:0x3a3a55,hair:0xd8d0c0,dress:1,glasses:1}:{shirt:0x457b9d,suit:0x34405a,hair:0x2b1a10,glasses:1});c.g.position.set(x0+4,0.4,cz+3);c.g.rotation.y=-Math.PI/2;c.armR.rotation.z=2.5;CB.add(c.g);}

/* ---------- graph (vertices + edges) ---------- */
function node(x,z){const k2=Math.round(x)+','+Math.round(z);if(!nodeKey.has(k2)){nodeKey.set(k2,nodes.length);nodes.push({id:nodes.length,x,z,adj:[]});}return nodeKey.get(k2);}
function edge(a,b,kind){const A1=nodes[a],B1=nodes[b],len=Math.hypot(A1.x-B1.x,A1.z-B1.z),wl=kind==='hw'?len*0.75:len;edges.push({a,b,len,kind});A1.adj.push([b,wl]);B1.adj.push([a,wl]);edgeKind.set(a+'-'+b,kind);edgeKind.set(b+'-'+a,kind);}
/* ---------- cidade sorteada (refeita a cada partida com a semente da rodada) ---------- */
const nodes=[],nodeKey=new Map(),edges=[],edgeKind=new Map();
const vLines=[...Array(N+1)].map(()=>new Set()),hLines=[...Array(N+1)].map(()=>new Set());const alleyEdges=[];
const types={},parkPonds=[],ramps=[],loops=[],gaps=[],waterRects=[],closures=[],bridges=[],nitros=[],balloons=[],peds=[],blkR=[],fords=[],BLK=new Set();
const MMT=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,fog:false});noShadow.add(MMT);const BCYC=30;
const GOAL={x:0,z:0},DEP={i:0,j:0},HILL={on:false,i:0,j:0,x0:0,x1:0,z0:0,z1:0,X:0,Z:0};let goalId=0,dist=[],nxt=[],RIVER=-1,TG=null,DEPT=null;const XT=[];
const XN=['Seu Ari','Dona Bia','Tio Caco','Dona Didi','Seu Edu','Dona Fifi','Seu Gugu','Dona Iza','Seu Juca','Dona Lena','Seu Nico','Dona Tati'],XCOL=[0xff4d5e,0x3a8ed8,0x8338ec,0x2a9d8f,0xff6b9a,0xff8a1f,0x6cc3b0,0xd96aa7];
const ROUND={seed:1,xpar:120,cust:{name:'Dona Cida',f:1},addr:'',par:60,cpar:70};
const CUSTS=[['Dona Cida',1],['Seu Jorge',0],['Dona Rosa',1],['Seu Bento',0],['Tia Neide',1],['Seu Lima',0],['Dona Lurdes',1],['Seu Zeca',0],['Dona Fátima',1],['Seu Valdir',0]];
const STREETS=['Rua das Acácias','Rua dos Ipês','Av. das Palmeiras','Rua do Sol','Travessa das Flores','Rua da Paz','Rua dos Girassóis','Rua das Laranjeiras'];
const SKIES=[['#5fb6f0','#ffd9b0'],['#ff8a6b','#ffd27a'],['#86a7c8','#dfe6ee'],['#5b4fa8','#f6b0a8'],['#3fa9e0','#c8f0ff']];
const LM={};for(const ax of['ns','ew'])for(const[c,col]of[['r',0xff3030],['y',0xffc020],['g',0x30ff70]])LM[ax+c]=Object.assign(new THREE.MeshBasicMaterial({vertexColors:true}),{userData:{on:col}});
for(const m of Object.values(LM))noShadow.add(m);
const RAMPG=(()=>{const sh=new THREE.Shape();sh.moveTo(-6,0);sh.lineTo(6,0);sh.lineTo(6,2.2);sh.closePath();const rg=new THREE.ExtrudeGeometry(sh,{depth:6,bevelEnabled:false});rg.translate(0,0,-3);rg.rotateY(-Math.PI/2);return rg;})();
const LOOPR=9,LOOPD=10;
const loopAl=th=>LOOPR*Math.sin(th)+LOOPD*th/(2*Math.PI),loopY=th=>LOOPR*(1-Math.cos(th));
let CB=null,HR=null;
const graphViz=new THREE.Group();graphViz.visible=false;city.add(graphViz);
const routeLine=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(600*3),3)),new THREE.LineBasicMaterial({color:0xff4d5e}));routeLine.position.y=2.6;graphViz.add(routeLine);
function seedFrom(S){seed=(Math.abs(Math.floor(S))%2147483646)+1;for(let q=0;q<6;q++)rnd();}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function disposeTree(o){const keep=new Set(GC.values());for(const g of carCache.values())keep.add(g);o.traverse(m=>{if(m.geometry&&m.geometry!==RAMPG&&!keep.has(m.geometry))m.geometry.dispose();if(m.material&&m.material.map)m.material.map.dispose();});}
const inWater=(x,z)=>waterRects.some(r=>!r.off&&x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1)||!onLand(x,z);
const inRect=(r,x,z)=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1;
const hideCar=(x,z)=>gaps.some(r=>inRect(r,x,z))||closures.some(r=>inRect(r,x,z))||bridges.some(b=>b.th>0.03&&inRect(b.span,x,z));
const inGap=(x,z)=>gaps.some(r=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1);
function segKey(ax,L,s){return ax+L+'_'+s;}
function riverBlock(x0,x1,z0,z1,cx,cz){waterRects.push({x0,x1,z0,z1});solids.push({x0,x1,z0,z1,h:1.1});
  V(BX(x1-x0,0.1,z1-z0),0x3a8ed8,cx,0.06,cz);
  for(let q=0;q<10;q++)V(BX(4+rnd()*8,0.02,0.3),0x8fd0f5,x0+6+rnd()*(x1-x0-12),0.12,z0+4+rnd()*(z1-z0-8));
  for(const z of[z0+0.5,z1-0.5])V(BX(x1-x0,0.6,1),0x9a948c,cx,0.3,z);
  for(const x of[x0+0.35,x1-0.35]){V(BX(0.7,1.2,z1-z0),0xcfc6ba,x,0.6,cz);for(let z=z0+4;z<z1-2;z+=8){V(BX(0.9,1.6,0.9),0xbdb7c8,x,0.8,z);}}
  if(rnd()<0.7){const bx=x0+10+rnd()*(x1-x0-20),bz=z0+8+rnd()*(z1-z0-16),c=pick([0xff4d5e,0xfff7ea,0xffb320]);V(BX(3,1,7),c,bx,0.5,bz,rnd()*3);V(BX(2.2,1.1,2.4),0xfff7ea,bx,1.4,bz,rnd()*3);}
  for(let q=0;q<3;q++){const x=x0+8+rnd()*(x1-x0-16),z=z0+6+rnd()*(z1-z0-12);V(BX(0.6,0.4,0.8),0xfff7ea,x,0.25,z);V(BX(0.3,0.3,0.3),0xffb320,x,0.5,z+0.4);}}
function buildHill(){const{x0,x1,z0,z1,X,Z}=HILL,cx=(x0+x1)/2,cz=(z0+z1)/2,w=x1-x0,d=z1-z0;
  V(BX(w,18,d),0x5f8f4a,cx,9,cz);
  for(let q=0;q<16;q++){const r=12+rnd()*14;V(IC(r),pick([0x4f8a43,0x6b9e4f,0x5f8f4a,0x7a6a58]),x0+r*0.6+rnd()*(w-r*1.2),16+rnd()*8,z0+r*0.6+rnd()*(d-r*1.2),rnd()*3);}
  V(IC(20),0x8a7b66,cx+(rnd()-0.5)*30,30,cz+(rnd()-0.5)*30);V(IC(9),0xf4f4f8,cx+(rnd()-0.5)*20,44,cz+(rnd()-0.5)*20);
  for(let q=0;q<26;q++){const x=x0+8+rnd()*(w-16),z=z0+8+rnd()*(d-16);V(CO(2.2,7,6),0x2f6b3a,x,22+rnd()*6,z);}
  flush(HR,true);
  const wall=(ax,c,a,b)=>{const m=(a+b)/2,l=b-a;for(const s of[-1,1]){if(ax==='z'){V(BX(1.2,11,l),0x6b6258,c+s*(W/2+0.6),5.5,m);V(BX(0.4,0.4,l),0xffe39a,c+s*(W/2),8.6,m);}else{V(BX(l,11,1.2),0x6b6258,m,5.5,c+s*(W/2+0.6));V(BX(l,0.4,0.4),0xffe39a,m,8.6,c+s*(W/2));}}};
  wall('z',X,z0,Z-W/2);wall('z',X,Z+W/2,z1);wall('x',Z,x0,X-W/2);wall('x',Z,X+W/2,x1);
  const portal=(ax,c,at)=>{const t=ax==='z'?(geo,col,o,y)=>V(geo,col,c+o,y,at):(geo,col,o,y)=>V(geo,col,at,y,c+o,Math.PI/2);
    t(BX(W+8,4,2.6),0xcfc6ba,0,13);t(BX(W+8.1,0.9,2.7),0xffd23f,0,11.4);for(const s of[-1,1])t(BX(4,13,2.6),0xbdb7c8,s*(W/2+2),6.5);};
  portal('z',X,z0);portal('z',X,z1);portal('x',Z,x0);portal('x',Z,x1);
  sign(CB,'TÚNEL',10,2.4,X,13,z0-1.35,Math.PI);sign(CB,'TÚNEL',10,2.4,X,13,z1+1.35,0);}
function loopMesh(lp){const st=Math.PI*2/30;
  for(let th=0.3;th<Math.PI*2-0.3;th+=st){const a1=loopAl(th),a2=loopAl(th+st),y1=loopY(th),y2=loopY(th+st),da=a2-a1,dy=y2-y1,len=Math.hypot(da,dy)+0.15,ph=Math.atan2(dy,da),am=lp.s0+lp.dir*(a1+a2)/2,ym=(y1+y2)/2;
    const col=Math.floor(th/st)%2?0xff4d5e:0xfff7ea;
    if(lp.ax==='z')V(BX(7,0.5,len),col,lp.c,ym,am,lp.dir>0?0:Math.PI,lp.dir>0?-ph:ph);else V(BX(len,0.5,7),col,am,ym,lp.c,0,0,lp.dir>0?ph:Math.PI-ph);
    if(lp.ax==='z'){for(const s of[-1,1])V(BX(0.4,0.9,len),0xffb320,lp.c+s*3.7,ym+0.2,am,lp.dir>0?0:Math.PI,lp.dir>0?-ph:ph);}else{for(const s of[-1,1])V(BX(len,0.9,0.4),0xffb320,am,ym+0.2,lp.c+s*3.7,0,0,lp.dir>0?ph:Math.PI-ph);}}
  const top=lp.s0+lp.dir*loopAl(Math.PI);for(const s of[-1,1]){if(lp.ax==='z')V(BX(0.8,18,0.8),0x8f8a99,lp.c+s*5,9,top);else V(BX(0.8,18,0.8),0x8f8a99,top,9,lp.c+s*5);}}
function closeLane(lp,L,s){const a0=s*P+W/2,a1=(s+1)*P-W/2,c=lp.c,d=lp.dir,cl=L*P;
  closures.push(lp.ax==='z'?{x0:c-5,x1:c+5,z0:a0,z1:a1}:{x0:a0,x1:a1,z0:c-5,z1:c+5});
  for(let u=a0+3;u<a1-2;u+=5){if(lp.ax==='z'){V(CO(0.4,1.1,8),0xff8a1f,cl,0.55,u);V(CY(0.34,0.34,0.18,8),0xfff7ea,cl,0.6,u);}else{V(CO(0.4,1.1,8),0xff8a1f,u,0.55,cl);V(CY(0.34,0.34,0.18,8),0xfff7ea,u,0.6,cl);}}
  const ent=d>0?a0+2:a1-2;for(const o of[-6,6]){if(lp.ax==='z')V(BX(0.5,8,0.5),0xff8a1f,c+o,4,ent);else V(BX(0.5,8,0.5),0xff8a1f,ent,4,c+o);}
  if(lp.ax==='z'){V(BX(12.5,1.2,0.5),0x2a1838,c,8,ent);sign(CB,'LOOPING',8,1.6,c,8,ent-d*0.3,d>0?Math.PI:0,'SÓ VANS DE ENTREGA');}
  else{V(BX(0.5,1.2,12.5),0x2a1838,ent,8,c);sign(CB,'LOOPING',8,1.6,ent-d*0.3,8,c,d>0?-Math.PI/2:Math.PI/2,'SÓ VANS DE ENTREGA');}}
function drawbridge(L){const X=L*P,zc=RIVER*P+P/2,h0=zc-15,h1=zc+15,wr={x0:X-W/2,x1:X+W/2,z0:zc,z1:zc,off:true};waterRects.push(wr);
  V(BX(W,0.06,30),0x2f7fc8,X,0.03,zc);
  const leaf=sg=>{const piv=new THREE.Group();piv.position.set(X,0,sg<0?h0:h1);const o=-sg*7.5;
    const m=model([[BX(W,0.3,15),0x4a4654,0,0,o],[BX(0.25,0.04,15),YEL,-0.35,0.16,o],[BX(0.25,0.04,15),YEL,0.35,0.16,o],[BX(0.5,1.1,15),0xd94a3a,-W/2+0.25,0.7,o],[BX(0.5,1.1,15),0xd94a3a,W/2-0.25,0.7,o],
      [BX(W,0.5,0.5),0xffd23f,0,0.25,-sg*14.75],[BX(W-1,0.2,0.5),0x2a1838,0,-0.25,o*0.3]]);m.castShadow=true;m.receiveShadow=true;piv.add(m);CB.add(piv);return piv;};
  const lm=new THREE.MeshBasicMaterial({color:0x30ff70}),lights=[];
  for(const hz of[h0,h1])for(const sx of[-1,1]){const tx=X+sx*(W/2+2.2);V(BX(3.4,13,3.4),0xcfc6ba,tx,6.5,hz);V(CO(2.8,3,4),0x8a3b2a,tx,14.5,hz,Math.PI/4);V(BX(3.6,0.5,3.6),0xffd23f,tx,10,hz);
    const l=new THREE.Mesh(new THREE.SphereGeometry(0.5,8,6),lm);l.position.set(tx-sx*1.8,8,hz+(hz<zc?-1.8:1.8));CB.add(l);}
  for(const hz of[h0-9,h1+9]){V(BX(0.4,1.2,0.4),0x2b2b35,X+W/2-0.6,0.6,hz);}
  sign(CB,'PONTE LEVADIÇA',11,2,X-W/2-2.2,11.5,h0-1.8,Math.PI,'ABRE PARA OS BARCOS');sign(CB,'PONTE LEVADIÇA',11,2,X+W/2+2.2,11.5,h1+1.8,0,'ABRE PARA OS BARCOS');
  const boat=model([[BX(4,1.4,10),0xfff7ea,0,0.4,0],[BX(4.2,0.4,10.2),0x3a8ed8,0,1.1,0],[CO(2,3,4),0xfff7ea,0,0.4,5.8,Math.PI/4,Math.PI/2],[BX(2.6,1.6,3.4),0xffb320,0,2,-1.5],
    [BX(0.3,16,0.3),0x6b4430,0,9,1],[BX(0.12,12,5.2),0xff4d5e,0,9.5,3.7],[BX(0.14,0.4,1.6),0xfff7ea,0,16.6,1]]);boat.castShadow=true;CB.add(boat);
  bridges.push({X,zc,h0,h1,ph:rnd()*BCYC,th:0,stop:false,A:leaf(-1),B:leaf(1),wr,lm,boat,span:{x0:X-W/2,x1:X+W/2,z0:h0,z1:h1},
    sA:(solids.push({x0:X-W/2,x1:X+W/2,z0:h0+1,z1:zc,h:-1}),solids[solids.length-1]),sB:(solids.push({x0:X-W/2,x1:X+W/2,z0:zc,z1:h1-1,h:-1}),solids[solids.length-1])});}
function updBridges(){const now=Date.now()/1000;
  for(const b of bridges){const e=now+b.ph,t=e%BCYC,dirB=Math.floor(e/BCYC)%2?1:-1,sm=v=>v*v*(3-2*v);let k=0;
    if(t>=17&&t<20)k=sm((t-17)/3);else if(t>=20&&t<26)k=1;else if(t>=26&&t<29)k=1-sm((t-26)/3);
    b.th=k*1.15;b.stop=t>=13.5&&t<29.6;b.A.rotation.x=-b.th;b.B.rotation.x=b.th;
    b.wr.off=b.th<0.04;b.wr.z0=b.h0+15*Math.cos(b.th)-0.5;b.wr.z1=b.h1-15*Math.cos(b.th)+0.5;b.sA.h=b.sB.h=b.th>0.6?99:-1;
    b.lm.color.setHex(b.stop?((t*2|0)%2&&t<17?0x551010:0xff3030):0x30ff70);
    const bx=b.X+dirB*55*clamp((t-20.3)/5.4*2-1,-1,1);b.boat.position.set(bx,Math.sin(now*1.3+b.ph)*0.15,b.zc+2.5*dirB);b.boat.rotation.y=dirB>0?Math.PI/2:-Math.PI/2;}}
function nitroCan(x,z){const g=new THREE.Group();g.add(model([[CY(0.75,0.75,2,10),0xff4d5e,0,0,0],[CY(0.8,0.8,0.45,10),0xffd23f,0,0.2,0],[CY(0.35,0.4,0.5,8),0xbfc3cc,0,1.2,0],[BX(0.2,0.7,0.12),0xfff7ea,0,-0.35,0.76]]));
  const r=new THREE.Mesh(new THREE.TorusGeometry(1.6,0.14,6,20),new THREE.MeshBasicMaterial({color:0xffb320}));r.rotation.x=Math.PI/2;r.position.y=-1.4;g.add(r);g.position.set(x,2,z);CB.add(g);return{x,z,g,t:0};}
function updNitros(dt,me){for(const n of nitros){n.t=Math.max(0,n.t-dt);n.g.visible=n.t<=0&&Math.abs(n.x-cam.position.x)+Math.abs(n.z-cam.position.z)<700;if(n.t>0)continue;n.g.rotation.y+=dt*2.5;n.g.position.y=2+Math.sin(tt2+n.x)*0.35;
  if(me&&car.y<5&&Math.abs(car.x-n.x)<4&&Math.abs(car.z-n.z)<4){n.t=14;car.nitro=Math.min(1,car.nitro+0.4);pop('NITRO! +40%');sfx('nitro');burst(n.x,2,n.z,0xffb320,8);}}}
let tt2=0;
function mountains(){const hz=city.fog.color;
  for(let q=0;q<54;q++){const a=q/54*Math.PI*2+rnd()*0.08,r=SZ*0.78+620+rnd()*450,x=SZ/2+Math.cos(a)*r,z=SZ/2+Math.sin(a)*r,h=Math.round(200+rnd()*320),w=Math.round(170+rnd()*190),sg=5+Math.floor(rnd()*3),ry=rnd()*3;
    const col=new THREE.Color(pick([0x6f86a8,0x7d8fb0,0x5f7a99,0x8a9cba,0x6a8f7a])).lerp(hz,0.45).getHex();put(MMT,CO(w,h,sg),col,x,h/2-5,z,ry);
    if(h>330){const hs=Math.round(h*0.3);put(MMT,CO(Math.round(w*0.3)+1,hs,sg),new THREE.Color(0xf6f7fb).lerp(hz,0.3).getHex(),x,h-5-hs/2+1,z,ry);}}}
function balloon(){const g=new THREE.Group(),c1=pick([0xff4d5e,0x3a8ed8,0x8338ec,0x2a9d8f,0xff8a1f]),c2=pick([0xfff7ea,0xffd23f]);
  const sp=new THREE.SphereGeometry(7,12,9).toNonIndexed(),uv=sp.attributes.uv,pos=sp.attributes.position,col=new Float32Array(pos.count*3),A1=new THREE.Color(c1),A2=new THREE.Color(c2);
  for(let f=0;f<pos.count;f+=3){const u=(uv.getX(f)+uv.getX(f+1)+uv.getX(f+2))/3,cc=Math.floor(u*12)%2?A1:A2;for(let v=0;v<3;v++)col.set([cc.r,cc.g,cc.b],(f+v)*3);}
  sp.setAttribute('color',new THREE.BufferAttribute(col,3));sp.scale(1,1.15,1);const env=new THREE.Mesh(sp,new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true}));env.castShadow=true;g.add(env);
  g.add(model([[CO(3.2,4,12),c1,0,-8.4,0,0,Math.PI],[BX(2.2,1.6,2.2),0xa0703c,0,-13.2,0],[BX(0.08,4,0.08),0x3b2a1a,-1,-11,-1],[BX(0.08,4,0.08),0x3b2a1a,1,-11,-1],[BX(0.08,4,0.08),0x3b2a1a,-1,-11,1],[BX(0.08,4,0.08),0x3b2a1a,1,-11,1],[CY(0.4,0.6,0.6,6),0x2b2b35,0,-10.6,0]]));
  const b={g,x:rnd()*SZ,z:rnd()*SZ,y:50+rnd()*45,vx:(rnd()-0.5)*4,vz:(rnd()-0.5)*4,ph:rnd()*9};g.scale.setScalar(1.7);g.position.set(b.x,b.y,b.z);CB.add(g);return b;}
const SKINS=[0xf1c7a0,0xe0ac7e,0xc98d5e,0x8d5a3b,0x5e3b25,0xf6d8c0],HAIRS=[0x2b1a10,0x6b4430,0xd8d0c0,0x1b1b1b,0xc96a2b,0xe8c26a];
function spawnPeds(){const cw=[],off=W/2+2.3;
  const bad=(x,z)=>inWater(x,z)||blkR.some(r=>inRect(r,x,z))||fords.some(r=>inRect(r,x,z))||gaps.some(r=>inRect(r,x,z))||closures.some(r=>inRect(r,x,z))||bridges.some(b=>inRect(b.span,x,z))||(HILL.on&&x>HILL.x0-2&&x<HILL.x1+2&&z>HILL.z0-2&&z<HILL.z1+2);
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++)for(const ax of['z','x'])for(const sd of[-1,1]){const c=ax==='z'?i*P:j*P,u=(ax==='z'?j*P:i*P)+sd*15.8;if(u<0||u>SZ)continue;
    const pts=[-off,-7,0,7,off].map(q=>ax==='z'?[c+q,u]:[u,c+q]);if(pts.some(([x,z])=>bad(x,z)))continue;cw.push({ax,c,u});}
  shuffle(cw);for(const w of cw.slice(0,64)){const f=rnd()<0.5,sh=pick([0xe63946,0x2a9d8f,0xf4a261,0x457b9d,0x8ac926,0x6a4c93,0xffca3a,0xff6b9a,0xfff7ea,0x3ee0c0]);
    const m=person({shirt:sh,suit:pick([0x34405a,0x2b2b35,0x5a4a3a,0x3a5a7a,0x6b3a5a]),skin:pick(SKINS),hair:pick(HAIRS),dress:f&&rnd()<0.5,long:f,glasses:rnd()<0.25,cap:rnd()<0.2?pick([0xff4d5e,0x3a8ed8,0xffb320]):0,bag:rnd()<0.3?pick([0xa0703c,0xff6b9a,0xfff7ea]):0});
    m.g.scale.setScalar(0.9+rnd()*0.15);const side=rnd()<0.5?-1:1,d={...w,m,p:side*off,to:side*off,st:0,w:rnd()*4,spd:2.3+rnd()*0.9,y:0,vy:0,ph:rnd()*9};CB.add(m.g);placePed(d);peds.push(d);}}
function placePed(d){const x=d.ax==='z'?d.c+d.p:d.u,z=d.ax==='z'?d.u:d.c+d.p;d.x=x;d.z=z;d.m.g.position.set(x,(Math.abs(d.p)>W/2+0.5?0.3:0)+d.y,z);}
function updPeds(dt,g){const lw=d=>d.ax==='z'?lightT>8.6&&lightT<11.5:lightT>0.1&&lightT<3,off=W/2+2.3;
  for(const d of peds){let mv=0;
    if(d.vy||d.y>0){d.vy-=30*dt;d.y=Math.max(0,d.y+d.vy*dt);if(d.y===0)d.vy=0;}
    if(d.st===0){d.w-=dt;if(d.w<=0&&!g[d.ax]&&lw(d)){d.st=1;d.to=-Math.sign(d.p)*off;}}
    else{const dir=Math.sign(d.to-d.p);d.p+=dir*d.spd*dt;mv=d.spd;if((d.to-d.p)*dir<=0){d.p=d.to;d.st=0;d.w=4+rnd()*10;}}
    const fa=d.st===1?(d.ax==='z'?(d.to>0?Math.PI/2:-Math.PI/2):(d.to>0?0:Math.PI)):(d.ax==='z'?(d.p>0?-Math.PI/2:Math.PI/2):(d.p>0?Math.PI:0));d.m.g.rotation.y=fa;d.m.g.visible=Math.abs(d.x-cam.position.x)+Math.abs(d.z-cam.position.z)<420;if(!d.m.g.visible)continue;
    const sw=Math.sin(tt2*9+d.ph)*(mv?0.6:0);if(d.m.legL){d.m.legL.rotation.x=sw;d.m.legR.rotation.x=-sw;}d.m.armL.rotation.x=-sw*0.8;d.m.armR.rotation.x=d.y>0?-2.6:sw*0.8;
    if(!mv&&d.m.armL){d.m.armR.rotation.z=0;}placePed(d);}}
function pedDodge(){for(const d of peds){if(d.y>0||car.y>2.5)continue;const dx=d.x-car.x,dz=d.z-car.z,dd=Math.hypot(dx,dz);if(dd>4.2)continue;
  d.vy=11;d.y=0.01;if(d.st===1){d.to=Math.sign(d.p||1)*(W/2+2.3);}const sp=Math.hypot(car.vx,car.vz);if(sp>6){hurt(3,pick(['OLHA O PEDESTRE!','EI, CUIDADO!','QUASE!']));}}}
function updBalloons(dt){for(const b of balloons){b.x+=b.vx*dt;b.z+=b.vz*dt;if(b.x<-150)b.x=SZ+150;if(b.x>SZ+150)b.x=-150;if(b.z<-150)b.z=SZ+150;if(b.z>SZ+150)b.z=-150;b.g.position.set(b.x,b.y+Math.sin(tt2*0.5+b.ph)*3,b.z);b.g.rotation.y+=dt*0.05;}}
const ROCK=[0x7a6a58,0x8a7b66,0x6b7f55,0x5f8f4a];
function mtnBlock(x0,x1,z0,z1,cx,cz){V(BX(x1-x0+0.6,0.5,z1-z0+0.6),0x6b9e4f,cx,0.25,cz);solids.push({x0,x1,z0,z1,h:99});
  for(let q=0;q<4;q++){const r=Math.round(16+rnd()*16),h=Math.round(45+rnd()*95),x=x0+r*0.8+rnd()*Math.max(1,x1-x0-r*1.6),z=z0+r*0.8+rnd()*Math.max(1,z1-z0-r*1.6),sg=5+Math.floor(rnd()*3),ry=rnd()*3;
    V(CO(r,h,sg),pick(ROCK),x,h/2,z,ry);if(h>90){const hs=Math.round(h*0.28);V(CO(Math.round(r*0.28)+1,hs,sg),0xf4f4f8,x,h-hs/2+0.4,z,ry);}}
  for(let q=0;q<12;q++)V(CO(2.2,7,6),0x2f6b3a,x0+3+rnd()*(x1-x0-6),3.5,z0+3+rnd()*(z1-z0-6));}
function mtnRoad(L,j,face){const X=L*P,z0=j*P+W/2,z1=(j+1)*P-W/2,cz=(z0+z1)/2,fz=face<0?z0:z1,d=face<0?1:-1;
  V(BX(W+0.6,0.5,z1-z0),0x6b9e4f,X,0.25,cz);const h=Math.round(55+rnd()*60);V(CO(26,h,6),pick(ROCK),X,h/2,cz,rnd()*3);
  solids.push({x0:X-W/2-1,x1:X+W/2+1,z0:face<0?z0+1:z0,z1:face<0?z1:z1-1,h:99});blkR.push({x0:X-W/2,x1:X+W/2,z0,z1});
  // a cidade vê um túnel só para carros de passeio: o trânsito entra e some; a van bate na cancela
  V(BX(W+10,20,10),0x7a6a58,X,10,fz+d*6.2);V(BX(W-5,9.5,0.4),0x140e1a,X,4.75,fz+d*1);V(BX(W-1,2.6,1.6),0xcfc6ba,X,10.8,fz+d*1);
  for(const s2 of[-1,1])V(BX(2.2,10,1.6),0xbdb7c8,X+s2*(W/2-1.4),5,fz+d*1);for(let u=-W/2+3;u<W/2-3;u+=2.4)V(BX(1.2,0.5,0.3),Math.round(u)%2?0xff4d5e:0xfff7ea,X+u,1.2,fz+d*0.6);
  sign(CB,'PROIBIDO VANS',12,2.2,X,15.2,fz+d*0.3,face<0?Math.PI:0,'SÓ CARRO DE PASSEIO');
  closures.push({x0:X-W/2,x1:X+W/2,z0:face<0?z0+1.5:z0,z1:face<0?z1:z1-1.5});}
function mtnPass(L,j){const X=L*P,z0=j*P+W/2,z1=(j+1)*P-W/2,cz=(z0+z1)/2,l=z1-z0;
  for(const s2 of[-1,1]){V(BX(4,16,l),0x7a6a58,X+s2*(W/2+2),8,cz);V(IC(8),pick(ROCK),X+s2*(W/2+6),16,cz-l/4,rnd()*3);V(IC(7),pick(ROCK),X+s2*(W/2+6),15,cz+l/4,rnd()*3);V(BX(0.5,1.1,l),0xfff7ea,X+s2*(W/2-0.4),0.55,cz);}}
function fordAt(L){const X=L*P,z0=RIVER*P+W/2,z1=(RIVER+1)*P-W/2,cz=(z0+z1)/2;V(BX(W,0.12,z1-z0),0x5fb0e0,X,0.07,cz);
  for(let q=0;q<10;q++)V(BX(2+rnd()*5,0.04,0.3),0xbfe6fa,X-W/2+3+rnd()*(W-6),0.15,z0+3+rnd()*(z1-z0-6));for(let q=0;q<14;q++)V(IC(0.5+rnd()*0.6),0x9a948c,X+(rnd()<0.5?-1:1)*(W/2-1-rnd()*2),0.15,z0+rnd()*(z1-z0),rnd()*3);
  fords.push({x0:X-W/2,x1:X+W/2,z0,z1});for(const[z,ry]of[[z0-14,Math.PI],[z1+14,0]]){sign(CB,'VAU',8,2,X+W/2+2.2,6,z,ry,'PASSE PELO RIO');V(BX(0.4,6,0.4),0x2b2b35,X+W/2+2.2,3,z+(ry?0.1:-0.1));}}
function bridgeAt(L){const X=L*P,z0=RIVER*P+W/2,z1=(RIVER+1)*P-W/2,cz=(z0+z1)/2,l=z1-z0;
  for(const s2 of[-1,1]){V(BX(0.6,1.3,l),0xd94a3a,X+s2*(W/2-0.3),0.65,cz);for(let z=z0;z<=z1;z+=8)V(BX(0.9,1.7,0.9),0xfff7ea,X+s2*(W/2-0.3),0.85,z);V(BX(1.2,0.8,l),0xcfc6ba,X+s2*(W/2+0.3),-0.2,cz);}
  for(const[z,ry]of[[z0-14,Math.PI],[z1+14,0]]){sign(CB,'PONTE',8,2,X-W/2-2.2,6,z,ry,ry?'PARA A ILHA M':'PARA A ILHA F');V(BX(0.4,6,0.4),0x2b2b35,X-W/2-2.2,3,z+(ry?0.1:-0.1));}}
/* ======================= ARQUIPÉLAGO MF: mar, praia, rodovia, morro da cruz, letreiro ======================= */
// A rodovia é um anel de cantos arredondados em volta da cidade, a HD m da borda. s = posição ao longo do anel.
const HD=120,HWW=32,HH=16,LANDR=190,QA=Math.PI/2*HD,RLEN=4*SZ+4*QA,SAND=0xf2dca4,SEAC=0x2f9fd8,GRASS=0x7cc76a,HWC=0x2e2b36;
const RSEG=[{t:'s',x:0,z:-HD,dx:1,dz:0},{t:'a',cx:SZ,cz:0,th:-Math.PI/2},{t:'s',x:SZ+HD,z:0,dx:0,dz:1},{t:'a',cx:SZ,cz:SZ,th:0},
  {t:'s',x:SZ,z:SZ+HD,dx:-1,dz:0},{t:'a',cx:0,cz:SZ,th:Math.PI/2},{t:'s',x:-HD,z:SZ,dx:0,dz:-1},{t:'a',cx:0,cz:0,th:Math.PI}];
RSEG.forEach((g,i)=>{g.s0=Math.floor(i/2)*(SZ+QA)+(i%2?SZ:0);g.len=i%2?QA:SZ;});
// ponto do anel na posição s, deslocado 'off' m para fora (negativo = para dentro); dx,dz = sentido de s crescente
function ringPt(s,off=0){s=((s%RLEN)+RLEN)%RLEN;let g=RSEG[7];for(const q of RSEG)if(s<q.s0+q.len){g=q;break;}const u=s-g.s0;
  if(g.t==='s')return{x:g.x+g.dx*u+g.dz*off,z:g.z+g.dz*u-g.dx*off,dx:g.dx,dz:g.dz};
  const th=g.th+u/HD,c=Math.cos(th),sn=Math.sin(th);return{x:g.cx+(HD+off)*c,z:g.cz+(HD+off)*sn,dx:-sn,dz:c};}
// s do anel mais perto de (x,z)
function ringS(x,z){let best=0,bd=1e9;for(let s=0;s<RLEN;s+=20){const p=ringPt(s),d=(p.x-x)**2+(p.z-z)**2;if(d<bd){bd=d;best=s;}}
  for(let s=best-20;s<=best+20;s+=1){const p=ringPt(s),d=(p.x-x)**2+(p.z-z)**2;if(d<bd){bd=d;best=s;}}return((best%RLEN)+RLEN)%RLEN;}
const MC={x:Math.round(SZ*0.32),z:-HD-HH-250},LH={x:SZ+118,z:SZ+118},PZ={x:SZ/2,z:SZ+HD+HH+80},CONT={z:450,x0:SZ+HD+HH,x1:SZ+HD+HH+470},PORT={z:1550,x0:-HD-HH-175,x1:-HD-HH};
// junções da rodovia: saídas numeradas para a cidade + ponte do continente, porto e praça do letreiro
const EXN=[2,6,10,14,18],EXW=[3,6,14,17],JUN=[];
(()=>{for(const L of EXN){JUN.push({s:L*P,k:'city',cx:L*P,cz:0});JUN.push({s:2*(SZ+QA)+SZ-L*P,k:'city',cx:L*P,cz:SZ});}
  for(const j of EXW){JUN.push({s:SZ+QA+j*P,k:'city',cx:SZ,cz:j*P});JUN.push({s:3*(SZ+QA)+SZ-j*P,k:'city',cx:0,cz:j*P});}
  JUN.push({s:SZ+QA+CONT.z,k:'cont',ex:CONT.x1-60,ez:CONT.z},{s:3*(SZ+QA)+SZ-PORT.z,k:'port',ex:PORT.x0+25,ez:PORT.z},{s:2*(SZ+QA)+SZ-PZ.x,k:'praia',ex:PZ.x,ez:PZ.z-30});
  JUN.sort((a,b)=>a.s-b.s);let n=0;for(const j of JUN)if(j.k==='city')j.n=++n;})();
const BIGC=[],landX=[{x:MC.x,z:MC.z,r:255},{x:PZ.x,z:PZ.z,r:118},{x0:CONT.x0-6,x1:CONT.x1,z0:CONT.z-12,z1:CONT.z+12},{x0:PORT.x0,x1:PORT.x1+6,z0:PORT.z-12,z1:PORT.z+12}];
let CZ0=0,CZ1=0;
const dbox=(x,z)=>Math.hypot(Math.max(0,-x,x-SZ),Math.max(0,-z,z-SZ));
const onLand=(x,z)=>dbox(x,z)<LANDR||landX.some(l=>l.r?Math.hypot(x-l.x,z-l.z)<l.r:inRect(l,x,z));
const islandOf=z=>z<RIVER*P+P/2?'M':'F';
const PODS=[{x:PZ.x,y:4.6,z:PZ.z-14},{x:PZ.x+11,y:3.1,z:PZ.z-14},{x:PZ.x-11,y:2.1,z:PZ.z-14}];
const MFX={a:null,b:null,beams:[],t:0};
// faixa contínua ao longo do anel (asfalto, linhas, barreiras)
function strip(s0,s1,off,y,h,w,col,mat=MV){
  for(const g of RSEG){const a=Math.max(s0,g.s0),b=Math.min(s1,g.s0+g.len);if(b-a<0.01)continue;const n=g.t==='s'?1:Math.max(1,Math.ceil((b-a)/14));
    for(let q=0;q<n;q++){const p0=ringPt(a+(b-a)*q/n,off),p1=ringPt(a+(b-a)*(q+1)/n,off),dx=p1.x-p0.x,dz=p1.z-p0.z,l=g.t==='s'?Math.hypot(dx,dz):Math.hypot(dx,dz)*(HD+off+w/2)/(HD+off)+0.3;
      put(mat,BX(1,1,1),col,(p0.x+p1.x)/2,y,(p0.z+p1.z)/2,Math.atan2(-dz,dx),0,0,[l,h,w]);}}}
function barrier(a,b,off,col,h,w){strip(a,b,off,h/2,h,w,col);
  for(const g of RSEG){const u0=Math.max(a,g.s0),u1=Math.min(b,g.s0+g.len);if(u1-u0<0.01)continue;
    if(g.t==='s'){const p0=ringPt(u0,off),p1=ringPt(u1,off);solids.push({x0:Math.min(p0.x,p1.x)-0.8,x1:Math.max(p0.x,p1.x)+0.8,z0:Math.min(p0.z,p1.z)-0.8,z1:Math.max(p0.z,p1.z)+0.8,h});}
    else for(let u=u0;u<=u1;u+=2.4){const p=ringPt(u,off);addCircle(p.x,p.z,0.8,h);}}}
function roundLand(off,y,col){const h=0.4,c=y-h/2;V(BX(SZ,h,off),col,SZ/2,c,-off/2);V(BX(SZ,h,off),col,SZ/2,c,SZ+off/2);
  for(const[a,b]of[[0,CZ0],[CZ1,SZ]]){V(BX(off,h,b-a),col,-off/2,c,(a+b)/2);V(BX(off,h,b-a),col,SZ+off/2,c,(a+b)/2);}
  for(const[x,z]of[[0,0],[SZ,0],[0,SZ],[SZ,SZ]])V(CY(off,off,h,48),col,x,c,z);}
const STC=new Map();
function textTex2(t,bg,fg,sub){const k=t+'|'+bg+'|'+fg+'|'+sub;if(STC.has(k))return STC.get(k);const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,512,128);g.strokeStyle=fg;g.lineWidth=5;g.strokeRect(9,9,494,110);
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';let fs=sub?50:60;g.font=fs+'px Bungee, sans-serif';while(g.measureText(t).width>470&&fs>20){fs-=4;g.font=fs+'px Bungee, sans-serif';}g.fillText(t,256,sub?50:66);
  if(sub){let f2=26;g.font='800 '+f2+'px Rubik, sans-serif';while(g.measureText(sub).width>470&&f2>12){f2-=2;g.font='800 '+f2+'px Rubik, sans-serif';}g.fillText(sub,256,96);}const tx=new THREE.CanvasTexture(c);tx.anisotropy=4;STC.set(k,tx);return tx;}
function board(t,sub,w,h,x,y,z,ry,bg='#1f6b3a',fg='#ffffff',two){const mk=r=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:textTex2(t,bg,fg,sub)}));m.position.set(x,y,z);m.rotation.y=r;CB.add(m);FARL.push(m);};mk(ry);if(two)mk(ry+Math.PI);}
// placa sobre um poste ao lado da via, virada para quem vem
function postSign(t,sub,x,z,ry,bg,fg,h=7){V(CY(0.22,0.26,h,6),0x2b2b35,x,h/2,z);V(BX(9.4,2.4,0.3),0x2b2b35,x,h+1.1,z,ry);board(t,sub,9,2.2,x+Math.sin(ry)*0.17,h+1.1,z+Math.cos(ry)*0.17,ry,bg,fg);addCircle(x,z,0.5);}
function palm(x,z,s=1){let px=x,py=0,lean=(rnd()-0.5)*0.5,lz=(rnd()-0.5)*0.5;for(let q=0;q<6;q++){V(CY(0.42*s,0.5*s,2.1*s,6),q%2?0x9c7a52:0x8a6a45,px,py+1.05*s,z+lz*q*0.3,0,lz*0.3,lean*0.3);px+=lean*0.55*s;py+=2*s;}
  const top=py,cx=px,cz=z+lz*1.8;V(IC(0.8*s),0x6b4a2b,cx,top,cz);
  for(let q=0;q<7;q++){const a=q/7*Math.PI*2+rnd()*0.3;V(BX(1.6*s,0.25*s,6*s),pick([0x3f9b4f,0x58b15a,0x2f8a55]),cx+Math.sin(a)*2.8*s,top-0.9*s,cz+Math.cos(a)*2.8*s,a,0.45);}addCircle(x,z,0.7*s);}
function umbrella(x,z){const c=pick([0xff4d5e,0x3a8ed8,0xffb320,0x2a9d8f,0xff6b9a]);V(CY(0.08,0.08,3,5),0xfff7ea,x,1.5,z);V(CO(2.4,0.9,10),c,x,3.2,z);V(BX(1.2,0.06,2.2),pick([0xfff7ea,0xffb320,0x3ee0c0]),x+1.6,0.02,z+0.6,rnd());}
function billboard(t,sub,x,z,ry){for(const o of[-5,5])V(BX(0.6,9,0.6),0x5b5560,x+Math.cos(ry)*o,4.5,z-Math.sin(ry)*o);V(BX(17,7,0.5),0x2b2b35,x,11.5,z,ry);
  const bg=pick(['#ff4d5e','#2a9d8f','#3a8ed8','#8338ec','#2a1838','#ff8a1f']);board(t,sub,16,6,x+Math.sin(ry)*0.27,11.5,z+Math.cos(ry)*0.27,ry,bg,'#fff7ea');board(t,sub,16,6,x-Math.sin(ry)*0.27,11.5,z-Math.cos(ry)*0.27,ry+Math.PI,bg,'#fff7ea');
  solids.push({x0:x-1.5,x1:x+1.5,z0:z-1.5,z1:z+1.5,h:99});}
const ADS=[['ILHAS MF','duas ilhas, um só coração'],['MORRO DA CRUZ','vista mais linda das ilhas'],['ÚLTIMO DESTINO','entregas expressas desde 1987'],['PIZZA DA NONNA','entrega em 30 min ou é grátis'],
  ['RÁDIO MF 99.1','a trilha sonora da rodovia'],['SORVETE GELADINHO','o mais gelado da praia'],['CORRIDA MF','vem pro asfalto, vem!'],['OFICINA DO ZÉ','pintura em 5 minutos'],['PRAIA DO AMOR','saída 10 · praça do letreiro'],['BALSA MF','porto das ilhas · saída oeste']];
function buildWorld(M1,M2){CZ0=RIVER*P+W/2;CZ1=(RIVER+1)*P-W/2;BIGC.length=0;STC.clear();
  // mar, espuma, areia e gramado
  for(let x=-2400;x<SZ+2400;x+=400)for(let z=-2400;z<SZ+2400;z+=400){if(x>0&&x+400<SZ&&z>0&&z+400<SZ)continue;V(BX(400,0.2,400),SEAC,x+200,-0.55,z+200);}
  roundLand(LANDR+9,-0.32,0x9fe3f2);roundLand(LANDR,-0.18,SAND);roundLand(HD+HH+3,-0.09,GRASS);
  for(const l of landX)if(l.r){V(CY(l.r+9,l.r+9,0.4,40),0x9fe3f2,l.x,-0.52,l.z);V(CY(l.r,l.r,0.4,40),SAND,l.x,-0.38,l.z);}
  for(let q=0;q<260;q++){const a=rnd()*Math.PI*2,r=SZ*0.62+rnd()*900,x=SZ/2+Math.cos(a)*r,z=SZ/2+Math.sin(a)*r;if(onLand(x,z)||dbox(x,z)<LANDR+20)continue;V(BX(3+rnd()*7,0.05,0.4),0xbfeefe,x,-0.17,z,rnd()*0.3);}
  // canal entre as ilhas, saindo da cidade até o mar
  for(const[a,b]of[[-LANDR-12,-HD-HH],[-HD+HH,-W/2],[SZ+W/2,SZ+HD-HH],[SZ+HD+HH,SZ+LANDR+12]]){waterRects.push({x0:a,x1:b,z0:CZ0,z1:CZ1});for(const z of[CZ0,CZ1])V(BX(b-a,1.4,1.2),0x9a948c,(a+b)/2,-0.1,z);}
  // serra do canal também nas margens da rodovia
  for(const sd of[-1,1])for(const[z0,z1]of[[M1*P+W/2,CZ0-2],[CZ1+2,(M2+1)*P-W/2]]){
    const ins=sd<0?[-HD+HH+1.5,-W/2]:[SZ+W/2,SZ+HD-HH-1.5],out=sd<0?[-LANDR-4,-HD-HH-1.5]:[SZ+HD+HH+1.5,SZ+LANDR+4];
    for(const[a,b]of[ins,out]){solids.push({x0:a,x1:b,z0,z1,h:99});V(BX(b-a,0.5,z1-z0),0x6b9e4f,(a+b)/2,0.2,(z0+z1)/2);
      for(let q=0;q<4;q++){const r=Math.round(18+rnd()*14),h=Math.round(40+rnd()*80),x=a+r*0.7+rnd()*Math.max(1,b-a-r*1.4),z=z0+r*0.7+rnd()*Math.max(1,z1-z0-r*1.4);V(CO(r,h,6),pick(ROCK),x,h/2,z,rnd()*3);}
      for(let q=0;q<8;q++)V(CO(2.2,7,6),0x2f6b3a,a+3+rnd()*(b-a-6),3.5,z0+3+rnd()*(z1-z0-6));}
    const xh=sd<0?-HD:SZ+HD;for(const s2 of[-1,1])V(BX(3,14,z1-z0),0x7a6a58,xh+s2*(HH+3),7,(z0+z1)/2);}
  // rodovia: asfalto, faixas, canteiro central, guard-rails, postes e placas
  strip(0,RLEN,0,-0.05,0.1,HWW,HWC);
  for(const o of[-HH+1.3,HH-1.3])strip(0,RLEN,o,0.02,0.04,0.35,LINE);for(const o of[-1.5,1.5])strip(0,RLEN,o,0.02,0.04,0.25,YEL);
  for(let s=0;s<RLEN;s+=14)for(const o of[-7.75,7.75]){const p=ringPt(s,o);put(MV,BX(1,1,1),LINE,p.x,0.02,p.z,Math.atan2(-p.dz,p.dx),0,0,[4.2,0.04,0.3]);}
  const gp=f=>JUN.filter(f).map(j=>[j.s-17,j.s+17]),minus=G=>{const out=[];let a=0;for(const[g0,g1]of G.sort((p,q)=>p[0]-q[0])){if(g0>a)out.push([a,g0]);a=Math.max(a,g1);}if(a<RLEN)out.push([a,RLEN]);return out;};
  for(const[off,G,col,h,w]of[[0,gp(()=>true),0xb9b4c4,1.1,0.9],[-HH,gp(j=>j.k==='city'),0xd6d6e0,1.0,0.35],[HH,gp(j=>j.k!=='city'),0xd6d6e0,1.0,0.35]])for(const[a,b]of minus(G))barrier(a,b,off,col,h,w);
  for(let s=45;s<RLEN;s+=90){if(JUN.some(j=>Math.abs(j.s-s)<30))continue;const p=ringPt(s,0);V(CY(0.22,0.3,12,6),0x8f8a99,p.x,6,p.z);put(MV,BX(1,1,1),0x8f8a99,p.x,11.8,p.z,Math.atan2(-p.dz,p.dx),0,0,[0.3,0.3,10]);
    for(const k of[-1,1])put(MV,BX(1,1,1),0xfff1b8,p.x-p.dz*5*k,11.55,p.z+p.dx*5*k,Math.atan2(-p.dz,p.dx),0,0,[1.6,0.3,0.8]);addCircle(p.x,p.z,0.5,12);}
  // pontes da rodovia sobre o canal (estaiadas): o "portal" das ilhas
  for(const xh of[-HD,SZ+HD]){const zc=(CZ0+CZ1)/2,L=CZ1-CZ0+34;V(BX(HWW+3,2.4,L),0xcfc6ba,xh,-1.35,zc);for(const dz of[-L/2+8,0,L/2-8])V(BX(6,9,4),0xbdb7c8,xh,-5.5,zc+dz);
    for(const s2 of[-1,1]){const tx=xh+s2*(HH+2.4);V(BX(2.6,62,2.6),0xfff7ea,tx,31,zc);V(BX(3.2,1.2,3.2),0xff4d5e,tx,62.6,zc);
      for(let k=10;k<=38;k+=7)for(const sg of[-1,1]){const len=Math.hypot(54,k);V(BX(0.22,len,0.22),0xe9e4dc,tx-s2*0.5,28,zc+sg*k/2,0,Math.atan2(-sg*k,54));}}
    V(BX(HWW+7.5,2.2,2.2),0xfff7ea,xh,54,zc);board('ILHAS MF','ILHA M  ⇄  ILHA F',22,5.5,xh,50.5,zc,0,'#2a1838','#ffb320',true);}
  for(const j of JUN){
    // pórticos com a placa de saída, um para cada sentido, antes da junção
    const t=j.k==='city'?'SAÍDA '+j.n:j.k==='cont'?'CONTINENTE':j.k==='port'?'PORTO':'PRAÇA MF',
      sub=j.k==='city'?'ILHA '+islandOf(j.cz)+' · '+STREETS[(j.n*3)%STREETS.length].toUpperCase():j.k==='cont'?'PEDÁGIO · SAÍDA DAS ILHAS':j.k==='port'?'BALSA PARA O CONTINENTE':'LETREIRO · PRAIA DO AMOR';
    for(const dir of[1,-1]){const sg=j.s-dir*110,p=ringPt(sg,0),hx=p.dx*dir,hz=p.dz*dir,ry=Math.atan2(-hx,-hz),o0=dir>0?-HH-1:1.1,o1=dir>0?-1.1:HH+1;
      const a=ringPt(sg,o0),b=ringPt(sg,o1),m=ringPt(sg,dir>0?-8:8);for(const q of[a,b]){V(BX(0.6,10,0.6),0x5b5560,q.x,5,q.z);addCircle(q.x,q.z,0.6);}
      put(MV,BX(1,1,1),0x5b5560,m.x,9.6,m.z,ry+Math.PI/2,0,0,[0.5,0.5,HH+1]);board(t,sub,12.5,3.1,m.x-hx*0.3,8.4,m.z-hz*0.3,ry,j.k==='city'?'#1f6b3a':'#2a5fae','#ffffff');}
    if(j.k==='city'){const ns=Math.abs(ringPt(j.s).dx)>0.5,sg=ns?(j.cz>0?1:-1):(j.cx>0?1:-1),e0=(ns?j.cz:j.cx)+sg*W/2,e1=(ns?j.cz:j.cx)+sg*(HD-HH),m=(e0+e1)/2,l=Math.abs(e1-e0);
      const at=(geo,col,o,y,u)=>ns?V(geo,col,j.cx+o,y,u):V(geo,col,u,y,j.cz+o,Math.PI/2);
      at(BX(W,0.1,l+2),HWC,0,-0.05,m);at(BX(0.25,0.04,l),YEL,-0.35,0.02,m);at(BX(0.25,0.04,l),YEL,0.35,0.02,m);at(BX(0.3,0.04,l),LINE,-12.2,0.02,m);at(BX(0.3,0.04,l),LINE,12.2,0.02,m);
      for(let u=Math.min(e0,e1)+4;u<Math.max(e0,e1)-3;u+=9){at(BX(0.3,0.04,3.5),LINE,-7,0.02,u);at(BX(0.3,0.04,3.5),LINE,7,0.02,u);}
      const sx=ns?j.cx+W/2+2.5:e0+sg*6,sz=ns?e0+sg*6:j.cz+W/2+2.5;postSign('RODOVIA MF','SAÍDA '+j.n+' · ANEL DAS ILHAS',sx,sz,ns?(sg<0?0:Math.PI):(sg<0?Math.PI/2:-Math.PI/2),'#1f6b3a','#ffffff');}}
  // beira da rodovia: árvores, outdoors e um posto; beira-mar: coqueiros, guarda-sóis, salva-vidas
  const busy=(x,z)=>JUN.some(j=>{const p=ringPt(j.s);return Math.hypot(p.x-x,p.z-z)<38||(j.k==='city'&&(Math.abs(x-j.cx)<22&&Math.abs(z-j.cz)<HD||Math.abs(z-j.cz)<22&&Math.abs(x-j.cx)<HD));})||(z>M1*P-10&&z<(M2+1)*P+10&&(x<0||x>SZ));
  let ad=0;for(let s=60;s<RLEN;s+=26){for(const o of[-HH-18,-HH-48,-HH-74]){const p=ringPt(s+(rnd()-0.5)*14,o+(rnd()-0.5)*8);if(busy(p.x,p.z)||dbox(p.x,p.z)<W/2+6)continue;if(rnd()<0.75)tree(p.x,p.z,1+rnd()*0.4);}
    if(s%390<26){const p=ringPt(s,-HH-30);if(!busy(p.x,p.z))billboard(...ADS[ad++%ADS.length],p.x,p.z,Math.atan2(p.dx,p.dz)+Math.PI/2);}
    for(const o of[HH+22,HH+44]){const p=ringPt(s+(rnd()-0.5)*16,o+(rnd()-0.5)*10);if(busy(p.x,p.z)||!onLand(p.x,p.z)||Math.hypot(p.x-MC.x,p.z-MC.z)<235||Math.hypot(p.x-PZ.x,p.z-PZ.z)<100)continue;if(rnd()<0.7)palm(p.x,p.z,0.9+rnd()*0.3);else if(rnd()<0.6)umbrella(p.x,p.z);}
    if(s%700<26){const p=ringPt(s,HH+34);if(!busy(p.x,p.z)&&onLand(p.x,p.z)&&Math.hypot(p.x-MC.x,p.z-MC.z)>235){V(BX(0.3,5,0.3),0xfff7ea,p.x-1,2.5,p.z);V(BX(0.3,5,0.3),0xfff7ea,p.x+1,2.5,p.z);V(BX(3,2.2,3),0xff4d5e,p.x,6,p.z);V(CO(2.4,1.4,4),0xfff7ea,p.x,7.8,p.z,Math.PI/4);addCircle(p.x,p.z,1.6,9);}}}
  {const p=ringPt(SZ*0.62,-HH-34);V(BX(26,0.4,18),0xd8cfc2,p.x,0.2,p.z);for(const dx of[-8,8])V(BX(0.8,6,0.8),0xfff7ea,p.x+dx,3,p.z);V(BX(26,1.2,14),0xff4d5e,p.x,6.6,p.z);V(BX(26.2,0.4,14.2),0xfff7ea,p.x,6,p.z);
    for(const dx of[-4,4]){V(BX(1.2,2,1.6),0x3a8ed8,p.x+dx,1.2,p.z);addCircle(p.x+dx,p.z,1);}board('POSTO MF','combustível · café · banheiro',12,3,p.x,8.6,p.z-7.15,Math.PI,'#ff4d5e','#fff7ea',true);V(BX(14,5,8),0xfff7ea,p.x,2.5,p.z+13);solids.push({x0:p.x-7,x1:p.x+7,z0:p.z+9,z1:p.z+17,h:99});}
  // ponte para o continente com pedágio (saída leste) e porto da balsa (saída oeste)
  {const{z,x0,x1}=CONT,cx=(x0+x1)/2,l=x1-x0;V(BX(l,0.1,22),HWC,cx,-0.05,z);V(BX(l,2.4,25),0xcfc6ba,cx,-1.35,z);V(BX(l,0.04,0.3),YEL,cx,0.02,z);
    for(const s2 of[-1,1]){V(BX(l,1.1,0.5),0xd94a3a,cx,0.55,z+s2*11.8);solids.push({x0,x1,z0:z+s2*11.8-0.8,z1:z+s2*11.8+0.8,h:1.1});}
    for(let x=x0+30;x<x1-10;x+=40)V(BX(4,10,5),0xbdb7c8,x,-6,z);for(let x=x0+20;x<x1-60;x+=50)for(const s2 of[-1,1]){V(CY(0.18,0.22,9,6),0x8f8a99,x,4.5,z+s2*11.4);V(BX(0.6,0.3,2.4),0xfff1b8,x,9,z+s2*10.4);}
    const tx=x1-60;V(BX(8,1.2,28),0xffd23f,tx,8,z);for(const dz of[-12,-4,4,12])V(BX(0.7,7.5,0.7),0xfff7ea,tx,3.8,z+dz);for(const dz of[-8,0,8]){V(BX(3,3,2),0xfff7ea,tx,1.5,z+dz);addCircle(tx,z+dz,1.4,4);}
    board('PEDÁGIO','SAÍDA DAS ILHAS MF · BOA VIAGEM',14,3.4,tx-4.1,8,z,-Math.PI/2,'#2a1838','#ffd23f');V(BX(2,4,24),0x9a948c,x1-1,2,z);solids.push({x0:x1-3,x1:x1+2,z0:z-12,z1:z+12,h:99});
    board('CONTINENTE','VOLTE SEMPRE ÀS ILHAS MF',14,3.4,x1-2.05,6,z,-Math.PI/2,'#2a5fae','#ffffff');}
  {const{z,x0,x1}=PORT,cx=(x0+x1)/2,l=x1-x0;V(BX(l,0.3,22),0xa0703c,cx,-0.12,z);for(let x=x0+2;x<x1;x+=2.2)V(BX(0.12,0.31,22),0x8a5c33,x,-0.11,z);V(BX(l,2.4,24),0x6b4430,cx,-1.5,z);
    for(const s2 of[-1,1]){for(let x=x0+4;x<x1;x+=8)V(CY(0.4,0.5,1.4,8),0x2b2b35,x,0.7,z+s2*11.3);solids.push({x0,x1,z0:z+s2*11.3-0.8,z1:z+s2*11.3+0.8,h:1.3});}
    solids.push({x0:x0-3,x1:x0+1.5,z0:z-12,z1:z+12,h:99});V(BX(1.5,2,24),0xffd23f,x0+0.5,1,z);
    const bz=x0-14,g=[[BX(22,6,72),0xfff7ea,bz,0,z],[BX(22.4,1.6,72.4),0x3a8ed8,bz,2.6,z],[BX(16,6,30),0xfff7ea,bz,6,z+12],[BX(16.2,1.6,30.2),0x23202b,bz,7.2,z+12],[CY(1.8,2,8,10),0xff4d5e,bz,12,z+20],[BX(20,0.6,34),0xd6d6e0,bz,3.3,z-18]];
    for(const q of g)V(...q);for(const x of[bz-8,bz-3,bz+2])V(BX(3,1.8,6),pick(TCOL),x,4.5,z-22);solids.push({x0:bz-11,x1:bz+11,z0:z-36,z1:z+36,h:99});
    board('PORTO DAS ILHAS','BALSA MF · ILHAS ⇄ CONTINENTE',16,4,x1-8,9,z+12.2,0,'#2a5fae','#ffffff',true);V(BX(0.5,9,0.5),0x2b2b35,x1-14.6,4.5,z+12.3);V(BX(0.5,9,0.5),0x2b2b35,x1-1.4,4.5,z+12.3);}
  // Morro da Cruz: a montanha com a cruz gigante (sem neblina, aparece de qualquer canto das ilhas)
  {const{x,z}=MC,fc=city.fog.color,L=(c,a)=>new THREE.Color(c).lerp(fc,a).getHex();BIGC.push({x,z,r:205});
    put(MMT,CY(115,215,150,11),L(0x4f8a43,0.18),x,75,z,0.2);put(MMT,CY(42,118,140,10),L(0x6b8f4f,0.15),x,220,z,0.9);put(MMT,CY(30,44,14,10),L(0x8a7b66,0.1),x,297,z,0.4);
    for(let q=0;q<9;q++){const a=q/9*Math.PI*2+0.3,r=150+rnd()*30;put(MMT,CO(36,70+rnd()*50,7),L(pick([0x5f8f4a,0x6b7f55,0x4f8a43]),0.18),x+Math.cos(a)*r,40,z+Math.sin(a)*r,rnd()*3);}
    put(MMT,CY(9,12,8,10),0xe9e1d2,x,308,z);put(MMT,BX(8,66,8),0xfffaf0,x,345,z);put(MMT,BX(42,8,8),0xfffaf0,x,358,z);
    const sp=ringPt(MC.x,-HH-9);postSign('MORRO DA CRUZ','o mirante mais alto das ilhas',sp.x+40,sp.z,Math.PI,'#2a1838','#ffd23f');}
  // farol
  {const{x,z}=LH;BIGC.push({x,z,r:7});for(let q=0;q<6;q++)V(CY(5.4-q*0.35,5.75-q*0.35,6,14),q%2?0xff4d5e:0xfff7ea,x,3+q*6,z);V(CY(3.4,3.4,4,12),0xfff3b0,x,38,z);V(CO(4.2,4,12),0xff4d5e,x,42,z);V(CY(6,6,0.8,14),0x2b2b35,x,36,z);}
  // praça do letreiro MF na praia (homenagem): letras gigantes com lâmpadas, coração e pódio
  {const{x:cx,z:pz}=PZ;V(CY(76,76,0.2,44),0xe9dfcf,cx,-0.08,pz);V(CY(70,70,0.21,44),0xf3ece0,cx,-0.07,pz);for(let q=0;q<16;q++){const a=q/16*Math.PI*2;V(BX(0.4,0.22,14),0xd8cdb8,cx+Math.cos(a)*62,-0.06,pz+Math.sin(a)*62,-a);}
    for(let q=0;q<14;q++){const a=q/14*Math.PI*2;if(Math.abs(Math.sin(a)+1)<0.5)continue;palm(cx+Math.cos(a)*80,pz+Math.sin(a)*80,1.15);}
    for(const a of[0.7,1.3,1.9,2.45])for(const sx of[-1,1]){const lx=cx+sx*Math.cos(a)*58,lz=pz-Math.sin(a)*58*0.2-30;V(CY(0.15,0.2,6,6),0x2b2b35,lx,3,lz);V(SPH(0.6,8,6),0xfff1b8,lx,6.3,lz);addCircle(lx,lz,0.4);}
    mfSign(cx,pz+32);
    const POD=[[0,4.6,0xffd23f,'1'],[11,3.1,0xd6d6e0,'2'],[-11,2.1,0xd9935a,'3']];
    for(const[dx,h,c,n]of POD){V(BX(10.5,h,9),c,cx+dx,h/2,pz-14);V(BX(10.8,0.4,9.3),0xfff7ea,cx+dx,h-0.2,pz-14);board(n,'',3.2,3.2*Math.min(1,h/3.6),cx+dx,h/2,pz-18.55,Math.PI,'#2a1838','#ffd23f');solids.push({x0:cx+dx-5.25,x1:cx+dx+5.25,z0:pz-18.5,z1:pz-9.5,h});}
    board('PÓDIO','PRAÇA MF · PRAIA DO AMOR',10,2.5,cx,7.6,pz-9.4,Math.PI,'#2a1838','#ffd23f');V(BX(12,0.6,0.4),0x2a1838,cx,9.1,pz-9.3);}}
// as letras M e F: traços em coordenadas (u para a direita de quem lê, v para cima)
function mfSign(cx,zc){const y0=3,T=5.4,D=4.2,BA=new THREE.MeshBasicMaterial({color:0xfff2b0}),BB=new THREE.MeshBasicMaterial({color:0xfff2b0});noShadow.add(BA);noShadow.add(BB);MFX.a=BA;MFX.b=BB;
  V(BX(104,3,20),0xf3ece0,cx,1.5,zc);V(BX(108,0.6,24),0xe2d6c2,cx,0.3,zc);V(BX(104.4,0.5,20.4),0xffd23f,cx,3.1,zc);for(let q=0;q<3;q++)V(BX(34,0.5,1.4),0xe9dfcf,cx,0.25+q*0.5,zc-10.7-(2-q)*1.3);
  solids.push({x0:cx-52,x1:cx+52,z0:zc-10,z1:zc+10,h:99});board('ILHAS MF','PRAÇA DO LETREIRO · PRAIA DO AMOR',13,2.4,cx,1.6,zc-10.06,Math.PI,'#2a1838','#ffd23f');
  const LET={M:[[-12,0,-12,30],[12,0,12,30],[-12,29,0,9],[12,29,0,9],[-15.5,0.9,-8.5,0.9,1.8],[8.5,0.9,15.5,0.9,1.8],[-15.5,29.1,-10,29.1,1.8],[10,29.1,15.5,29.1,1.8]],
    F:[[-8,0,-8,30],[-8,27.3,12,27.3],[-8,15.2,8,15.2],[-11.5,0.9,-4.5,0.9,1.8],[11,23,11,30,2.6]]};
  let k=0;for(const[ch,uw]of[['M',-20],['F',20]])for(const[u0,v0,u1,v1,t=T]of LET[ch]){const du=u1-u0,dv=v1-v0,l=Math.hypot(du,dv)+(t===T?t*0.55:0),mu=uw+(u0+u1)/2,mv=y0+(v0+v1)/2,x=cx-mu,rz=Math.atan2(dv,-du);
    V(BX(l,t,D),0xffb320,x,mv,zc,0,0,rz);V(BX(Math.max(0.5,l-0.7),Math.max(0.5,t-0.9),0.5),0xfff7ea,x,mv,zc-D/2-0.2,0,0,rz);
    if(t===T)for(let q=0,n=Math.max(1,Math.round(l/2.3));q<=n;q++){const f=q/n-0.5;{const Ln=Math.hypot(du,dv);put(k++%2?BB:BA,SPH(0.42,6,4),0xffffff,x-du/Ln*f*(l-2),mv+dv/Ln*f*(l-2),zc-D/2-0.55);}}}
  const hs=new THREE.Shape();hs.moveTo(0,-5.5);hs.bezierCurveTo(-1.5,-3.8,-7,-1.2,-7,2.6);hs.bezierCurveTo(-7,5.6,-3.4,7.2,0,4.4);hs.bezierCurveTo(3.4,7.2,7,5.6,7,2.6);hs.bezierCurveTo(7,-1.2,1.5,-3.8,0,-5.5);
  const hg=new THREE.ExtrudeGeometry(hs,{depth:2.4,bevelEnabled:true,bevelSize:0.5,bevelThickness:0.5,bevelSegments:2});const heart=new THREE.Mesh(hg,new THREE.MeshBasicMaterial({color:0xff2d6f}));heart.position.set(cx,y0+19,zc-1.2);heart.rotation.y=Math.PI;CB.add(heart);MFX.heart=heart;
  const bm=new THREE.MeshBasicMaterial({color:0xfff2c0,transparent:true,opacity:0.16,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});MFX.beams=[];
  for(const dx of[-34,-14,14,34]){const c=new THREE.Mesh(new THREE.CylinderGeometry(6.5,1.2,36,14,1,true),bm);c.position.set(cx+dx,20,zc-8);c.rotation.x=0.28;CB.add(c);}
  for(const dx of[-48,48]){const g=new THREE.Group(),c=new THREE.Mesh(new THREE.CylinderGeometry(14,2,420,14,1,true),new THREE.MeshBasicMaterial({color:0xfff7ea,transparent:true,opacity:0.1,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,fog:false}));
    c.position.y=210;g.add(c);g.position.set(cx+dx,3,zc+8);CB.add(g);MFX.beams.push({g,ph:dx>0?0:Math.PI});V(CY(2.2,2.6,3,12),0x2b2b35,cx+dx,1.5,zc+8);}}
function updMF(dt){if(!MFX.a)return;MFX.t+=dt;const on=Math.floor(MFX.t*4)%2;MFX.a.color.setHex(on?0xfff6c8:0x7a5a2a);MFX.b.color.setHex(on?0x7a5a2a:0xfff6c8);
  if(MFX.heart){const s=1+Math.max(0,Math.sin(MFX.t*5))*0.08;MFX.heart.scale.set(s,s,1);}for(const b of MFX.beams){b.g.rotation.z=Math.sin(MFX.t*0.5+b.ph)*0.5;b.g.rotation.x=Math.cos(MFX.t*0.37+b.ph)*0.3-0.15;}}
function ringGraph(){const ps=JUN.map(j=>j.s);for(const g of RSEG){ps.push(g.s0);if(g.t==='a')for(let q=1;q<6;q++)ps.push(g.s0+g.len*q/6);}
  const ss=[...new Set(ps.map(s=>Math.round(s*100)/100))].sort((a,b)=>a-b),ids=ss.map(s=>{const p=ringPt(s);return node(p.x,p.z);});
  for(let q=0;q<ids.length;q++){const a=ids[q],b=ids[(q+1)%ids.length];if(a!==b)edge(a,b,'hw');}
  for(const j of JUN){const p=ringPt(j.s),r=node(p.x,p.z);
    if(j.k==='city'){const c=nodeKey.get(Math.round(j.cx)+','+Math.round(j.cz));if(c!=null)edge(c,r,'av');}else{j.end=node(j.ex,j.ez);edge(r,j.end,'av');}}}
/* ---------- céu: aviões e helicópteros ---------- */
const MAIR=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,fog:false});
const airM=p=>{const m=new THREE.Mesh(merge(p.map(q=>xf(...q))),MAIR);return m;};
function planeModel(c1){const g=new THREE.Group(),A=Math.PI/2;g.add(airM([[CY(2.2,2.2,30,12),0xfafafa,0,0,0,0,A],[CO(2.2,6,12),0xfafafa,0,0,18,0,A],[CO(2.2,6,12),0xfafafa,0,0.5,-18,0,-A],[BX(4.46,0.8,27),c1,0,-0.6,0],
  [BX(4.42,0.45,20),0x2a3550,0,0.7,2],[BX(36,0.5,6),0xe4e4ec,0,-0.7,1],[BX(12,0.4,3.4),0xe4e4ec,0,0.9,-16],[BX(0.5,7,4.4),c1,0,4.2,-16.5],[CY(1.1,1.1,4.6,10),0x8f8a99,-7.5,-1.8,2.8,0,A],[CY(1.1,1.1,4.6,10),0x8f8a99,7.5,-1.8,2.8,0,A]]));
  const cm=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.42,depthWrite:false,fog:false});for(const x of[-7.5,7.5]){const c=new THREE.Mesh(new THREE.BoxGeometry(1.1,1.1,260),cm);c.position.set(x,-1.8,-134);g.add(c);}return g;}
function heliModel(c1,c2){const g=new THREE.Group();g.add(airM([[SPH(2.4,12,9),c1,0,0,0,0,0,0,[1,0.95,1.55]],[SPH(1.9,10,8),0x2a3550,0,0.4,1.6,0,0,0,[0.95,0.8,0.9]],[BX(0.7,0.7,8),c1,0,0.4,-6.5],[BX(0.2,2.6,1.4),c2,0,1.4,-10.2],
  [BX(0.2,0.2,6),0x2b2b35,-1.4,-2.6,0],[BX(0.2,0.2,6),0x2b2b35,1.4,-2.6,0],[BX(0.15,1.2,0.15),0x2b2b35,-1.4,-2,1.4],[BX(0.15,1.2,0.15),0x2b2b35,1.4,-2,1.4],[BX(0.15,1.2,0.15),0x2b2b35,-1.4,-2,-1.4],[BX(0.15,1.2,0.15),0x2b2b35,1.4,-2,-1.4],
  [BX(4.9,0.6,3),c2,0,-0.2,0.2],[CY(0.3,0.3,0.8,6),0x2b2b35,0,2.6,0]]));
  const rot=airM([[BX(15,0.12,0.6),0x2b2b35,0,0,0],[BX(0.6,0.12,15),0x2b2b35,0,0,0]]);rot.position.y=3;g.add(rot);const tr=airM([[BX(0.1,2.6,0.4),0x2b2b35,0,0,0]]);tr.position.set(0.25,1.4,-10.2);g.add(tr);g.userData={rot,tr};return g;}
const AIR=[];let FLY=null;
function newPlane(){const g=planeModel(pick([0xff4d5e,0x3a8ed8,0x8338ec,0x2a9d8f]));city.add(g);const a={k:'plane',g,v:80,d:1e9};respawnPlane(a);return a;}
function respawnPlane(a){const h=Math.random()*Math.PI*2,cx=SZ/2+(Math.random()-0.5)*1600,cz=SZ/2+(Math.random()-0.5)*1600;a.dx=Math.sin(h);a.dz=Math.cos(h);a.x=cx-a.dx*3600;a.z=cz-a.dz*3600;a.y=210+Math.random()*80;a.d=0;a.g.rotation.set(0,h,0);}
function newHeli(c1,c2,orb){const g=heliModel(c1,c2);city.add(g);return{k:'heli',g,orb,home:{...orb},th:Math.random()*6.28,x:orb.x,z:orb.z,y:orb.y};}
function spawnAir(){for(const a of AIR)city.remove(a.g);AIR.length=0;AIR.push(newPlane(),newPlane());const p=newPlane();p.d=3500;AIR.push(p);
  AIR.push(newHeli(0xff4d5e,0xfff7ea,{x:PZ.x,z:PZ.z-260,r:240,y:80,w:0.22}),newHeli(0x3a8ed8,0xffd23f,{x:MC.x,z:MC.z+80,r:320,y:170,w:0.14}));}
// voo rasante sobre a largada (a abertura da corrida)
function flyover(x,z,a){if(!FLY){FLY={k:'plane',g:planeModel(0xffb320),v:120,d:0};FLY.g.scale.setScalar(1.3);city.add(FLY.g);}
  FLY.dx=Math.sin(a);FLY.dz=Math.cos(a);FLY.x=x-FLY.dx*700;FLY.z=z-FLY.dz*700;FLY.y=38;FLY.d=0;FLY.g.rotation.set(0,a,0);FLY.g.visible=true;FLY.live=true;FLY.snd=false;}
function heliTo(i,o){const h=AIR.filter(a=>a.k==='heli')[i];if(h)h.orb=o?{...h.home,...o}:{...h.home};}
function updAir(dt){for(const a of AIR){if(a.k==='plane'){a.x+=a.dx*a.v*dt;a.z+=a.dz*a.v*dt;a.d+=a.v*dt;if(a.d>7200)respawnPlane(a);a.g.position.set(a.x,a.y,a.z);}
    else{const o=a.orb;a.th+=o.w*dt;const tx=o.x+Math.cos(a.th)*o.r,tz=o.z+Math.sin(a.th)*o.r,k2=Math.min(1,dt*0.8);const ox=a.x,oz=a.z;a.x+=(tx-a.x)*k2;a.z+=(tz-a.z)*k2;a.y+=(o.y-a.y)*k2;
      const vx=(a.x-ox)/Math.max(dt,1e-3),vz=(a.z-oz)/Math.max(dt,1e-3);a.g.position.set(a.x,a.y,a.z);if(Math.hypot(vx,vz)>2)a.g.rotation.y=Math.atan2(vx,vz);a.g.rotation.z=-clamp(Math.hypot(vx,vz)*0.004,0,0.25);a.g.rotation.x=0.1;
      a.g.userData.rot.rotation.y+=dt*28;a.g.userData.tr.rotation.x+=dt*40;}}
  if(FLY&&FLY.live){FLY.x+=FLY.dx*FLY.v*dt;FLY.z+=FLY.dz*FLY.v*dt;FLY.d+=FLY.v*dt;FLY.g.position.set(FLY.x,FLY.y,FLY.z);if(!FLY.snd&&FLY.d>480){FLY.snd=true;sfx('jet');}if(FLY.d>2000){FLY.live=false;FLY.g.visible=false;}}
  updMF(dt);}

function buildCity(S){seedFrom(S);ROUND.seed=S;
  if(CB){city.remove(CB);disposeTree(CB);}if(HR){city.remove(HR);disposeTree(HR);}CB=new THREE.Group();HR=new THREE.Group();city.add(CB,HR);BK.clear();CHM.length=0;FARL.length=0;MFX.a=null;
  solids.length=0;CG.clear();nodes.length=0;nodeKey.clear();edges.length=0;edgeKind.clear();alleyEdges.length=0;parkPonds.length=0;ramps.length=0;loops.length=0;gaps.length=0;waterRects.length=0;closures.length=0;blkR.length=0;fords.length=0;BLK.clear();bridges.length=0;nitros.length=0;balloons.length=0;peds.length=0;
  for(const k in types)delete types[k];for(let i=0;i<=N;i++){vLines[i].clear();hLines[i].clear();}for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){vLines[i].add(j*P);hLines[j].add(i*P);}
  const sky=pick(SKIES);city.background=skyTex(sky[0],sky[1]);city.fog.color.set(sky[1]);
  const cu=pick(CUSTS);ROUND.cust={name:cu[0],f:cu[1]};ROUND.addr=pick(STREETS)+', '+(10+Math.floor(rnd()*890));
  // duas cidades separadas por serra + rio + serra; só 4 travessias (rampa, ponte levadiça, vau e ponte)
  RIVER=9+Math.floor(rnd()*2);const M1=RIVER-1,M2=RIVER+1;for(let i=0;i<N;i++){types[i+','+RIVER]='river';types[i+','+M1]='mtn';types[i+','+M2]='mtn';}
  const cc=[];for(let L=1;L<N;L++)cc.push(L);shuffle(cc);const CR=[];for(const L of cc){if(CR.length>=4)break;if(CR.every(q=>Math.abs(q-L)>=3))CR.push(L);}
  const[LB,LD,LF,LN]=CR;for(let L=0;L<=N;L++)if(!CR.includes(L))for(const j of[M1,RIVER,M2])BLK.add(segKey('z',L,j));
  HILL.on=false;for(let t=0;t<40&&!HILL.on;t++){const hi=1+Math.floor(rnd()*(N-3)),hj=Math.floor(rnd()*(N-1));if(hj+1>=M1&&hj<=M2)continue;
    HILL.on=true;Object.assign(HILL,{i:hi,j:hj,x0:hi*P+W/2,x1:(hi+2)*P-W/2,z0:hj*P+W/2,z1:(hj+2)*P-W/2,X:(hi+1)*P,Z:(hj+1)*P});for(const[a,b]of[[0,0],[1,0],[0,1],[1,1]])types[(hi+a)+','+(hj+b)]='hill';}
  const free=[];for(let i=0;i<N;i++)for(let j=0;j<N;j++)if(!types[i+','+j])free.push([i,j]);shuffle(free);
  const d0=free[0],far=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]);
  const d1=free.find(c=>far(c,d0)>=14&&(c[1]<RIVER)!==(d0[1]<RIVER))||free.find(c=>(c[1]<RIVER)!==(d0[1]<RIVER))||free[1];
  DEP.i=d0[0];DEP.j=d0[1];types[d0[0]+','+d0[1]]='dep';types[d1[0]+','+d1[1]]='dst';
  let np=0;for(const[i,j]of free){if(np>=14)break;if(types[i+','+j])continue;types[i+','+j]='park';np++;}
  V(BX(SZ+W+2,1,SZ+W+2),ASPH,SZ/2,-0.5,SZ/2);
  if(HILL.on)buildHill();
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const x0=i*P+W/2,x1=(i+1)*P-W/2,z0=j*P+W/2,z1=(j+1)*P-W/2,cx=(x0+x1)/2,cz=(z0+z1)/2,t=types[i+','+j];
    if(t==='river'){riverBlock(x0,x1,z0,z1,cx,cz);continue;}
    if(t==='mtn'){mtnBlock(x0,x1,z0,z1,cx,cz);continue;}
    V(BX(x1-x0,0.3,z1-z0),SIDE,cx,0.15,cz);V(BX(x1-x0+0.3,0.18,z1-z0+0.3),0x9a948c,cx,0.09,cz);
    if(t==='hill'){solids.push({x0,x1,z0,z1,h:99});continue;}
    if(t==='dst'){destino(x0,x1,z0,z1,cx,cz);continue;}
    if(t==='dep'){deposito(x0,x1,z0,z1,cx,cz);edgeProps(x0,x1,z0,z1);continue;}
    if(t==='park'){park(x0,x1,z0,z1,cx,cz);continue;}
    const r=rnd();let skip=null;
    if(r<0.38){skip={ax:'x',c:cz};vLines[i].add(cz);vLines[i+1].add(cz);alleyEdges.push([i*P,cz,(i+1)*P,cz]);
      V(BX(x1-x0+0.6,0.32,A),0x2c2934,cx,0.16,cz);buildings(x0+SW,x1-SW,z0+SW,cz-A/2);buildings(x0+SW,x1-SW,cz+A/2,z1-SW);alley('x',cz,x0+SW,x1-SW);}
    else if(r<0.76){skip={ax:'z',c:cx};hLines[j].add(cx);hLines[j+1].add(cx);alleyEdges.push([cx,j*P,cx,(j+1)*P]);
      V(BX(A,0.32,z1-z0+0.6),0x2c2934,cx,0.16,cz);buildings(x0+SW,cx-A/2,z0+SW,z1-SW);buildings(cx+A/2,x1-SW,z0+SW,z1-SW);alley('z',cx,z0+SW,z1-SW);}
    else buildings(x0+SW,x1-SW,z0+SW,z1-SW);
    edgeProps(x0,x1,z0,z1,skip);}
  for(const s of[[-W/2-SW,-W/2,-W/2-SW,SZ+W/2+SW],[SZ+W/2,SZ+W/2+SW,-W/2-SW,SZ+W/2+SW],[-W/2,SZ+W/2,-W/2-SW,-W/2],[-W/2,SZ+W/2,SZ+W/2,SZ+W/2+SW]])V(BX(s[1]-s[0],0.3,s[3]-s[2]),SIDE,(s[0]+s[1])/2,0.15,(s[2]+s[3])/2);
  buildWorld(M1,M2);
  for(let L=0;L<=N;L++)for(let sgm=0;sgm<N;sgm++){const a0=sgm*P+W/2+6,a1=(sgm+1)*P-W/2-6,mid=(a0+a1)/2,len=a1-a0,c=L*P;
    for(const ax of['z','x']){if(ax==='z'&&BLK.has(segKey('z',L,sgm)))continue;const at=(off,y,along,geo,col)=>ax==='z'?V(geo,col,c+off,y,along):V(geo,col,along,y,c+off,Math.PI/2);
      at(-0.35,0.02,mid,BX(0.25,0.04,len),YEL);at(0.35,0.02,mid,BX(0.25,0.04,len),YEL);
      for(let u=a0+2;u<a1;u+=9){at(-7,0.02,u,BX(0.3,0.04,3.5),LINE);at(7,0.02,u,BX(0.3,0.04,3.5),LINE);}
      at(-12.2,0.02,mid,BX(0.3,0.04,len+10),LINE);at(12.2,0.02,mid,BX(0.3,0.04,len+10),LINE);
      for(const e of[a0-3.2,a1+3.2])for(let q=-10.5;q<=10.5;q+=2.6)at(q,0.02,e,BX(1.3,0.04,3.4),LINE);}}
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const X=i*P,Z=j*P,o=W/2+1.6;if(HILL.on&&X===HILL.X&&Z===HILL.Z)continue;if(BLK.has(segKey('z',i,j-1))&&BLK.has(segKey('z',i,j)))continue;
    for(const[sx,sz,ry,ax]of[[-1,-1,0,'ns'],[1,1,Math.PI,'ns'],[-1,1,Math.PI/2,'ew'],[1,-1,-Math.PI/2,'ew']]){const x=X+sx*o,z=Z+sz*o;if(x<0||x>SZ||z<0||z>SZ||inWater(x,z))continue;
      V(CY(0.16,0.2,6.6,6),0x2b2b35,x,3.3,z);addCircle(x,z,0.45);putR(MV,BX(0.9,2.3,0.7),0x1f1f26,x,5.6,z,ry,0,0,0);
      [['r',0.7],['y',0],['g',-0.7]].forEach(([c,dy])=>putR(LM[ax+c],BX(0.5,0.5,0.1),0xffffff,x,5.6+dy,z,ry,0,0,-0.38));}}
  // segmentos de rua reservados: túnel, pontes, saída do depósito
  const used=new Set([segKey('z',DEP.i+1,DEP.j),segKey('z',d1[0],d1[1])]);for(let L=0;L<=N;L++)for(const j of[M1,RIVER,M2])used.add(segKey('z',L,j));
  if(HILL.on){used.add(segKey('z',HILL.i+1,HILL.j));used.add(segKey('z',HILL.i+1,HILL.j+1));used.add(segKey('x',HILL.j+1,HILL.i));used.add(segKey('x',HILL.j+1,HILL.i+1));}
  // ponte quebrada: um vão no meio, com rampa dos dois lados
  {const L=LB,X=L*P,zc=RIVER*P+P/2,g0=zc-11,g1=zc+11;waterRects.push({x0:X-W/2,x1:X+W/2,z0:g0,z1:g1});gaps.push({x0:X-W/2-1,x1:X+W/2+1,z0:g0,z1:g1});
    V(BX(W,0.12,g1-g0),0x3a8ed8,X,0.07,zc);for(const[z,ry]of[[g0-6,0],[g1+6,Math.PI]]){V(RAMPG,0xff8a1f,X,0,z,ry);V(BX(W,0.5,0.8),0xffd23f,X,0.25,z+(ry?-6.4:6.4));ramps.push({x:X,z,ax:'z'});}
    sign(CB,'PONTE QUEBRADA',12,2.2,X-W/2-2,6,g0-12,Math.PI,'PISA FUNDO E PULA');V(BX(0.4,6,0.4),0x2b2b35,X-W/2-2,3,g0-11.9);}
  drawbridge(LD);fordAt(LF);bridgeAt(LN);
  for(let L=0;L<=N;L++)for(const j of[M1,M2]){if(CR.includes(L))mtnPass(L,j);else mtnRoad(L,j,j===M1?-1:1);}
  for(let L=0;L<=N;L++)if(!CR.includes(L)){const X=L*P,z0=RIVER*P+W/2,z1=(RIVER+1)*P-W/2;riverBlock(X-W/2,X+W/2,z0,z1,X,(z0+z1)/2);blkR.push({x0:X-W/2,x1:X+W/2,z0,z1});}
  const segs=[];for(let L=1;L<N;L++)for(let s=0;s<N;s++)for(const ax of['z','x'])if(!used.has(segKey(ax,L,s)))segs.push([ax,L,s]);shuffle(segs);
  for(let q=0;q<28&&q<segs.length;q++){const[ax,L,s]=segs[q],c=L*P,u=(s+0.5)*P,x=ax==='z'?c:u,z=ax==='z'?u:c,ry=(ax==='z'?0:Math.PI/2)+(rnd()<0.5?0:Math.PI);
    V(RAMPG,0xff8a1f,x,0,z,ry);putR(MV,BX(6.2,0.3,0.5),0x1c1c24,x,2.1,z,ry,0,0,6);putR(MV,BX(0.4,2.4,0.4),0xffd23f,x,1.2,z,ry,-3.2,0,6);putR(MV,BX(0.4,2.4,0.4),0xffd23f,x,1.2,z,ry,3.2,0,6);ramps.push({x,z,ax});}
  for(let q=28;q<33&&q<segs.length;q++){const[ax,L,s]=segs[q],dir=rnd()<0.5?1:-1,c=L*P+(ax==='z'?-dir*7:dir*7),lp={ax,c,dir,s0:(s+0.5)*P-dir*5};loops.push(lp);loopMesh(lp);
    const ent=lp.s0-dir*14;if(ax==='z')V(BX(5,0.05,3),0xffb320,c,0.04,ent);else V(BX(3,0.05,5),0xffb320,ent,0.04,c);closeLane(lp,L,s);}
  for(let q=0;q<70;q++){const ax=rnd()<0.5?'z':'x',L=Math.floor(rnd()*(N+1)),sg=Math.floor(rnd()*N),u=sg*P+W/2+12+rnd()*(P-W-24),c=L*P+pick([-9.5,-4.5,4.5,9.5]),x=ax==='z'?c:u,z=ax==='z'?u:c;
    if(inWater(x,z)||blkR.some(r=>inRect(r,x,z))||(HILL.on&&x>HILL.x0&&x<HILL.x1&&z>HILL.z0&&z<HILL.z1&&!(Math.abs(x-HILL.X)<W/2||Math.abs(z-HILL.Z)<W/2)))continue;nitros.push(nitroCan(x,z));}
  mountains();for(let q=0;q<12;q++)balloons.push(balloon());spawnPeds();
  for(let q=0;q<90;q++){const x=-300+rnd()*(SZ+600),z=-300+rnd()*(SZ+600),y=150+rnd()*60;for(let b=0;b<4;b++)put(MCL,IC(8+rnd()*8),0xffffff,x+b*9-14,y+rnd()*4,z+(rnd()-0.5)*8,rnd()*3);}
  // modo expressa: clientes espalhados pela cidade, cada um numa calçada
  XT.length=0;{const dx=(DEP.i+1)*P,dz=DEP.j*P+P/2,names=shuffle(XN.slice());
    for(const[ax,L,sg]of segs.slice(33)){if(XT.length>=7)break;const sd=rnd()<0.5?-1:1,u=Math.round((sg+0.5)*P+(rnd()-0.5)*30),bi=ax==='z'?(sd<0?L-1:L):sg,bj=ax==='z'?sg:(sd<0?L-1:L),bt=types[bi+','+bj];
      if(bt==='river'||bt==='hill'||bt==='dep'||bt==='mtn')continue;const c=L*P,o=sd*(W/2+3),x=ax==='z'?c+o:u,z=ax==='z'?u:c+o,nx=ax==='z'?c:u,nz=ax==='z'?u:c;
      if(Math.hypot(x-dx,z-dz)<220||XT.some(t=>Math.hypot(t.x-x,t.z-z)<230)||inWater(x,z)||inWater(nx,nz)||closures.some(r=>inRect(r,nx,nz))||XT.filter(t=>(t.z<RIVER*P)===(z<RIVER*P)).length>=4)continue;
      const ry=ax==='z'?(sd>0?-Math.PI/2:Math.PI/2):(sd>0?Math.PI:0),bx=x+(ax==='z'?sd*2.2:0),bz=z+(ax==='x'?sd*2.2:0),col=XCOL[XT.length%XCOL.length];
      V(CY(0.14,0.14,2.2,6),0x2b2b35,bx,1.1,bz);V(BX(1.3,1.0,1.7),col,bx,2.6,bz,ry);V(CY(0.65,0.65,1.7,10,1,false,0,Math.PI),col,bx,3.1,bz,ry,0,Math.PI/2);V(BX(0.08,0.7,0.25),0xff4d5e,bx+(ax==='x'?0.7:0),3.3,bz+(ax==='z'?0.7:0),ry);
      XT.push({x,z,nx,nz,ax,sd,need:rnd()<0.3?2:1,got:0,name:names[XT.length],col});if(ax==='z')vLines[L].add(u);else hLines[L].add(u);}}
  vLines[DEP.i+1].add(DEP.j*P+P/2);
  flush(CB,true);
  // grafo + Dijkstra a partir do destino
  GOAL.x=d1[0]*P+W/2-4;GOAL.z=d1[1]*P+P/2;vLines[d1[0]].add(GOAL.z);
  for(let i=0;i<=N;i++){const zs=[...vLines[i]].sort((a,b)=>a-b);for(let q=0;q<zs.length-1;q++){if(BLK.has(segKey('z',i,Math.floor((zs[q]+zs[q+1])/2/P))))continue;edge(node(i*P,zs[q]),node(i*P,zs[q+1]),'av');}}
  for(let j=0;j<=N;j++){const xs=[...hLines[j]].sort((a,b)=>a-b);for(let q=0;q<xs.length-1;q++)edge(node(xs[q],j*P),node(xs[q+1],j*P),'av');}
  for(const[a,b,c,d]of alleyEdges)edge(node(a,b),node(c,d),'alley');ringGraph();
  goalId=node(d1[0]*P,GOAL.z);({dist,nxt}=dijk(goalId));TG={gid:goalId,dist,nxt,x:GOAL.x,z:GOAL.z};
  for(const t of XT){t.gid=nodeKey.get(Math.round(t.nx)+','+Math.round(t.nz));Object.assign(t,dijk(t.gid));}
  DEPT={x:(DEP.i+1)*P,z:DEP.j*P+P/2,dep:true};DEPT.gid=nodeKey.get(DEPT.x+','+DEPT.z);Object.assign(DEPT,dijk(DEPT.gid));
  for(const ch of graphViz.children.slice())if(ch!==routeLine){graphViz.remove(ch);ch.geometry.dispose();}
  {const pos=[];for(const e of edges){const a=nodes[e.a],b=nodes[e.b];pos.push(a.x,2,a.z,b.x,2,b.z);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    graphViz.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x3ee0c0})));const dm=new THREE.InstancedMesh(new THREE.SphereGeometry(1.4,8,6),new THREE.MeshBasicMaterial({color:0xfff7ea}),nodes.length);
    nodes.forEach((n,i)=>{_o.position.set(n.x,2,n.z);_o.rotation.set(0,0,0);_o.scale.set(1,1,1);_o.updateMatrix();dm.setMatrixAt(i,_o.matrix);});graphViz.add(dm);}
  beacon.position.set(GOAL.x,45,GOAL.z);ring.position.set(GOAL.x,0.6,GOAL.z);
  const sp=routeFrom((DEP.i+1)*P-6,DEP.j*P+P/2);let len=0;for(let q=0;q<sp.length-1;q++)len+=Math.hypot(sp[q+1].x-sp[q].x,sp[q+1].z-sp[q].z);ROUND.par=Math.round(len/40)+10;
  {let x=DEPT.x,z=DEPT.z,sum=0;const left=XT.slice();while(left.length){const ne=nearEdge(x,z);let bi=0,bd=Infinity;left.forEach((t,i)=>{const d=gdist(x,z,t,ne);if(d<bd){bd=d;bi=i;}});sum+=bd;x=left[bi].x;z=left[bi].z;left.splice(bi,1);}ROUND.xpar=Math.round(sum/36)+XT.length*3+12;}
  for(const ln of lanes){ln.rng=[[-12,SZ+12]];if(ln.ax==='z'&&BLK.has(segKey('z',Math.round(ln.c/P),M1)))ln.rng=[[-12,M1*P+W/2+10],[(M2+1)*P-W/2-10,SZ+12]];}
  for(const c of traffic){if(c.fly||c.lane.hw)continue;const R=c.lane.rng;if(!R.some(r=>c.s>=r[0]&&c.s<=r[1])){const r=R[Math.floor(Math.random()*R.length)];c.s=r[0]+Math.random()*(r[1]-r[0]);}}afterCity();}
function dijk(src){const D=new Array(nodes.length).fill(Infinity),X=new Array(nodes.length).fill(-1),done=new Array(nodes.length).fill(false);if(src==null)return{dist:D,nxt:X};D[src]=0;
  for(;;){let u=-1,b=Infinity;for(let i=0;i<nodes.length;i++)if(!done[i]&&D[i]<b){b=D[i];u=i;}if(u<0)break;done[u]=true;for(const[v,l]of nodes[u].adj)if(D[u]+l<D[v]){D[v]=D[u]+l;X[v]=u;}}return{dist:D,nxt:X};}
function nearEdge(x,z){let best=null;for(const e of edges){const a=nodes[e.a],b=nodes[e.b],dx=b.x-a.x,dz=b.z-a.z;let t=((x-a.x)*dx+(z-a.z)*dz)/(e.len*e.len);t=clamp(t,0,1);const qx=a.x+dx*t,qz=a.z+dz*t,d=Math.hypot(x-qx,z-qz)+(e.kind==='alley'?3:0);if(!best||d<best.d)best={d,e,t,qx,qz};}return best;}
function gdist(x,z,T,ne=nearEdge(x,z)){const{e,t,d}=ne;return d+Math.min(e.len*t+T.dist[e.a],e.len*(1-t)+T.dist[e.b]);}
function routeFrom(x,z,T=TG){const D=T.dist,X=T.nxt,{e,t,qx,qz}=nearEdge(x,z);let n=e.len*t+D[e.a]<e.len*(1-t)+D[e.b]?e.a:e.b;const pts=[{x:qx,z:qz}];let guard=0;while(n>=0&&guard++<400){pts.push(nodes[n]);if(n===T.gid)break;n=X[n];}pts.push({x:T.x,z:T.z});return pts;}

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
let van=vanModel(SET.van);city.add(van);
const TEAMC=[0xff4d5e,0x3a8ed8,0x3ee0c0,0xffb320],TEAMH=['#ff4d5e','#3a8ed8','#3ee0c0','#ffb320'],TEAMN=['Vermelha','Azul','Verde','Dourada'];
function tagSprite(t,txt){const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.fillStyle=TEAMH[t];g.beginPath();g.roundRect?g.roundRect(4,4,248,56,16):g.rect(4,4,248,56);g.fill();
  g.fillStyle='#2a1838';g.font='30px Bungee, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,128,35);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));s.scale.set(6,1.5,1);s.renderOrder=9;return s;}

/* ---------- traffic ---------- */
const lanes=[];const TCOL=[0xe63946,0x2a9d8f,0xf4a261,0x457b9d,0xfff7ea,0x8ac926,0x6a4c93,0xffca3a,0x1d3557,0xff6b9a];
for(let L=0;L<=N;L++)for(const ax of['z','x'])for(const dir of[1,-1])for(const off of[4.5,9.5])lanes.push({ax,c:L*P+(ax==='z'?-dir*off:dir*off),dir,cars:[],cruise:off<5?26:19});
const traffic=[];
function spawnCar(lane,s){const r=rnd(),type=r<0.08?'bus':r<0.25?'van':r<0.4?'taxi':'sedan',col=type==='taxi'?0xffc93c:type==='bus'?pick([0xff8a1f,0x2a9d8f,0x3a6fd8]):pick(TCOL),m=carMesh(type,col);city.add(m);
  const len=type==='bus'?15:type==='van'?6.8:6.4,c={lane,s,v:lane.cruise,len,type,col,m,x:0,z:0,y:0,fly:null,offs:type==='bus'?[-5,0,5]:[-1.7,1.7],r:type==='bus'?2.3:2.0};lane.cars.push(c);traffic.push(c);}
for(const ln of lanes){if(rnd()<0.82)spawnCar(ln,rnd()*SZ);if(rnd()<0.2)spawnCar(ln,rnd()*SZ);}
// rodovia: duas faixas por sentido (a da esquerda é a rápida); s cresce no sentido horário de quem olha o mapa
const hwLanes=[{hw:1,dir:1,off:-4.5,cruise:33},{hw:1,dir:1,off:-11,cruise:26},{hw:1,dir:-1,off:4.5,cruise:33},{hw:1,dir:-1,off:11,cruise:26}];
for(const ln of hwLanes){ln.cars=[];for(let q=0;q<13;q++)spawnCar(ln,(q+rnd()*0.6)*RLEN/13);}
let lightT=0;
function updLights(dt){lightT=(lightT+dt)%16;const ns=lightT<7?'g':lightT<8.5?'y':'r',ew=lightT<8?'r':lightT<15?'g':'y';
  for(const[ax,st]of[['ns',ns],['ew',ew]])for(const c of['r','y','g'])LM[ax+c].color.setHex(c===st?LM[ax+c].userData.on:0x2a2a2a);return{z:ns==='g',x:ew==='g'};}
function updHw(dt){for(const ln of hwLanes){const cs=ln.cars;cs.sort((a,b)=>(b.s-a.s)*ln.dir);
  for(let q=0;q<cs.length;q++){const c=cs[q],f=cs[q>0?q-1:cs.length-1];let tv=ln.cruise;if(f!==c){let gap=((f.s-c.s)*ln.dir+RLEN)%RLEN-(f.len+c.len)/2-4;if(gap<70)tv=Math.min(tv,Math.max(0,gap*1.2));}
    c.v+=clamp(tv-c.v,-40*dt,10*dt);c.v=Math.max(0,c.v);c.s=((c.s+ln.dir*c.v*dt)%RLEN+RLEN)%RLEN;const p=ringPt(c.s,ln.off);c.x=p.x;c.z=p.z;c.ux=p.dx*ln.dir;c.uz=p.dz*ln.dir;
    c.m.position.set(c.x,0,c.z);c.m.rotation.set(0,Math.atan2(c.ux,c.uz),0);c.m.visible=Math.hypot(c.x-cam.position.x,c.z-cam.position.z)<640;}}}
function updTraffic(dt){const g=updLights(dt);tt2+=dt;updBridges();updBalloons(dt);updPeds(dt,g);updHw(dt);updAir(dt);
  for(const ln of lanes){ln.cars.sort((a,b)=>(b.s-a.s)*ln.dir);
    for(let q=0;q<ln.cars.length;q++){const c=ln.cars[q];let tv=ln.cruise;
      if(!g[ln.ax]){const kk=ln.dir>0?Math.ceil((c.s+W/2+3)/P)*P:Math.floor((c.s-W/2-3)/P)*P,stop=kk-ln.dir*(W/2+8.5),dd=(stop-c.s)*ln.dir;if(dd>0&&dd<35&&kk>0&&kk<SZ)tv=Math.min(tv,dd*0.9);}
      for(const d of peds)if(d.st===1&&d.ax===ln.ax&&Math.abs(d.c+d.p-ln.c)<3.4){const dd=(d.u-c.s)*ln.dir-c.len/2-2.5;if(dd>-1.5&&dd<26)tv=Math.min(tv,Math.max(0,dd)*0.8);}
      if(ln.ax==='z')for(const b of bridges)if(b.stop&&Math.abs(ln.c-b.X)<W/2){const dd=((ln.dir>0?b.h0-6:b.h1+6)-c.s)*ln.dir;if(dd>0&&dd<45)tv=Math.min(tv,dd*0.8);}
      if(q>0){const f=ln.cars[q-1],gap=(f.s-c.s)*ln.dir-(f.len+c.len)/2-3;if(gap<60)tv=Math.min(tv,Math.max(0,gap*1.3));}
      c.v+=clamp(tv-c.v,-40*dt,12*dt);c.v=Math.max(0,c.v);c.s+=ln.dir*c.v*dt;
      {const R=ln.rng||[[-40,SZ+40]];let r=R[0];for(const q of R)if(c.s>=q[0]-30&&c.s<=q[1]+30)r=q;if(c.s>r[1])c.s=r[0];if(c.s<r[0])c.s=r[1];}
      c.x=ln.ax==='z'?ln.c:c.s;c.z=ln.ax==='z'?c.s:ln.c;c.ux=ln.ax==='x'?ln.dir:0;c.uz=ln.ax==='z'?ln.dir:0;c.m.position.set(c.x,0,c.z);c.m.visible=!hideCar(c.x,c.z)&&Math.hypot(c.x-cam.position.x,c.z-cam.position.z)<640;c.m.rotation.set(0,ln.ax==='z'?(ln.dir>0?0:Math.PI):(ln.dir>0?Math.PI/2:-Math.PI/2),0);}}
  for(const c of traffic){if(!c.fly)continue;const f=c.fly;f.t+=dt;f.vy-=40*dt;c.x+=f.vx*dt;c.z+=f.vz*dt;c.y=Math.max(0,c.y+f.vy*dt);if(c.y===0){f.vx*=0.96;f.vz*=0.96;if(f.vy<0)f.vy*=-0.3;}
    c.m.rotation.x+=f.sp*dt;c.m.rotation.z+=f.sp*0.7*dt;c.m.position.set(c.x,c.y,c.z);
    if(f.t>5){c.fly=null;c.y=0;c.m.rotation.set(0,0,0);let s;if(c.lane.hw){do{s=Math.random()*RLEN;}while(Math.hypot(ringPt(s).x-car.x,ringPt(s).z-car.z)<250);}else{do{s=rnd()*SZ;}while(Math.abs(s-(c.lane.ax==='z'?car.z:car.x))<150);{const R=c.lane.rng;if(R&&!R.some(q=>s>=q[0]&&s<=q[1]))s=R[0][0]+20;}}c.s=s;c.lane.cars.push(c);}}}
function carHitsTraffic(){const fx=Math.sin(car.a),fz=Math.cos(car.a);
  for(const c of traffic){if(c.fly||!c.m.visible||car.y>3)continue;if(Math.abs(c.x-car.x)>14||Math.abs(c.z-car.z)>14)continue;const ln=c.lane,ux=c.ux||0,uz=c.uz||0;
    for(const o1 of[2.4,-2.4])for(const o2 of c.offs){const px=car.x+fx*o1,pz=car.z+fz*o1,qx=c.x+ux*o2,qz=c.z+uz*o2,dx=px-qx,dz=pz-qz,d=Math.hypot(dx,dz);if(d>=2.2+c.r||c.fly)continue;
      const nx=dx/(d||1),nz=dz/(d||1),rel=Math.hypot(car.vx-ux*c.v,car.vz-uz*c.v);
      if(rel>20&&c.type!=='bus'||rel>45){ln.cars.splice(ln.cars.indexOf(c),1);c.fly={vx:car.vx*0.8-nx*10,vz:car.vz*0.8-nz*10,vy:14+rel*0.4,sp:(rnd()-0.5)*14,t:0};car.vx*=0.82;car.vz*=0.82;hurt(rel*0.1,'STRIKE! '+pick(quips));if(PO()&&POL.heat==='chase')POL.chaseT+=5;burst(qx,1.5,qz,c.col,16);shake+=0.6;}
      else{const pen=2.2+c.r-d;car.x+=nx*pen;car.z+=nz*pen;const vn=car.vx*nx+car.vz*nz;if(vn<0){car.vx-=1.5*vn*nx;car.vz-=1.5*vn*nz;}c.v*=0.3;hurt(c.type==='bus'?10:3,c.type==='bus'?'PAROU NO ÔNIBUS!':'BI-BI!');burst(px,1.2,pz,c.col,5);}}}}

/* ---------- driving ---------- */
const car={};let cdT=0,dTime=0,integ=100,hurtCD=0,shake=0,camYaw=0,camDist=22,camY=11,routePts=[],routeT=0,lastFwd=0,inPond=false,inFord=false;
const quips=['A CAIXA DE OVOS!','DIZIA FRÁGIL NA ETIQUETA','ISSO ERA UM VASO?','O SEGURO NÃO COBRE ISSO','TÁ TUDO BEM AÍ ATRÁS?','A CLIENTE VAI RECLAMAR'];
function resetDrive(){const t=NET.online?Math.max(0,NET.team):0;Object.assign(car,{x:(DEP.i+1)*P-6-(t%2)*5,z:DEP.j*P+P/2-10+t*9,y:0,a:0,vx:0,vz:0,vy:0,nitro:1,pitch:0,loop:null,sink:false,safeT:0,safeQ:[]});dTime=0;integ=100;camYaw=0;camDist=22;
  for(const c of traffic)if(!c.fly&&Math.hypot(c.x-car.x,c.z-car.z)<70){c.s+=c.lane.dir*120;}}
function rescue(){const s=car.safeQ[0]||{x:car.x,z:car.z,a:car.a};Object.assign(car,{x:s.x,z:s.z,a:s.a,y:0,vx:0,vz:0,vy:0,sink:false});car.safeQ=[s];lastFwd=0;pop('GUINCHO! DE VOLTA PRA PISTA');}
function stepLoop(dt){const L=car.loop,lp=L.lp;L.th+=L.sp*dt/(LOOPR*1.15);const th=Math.min(L.th,Math.PI*2),al=lp.s0+lp.dir*(loopAl(th)-0.3*Math.sin(th));
  if(lp.ax==='z'){car.z=al;car.x=lp.c;}else{car.x=al;car.z=lp.c;}car.y=loopY(th)+0.3*Math.cos(th);car.pitch=th;car.vy=0;
  if(L.th>=Math.PI*2){car.loop=null;car.pitch=0;car.y=0;const fx=lp.ax==='x'?lp.dir:0,fz=lp.ax==='z'?lp.dir:0;car.vx=fx*L.sp;car.vz=fz*L.sp;car.a=Math.atan2(fx,fz);car.nitro=Math.min(1,car.nitro+0.5);lastFwd=L.sp;pop('LOOOOOP! +NITRO');}}
function hurt(v,t){if(XP())v*=0.4;v*=vp().dmg;integ=Math.max(0,integ-v);if(hurtCD<=0)sfx(v>=6?'crash':'bump');shake=Math.min(1.4,shake+v/12);if(hurtCD<=0&&t){pop(t);hurtCD=0.7;}}
let driftT=0,nmCD=0,slipT=0;
function feelFx(dt,fwd,lat,onG){const sp=Math.abs(fwd),now=performance.now();if(cdT>0)return;
  if(onG&&sp>16&&Math.abs(lat)>6){driftT+=dt;car.nitro=Math.min(1,car.nitro+0.22*dt);}else{if(driftT>1.1){pop('DRIFT '+driftT.toFixed(1)+' s! +NITRO');sfx('hit');}driftT=0;}
  nmCD-=dt;if(sp>30&&nmCD<=0)for(const c of traffic){if(c.fly||!c.m.visible)continue;const dx=c.x-car.x,dz=c.z-car.z;if(Math.abs(dx)>10||Math.abs(dz)>10)continue;const d=Math.hypot(dx,dz);
    if(d>3.2+c.r&&d<6.2+c.r&&!(now-(c.nmT||0)<6000)){c.nmT=now;nmCD=0.5;car.nitro=Math.min(1,car.nitro+0.15);pop('QUASE! +NITRO');shake+=0.25;sfx('bump');break;}}
  let sl=false;const fx=Math.sin(car.a),fz=Math.cos(car.a);for(const R of[...bots,...NET.remote.values()]){if(R.m&&!R.m.visible)continue;const dx=R.x-car.x,dz=R.z-car.z,ah=dx*fx+dz*fz,sd=Math.abs(dx*fz-dz*fx);if(ah>6&&ah<30&&sd<3.5&&sp>30){sl=true;break;}}
  if(sl){if(slipT<=0)pop('VÁCUO!');slipT+=dt;car.vx+=fx*10*dt;car.vz+=fz*10*dt;}else slipT=0;
  if(sp>55)shake=Math.max(shake,Math.min(0.25,(sp-55)*0.006));}
function collideCar(){const fx=Math.sin(car.a),fz=Math.cos(car.a),V_=vp(),CR=V_.cr;let hv=0;
  for(const off of[V_.len,-V_.len]){let px=car.x+fx*off,pz=car.z+fz*off;
    for(const s of solids){if(car.y>s.h||px<s.x0-3||px>s.x1+3||pz<s.z0-3||pz>s.z1+3)continue;const qx=clamp(px,s.x0,s.x1),qz=clamp(pz,s.z0,s.z1);let dx=px-qx,dz=pz-qz,d=Math.hypot(dx,dz);if(d>=CR)continue;
      if(d<1e-4){const e=[px-s.x0,s.x1-px,pz-s.z0,s.z1-pz],m=Math.min(...e),ix=e.indexOf(m);dx=[-1,1,0,0][ix];dz=[0,0,-1,1][ix];d=-m;}else{dx/=d;dz/=d;}
      const pen=CR-d;car.x+=dx*pen;car.z+=dz*pen;px+=dx*pen;pz+=dz*pen;hv=Math.max(hv,bounce(dx,dz));}
    for(const c of[...nearCircles(px,pz),...BIGC]){if(car.y>(c.h||99))continue;const dx=px-c.x,dz=pz-c.z,d=Math.hypot(dx,dz);if(d>=CR+c.r||d<1e-4)continue;const pen=CR+c.r-d;car.x+=dx/d*pen;car.z+=dz/d*pen;px+=dx/d*pen;pz+=dz/d*pen;hv=Math.max(hv,bounce(dx/d,dz/d));}}
  if(hv>10){hurt(hv*0.28,pick(quips));burst(car.x+fx*4,1.5,car.z+fz*4,0xcac1b5,6);burst(car.x+fx*4,1.2,car.z+fz*4,0xffd23f,5);shake+=Math.min(0.9,hv*0.025);}}
function bounce(nx,nz){const vn=car.vx*nx+car.vz*nz;if(vn<0){car.vx-=1.35*vn*nx;car.vz-=1.35*vn*nz;car.vx*=0.95;car.vz*=0.95;return -vn;}return 0;}
function updDrive(dt){hurtCD-=dt;
  if(cdT>0){const b0=Math.ceil(cdT);cdT-=dt;const b1=Math.ceil(cdT);if(b1!==b0){banner(b1>0?String(b1):'VAI!',b1>0?'mão no volante':PO()?(iAmCop()?'pegue os fugitivos!':'fuja da polícia!'):RC()?'passe por todos os checkpoints!':XP()?'arremesse as caixas nos alvos!':'siga o GPS até a casa da cliente');sfx(b1>0?'beep':'go');}}else{dTime+=dt;raceT+=dt;}
  const RL=roles(),fr=cdT>0||!RL.driver,pn=!!(partner&&P_(partner).nit);let acc=0;
  const up=!fr&&(k('KeyW')||k('ArrowUp')),dn=!fr&&(k('KeyS')||k('ArrowDown')),lf=!fr&&(k('KeyA')||k('ArrowLeft')),rt=!fr&&(k('KeyD')||k('ArrowRight')),hb=!fr&&k('Space'),bo=(k('ShiftLeft')||k('ShiftRight')||pn)&&car.nitro>0.02&&up;
  let fx=Math.sin(car.a),fz=Math.cos(car.a),rx=Math.cos(car.a),rz=-Math.sin(car.a);
  let fwd=car.vx*fx+car.vz*fz,lat=car.vx*rx+car.vz*rz;const onG=car.y<=0.01&&!car.sink&&!car.loop,st=(lf?1:0)-(rt?1:0);
  if(!RL.driver)followDriver(dt);else if(car.loop)stepLoop(dt);else{
  const V_=vp();if(onG){if(up)fwd+=(bo?V_.acc+38:V_.acc)*dt*(fwd<0?2:1);if(dn)fwd-=(fwd>0?70:30)*dt;if(!up&&!dn)fwd*=1-0.65*dt;if(hb)fwd*=1-0.7*dt;
    fwd=clamp(fwd,-24,bo?V_.bo:V_.top);car.a+=st*(hb?V_.turn+0.8:V_.turn)*Math.min(1,Math.abs(fwd)/14)*Math.sign(fwd)*(1-Math.min(0.35,Math.abs(fwd)/300))*dt;lat*=Math.exp(-(hb?1.0:V_.grip)*dt);}
  else car.a+=st*0.8*dt;
  car.nitro=bo?Math.max(0,car.nitro-0.38*dt):Math.min(1,car.nitro+0.07*dt);
  inFord=false;for(const f of fords)if(onG&&inRect(f,car.x,car.z)){inFord=true;fwd*=1-1.1*dt;if(Math.abs(fwd)>8&&rnd()<0.4)burst(car.x+(rnd()-0.5)*4,0.6,car.z,0x9fd8ff,3);}
  inPond=false;for(const p of parkPonds)if(Math.hypot(car.x-p.x,car.z-p.z)<p.r&&onG){inPond=true;fwd*=1-2.5*dt;if(Math.abs(fwd)>15&&rnd()<0.2)burst(car.x,0.8,car.z,0x9fd8ff,3);}
  acc=(fwd-lastFwd)/dt;lastFwd=fwd;
  fx=Math.sin(car.a);fz=Math.cos(car.a);rx=Math.cos(car.a);rz=-Math.sin(car.a);
  car.vx=fx*fwd+rx*lat;car.vz=fz*fwd+rz*lat;car.x+=car.vx*dt;car.z+=car.vz*dt;
  car.vy-=42*dt;car.y+=car.vy*dt;const wet=inWater(car.x,car.z);
  if(car.y<0){if(wet){if(!car.sink){car.sink=true;burst(car.x,0.5,car.z,0x9fd8ff,18);hurt(12,'SPLASH! CAIU NA ÁGUA');}car.vx*=1-3*dt;car.vz*=1-3*dt;car.vy=Math.max(car.vy,-3);if(car.y<-4.5)rescue();}
    else if(car.sink){car.y=0;car.vy=0;car.sink=false;}else{if(car.vy<-24){hurt(-car.vy*0.22,'ATERRISSAGEM DE BARRIGA!');burst(car.x,0.5,car.z,0x888888,8);}car.y=0;car.vy=0;}}
  car.safeT-=dt;if(car.safeT<=0&&onG&&!wet){car.safeT=0.5;car.safeQ.push({x:car.x,z:car.z,a:car.a});if(car.safeQ.length>6)car.safeQ.shift();}
  if(onG&&Math.abs(fwd)>18)for(const r of ramps){const al=r.ax==='z'?car.z-r.z:car.x-r.x,cr=r.ax==='z'?car.x-r.x:car.z-r.z;if(Math.abs(al)<6&&Math.abs(cr)<3.3){car.vy=Math.abs(fwd)*0.3+4;car.y=0.05;pop('VOOU!');break;}}
  if(onG&&Math.abs(fwd)>4)for(const b of bridges){if(b.th<0.04||b.th>0.6||Math.abs(car.x-b.X)>W/2)continue;const tA=car.z>b.h0-1&&car.z<b.h0+5&&car.vz>0,tB=car.z<b.h1+1&&car.z>b.h1-5&&car.vz<0;
    if(tA||tB){car.vy=Math.abs(fwd)*Math.sin(b.th)+3;car.y=0.05;pop('A PONTE TÁ SUBINDO! VOOU!');break;}}
  if(onG)for(const lp of loops){const al=(lp.ax==='z'?car.z:car.x)-lp.s0,cr=(lp.ax==='z'?car.x:car.z)-lp.c,v=(lp.ax==='z'?car.vz:car.vx)*lp.dir;if(Math.abs(cr)<4&&Math.abs(al)<2.5&&v>36){car.loop={lp,th:0,sp:Math.max(v,44)};pop('SEGURA!');break;}}
  if(!car.sink){collideCar();carHitsTraffic();hitRemote();pedDodge();feelFx(dt,fwd,lat,onG);}
  car.x=clamp(car.x,-900,SZ+900);car.z=clamp(car.z,-900,SZ+900);}
  if(!RL.driver){fx=Math.sin(car.a);fz=Math.cos(car.a);rx=Math.cos(car.a);rz=-Math.sin(car.a);fwd=car.vx*fx+car.vz*fz;lat=car.vx*rx+car.vz*rz;}
  const boV=RL.driver?bo:!!(partner&&P_(partner).h&&P_(partner).h[6]);
  updTraffic(dt);updNitros(dt,RL.driver&&!car.loop&&cdT<=0);updDebris(dt);remoteVans(dt);updPk(dt);updBots(dt);if(XP())updExpress(dt,RL);rankHud(dt);
  {const want=RL.driver?myCfg():vanCfg(P_(partner).vc||myCfg());if(van.userData.sig!==JSON.stringify(vanCfg(want))){city.remove(van);van=vanModel(want);city.add(van);}}
  // visuals
  const sp=Math.hypot(car.vx,car.vz);
  van.position.set(car.x,car.y,car.z);van.rotation.y=car.a;van.rotation.z=van.userData.kind===3?-st*0.38*Math.min(1,sp/18):clamp(-lat*0.01,-0.22,0.22);van.rotation.x=car.y>0.05?clamp(-car.vy*0.01,-0.4,0.4):clamp(-acc*0.0015,-0.06,0.06);if(car.pitch){van.rotation.x=-car.pitch;van.rotation.z=0;}
  if(HR)HR.visible=!(HILL.on&&car.x>HILL.x0-4&&car.x<HILL.x1+4&&car.z>HILL.z0-4&&car.z<HILL.z1+4);
  for(const w of van.userData.wheels){w.w.rotation.x+=fwd*dt/0.95;if(w.front)w.piv.rotation.y=st*0.42;}
  van.userData.flames.forEach(f=>{f.visible=boV;f.scale.set(1,0.7+rnd()*0.8,1);});
  const cf=van.userData.cargo,t=performance.now();cf.position.y=cf.userData.y+Math.abs(Math.sin(t/40))*shake*0.7;cf.rotation.z=Math.sin(t/55)*shake*0.25;cf.rotation.x=Math.sin(t/47)*shake*0.15;shake=Math.max(0,shake-dt*1.5);
  skidT-=dt;if(onG&&(Math.abs(lat)>7||(hb&&sp>12))&&skidT<=0){skidT=0.035;for(const s of[-1,1]){_o.position.set(car.x-fx*3+rx*s*2.05,0.04,car.z-fz*3+rz*s*2.05);_o.rotation.set(0,car.a,0);_o.scale.set(1,1,1);_o.updateMatrix();skid.setMatrixAt(skidI,_o.matrix);skidI=(skidI+1)%700;}skid.instanceMatrix.needsUpdate=true;}
  // camera: high chase, follows the direction of travel
  const ty=sp>8?Math.atan2(car.vx,car.vz):car.a;let dy=ty-camYaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));camYaw+=dy*Math.min(1,(sp>8?2.6:4)*dt);
  let want=(21+sp*0.1)*vp().cam;const cyw=Math.sin(camYaw),cyz=Math.cos(camYaw);
  for(let q=1;q<=14;q++){const d2=want*q/14,px=car.x-cyw*d2,pz=car.z-cyz*d2;if(solids.some(s=>s.h>20&&px>s.x0-1&&px<s.x1+1&&pz>s.z0-1&&pz<s.z1+1)){want=Math.max(7,d2-2);break;}}
  camDist=want<camDist?want:camDist+(want-camDist)*Math.min(1,1.5*dt);const hy=10+sp*0.045+(22-Math.min(22,camDist))*0.25;camY+=(hy+car.y*0.6-camY)*Math.min(1,4*dt);
  cam.position.set(car.x-cyw*camDist+(rnd()-0.5)*shake*0.8,camY+(rnd()-0.5)*shake*0.8,car.z-cyz*camDist);
  cam.lookAt(car.x+cyw*(9+sp*0.12),car.y+1.5,car.z+cyz*(9+sp*0.12));cam.fov=clamp(66+sp*0.17,66,86)+(boV?4:0);cam.updateProjectionMatrix();sun(city,car.x,car.z);
  // GPS
  routeT-=dt;if(routeT<=0){routeT=0.12;routePts=PO()?polRoute():RC()&&RACE?racePts():OW()?(owTarget()?routeFrom(car.x,car.z,OWS.tgt):[]):routeFrom(car.x,car.z,XP()&&ACT?ACT:TG);updChevrons();updRouteLine();}
  ring.rotation.z+=dt;beacon.material.opacity=0.16+Math.sin(t/300)*0.06;
  const gd=Math.hypot(GOAL.x-car.x,GOAL.z-car.z);
  gpsHud();drawMap();speedLines(sp,boV);netDrive(RL);
  $('timer').textContent=fmt(dTime);$('sub').textContent=NET.online?'Equipe '+TEAMN[NET.team]:'meta '+fmt(ROUND.par);$('obj').textContent=!RL.driver?'Você é o copiloto: segure Shift pra dar nitro!':car.sink?'Água! Chamando o guincho…':inPond?'Isso é um lago. Papelão não boia.':inFord?'Atravessando o rio pelo vau, devagar!':'Leve as encomendas até a casa '+custDa();
  $('intv').textContent=Math.round(integ)+'%';$('intb').style.width=integ+'%';$('intb').style.background=integ<40?'#ff4d5e':'#3ee0c0';
  $('b2v').textContent=Math.round(car.nitro*100)+'%';$('b2b').style.width=car.nitro*100+'%';$('b2b').style.background='#ffb320';$('spd').textContent=Math.round(sp*3.2);{const d=$('dial').style;d.setProperty('--s',Math.min(1,sp*3.2/(vp().bo*3.2)).toFixed(3));d.setProperty('--c',boV?'#ff6b9a':sp*3.2>vp().top*3.0?'#ff4d5e':'#ffb320');}
  engineSnd(true,sp,boV);
  if(XP()){$('obj').textContent=car.sink?'Água! Chamando o guincho…':XS.ammo<=0?'Acabaram as caixas! Volte pro depósito (anel verde) pra recarregar':(RL.solo||!RL.driver)?'Mire com o mouse e clique pra arremessar · F arremessa sozinho':'Passe perto dos alvos: seu copiloto arremessa as caixas';
    $('b1l').textContent='Caixas no '+(SET.van.kind===3?'baú':'veículo');$('intv').textContent=XS.ammo+'/'+XS.full;$('intb').style.width=(XS.ammo/Math.max(1,XS.full)*100)+'%';$('intb').style.background=XS.ammo<3?'#ff4d5e':'#3ee0c0';
    $('sub').textContent=(NET.online?'Equipe '+TEAMN[NET.team]+' · ':'')+'entregas '+served()+'/'+XT.length;
    if(XT.length&&served()>=XT.length)finishExpress();return;}
  if(PO()){updPolice(dt);return;}if(RC()){updRace();return;}if(OW()){updOW(dt);return;}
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
  const txt={left:alley?'Entre no beco à esquerda':'Vire à esquerda',right:alley?'Entre no beco à direita':'Vire à direita',straight:'Siga em frente',uturn:'Faça o retorno',goal:XP()?(ACT===DEPT?'Depósito à frente':'Cliente à frente'):'Cliente à frente'}[type];
  $('tdist').textContent=type==='uturn'?'Agora':Math.round(at*1.5)+' m';$('ttext').textContent=txt+' · '+(total*1.5/1000).toFixed(1)+' km';drawIcon(type);}
let lastIcon='';
function drawIcon(type){if(type===lastIcon)return;lastIcon=type;const g=$('ticon').getContext('2d');g.clearRect(0,0,92,92);g.strokeStyle=g.fillStyle='#ffb320';g.lineWidth=11;g.lineCap='round';g.lineJoin='round';
  const head=(x,y,a)=>{g.beginPath();g.moveTo(x+Math.cos(a)*16,y+Math.sin(a)*16);g.lineTo(x+Math.cos(a+2.3)*16,y+Math.sin(a+2.3)*16);g.lineTo(x+Math.cos(a-2.3)*16,y+Math.sin(a-2.3)*16);g.closePath();g.fill();};
  g.beginPath();
  if(type==='straight'){g.moveTo(46,84);g.lineTo(46,34);g.stroke();head(46,24,-Math.PI/2);}
  else if(type==='left'||type==='right'){const s=type==='left'?-1:1;g.moveTo(46-s*12,84);g.lineTo(46-s*12,44);g.lineTo(46+s*12,44);g.stroke();head(46+s*22,44,s>0?0:Math.PI);}
  else if(type==='uturn'){g.moveTo(62,84);g.lineTo(62,40);g.arc(46,40,16,0,Math.PI,true);g.lineTo(30,54);g.stroke();head(30,64,Math.PI/2);}
  else{g.lineWidth=6;g.moveTo(26,86);g.lineTo(26,10);g.stroke();for(let r=0;r<3;r++)for(let c=0;c<4;c++){g.fillStyle=(r+c)%2?'#fff7ea':'#ffb320';g.fillRect(29+c*12,10+r*12,12,12);}}}
const mm=$('mm'),mg=mm.getContext('2d');const LANDP=[],GRASSP=[];for(let s=0;s<RLEN;s+=RLEN/96){LANDP.push(ringPt(s,LANDR-HD));GRASSP.push(ringPt(s,HH+3));}
function drawMap(){const S=mm.width,c=S/2,sc=S/2/240;mg.clearRect(0,0,S,S);mg.save();mg.beginPath();mg.arc(c,c,c,0,7);mg.clip();mg.fillStyle='#1d4a7a';mg.fillRect(0,0,S,S);
  const a=camYaw,fx=Math.sin(a),fz=Math.cos(a),rx=-Math.cos(a),rz=Math.sin(a),T=(x,z)=>{const dx=x-car.x,dz=z-car.z;return[c+(dx*rx+dz*rz)*sc,c-(dx*fx+dz*fz)*sc];};
  const poly=(pts,col)=>{mg.fillStyle=col;mg.beginPath();for(const p of pts){const[x,y]=T(p.x,p.z);mg.lineTo(x,y);}mg.fill();};
  poly(LANDP,'#c9b27a');for(const l of landX)if(l.r){const[x,y]=T(l.x,l.z);mg.beginPath();mg.arc(x,y,l.r*sc,0,7);mg.fill();}else poly([{x:l.x0,z:l.z0},{x:l.x1,z:l.z0},{x:l.x1,z:l.z1},{x:l.x0,z:l.z1}],'#a0703c');
  poly(GRASSP,'#3d6b3a');poly([{x:-W/2,z:-W/2},{x:SZ+W/2,z:-W/2},{x:SZ+W/2,z:SZ+W/2},{x:-W/2,z:SZ+W/2}],'#1d1228');
  for(const x0 of[-LANDR-20,SZ+W/2])poly([{x:x0,z:CZ0},{x:x0+LANDR+20-W/2,z:CZ0},{x:x0+LANDR+20-W/2,z:CZ1},{x:x0,z:CZ1}],'#1d4a7a');
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const t=types[i+','+j];if(!t)continue;mg.fillStyle=t==='park'?'#3f7d3a':t==='dst'?'#a8573a':t==='river'?'#2b5f9e':t==='hill'?'#55703f':t==='mtn'?'#6e5d4b':'#34609a';mg.beginPath();for(const[x,z]of[[i*P+W/2,j*P+W/2],[(i+1)*P-W/2,j*P+W/2],[(i+1)*P-W/2,(j+1)*P-W/2],[i*P+W/2,(j+1)*P-W/2]]){const[sx,sy]=T(x,z);mg.lineTo(sx,sy);}mg.fill();}
  mg.lineCap='round';for(const e of edges){const A1=nodes[e.a],B1=nodes[e.b];if(Math.abs(A1.x-car.x)>420&&Math.abs(B1.x-car.x)>420)continue;const[x1,y1]=T(A1.x,A1.z),[x2,y2]=T(B1.x,B1.z);mg.strokeStyle=e.kind==='alley'?'#5d4a70':e.kind==='hw'?'#b7a6c9':'#857199';mg.lineWidth=(e.kind==='alley'?A:e.kind==='hw'?HWW:W)*sc;mg.beginPath();mg.moveTo(x1,y1);mg.lineTo(x2,y2);mg.stroke();}
  mg.strokeStyle='#ffb320';mg.lineWidth=Math.max(7,9*sc);mg.lineJoin='round';mg.beginPath();const[sx,sy]=T(car.x,car.z);mg.moveTo(sx,sy);for(const p of routePts){const[x,y]=T(p.x,p.z);mg.lineTo(x,y);}mg.stroke();
  for(const[t,R]of NET.remote)if(R.m.visible){const[x,y]=T(R.x,R.z);mg.fillStyle=TEAMH[t];mg.strokeStyle='#2a1838';mg.lineWidth=3;mg.beginPath();mg.arc(clamp(x,12,S-12),clamp(y,12,S-12),10,0,7);mg.fill();mg.stroke();}
  for(const b of bots){const[x,y]=T(b.x,b.z);mg.fillStyle=TEAMH[b.t];mg.strokeStyle='#2a1838';mg.lineWidth=3;mg.beginPath();mg.arc(clamp(x,12,S-12),clamp(y,12,S-12),8,0,7);mg.fill();mg.stroke();}
  mg.fillStyle='#fff7ea';for(const n of nodes){const[x,y]=T(n.x,n.z);if(x>-5&&x<S+5&&y>-5&&y<S+5){mg.beginPath();mg.arc(x,y,3.2,0,7);mg.fill();}}
  mg.font='bold 15px Rubik';mg.textAlign='center';mg.textBaseline='middle';
  const pin=(x0,z0,col,ch,r=12)=>{const[gx,gy]=T(x0,z0);const gx2=clamp(gx,r+8,S-r-8),gy2=clamp(gy,r+8,S-r-8);mg.fillStyle=col;mg.strokeStyle='#2a1838';mg.lineWidth=3;mg.beginPath();mg.arc(gx2,gy2,r,0,7);mg.fill();mg.stroke();mg.fillStyle='#2a1838';mg.fillText(ch,gx2,gy2+1);};
  if(XP()){pin(DEPT.x,DEPT.z,XS.ammo<=0?'#ff4d5e':'#3ee0c0','D',XS.ammo<=0?13:9);XT.forEach((t,i)=>{if(t.got<t.need)pin(t.x,t.z,'#'+t.col.toString(16).padStart(6,'0'),String(i+1),t===ACT?14:10);});}
  else if(RC()&&RACE){const q=RACE.cps[RACE.ci];if(q)pin(q.gx,q.gz,q.fin?'#fff7ea':'#ffb320',q.fin?'★':String(RACE.ci+1),12);}
  else if(PO())polMap(pin,T);
  else if(OW()){for(const f of OWS.flags)pin(f.x,f.z,'#8338ec','C',9);if(OWS.tgt)pin(OWS.tgt.x,OWS.tgt.z,'#3ee0c0','?',12);}
  else{const[gx,gy]=T(GOAL.x,GOAL.z);const gx2=clamp(gx,22,S-22),gy2=clamp(gy,22,S-22);mg.fillStyle='#ff4d5e';mg.beginPath();mg.arc(gx2,gy2,13,0,7);mg.fill();mg.fillStyle='#fff7ea';mg.font='bold 17px Rubik';mg.fillText('★',gx2,gy2+1);}
  mg.translate(c,c);mg.rotate(-(car.a-camYaw));mg.fillStyle='#fff7ea';mg.strokeStyle='#2a1838';mg.lineWidth=4;mg.beginPath();mg.moveTo(0,-17);mg.lineTo(12,13);mg.lineTo(0,6);mg.lineTo(-12,13);mg.closePath();mg.stroke();mg.fill();mg.restore();}
function speedLines(sp,bo){const w=fxc.width,h=fxc.height;fxg.clearRect(0,0,w,h);const f=clamp((sp-48)/50,0,1)+(bo?0.35:0);if(f<=0)return;
  fxg.strokeStyle='rgba(255,247,234,'+(0.18*f+0.05)+')';fxg.lineWidth=2;const cx=w/2,cy=h*0.45,R=Math.min(w,h)*0.42;fxg.beginPath();
  for(let q=0;q<26*f+6;q++){const a=rnd()*6.283,r1=R*(0.85+rnd()*0.5),r2=r1+40+rnd()*120*f;fxg.moveTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1*0.7);fxg.lineTo(cx+Math.cos(a)*r2,cy+Math.sin(a)*r2*0.7);}fxg.stroke();}

/* ======================= PHASE 2: ENTREGA ======================= */
// O quintal é sorteado a cada partida (mesma semente para todos da sala):
// calçada com as caixas -> 4 ou 5 obstáculos em ordem aleatória -> varanda do cliente.
const BL=3.6,FREE=0,HELD=1,DONE=2,LOST=3,ZSTART=9;
let yard=setupScene('#7ec8f2','#ffe2b8',80,240);
let ZONES=[],walls=[],B=[],BOXDEF=[],START=[],SLOTS=[],PZ0=69,PZMAX=77,custP=null,yardBits=null;
const DOGN=['Totó','Rex','Pipoca','Bolinha','Thor','Paçoca'];
const HOUSEC=[0xf49d6e,0x9ad1e6,0xa7d36b,0xf2c14e,0xc9b8f0,0xe9a6a6,0xf3e9d8];
const custName=()=>ROUND.cust.name,custDa=()=>(ROUND.cust.f?'da ':'do ')+ROUND.cust.name;
function lawn(z0,z1){V(BX(80,1,z1-z0),0x7cc76a,0,-0.5,(z0+z1)/2);for(let q=0;q<(z1-z0)*0.8;q++)V(BX(2+rnd()*4,0.04,2+rnd()*4),pick([0x6ab85a,0x8ad276]),(rnd()-0.5)*60,0.01,z0+0.5+rnd()*Math.max(0.1,z1-z0-1));}
function knock(p,ix,iz,why){p.vx+=ix;p.vz+=iz;p.kc=0.9;if(p.g>=0&&!B[p.g].big)dropSmall(p,why);else{wob+=0.9;pop(why);}}
function dogMesh(){const g=new THREE.Group();g.add(model([[BX(0.8,0.7,1.6),0xc98d5e,0,0.95,0],[BX(0.7,0.7,0.7),0xc98d5e,0,1.45,0.95],[BX(0.5,0.35,0.45),0xe8c29a,0,1.3,1.4],[BX(0.18,0.16,0.1),0x111111,0,1.42,1.64],
    [BX(0.2,0.45,0.16),0x7a4b2a,-0.28,1.85,0.85],[BX(0.2,0.45,0.16),0x7a4b2a,0.28,1.85,0.85],[BX(0.1,0.1,0.06),0x111111,-0.17,1.58,1.31],[BX(0.1,0.1,0.06),0x111111,0.17,1.58,1.31],[BX(0.82,0.16,0.3),0xff4d5e,0,1.18,0.62],[BX(0.2,0.2,0.08),0xffb320,0,1.02,0.78]]));
  const legs=[];for(const[x,z]of[[-0.28,0.55],[0.28,0.55],[-0.28,-0.55],[0.28,-0.55]]){const l=model([[BX(0.22,0.62,0.22),0xb57d4e,0,-0.31,0]]);l.position.set(x,0.62,z);g.add(l);legs.push(l);}
  const tail=model([[BX(0.12,0.12,0.6),0x7a4b2a,0,0,-0.3]]);tail.position.set(0,1.2,-0.8);tail.rotation.x=-0.6;g.add(tail);g.children.forEach(c=>c.castShadow=true);return{g,legs,tail};}
const ZT={
  creek(z0){const z1=z0+16,mid=(z0+z1)/2,bx=Math.round((rnd()-0.5)*12),bw=rnd()<0.5?4.6:3.6;
    const w=new THREE.Mesh(new THREE.PlaneGeometry(220,z1-z0),new THREE.MeshLambertMaterial({color:0x3a8ed8}));w.rotation.x=-Math.PI/2;w.position.set(0,-2.2,mid);yard.add(w);
    V(BX(80,2.4,0.8),0x7a5a3a,0,-1.2,z0+0.4);V(BX(80,2.4,0.8),0x7a5a3a,0,-1.2,z1-0.4);
    for(let q=0;q<14;q++){const x=(rnd()-0.5)*40;if(Math.abs(x-bx)<4)continue;V(CY(0.9,0.9,0.05,10),0x4fae4a,x,-2.15,z0+1.5+rnd()*13);}
    for(let q=0;q<8;q++){const x=(rnd()-0.5)*40;if(Math.abs(x-bx)<4)continue;V(IC(0.7+rnd()*0.8),0x8f8a99,x,-2,z0+1+rnd()*14);}
    for(let z=z0+0.9;z<z1-0.5;z+=1.75)V(BX(bw+rnd()*0.4,0.3,1.5),pick([0x9c6b3e,0x8a5c33,0xa8784a]),bx+(rnd()-0.5)*0.2,-0.15,z,(rnd()-0.5)*0.06);
    for(const s of[-1,1]){V(BX(0.3,0.3,z1-z0),0x5e3b1d,bx+s*(bw/2-0.3),-0.5,mid);for(const z of[z0+0.5,z1-0.5]){V(CY(0.22,0.22,2.2,6),0x5e3b1d,bx+s*(bw/2+0.3),0.6,z);V(IC(0.3),0xffb320,bx+s*(bw/2+0.3),1.8,z);}}
    return{z0,z1,noFence:true,msg:bw<4?'Ponte bem estreita! Atravessem em fila.':'Ponte sobre o riacho: quem pisar fora cai na água.',fallMsg:'lá se foi uma caixa riacho abaixo',
      water:(x,z)=>z>z0+0.4&&z<z1-0.4&&Math.abs(x-bx)>bw/2+0.1,respawn:p=>{p.x=bx;p.z=p.z<mid?z0-1.2:z1+1.2;},upd:()=>{w.position.y=-2.2+Math.sin(tt*1.5)*0.05;}};},
  pool(z0){const z1=z0+20,pw=8+Math.round(rnd()*5),px=Math.round((rnd()-0.5)*6),pz0=z0+3,pz1=z1-3,pm=(pz0+pz1)/2,pd=pz1-pz0;lawn(z0,z1);
    V(BX(pw+2.4,0.1,pd+2.4),0xe2d9cc,px,0.04,pm);V(BX(pw,0.12,pd),0x4fc3f7,px,0.07,pm);for(let x=px-pw/2+1.5;x<px+pw/2-1;x+=2.5)V(BX(0.12,0.13,pd-1.5),0x8fd8fb,x,0.08,pm);
    V(new THREE.TorusGeometry(0.6,0.22,6,12),0xff4d5e,px-1.5,0.2,pm+2,0,Math.PI/2);V(new THREE.TorusGeometry(0.5,0.2,6,12),0xffb320,px+2,0.2,pm-3,0,Math.PI/2);
    for(const s of[-1,1])V(BX(0.1,1.2,0.1),0xdddddd,px+pw/2-0.4,0.6,pz0+0.3+s*0.4);
    const lx=px-pw/2-1.2-2.6,rx=px+pw/2+1.2+2.6,ws=[{x0:-30,x1:lx,z0:pz0-1,z1:pz1+1},{x0:rx,x1:30,z0:pz0-1,z1:pz1+1}];
    V(BX(lx+30,1.6,pd+2),0x3f8f3f,(lx-30)/2,0.8,pm);V(BX(30-rx,1.6,pd+2),0x468f42,(rx+30)/2,0.8,pm);
    V(CY(0.08,0.08,3,5),0xdddddd,rx+1,1.5,pz1);V(CO(2,0.8,8),0xff4d5e,rx+1,3,pz1);
    return{z0,z1,walls:ws,msg:'Piscina no caminho! Contornem pela borda estreita.',fallMsg:'a caixa foi nadar',
      water:(x,z)=>Math.abs(x-px)<pw/2&&z>pz0&&z<pz1,respawn:p=>{p.x=px+(p.x>px?1:-1)*(pw/2+1.8);}};},
  sprinkler(z0){const z1=z0+12,zc=z0+6,sx=Math.round((rnd()-0.5)*6),spd=(1+rnd()*0.7)*(rnd()<0.5?-1:1);lawn(z0,z1);
    V(CY(4,4,0.03,16),0x5aa84a,sx,0.03,zc);V(CY(0.6,0.8,1.6,8),0x555566,sx,0.8,zc);
    const g=new THREE.Group();g.add(model([[BX(20,0.45,0.45),0x3ee0c0,0,1.6,0],[BX(0.7,0.7,0.7),0x3a8ed8,10,1.6,0],[BX(0.7,0.7,0.7),0x3a8ed8,-10,1.6,0],[CY(0.4,0.4,0.6,8),0x2a9d8f,0,1.6,0]]));
    const dr=[];for(let q=0;q<24;q++){const d=new THREE.Mesh(BX(0.2,0.2,0.2),new THREE.MeshBasicMaterial({color:0xbfe8ff,transparent:true,opacity:0.8}));g.add(d);dr.push(d);}g.position.set(sx,0,zc);yard.add(g);
    let ux=1,uz=0;
    return{z0,z1,walls:[{x0:sx-0.8,x1:sx+0.8,z0:zc-0.8,z1:zc+0.8}],msg:'Cuidado com o irrigador giratório.',
      upd:()=>{const th=tt*spd;g.rotation.y=-th;ux=Math.cos(th);uz=Math.sin(th);dr.forEach((d,i)=>{const s=i%2?1:-1,ph=((tt*1.5+i*0.13)%1);d.position.set(s*(10+ph*4),1.6+Math.sin(ph*3.14)*2.5-ph*1.5,(i%5-2)*0.3*ph);d.material.opacity=0.8*(1-ph);});},
      hit:p=>{const rx=p.x-sx,rz=p.z-zc,al=rx*ux+rz*uz,pd=rx*-uz+rz*ux;if(Math.abs(al)<10.3&&Math.abs(pd)<1.2){const s=Math.sign(al)*Math.sign(spd);knock(p,-uz*s*18,ux*s*18,'IRRIGADOR!');}}};},
  gate(z0){const z1=z0+5,zc=z0+2.5,gx=Math.round((rnd()-0.5)*16);lawn(z0,z1);
    for(let x=-30;x<=30;x+=1.1){if(Math.abs(x-gx)<2.2)continue;V(BX(0.18,1.6,0.18),0xfff7ea,x,0.8,zc);V(CO(0.14,0.3,4),0xfff7ea,x,1.75,zc,Math.PI/4);}
    for(const y of[0.5,1.2]){V(BX(gx-1.9+30,0.14,0.1),0xfff7ea,(gx-1.9-30)/2,y,zc);V(BX(30-gx-1.9,0.14,0.1),0xfff7ea,(gx+1.9+30)/2,y,zc);}
    V(BX(gx-1.9+30,1.4,1.2),0x3f8f3f,(gx-1.9-30)/2,0.7,zc+1.2);V(BX(30-gx-1.9,1.4,1.2),0x468f42,(gx+1.9+30)/2,0.7,zc+1.2);
    for(const s of[-1,1]){V(BX(0.5,2.4,0.5),0xfff7ea,gx+s*2.1,1.2,zc);V(IC(0.35),0xffb320,gx+s*2.1,2.6,zc);V(CY(0.6,0.45,0.8,8),0xc0603a,gx+s*3.2,0.4,zc-1.3);V(IC(0.6),s<0?0xff4d5e:0xd96aa7,gx+s*3.2,1.1,zc-1.3);}
    return{z0,z1,walls:[{x0:-30,x1:gx-2.2,z0:zc-0.5,z1:zc+1.8},{x0:gx+2.2,x1:30,z0:zc-0.5,z1:zc+1.8}],msg:'Portão estreito: a caixa grande passa de comprido.'};},
  dog(z0){const z1=z0+16,name=pick(DOGN);lawn(z0,z1);
    for(let q=0;q<30;q++)V(IC(0.35),pick([0xff4d5e,0xffb320,0xfff7ea,0xd96aa7,0x8338ec]),(rnd()<0.5?-1:1)*(4.5+rnd()*9),0.4,z0+1+rnd()*14);
    const hx=(rnd()<0.5?-1:1)*10,hz=z0+8;V(BX(3,2.2,3),0xc0603a,hx,1.1,hz);V(CO(2.6,1.6,4),0x8a3b2a,hx,2.9,hz,Math.PI/4);V(BX(1.2,1.4,0.1),0x2a1838,hx,0.8,hz+1.52);V(CY(0.5,0.4,0.25,10),0x3a8ed8,hx+2,0.12,hz+2.6);
    const D=dogMesh();yard.add(D.g);const dg={x:-hx*0.5,z:z0+8,a:0,t:0,wx:0,wz:z0+8,calm:0};
    return{z0,z1,walls:[{x0:hx-1.6,x1:hx+1.6,z0:hz-1.6,z1:hz+1.6}],msg:'O '+name+' quer brincar. Desviem dele!',
      upd:dt=>{let tx,tz,sp,near=null,nd=9;for(const p of pl){const d=Math.hypot(p.x-dg.x,p.z-dg.z);if(d<nd&&p.z>z0&&p.z<z1&&!p.fall){nd=d;near=p;}}
        dg.t-=dt;dg.calm-=dt;if(near&&dg.calm<=0){tx=near.x;tz=near.z;sp=5.4;}else{if(dg.t<=0){dg.t=2+rnd()*2;dg.wx=(rnd()-0.5)*24;dg.wz=z0+2+rnd()*(z1-z0-4);}tx=dg.wx;tz=dg.wz;sp=dg.calm>0?6:3;}
        const dx=tx-dg.x,dz=tz-dg.z,d=Math.hypot(dx,dz);let mv=0;if(d>0.4){dg.x+=dx/d*sp*dt;dg.z+=dz/d*sp*dt;mv=sp;const want=Math.atan2(dx,dz);dg.a+=Math.atan2(Math.sin(want-dg.a),Math.cos(want-dg.a))*Math.min(1,8*dt);}
        dg.x=clamp(dg.x,-13,13);dg.z=clamp(dg.z,z0+1.5,z1-1);const sw=Math.sin(tt*16)*Math.min(1,mv/3)*0.8;D.legs.forEach((l,i)=>l.rotation.x=(i===0||i===3)?sw:-sw);D.tail.rotation.y=Math.sin(tt*14)*0.7;
        D.g.position.set(dg.x,Math.abs(sw)*0.1,dg.z);D.g.rotation.y=dg.a;},
      hit:p=>{const d=Math.hypot(p.x-dg.x,p.z-dg.z);if(d<1.3){dg.calm=2.5;knock(p,(p.x-dg.x)/(d||1)*14,(p.z-dg.z)/(d||1)*14,'AU AU! '+name.toUpperCase()+'!');}}};},
  mower(z0){const z1=z0+12;V(BX(80,1,z1-z0),0x7cc76a,0,-0.5,(z0+z1)/2);for(let z=z0+1;z<z1-0.5;z+=2)V(BX(60,0.03,1),0x8ad276,0,0.01,z);
    const ms=[z0+4,z0+8.5].map((z,k)=>{const g=model([[BX(1.6,0.6,1.3),k?0x3ee0c0:0xff4d5e,0,0.5,0],[BX(1.2,0.25,0.9),0x2a1838,0,0.92,0],[CY(0.3,0.3,0.25,8),0x111111,-0.8,0.3,0.5,0,0,Math.PI/2],[CY(0.3,0.3,0.25,8),0x111111,0.8,0.3,0.5,0,0,Math.PI/2],[CY(0.3,0.3,0.25,8),0x111111,-0.8,0.3,-0.5,0,0,Math.PI/2],[CY(0.3,0.3,0.25,8),0x111111,0.8,0.3,-0.5,0,0,Math.PI/2],[BX(0.3,0.15,0.3),0xffb320,0,1.1,0.3]]);
      g.castShadow=true;yard.add(g);return{g,z,x:(rnd()-0.5)*20,v:(5+rnd()*2)*(k?-1:1)};});
    return{z0,z1,msg:'Cortadores de grama robô! Passem no tempo certo.',
      upd:dt=>{for(const m of ms){m.x+=m.v*dt;if(Math.abs(m.x)>13){m.x=Math.sign(m.x)*13;m.v=-m.v;}m.g.position.set(m.x,0,m.z);m.g.rotation.y=m.v>0?Math.PI/2:-Math.PI/2;}},
      hit:p=>{for(const m of ms){const d=Math.hypot(p.x-m.x,p.z-m.z);if(d<1.5){knock(p,Math.sign(m.v)*12,(p.z-m.z)/(d||1)*8,'CORTADOR DE GRAMA!');return;}}}};},
  mud(z0){const z1=z0+12;lawn(z0,z1);const pu=[];for(let q=0;q<6;q++){const r=1.8+rnd()*1.4,x=(rnd()-0.5)*24,z=z0+2+rnd()*8;pu.push({x,z,r});V(CY(r,r,0.06,14),0x6b4a2b,x,0.03,z);V(CY(r*0.6,r*0.6,0.07,12),0x5a3d22,x+0.3,0.04,z-0.2);}
    return{z0,z1,msg:'Lama! Quem pisar atola.',slow:p=>pu.some(u=>Math.hypot(p.x-u.x,p.z-u.z)<u.r)?0.42:1};},
  hedge(z0){const z1=z0+16;lawn(z0,z1);const ws=[];let side=rnd()<0.5?-1:1;
    for(const zz of[z0+3,z0+8,z0+13]){const gx=side*(3+rnd()*8);side=-side;ws.push({x0:-30,x1:gx-2.1,z0:zz-0.7,z1:zz+0.7},{x0:gx+2.1,x1:30,z0:zz-0.7,z1:zz+0.7});
      V(BX(gx-2.1+30,1.8,1.4),0x3f8f3f,(gx-2.1-30)/2,0.9,zz);V(BX(30-gx-2.1,1.8,1.4),0x468f42,(gx+2.1+30)/2,0.9,zz);for(let q=0;q<10;q++)V(IC(0.25),pick([0xff4d5e,0xfff7ea,0xffb320]),(rnd()-0.5)*40,1.85,zz+(rnd()-0.5));}
    return{z0,z1,walls:ws,msg:'Labirinto de cerca viva: achem as passagens.'};},
};
function buildYard(S){seedFrom(S);if(yard)disposeTree(yard);
  yard=setupScene(...pick([['#7ec8f2','#ffe2b8'],['#ff9a76','#ffd2a8'],['#9ab4cf','#e4ebf2'],['#6a5fc0','#f8b8b0']]),80,240);
  BK.clear();ZONES=[];walls=[];NET.oth.clear();
  // rua e calçada
  V(BX(80,0.1,18),ASPH,0,0.05,-10);for(let x=-38;x<40;x+=8)V(BX(4,0.04,0.3),LINE,x,0.11,-11);
  V(BX(80,0.3,0.6),0xbdb7c8,0,0.15,-1.3);V(BX(80,0.25,9.4),SIDE,0,0.12,3.7);for(let x=-39;x<40;x+=3)V(BX(0.06,0.27,9.4),0xb5ad9f,x,0.13,3.7);lawn(8.4,ZSTART);
  for(const[x,c]of[[-26,pick(TCOL)],[25,pick(TCOL)]]){const m=carMesh('sedan',c);m.position.set(x,0,-6);m.rotation.y=Math.PI/2;yard.add(m);}
  // obstáculos sorteados
  const kinds=shuffle(['sprinkler','gate','dog','mower','mud','hedge']),n=3+(rnd()<0.5?1:0),list=shuffle([rnd()<0.6?'creek':'pool',...kinds.slice(0,n)]);
  let z=ZSTART;for(const k of list){const zn=ZT[k](z);zn.type=k;ZONES.push(zn);if(zn.walls)walls.push(...zn.walls);z=zn.z1;}
  lawn(z,z+3);PZ0=z+3;PZMAX=PZ0+8;lawn(PZ0,PZMAX+40);
  // cercas laterais, árvores e vizinhos
  for(const s of[-1,1]){for(let fz=9;fz<PZMAX;fz+=1.1){if(ZONES.some(q=>q.noFence&&fz>q.z0&&fz<q.z1))continue;V(BX(0.18,1.4,0.18),0xfff7ea,s*15.4,0.7,fz);}
    for(let tz=8;tz<PZMAX;tz+=6+rnd()*3){if(ZONES.some(q=>q.noFence&&tz>q.z0-2&&tz<q.z1+2))continue;const tx=s*(19+rnd()*5);V(CY(0.3,0.4,2,6),0x6b4430,tx,1,tz);V(IC(2.4),pick([0x3f9b4f,0x58b15a,0x2f8a55]),tx,3.6,tz);}
    V(BX(18,8,14),pick(HOUSEC),s*34,4,PZMAX+4);V(CO(13,6,4),0x8a3b2a,s*34,11,PZMAX+4,Math.PI/4,0,0,[1,1,0.8]);V(BX(2,4,0.2),0x6b3a1f,s*34,2,PZMAX-3.1);}
  // varanda e casa do cliente
  const hc=pick(HOUSEC),rc=pick([0xb5473a,0x8a3b2a,0x3a4a6b,0x4f6a3a]),tall=rnd()<0.45,hh=tall?14:9;
  V(BX(18,0.3,PZMAX+1.5-PZ0),0xb8875a,0,0.15,(PZ0+PZMAX+1.5)/2);for(let x=-8.4;x<9;x+=1.2)V(BX(0.05,0.32,PZMAX+1.5-PZ0),0x9c6b3e,x,0.16,(PZ0+PZMAX+1.5)/2);
  V(BX(5,0.06,2.6),pick([0x2a9d8f,0xff4d5e,0x8338ec]),0,0.33,PZ0+3);
  for(const s of[-1,1])V(BX(0.4,5,0.4),0xfff7ea,s*8.6,2.5,PZ0+0.4);V(BX(18.6,0.5,PZMAX+2-PZ0),0xfff7ea,0,5.2,(PZ0+PZMAX+1.5)/2);
  V(BX(26,hh,16),hc,0,hh/2,PZMAX+9.5);V(CO(16,7,4),rc,0,hh+3.5,PZMAX+9.5,Math.PI/4,0,0,[1.25,1,0.8]);
  V(BX(2.8,4.4,0.2),0x6b3a1f,0,2.2,PZMAX+1.45);V(IC(0.15),0xffb320,1,2.2,PZMAX+1.3);
  for(const s of[-1,1]){V(BX(3.4,2.6,0.2),GLASS,s*6,3.4,PZMAX+1.45);V(BX(3.8,0.3,0.3),0xfff7ea,s*6,2,PZMAX+1.35);V(BX(1,2.6,0.12),darker(hc,0.35),s*8.2,3.4,PZMAX+1.4);
    if(tall){V(BX(3.4,2.6,0.2),GLASS,s*6,9.6,PZMAX+1.45);V(BX(1,2.6,0.12),darker(hc,0.35),s*8.2,9.6,PZMAX+1.4);}}
  V(CY(0.1,0.1,1.6,5),0x6b4430,6,0.8,7.6);V(BX(0.8,0.6,1.2),0x3a8ed8,6,1.7,7.6);V(BX(0.1,0.5,0.1),0xff4d5e,6.45,2.1,7.3);
  flush(yard);
  sign(yard,custName().toUpperCase(),8,2,0,hh-1.6,PZMAX+1.3,Math.PI,ROUND.addr.toUpperCase());
  custP=person(ROUND.cust.f?{shirt:pick([0xd96aa7,0x8338ec,0x2a9d8f]),suit:0x3a3a55,hair:pick([0xd8d0c0,0x6b4430,0x2b1a10]),dress:1,glasses:rnd()<0.5}:{shirt:pick([0x457b9d,0xf4a261,0x6a4c93]),suit:0x34405a,hair:pick([0xd8d0c0,0x2b1a10,0x6b4430]),glasses:rnd()<0.5});
  custP.g.position.set(0,0.3,PZMAX+0.2);custP.g.rotation.y=Math.PI;yard.add(custP.g);
  // caixas: 1 a 3 grandes, 3 a 5 pequenas, 1 ou 2 frágeis
  const nb=1+Math.floor(rnd()*3),ns=3+Math.floor(rnd()*3),nf=1+(rnd()<0.4?1:0);
  BOXDEF=[];for(let q=0;q<nb;q++)BOXDEF.push({big:1});for(let q=0;q<ns;q++)BOXDEF.push({fr:q<nf?1:0});
  const BXS=[[[0,2.6]],[[-2.4,2.6],[2.4,2.6]],[[-2.6,2.6],[0,2.6],[2.6,2.6]]][nb-1],SXS=[[-3,6.4],[-1,6.6],[1,6.4],[3,6.6],[-2,7.9]];
  START=BOXDEF.map((d,i)=>d.big?[...BXS[i],0]:[...SXS[i-nb],(rnd()-0.5)*0.6]);
  const BSL=[[-3.6,-0.7],[3.6,-0.7],[-3.6,-2.9]],SSL=[[6.8,-0.6],[6.6,-2.2],[-6.8,-0.6],[-6.6,-2.2],[6.8,-3.8]];
  SLOTS=BOXDEF.map((d,i)=>d.big?[BSL[i][0],PZMAX+BSL[i][1],Math.PI/2]:[SSL[i-nb][0],PZMAX+SSL[i-nb][1],(rnd()-0.5)*0.8]);
  B=BOXDEF.map(d=>{const m=boxModel(d.big,d.fr);yard.add(m);return{big:!!d.big,fr:!!d.fr,h:d.big?1.3:0.95,m,st:FREE,x:0,z:0,a:0,v:0,by:0,nh:0};});
  yardBits=(()=>{const m=new THREE.InstancedMesh(new THREE.BoxGeometry(0.35,0.35,0.35),new THREE.MeshLambertMaterial({color:0xffffff}),40);m.frustumCulled=false;const parts=[];
    for(let i=0;i<40;i++){parts.push({x:0,y:-10,z:0,vx:0,vy:0,vz:0,t:0});m.setColorAt(i,new THREE.Color(0xffffff));}yard.add(m);return{m,parts,i:0};})();
  ROUND.cpar=Math.round(20+B.length*6+(PZMAX-20)*0.4);yardVan=null;for(const q of pl)q.p=null;}
function boxModel(big,fr){const w=big?1.8:1.1,h=big?1.3:0.95,d=big?BL:1.1,c=big?0xc8935a:fr?0xd9a66b:0xb7864a;
  const p=[[BX(w,h,d),c,0,0,0],[BX(w+0.02,0.05,0.26),0xe9d3a6,0,h/2+0.01,0],[BX(0.26,0.05,d+0.02),0xe9d3a6,0,h/2+0.01,0]];
  if(fr)p.push([BX(w+0.04,0.26,d+0.04),0xff4d5e,0,-0.12,0],[BX(0.12,0.34,0.05),0xfff7ea,0,0.22,d/2+0.03],[BX(0.32,0.12,0.05),0xfff7ea,0,0.37,d/2+0.03]);
  if(big)for(const s of[-1,1])p.push([BX(0.6,0.14,0.06),0x6b4a2b,0,0.25,s*(d/2+0.03)],[BX(w+0.03,0.14,0.5),0xa0703c,0,-0.3,s*d*0.3]);
  const m=model(p);m.castShadow=true;m.rotation.order='YXZ';return m;}
const pl=[0,1].map(i=>({i,x:0,z:0,y:0,vx:0,vz:0,vy:0,fall:false,g:-1,face:0,kc:0,gp:false,p:null}));
function courier(i,col,extra){return person({shirt:col,suit:0x34405a,cap:col,badge:1,skin:[0xf1c7a0,0xc98d5e][i],hair:[0x2b1a10,0x6b4430][i],...extra});}
function dressPl(cols){for(const q of pl){if(q.p)yard.remove(q.p.g);q.p=courier(q.i,cols[q.i]);yard.add(q.p.g);}}
let yardVan=null,OX=0,MI=-1,cTime=0,tt=0,wob=0,strainT=0,dropsN=0,lastYaw=0,pac=100;
const teamOX=t=>(t-1.5)*7;
function openDoors(v){for(const d of v.userData.doors)d.piv.rotation.y=-d.s*1.9;}
function setBox(i,st,x,z,a,by){const b=B[i];b.st=st;if(x!=null){b.x=x;b.z=z;}if(a!=null)b.a=a;b.v++;b.by=by;b.nh=0;}
function holders(i){return pl.filter(p=>p.g===i);}
const isLocal=p=>MI<0||MI===p.i;
const inPorch=(x,z)=>z>PZ0+0.5&&Math.abs(x)<8.6;
const nLost=()=>B.filter(b=>b.st===LOST).length,nDone=()=>B.filter(b=>b.st===DONE).length;
function resetCarry(){OX=NET.online?teamOX(Math.max(0,NET.team)):0;
  B.forEach((b,i)=>{const s=START[i];Object.assign(b,{st:FREE,x:OX+s[0],z:s[1],a:s[2],v:0,by:0,nh:0});});
  pl.forEach((p,i)=>Object.assign(p,{x:OX+(i?1.2:-1.2),z:-0.4,y:0,vx:0,vz:0,vy:0,fall:false,g:-1,face:0,kc:0,gp:true}));
  if(yardVan)yard.remove(yardVan);yardVan=vanModel(NET.online?TEAMC[Math.max(0,NET.team)]:0xffb320);yardVan.position.set(OX,0,-10.4);yardVan.rotation.y=Math.PI;openDoors(yardVan);yard.add(yardVan);
  wob=0;strainT=0;lastYaw=0;}
function countDrop(){NET.myDr++;pres({dr:NET.myDr});}
function dropSmall(p,why){const i=p.g;if(i<0)return;const b=B[i];p.g=-1;countDrop();
  if(b.fr){setBox(i,LOST,null,null,null,p.i);burstYard(p.x,1.5,p.z,0xfff7ea);banner('QUEBROU!','era a caixa frágil');}
  else{putDown(i,p.x+Math.sin(p.face)*1.4,p.z+Math.cos(p.face)*1.4,p.face+0.6,p.i);pop(why);}}
function waterAt(x,z){return ZONES.find(q=>q.water&&q.water(x,z));}
function putDown(i,x,z,a,by){const w=waterAt(x,z);if(w){setBox(i,LOST,null,null,null,by);burstYard(x,-1,z,0x9fd8ff);banner('SPLASH!',w.fallMsg);}else setBox(i,FREE,x,z,a,by);}
function dropBig(i,why){const b=B[i];for(const p of pl)if(p.g===i&&isLocal(p))p.g=-1;countDrop();putDown(i,b.x,b.z,b.a,0);if(b.st!==LOST)banner('CAIU A CAIXA!',why);wob=0;strainT=0;}
function deliver(i,p){for(const q of pl)if(q.g===i&&isLocal(q))q.g=-1;setBox(i,DONE,null,null,null,p?p.i:0);pop(pick(['ENTREGUE!','ASSINA AQUI!','CHEGOU INTEIRA!',ROUND.cust.f?'OBRIGADA, MEU BEM!':'VALEU, CAMPEÃO!']));}
function tryGrab(p){
  if(p.g>=0){const i=p.g,b=B[i];
    if(!b.big){if(inPorch(p.x,p.z))deliver(i,p);else{p.g=-1;putDown(i,p.x+Math.sin(p.face)*1.1,p.z+Math.cos(p.face)*1.1,p.face,p.i);}}
    else{const n=holders(i).length;p.g=-1;if(n<2)putDown(i,b.x,b.z,b.a,p.i);}return;}
  let best=-1,bd=2.2;
  B.forEach((b,i)=>{const h=holders(i);
    if(b.st===FREE&&!h.length){if(!b.big){const d=Math.hypot(p.x-b.x,p.z-b.z);if(d<bd){bd=d;best=i;}}
      else for(const s of[-1,1]){const d=Math.hypot(p.x-(b.x+Math.sin(b.a)*s*BL/2),p.z-(b.z+Math.cos(b.a)*s*BL/2));if(d<bd){bd=d;best=i;}}}
    else if(b.big&&b.st!==DONE&&b.st!==LOST&&h.length===1&&h[0]!==p){const o=h[0],dx=b.x-o.x,dz=b.z-o.z,l=Math.hypot(dx,dz)||1,d=Math.hypot(p.x-(b.x+dx/l*BL/2),p.z-(b.z+dz/l*BL/2));if(d<bd+0.6){bd=d;best=i;}}});
  if(best<0)return;const b=B[best];p.g=best;strainT=0;
  if(b.st===FREE)setBox(best,HELD,null,null,null,p.i);
  if(b.big)pop(holders(best).length===2?'JUNTOS: LEVANTA!':'PESADA! CHAMA O PARCEIRO');}
function updBig(i,dt){const b=B[i];if(b.st===DONE||b.st===LOST)return;const h=holders(i);
  if(!h.length){if(b.st===HELD){b.nh+=dt;if(b.nh>0.6)setBox(i,FREE,null,null,null,0);}return;}b.nh=0;
  if(h.length===2){const[a,c]=h,dx=c.x-a.x,dz=c.z-a.z,d=Math.hypot(dx,dz)||1,e=d-BL,la=isLocal(a)?1:0,lc=isLocal(c)?1:0;
    if(!a.fall&&!c.fall){const k2=e*Math.min(1,5*dt)*(la&&lc?0.5:1);a.x+=dx/d*k2*la;a.z+=dz/d*k2*la;c.x-=dx/d*k2*lc;c.z-=dz/d*k2*lc;
      for(let s=1;s<6;s++){const t=s/6,o={x:a.x+dx*t,z:a.z+dz*t},[px,pz]=pushWalls(o,0.7);if(px||pz){a.x+=px*(1-t)*la;a.z+=pz*(1-t)*la;c.x+=px*t*lc;c.z+=pz*t*lc;wob+=0.05;}}}
    strainT=Math.abs(e)>1.7?strainT+dt:Math.max(0,strainT-dt*2);
    const yaw=Math.atan2(dx,dz);let dy=yaw-lastYaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));lastYaw=yaw;
    wob+=(clamp(Math.abs(e)*0.5+Math.abs(dy/Math.max(dt,1e-3))*0.12,0,2)-wob)*Math.min(1,4*dt);wob=clamp(wob,0,2);
    b.x=(a.x+c.x)/2;b.z=(a.z+c.z)/2;b.a=yaw;
    if(strainT>0.35&&MI<1)return dropBig(i,e>0?'esticaram demais':'espremeram a caixa');}
  else{const o=h[0];let dx=b.x-o.x,dz=b.z-o.z;const l=Math.hypot(dx,dz)||1,r=BL/2+0.4;b.x=o.x+dx/l*r;b.z=o.z+dz/l*r;b.a=Math.atan2(dx,dz);}
  if(inPorch(b.x,b.z)&&h.some(isLocal))deliver(i,h.find(isLocal));}
function mergeBoxes(){if(!partner)return;const q=P_(partner);if(q.ph!=='carry'&&q.ph!=='done')return;const bx=q.bx;if(!Array.isArray(bx))return;
  B.forEach((b,i)=>{const e=bx[i];if(!Array.isArray(e)||e.length<6||![0,1,2,3].includes(e[0]))return;
    if(e[4]>b.v||(e[4]===b.v&&e[5]<b.by)){b.st=e[0];b.x=+e[1]||0;b.z=+e[2]||0;b.a=+e[3]||0;b.v=e[4];b.by=e[5];}});}
function burstYard(x,y,z,col){for(let q=0;q<14;q++){const p=yardBits.parts[yardBits.i];yardBits.m.setColorAt(yardBits.i,new THREE.Color(q%2?col:0xc8935a));yardBits.i=(yardBits.i+1)%40;Object.assign(p,{x,y,z,vx:(rnd()-0.5)*10,vy:4+rnd()*8,vz:(rnd()-0.5)*10,t:1.4});}yardBits.m.instanceColor.needsUpdate=true;}
function updYardBits(dt){yardBits.parts.forEach((p,i)=>{if(p.t>0){p.t-=dt;p.vy-=30*dt;p.x+=p.vx*dt;p.y=Math.max(0.2,p.y+p.vy*dt);p.z+=p.vz*dt;}const s=p.t>0?Math.min(1,p.t*2):0;_o.position.set(p.x,p.y,p.z);_o.rotation.set(p.t*6,p.t*4,0);_o.scale.set(s,s,s);_o.updateMatrix();yardBits.m.setMatrixAt(i,_o.matrix);});yardBits.m.instanceMatrix.needsUpdate=true;}
function pushWalls(o,r){let cx=0,cz=0;for(const w of walls){const px=clamp(o.x,w.x0,w.x1),pz=clamp(o.z,w.z0,w.z1),dx=o.x-px,dz=o.z-pz,d=Math.hypot(dx,dz);
  if(d<r){if(d<1e-4){const s=o.z<(w.z0+w.z1)/2?-1:1;cz+=s*(r+(s<0?o.z-w.z0:w.z1-o.z));}else{cx+=dx/d*(r-d);cz+=dz/d*(r-d);}}}return[cx,cz];}
function animPerson(m,speed,hold){const sw=Math.sin(tt*11)*Math.min(1,speed/5)*0.7;if(m.legL){m.legL.rotation.x=sw;m.legR.rotation.x=-sw;}
  if(hold){m.armL.rotation.x=m.armR.rotation.x=hold;}else{m.armL.rotation.x=-sw*0.8;m.armR.rotation.x=sw*0.8;}}
function updCarry(dt){cTime+=dt;tt+=dt;raceT+=dt;updBots(dt,false);rankHud(dt);
  for(const zn of ZONES)if(zn.upd)zn.upd(dt);if(custP)custP.armR.rotation.z=2.4+Math.sin(tt*7)*0.4;
  carryOthers(dt);const RL=roles();MI=RL.solo?-1:NET.seat;
  if(partner){mergeBoxes();if(P_(partner).ph==='done')return finish();}
  dropsN=NET.myDr+((partner&&+P_(partner).dr)||0);
  for(const p of pl)if(isLocal(p)&&p.g>=0){const b=B[p.g];if(b.st!==HELD||(!b.big&&b.by!==p.i))p.g=-1;}
  updYardBits(dt);
  const ctl=[['KeyW','KeyS','KeyA','KeyD'],['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']],K=c=>c.some(k);
  pl.forEach((p,i)=>{if(!isLocal(p)){followPl(p,i,dt);return;}
    if(p.fall){p.vy-=28*dt;p.y+=p.vy*dt;p.x+=p.vx*dt;p.z+=p.vz*dt;if(p.y<-4){const zn=p.fz;Object.assign(p,{fall:false,y:0,vy:0,vx:0,vz:0,fz:null});if(zn&&zn.respawn)zn.respawn(p);}return;}
    const c=MI>=0?[0,1,2,3].map(j=>[ctl[0][j],ctl[1][j]]):ctl[i].map(x=>[x]);
    const gk=MI>=0?['KeyE','Space','Enter','NumpadEnter']:i===0?['KeyE','Space']:['Enter','NumpadEnter','ShiftRight'];const gd=gk.some(k);if(gd&&!p.gp)tryGrab(p);p.gp=gd;
    let tx=(K(c[2])?1:0)-(K(c[3])?1:0),tz=(K(c[0])?1:0)-(K(c[1])?1:0);const n=Math.hypot(tx,tz);if(n){tx/=n;tz/=n;}
    let spd=7;if(p.g>=0){const b=B[p.g];spd=!b.big?6.2:holders(p.g).length===2?5.2:2.2;}
    const zc=ZONES.find(q=>p.z>q.z0&&p.z<q.z1);if(zc&&zc.slow)spd*=zc.slow(p);
    p.vx+=(tx*spd-p.vx)*Math.min(1,9*dt);p.vz+=(tz*spd-p.vz)*Math.min(1,9*dt);
    if(n){const want=Math.atan2(tx,tz);p.face+=Math.atan2(Math.sin(want-p.face),Math.cos(want-p.face))*Math.min(1,12*dt);}
    if(p.kc<=0)for(const zn of ZONES)if(zn.hit&&p.z>zn.z0-2&&p.z<zn.z1+2){zn.hit(p);if(p.kc>0)break;}
    p.kc-=dt;
    p.x+=p.vx*dt;p.z+=p.vz*dt;
    for(const[ox,oz]of NET.othPos){const g2=Math.hypot(p.x-ox,p.z-oz);if(g2<1.2&&g2>0){p.x+=(p.x-ox)/g2*(1.2-g2);p.z+=(p.z-oz)/g2*(1.2-g2);wob+=0.08;}}
    const[wx,wz]=pushWalls(p,0.7);p.x+=wx;p.z+=wz;p.x=clamp(p.x,-14,14);p.z=clamp(p.z,-0.8,PZMAX);
    const wz2=waterAt(p.x,p.z);if(wz2){p.fall=true;p.fz=wz2;p.vy=2;burstYard(p.x,-1.5,p.z,0x9fd8ff);
      if(p.g>=0){const gi=p.g;p.g=-1;setBox(gi,LOST,null,null,null,p.i);banner('SPLASH!',wz2.fallMsg);}else pop('SPLASH!');}
    if(p.g>=0&&!B[p.g].big&&inPorch(p.x,p.z))deliver(p.g,p);});
  B.forEach((b,i)=>{if(b.big)updBig(i,dt);});
  if(B.every(b=>b.st===DONE||b.st===LOST))return finish();
  pac=clamp(100-Math.max(0,cTime-(ROUND.cpar-25))*1.0-dropsN*6-nLost()*12,0,100);
  renderYard();carryCam(dt);hud2();netCarry();}
function renderYard(){
  B.forEach((b,i)=>{const m=b.m,h=holders(i);m.visible=b.st!==LOST;if(!m.visible)return;
    if(b.st===DONE){const s=SLOTS[i];m.position.set(s[0],0.3+b.h/2,s[1]);m.rotation.set(0,s[2],0);return;}
    if(!b.big&&h.length){const o=h[0];m.position.set(o.x+Math.sin(o.face)*0.8,o.y+1.8,o.z+Math.cos(o.face)*0.8);m.rotation.set(0,o.face,Math.sin(tt*9)*0.05*Math.min(1,Math.hypot(o.vx,o.vz)));return;}
    if(b.big&&h.length===2){m.position.set(b.x,1.55+(h[0].y+h[1].y)/2,b.z);m.rotation.set(Math.sin(tt*17)*wob*0.06,b.a,Math.sin(tt*22)*wob*0.1);return;}
    if(b.big&&h.length===1){m.position.set(b.x,b.h/2+0.35,b.z);m.rotation.set(0.22,b.a,0);return;}
    m.position.set(b.x,b.h/2,b.z);m.rotation.set(0,b.a,0);});
  for(const p of pl){if(!p.p)continue;const b=p.g>=0?B[p.g]:null,hb=b&&b.big&&holders(p.g).length===2;
    p.p.g.position.set(p.x,p.y+(p.z>PZ0?0.3:0),p.z);p.p.g.rotation.y=hb?Math.atan2(b.x-p.x,b.z-p.z):p.face;
    animPerson(p.p,Math.hypot(p.vx,p.vz),b?(b.big?-1.0:-1.35):0);}}
let cpos=new THREE.Vector3(0,17,-15);
function carryCam(dt){const me=MI>=0?pl[MI]:null,o=MI>=0?pl[1-MI]:null;
  const fx=me?me.x*0.75+o.x*0.25:(pl[0].x+pl[1].x)/2,fz=me?me.z*0.75+o.z*0.25:(pl[0].z+pl[1].z)/2,sp=Math.min(40,Math.hypot(pl[0].x-pl[1].x,pl[0].z-pl[1].z))*(me?0.4:1);
  cpos.lerp(new THREE.Vector3(fx*0.7,17+sp*0.38,fz-15-sp*0.32),Math.min(1,4*dt));cam.position.copy(cpos);cam.lookAt(fx*0.85,0,fz+5);cam.fov=55;cam.updateProjectionMatrix();sun(yard,fx,fz);}
function hud2(){const me=MI>=0?pl[MI]:null,z=me?me.z:(pl[0].z+pl[1].z)/2,held=pl.filter(p=>isLocal(p)&&p.g>=0),lost=nLost(),zn=ZONES.find(q=>z>=q.z0-1.5&&z<q.z1);
  $('timer').textContent=fmt(cTime);$('sub').textContent='entregues '+nDone()+'/'+B.length+(lost?' · perdidas '+lost:'');
  $('obj').textContent=z<ZSTART-0.5&&!held.length?(MI>=0?'Peguem as caixas na calçada com E. As grandes precisam dos dois.':'Peguem as caixas: E (jogador 1) e Enter (jogador 2). As grandes precisam dos dois.')
    :zn?zn.msg:z<ZSTART?'Caixa grande: um na frente, outro atrás.':z<PZ0?'Quase lá!':'Deixem as caixas na varanda '+custDa()+'.';
  const big2=B.some((b,i)=>b.big&&holders(i).length===2),st=big2?Math.min(100,strainT/0.35*100):0,bigOne=held.some(p=>B[p.g].big&&holders(p.g).length===1);
  $('intv').textContent=big2?Math.round(st)+'%':'—';$('intb').style.width=st+'%';$('intb').style.background=st>70?'#ff4d5e':'#3ee0c0';
  $('b2v').textContent=Math.round(pac)+'%';$('b2b').style.width=pac+'%';$('b2b').style.background=pac<40?'#ff4d5e':'#3ee0c0';
  $('spd').textContent=big2?(wob>0.7?'BALANÇANDO!':'FIRME'):bigOne?'ARRASTANDO…':held.length?'CARREGANDO':'MÃOS LIVRES';}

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
function netDrive(RL){if(!NET.online||!throttled())return;if(XP()){const o={sv:XT.map(t=>t.got)};if(RL.solo||!RL.driver){o.am=XS.ammo;o.th=XS.th;}pres(o);}if(RL.driver)pres({h:[r2(car.x),r2(car.z),r2(car.y),r2(car.a),r2(car.vx),r2(car.vz),van.userData.flames[0].visible?1:0,r2(car.pitch||0)],ig:Math.round(integ)});else pres({nit:(k('ShiftLeft')||k('ShiftRight'))?1:0});}
function netCarry(){if(!NET.online||!throttled())return;pres({c:[pl[0].x,pl[0].z,pl[0].y,pl[1].x,pl[1].z,pl[1].y].map(r2),gr:[pl[0].g,pl[1].g],bx:B.map(b=>[b.st,r2(b.x),r2(b.z),r2(b.a),b.v,b.by])});}
function followDriver(dt){const q=P_(partner),h=q.h;if(!h)return;const k2=Math.min(1,dt*14);car.x+=(h[0]+h[4]*0.08-car.x)*k2;car.z+=(h[1]+h[5]*0.08-car.z)*k2;car.y+=(h[2]-car.y)*k2;
  let da=h[3]-car.a;da=Math.atan2(Math.sin(da),Math.cos(da));car.a+=da*k2;car.vx=h[4];car.vz=h[5];car.pitch=+h[7]||0;if(q.ig!=null)integ=q.ig;}
function followPl(p,i,dt){const c=P_(partner).c;if(!c)return;const k2=Math.min(1,dt*14),ox=p.x,oz=p.z;p.x+=(c[i*3]-p.x)*k2;p.z+=(c[i*3+1]-p.z)*k2;p.y+=(c[i*3+2]-p.y)*k2;
  p.vx=(p.x-ox)/Math.max(dt,1e-3);p.vz=(p.z-oz)/Math.max(dt,1e-3);p.fall=c[i*3+2]<-0.05;if(Math.hypot(p.vx,p.vz)>0.6)p.face=Math.atan2(p.vx,p.vz);
  const gr=P_(partner).gr,g=Array.isArray(gr)?gr[i]:-1;p.g=Number.isInteger(g)&&g>=0&&g<B.length?g:-1;}
function teamsIn(ph){const m=new Map();for(const p of others()){const q=P_(p);if(typeof q.t!=='number'||q.t<0||q.t>3||q.t===NET.team||q.ph!==ph)continue;const cur=m.get(q.t);if(!cur||(ph==='drive'?(q.h&&!cur.h):q.s===0))m.set(q.t,q);}return m;}
function remoteVans(dt){const m=teamsIn('drive');
  for(const[t,q]of m){const h=q.h;if(!Array.isArray(h)||h.length<7)continue;let R=NET.remote.get(t);
    const vc=JSON.stringify(vanCfg(q.vc||{acc:TEAMC[t]}));if(R&&R.sig!==vc){city.remove(R.m);NET.remote.delete(t);R=null;}
    if(!R){R={m:vanModel(JSON.parse(vc)),x:h[0],z:h[1],y:0,a:h[3],sig:vc};const s=tagSprite(t,'EQUIPE '+(t+1));s.position.y=9;R.m.add(s);city.add(R.m);NET.remote.set(t,R);}
    const k2=Math.min(1,dt*12);R.x+=(h[0]+h[4]*0.08-R.x)*k2;R.z+=(h[1]+h[5]*0.08-R.z)*k2;R.y+=(h[2]-R.y)*k2;let da=h[3]-R.a;da=Math.atan2(Math.sin(da),Math.cos(da));R.a+=da*k2;
    R.m.position.set(R.x,R.y,R.z);R.m.rotation.y=R.a;R.m.rotation.x=-(+h[7]||0);R.m.visible=true;R.m.userData.flames.forEach(f=>{f.visible=!!h[6];f.scale.set(1,0.7+rnd()*0.8,1);});for(const w of R.m.userData.wheels)w.w.rotation.x+=Math.hypot(h[4],h[5])*dt;}
  for(const[t,R]of NET.remote)if(!m.has(t))R.m.visible=false;}
function hitRemote(){const fx=Math.sin(car.a),fz=Math.cos(car.a);for(const R of[...NET.remote.values(),...bots]){if(!R.m.visible||Math.abs(R.y-car.y)>3)continue;const gx=Math.sin(R.a),gz=Math.cos(R.a);
  for(const o1 of[2.4,-2.4])for(const o2 of[2.4,-2.4]){const dx=car.x+fx*o1-(R.x+gx*o2),dz=car.z+fz*o1-(R.z+gz*o2),d=Math.hypot(dx,dz);if(d>=4.4||d<1e-4)continue;
    const nx=dx/d,nz=dz/d;car.x+=nx*(4.4-d);car.z+=nz*(4.4-d);const vn=car.vx*nx+car.vz*nz;if(vn<0){car.vx-=1.6*vn*nx;car.vz-=1.6*vn*nz;}car.vx+=nx*5;car.vz+=nz*5;if(R.bot){R.v*=0.75;R.x-=nx*1.5;R.z-=nz*1.5;}hurt(4,R.bot?'TOMA, '+R.name.toUpperCase()+'!':'BATIDA DE VAN!');}}}
function carryOthers(dt){const m=teamsIn('carry');NET.othPos=[];
  for(const[t,q]of m){const c=q.c;if(!Array.isArray(c)||c.length<6)continue;let O=NET.oth.get(t);
    if(!O){O={a:courier(0,TEAMC[t]),b:courier(1,TEAMC[t]),van:vanModel(TEAMC[t]),sb:[boxModel(0,0),boxModel(0,0)],bb:boxModel(1,0),p:c.slice(0,6),f:[0,0]};
      O.van.position.set(teamOX(t),0,-10.4);O.van.rotation.y=Math.PI;openDoors(O.van);const s=tagSprite(t,'EQUIPE '+(t+1));s.position.y=4.2;O.a.g.add(s);
      yard.add(O.a.g,O.b.g,O.van,O.sb[0],O.sb[1],O.bb);NET.oth.set(t,O);}
    const k2=Math.min(1,dt*12),old=O.p.slice();for(let i=0;i<6;i++)O.p[i]+=(c[i]-O.p[i])*k2;
    const gr=Array.isArray(q.gr)?q.gr:[-1,-1],P2=[O.a,O.b];O.bb.visible=O.sb[0].visible=O.sb[1].visible=false;
    for(let j=0;j<2;j++){const x=O.p[j*3],z=O.p[j*3+1],y=O.p[j*3+2],mx=x-old[j*3],mz=z-old[j*3+1],mv=Math.hypot(mx,mz)/Math.max(dt,1e-3);if(mv>0.6)O.f[j]=Math.atan2(mx,mz);
      const g=gr[j],kind=Number.isInteger(g)&&g>=0&&g<BOXDEF.length?(BOXDEF[g].big?2:1):0;
      P2[j].g.position.set(x,y+(z>PZ0?0.3:0),z);P2[j].g.rotation.y=O.f[j];animPerson(P2[j],mv,kind?(kind===2?-1.0:-1.35):0);NET.othPos.push([x,z]);
      if(kind===1){const sb=O.sb[j];sb.visible=true;sb.position.set(x+Math.sin(O.f[j])*0.8,y+1.8,z+Math.cos(O.f[j])*0.8);sb.rotation.set(0,O.f[j],0);}
      if(kind===2&&!O.bb.visible){O.bb.visible=true;if(gr[0]===gr[1]){const[x0,z0,y0,x1,z1]=O.p;O.bb.position.set((x0+x1)/2,1.55+y0,(z0+z1)/2);O.bb.rotation.set(0,Math.atan2(x1-x0,z1-z0),0);}
        else{O.bb.position.set(x-Math.sin(O.f[j])*(BL/2+0.4),1,z-Math.cos(O.f[j])*(BL/2+0.4));O.bb.rotation.set(0.22,O.f[j]+Math.PI,0);}}}
    O.a.g.visible=O.b.g.visible=O.van.visible=true;}
  for(const[t,O]of NET.oth)if(!m.has(t))O.a.g.visible=O.b.g.visible=O.van.visible=O.bb.visible=O.sb[0].visible=O.sb[1].visible=false;}
function netMsg(t){$('netmsg').textContent=t;}
const seatOf=q=>typeof q.t==='number'&&q.t>=0&&q.t<4&&(q.s===0||q.s===1)?q.t*2+q.s:-1;
function takeSeat(t,s){NET.team=t;NET.seat=s;pres({t,s});lobbyDirty=true;}
function autoSeat(){const taken=new Set(others().map(p=>seatOf(P_(p))));for(let i=0;i<8;i++)if(!taken.has(i)){takeSeat(i>>1,i&1);return;}takeSeat(0,1);}
function renderLobby(){if(!NET.r)return;const occ={},me=myPeer();
  for(const p of everyone()){const s=seatOf(P_(p));if(s<0)continue;(occ[s]=occ[s]||[]).push(p);}
  const mine=occ[NET.team*2+NET.seat]||[];if(NET.team>=0&&mine.some(p=>!p.me&&p.peer<me)){autoSeat();return;}
  const sig=SET.mode+JSON.stringify(Object.entries(occ).map(([s,l])=>[s,l.map(p=>[P_(p).n,P_(p).ph,!!p.me])]));if(sig===NET.sig)return;NET.sig=sig;
  const box=$('teams');box.textContent='';
  for(let t=0;t<4;t++){const d=document.createElement('div');d.className='team';d.style.setProperty('--tc',TEAMH[t]);const h=document.createElement('h3');h.textContent='Equipe '+TEAMN[t]+(SET.mode==='policia'?(isCopT(t)?' · Polícia':' · Fugitivos'):'');d.appendChild(h);
    for(let s=0;s<2;s++){const o=(occ[t*2+s]||[])[0],b=document.createElement('button');b.className='seat'+(o?(o.me?' me':''):' free');b.textContent=o?(String(P_(o).n||'Jogador').slice(0,14)+(o.me?' (você)':'')):'Vaga livre';
      const sm=document.createElement('small');sm.textContent=(s?(XPsel()?'Copiloto · arremessa as caixas':'Copiloto · nitro e caixas'):(XPsel()?'Motorista · só volante':'Motorista · volante e caixas'))+(o&&P_(o).ph&&P_(o).ph!=='lobby'?' · na corrida':'');b.appendChild(sm);
      b.onclick=()=>{if(!o)takeSeat(t,s);};d.appendChild(b);}box.appendChild(d);}
  $('start').disabled=NET.team<0;}
const XPsel=()=>SET.mode==='expressa',MODES=['manual','expressa','corrida','livre','policia'];
function goMode(g){for(const p of everyone()){const q=P_(p);if(q.go===g)return MODES.includes(q.md)?q.md:'manual';}return'manual';}
function maxGo(){let m=0;for(const p of everyone()){const g=P_(p).go;if(typeof g==='number')m=Math.max(m,g);}return m;}
async function joinRoom(code){code=String(code||'').toLowerCase().trim();if(!/^sala-[a-z0-9]{3,12}$/.test(code)){netMsg('Código inválido. Use o formato sala-xxxxx.');return;}
  if(!NET.lobby){netMsg('Online indisponível nesta visualização.');return;}
  netMsg('Entrando na '+code+'…');try{NET.r=await NET.lobby.join(code);}catch(e){netMsg('Não deu pra entrar na sala ('+((e&&e.code)||'erro')+').');return;}
  NET.code=code;NET.online=true;try{if(location.hash!=='#'+code)location.hash=code;}catch(e){}
  const nick=($('nick').value||'').trim().slice(0,14)||'Entregador '+(1+Math.floor(Math.random()*99));$('nick').value=nick;try{localStorage.setItem('dep-nick',nick);}catch(e){}
  NET.mine={};NET.team=-1;NET.seat=-1;NET.sig='';pres({n:nick,ph:'lobby',t:-1,s:-1,vc:SET.van,md:SET.mode,mdT:0});NET.r.onPeers(()=>{lobbyDirty=true;});
  NET.joinedAt=performance.now();NET.goSeen=maxGo();setTimeout(()=>{if(NET.online&&NET.team<0)autoSeat();},1500);showLobby();}
function showLobby(){state='lobby';cur=city;showHud(false,false);$('menu').hidden=true;$('result').hidden=true;$('lobby').hidden=false;
  $('lcode').textContent=NET.code.toUpperCase();$('llink').textContent=ART+'#'+NET.code;NET.sig='';lobbyDirty=true;pres({ph:'lobby',fin:null,h:null,c:null,gr:null,bx:null,nit:0});}
function leaveRoom(){try{NET.r&&NET.r.leave();}catch(e){}NET.r=null;NET.online=false;NET.team=-1;NET.code='';for(const R of NET.remote.values())R.m.visible=false;
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}$('lobby').hidden=true;$('menu').hidden=false;state='menu';netMsg('Crie uma sala ou cole o código que recebeu.');}
function startRace(){$('lobby').hidden=true;MODE=goMode(NET.goSeen);POLST=SET.stars;for(const p of everyone()){const q=P_(p);if(q.go===NET.goSeen&&q.st>=1&&q.st<=5)POLST=q.st|0;}pres({vc:myCfg()});NET.myDr=0;NET.pdr=0;pres({ph:'drive',dr:0,fin:null,h:null,c:null,gr:null,bx:null,nit:0});buildCity(NET.goSeen);startDrive();}
function renderBoard(){const el=$('board');if(!el)return;const tm=new Map();
  for(const p of everyone()){const q=P_(p);if(typeof q.t!=='number'||q.t<0||q.t>3||!q.ph||q.ph==='lobby')continue;const e=tm.get(q.t)||{t:q.t,names:[],fin:null,ph:q.ph,mine:false};e.names.push(String(q.n||'Jogador').slice(0,14));if(Array.isArray(q.bx))e.del=Math.max(e.del||0,q.bx.filter(x=>Array.isArray(x)&&x[0]===2).length);if(Array.isArray(q.sv))e.sv=Math.max(e.sv||0,q.sv.filter((v,i)=>XT[i]&&v>=XT[i].need).length);if(Array.isArray(q.fin))e.fin=q.fin;if(p.me)e.mine=true;if(q.ph==='carry'&&e.ph==='drive')e.ph='carry';tm.set(q.t,e);}
  const list=[...tm.values()].sort((a,b)=>(a.fin?a.fin[0]:1e9)-(b.fin?b.fin[0]:1e9));const sig=JSON.stringify(list);if(sig===el.dataset.sig)return;el.dataset.sig=sig;el.textContent='';
  list.forEach((e,i)=>{const li=document.createElement('li');li.style.setProperty('--tc',TEAMH[e.t]);if(e.mine)li.className='mine';const a=document.createElement('span');a.className='pos';a.textContent=e.fin?(i+1)+'º':'…';
    const b=document.createElement('span');b.textContent='Equipe '+TEAMN[e.t]+' · '+e.names.join(' + ');const c=document.createElement('span');c.className='t';c.textContent=e.fin?fmt(e.fin[0])+' · R$ '+e.fin[1]:XP()?'entregas '+(e.sv||0)+'/'+XT.length:(e.ph==='carry'?'entregando '+(e.del||0)+'/'+B.length:'na estrada');li.append(a,b,c);el.appendChild(li);});}

/* ======================= ÁUDIO ======================= */
const AU={ctx:null,mute:false,eng:null,out:null};
try{AU.mute=localStorage.getItem('ud-mute')==='1';}catch(e){}
function au(){if(!AU.ctx){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;const a=new C(),out=a.createGain();out.gain.value=AU.mute?0:0.7;out.connect(a.destination);
  const o=a.createOscillator(),o2=a.createOscillator(),f=a.createBiquadFilter(),g=a.createGain();o.type='sawtooth';o2.type='square';o.frequency.value=45;o2.frequency.value=22.5;f.type='lowpass';f.frequency.value=380;g.gain.value=0;
  o.connect(f);o2.connect(f);f.connect(g);g.connect(out);o.start();o2.start();AU.ctx=a;AU.out=out;AU.eng={o,o2,f,g};}catch(e){return null;}}
  if(AU.ctx.state==='suspended')AU.ctx.resume().catch(()=>{});return AU.ctx;}
addEventListener('pointerdown',au);addEventListener('keydown',au);
function tone(f,d,type='square',v=0.12,f2=0,at=0){const a=AU.ctx;if(!a||AU.mute)return;const t=a.currentTime+at,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(v,t+0.012);g.gain.exponentialRampToValueAtTime(0.0001,t+d);o.connect(g);g.connect(AU.out);o.start(t);o.stop(t+d+0.05);}
function noise(d,v=0.2,ff=900,at=0,q=0.8){const a=AU.ctx;if(!a||AU.mute)return;const t=a.currentTime+at,n=Math.floor(a.sampleRate*d),b=a.createBuffer(1,n,a.sampleRate),ch=b.getChannelData(0);for(let i=0;i<n;i++)ch[i]=(Math.random()*2-1)*(1-i/n);
  const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=b;f.type='bandpass';f.frequency.value=ff;f.Q.value=q;g.gain.value=v;s.connect(f);f.connect(g);g.connect(AU.out);s.start(t);}
function sfx(n){if(!AU.ctx||AU.mute)return;
  if(n==='throw')noise(0.22,0.25,1400,0,1.5);else if(n==='hit'){tone(660,0.12,'triangle',0.16);tone(990,0.2,'triangle',0.16,0,0.09);}
  else if(n==='bull'){tone(660,0.1,'triangle',0.16);tone(880,0.1,'triangle',0.16,0,0.08);tone(1320,0.3,'triangle',0.18,0,0.16);}
  else if(n==='miss'){noise(0.18,0.35,180,0,0.7);tone(140,0.18,'sine',0.15,70);}else if(n==='splash')noise(0.6,0.35,600,0,0.5);
  else if(n==='crash'){noise(0.35,0.5,300,0,0.6);tone(90,0.25,'sawtooth',0.12,40);}else if(n==='bump')noise(0.12,0.25,250,0,0.8);
  else if(n==='siren'){tone(720,0.5,'square',0.05,1150);tone(1150,0.5,'square',0.05,720,0.52);}
  else if(n==='nitro'){tone(300,0.35,'sawtooth',0.08,900);}else if(n==='reload'){tone(440,0.08,'square',0.08);tone(554,0.08,'square',0.08,0,0.08);tone(659,0.15,'square',0.08,0,0.16);}
  else if(n==='jet'){noise(2.6,0.5,160,0,0.4);noise(2.2,0.25,900,0.2,0.6);}else if(n==='beep')tone(880,0.12,'square',0.08);else if(n==='go')tone(1320,0.35,'square',0.1);}
const HORNS=['Fom-fom','Corneta','Melodia','Pato'];
function horn(h=SET.van.horn){au();if(!AU.ctx||AU.mute)return;
  if(h===0){for(const at of[0,0.22]){tone(392,0.17,'square',0.07,0,at);tone(494,0.17,'square',0.07,0,at);}}
  else if(h===1){tone(330,0.6,'sawtooth',0.07);tone(415,0.6,'sawtooth',0.05);}
  else if(h===2){[523,659,784,659,880].forEach((f,i)=>tone(f,0.14,'square',0.06,0,i*0.12));}
  else{for(const at of[0,0.2]){tone(700,0.14,'square',0.08,320,at);}}}
function engineSnd(on,sp,bo){const e=AU.eng;if(!e)return;const t=AU.ctx.currentTime,f=38+sp*1.25+(bo?25:0);e.o.frequency.setTargetAtTime(f,t,0.08);e.o2.frequency.setTargetAtTime(f/2,t,0.08);e.f.frequency.setTargetAtTime(300+sp*9,t,0.1);e.g.gain.setTargetAtTime(on&&!AU.mute?0.045:0,t,0.15);}
function toggleMute(){AU.mute=!AU.mute;try{localStorage.setItem('ud-mute',AU.mute?'1':'0');}catch(e){}au();if(AU.out)AU.out.gain.value=AU.mute?0:0.7;pop(AU.mute?'SOM DESLIGADO':'SOM LIGADO');}

/* ======================= ENTREGA EXPRESSA ======================= */
// Cada equipe recebe os mesmos 7 clientes; a van passa e o arremessador joga a encomenda no alvo.
const XS={ammo:0,full:0,hits:0,bulls:0,miss:0,thrown:0,reloads:0,th:[],thId:0,seen:0};
const RNG=50;let ACT=null,actT=0,throwCD=0,clickQ=false,XG=null;
const ray=new THREE.Raycaster(),mouse=new THREE.Vector2(0,-0.1),gplane=new THREE.Plane(new THREE.Vector3(0,1,0),-0.6),aimP=new THREE.Vector3();
addEventListener('mousemove',e=>{mouse.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);});
addEventListener('mousedown',e=>{if(e.button===0&&state==='drive'&&XP())clickQ=true;});
const reticle=(()=>{const g=new THREE.Group(),m=new THREE.MeshBasicMaterial({color:0xfff7ea,transparent:true,opacity:0.9,depthTest:false});
  const r=new THREE.Mesh(new THREE.TorusGeometry(2.2,0.18,6,28),m);r.rotation.x=Math.PI/2;g.add(r);for(let q=0;q<4;q++){const b=new THREE.Mesh(new THREE.BoxGeometry(0.25,0.1,1.2),m);const a=q*Math.PI/2;b.position.set(Math.sin(a)*3,0,Math.cos(a)*3);b.rotation.y=a;g.add(b);}
  g.renderOrder=8;g.visible=false;city.add(g);g.userData.m=m;return g;})();
const arc=(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(26*3),3));const l=new THREE.Line(g,new THREE.LineDashedMaterial({color:0xfff7ea,dashSize:1.2,gapSize:0.9,transparent:true,opacity:0.7}));l.frustumCulled=false;l.visible=false;city.add(l);return l;})();
function pkMesh(){const m=model([[BX(1.3,1.0,1.3),0xc8935a,0,0,0],[BX(1.32,0.14,0.36),0xe9d3a6,0,0.0,0],[BX(0.36,1.02,0.14),0xe9d3a6,0,0,0.6],[BX(0.55,0.32,0.04),0xfff7ea,0.25,0.1,0.66]]);m.castShadow=true;m.visible=false;return m;}
const PK=[];for(let i=0;i<36;i++){const m=pkMesh();city.add(m);PK.push({m,live:false});}
function launch(x0,y0,z0,tx,tz,T,own,tg){const p=PK.find(q=>!q.live)||PK.reduce((a,b)=>a.t>b.t?a:b);const G=30;
  Object.assign(p,{live:true,x:x0,y:y0,z:z0,vx:(tx-x0)/T,vz:(tz-z0)/T,vy:(0.6-y0+0.5*G*T*T)/T,t:0,own,tg,land:-1,sp:(Math.random()-0.5)*12});p.m.visible=true;p.m.position.set(x0,y0,z0);return p;}
function nearT(x,z){let best=null,bd=1e9;for(const t of XT){const d=Math.hypot(t.x-x,t.z-z);if(d<bd){bd=d;best=t;}}return[best,bd];}
function landPk(p){if(inWater(p.x,p.z)){burst(p.x,0.5,p.z,0x9fd8ff,8);p.land=2.6;sfx('splash');if(p.own==='me'){XS.miss++;pop('CAIU NO RIO!');}else if(p.own&&p.own.bot)p.own.inF.delete(p.tg);return;}
  const[t,d]=nearT(p.x,p.z),ok=t&&d<3.4;
  if(p.own==='me'){if(ok&&t.got<t.need){t.got++;const bull=d<1.3;XS.hits++;if(bull)XS.bulls++;p.land=2.4;burst(p.x,1.2,p.z,t.col,14);sfx(bull?'bull':'hit');pop((bull?'NA MOSCA! ':'')+(t.got>=t.need?'ENTREGUE PRA '+t.name.toUpperCase():t.name.toUpperCase()+' +1'));xtLabel(t);}
    else{XS.miss++;sfx('miss');pop(ok?'ESSE JÁ RECEBEU!':pick(['ERROU!','CAIU NO CANTEIRO','O CACHORRO PEGOU','FOI NO VIZINHO']));burst(p.x,0.6,p.z,0xc8935a,5);}}
  else if(p.own&&p.own.bot){const b=p.own,i=XT.indexOf(p.tg);b.inF.delete(p.tg);if(ok&&t===p.tg&&i>=0&&b.got[i]<t.need){b.got[i]++;p.land=2.4;}}
  else if(ok){p.land=2.4;sfx('hit');}}
function updPk(dt){for(const p of PK){if(!p.live)continue;p.t+=dt;
  if(p.land<0){p.vy-=30*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.m.rotation.x+=p.sp*dt;p.m.rotation.y+=p.sp*0.6*dt;if(p.y<=0.6&&p.vy<0){p.y=0.6;p.land=0;p.m.rotation.set(0,p.m.rotation.y,0);landPk(p);}}
  else{p.land+=dt;if(p.land>2.4&&p.land<2.5)burst(p.x,0.8,p.z,0xe9d3a6,3);if(p.land>3){p.live=false;p.m.visible=false;}}
  p.m.position.set(p.x,p.y,p.z);p.m.scale.setScalar(p.land>2.4?Math.max(0.01,1-(p.land-2.4)/0.6):1);}}
function xtSprite(){const c=document.createElement('canvas');c.width=320;c.height=96;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false,transparent:true}));s.scale.set(11,3.3,1);s.renderOrder=9;s.userData.c=c;return s;}
function xtLabel(t){const c=t.spr.userData.c,g=c.getContext('2d'),done=t.got>=t.need;g.clearRect(0,0,320,96);g.fillStyle=done?'#3ee0c0':'#'+t.col.toString(16).padStart(6,'0');g.beginPath();g.roundRect?g.roundRect(6,6,308,84,22):g.rect(6,6,308,84);g.fill();
  g.lineWidth=5;g.strokeStyle='#2a1838';g.stroke();g.fillStyle='#2a1838';g.font='30px Bungee, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t.name.toUpperCase(),160,38);
  g.font='800 24px Rubik, sans-serif';g.fillText(done?'✓ entregue':(t.need-t.got>1?'quer '+(t.need-t.got)+' caixas':'quer 1 caixa'),160,72);t.spr.material.map.needsUpdate=true;
  t.beam.visible=!done;t.ring.material.color.setHex(done?0x3ee0c0:t.col);t.disc.material.color.setHex(done?0x3ee0c0:0xfff7ea);}
function buildXT(){if(XG){city.remove(XG);XG.traverse(m=>{if(m.material){if(m.material.map)m.material.map.dispose();m.material.dispose();}});}XG=new THREE.Group();city.add(XG);XG.visible=XP();
  for(const t of XT){t.got=0;const g=new THREE.Group();g.position.set(t.x,0,t.z);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(3.4,0.32,6,30),new THREE.MeshBasicMaterial({color:t.col}));ring.rotation.x=Math.PI/2;ring.position.y=0.45;
    const disc=new THREE.Mesh(new THREE.CircleGeometry(1.3,20),new THREE.MeshBasicMaterial({color:0xfff7ea,transparent:true,opacity:0.85}));disc.rotation.x=-Math.PI/2;disc.position.y=0.42;
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.2,70,18,1,true),new THREE.MeshBasicMaterial({color:t.col,transparent:true,opacity:0.2,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));beam.position.y=35;
    const spr=xtSprite();spr.position.y=9;g.add(ring,disc,beam,spr);XG.add(g);Object.assign(t,{g,ring,disc,beam,spr});xtLabel(t);}}
const served=()=>XT.filter(t=>t.got>=t.need).length;
function resetExpress(){Object.assign(XS,{full:XT.reduce((a,t)=>a+t.need,0)+5,hits:0,bulls:0,miss:0,thrown:0,reloads:0,th:[],thId:0,seen:0});XS.ammo=XS.full;ACT=null;actT=0;throwCD=0;clickQ=false;buildXT();
  if(XP()){ring.position.set(DEPT.x,0.6,DEPT.z);ring.material.color.setHex(0x3ee0c0);beacon.position.set(DEPT.x,45,DEPT.z);beacon.material.color.setHex(0x3ee0c0);}
  else{ring.position.set(GOAL.x,0.6,GOAL.z);ring.material.color.setHex(0xffb320);beacon.position.set(GOAL.x,45,GOAL.z);beacon.material.color.setHex(0xffb320);}beacon.visible=!XP();}
function pickAct(x,z,got,ammo,bias){if(ammo<=0)return DEPT;const ne=nearEdge(x,z);let best=null,bd=Infinity;XT.forEach((t,i)=>{if(got(t,i))return;const d=gdist(x,z,t,ne)+(bias?bias[i]:0);if(d<bd){bd=d;best=t;}});return best||DEPT;}
function updExpress(dt,RL){const thrower=RL.solo||!RL.driver,q=partner?P_(partner):null;
  if(q){if(Array.isArray(q.sv))XT.forEach((t,i)=>{const v=q.sv[i];if(typeof v==='number'&&v>t.got){t.got=Math.min(t.need,v|0);xtLabel(t);}});
    if(!thrower&&typeof q.am==='number')XS.ammo=clamp(q.am|0,0,99);
    if(Array.isArray(q.th))for(const e of q.th){if(!Array.isArray(e)||e.length<7||!(e[0]>XS.seen))continue;XS.seen=e[0];const[,x0,y0,z0,tx,tz,T]=e.map(Number);if([x0,y0,z0,tx,tz,T].every(isFinite)&&Math.hypot(tx-x0,tz-z0)<RNG*1.6)launch(x0,y0,z0,tx,tz,clamp(T,0.3,1.5),'vis');}}
  for(const t of XT){t.ring.rotation.z+=dt*(t===ACT?2.5:0.8);t.beam.material.opacity=t===ACT?0.32+Math.sin(tt2*6)*0.08:0.14;t.spr.position.y=9+Math.sin(tt2*2+t.x)*0.4;}
  beacon.visible=XS.ammo<=0;
  actT-=dt;if(actT<=0||!ACT||(ACT!==DEPT&&ACT.got>=ACT.need)||(ACT===DEPT&&XS.ammo>0)){actT=0.5;const n=pickAct(car.x,car.z,t=>t.got>=t.need,XS.ammo);if(n!==ACT){ACT=n;routeT=0;}}
  if(thrower&&XS.ammo<XS.full&&Math.hypot(car.x-DEPT.x,car.z-DEPT.z)<15){if(XS.ammo<=0)XS.reloads++;XS.ammo=XS.full;sfx('reload');pop('VAN CARREGADA! '+XS.full+' CAIXAS');}
  throwCD-=dt;reticle.visible=arc.visible=thrower&&cdT<=0;if(!thrower){clickQ=false;return;}
  ray.setFromCamera(mouse,cam);if(!ray.ray.intersectPlane(gplane,aimP)||aimP.distanceTo(cam.position)>400)aimP.set(car.x+Math.sin(camYaw)*30,0.6,car.z+Math.cos(camYaw)*30);
  let dx=aimP.x-car.x,dz=aimP.z-car.z,d=Math.hypot(dx,dz);if(d>RNG){aimP.x=car.x+dx/d*RNG;aimP.z=car.z+dz/d*RNG;}
  let hot=null;for(const t of XT)if(t.got<t.need&&Math.hypot(t.x-aimP.x,t.z-aimP.z)<3.6)hot=t;
  reticle.position.set(aimP.x,0.75,aimP.z);reticle.rotation.y+=dt*2;reticle.userData.m.color.setHex(XS.ammo<=0?0xff4d5e:hot?0x3ee0c0:0xfff7ea);reticle.scale.setScalar(hot?1.25:1);
  {const a=arc.geometry.attributes.position,x0=car.x,y0=car.y+5,z0=car.z,ex=aimP.x,ez=aimP.z,T=clamp(Math.hypot(ex-x0,ez-z0)/30,0.45,1.2),vy=(0.6-y0+15*T*T)/T;
    for(let i=0;i<26;i++){const s=T*i/25;a.setXYZ(i,x0+(ex-x0)*i/25,y0+vy*s-15*s*s,z0+(ez-z0)*i/25);}a.needsUpdate=true;arc.computeLineDistances();}
  let fire=clickQ,tx=aimP.x,tz=aimP.z,auto=false;clickQ=false;
  if(!fire&&k('KeyF')&&throwCD<=0){let best=null,bd=RNG*0.85;for(const t of XT)if(t.got<t.need){const dd=Math.hypot(t.x-car.x,t.z-car.z);if(dd<bd){bd=dd;best=t;}}if(best){fire=true;auto=true;tx=best.x;tz=best.z;}}
  if(fire&&throwCD<=0&&cdT<=0){if(XS.ammo<=0){pop('VAN VAZIA! VOLTE PRO DEPÓSITO');sfx('beep');throwCD=0.6;return;}
    const sp=Math.hypot(car.vx,car.vz),err=Math.min(4.5,0.6+sp*0.03)*(auto?1.5:0.8),ea=Math.random()*6.283,er=Math.sqrt(Math.random())*err;tx+=Math.cos(ea)*er;tz+=Math.sin(ea)*er;
    const y0=car.y+5,T=clamp(Math.hypot(tx-car.x,tz-car.z)/30,0.45,1.2);launch(car.x,y0,car.z,tx,tz,T,'me');XS.ammo--;XS.thrown++;throwCD=0.42;sfx('throw');
    XS.th.push([++XS.thId,r2(car.x),r2(y0),r2(car.z),r2(tx),r2(tz),r2(T)]);if(XS.th.length>5)XS.th.shift();
    const cg=van.userData.cargo;cg.position.y=cg.userData.y+0.6;}}
function finishExpress(){if(state==='result')return;state='result';showHud(false,false);reticle.visible=arc.visible=false;engineSnd(false,0);const K=XT.length,sv=served(),myT=raceT;
  const rows=[['Frete expresso ('+sv+'/'+K+' clientes)',sv*220],['Na mosca ('+XS.bulls+')',XS.bulls*60],['Arremessos perdidos ('+XS.miss+')',-XS.miss*25],
    ['Tempo de rota ('+fmt(dTime)+' · meta '+fmt(ROUND.xpar)+')',-Math.round(Math.max(0,dTime-ROUND.xpar)*6)],['Viagens extras ao depósito ('+XS.reloads+')',-XS.reloads*60]];
  const pod=podium(myT);if(pod.row)rows.push(pod.row);
  const tot=Math.max(0,rows.reduce((a,r)=>a+r[1],0)),f=tot/(K*220),stars=f>1.15?5:f>0.95?4:f>0.7?3:f>0.4?2:tot>0?1:0;
  const aw=[];if(XS.bulls>=4)aw.push('Sniper dos Correios: '+XS.bulls+' na mosca');if(XS.miss>=8)aw.push('Braço de Gelatina: '+XS.miss+' caixas no chão');if(XS.reloads)aw.push('Esqueceu de contar as caixas');if(XS.thrown&&XS.miss===0)aw.push('Mira Perfeita: nenhum arremesso perdido');if(!aw.length)aw.push('Entrega relâmpago! Os clientes nem viram a van passar');
  receipt(rows,tot,stars,aw,'Avaliação média',pod.html);}
function podium(myT){if(!bots.length||NET.online)return{};const list=[{n:'Você',t:myT,me:true,c:'#'+SET.van.acc.toString(16).padStart(6,'0')},...bots.map(b=>({n:b.name,t:b.fin,c:TEAMH[b.t],b}))];
  list.sort((a,b)=>(a.t==null?1e9:a.t)-(b.t==null?1e9:b.t));const pos=list.findIndex(e=>e.me)+1,bonus=[0,400,200,100][pos]||0;
  const html='<h1 style="font-size:24px;margin-top:18px">Corrida</h1><ol class="board">'+list.map((e,i)=>'<li style="--tc:'+e.c+'"'+(e.me?' class="mine"':'')+'><span class="pos">'+(e.t!=null?(i+1)+'º':'…')+'</span><span>'+esc(e.n)+'</span><span class="t">'+(e.t!=null?fmt(e.t):e.b?botStatus(e.b):'')+'</span></li>').join('')+'</ol>';
  return{pos,html,row:bonus?['Pódio da corrida ('+pos+'º lugar)',bonus]:['Pódio da corrida ('+pos+'º lugar)',0]};}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function receipt(rows,tot,stars,aw,who,extra=''){$('rank').hidden=true;const c=$('rcard');c.innerHTML='<h1>Comprovante<small>'+who+': '+'★'.repeat(stars)+'☆'.repeat(5-stars)+'</small></h1><table>'+rows.map(r=>'<tr><td>'+esc(r[0])+'</td><td>'+(r[1]>=0?'':'−')+'R$ '+Math.abs(r[1])+'</td></tr>').join('')+'<tr class="tot"><td>Total</td><td>R$ '+tot+'</td></tr></table>'+aw.map(a=>'<div class="award">'+esc(a)+'</div>').join('')+extra+
    (NET.online?'<h1 style="font-size:24px;margin-top:18px">Corrida</h1><ol class="board" id="board"></ol><button id="again">Voltar ao lobby</button>':'<p></p><div class="row"><button id="again">Nova entrega</button><button id="tomenu" class="ghost sm">Menu</button></div>');
  $('result').hidden=false;if(NET.online){pres({ph:'done',fin:[Math.round(raceT*10)/10,tot]});renderBoard();$('again').onclick=showLobby;}else{$('again').onclick=()=>newRound(Date.now());$('tomenu').onclick=toMenu;}}

/* ======================= BOTS ======================= */
const BOTN=['Turbo Tião','Dona Veloz','Zé Foguete','Rita Rasante','Beto Buzina','Lu Ligeira','Nando Nitro','Cida Curva'];
const bots=[];let raceT=0;
function makeBots(){for(const b of bots){city.remove(b.m);}bots.length=0;if(NET.online||OW()||PO())return;const names=BOTN.slice().sort(()=>Math.random()-0.5),BODY=[0xf4efe4,0x23202b,0xff6b9a,0x8338ec,0x2a9d8f,0xfff7ea];
  for(let i=0;i<SET.bots;i++){const t=i+1,cfg=vanCfg({body:BODY[Math.floor(Math.random()*BODY.length)],acc:TEAMC[t],rim:pick([0xc9c9d4,0x23202b,0xffb320]),roof:Math.floor(Math.random()*5),spoiler:Math.random()<0.5?1:0,decal:Math.floor(Math.random()*4),kind:Math.floor(Math.random()*4)}),m=vanModel(cfg);
    const s=tagSprite(t,names[i].toUpperCase());s.position.y=10;m.add(s);city.add(m);
    const b={bot:true,i,t,cfg,name:names[i],m,x:(DEP.i+1)*P-6-(t%2)*5,z:DEP.j*P+P/2-10+t*9,y:0,vy:0,a:0,v:0,pitch:0,pts:[],pi:0,rt:0,st:'go',timer:0,timer0:1,T:null,got:XT.map(()=>0),inF:new Set(),ammo:XS.full,cd:0,fin:null,sink:0,lp:null,
      cruise:[25,30,45][SET.diff]*(0.94+Math.random()*0.12),miss:[0.45,0.35,0.1][SET.diff],stuck:0,off:[7,4.6,9.4][i%3],bias:XT.map(()=>Math.random()*160)};b.m.position.set(b.x,0,b.z);bots.push(b);}}
function offPath(pts,o=7){const out=[],al=(a,b)=>a&&b&&a.id!==undefined&&b.id!==undefined&&edgeKind.get(a.id+'-'+b.id)==='alley';
  for(let q=0;q<pts.length;q++){const p=pts[q],a=pts[q-1],c=pts[q+1];if(q===pts.length-1||al(a,p)||al(p,c)){out.push({x:p.x,z:p.z});continue;}
    const A=a||p,C=c;let d1x=p.x-A.x,d1z=p.z-A.z,l1=Math.hypot(d1x,d1z),d2x=C.x-p.x,d2z=C.z-p.z,l2=Math.hypot(d2x,d2z);if(l1<0.5){d1x=d2x;d1z=d2z;l1=l2;}if(l2<0.5){d2x=d1x;d2z=d1z;l2=l1;}if(l1<0.5){out.push({x:p.x,z:p.z});continue;}
    const n1x=-d1z/l1,n1z=d1x/l1,n2x=-d2z/l2,n2z=d2x/l2,den=Math.max(0.6,1+n1x*n2x+n1z*n2z);out.push({x:p.x+(n1x+n2x)*o/den,z:p.z+(n1z+n2z)*o/den});}return out;}
const botDone=b=>b.st==='done';
function botStatus(b){if(RC())return'na pista';if(XP())return b.got.filter((g,i)=>g>=XT[i].need).length+'/'+XT.length+' entregas';return b.st==='unload'?'descarregando':'na estrada';}
function botPlan(b){if(RC()&&RACE){const R=RACE,c=botRI(b),q=nearIdx(R,b.x,b.z,c-8,c+40);b.ri0=q;b.pts=offPath(R.pts.slice(q).map(p=>({x:p.x,z:p.z})),b.off);b.pi=1;b.rt=1e9;return;}
  b.T=XP()?pickAct(b.x,b.z,(t,i)=>b.got[i]>=t.need||b.inF.has(t),b.ammo,b.bias):TG;if(XP()&&b.T===DEPT&&b.ammo>0&&XT.every((t,i)=>b.got[i]>=t.need||b.inF.has(t))){b.pts=[];b.rt=0.3;return;}
  b.pts=offPath(routeFrom(b.x,b.z,b.T),b.off);b.pi=1;b.rt=1.4;}
function botFinish(b){b.st='done';b.fin=raceT;b.v=0;const n=bots.filter(botDone).length;pop(b.name.toUpperCase()+' TERMINOU EM '+(n)+'º!');}
function updBots(dt,live=true){if(cdT>0)return;
  for(const b of bots){if(botDone(b)){if(live){b.m.position.set(b.x,b.y,b.z);b.m.userData.flames.forEach(f=>f.visible=false);}continue;}
    if(b.st==='unload'){b.timer-=dt;if(b.timer<=0)botFinish(b);continue;}
    b.cd-=dt;b.rt-=dt;
    if(XP()){if(b.ammo<XS.full&&Math.hypot(b.x-DEPT.x,b.z-DEPT.z)<16){b.ammo=XS.full;b.rt=0;}
      if(b.cd<=0&&b.ammo>0)XT.forEach((t,i)=>{if(b.cd>0||b.got[i]>=t.need||b.inF.has(t))return;const d=Math.hypot(t.x-b.x,t.z-b.z);if(d>34||b.y>3)return;
        const miss=Math.random()<b.miss,ea=Math.random()*6.283,er=miss?4+Math.random()*5:Math.random()*1.6,T=clamp(d/30,0.45,1.2);launch(b.x,b.y+5,b.z,t.x+Math.cos(ea)*er,t.z+Math.sin(ea)*er,T,b,t);
        b.inF.add(t);b.ammo--;b.cd=0.7+Math.random()*0.4;b.rt=Math.min(b.rt,T+0.15);if(live&&Math.hypot(b.x-car.x,b.z-car.z)<120)sfx('throw');});
      if(XT.every((t,i)=>b.got[i]>=t.need)){botFinish(b);continue;}}
    else if(RC()){if(RACE&&botRI(b)>=RACE.pts.length-2&&Math.hypot(b.x-b.pts[b.pts.length-1].x,b.z-b.pts[b.pts.length-1].z)<18){botFinish(b);continue;}}
    else if(Math.hypot(b.x-GOAL.x,b.z-GOAL.z)<14){b.st='unload';b.timer=b.timer0=[120,100,60][SET.diff]*(0.9+Math.random()*0.2);b.v=0;continue;}
    if(b.lp){const L=b.lp,lp=L.lp;L.th+=L.sp*dt/(LOOPR*1.15);const th=Math.min(L.th,Math.PI*2),al=lp.s0+lp.dir*(loopAl(th)-0.3*Math.sin(th));if(lp.ax==='z'){b.z=al;b.x=lp.c;}else{b.x=al;b.z=lp.c;}b.y=loopY(th)+0.3*Math.cos(th);b.pitch=th;
      if(L.th>=Math.PI*2){b.lp=null;b.pitch=0;b.y=0;b.v=L.sp;b.rt=0;}}
    else if(b.sink>0){b.sink+=dt;b.y=-b.sink*3;if(b.sink>1.2){b.sink=0;b.y=0;b.vy=0;let q=b.pi;while(q<b.pts.length-1&&inWater(b.pts[q].x,b.pts[q].z))q++;const p=b.pts[Math.min(q+1,b.pts.length-1)]||b;
      const ox=b.x,oz=b.z;b.x=p.x;b.z=p.z;if(inWater(b.x,b.z)){b.x=ox;b.z=oz;b.z+=(b.z<RIVER*P+P/2?-40:40);}b.v=8;b.rt=0;}}
    else{if(b.rt<=0||b.pi>=b.pts.length)botPlan(b);
      let tv=b.cruise,ta=b.a;if(RC()&&RACE&&!RACE.done){const gap=(RACE.cum[raceMe.q]||0)-(RACE.cum[botRI(b)]||0);tv*=clamp(1+gap/1400,0.82,1.3);}
      if(b.pts.length>1){while(b.pi<b.pts.length-1&&Math.hypot(b.pts[b.pi].x-b.x,b.pts[b.pi].z-b.z)<9)b.pi++;const tp=b.pts[b.pi];ta=Math.atan2(tp.x-b.x,tp.z-b.z);
        const nx=b.pts[b.pi+1],dd=Math.hypot(tp.x-b.x,tp.z-b.z);if(nx){const a2=Math.atan2(nx.x-tp.x,nx.z-tp.z),da=Math.abs(Math.atan2(Math.sin(a2-ta),Math.cos(a2-ta)));if(da>0.5)tv=Math.min(tv,14+dd*(da>2?0.3:0.6));}
        else tv=Math.min(tv,8+dd*0.6);}
      else tv=0;
      const he=Math.atan2(Math.sin(ta-b.a),Math.cos(ta-b.a));if(Math.abs(he)>1.1)tv=Math.min(tv,9);if(fords.some(f=>inRect(f,b.x,b.z)))tv=Math.min(tv,20);
      for(const o of bots){if(o===b||botDone(o)||o.y>2)continue;const ox=o.x-b.x,oz=o.z-b.z,ah=ox*Math.sin(b.a)+oz*Math.cos(b.a),sd=Math.abs(ox*Math.cos(b.a)-oz*Math.sin(b.a));if(ah>0&&ah<11&&sd<4)tv=Math.min(tv,o.v*0.85);}
      const fx=Math.sin(b.a),fz=Math.cos(b.a);
      for(const g of gaps){const ax=Math.abs(b.x-(g.x0+g.x1)/2)<W/2,ahead=(((g.z0+g.z1)/2)-b.z)*fz;if(ax&&Math.abs(fz)>0.8&&ahead>0&&ahead<90)tv=Math.max(tv,44);}
      for(const br of bridges)if(br.stop&&Math.abs(b.x-br.X)<W/2&&Math.abs(fz)>0.7){const dd=((fz>0?br.h0-6:br.h1+6)-b.z)*Math.sign(fz);if(dd>-2&&dd<45)tv=Math.min(tv,Math.max(0,dd)*0.8);}
      b.a+=clamp(he*3.2,-2.4,2.4)*Math.min(1,0.25+b.v/14)*dt;
      b.v+=clamp(tv-b.v,-55*dt,(RC()?28:XP()?20:18)*dt);if(b.y>0)b.v=Math.max(b.v,tv>30?b.v:b.v);
      const nfx=Math.sin(b.a),nfz=Math.cos(b.a);b.x+=nfx*b.v*dt;b.z+=nfz*b.v*dt;
      if(b.y>0||b.vy>0){b.vy-=42*dt;b.y+=b.vy*dt;if(b.y<=0){b.y=0;b.vy=0;}}
      if(b.y<=0){for(const r of ramps){const al=r.ax==='z'?b.z-r.z:b.x-r.x,cr=r.ax==='z'?b.x-r.x:b.z-r.z;if(Math.abs(al)<6&&Math.abs(cr)<W/2&&b.v>18&&Math.abs(r.ax==='z'?nfz:nfx)>0.7){b.vy=b.v*0.3+4;b.y=0.05;break;}}
        for(const lp of loops){const al=(lp.ax==='z'?b.z:b.x)-lp.s0,cr=(lp.ax==='z'?b.x:b.z)-lp.c,hv=(lp.ax==='z'?nfz:nfx)*lp.dir;if(Math.abs(cr)<4&&Math.abs(al)<3&&hv>0.85){b.lp={lp,th:0,sp:Math.max(b.v,42)};break;}}
        if(inWater(b.x,b.z)){b.sink=0.01;if(live&&Math.hypot(b.x-car.x,b.z-car.z)<200){burst(b.x,0.5,b.z,0x9fd8ff,10);}}}
      if(live&&b.y<3)for(const c of traffic){if(c.fly||!c.m.visible||Math.abs(c.x-b.x)>4.6||Math.abs(c.z-b.z)>4.6)continue;const ln=c.lane;ln.cars.splice(ln.cars.indexOf(c),1);
        c.fly={vx:nfx*b.v*0.7+(c.x-b.x)*3,vz:nfz*b.v*0.7+(c.z-b.z)*3,vy:12+b.v*0.3,sp:(Math.random()-0.5)*14,t:0};b.v*=0.86;burst(c.x,1.5,c.z,c.col,8);}
      b.x=clamp(b.x,-900,SZ+900);b.z=clamp(b.z,-900,SZ+900);
      if(b.v<2&&tv>5){b.stuck+=dt;if(b.stuck>3){b.stuck=0;b.rt=0;b.a+=Math.PI*0.5;}}else b.stuck=0;}
    if(live){b.m.position.set(b.x,b.y,b.z);b.m.rotation.y=b.a;b.m.rotation.x=b.pitch?-b.pitch:0;for(const w of b.m.userData.wheels)w.w.rotation.x+=b.v*dt/0.95;b.m.userData.flames.forEach(f=>{f.visible=b.v>42;f.scale.set(1,0.7+Math.random()*0.8,1);});}}}
function rankList(){if(RC()&&RACE){const R=RACE,me={me:true,n:'Você',c:'#'+SET.van.acc.toString(16).padStart(6,'0'),sc:R.done?1e8-raceT:R.cum[raceMe.q]||0,s:'cp '+R.ci+'/'+(R.cps.length-1)};
    return[me,...bots.map(b=>{const p=R.cum[botRI(b)]||0;return{n:b.name,c:TEAMH[b.t],sc:botDone(b)?1e8-b.fin:p,s:botDone(b)?'terminou':Math.round(p/R.len*100)+'%'};})].sort((a,b)=>b.sc-a.sc);}
  const me={me:true,n:'Você',c:'#'+SET.van.acc.toString(16).padStart(6,'0')},K=XT.length;
  if(XP()){const ne=nearEdge(car.x,car.z);me.sc=served()*1e5-(ACT?gdist(car.x,car.z,ACT,ne):0);me.s=served()+'/'+K;}
  else{me.sc=state==='carry'?1e6+B.filter(x=>x.st===DONE).length:-gdist(car.x,car.z,TG);me.s=state==='carry'?'descarregando':'na estrada';}
  const L=[me,...bots.map(b=>{const o={n:b.name,c:TEAMH[b.t]};if(botDone(b)){o.sc=1e8-b.fin;o.s='terminou';}else if(XP()){const sv=b.got.filter((g,i)=>g>=XT[i].need).length;o.sc=sv*1e5-(b.T?gdist(b.x,b.z,b.T):0);o.s=sv+'/'+K;}
    else if(b.st==='unload'){o.sc=1e6+(1-b.timer/b.timer0)*(B.length||6);o.s='descarregando';}else{o.sc=-gdist(b.x,b.z,TG);o.s='na estrada';}return o;})];
  return L.sort((a,b)=>b.sc-a.sc);}
let rankT=0;
function rankHud(dt){const el=$('rank');if(!bots.length||NET.online){el.hidden=true;return;}rankT-=dt;if(rankT>0)return;rankT=0.5;el.hidden=false;const L=rankList();
  el.innerHTML=L.map((e,i)=>'<div'+(e.me?' class="me"':'')+' style="--tc:'+e.c+'"><b>'+(i+1)+'º</b><span>'+esc(e.n)+'</span><i>'+esc(e.s)+'</i></div>').join('');}

/* ======================= CORRIDA, PÓDIO E MUNDO ABERTO ======================= */
const RC=()=>MODE==='corrida',OW=()=>MODE==='livre';
let RACE=null,RG=null,OWG=null;const RACES=[],PODG=new THREE.Group();city.add(PODG);
const kindOf=(a,b)=>edgeKind.get(a+'-'+b),inCity=n=>n.x>=-1&&n.x<=SZ+1&&n.z>=-1&&n.z<=SZ+1;
function dijkK(src,ok){const n=nodes.length,D=new Array(n).fill(Infinity),X=new Array(n).fill(-1),done=new Array(n).fill(false);D[src]=0;
  for(;;){let u=-1,b=Infinity;for(let i=0;i<n;i++)if(!done[i]&&D[i]<b){b=D[i];u=i;}if(u<0)break;done[u]=true;
    for(const[v]of nodes[u].adj){if(!ok(kindOf(u,v))||!inCity(nodes[v]))continue;const l=Math.hypot(nodes[u].x-nodes[v].x,nodes[u].z-nodes[v].z);if(D[u]+l<D[v]){D[v]=D[u]+l;X[v]=u;}}}return{dist:D,nxt:X};}
// passeio aleatório pelas avenidas: prefere seguir reto (retas longas), mas vira bastante
function cityWalk(n,dir,target,vis){const path=[n];let len=0,dx=dir?dir[0]:0,dz=dir?dir[1]:0;
  while(len<target){const opts=[];for(const[m]of nodes[n].adj){if(kindOf(n,m)!=='av'||vis.has(m)||!inCity(nodes[m]))continue;const ex=nodes[m].x-nodes[n].x,ez=nodes[m].z-nodes[n].z,l=Math.hypot(ex,ez);if(l<1)continue;
      const dot=(dx||dz)?(ex*dx+ez*dz)/l:0;if(dot<-0.5)continue;opts.push({m,w:dot>0.7?2.1:1,l,ex:ex/l,ez:ez/l});}
    if(!opts.length)break;let r=rnd()*opts.reduce((a,o)=>a+o.w,0),o=opts[0];for(const q of opts){r-=q.w;if(r<=0){o=q;break;}}
    vis.add(o.m);path.push(o.m);len+=o.l;n=o.m;dx=o.ex;dz=o.ez;}return{path,len};}
const ORD=['primeira','segunda','terceira'];
function genRace(){const vis=new Set(),pts=[],T=rnd(),type=T<0.42?'urbano':T<0.88?'misto':'anel';let name='';
  const cn=nodes.filter(n=>inCity(n)&&n.adj.some(([m])=>kindOf(n.id,m)==='av'&&inCity(nodes[m])));
  const add=(x,z,hw,cx,cz)=>{const l=pts[pts.length-1];if(!l||Math.hypot(l.x-x,l.z-z)>0.5)pts.push({x,z,hw,cx:cx??x,cz:cz??z});};
  const addIds=ids=>{for(const i of ids)add(nodes[i].x,nodes[i].z,false);};
  if(type==='urbano'){const goal=2000+rnd()*1000;let best=null,s=null;for(let tr=0;tr<6;tr++){const s0=pick(cn),v0=new Set([s0.id]),w=cityWalk(s0.id,null,goal,v0);if(!best||w.len>best.len){best=w;s=s0;}if(w.len>=goal*0.85)break;}addIds(best.path);name='Circuito Urbano · Ilha '+islandOf(s.z);}
  else{const E=pick(JUN.filter(j=>j.k==='city')),en=nodeKey.get(Math.round(E.cx)+','+Math.round(E.cz)),D=dijkK(en,k=>k==='av');
    let s=pick(cn.filter(n=>{const d=Math.hypot(n.x-E.cx,n.z-E.cz);return d>300&&d<650&&D.dist[n.id]<1e9;}))||nodes[en];
    let n=s.id;const ids=[n];while(n!==en&&ids.length<300){n=D.nxt[n];if(n<0)break;ids.push(n);}addIds(ids);for(const i of ids)vis.add(i);
    // na rodovia o traçado anda pela pista da direita (o canteiro central é muro)
    const dir=rnd()<0.5?1:-1,cj=JUN.filter(j=>j.k==='city').map(j=>({j,d:(((j.s-E.s)*dir)%RLEN+RLEN)%RLEN})).filter(q=>q.d>1).sort((a,b)=>a.d-b.d);
    const k=type==='anel'?0:1+Math.floor(rnd()*3),J2=type==='anel'?E:cj[k-1].j,dist=type==='anel'?RLEN:cj[k-1].d;
    for(let u=0;u<=dist;u+=40){const S=E.s+dir*Math.min(u,dist),p=ringPt(S,-dir*8),c=ringPt(S);add(p.x,p.z,true,c.x,c.z);}{const S=E.s+dir*dist,p=ringPt(S,-dir*8),c=ringPt(S);add(p.x,p.z,true,c.x,c.z);}
    const j2=nodeKey.get(Math.round(J2.cx)+','+Math.round(J2.cz)),inx=J2.cx<1?1:J2.cx>SZ-1?-1:0,inz=J2.cz<1?1:J2.cz>SZ-1?-1:0;vis.add(j2);add(nodes[j2].x,nodes[j2].z,false);
    addIds(cityWalk(j2,[inx,inz],450+rnd()*450,vis).path.slice(1));
    name=type==='anel'?'Volta completa no Anel MF · saída '+E.n:'Rodovia MF · da saída '+E.n+' até a '+ORD[k-1]+' saída ('+J2.n+')';}
  const cum=[0];for(let q=1;q<pts.length;q++)cum.push(cum[q-1]+Math.hypot(pts[q].x-pts[q-1].x,pts[q].z-pts[q-1].z));
  const L=cum[cum.length-1],cps=[];
  for(let d=260;d<L-90;d+=260){let q=1;while(q<pts.length-1&&cum[q]<d)q++;const a=pts[q-1],b=pts[q],t=(d-cum[q-1])/Math.max(1e-3,cum[q]-cum[q-1]),hw=a.hw&&b.hw;
    cps.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,gx:a.cx+(b.cx-a.cx)*t,gz:a.cz+(b.cz-a.cz)*t,dx:b.x-a.x,dz:b.z-a.z,i:q,hw,d});}
  {const a=pts[pts.length-2],b=pts[pts.length-1];cps.push({x:b.x,z:b.z,gx:b.x,gz:b.z,dx:b.x-a.x,dz:b.z-a.z,i:pts.length-1,hw:false,d:L,fin:true});}
  for(const c of cps){const l=Math.hypot(c.dx,c.dz)||1;c.dx/=l;c.dz/=l;}
  return{type,name,pts,cum,cps,len:L,ci:0};}
function gateMesh(c,fin,start){const g=new THREE.Group(),hw=c.hw?HH-1:W/2-1,col=fin||start?0xfff7ea:0xffb320;
  g.add(model([[BX(1.2,10,1.2),col,-hw,5,0],[BX(1.2,10,1.2),col,hw,5,0],[BX(hw*2+1.2,1.6,1.0),0x2a1838,0,10.4,0],[BX(hw*2+1.4,0.3,1.1),col,0,9.5,0],[BX(hw*2+1.4,0.3,1.1),col,0,11.3,0]]));
  if(fin||start){const parts=[],n=Math.floor(hw*2/1.6);for(let q=0;q<n;q++)parts.push([BX(0.8,0.8,1.05),q%2?0xfff7ea:0x111111,-hw+0.8+q*1.6,10.0,0],[BX(0.8,0.8,1.05),q%2?0x111111:0xfff7ea,-hw+0.8+q*1.6,10.8,0]);g.add(model(parts));}
  const bm=new THREE.Mesh(new THREE.PlaneGeometry(hw*2,9),new THREE.MeshBasicMaterial({color:fin?0xfff7ea:0xffb320,transparent:true,opacity:0.25,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));bm.position.y=4.5;g.add(bm);
  g.position.set(c.gx??c.x,0,c.gz??c.z);g.rotation.y=Math.atan2(c.dx,c.dz);g.userData.bm=bm;return g;}
function disposeG(g){if(!g)return;city.remove(g);g.traverse(m=>{if(m.isMesh){m.geometry.dispose();if(m.material.blending===THREE.AdditiveBlending)m.material.dispose();}});}
function buildGates(){disposeG(RG);RG=new THREE.Group();city.add(RG);if(!RACE)return;
  const R=RACE,s=R.pts[0],s1=R.pts[1];RG.add(gateMesh({x:s.x,z:s.z,dx:s1.x-s.x,dz:s1.z-s.z,hw:false},false,true));
  for(const c of R.cps){c.g=gateMesh(c,c.fin);c.g.visible=false;RG.add(c.g);}RG.visible=RC();}
function raceStart(R){const a=R.pts[0],b=R.pts[1],l=Math.hypot(b.x-a.x,b.z-a.z)||1,dx=(b.x-a.x)/l,dz=(b.z-a.z)/l;return{x:a.x,z:a.z,dx,dz,a:Math.atan2(dx,dz)};}
// grade de largada: posição k, em filas de dois atrás da linha
function gridPos(R,k){const s=raceStart(R),row=Math.floor(k/2),side=k%2?-1:1;return{x:s.x-s.dx*(8+row*11)+s.dz*side*5,z:s.z-s.dz*(8+row*11)-s.dx*side*5,a:s.a};}
function nearIdx(R,x,z,i0,i1){let best=Math.max(0,i0),bd=1e18;for(let q=Math.max(0,i0);q<=Math.min(R.pts.length-1,i1);q++){const d=(R.pts[q].x-x)**2+(R.pts[q].z-z)**2;if(d<bd){bd=d;best=q;}}return best;}
const raceMe={q:0};let podT=0,podL=null,podClick=false;
const botRI=b=>Math.min(RACE.pts.length-1,(b.ri0||0)+b.pi);
function racePts(){const R=RACE,c0=R.cps[R.ci-1],i0=c0?c0.i-1:0,i1=R.cps[Math.min(R.ci,R.cps.length-1)].i+3,q=nearIdx(R,car.x,car.z,i0,i1);raceMe.q=q;return R.pts.slice(q+1,q+70);}
function updRace(){const R=RACE;if(!R||R.done)return;const c=R.cps[R.ci],tt=performance.now()/1000;
  R.cps.forEach((g,i)=>{g.g.visible=i===R.ci||i===R.ci+1;if(g.g.visible)g.g.userData.bm.material.opacity=i===R.ci?0.22+Math.sin(tt*6)*0.1:0.06;});
  if(c){beacon.position.set(c.gx,45,c.gz);beacon.material.color.setHex(c.fin?0xfff7ea:0xffb320);}
  if(c&&cdT<=0&&Math.hypot(car.x-c.x,car.z-c.z)<(c.hw?20:17)&&car.y<8){R.ci++;burst(c.x,3,c.z,0xffb320,12);
    if(c.fin)return finishRace();sfx('beep');pop('CHECKPOINT '+R.ci+'/'+(R.cps.length-1));routeT=0;}
  $('obj').textContent=car.sink?'Água! Chamando o guincho…':R.name;$('sub').textContent='checkpoint '+R.ci+'/'+(R.cps.length-1)+' · '+(R.len*1.5/1000).toFixed(1)+' km';
  const L=rankList(),me=L.findIndex(e=>e.me)+1;$('b1l').textContent='Posição';$('intv').textContent=me+'º de '+L.length;$('intb').style.width=(100*(1-(me-1)/Math.max(1,L.length)))+'%';$('intb').style.background=me===1?'#ffb320':'#3ee0c0';}
function estT(b){if(b.fin!=null)return b.fin;const R=RACE,p=R.cum[botRI(b)]||0;return raceT+Math.max(0,R.len-p)/Math.max(10,b.cruise*0.8);}
function finishRace(){const R=RACE;R.done=true;const myT=raceT;engineSnd(false,0);if(NET.online)pres({ph:'done',fin:[Math.round(myT*10)/10,0]});
  const list=[{n:NET.online?String(NET.mine.n||'Você').slice(0,14):'Você',t:myT,cfg:SET.van,me:true,c:'#'+SET.van.acc.toString(16).padStart(6,'0')}];
  for(const b of bots)list.push({n:b.name,t:estT(b),est:b.fin==null,cfg:b.cfg,c:TEAMH[b.t]});
  if(NET.online)for(const p of others()){const q=P_(p);if(q.t===NET.team||!Array.isArray(q.fin)||q.ph!=='done')continue;list.push({n:String(q.n||'Equipe '+(q.t+1)).slice(0,14),t:+q.fin[0],cfg:vanCfg(q.vc||{}),c:TEAMH[q.t]||'#fff'});}
  list.sort((a,b)=>a.t-b.t);podL=list;startPodium();}
// pódio de verdade, na Praça MF em frente ao letreiro
function startPodium(){state='podium';podT=0;podClick=false;showHud(false,false);$('rank').hidden=true;reticle.visible=arc.visible=false;fxg.clearRect(0,0,fxc.width,fxc.height);
  for(const ch of PODG.children.slice())PODG.remove(ch);van.visible=false;for(const b of bots)b.m.visible=false;if(RG)RG.visible=false;ring.visible=beacon.visible=false;
  podL.slice(0,3).forEach((e,i)=>{const m=vanModel(e.cfg),P0=PODS[i];m.position.set(P0.x,P0.y,P0.z);m.rotation.y=Math.PI+(i===0?0:i===1?0.3:-0.3);PODG.add(m);
    const s=tagSprite(i===0?3:i===1?1:0,(i+1)+'º '+String(e.n).toUpperCase().slice(0,12));s.position.set(P0.x,P0.y+8,P0.z);s.scale.set(9,2.25,1);PODG.add(s);});
  PODG.visible=true;flyover(PZ.x,PZ.z,Math.PI/2);heliTo(0,{x:PZ.x,z:PZ.z,r:70,y:42,w:0.35});
  const me=podL.findIndex(e=>e.me)+1;banner(me===1?'VITÓRIA!':me+'º LUGAR',me<=3?'pódio na Praça MF':'a corrida acabou');sfx('go');}
function updPodium(dt){podT+=dt;updTraffic(dt);updDebris(dt);const a=Math.sin(podT*0.25)*0.7,cx=PZ.x,cz=PZ.z-14;
  cam.position.set(cx+Math.sin(a)*30,9+Math.sin(podT*0.4)*2,cz-Math.cos(a)*30);cam.lookAt(cx,7,cz+8);cam.fov=55;cam.updateProjectionMatrix();sun(city,cx,cz);updCull(city);
  if(Math.random()<dt*4)burst(cx+(Math.random()-0.5)*70,22+Math.random()*25,PZ.z+(Math.random()-0.5)*40,pick([0xff4d5e,0xffd23f,0x3ee0c0,0x8338ec,0xff6b9a]),14);
  if(podT>7||(podT>1.5&&(k('Enter')||k('Space')||podClick))){podClick=false;raceResult();}}
addEventListener('pointerdown',()=>{if(state==='podium')podClick=true;});
function raceResult(){if(state==='result')return;state='result';heliTo(0);PODG.visible=false;const L=podL,pos=L.findIndex(e=>e.me)+1,R=RACE;
  const rows=[['Prêmio do '+pos+'º lugar',[0,1200,700,400,200,100][pos]||50],['Checkpoints ('+(R.cps.length-1)+')',(R.cps.length-1)*20],['Distância ('+(R.len*1.5/1000).toFixed(1)+' km)',Math.round(R.len*0.05)],['Lataria amassada ('+Math.round(100-integ)+'%)',-Math.round((100-integ)*3)]];
  const tot=Math.max(0,rows.reduce((a,r)=>a+r[1],0)),stars=pos===1?5:pos===2?4:pos===3?3:pos<=4?2:1,aw=[];
  if(pos===1)aw.push('Rei das Ilhas MF: primeiro lugar');if(R.type!=='urbano')aw.push(R.type==='anel'?'Deu a volta inteira no Anel MF':'Piloto de rodovia');if(integ>95)aw.push('Lataria impecável');if(!aw.length)aw.push('Na próxima o pódio é seu');
  const html='<h1 style="font-size:24px;margin-top:18px">Classificação</h1><ol class="board">'+L.map((e,i)=>'<li style="--tc:'+e.c+'"'+(e.me?' class="mine"':'')+'><span class="pos">'+(i+1)+'º</span><span>'+esc(e.n)+'</span><span class="t">'+fmt(e.t)+(e.est?' (est.)':'')+'</span></li>').join('')+'</ol>';
  receipt(rows,tot,stars,aw,R.name,NET.online?'':html);
  if(!NET.online){if(R.fromOW){$('again').textContent='Voltar ao mundo aberto';$('again').onclick=backToOW;}else $('again').textContent='Nova corrida';}}
/* ---------- mundo aberto ---------- */
const OWS={found:new Set(),lm:[],flags:[],tgt:null};try{for(const n of JSON.parse(localStorage.getItem('ud-found')||'[]'))OWS.found.add(n);}catch(e){}
function owSpawn(){const j=JUN.find(q=>q.k==='praia'),p=ringPt(j.s);return{x:j.ex,z:j.ez,a:Math.atan2(p.x-j.ex,p.z-j.ez)};}
function buildOW(){OWS.lm=[{n:'Letreiro MF',x:PZ.x,z:PZ.z+20,r:60},{n:'Morro da Cruz',x:MC.x,z:MC.z+215,r:70},{n:'Farol das Ilhas',x:LH.x-25,z:LH.z-25,r:50},{n:'Pedágio do Continente',x:CONT.x1-60,z:CONT.z,r:45},
    {n:'Porto da Balsa',x:PORT.x0+30,z:PORT.z,r:45},{n:'Ponte MF Oeste',x:-HD,z:(CZ0+CZ1)/2,r:45},{n:'Ponte MF Leste',x:SZ+HD,z:(CZ0+CZ1)/2,r:45},{n:'Depósito Último Destino',x:DEPT.x,z:DEPT.z,r:35}];
  if(bridges[0])OWS.lm.push({n:'Ponte Levadiça',x:bridges[0].X,z:(bridges[0].h0+bridges[0].h1)/2,r:40});if(fords[0])OWS.lm.push({n:'Vau do Canal',x:(fords[0].x0+fords[0].x1)/2,z:(fords[0].z0+fords[0].z1)/2,r:40});
  if(gaps[0])OWS.lm.push({n:'Ponte Quebrada',x:(gaps[0].x0+gaps[0].x1)/2,z:(gaps[0].z0+gaps[0].z1)/2,r:40});if(HILL.on)OWS.lm.push({n:'Túnel do Morro',x:HILL.X,z:HILL.Z,r:40});
  if(loops[0]){const l=loops[0];OWS.lm.push({n:'Looping',x:l.ax==='z'?l.c:l.s0,z:l.ax==='z'?l.s0:l.c,r:30});}
  OWS.tgt=null;disposeG(OWG);OWG=new THREE.Group();city.add(OWG);OWS.flags=[];
  RACES.forEach((R,i)=>{const s=raceStart(R),g=new THREE.Group();const parts=[[CY(0.3,0.3,16,6),0xfff7ea,0,8,0]];
    for(let a=0;a<3;a++)for(let b=0;b<4;b++)parts.push([BX(0.12,1.33,1.5),(a+b)%2?0xfff7ea:0x111111,0,12.6+a*1.33,0.75+b*1.5]);g.add(model(parts));
    const bm=new THREE.Mesh(new THREE.CylinderGeometry(9,9,40,24,1,true),new THREE.MeshBasicMaterial({color:0x8338ec,transparent:true,opacity:0.2,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));bm.position.y=20;g.add(bm);
    const sp=tagSprite(1,'CORRIDA '+(i+1));sp.position.y=19;sp.scale.set(8,2,1);g.add(sp);g.position.set(s.x,0,s.z);OWG.add(g);OWS.flags.push({R,g,x:s.x,z:s.z,cd:0});});
  OWG.visible=OW();}
function owTarget(){let best=null,bd=1e9;for(const l of OWS.lm){if(OWS.found.has(l.n))continue;const d=Math.hypot(l.x-car.x,l.z-car.z);if(d<bd){bd=d;best=l;}}
  if(!best){OWS.tgt=null;return null;}
  if(!OWS.tgt||OWS.tgt.l!==best){const ne=nearEdge(best.x,best.z),A=nodes[ne.e.a],B2=nodes[ne.e.b],gid=Math.hypot(A.x-best.x,A.z-best.z)<Math.hypot(B2.x-best.x,B2.z-best.z)?ne.e.a:ne.e.b;OWS.tgt={l:best,gid,x:best.x,z:best.z,...dijk(gid)};}
  return OWS.tgt;}
let owWhere='',owWT=0;
function updOW(dt){for(const l of OWS.lm)if(!OWS.found.has(l.n)&&Math.hypot(l.x-car.x,l.z-car.z)<l.r){OWS.found.add(l.n);banner('DESCOBERTO!',l.n);sfx('go');routeT=0;
    try{localStorage.setItem('ud-found',JSON.stringify([...OWS.found]));}catch(e){}}
  for(const f of OWS.flags){f.g.rotation.y+=dt*0.6;f.cd-=dt;if(f.cd<=0&&Math.hypot(f.x-car.x,f.z-car.z)<11&&!NET.online){f.R.fromOW=true;return beginRace(f.R);}}
  const t=OWS.tgt;if(t){ring.position.set(t.x,0.6,t.z);beacon.position.set(t.x,45,t.z);}ring.visible=beacon.visible=!!t;
  owWT-=dt;if(owWT<=0){owWT=0.5;if(dbox(car.x,car.z)<=W/2+2)owWhere='Ilha '+islandOf(car.z);else if(!onLand(car.x,car.z))owWhere='Mar';else{const p=ringPt(ringS(car.x,car.z));owWhere=Math.hypot(p.x-car.x,p.z-car.z)<HH+3?'Rodovia MF':'Orla das Ilhas MF';}}
  const n=OWS.lm.filter(l=>OWS.found.has(l.n)).length;
  $('obj').textContent=car.sink?'Água! Chamando o guincho…':t?'Explore: '+t.l.n+' · bandeiras roxas começam corridas':'Você descobriu tudo! Passe nas bandeiras roxas para correr';$('sub').textContent=owWhere;
  $('b1l').textContent='Pontos descobertos';$('intv').textContent=n+'/'+OWS.lm.length;$('intb').style.width=(n/OWS.lm.length*100)+'%';$('intb').style.background='#8338ec';}
function raceSetup(){PODG.visible=false;if(!PO()){clearRB();for(const c of POL.cops)city.remove(c.m);POL.cops.length=0;if(POL.beam)POL.beam.visible=false;if(POL.G)POL.G.visible=false;}van.visible=true;if(OWG)OWG.visible=OW();if(RG)RG.visible=RC();
  if(RC()&&RACE){const R=RACE;R.ci=0;R.done=false;raceMe.q=0;const g=gridPos(R,NET.online?Math.max(0,NET.team):bots.length);Object.assign(car,{x:g.x,z:g.z,a:g.a,safeQ:[]});camYaw=g.a;
    bots.forEach((b,i)=>{const p=gridPos(R,i);Object.assign(b,{x:p.x,z:p.z,a:p.a,ri0:0,pi:0,pts:[],rt:0,off:((i%3)-1)*3.5});b.cruise=[50,60,70][SET.diff]*(VP[b.cfg.kind]||VP[0]).top/80*(0.95+Math.random()*0.1);b.m.position.set(b.x,0,b.z);b.m.rotation.y=b.a;});
    for(const c of R.cps)c.g.visible=false;ring.visible=false;beacon.visible=true;beacon.material.color.setHex(0xffb320);const s=raceStart(R);flyover(s.x,s.z,s.a);heliTo(0,{x:s.x,z:s.z,r:70,y:38,w:0.4});
    $('phase').textContent=(NET.online?'Corrida online · ':'Corrida · ')+VKN[SET.van.kind];}
  else if(OW()){const p=owSpawn();Object.assign(car,{x:p.x,z:p.z,a:p.a,safeQ:[]});camYaw=p.a;cdT=0;heliTo(0);for(const f of OWS.flags)f.cd=0;OWS.tgt=null;owTarget();
    ring.material.color.setHex(0x8338ec);beacon.material.color.setHex(0x8338ec);$('phase').textContent='Mundo aberto · '+VKN[SET.van.kind];banner('ILHAS MF','explore à vontade');}
  else if(PO())polSetup();
  else{ring.visible=beacon.visible=true;if(!XP()){ring.material.color.setHex(0xffb320);beacon.material.color.setHex(0xffb320);}}}
function beginRace(R){RACE=R;MODE='corrida';buildGates();startDrive();banner('CORRIDA!',R.name);}
function backToOW(){MODE='livre';RACE=null;disposeG(RG);RG=null;startDrive();for(const f of OWS.flags)f.cd=8;}
function afterCity(){RACE=null;RACES.length=0;if(RC())RACE=genRace();else if(OW())for(let i=0;i<5;i++)RACES.push(genRace());buildGates();buildOW();if(PO())buildPolice();else if(POL.G)POL.G.visible=false;}

/* ======================= FUGA DA POLÍCIA ======================= */
const PO=()=>MODE==='policia',COPCFG={kind:1,body:0x23202b,acc:0xfff7ea,rim:0xc9c9d4,roof:0,spoiler:1,decal:1,horn:0};
const isCopT=t=>t===1||t===2,iAmCop=()=>PO()&&NET.online&&isCopT(NET.team),myCfg=()=>iAmCop()?COPCFG:SET.van;
const POL={rbs:[],lv:3,lvMax:3,cops:[],heat:'chase',lostT:0,srchT:0,bust:0,want:null,lk:{x:0,z:0},lkT:null,pd:null,pdT:0,detT:0,sirT:0,hT:0,warnT:0,hitT:0,end:false,booths:[],exits:[],inBooth:-1,paints:0,recog:false,tgt:null,tgtT:0,G:null,beam:null,endT:0,won:false};
let POLST=3,PAINT=false,paintB=null;
const OG={x0:-260,z0:-260,c:8,n:0,a:null};
const LR=new THREE.MeshBasicMaterial({color:0xff2a3a}),LB=new THREE.MeshBasicMaterial({color:0x2a6bff});
function buildOcc(){const n=Math.ceil((SZ+520)/OG.c);OG.n=n;OG.a=new Uint8Array(n*n);const C=OG.c;
  for(const s of solids){if(s.h<4)continue;const i0=Math.max(0,Math.ceil((s.x0-OG.x0)/C)),i1=Math.min(n-1,Math.floor((s.x1-OG.x0)/C)-1),j0=Math.max(0,Math.ceil((s.z0-OG.z0)/C)),j1=Math.min(n-1,Math.floor((s.z1-OG.z0)/C)-1);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)OG.a[j*n+i]=1;}
  for(const c of BIGC){const r=c.r*0.85;for(let j=Math.floor((c.z-r-OG.z0)/C);j<=Math.ceil((c.z+r-OG.z0)/C);j++)for(let i=Math.floor((c.x-r-OG.x0)/C);i<=Math.ceil((c.x+r-OG.x0)/C);i++){if(i<0||j<0||i>=n||j>=n)continue;if(Math.hypot(OG.x0+i*C+C/2-c.x,OG.z0+j*C+C/2-c.z)<r)OG.a[j*n+i]=1;}}}
function los(ax,az,bx,bz){const d=Math.hypot(bx-ax,bz-az),st=Math.ceil(d/5),n=OG.n;for(let q=1;q<st;q++){const x=ax+(bx-ax)*q/st,z=az+(bz-az)*q/st,i=Math.floor((x-OG.x0)/OG.c),j=Math.floor((z-OG.z0)/OG.c);if(i>=0&&j>=0&&i<n&&j<n&&OG.a[j*n+i])return false;}return true;}
const nearNode=(x,z)=>{const ne=nearEdge(x,z),A=nodes[ne.e.a],B2=nodes[ne.e.b];return Math.hypot(A.x-x,A.z-z)<Math.hypot(B2.x-x,B2.z-z)?ne.e.a:ne.e.b;};
const tgtOf=(x,z,gid=nearNode(x,z))=>({gid,x,z,...dijk(gid)});
function copModel(){const m=vanModel(COPCFG),bb=new THREE.Box3().setFromObject(m),y=bb.max.y+0.25;const r=new THREE.Mesh(BX(0.7,0.35,0.5),LR),b=new THREE.Mesh(BX(0.7,0.35,0.5),LB);r.position.set(0.45,y,0);b.position.set(-0.45,y,0);m.add(r,b);m.userData.lr=r;m.userData.lb=b;return m;}
function boothMesh(x,z,dx,dz){const g=new THREE.Group(),h=W/2+1.2,P1=[];
  for(const sx of[-h,h])for(const sz of[-6.5,6.5])P1.push([BX(1.4,9,1.4),0x23202b,sx,4.5,sz]);
  P1.push([BX(W+4,1.6,15),0xff4d5e,0,9.6,0],[BX(W+4.2,0.5,15.2),0xfff7ea,0,8.6,0],[BX(W+4.4,0.4,15.4),0xffb320,0,10.6,0]);
  for(let q=0;q<7;q++)P1.push([BX(0.5,0.6,0.5),[0xff4d5e,0x3a8ed8,0xffd23f,0x3ee0c0,0x8338ec,0xff6b9a,0xfff7ea][q],-h+3+q*(2*h-6)/6,7.9,0]);
  for(const sx of[-h,h])P1.push([BX(0.3,6,13),0x3a3546,sx,3.2,0]);g.add(model(P1));
  for(const s of[1,-1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(W+2,4.2),new THREE.MeshBasicMaterial({map:textTex2('PINTE & FUJA','#ff4d5e','#fff7ea','OFICINA RELÂMPAGO · ENTRE DEVAGAR'),side:THREE.DoubleSide}));m.position.set(0,12.9,s*7.6);g.add(m);}
  g.position.set(x,0,z);g.rotation.y=Math.atan2(dx,dz);return g;}
function barricade(){const g=new THREE.Group(),P1=[];for(let q=-4;q<=4;q++)P1.push([BX(3,0.5,0.4),q%2?0xff4d5e:0xfff7ea,q*3.2,1.4,0],[BX(0.3,1.4,0.3),0xfff7ea,q*3.2,0.7,0]);g.add(model(P1));
  for(const s of[-1,1]){const m=copModel();m.position.set(s*10,0,-6);m.rotation.y=s*1.2;g.add(m);g.userData['c'+s]=m;}return g;}
function buildPolice(){buildOcc();disposeG(POL.G);POL.G=new THREE.Group();city.add(POL.G);POL.booths.length=0;POL.exits.length=0;
  const bad=(x,z)=>inWater(x,z)||ramps.some(r=>Math.hypot(r.x-x,r.z-z)<45)||loops.some(l=>Math.hypot((l.ax==='z'?l.c:l.s0)-x,(l.ax==='z'?l.s0:l.c)-z)<90)||gaps.some(r=>x>r.x0-40&&x<r.x1+40&&z>r.z0-40&&z<r.z1+40)||fords.some(r=>x>r.x0-30&&x<r.x1+30&&z>r.z0-30&&z<r.z1+30)||bridges.some(b=>Math.abs(b.X-x)<20&&z>b.h0-40&&z<b.h1+40)||(HILL.on&&x>HILL.x0-30&&x<HILL.x1+30&&z>HILL.z0-30&&z<HILL.z1+30);
  const cand=shuffle(edges.filter(e=>e.kind==='av'&&inCity(nodes[e.a])&&inCity(nodes[e.b])&&e.len>=80));
  for(const e of cand){if(POL.booths.length>=4)break;const A=nodes[e.a],B2=nodes[e.b],x=(A.x+B2.x)/2,z=(A.z+B2.z)/2;if(bad(x,z)||POL.booths.some(b=>Math.hypot(b.x-x,b.z-z)<550))continue;
    if(POL.booths.filter(b=>islandOf(b.z)===islandOf(z)).length>=2)continue;const dx=(B2.x-A.x)/e.len,dz=(B2.z-A.z)/e.len,g=boothMesh(x,z,dx,dz);POL.G.add(g);POL.booths.push({x,z,dx,dz,g,T:{gid:e.a,x,z,...dijk(e.a)}});}
  for(const j of JUN){if(j.k!=='cont'&&j.k!=='port')continue;const rp=ringPt(j.s),l=Math.hypot(rp.x-j.ex,rp.z-j.ez),ux=(rp.x-j.ex)/l,uz=(rp.z-j.ez)/l,bx=j.ex+ux*Math.min(70,l*0.4),bz=j.ez+uz*Math.min(70,l*0.4),g=barricade();
    g.position.set(bx,0,bz);g.rotation.y=Math.atan2(ux,uz);POL.G.add(g);POL.exits.push({n:j.k==='cont'?'Pedágio do Continente':'Porto da Balsa',x:j.ex,z:j.ez,bx,bz,ux,uz,g,T:{gid:j.end,x:j.ex,z:j.ez,...dijk(j.end)}});}
  POL.G.visible=PO();}
function copHumans(){return others().some(p=>isCopT(P_(p).t));}
const COPN=[2,3,5,7,9];
function copNeed(){return NET.online&&copHumans()?Math.max(0,POL.lv-2):COPN[POL.lv-1];}
function addCop(far){const ok=q=>inCity(q)&&!inWater(q.x,q.z),d=q=>Math.hypot(q.x-car.x,q.z-car.z);
  let cand=nodes.filter(q=>ok(q)&&d(q)>(far?260:130)&&d(q)<(far?480:380)&&(!far||!los(q.x,q.z,car.x,car.z)));if(!cand.length)cand=nodes.filter(ok);
  const s=cand[Math.floor(Math.random()*cand.length)],m=copModel();city.add(m);const c={x:s.x,z:s.z,a:Math.atan2(car.x-s.x,car.z-s.z),v:0,m,st:POL.heat==='calm'?'patrol':POL.heat,pts:[],pi:0,rt:Math.random(),stuck:0,cur:s.id,prev:-1,see:false,role:POL.cops.length%2?'cut':'chase'};
  m.position.set(c.x,0,c.z);POL.cops.push(c);if(c.st==='patrol')copPost(c);return c;}
function spawnCops(){for(const c of POL.cops)city.remove(c.m);POL.cops.length=0;if(iAmCop())return;const n=copNeed();for(let i=0;i<n;i++)addCop(false);}
function descDiff(){const w=POL.want||SET.van;return['kind','body','acc','decal','roof'].filter(k2=>w[k2]!==SET.van[k2]).length;}
const descMatch=()=>descDiff()<2;
function polSetup(){clearRB();Object.assign(POL,{lv:POLST,lvMax:POLST,chaseT:0,calmT:0,hits:0,reinT:2,rbT:12,srchR:150,pi:null,heat:'chase',lostT:0,srchT:0,bust:0,want:{...SET.van},lk:{x:car.x,z:car.z},lkT:null,pd:null,pdT:0,detT:0,sirT:0,hT:0,warnT:0,hitT:0,end:false,inBooth:-1,paints:0,recog:true,tgt:null,tgtT:0,endT:0,won:false});
  if(POL.G)POL.G.visible=true;ring.visible=beacon.visible=true;ring.material.color.setHex(0x3ee0c0);beacon.material.color.setHex(0x3ee0c0);
  if(iAmCop()){const t=NET.team;Object.assign(car,{x:10*P+(t===2?8:-8),z:5*P,a:0,safeQ:[]});camYaw=0;van.visible=true;}
  spawnCops();if(!POL.beam){POL.beam=new THREE.Mesh(new THREE.CylinderGeometry(0.6,9,1,16,1,true),new THREE.MeshBasicMaterial({color:0xfff7c0,transparent:true,opacity:0.16,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));city.add(POL.beam);}POL.beam.visible=false;
  $('phase').textContent=iAmCop()?'Polícia':'Fuga da polícia';banner(iAmCop()?'POLÍCIA!':'PROCURADO!',iAmCop()?'pegue os fugitivos antes que saiam das ilhas':'despiste a polícia e fuja das Ilhas MF');}
// posto de ronda: parte das viaturas vigia as saídas, o resto ronda perto de onde você foi visto
function copPost(c){const i=POL.cops.indexOf(c),e=POL.exits[i%Math.max(1,POL.exits.length)];let px,pz;
  if(e&&i%3===0){px=e.bx+e.ux*60;pz=e.bz+e.uz*60;}else{const a=Math.random()*6.283,r=150+Math.random()*350;px=clamp(POL.lk.x+Math.sin(a)*r,0,SZ);pz=clamp(POL.lk.z+Math.cos(a)*r,0,SZ);}
  c.post=nodes[nearNode(px,pz)];c.postT=null;}
function copPlan(c){if(c.st==='chase'){const T=c.role==='cut'&&POL.pi&&Math.hypot(c.x-car.x,c.z-car.z)>110?POL.pi:POL.pd;if(T){c.pts=routeFrom(c.x,c.z,T);c.pi=1;c.rt=1.1;return;}}
  if(c.st==='search'){// varredura: cada viatura vasculha uma rua diferente em volta da última posição conhecida
    if(!c.sT||c.pi>=c.pts.length){const r=POL.srchR,cand=nodes.filter(q=>inCity(q)&&Math.hypot(q.x-POL.lk.x,q.z-POL.lk.z)<r&&!inWater(q.x,q.z));const q=cand[Math.floor(Math.random()*cand.length)]||nodes[nearNode(POL.lk.x,POL.lk.z)];c.sT=tgtOf(q.x,q.z,q.id);}
    c.pts=routeFrom(c.x,c.z,c.sT);c.pi=1;c.rt=6;return;}
  // ronda: passeia em volta do posto; se se afastar demais, volta
  if(!c.post)copPost(c);if(Math.hypot(c.x-c.post.x,c.z-c.post.z)>280){if(!c.postT)c.postT=tgtOf(c.post.x,c.post.z,c.post.id);c.pts=routeFrom(c.x,c.z,c.postT);c.pi=1;c.rt=8;c.cur=c.post.id;c.prev=-1;return;}
  const n=nodes[c.cur]||nodes[nearNode(c.x,c.z)],opts=n.adj.map(([m])=>m).filter(m=>m!==c.prev&&kindOf(n.id,m)!=='alley'&&!inWater(nodes[m].x,nodes[m].z)&&(inCity(nodes[m])||kindOf(n.id,m)==='hw'));
  const nx=opts.length?opts[Math.floor(Math.random()*opts.length)]:c.prev>=0?c.prev:n.id;c.prev=n.id;c.cur=nx;c.pts=[nodes[nx]];c.pi=0;c.rt=30;}
function copDrive(c,dt){if(cdT>0)return;const d=Math.hypot(car.x-c.x,car.z-c.z),lim=[44,50,56,62,68][POL.lv-1]*(c.st==='chase'?(d>180?1.2:1):c.st==='search'?0.75:0.45);c.rt-=dt;let tx=c.x,tz=c.z,tv=lim;
  if(c.st==='chase'&&c.see&&d<(c.role==='cut'?60:95)){tx=car.x+car.vx*0.35;tz=car.z+car.vz*0.35;c.pts=[];c.rt=0;}
  else{if(c.rt<=0||c.pi>=c.pts.length)copPlan(c);while(c.pi<c.pts.length-1&&Math.hypot(c.pts[c.pi].x-c.x,c.pts[c.pi].z-c.z)<9)c.pi++;const tp=c.pts[c.pi];
    if(tp){tx=tp.x;tz=tp.z;const dd=Math.hypot(tp.x-c.x,tp.z-c.z);if(dd<6&&c.pi>=c.pts.length-1){c.pi=c.pts.length;if(c.st==='search'&&POL.lkT&&Math.hypot(POL.lk.x-c.x,POL.lk.z-c.z)<30)c.atLK=true;}
      const nx=c.pts[c.pi+1];if(nx){const a1=Math.atan2(tp.x-c.x,tp.z-c.z),a2=Math.atan2(nx.x-tp.x,nx.z-tp.z),da=Math.abs(Math.atan2(Math.sin(a2-a1),Math.cos(a2-a1)));if(da>0.5)tv=Math.min(tv,14+dd*(da>2?0.3:0.6));}}else tv=0;}
  const ta=Math.atan2(tx-c.x,tz-c.z),he=Math.atan2(Math.sin(ta-c.a),Math.cos(ta-c.a));if(Math.abs(he)>1.1)tv=Math.min(tv,10);
  c.a+=clamp(he*3.4,-2.6,2.6)*Math.min(1,0.25+c.v/14)*dt;c.v+=clamp(tv-c.v,-60*dt,24*dt);
  const ox=c.x,oz=c.z;c.x+=Math.sin(c.a)*c.v*dt;c.z+=Math.cos(c.a)*c.v*dt;
  const i=Math.floor((c.x-OG.x0)/OG.c),j=Math.floor((c.z-OG.z0)/OG.c);if(i>=0&&j>=0&&i<OG.n&&j<OG.n&&OG.a[j*OG.n+i]){c.x=ox;c.z=oz;c.v*=0.3;c.rt=0;c.see=false;}
  if(inWater(c.x,c.z)){const s=nodes[nearNode(ox,oz)];c.x=s.x;c.z=s.z;c.v=0;c.rt=0;}
  for(const o of POL.cops){if(o===c)continue;const ox2=o.x-c.x,oz2=o.z-c.z,dd=Math.hypot(ox2,oz2);if(dd<5&&dd>1e-3){c.x-=ox2/dd*(5-dd)/2;c.z-=oz2/dd*(5-dd)/2;}}
  if(c.v<2&&tv>5){c.stuck+=dt;if(c.stuck>2.5){c.stuck=0;c.rt=0;c.a+=Math.PI*0.6;if(d>60){const s=nodes[nearNode(c.x,c.z)];c.x=s.x;c.z=s.z;}}}else c.stuck=0;
  if(d<4.8&&Math.abs(car.y)<3&&d>1e-3){const nx=(car.x-c.x)/d,nz=(car.z-c.z)/d;car.x+=nx*(4.8-d);car.z+=nz*(4.8-d);c.v*=0.6;if(POL.hitT<=0){car.vx+=nx*7;car.vz+=nz*7;shake+=0.5;hurt(3,'BATIDA DA POLÍCIA!');POL.hitT=0.8;if(POL.heat==='chase'&&++POL.hits>=4){POL.hits=0;polLevel(1,'você bateu nas viaturas');}}}
  c.x=clamp(c.x,-900,SZ+900);c.z=clamp(c.z,-900,SZ+900);
  c.m.position.set(c.x,0,c.z);c.m.rotation.y=c.a;for(const w of c.m.userData.wheels)w.w.rotation.x+=c.v*dt/0.95;}
function polObservers(){const L=POL.cops.map(c=>({x:c.x,z:c.z,r:95+POL.lv*22,c}));for(const b of POL.rbs)L.push({x:b.x,z:b.z,r:90});
  if(NET.online)for(const[t,R]of NET.remote)if(isCopT(t)&&R.m.visible)L.push({x:R.x,z:R.z,r:130});
  for(const e of POL.exits)L.push({x:e.bx,z:e.bz,r:80});return L;}
function polDetect(){let recog=false,seen=false;for(const c of POL.cops)c.see=false;
  for(const o of polObservers()){const d=Math.hypot(car.x-o.x,car.z-o.z);if(d>o.r||!los(o.x,o.z,car.x,car.z))continue;if(o.c)o.c.see=true;seen=true;if(descMatch()||d<22)recog=true;}
  const H=AIR.filter(a=>a.k==='heli')[0];if(POL.lv>=4&&H&&POL.heat!=='calm'&&Math.hypot(H.g.position.x-car.x,H.g.position.z-car.z)<230&&(descMatch()||POL.heat==='chase'))recog=true;
  POL.recog=recog;
  if(recog){if(POL.heat!=='chase'){banner('TE ACHARAM!','perseguição de novo');sfx('crash');}POL.heat='chase';POL.lostT=0;POL.want={...SET.van};POL.lk={x:car.x,z:car.z};POL.lkT=null;
    for(const c of POL.cops)if(c.st!=='chase'&&Math.hypot(c.x-car.x,c.z-car.z)<900){c.st='chase';c.rt=0;}}
  else if(POL.heat==='chase'){POL.lostT+=0.2;if(POL.lostT>4+POL.lv*1.5){POL.heat='search';POL.srchT=10+POL.lv*4;POL.srchR=150;POL.lkT=tgtOf(POL.lk.x,POL.lk.z);for(const c of POL.cops){c.st='search';c.rt=0;c.sT=null;}pop('SUMIU DO RADAR! FIQUE ESCONDIDO');}}
  else if(POL.heat==='search'){POL.srchT-=0.2;if(POL.srchT<=0){POL.heat='calm';heliTo(0);for(const c of POL.cops){c.st='patrol';c.rt=0;copPost(c);}POL.calmT=0;
    banner('DESPISTOU!',descMatch()?'agora troque a pintura numa oficina Pinte & Fuja':'a descrição não bate: fuja das ilhas!');sfx('bull');}}
  if(NET.online)pres({wz:recog?1:0,lk:[r2(POL.lk.x),r2(POL.lk.z)]});}
function polLevel(d,why){const o=POL.lv;POL.lv=clamp(POL.lv+d,1,5);if(POL.lv===o)return;POL.lvMax=Math.max(POL.lvMax,POL.lv);
  if(d>0){banner('★'.repeat(POL.lv),why||'procurado: '+POL.lv+' estrelas');sfx('siren');}else pop('ESTRELAS BAIXANDO: '+POL.lv+'★');}
function clearRB(){for(const b of POL.rbs){if(POL.G)POL.G.remove(b.g);for(const c of b.cs){const i=BIGC.indexOf(c);if(i>=0)BIGC.splice(i,1);}}POL.rbs=[];}
// bloqueio na frente do fugitivo (3 estrelas ou mais)
function placeRB(){const sp=Math.hypot(car.vx,car.vz);if(sp<12)return;const ux=car.vx/sp,uz=car.vz/sp,px=car.x+ux*230,pz=car.z+uz*230;if(!inCity({x:px,z:pz}))return;
  const n=nodes[nearNode(px,pz)];if(Math.hypot(n.x-car.x,n.z-car.z)<140||inWater(n.x,n.z)||POL.exits.some(e=>Math.hypot(e.bx-n.x,e.bz-n.z)<80))return;
  const dx=n.x-car.x,dz=n.z-car.z,l=Math.hypot(dx,dz),g=barricade();g.position.set(n.x,0,n.z);g.rotation.y=Math.atan2(dx/l,dz/l);POL.G.add(g);g.updateMatrixWorld(true);
  const cs=[];for(const s2 of[-1,1]){const v=new THREE.Vector3();g.userData['c'+s2].getWorldPosition(v);const c={x:v.x,z:v.z,r:2.8,h:5};BIGC.push(c);cs.push(c);}
  POL.rbs.push({g,cs,x:n.x,z:n.z,ux:dx/l,uz:dz/l,t:35,hit:false});pop('BLOQUEIO POLICIAL À FRENTE!');}
// diretor da perseguição: reforços, bloqueios e estrelas subindo/baixando
function polDirector(dt){if(NET.online&&copHumans()&&POL.lv<3)return;
  if(POL.heat==='chase'){POL.chaseT+=dt;if(POL.chaseT>=22+POL.lv*6){POL.chaseT=0;polLevel(1,'a perseguição esquentou');}}
  else if(POL.heat==='calm'){POL.calmT+=dt;if(POL.calmT>=18&&POL.lv>1){POL.calmT=0;polLevel(-1);}}
  else POL.srchR=Math.min(520,POL.srchR+dt*14);
  POL.reinT-=dt;const need=copNeed();if(POL.reinT<=0){POL.reinT=POL.heat==='calm'?6:2.5;
    if(POL.cops.length<need&&POL.heat!=='calm'){addCop(true);if(POL.heat==='chase')pop('REFORÇO A CAMINHO!');}
    else if(POL.cops.length>need&&POL.heat==='calm'){let far=null,fd=0;for(const c of POL.cops){const d=Math.hypot(c.x-car.x,c.z-car.z);if(d>fd&&!c.see){fd=d;far=c;}}if(far&&fd>300){city.remove(far.m);POL.cops.splice(POL.cops.indexOf(far),1);}}
    // viatura que ficou muito pra trás reaparece mais perto, fora de vista
    if(POL.heat==='chase')for(const c of POL.cops){if(Math.hypot(c.x-car.x,c.z-car.z)>650&&!c.see){const ok=nodes.filter(q=>inCity(q)&&!inWater(q.x,q.z)&&Math.hypot(q.x-car.x,q.z-car.z)>260&&Math.hypot(q.x-car.x,q.z-car.z)<420&&!los(q.x,q.z,car.x,car.z));const q=ok[Math.floor(Math.random()*ok.length)];if(q){c.x=q.x;c.z=q.z;c.v=0;c.rt=0;}break;}}}
  POL.rbT-=dt;if(POL.lv>=3&&POL.heat==='chase'&&POL.rbT<=0&&POL.rbs.length<2){POL.rbT=24-POL.lv*2;placeRB();}
  for(const b of POL.rbs.slice()){b.t-=dt;const d=Math.hypot(car.x-b.x,car.z-b.z);
    if(!b.hit&&d<9){b.hit=true;hurt(8,'FUROU O BLOQUEIO!');shake+=1;car.vx*=0.6;car.vz*=0.6;burst(b.x,1.5,b.z,0xff4d5e,14);polLevel(1,'furou o bloqueio policial');}
    const bl=Math.floor(performance.now()/160)%2;for(const s2 of[-1,1]){const m=b.g.userData['c'+s2];m.userData.lr.visible=!!bl;m.userData.lb.visible=!bl;}
    if(b.t<=0&&d>200){POL.G.remove(b.g);for(const c of b.cs){const i=BIGC.indexOf(c);if(i>=0)BIGC.splice(i,1);}POL.rbs.splice(POL.rbs.indexOf(b),1);}}}
function polTarget(){if(iAmCop()){let best=null,bd=1e9;for(const p of others()){const q=P_(p);if(isCopT(q.t)||q.ph!=='drive'||!Array.isArray(q.h))continue;const x=q.wz?q.h[0]:Array.isArray(q.lk)?+q.lk[0]:null,z=q.wz?q.h[1]:Array.isArray(q.lk)?+q.lk[1]:null;if(x==null)continue;
      const d=Math.hypot(x-car.x,z-car.z);if(d<bd){bd=d;best={x,z,live:!!q.wz};}}return best;}
  const L=descMatch()?POL.booths:POL.exits;let best=null,bd=1e9;for(const b of L){const d=Math.hypot(b.x-car.x,b.z-car.z);if(d<bd){bd=d;best=b;}}return best;}
function polRoute(){if(iAmCop()){const t=polTarget();POL.tgt=t;if(!t)return[];POL.tgtT-=0.12;if(!POL.pd||POL.tgtT<=0||Math.hypot(POL.pd.x-t.x,POL.pd.z-t.z)>40){POL.tgtT=1;POL.pd=tgtOf(t.x,t.z);}return routeFrom(car.x,car.z,POL.pd);}
  const t=polTarget();POL.tgt=t;return t?routeFrom(car.x,car.z,t.T):[];}
function updPolice(dt){POL.hitT-=dt;const tt=performance.now()/1000,blink=Math.floor(tt*6)%2===0;
  for(const c of POL.cops){c.m.userData.lr.visible=blink;c.m.userData.lb.visible=!blink;}for(const e of POL.exits){const on=POL.heat!=='calm';for(const s of[-1,1]){const m=e.g.userData['c'+s];m.userData.lr.visible=on&&blink;m.userData.lb.visible=on&&!blink;}}
  if(iAmCop())return updCopPlayer(dt);
  if(cdT<=0&&!POL.end){POL.pdT-=dt;if(POL.heat==='chase'&&POL.pdT<=0){POL.pdT=1;POL.pd=tgtOf(car.x,car.z);const px=clamp(car.x+car.vx*2.6,0,SZ),pz=clamp(car.z+car.vz*2.6,0,SZ);POL.pi=inWater(px,pz)?POL.pd:tgtOf(px,pz);}if(!POL.end)polDirector(dt);for(const c of POL.cops)copDrive(c,dt);
    POL.detT-=dt;if(POL.detT<=0){POL.detT=0.2;polDetect();}}
  const H=AIR.filter(a=>a.k==='heli')[0];POL.hT-=dt;if(H&&POL.lv>=4&&POL.heat==='chase'&&POL.hT<=0){POL.hT=0.5;heliTo(0,{x:car.x,z:car.z,r:45,y:55,w:0.7});}
  if(POL.beam){const on=!!H&&POL.lv>=4&&POL.heat==='chase'&&Math.hypot(H.g.position.x-car.x,H.g.position.z-car.z)<160;POL.beam.visible=on;if(on){const hp=H.g.position,h=Math.max(5,hp.y);POL.beam.scale.set(1,h,1);POL.beam.position.set((hp.x+car.x)/2,h/2,(hp.z+car.z)/2);POL.beam.rotation.set(0,0,0);POL.beam.lookAt(car.x,0,car.z);POL.beam.rotateX(-Math.PI/2);}}
  // sirene
  POL.sirT-=dt;if(POL.sirT<=0&&POL.heat==='chase'&&POL.cops.some(c=>c.st==='chase'&&Math.hypot(c.x-car.x,c.z-car.z)<170)){POL.sirT=1.1;sfx('siren');}
  // cerco: polícia colada e você parado
  let near=false;for(const o of polObservers())if(!o.c&&o.r===80)continue;else if(Math.hypot(o.x-car.x,o.z-car.z)<10)near=true;
  const sp=Math.hypot(car.vx,car.vz);if(cdT<=0&&near&&sp<12)POL.bust+=dt;else POL.bust=Math.max(0,POL.bust-dt*0.6);
  if(!POL.end&&(POL.bust>=3||integ<=0))return endPolice(false,integ<=0?'Viatura destruída: a polícia te pegou':'Cercado pela polícia');
  // oficinas
  POL.warnT-=dt;POL.booths.forEach((b,i)=>{const rx=car.x-b.x,rz=car.z-b.z,al=rx*b.dx+rz*b.dz,cr=rx*b.dz-rz*b.dx,ins=Math.abs(al)<7&&Math.abs(cr)<W/2;
    if(ins&&POL.inBooth!==i){POL.inBooth=i;if(POL.heat==='chase'){pop('A POLÍCIA ESTÁ TE VENDO! DESPISTE ANTES');}else startPaint(b);}else if(!ins&&POL.inBooth===i)POL.inBooth=-1;});
  // saídas: barreira policial e fuga
  for(const e of POL.exits){const db=Math.hypot(car.x-e.bx,car.z-e.bz);
    if(POL.heat!=='calm'&&db<14){car.x=e.bx+e.ux*14;car.z=e.bz+e.uz*14;car.vx=e.ux*10;car.vz=e.uz*10;hurt(5);if(POL.warnT<=0){POL.warnT=1.5;pop('BARREIRA POLICIAL! DESPISTE PRIMEIRO');}}
    if(POL.heat==='calm'&&Math.hypot(car.x-e.x,car.z-e.z)<26)return endPolice(true,'Fugiu pelo '+e.n);}
  const t=POL.tgt;if(t){ring.position.set(t.x,0.6,t.z);beacon.position.set(t.x,45,t.z);}
  $('obj').textContent=car.sink?'Água! Chamando o guincho…':POL.heat==='chase'?'PERSEGUIÇÃO! Suma do campo de visão da polícia':POL.heat==='search'?'Procurando você… fique escondido ('+Math.ceil(POL.srchT)+' s)':descMatch()?'Despistou! Troque a pintura numa oficina Pinte & Fuja (P no mapa)':'A descrição não bate! Fuja pela ponte do continente ou pelo porto';
  $('sub').textContent=POL.heat==='chase'?'Perseguição':POL.heat==='search'?'Polícia procurando':descMatch()?'Descrição bate':'Disfarçado';{const w=$('wanted');w.hidden=false;w.innerHTML='<b>'+'★'.repeat(POL.lv)+'</b>'+'★'.repeat(5-POL.lv);w.classList.toggle('hot',POL.heat==='chase');}
  if(POL.bust>0.05){$('b1l').textContent='Cerco policial';$('intv').textContent=Math.round(POL.bust/3*100)+'%';$('intb').style.width=(POL.bust/3*100)+'%';$('intb').style.background='#ff4d5e';}
  else{$('b1l').textContent='Lataria';$('intv').textContent=Math.round(integ)+'%';$('intb').style.width=integ+'%';$('intb').style.background=integ<40?'#ff4d5e':'#3ee0c0';}}
function updCopPlayer(dt){const L=others().map(P_).filter(q=>!isCopT(q.t)&&typeof q.t==='number'&&q.t>=0&&(q.ph==='drive'||q.ph==='done'));
  const live=L.filter(q=>q.ph==='drive'),t=POL.tgt;if(t){ring.position.set(t.x,0.6,t.z);beacon.position.set(t.x,45,t.z);}ring.visible=beacon.visible=!!t;
  $('obj').textContent=!live.length?'Sem fugitivos na pista':t&&t.live?'Fugitivo à vista! Encoste e cerque o carro dele':t?'Perdemos o fugitivo: vá à última posição conhecida':'Patrulhe e procure os fugitivos';
  $('sub').textContent='Polícia · '+live.length+' fugitivo(s) na pista';$('b1l').textContent='Presos';const pz=L.filter(q=>q.ph==='done'&&Array.isArray(q.fin)&&q.fin[2]===0).length;$('intv').textContent=pz+'/'+L.length;$('intb').style.width=(L.length?pz/L.length*100:0)+'%';$('intb').style.background='#3a8ed8';
  POL.endT+=dt;if(!POL.end&&L.length&&!live.length&&POL.endT>3)endPolice(pz>0,pz+' de '+L.length+' fugitivo(s) presos');}
function polMap(pin,T){const S=mm.width;if(iAmCop()){if(POL.tgt)pin(POL.tgt.x,POL.tgt.z,POL.tgt.live?'#ff4d5e':'#ffb320','!',12);}
  else{for(const b of POL.booths)pin(b.x,b.z,'#ff6b9a','P',10);for(const e of POL.exits)pin(e.x,e.z,POL.heat==='calm'?'#3ee0c0':'#888','⇨',10);
    const bl=Math.floor(performance.now()/160)%2;for(const c of POL.cops){const[x,y]=T(c.x,c.z);if(x<-10||y<-10||x>S+10||y>S+10)continue;mg.fillStyle=bl?'#ff2a3a':'#2a6bff';mg.strokeStyle='#fff7ea';mg.lineWidth=2;mg.beginPath();mg.arc(x,y,7,0,7);mg.fill();mg.stroke();}}}
function startPaint(b){state='paint';PAINT=true;paintB=b;car.vx=car.vz=0;lastFwd=0;engineSnd(false,0);showHud(false,false);$('rank').hidden=true;
  const h=$('garage').querySelector('h1');h.dataset.o=h.dataset.o||h.innerHTML;h.innerHTML='Pinte &amp; Fuja<small>Mude pelo menos duas coisas (cor, faixas, adesivo, teto) pra polícia não te reconhecer</small>';
  $('gdone').textContent='Sair da oficina';$('gdone').onclick=endPaint;$('garage').hidden=false;renderGarage();sfx('throw');}
function endPaint(){PAINT=false;$('garage').hidden=true;const h=$('garage').querySelector('h1');if(h.dataset.o)h.innerHTML=h.dataset.o;$('gdone').textContent='Pronto';$('gdone').onclick=toMenu;
  state='drive';showHud(true,true);POL.paints++;routeT=0;if(NET.online)pres({vc:SET.van});
  if(!descMatch())banner('PINTURA NOVA!','a descrição não bate mais: fuja das ilhas');else pop('MUDE MAIS COISAS: AINDA TE RECONHECEM');}
function updPaint(dt){updTraffic(dt);garA+=dt*0.35;van.position.set(car.x,0,car.z);van.rotation.set(0,car.a,0);for(const w of van.userData.wheels)w.piv.rotation.y=0;van.userData.flames.forEach(f=>f.visible=false);
  const nw=innerWidth<700,R0=nw?11:13,ga=car.a+2.5+Math.sin(garA*1.5)*0.6,cx=car.x+Math.sin(ga)*R0,cz=car.z+Math.cos(ga)*R0;cam.position.set(cx,nw?7:6,cz);cam.lookAt(car.x,nw?-1:2.4,car.z);cam.fov=nw?82:50;cam.updateProjectionMatrix();sun(city,car.x,car.z);updCull(city);}
function endPolice(won,why){if(POL.end)return;POL.end=true;POL.won=won;POL.why=why;state='polend';POL.endT=0;engineSnd(false,0);if(NET.online&&!iAmCop())pres({ph:'done',fin:[Math.round(dTime*10)/10,0,won?1:0]});showHud(false,false);$('rank').hidden=true;
  banner(iAmCop()?(won?'MISSÃO CUMPRIDA':'ELES ESCAPARAM'):won?'FUGIU!':'PRESO!',why);sfx(won?'go':'crash');if(!won&&!iAmCop())burst(car.x,3,car.z,0x2a6bff,16);}
function updPolEnd(dt){POL.endT+=dt;updTraffic(dt);updDebris(dt);for(const c of POL.cops){const b=Math.floor(performance.now()/160)%2;c.m.userData.lr.visible=!!b;c.m.userData.lb.visible=!b;}
  const a=POL.endT*0.4,cx=car.x,cz=car.z;cam.position.set(cx+Math.sin(a)*26,12,cz+Math.cos(a)*26);cam.lookAt(cx,2,cz);cam.fov=55;cam.updateProjectionMatrix();sun(city,cx,cz);updCull(city);
  if(POL.endT>3)polResult();}
function polResult(){state='result';const won=POL.won,rows=[];let aw=[],stars;
  if(iAmCop()){const L=others().map(P_).filter(q=>!isCopT(q.t)&&Array.isArray(q.fin)),pz=L.filter(q=>q.fin[2]===0).length;rows.push(['Fugitivos presos ('+pz+')',pz*800],['Fugitivos que escaparam ('+(L.length-pz)+')',-(L.length-pz)*300],['Tempo de serviço ('+fmt(dTime)+')',Math.round(dTime)]);
    stars=pz&&pz===L.length?5:pz?3:1;aw.push(pz?'Xerife das Ilhas MF':'Hoje o crime compensou');}
  else{if(won)rows.push(['Fuga das Ilhas MF',1500],['Nível máximo de procurado ('+POL.lvMax+'★)',POL.lvMax*250]);else rows.push(['Preso! Fiança',0]);
    rows.push(['Tempo de fuga ('+fmt(dTime)+')',won?-Math.round(dTime*2):Math.round(dTime*3)],['Visitas à oficina ('+POL.paints+')',POL.paints*60],['Lataria amassada ('+Math.round(100-integ)+'%)',-Math.round((100-integ)*4)]);
    stars=won?Math.min(5,2+Math.ceil(POL.lvMax/2)):dTime>120?2:1;if(won)aw.push(POL.why);else aw.push(POL.why);if(won&&POL.paints)aw.push('Mestre do disfarce');if(won&&POL.lvMax>=4)aw.push('Nem o helicóptero te segurou');}
  const tot=Math.max(0,rows.reduce((a,r)=>a+r[1],0));
  receipt(rows,tot,stars,aw,iAmCop()?'Relatório da polícia':won?'Fuga bem-sucedida':'Ficha criminal');
  if(NET.online)pres({fin:[Math.round(dTime*10)/10,tot,iAmCop()?2:won?1:0]});else $('again').textContent='Nova fuga';}

/* ======================= GARAGEM ======================= */
const GOPT=[['kind','Veículo',VKN],['body','Lataria',[0xf4efe4,0xff4d5e,0x3a8ed8,0x2a9d8f,0xffb320,0x8338ec,0x23202b,0xff6b9a,0x8ac926]],['acc','Faixas',[0xffb320,0xff4d5e,0x3a8ed8,0x3ee0c0,0x8338ec,0xfff7ea,0x23202b,0xff8a1f]],
  ['rim','Rodas',[0xc9c9d4,0xffb320,0x23202b,0xff4d5e,0x3ee0c0]],['roof','Teto',['Giroflex','Sirene','Alto-falantes','Antena','Caixa gigante']],['spoiler','Extra',['Sem','Com']],['decal','Adesivo',['Liso','Listras','Chamas','Bolinhas']],['horn','Buzina',HORNS]];
let garA=0;
function renderGarage(){const box=$('gopts');box.textContent='';
  for(const[key,lab,opts]of GOPT.filter(o=>!PAINT||!/kind|horn/.test(o[0]))){const r=document.createElement('div');r.className='gopt';const h=document.createElement('b');h.textContent=lab;r.appendChild(h);const w=document.createElement('div');w.className='seg';
    opts.forEach((o,i)=>{const b=document.createElement('button');const val=typeof o==='number'?o:i;b.className=(typeof o==='number'?'sw':'opt')+(SET.van[key]===val?' on':'');
      if(typeof o==='number'){b.style.background='#'+o.toString(16).padStart(6,'0');b.setAttribute('aria-label',lab+' '+(i+1));}else b.textContent=o;
      b.onclick=()=>{SET.van[key]=val;saveSet();if(key==='horn')horn(val);garVan();renderGarage();syncMenu();};w.appendChild(b);});r.appendChild(w);box.appendChild(r);}}
function garVan(){city.remove(van);van=vanModel(SET.van);city.add(van);}
function showGarage(){state='garage';cur=city;garA=0;$('menu').hidden=true;$('garage').hidden=false;garVan();renderGarage();}
function toMenu(){PAUSED=false;$('pause').hidden=true;state='menu';for(const c of POL.cops)c.m.visible=false;if(POL.G)POL.G.visible=false;if(POL.beam)POL.beam.visible=false;PODG.visible=false;van.visible=true;if(RG)RG.visible=false;if(OWG)OWG.visible=false;heliTo(0);cur=city;$('garage').hidden=true;$('result').hidden=true;$('menu').hidden=false;showHud(false,false);$('rank').hidden=true;for(const b of bots)b.m.visible=false;reticle.visible=arc.visible=false;engineSnd(false,0);syncMenu();}
function syncMenu(){{const m=SET.mode,riv=m==='manual'||m==='expressa'||m==='corrida';$('o-bots').hidden=$('o-diff').hidden=!riv;$('o-stars').hidden=m!=='policia';$('o-none').hidden=m!=='livre';$('vehname').textContent=VKN[SET.van.kind];$('go').textContent=m==='corrida'?'Correr':m==='livre'?'Explorar':m==='policia'?'Fugir':'Jogar';}document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===SET.mode));document.querySelectorAll('[data-bots]').forEach(b=>b.classList.toggle('on',+b.dataset.bots===SET.bots));
  document.querySelectorAll('[data-diff]').forEach(b=>b.classList.toggle('on',+b.dataset.diff===SET.diff));document.querySelectorAll('.mdesc').forEach(e=>e.textContent=SET.mode==='policia'?'Fuga da polícia: despiste as viaturas, troque a pintura numa oficina Pinte & Fuja e fuja das ilhas pela ponte do continente ou pelo porto. Online: equipes Vermelha e Dourada fogem, Azul e Verde são a polícia.':SET.mode==='corrida'?'Corrida: um percurso sorteado pelas ruas e pela Rodovia MF, com checkpoints, adversários e pódio na Praça MF.':SET.mode==='livre'?'Mundo aberto: explore as Ilhas MF, descubra os pontos turísticos e entre nas bandeiras roxas para correr.':SET.mode==='expressa'?'Expressa: a van não para. Mire com o mouse e arremesse as caixas nos alvos dos clientes espalhados pela cidade. Na dupla online, o copiloto arremessa.':'Manual: dirija até a casa do cliente e descarregue as caixas a pé, em dupla, até a varanda.');
  document.querySelectorAll('[data-diff]').forEach(b=>b.disabled=SET.bots===0);document.querySelectorAll('[data-stars]').forEach(b=>b.classList.toggle('on',+b.dataset.stars===SET.stars));}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{SET.mode=b.dataset.mode;saveSet();syncMenu();lobbyDirty=true;if(NET.online)pres({md:SET.mode,mdT:Date.now()});});
document.querySelectorAll('[data-bots]').forEach(b=>b.onclick=()=>{SET.bots=+b.dataset.bots;saveSet();syncMenu();});
document.querySelectorAll('[data-stars]').forEach(b=>b.onclick=()=>{SET.stars=+b.dataset.stars;saveSet();syncMenu();});
document.querySelectorAll('[data-diff]').forEach(b=>b.onclick=()=>{SET.diff=+b.dataset.diff;saveSet();syncMenu();});

/* ======================= FLOW ======================= */
let state='menu',cur=city,last=performance.now(),bannerT=0,PAUSED=false;
const MODEN={manual:'Entrega manual',expressa:'Entrega expressa',corrida:'Corrida',livre:'Mundo aberto',policia:'Fuga da polícia'};
function sndLbl(){$('p-snd').textContent='Som: '+(AU.mute?'desligado':'ligado');}
function pauseGame(on){if(on&&(!/drive|carry|podium|polend/.test(state)||!$('result').hidden))return;if(!on&&!PAUSED)return;PAUSED=on;$('pause').hidden=!on;
  if(on){for(const c in keys)keys[c]=false;engineSnd(false,0);$('pinfo').textContent=(MODEN[MODE]||'')+(NET.online?' · online: a partida continua rodando':'');$('p-re').hidden=NET.online;$('p-quit').textContent=NET.online?'Sair da sala':'Sair para o menu';$('p-ctrlbox').hidden=true;sndLbl();$('p-go').focus();}}
$('pbtn').onclick=()=>pauseGame(true);$('p-go').onclick=()=>pauseGame(false);
$('p-re').onclick=()=>{pauseGame(false);if(NET.online)return;if(PAINT)endPaint();if(MODE!==SET.mode&&!(SET.mode==='livre'&&MODE==='corrida'))MODE=SET.mode;startDrive();};
$('p-ctrl').onclick=()=>{const b=$('p-ctrlbox');if(!b.innerHTML)b.innerHTML=document.querySelector('#pane-ctrl .ctrl').innerHTML;b.hidden=!b.hidden;};
$('p-snd').onclick=()=>{toggleMute();sndLbl();};
$('p-quit').onclick=()=>{pauseGame(false);const on=NET.online;toMenu();if(on)leaveRoom();};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('on',x===b));for(const t of['play','online','ctrl'])$('pane-'+t).hidden=t!==b.dataset.tab;});
function fmt(s){return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');}
function pop(t){const d=document.createElement('div');d.textContent=t;$('pops').appendChild(d);setTimeout(()=>d.remove(),1300);}
function banner(t,s){$('banner').textContent='';const a=document.createElement('div');a.textContent=t;$('banner').appendChild(a);if(s){const b=document.createElement('div');b.style.cssText='font:800 20px Rubik,sans-serif;color:#fff7ea';b.textContent=s;$('banner').appendChild(b);}$('banner').style.opacity=1;bannerT=2;}
function showHud(v,gps){['tl','tr','bl','sp','pbtn'].forEach(i=>$(i).hidden=!v);$('sp').classList.toggle('txt',state==='carry');if(!v||!PO())$('wanted').hidden=true;$('gps').hidden=!gps;}
function startDrive(){PAUSED=false;$("pause").hidden=true;city.remove(van);van=vanModel(myCfg());city.add(van);resetDrive();resetExpress();raceT=0;makeBots();$('garage').hidden=true;cdT=3.2;cur=city;state='drive';$('menu').hidden=true;$('result').hidden=true;$('lobby').hidden=true;showHud(true,true);lastIcon='';routeT=0;
  $('phase').textContent=XP()?(NET.online?'Corrida · Expressa':'Entrega Expressa'):NET.online?'Corrida · '+VKN[SET.van.kind]:'Fase 1 · '+VKN[SET.van.kind];$('b1l').textContent='Integridade da carga';$('intb').style.background='#3ee0c0';$('b2l').textContent='Nitro';banner('PREPARA','');raceSetup();}
function startCarry(){engineSnd(false,0);reticle.visible=arc.visible=false;buildYard(ROUND.seed*31+7);cur=yard;state='carry';cTime=0;tt=0;dropsN=0;pac=100;NET.myDr=0;NET.pdr=0;if(NET.online)pres({ph:'carry',dr:0,c:null,h:null,gr:null,bx:null});
  const tc=NET.online?TEAMC[Math.max(0,NET.team)]:null;dressPl(tc?[tc,tc]:[TEAMC[0],TEAMC[1]]);resetCarry();cpos.set(OX,17,-15);showHud(true,false);fxg.clearRect(0,0,fxc.width,fxc.height);
  $('phase').textContent='Fase 2 · Entrega';$('b1l').textContent='Firmeza da caixa grande';$('b2l').textContent='Paciência '+custDa();banner('CHEGAMOS!','descarreguem tudo até a varanda');}
function restartPhase(){if(state==='drive'&&!NET.online){startDrive();}else if(state==='carry'){for(const p of pl)if(isLocal(p)&&!p.fall){if(p.g>=0)tryGrab(p);Object.assign(p,{x:OX+(p.i?1.2:-1.2),z:-0.4,vx:0,vz:0});}}}
function finish(){if(state==='result')return;state='result';showHud(false,false);$('rank').hidden=true;const lost=nLost(),broke=B.some(b=>b.fr&&b.st===LOST);
  const rows=[['Frete da entrega',1500],['Atraso na estrada ('+fmt(dTime)+')',-Math.round(Math.max(0,dTime-ROUND.par)*10)],['Carga sacudida ('+Math.round(100-integ)+'%)',-Math.round((100-integ)*6)],
    ['Demora pra descarregar ('+fmt(cTime)+')',-Math.round(Math.max(0,cTime-ROUND.cpar)*5)],['Caixas derrubadas ('+dropsN+')',-dropsN*80],['Caixas perdidas ('+lost+')',-lost*250],['Gorjeta '+custDa(),Math.round(pac*3)]];
  const pod=podium(raceT);if(pod.row)rows.push(pod.row);
  const tot=Math.max(0,rows.reduce((a,r)=>a+r[1],0)),stars=tot>1500?5:tot>1150?4:tot>800?3:tot>400?2:tot>0?1:0;
  const aw=[];if(integ<50)aw.push('Piloto de Fuga: a carga deu três cambalhotas');if(dropsN>=3)aw.push('Mãos de Manteiga: '+dropsN+' quedas');if(broke)aw.push(ROUND.cust.f?'O vaso era da avó dela':'Era a coleção de copos dele');if(lost-(broke?1:0)>0)aw.push('Correio Fluvial: caixa que foi parar na água');if(!aw.length)aw.push('Entrega perfeita! Cinco estrelas no aplicativo');
  receipt(rows,tot,stars,aw,'Avaliação da cliente',pod.html);}
function newRound(S){MODE=SET.mode;POLST=SET.stars;buildCity(S);startDrive();}
$('go').onclick=()=>{if(NET.online)leaveRoom();newRound(Date.now());};
$('gar').onclick=showGarage;$('gdone').onclick=toMenu;$('grand').onclick=()=>{for(const[key,,opts]of GOPT){if(key==='kind')continue;const i=Math.floor(Math.random()*opts.length);SET.van[key]=typeof opts[i]==='number'?opts[i]:i;}saveSet();garVan();renderGarage();};syncMenu();
$('mk').onclick=()=>{const a='abcdefghjkmnpqrstuvwxyz23456789';let s='sala-';for(let i=0;i<5;i++)s+=a[Math.floor(Math.random()*a.length)];$('code').value=s;joinRoom(s);};
$('join').onclick=()=>joinRoom($('code').value);
$('code').addEventListener('keydown',e=>{if(e.key==='Enter')joinRoom($('code').value);});
$('start').onclick=()=>{if(NET.team<0)return;pres({go:Math.max(maxGo()+1,Date.now()),md:SET.mode,vc:SET.van,st:SET.stars});};
$('leave').onclick=leaveRoom;
$('copy').onclick=()=>{const t=ART+'#'+NET.code,b=$('copy');try{navigator.clipboard.writeText(t).then(()=>{b.textContent='Copiado!';setTimeout(()=>b.textContent='Copiar link',1500);},()=>{b.textContent='Selecione e copie';});}catch(e){b.textContent='Selecione e copie';}};
try{$('nick').value=localStorage.getItem('dep-nick')||'';}catch(e){}
$('mk').disabled=$('join').disabled=true;
(()=>{const r=window.UD_ROOM||null;NET.lobby=r;$('mk').disabled=$('join').disabled=!r;
  netMsg(r?'Crie uma sala ou cole o código que recebeu.':'Online indisponível: não foi possível carregar o servidor de salas.');
  const h=(location.hash||'').slice(1);if(r&&/^sala-[a-z0-9]{3,12}$/.test(h)){$('code').value=h;joinRoom(h);}})();
addEventListener('hashchange',()=>{const h=(location.hash||'').slice(1);if(NET.lobby&&state==='menu'&&/^sala-[a-z0-9]{3,12}$/.test(h)&&h!==NET.code){$('code').value=h;joinRoom(h);}});
let uiT=0;
spawnAir();buildCity(Date.now());resetDrive();
function loop(now){if(PAUSED&&!NET.online){last=now;ren.render(cur,cam);requestAnimationFrame(loop);return;}const dt=Math.min(0.033,(now-last)/1000);last=now;
  if(state==='drive')updDrive(dt);else if(state==='carry')updCarry(dt);else if(state==='podium')updPodium(dt);else if(state==='paint')updPaint(dt);else if(state==='polend')updPolEnd(dt);
  else if(state==='garage'){updTraffic(dt);garA+=dt*0.35;const vx=(DEP.i+1)*P,vz=DEP.j*P;for(const c of traffic)if(Math.abs(c.x-vx)<40&&Math.abs(c.z-vz)<40)c.m.visible=false;van.position.set(vx,0,vz);van.rotation.set(0,0.6,0);const nw=innerWidth<700;
    const R0=nw?13.5:16,cx=vx+Math.sin(garA)*R0,cz=vz+Math.cos(garA)*R0,fx=-Math.sin(garA),fz=-Math.cos(garA),kk=nw?0:4.6;cam.position.set(cx,nw?7:6,cz);cam.lookAt(vx+fz*kk,nw?-4.5:2.4,vz-fx*kk);cam.fov=nw?82:50;cam.updateProjectionMatrix();sun(city,vx,vz);
    for(const w of van.userData.wheels)w.piv.rotation.y=0;van.userData.flames.forEach(f=>f.visible=false);}
  else if(cur===city){updTraffic(dt);const t=now/16000,a=Math.PI+Math.sin(t)*0.9;cam.position.set(PZ.x+Math.sin(a)*150,46+Math.sin(t*1.7)*10,PZ.z+32+Math.cos(a)*150);cam.lookAt(PZ.x,20,PZ.z+32);cam.fov=55;cam.updateProjectionMatrix();sun(city,PZ.x,PZ.z);van.position.set(car.x,0,car.z);updCull(city);}
  if(state==='drive'||state==='garage')updCull(city);
  if(state!=='drive'&&state!=='carry')engineSnd(false,0);
  if(state==='lobby'){const g=maxGo();if(performance.now()-NET.joinedAt<2500)NET.goSeen=Math.max(NET.goSeen,g);else if(g>NET.goSeen){NET.goSeen=g;if(NET.team>=0)startRace();}}
  uiT-=dt;if(uiT<=0){uiT=0.4;if(state==='lobby'){let bt=-1,bm=null;for(const p of everyone()){const q=P_(p);if(typeof q.mdT==='number'&&q.mdT>bt&&MODES.includes(q.md)){bt=q.mdT;bm=q.md;}}if(bm&&bt>0&&bm!==SET.mode){SET.mode=bm;syncMenu();lobbyDirty=true;}}
    if(state==='lobby'&&lobbyDirty){lobbyDirty=false;renderLobby();}if(state==='result'&&NET.online)renderBoard();}
  if(bannerT>0){bannerT-=dt;if(bannerT<=0)$('banner').style.opacity=0;}
  ren.render(cur,cam);requestAnimationFrame(loop);}
requestAnimationFrame(loop);
}
