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
let ui=[],scroll
function glow(x,y,a){
 let z=clamp((t-a+.38)/.75)
 if(z===0||z===1)return
 fade(Math.sin(z*Math.PI),()=>{
 ellipse(x,y,16+z*18,16+z*18,'#ffa05780')
 ellipse(x,y,13,13,orange);ellipse(x,y,8,8,cream)
 })
}
function app(){
const reveal=smooth(5.2,5.85)-smooth(23.25,23.92)
at(767+550*(1-reveal),40,1,()=>{
 c.shadowBlur=32;c.shadowColor='#0b241e88';box(-10,-10,434,660,'#172b27',36);c.shadowBlur=0
 c.save();c.beginPath();c.roundRect(0,0,414,640,26);c.clip()
 box(0,0,414,640,cream)
 function part(n,y,h,top){c.drawImage(ui[n],0,y*2,828,h*2,0,top,414,h)}
 if(t<9.2){
 part(1,0,580,0);part(1,786,60,580)
 glow(128,254,9.08)
 }else if(t<19.75){
 const dy=360*smooth(11.1,12.3)+407*smooth(15.25,16.5)
 c.drawImage(scroll,0,128+Math.round(dy*2),828,1032,0,64,414,516)
 part(2,0,64,0);part(2,786,60,580)
 glow(284,214,12.98);glow(127,434,14.67);glow(230,422,19.57)
 }else{
 let d=22+69*smooth(21.45,22.65)
 part(5,64+d,516,64);part(5,0,64,0);part(5,786,60,580)
 }
 c.restore()
})
}
function caption(small,large,body){
 txt(small,60,514,23,lime,'Arial',700)
 serif(large,57,589,49,cream)
 txt(body,60,639,25,cream,'Arial',500)
}
async function frame(i){
 t=i/24
 const source=await loadImage('film/'+String(i).padStart(4,'0')+'.jpg')
 c.setTransform(scale,0,0,scale,0,0)
 let shift=smooth(4,5.9)-smooth(23.3,24)
 c.drawImage(source,-100*shift,0,1280,720)
 if(t>=4&&t<24){
 let g=c.createLinearGradient(590,0,1180,0);g.addColorStop(0,'#083d3300');g.addColorStop(1,'#06382f')
 box(0,0,1280,720,g)
 }
 box(0,0,1280,720,grad(0,720,'#001a1990','#001a1900','#001a1900','#001a19a6','#001712fa'))
 logo(55,42,.98,cream)
 if(t<4)caption('PUNE TO MUMBAI','Where should I charge?','A stop at Lonavala with EVConnect')
 else if(t<9.2)caption('FIND CHARGERS','Plan the stop before leaving','Check available bays along the route.')
 else if(t<12.3)caption('LONAVALA FOOD PLAZA','Two compatible bays','Check the connector and available times.')
 else if(t<16.25)caption('CHOOSE A SLOT','Reserve 30 minutes','Choose a start time and duration.')
 else if(t<19.75)caption('REVIEW THE COST','₹22 per kWh','The ₹100 refundable test deposit is separate.')
 else if(t<24)caption('MY BOOKINGS','Your bay is reserved','Keep the booking pass ready for check-in.')
 else if(t<27)caption('ON THE ROAD','Next stop, Lonavala','The pass shows which bay to use.')
 else if(t<32)caption('AT THE STATION','Check in at your bay','Scan the QR code on the charger in EVConnect.')
 else if(t<36)caption('START CHARGING','Plug in the car','Charging time depends on the vehicle and charger.')
 else caption('CHARGING','Time for a break','Return to the bay before your slot ends.')
 if(t>=4&&t<24)app()
 fade(smooth(38.6,39.25),()=>{box(0,0,1280,720,pine);at(308,224,3,()=>logo(0,0,1,cream));txt('Try a booking at the EVConnect booth',640,460,42,lime,'Georgia',500,'center');txt('Pilot demonstration   /   Simulated booking   /   Illustrative footage from Pexels',640,636,22,cream,'Arial',500,'center')})
 fade(1-smooth(0,.5)+smooth(41.45,42),()=>box(0,0,1280,720,pine))
}
async function main(){
for(let n=1;n<=5;n++)ui[n]=await loadImage(n===1?'livelist.png':'live'+n+'.png')
scroll=createCanvas(828,3400)
const q=scroll.getContext('2d')
q.drawImage(ui[2],0,0);q.drawImage(ui[3],0,130,828,1400,0,850,828,1400);q.drawImage(ui[4],0,130,828,1400,0,1664,828,1400)
if(preview){
 let sheet=createCanvas(1280,1440),ctx=sheet.getContext('2d')
 for(const [i,sec] of [2,7,10,13,14.67,17.6,20.6,22.65,28,34,37,40].entries()){await frame(Math.round(sec*24));ctx.drawImage(canvas,i%2*640,Math.floor(i/2)*360,640,360)}
 fs.writeFileSync('reel.jpg',sheet.toBuffer('image/jpeg',94));return
}
const ff=cp.spawn('ffmpeg.exe',['-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','pipe:0','-f','s16le','-ar','44100','-ac','1','-i','music.pcm','-c:v','libx264','-threads','5','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','-metadata','title=EVConnect | Book a charging stop','-metadata','comment=EVConnect pilot UI. Stock clips from Pexels 6942642, 4818144, 4818031, 4818164, 4818146.','real.mp4'],{stdio:['pipe','inherit','inherit']})
ff.on('exit',code=>{process.exitCode=code})
for(let i=0;i<1008;i++){await frame(i);if(!ff.stdin.write(canvas.toBuffer('image/jpeg',96)))await new Promise(r=>ff.stdin.once('drain',r));if(i%240===0)console.log(i/24)}
ff.stdin.end()}
main().catch(e=>{console.error(e);process.exitCode=1})
