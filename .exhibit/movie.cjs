const {createCanvas,Path2D,loadImage}=require(process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas')
const fs=require('fs'),cp=require('child_process')
const preview=process.argv.includes('--preview'),scale=preview?.6:1.5,FPS=24,D=42
const canvas=createCanvas(1280*scale,720*scale),c=canvas.getContext('2d')
const pine='#103e36',ink='#102f2f',cream='#fffcf4',lime='#c8f688',orange='#b54521',skin='#ba673e',light='#df9060'
let t,map,qr,passQR
function box(x,y,w,h,f,r=0){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=f;c.fill()}
function ellipse(x,y,w,h,f){c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=f;c.fill()}
function path(d,f,stroke,lw=1){const p=new Path2D(d);if(f){c.fillStyle=f;c.fill(p)}if(stroke){c.lineWidth=lw;c.strokeStyle=stroke;c.stroke(p)}}
function line(x,y,X,Y,s,w){path('M'+x+' '+y+' L'+X+' '+Y,null,s,w)}
function txt(str,x,y,size,color=ink,font='Arial',weight=500,align='left'){c.fillStyle=color;c.font=weight+' '+size+'px '+font;c.textAlign=align;c.fillText(str,x,y)}
function serif(str,x,y,z,f=ink){txt(str,x,y,z,f,'Georgia')}
function grad(y,h,...colors){let a=c.createLinearGradient(0,y,0,h);colors.forEach((v,i)=>a.addColorStop(i/(colors.length-1),v));return a}
function at(x,y,k,fn){c.save();c.translate(x,y);c.scale(k,k);fn();c.restore()}
function clamp(x){return Math.max(0,Math.min(x,1))}
function smooth(a,b){let v=clamp((t-a)/(b-a));return v*v*(3-2*v)}
function fade(v,fn){c.save();c.globalAlpha*=clamp(v);fn();c.restore()}
function bolt(x,y,k,f){at(x,y,k,()=>path('M 5 -15 L -11 3 L -1 3 L -5 15 L 12 -4 L 2 -4 Z',f))}
function logo(x,y,k=1,f=ink){at(x,y,k,()=>{box(0,0,45,45,orange,14);bolt(22,23,.92,cream);txt('EVConnect',57,33,31,f,'Arial',700)})}
function ridge(y,h,phase,f){c.beginPath();c.moveTo(-5,730);for(let x=-5;x<1300;x+=4){let a=x+phase;c.lineTo(x,y+h*(.51*Math.cos(a/143)+.27*Math.sin(a/74)+.13*Math.sin(a/33)+.055*Math.cos(a/8)+.024*Math.cos(a*1.3)))}c.lineTo(1300,730);c.fillStyle=f;c.fill()}
function tree(x,y,k){at(x,y,k,()=>{path('M-6 0 L-2 -116 L4 -118 L8 0Z','#28594a');line(0,-44,-29,-92,'#28594a',5);ellipse(-21,-103,30,48,'#317456');ellipse(9,-128,35,63,'#438459');ellipse(20,-103,32,40,'#216349');ellipse(-7,-148,19,28,'#649952')})}
function scenery(d){
box(0,0,1280,720,grad(0,447,'#abdedc','#fff0cc','#ffd99c'))
ellipse(1014,153,106,106,'#fff1c566');ellipse(1014,153,78,78,'#fff6cf')
for(let i=0;i<6;i++){let x=((i*302+210-d*.045+2000)%1780)-180,y=76+i%3*58;ellipse(x,y,82,6,'#fffae4ae');ellipse(x-15,y-5,50,8,'#fff8e5a0')}
ridge(304,133,d*.05+244,'#88b9a7');ridge(354,104,d*.1+780,'#5a9b82');ridge(400,83,d*.19,'#387863')
for(let i=0;i<4;i++){let x=(i*430+212-d*.23+5000)%1720-130;tree(x,492,.72+i%2*.37)}
ridge(479,31,d*.35+50,'#6da54c')
box(0,495,1280,57,'#aac667')
for(let i=0;i<13;i++){let x=(i*122+3200-d*.74)%1586-150;ellipse(x,498,65,17+(i%4)*5,'#397744')}
box(0,524,1280,196,grad(524,720,'#667571','#394c4b','#233d3b'))
box(0,540,1280,4,'#efe9c9')
for(let i=0;i<8;i++)box((i*240+9600-d)%1920-180,668,123,8,'#eee9cd')
box(0,708,1280,12,'#94a256')
}
function wheel(x,a){at(x,0,1,()=>{ellipse(0,0,54,54,'#101d25');ellipse(0,0,44,44,'#304147');ellipse(0,0,37,37,'#101e24');c.rotate(a);for(let i=0;i<6;i++){c.rotate(Math.PI/3);path('M -4 0 L -12 -28 L 1 -36 L 6 -5Z','#c5d6ce')}ellipse(0,0,11,11,'#556968');ellipse(0,0,6,6,cream)})}
function person(){path('M255 -112 Q252 -157 273 -157 L291 -154 L326 -117Z','#d37735');line(281,-131,325,-113,skin,10);box(269,-182,25,29,light,9);ellipse(291,-168,6,4,light);path('M270 -159 Q252 -166 261 -181 Q269 -195 292 -184 L296 -178 L279 -175Z',ink);line(282,-170,295,-170,ink,3)}
function car(x,y,k,dist,driver=true){at(x,y,k,()=>{
ellipse(290,46,295,17,'#0b262999')
path('M9 -36 L22 -115 Q28 -134 59 -139 L129 -193 Q149 -206 198 -205 L297 -205 Q331 -205 368 -177 L444 -124 L539 -105 Q574 -97 580 -69 L585 -26 Q577 -8 546 -6 L44 -4 Q10 -6 9 -36Z',grad(-207,0,'#ffffff','#f8f6e1','#d4e2dc','#95ada8'))
path('M37 -132 L133 -192 Q149 -199 185 -198 L296 -198 Q333 -196 362 -173 L429 -124 L177 -121Z','#142f38')
path('M82 -137 L148 -186 L214 -190 L214 -133Z M230 -190 L295 -190 Q328 -188 350 -170 L400 -133 L230 -133Z',grad(-191,-126,'#417281','#8aacac'))
if(driver)person()
path('M229 -132 L404 -132 L426 -121 L225 -120Z',ink)
path('M56 -125 L203 -117 L436 -118 L554 -94 L430 -103 L194 -104Z','#ffffff')
path('M18 -38 L563 -38 L580 -21 L545 -1 L30 -1Z','#253b3b')
path('M222 -116 L223 -45 M407 -116 Q419 -80 409 -44 M94 -119 L129 -52',null,'#8c9e94',2)
box(160,-104,31,5,ink,2);box(246,-104,31,5,ink,2)
path('M18 -110 L98 -99 L83 -82 L17 -87Z','#9c3422');box(18,-103,54,6,'#ff6340',3)
path('M496 -103 L560 -93 L573 -74 L523 -80Z',ink);line(523,-89,562,-84,'#fff9ce',6)
box(375,-139,37,19,pine,8);box(26,-74,38,28,'#8eaaa3',7)
at(320,-98,.57,()=>{box(-22,-22,44,44,pine,12);bolt(0,0,1,lime)})
for(let u of [119,477]){ellipse(u,-5,61,60,'#172e30');wheel(u,dist/54)}
})}
function station(){
box(113,490,1089,39,'#d1d7be',6)
for(let x of [194,1127]){box(x,250,30,244,'#41645e');box(x,250,9,244,'#8db0a3')}
path('M82 240 L228 180 L1167 180 L1240 240Z','#274e52')
for(let i=0;i<10;i++)line(112+i*121,235,245+i*101,182,'#789b94',3)
box(76,231,1171,58,pine,10);box(80,280,1163,8,lime)
txt('Lonavala food plaza',125,267,26,cream,'Arial',700);txt('Bay L1',1060,267,25,lime,'Arial',700)
box(288,305,126,218,'#123a35',18);box(296,305,112,206,cream,18);box(310,325,84,86,pine,12)
bolt(352,357,1.35,lime);txt('CCS2',352,396,17,cream,'Arial',700,'center')
box(315,422,75,8,lime,4);box(311,519,89,10,'#263a34')
path('M300 387 C243 381 255 485 286 463 L300 419',null,ink,10)
}
function button(str){box(26,485,298,61,orange,31);txt(str,175,523,23,cream,'Arial',700,'center')}
function phone(){
let booking=t>=12.1,pass=t>=16.35,scan=t>=27
box(-16,-20,382,637,'#092826',52);box(-8,-12,366,621,'#263d39',48);box(0,0,350,590,cream,43);box(130,9,90,17,ink,10)
logo(24,42,.72)
if(!booking){
serif('Find chargers',23,137,40)
box(23,158,304,43,'#e5eee2',13);txt('Pune – Mumbai   ·   CCS2',39,186,20,pine,'Arial',600)
c.save();c.beginPath();c.roundRect(23,215,304,148,14);c.clip();c.drawImage(map,501,288,795,443,23,215,304,168);c.restore()
txt('© OpenStreetMap contributors',30,379,12)
txt('Lonavala food plaza',24,418,26,ink,'Arial',700)
txt('2 available   ·   60 kW DC',25,453,20,'#126342')
button('Check slots')
}else if(!pass){
serif('Reserve a bay',24,137,38)
txt('Lonavala food plaza',26,179,23,ink,'Arial',700)
txt('CCS2    /    60 kW DC',26,212,19)
txt('Start time',26,262,20,ink,'Arial',700)
for(let i=0;i<3;i++){let active=i===1&&t>13.6;box(24+i*103,280,95,48,active?pine:'#e9ede1',12);txt(['2:45','3:00','3:15'][i]+' pm',71+i*103,311,19,active?cream:ink,'Arial',600,'center')}
box(24,351,302,110,'#e6efdc',16)
txt('Duration',41,386,20);txt('30 min',305,386,21,ink,'Arial',700,'right')
txt('Test deposit',41,432,20);txt('₹100',305,432,21,ink,'Arial',700,'right')
button('Confirm booking')
}else if(scan&&t<28.6){
serif('Scan bay code',24,137,38)
box(26,173,298,300,pine,22)
c.drawImage(qr,69,216,212,212)
const beam=220+203*clamp((t-27.19)/1.32)
line(48,beam,302,beam,lime,5)
txt('Checking bay L1…',175,521,22,pine,'Arial',600,'center')
}else{
ellipse(175,137,45,45,pine);path('M155 137 L169 151 L197 122',null,lime,8)
serif(scan?'Checked in':'Bay reserved',175-(scan?97:112),232,38)
txt('Lonavala food plaza',175,281,25,ink,'Arial',700,'center')
txt('L1    ·    3:00 – 3:30 pm',175,318,21,pine,'Arial',500,'center')
if(!scan){c.drawImage(passQR,104,340,142,142);txt('Booking pass',175,526,21,ink,'Arial',600,'center')}
else {box(23,365,304,124,'#e2f4cf',19);txt('Bay L1',175,417,32,ink,'Arial',700,'center');txt('Ready to charge',175,459,21,pine,'Arial',500,'center')}
}
box(111,568,128,6,ink,3)
}
function tap(a,x,y){
const v=clamp(1-Math.abs(t-a)/.55)
if(v<=0)return
const m=v*v*(3-2*v)
const X=560+(x-560)*m,Y=y+92*(1-m)
if(t>=a)fade(1-(t-a)*3,()=>{ellipse(x,y,28+(t-a)*70,28+(t-a)*70,'#ffc76291')})
at(X,Y,1,()=>{c.rotate(-.86);box(-22,-20,46,196,skin,22);box(-19,-20,38,181,light,19);box(-12,-13,25,29,'#f2b68d',10);box(-51,108,156,208,light,55);for(let j=0;j<3;j++)box(19+j*25,89+j*13,34,91,skin,17);box(-64,246,194,186,'#d78335',31)})
}
function copy(kicker,a,b,detail,second,progress=1){
at(64,14*(1-progress),1,()=>{txt(kicker,0,206,25,lime,'Arial',700);serif(a,0,303,68,cream);serif(b,0,381,68,cream);txt(detail,2,469,30,cream);txt(second,2,514,30,cream)})}
function phoneScene(){
box(0,0,1280,720,grad(0,720,'#0e4639','#082f2c'));logo(64,50,1,cream)
if(t<12.1)copy('FIND CHARGERS','Which bay fits','my car?','Filter by connector and check','availability along the route.')
else if(t<16.35)copy('BOOK A SLOT','A stop at','Lonavala','Choose a 30-minute slot and','confirm the test deposit.')
else if(t<27)copy('MY BOOKINGS','Bay L1 is','reserved','Your booking pass shows the','station, bay and start time.')
else copy('AT THE STATION','Check in at','your bay','Scan the QR code on charger L1','to match it to your reservation.')
at(790,67+Math.sin(t*2)*2,1,()=>{
path('M-41 760 L-37 524 Q-87 460 -67 343 Q-62 294 -7 290 L370 324 L380 522 Q350 614 264 699Z',skin)
for(let i=0;i<4;i++)box(301,212+i*57,95-i*3,53,light,24)
phone()
path('M-28 540 Q-87 506 -68 352 L-26 272 Q-12 245 8 266 Q30 288 14 330 L-5 402 Q31 492 -28 540Z',light)
tap(11.9,209,519);tap(13.6,175,303);tap(16.15,201,518)
})
}
function title(a,b){box(0,0,1280,182,grad(0,182,'#fff9e9f5','#fff9e900'));logo(53,38,.86);serif(a,50,149,58);if(b)txt(b,745,145,28,pine,'Arial',600)}
function scene(){
if(t<7.7){
const v=clamp(t/5.9),u=1-(1-v)**2,d=640*u
scenery(d);car(-560+944*u,546,1.04,(944*u+d)/1.04)
title('Pune to Mumbai','A charging stop along the way')
fade(smooth(2.4,3.1),()=>{box(51,272,293,82,pine,20);box(74,295,67,36,cream,7);box(141,304,6,17,cream,2);box(78,299,59,28,ink,4);box(81,302,13,22,'#ff9650',3);txt('24% left',163,325,32,cream,'Arial',700)})
}else if(t<20.4 || t>=27 && t<30.6)phoneScene()
else if(t<27){
const u=clamp((t-20.4)/5.4),v=1-(1-u)**2
scenery(1750+v*530);at(1280*(1-v),0,1,station);car(-550+1025*v,544,1.04,v*1555/1.04)
title('Arriving at Lonavala','2:55 pm   /   Bay L1')
}else if(t<37.8){
scenery(2280);station();car(475,544,1.04,1555/1.04,false)
let u=smooth(30.85,32.55),a=409+u*104,b=388+u*95+25*Math.sin(u*Math.PI)
path('M382 442 C367 605 461 603 '+a+' '+b,null,ink,12)
at(a,b,1,()=>{box(-14,-13,33,28,'#142d2f',7);box(-27,-19,36,37,'#f2f5ec',9);box(-27,-14,8,27,'#537667',3);if(u===1)ellipse(-10,0,6,6,'#76e472')})
const lift=1-smooth(32.45,33.1)
if(lift>0)at(a-16-(1-lift)*150,b+6+(1-lift)*324,1,()=>{
path('M-24 30 L-113 263 L-30 296 L23 48Z',light)
path('M-62 104 L7 124 L-30 320 L-169 292Z','#d78037')
box(-31,-7,54,64,light,18)
for(let i=0;i<4;i++)box(-30+i*13,-21+i*2,12,41,skin,6)
box(-29,-26,15,44,light,7)
})
if(t<32.6)title('Plug in at bay L1','CCS2   /   60 kW DC')
else {
const v=smooth(32.7,36.35)
box(0,0,1280,164,pine);bolt(86,79,2.15,lime);txt(v===1?'Charging complete':'Charging in progress',150,75,43,cream,'Georgia');txt('Session shown at increased speed',151,121,23,'#c5e4d4');box(738,54,305,56,cream,10);box(1042,69,11,25,cream,3);box(744,60,293,44,ink,6);box(748,64,285*(.24+.46*v),36,lime,4);txt(Math.round(24+46*v)+'%',1083,102,55,lime,'Arial',700)
}}
else{
scenery(2280);station();let u=clamp((t-37.8)/3.7)**2
car(475+1150*u,544,1.04,(1555+1150*u)/1.04)
fade(smooth(38.4,39.7),()=>{box(0,0,1280,720,pine);at(309,231,3.02,()=>logo(0,0,1,cream));txt('Find a charger. Book a bay. Get back on the road.',640,457,39,lime,'Georgia',500,'center');txt('Pune–Mumbai pilot   /   Simulated booking and charging',640,636,23,cream,'Arial',500,'center')})
}
for(let cut of [7.7,20.4,27,30.6,37.8]){let v=(t-cut+.34)/.68;if(v>0&&v<1){let x=-1450+2900*v;path('M'+x+' 0 l1320 0 l130 720 l-1320 0Z',pine);path('M'+(x+1320)+' 0 l55 0 l130 720 l-55 0Z',lime)}}
fade(Math.max(1-t*2,(t-41.5)*2),()=>box(0,0,1280,720,pine))
}
function frame(sec){t=sec;c.setTransform(scale,0,0,scale,0,0);c.lineCap='round';c.lineJoin='round';scene()}
function music(){
const rate=44100,out=Buffer.alloc(rate*D*2),acc=new Float32Array(rate*D)
function note(time,f,dur,g,kind=0){
for(let n=0;n<rate*dur&&n+Math.floor(time*rate)<acc.length;n++){
const a=n/rate,phase=2*Math.PI*f*a
let wave=kind===2?Math.sin(phase+19*(1-Math.exp(-36*a))):kind===3?(Math.random()-.5):Math.sin(phase)+.18*Math.sin(phase*2.005)+.07*Math.sin(phase*3)
acc[Math.floor(time*rate)+n]+=g*wave*Math.min(1,a*150)*Math.exp(-(kind===1?1.9:4)*a/dur)*Math.min(1,(dur-a)*25)
}}
const hz=n=>440*2**((n-69)/12)
for(let m=0;m<17;m++){
let at=m*2.5,ch=[[50,57,61,66,69],[45,52,59,61,64],[47,54,57,62,66],[43,50,57,59,62]][m%4]
note(at,hz(ch[0]-12),2.3,.115,1)
for(let j=1;j<5;j++)note(at+j*.022,hz(ch[j]),2.42,.031,1)
for(let j=0;j<8;j++){
 if(j%2===0&&m>0)note(at+j*.3125,53,.34,j%4===0?.16:.085,2)
 if(j%2===1&&m>1)note(at+j*.3125,0,.07,.035,3)
 if([0,2,3,5,6].includes(j))note(at+j*.3125,hz(ch[[1,2,3,4,1,3,2,3][j]]+12),.73,.052)
}}
for(let a of [11.9,13.6,16.15,28.6,32.6,36.35]){
note(a,880,.26,.085);if(a!==11.9&&a!==13.6)note(a+.14,1318.51,.55,.07)}
for(let i=0;i<acc.length;i++)out.writeInt16LE(Math.round(31000*Math.tanh(acc[i])*Math.min(1,i/rate*2,(acc.length-i)/rate)),i*2)
fs.writeFileSync('music.pcm',out)}
async function main(){
map=await loadImage('../frontend/screenshots/review-trip1366.png')
const React=require('../frontend/node_modules/react'),{renderToStaticMarkup}=require('../frontend/node_modules/react-dom/server'),{QRCodeSVG}=require('../frontend/node_modules/qrcode.react')
qr=await loadImage(Buffer.from(renderToStaticMarkup(React.createElement(QRCodeSVG,{value:'EVConnect demo - Lonavala L1',size:260}))))
passQR=await loadImage(Buffer.from(renderToStaticMarkup(React.createElement(QRCodeSVG,{value:'EVConnect sample booking pass L1 15:00',size:260}))))
if(preview){
let sheet=createCanvas(1152,648),ctx=sheet.getContext('2d')
for(const [i,sec] of [5.6,10,13.6,17,25.9,27.8,31.8,35,40].entries()){frame(sec);ctx.drawImage(canvas,i%3*384,Math.floor(i/3)*216,384,216)}
fs.writeFileSync('moviecheck.png',sheet.toBuffer('image/png'));return}
music()
const ff=cp.spawn('ffmpeg.exe',['-loglevel','error','-y','-f','image2pipe','-framerate',String(FPS),'-vcodec','mjpeg','-i','pipe:0','-f','s16le','-ar','44100','-ac','1','-i','music.pcm','-c:v','libx264','-threads','4','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','../Exhibition/EVConnect-Demo.mp4'],{stdio:['pipe','inherit','inherit']})
ff.on('exit',code=>{process.exitCode=code})
for(let i=0;i<D*FPS;i++){frame(i/FPS);if(!ff.stdin.write(canvas.toBuffer('image/jpeg',96)))await new Promise(r=>ff.stdin.once('drain',r));if(i%240===0)console.log(i/FPS)}
ff.stdin.end()}
main().catch(e=>{console.error(e);process.exitCode=1})
