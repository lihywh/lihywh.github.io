/* Original teaching diagrams. Run with Node 22 and @napi-rs/canvas 0.1.80.
   Pass the site root, a new output directory and optionally slug or slug/lang.
   No browser, credentials, device or network is used. */
const {createCanvas, loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const chapters=require('./copy.cjs');
const [site,out,match='']=process.argv.slice(2);
const apps=JSON.parse(fs.readFileSync(path.join(site,'download/apps.json')));
const stages=['en','zh-Hans','zh-Hant','ja','vi'];
const tr=(...items)=>items[stages.indexOf(lang)]??items[0];
const c=createCanvas(1280,720), g=c.getContext('2d');
let ink,accent,sun,paper,lang,slug,id,logo,name,slides;
const clip=(val)=>Math.max(0,Math.min(1,val)),smooth=x=>clip(x)**2*(3-2*clip(x));
const lerp=(a,b,k)=>a+(b-a)*k;
const TAU=Math.PI*2,white='#FFFFFF',graphite='#22302f',muted='#65736f';
function box(x,y,w,h,r,col,border,weight=2){
 g.beginPath();g.roundRect(x,y,w,h,Math.min(r,w/2,h/2));g.fillStyle=col;g.fill();
 if(border){g.lineWidth=weight;g.strokeStyle=border;g.stroke()}
}
function disc(x,y,r,color,border,k=2){
 g.beginPath();g.arc(x,y,Math.max(r,.01),0,TAU);g.fillStyle=color;g.fill();
 if(border){g.lineWidth=k;g.strokeStyle=border;g.stroke()}
}
function line(x,y,a,b,color,k=3,dash=[]){
 g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.strokeStyle=color;g.lineWidth=k;g.setLineDash(dash);g.stroke();g.setLineDash([]);
}
function poly(pts,fill,stroke,k=2){
 g.beginPath();pts.forEach(([x,y],j)=>j?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
 g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=k;g.stroke()}
}
function arrow(x,y,a,b,col,k=6){
 const theta=Math.atan2(b-y,a-x),r=14;
 line(x,y,a,b,col,k);line(a,b,a-r*Math.cos(theta-.64),b-r*Math.sin(theta-.64),col,k);
 line(a,b,a-r*Math.cos(theta+.64),b-r*Math.sin(theta+.64),col,k);
}
function ff(px,bold=true) {
 const family=tr('Avenir Next','Hiragino Sans GB','Heiti TC','Hiragino Sans','Arial');
 g.font=(bold?'700 ':'500 ')+px+'px "Avenir Next", "'+family+'", "Arial", "Heiti TC"';
}
function txt(str,x,y,size,color,align='center',max=600,bold=true){
 str=String(str);ff(size,bold);
 while(g.measureText(str).width>max && size>18)ff(--size,bold);
 if(g.measureText(str).width>max+1)throw Error('overflow '+id+' '+str);
 g.textBaseline='middle';g.textAlign=align;g.fillStyle=color;g.fillText(str,x,y);
}
function block(str,x,y,w,maxH,size,col,bold){
 const latin=lang==='en'||lang==='vi';
 let rows;
 for(;size>=25;size--){
  ff(size,bold);
  rows=[];let row='';
  for (let word of str.match(latin?/\S+\s*/gu:/[A-Za-z0-9€$/.]+[ ]?|.[、。，？「」！]?/gu)){
   if(row && g.measureText(row+word).width>w){ rows.push(row.trim()); row=''; }
   row+=word;
  }
  if(row)rows.push(row.trim());
  if(rows.length*size*1.41<=maxH)break;
 }
 if(size<25)throw Error('text too long '+id+' '+str);
 rows.forEach((s,i)=>txt(s,x,y+i*size*1.41,size,col,'left',w,bold));
 return rows.length*size*1.41;
}
function tick(x,y,r=30,col=accent){
 disc(x,y,r,col);line(x-.43*r,y,x-.09*r,y+.33*r,white,r*.14);line(x-.09*r,y+.33*r,x+.47*r,y-.34*r,white,r*.14);
}
function halo(x,y,r,t,col=accent){
 disc(x,y,r+5*Math.sin(3*t),'#ffffff05',col,4);
}
function stone(x,y,r,isBlack){
 disc(x+1,y+4,r+1,'#13252436');const gr=g.createRadialGradient(x-r*.33,y-r*.45,1,x,y,r);
 gr.addColorStop(0,isBlack?'#535351':'#ffffff');gr.addColorStop(1,isBlack?'#141716':'#e3e3d8');
 disc(x,y,r,gr,isBlack?'#111714':'#cdcbc3',1.4);
}
function sqgrid(x,y,dx,nx,ny,col){
 for(let j=0;j<nx;j++)line(x+j*dx,y,x+j*dx,y+dx*(ny-1),col,2.5);
 for(let j=0;j<ny;j++)line(x,y+j*dx,x+dx*(nx-1),y+j*dx,col,2.5);
}
function tag(str,x,y,col=ink,w=284){
 box(x-w/2,y-26,w,52,26,col);txt(str,x,y+1,26,white,'center',w-26);
}
// The drawing area is 600 x 600. All labels follow the page locale.
function diagram(s,t,T){
 const move=smooth((t-.8)/2.1),pi=Math.PI;
 if(slug==='picpuzzle'){
  const offset=s===0?0:s===1?move:1, slide=s===2?move:0;
  box(63,63,474,474,30,'#cbc9e5');
  for(let j=0;j<9;j++){
   let v=[1,2,3,4,0,6,7,5,8][j];
   let x=82+148*(j%3), y=82+148*Math.floor(j/3);
   if(v===0)continue;
   if(v===5)y-=148*offset;if(v===8)x-=148*slide;
   const focus=(v===5&&s===1)||(v===8&&s===2);
   box(x,y+4,140,140,18,focus?'#bc8624':ink);
   box(x,y,140,136,18,focus?sun:v===8||v===5?ink:accent);
   txt(v,x+70,y+69,73,focus?ink:white);
  }
  if(s===0)halo(300,300,51,T);
  if(s===1&&move>.94)halo(300,448,49,T);
  if(slide>.98)tick(448,448,36);
 } else if(slug==='amaodash'){
  const p=s===0?0:s===1?move:1;
  txt(tr('Estimated earnings','预估收入','預估收益'),64,93,31,ink,'left',475);
  txt('A',79,188,36,ink);txt('B',79,298,36,ink);
  [8+4*p,10-4*p].forEach((v,j)=>{
   const y=149+j*110;
   box(121,y,380,75,14,'#d0dfe3');box(121,y,380*v/12,75,14,j?ink:accent);
   txt('$'+Math.round(v),145,y+38,36,white,'left');
   if(s>0)line(121+[8,10][j]*380/12,y-10,121+[8,10][j]*380/12,y+84,'#c87637',4,[7,8]);
  });
  line(64,395,535,395,'#b9cdcf',2);
  txt(s===2?'+4  − 4  =  0':s===1?'12 + 6':'8 + 10',66,470,35,ink,'left',245);
  txt('$18',513,464,76,ink,'right',180);
 } else if(slug==='paperplanes'){
  const z=68;box(62,62,476,476,8,white);sqgrid(62,62,z,8,8,'#b8c9da');
  const w=58;
  for(let n=-2;n<=2;n++){
    box(300+n*z-w/2,300-w/2,w,w,11,'#77b6dfbc');
    if(s<2&&n!==0)box(300-w/2,300+n*z-w/2,w,w,11,'#f4c980');
  }
  line(285,285,315,315,ink,8);line(285,315,315,285,ink,8);
  if(s===0)halo(300,300,29,T);
  if(s===1)halo(300,232,28,T,ink);
  if(s===2){disc(300,232,11,ink);line(230,232,269,232,accent,4);tick(199,232,21);}
 } else if(slug==='jungletable'){
  let Y=s===2?215+146*move:215;
  for(let j=0;j<4;j++){
   txt('ABCD'[j],128+j*114,105,30,ink);
   for(let k=0;k<2;k++){
    let x=75+j*114,y=150+k*146,r=j===1||j===2;
    box(x,y,106,130,14,r?'#acdcd9':'#bed3a8');
    if(r)for(let u=0;u<3;u++){g.beginPath();g.moveTo(x+19,y+40+u*24);
     g.bezierCurveTo(x+46,y+16+u*24,x+60,y+62+u*24,x+86,y+38+u*24);g.strokeStyle='#ebfffc';g.lineWidth=4;g.stroke();}
   }
  }
  txt('4',48,215,27,ink);txt('5',48,361,27,ink);
  if(s===0)line(135,215,474,215,ink,5,[8,11]);
  if(s===2&&move>.97)arrow(177,361,461,361,ink,6);
  disc(128,Y,41,ink);txt(tr('T','虎','虎'),128,Y,37,white);
  disc(242,215,30,sun);txt(tr('R','鼠','鼠'),242,215,27,ink);
  if(s===1)halo(242,215,38,T,'#b14b20');
  tag(tr('T · Tiger     R · Rat','虎与鼠','虎與鼠'),300,503,accent);
 } else if(slug==='junqi'){
  const k=s===0?0:s===1?move:1;
  let pX=137+162*k,pY=452-152*k;
  sqgrid(137,148,162,3,3,'#9fab93');
  line(137,452,299,300,ink,4);line(299,300,461,148,accent,4);
  line(109,142,490,142,ink,5);line(109,154,490,154,ink,5);
  for(let x=116;x<491;x+=17)line(x,134,x,162,ink,3);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)disc(137+i*162,148+j*162,13,white,ink,3);
  disc(299,300,72,'#b5d8ba',accent,4);disc(299,300,60,'#cde2c7',white,2);
  if(s===0)halo(299,300,81,T);
  if(s===2){arrow(362,240,430,177,ink);halo(461,148,35,T)}
  box(pX-64,pY-34,128,68,10,ink);txt(tr('Engineer','工兵','工兵'),pX,pY,31,sun,'center',111);
  txt(tr('Railway','铁路','鐵路'),300,86,27,ink);
  txt(tr('Camp','行营','行營'),300,402,28,ink);
 } else if(slug==='tea-banqi'){
  const k=s===2?move:0;
  box(35,207,530,185,23,'#e1bb84',ink,3);
  for(let i=0;i<4;i++)box(46+127*i,222,126,155,1,'#e1bb84','#a06732',2);
  function piece(x,y,v,col){disc(x,y+6,51,'#a16e38');disc(x,y,51,'#fff0c5','#7f572f',3);disc(x,y,41,'#ffe3aa',col,2);txt(v,x,y,34,col,'center',82);}
  piece(363,300,'?',ink);
  if(k<.91)piece(490,300,tr('B','卒','卒'),'#204b43');
  if(s===1)halo(363,300,61,t);
  piece(109+381*k,300-Math.sin(pi*k)*148,tr('C','炮','炮'),'#a32c26');
  if(s===0)halo(490,300,60,t,accent);
  tag(tr('C · Cannon     B · Foe','炮　·　空格　·　暗子　·　卒','炮　·　空格　·　暗子　·　卒'),300,466,ink,435);
 } else if(slug==='gopad'||slug==='gomoku'){
  let go=slug==='gopad',d=go?88:71,n=go?5:7,x=300-d*(n-1)/2;
  box(36,36,528,528,29,'#e5ba7b');sqgrid(x,x,d,n,n,'#7d593b');
  const put=(i,j,b)=>stone(x+i*d,x+j*d,d*.435,b);
  if(go){
   for(let i=0;i<5;i++){txt('BCDEF'[i],x+i*d,78,24,ink);txt(6-i,79,x+i*d,24,ink);}
   put(1,2,true);put(3,2,true);put(2,3,true);
   if(s!==2||move<.95)put(2,2,false);
   if(s===0)halo(300,300,47,t,'#965722');
   else if(s===1)halo(300,212,33,t);
   else{stone(300,212-38*(1-move),38*move,true);if(move>.97)disc(300,212,10,sun);}
  }else{
   for(let j=1;j<5;j++){put(j,j,true);put(j,5,false)}put(0,5,true);
   if(s===0)halo(x+5*d,x+5*d,28,t);
   if(s===1)line(x+d,x+d,x+5*d,x+5*d,'#cc5930',6,[8,10]);
   if(s===2){stone(x+5*d,x+5*d,31*move,true);if(move>.96)line(x+d,x+d,x+5*d,x+5*d,sun,5);}
  }
 }else if(slug==='rideledger'){
  const ready=s>0;const y=302;
  txt(tr('Equipment','器械数据','器材資料'),63,110,33,ink,'left',355);
  txt(ready?'1/1':'0/1',543,104,54,ink,'right');
  box(57,166,486,237,24,white);
  for(let j=0;j<4;j++)line(85,207+j*49,515,207+j*49,'#e3ecee',2);
  let py=319;
  for(let x=0;x<=428;x+=4){
   let newY=319;
   if(s===2)newY-= (52+31*Math.sin((x+T*107)/41)+18*Math.sin((x+T*150)/19))*clip((move*510-x)/60);
   line(x+85,py,x+89,newY,accent,5);py=newY;
  }
  box(59,435,482,103,20,ink);txt('FTMS',93,487,39,white,'left');
  if(ready)tick(475,487,34,'#17826d');else{disc(475,487,30,'#ffffff16',sun,3);line(462,487,488,487,sun,4)}
 }else if(slug==='apkmanager'){
  for(let j=0;j<2;j++){
   const x=42+j*266;
   box(x,88,246,424,25,white,'#bfcde8',2);
   box(x+76,118,94,94,20,j?accent:ink);txt('APK',x+123,166,34,white);
   txt(j?'B':'A',x+123,258,35,ink);
   box(x+15,300,216,70,13,s===1?sun:paper);
   txt('app.demo',x+123,323,24,ink);txt('v1.0',x+123,352,22,ink);
   box(x+15,383,216,72,13,s===2?sun:paper);
   txt(tr('Certificate','签名证书','簽章憑證'),x+123,405,22,ink);
   txt('F8 … A2',x+123,437,24,ink);
  }
  if(s===0){disc(300,254,31,accent);arrow(284,254,316,254,white,4)}
  else tick(300,s===1?335:420,28);
 }else if(slug==='returnpocket'){
  box(116,69,382,478,16,'#39291416');box(104,55,382,478,14,white);
  txt(tr('Receipt','收据','收據'),143,123,35,ink,'left');
  line(142,167,448,167,'#d6baa0',3,[8,7]);
  txt('10 / 06',145,223,33,ink,'left');txt('€89.90',445,223,34,ink,'right');
  box(130,276,328,112,17,s>0?sun:paper);
  txt(tr('Return by','退货期限','退貨期限'),156,306,24,ink,'left',246);
  txt('10 / 25',156,352,42,ink,'left');
  if(s===2){tick(180,455,31,'#25725c');txt('€89.90',436,456,39,ink,'right');}
  else {line(149,448,387,448,'#d6baa0',4);line(149,468,316,468,'#d6baa0',4)}
 }else if(slug==='paperfold-studio'){
  let k=s===0?0:s===1?move:1;
  if(s===2){box(94,161,418,362,7,white,'#baaa91',3);
   for(let y=418;y<490;y+=26)line(133,y,452,y,'#dbd2c9',4)}
  poly([[95,161],[507,161],[95,502]],'#b6796e',ink);
  poly([[95,161],[284,160],[450-260*k,347-125*k]],'#f7ca72',ink);
  poly([[95,209],[430,209],[95,497]],'#a75a5d',ink);
  line(98,208,428,208,ink,5);
  if(s===0){halo(320,207,66,t);arrow(456,98,356,166,ink)}
  if(s===1)arrow(438,413,238,259,sun);
  if(s===2)tick(450,460,41,accent);
 }
}
function render(T){
 const s=Math.min(2,Math.floor(T/6)), t=T-6*s;
 g.save();g.lineJoin='round';g.lineCap='round';g.fillStyle='#fffdf7';g.fillRect(0,0,1280,720);
 box(623,32,625,656,46,paper);
 g.save();g.translate(636,60);diagram(s,t,T);g.restore();
 g.save();g.beginPath();g.roundRect(61,63,77,77,19);g.clip();g.drawImage(logo,61,63,77,77);g.restore();
 txt(name,159,101,35,ink,'left',415);
 const stage=tr('Illustrated guide','图解练习','圖解練習','図解レッスン','Hướng dẫn');
 txt(stage,63,208,26,accent,'left',387);
 txt('0'+(s+1)+' / 03',558,208,24,accent,'right');
 for(let j=0;j<3;j++)box(63+j*169,237,155,7,3,j<=s?accent:'#e2e3dc');
 g.save();g.translate(0,8*(1-smooth(t/.45)));
 let h=block(slides[s].head,61,307,512,141,50,ink,true);
 block(slides[s].line,63,333+h,510,Math.min(213,272-h),33,ink,false);
 g.restore();
 line(63,620,553,620,'#d5ddd6',2);
 txt('amao',63,658,25,accent,'left');txt(tr('Practice example','教学示意','教學示意','練習問題','Ví dụ minh họa'),552,658,23,muted,'right');
 g.restore();
}
function sound(file,index){
 const hz=48000,n=hz*18,w=Buffer.alloc(44+n*2);
 w.write('RIFF');w.writeUInt32LE(36+n*2,4);w.write('WAVEfmt ',8);w.writeUInt32LE(16,16);w.writeUInt16LE(1,20);w.writeUInt16LE(1,22);w.writeUInt32LE(hz,24);w.writeUInt32LE(hz*2,28);w.writeUInt16LE(2,32);w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(n*2,40);
 const a=new Float32Array(n);
 const root=196*Math.pow(2,(index%5)/12);
 for(let bar=0;bar<6;bar++){
  const chord=[0,-5,-3,-5,2,0][bar];
  for(let [delay,key,vol,decay] of [[0,-12,.13,1.14],[0,0,.065,.68],[.75,7,.049,.50],[1.125,12,.038,.49],[1.875,bar%2===0?9:4,.044,.63],[2.25,7,.049,.5]]){
   let start=(bar*3+delay)*hz,f=root*2**((key+chord)/12);
   for(let i=0;i<3*hz&&i+start<n;i++){
    let t=i/hz,y=TAU*f*t;
    a[start+i]+=vol*(Math.sin(y)+.14*Math.sin(2*y)+.036*Math.sin(3*y))*Math.min(t/.028,1)*Math.exp(-t/decay)*clip((3-t)/.18);
   }
  }
 }
 for(let i=0;i<n;i++)w.writeInt16LE(Math.round(80000*a[i]*clip((n-i)/(hz*.94))),44+i*2);
 fs.writeFileSync(file,w);
}
async function make(task,idx){
 const {key,locale,group}=task;lang=locale;slug=key;id=key+'-'+lang.toLowerCase();slides=group.rows[lang];
 const item=apps.find(a=>a.page.split('/').at(-2)===key);
 name=tr(item.en,item.hans,item.hant,'GoPad','Cờ Caro');
 logo=await loadImage(path.join(site,item.page,'icon.png'));
 [ink,accent,sun,paper]=group.palette.map(v=>'#'+v);
 const dest=path.join(out,id);
 for(let s=0;s<3;s++){render(s*6+3.9); fs.writeFileSync(dest+'-'+s+'.jpg',c.toBuffer('image/jpeg',89));}
 if(process.env.STILLS)return;
 if(fs.existsSync(dest+'.mp4'))throw Error('use new directory');
 sound(dest+'.wav',idx);
 const vtt=['WEBVTT',''];
 const ts=i=>'00:00:'+String(i).padStart(2,'0')+'.000';
 slides.forEach((v,i)=>vtt.push(ts(i*6)+' --> '+ts(i*6+6),v.head,v.line,''));
 fs.writeFileSync(dest+'.vtt',vtt.join('\n'));
 const proc=spawn('ffmpeg',['-v','error','-nostdin','-f','rawvideo','-pix_fmt','rgba','-s','1280x720','-r','24','-i','-','-i',dest+'.wav','-c:v','libx264','-threads','3','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-vf','scale=out_color_matrix=bt709:out_range=tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-c:a','aac','-b:a','112k','-movflags','+faststart',dest+'.mp4'],{stdio:['pipe','ignore','inherit']});
 const done=once(proc,'close');
 for(let i=0;i<432;i++){render(i/24);if(!proc.stdin.write(Buffer.from(c.data())))await once(proc.stdin,'drain');}
 proc.stdin.end();const [rc]=await done;if(rc!==0)throw Error('encode failure '+id);
 fs.unlinkSync(dest+'.wav');console.log(id,'done',fs.statSync(dest+'.mp4').size);
}
(async()=>{
 if(path.resolve(out)!==fs.realpathSync(out))throw Error('Use an existing local output directory without symlinks');
 const all=Object.entries(chapters).flatMap(([key,group])=>Object.keys(group.rows).map(locale=>({key,locale,group})));
 for(let task of all.filter(t=>!match||t.key===match||t.key+'/'+t.locale===match))await make(task,Object.keys(chapters).indexOf(task.key));
})().catch(e=>{console.error(e);process.exit(1)});
