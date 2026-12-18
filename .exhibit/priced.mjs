import fs from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),sharp=require('../frontend/node_modules/sharp')
const rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies',sk='C:/Users/shikh/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations'
const {Presentation,PresentationFile}=await import('file:///'+rt+'/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs')
const deck=Presentation.create({slideSize:{width:1280,height:720}})
const pine='#073F33',paper='#F7FAF1',lime='#C4F68A',mint='#DBF2D8'
let s,dark
function start(bg=pine){s=deck.slides.add();s.background.fill=bg;dark=bg===pine}
function text(t,x,y,w,h,size,opts={}){
 const box=s.shapes.add({name:t.slice(0,42),geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}})
 box.text=t;box.text.style={fontSize:size,typeface:opts.serif?'Georgia':'Arial',bold:!!opts.bold,color:opts.color||(dark?paper:pine),verticalAlignment:'middle',alignment:'left',autoFit:'none',insets:{top:0,bottom:0,left:0,right:0}}
}
function label(t){text(t,64,44,1152,35,21,{color:dark?lime:'#137457',bold:true})}
function footer(){text('EVConnect pilot   /   Simulated charging and booking data',64,650,1110,32,18,{color:dark?'#C2DFD1':'#366757'})}
async function pic(file,x,y,w,h,crop,fit='contain'){
 let src=sharp(file);if(crop){let [left,top,width,height]=crop;src=src.extract({left,top,width,height})}
 let blob=await src.resize(Math.round(w*1.45),Math.round(h*1.45),{fit,background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer()
 s.images.add({blob,contentType:'image/png',position:{left:x,top:y,width:w,height:h},fit:'contain',alt:file.split('/').pop().split('.')[0]})
}
const shot='../frontend/screenshots/'
start()
await pic('../frontend/public/ghats-charging.webp',0,0,1280,470,[0,185,1672,614],'cover')
text('EVConnect',60,495,590,130,98,{serif:true})
text('EV charging in Pune and along the Mumbai–Pune corridor',677,495,540,151,38,{color:lime})
start(paper);label('EVConnect   /   Drivers')
text('Which charger\nfits my EV?',64,142,550,170,68,{serif:true})
text('Choose a scooter or car and select its model. EVConnect uses the vehicle details to find compatible chargers.',64,343,475,245,32)
await pic(shot+'scooter-station1366.png',598,112,625,497,[67,253,564,350])
footer()
start()
await pic('../frontend/public/charging-port.webp',637,0,643,720,null,'cover')
text('EVConnect   /   Drivers',64,50,520,38,21,{color:lime,bold:true})
text('Reserve a\ncharging bay',64,143,548,180,70,{serif:true})
text('Check the price and charging time before you book. If the station is full, EVConnect suggests an alternative.',64,352,515,207,31)
text('Scan the bay’s QR code to check in.',64,590,530,80,28,{color:lime})
start(mint);label('EVConnect   /   Trip planner')
text('Will I need a charging stop?',64,98,1160,96,65,{serif:true})
text('Enter your route, battery level and the charge you want left on arrival.',64,248,400,185,31)
text('The trip planner checks your range and suggests a stop when you need one.',64,452,405,166,29)
await pic(shot+'review-trip1366.png',501,218,724,395,[501,288,795,443])
footer()
start(paper);label('EVConnect   /   Station operators')
text('Which bays are free right now?',64,96,1170,100,62,{serif:true})
text('The station board shows bookings and active sessions together. After charging ends, the operator confirms the vehicle has left before releasing the bay.',64,203,1140,122,30)
await pic('Operator.png',63,340,1154,284,[99,548,1284,575])
footer()
start();label('EVConnect   /   Walk-in example')
text('Can a walk-in charge before 3:30 pm?',64,100,1160,92,59,{serif:true})
text('A driver needs 22 minutes to charge. The station keeps five minutes free before each booking.',64,217,1110,98,32)
for(const [x,t,b,c] of [[64,'3:03 pm','Walk-in starts',paper],[469,'3:25 pm','Charging ends',lime],[873,'3:30 pm','Next booking',paper]]){
text(t,x,340,353,96,68,{serif:true,color:c});text(b,x,450,355,51,29,{bold:true})}
text('A 3:04 pm start would leave only four minutes, so the driver stays in the queue.',64,537,1137,99,31,{color:lime})
footer()
start(paper);label('EVConnect   /   Station operators')
text('When will the station be busiest?',64,94,1170,99,61,{serif:true})
text('EVConnect uses recent weekdays or weekends to estimate tomorrow’s peak hour. Operators can compare it with daily revenue and completed sessions.',64,203,1150,119,30)
await pic('trends.png',64,344,1152,272,[24,121,1800,353])
footer()
start(mint);label('EVConnect   /   Lonavala station')
text('Where did drivers miss out?',64,98,1168,96,65,{serif:true})
text('28 requests',64,250,550,101,73,{serif:true})
text('Over seven days, drivers made 28 requests when all compatible CCS2 bays were busy.',64,360,490,177,31)
text('Seven of those requests were for the 6–7 pm peak.',64,528,505,104,26)
await pic('Operator.png',616,202,599,428,[99,2145,923,669])
footer()
start(paper);label('EVConnect   /   Network planners')
text('Where could more chargers help?',64,94,1170,100,60,{serif:true})
text('Planners compare sites using unmet requests, charger use and walk-in waits.',64,232,443,179,32)
text('The score also considers nearby fast chargers, road access, traffic and regional EV registration forecasts.',64,425,445,193,28)
await pic(shot+'Planner1366.png',550,216,672,390,[69,488,831,362])
text('Map © OpenStreetMap contributors',772,562,442,35,18)
footer()
function canvas(bg, heading, rows){
  start(bg)
  label(rows.length===5?'EVConnect   /   Business Model Canvas   /   Illustrative pricing and costs':'EVConnect   /   Business Model Canvas')
  text(heading,64,88,1160,86,58,{serif:true})
  const step=rows.length===4?122:99
  rows.forEach(([term,copy],index)=>{
    const y=190+index*step
    text(term,64,y,333,step,29,{bold:true,color:dark?lime:'#116349'})
    text(copy,418,y,802,step,30)
  })
}
canvas(pine,'Who uses EVConnect and why?',[
  ['Customer segments','Station operators are the first target customers. EV drivers use the app, and planners assess sites.'],
  ['Value propositions','Drivers find a bay that fits their EV. Operators fill gaps between bookings. Planners see unmet demand.'],
  ['Channels','Recruit stations directly along the Pune–Mumbai corridor and reach drivers through the app.'],
  ['Customer relationships','Operators get a free pilot and setup support. The proposed subscription is ₹1,500 per station per month.']
])
canvas(mint,'Monthly example for 40 paying stations',[
  ['Key partners','Charging networks, charger manufacturers, map providers and payment services.'],
  ['Key activities','Match EVs to bays, protect reservations, forecast demand and assess new sites.'],
  ['Key resources','Charger connections, vehicle specifications, booking records and EV registration data.'],
  ['Cost structure','₹20,000 for hosting, maps and payments plus ₹40,000 for support and integration totals ₹60,000.'],
  ['Revenue streams','40 stations × ₹1,500 plus 5,000 bookings × ₹5 gives ₹85,000 in monthly revenue.']
])
start();label('EVConnect   /   Exhibition demo')
text('Try a booking at Lonavala',64,108,1160,115,77,{serif:true})
text('Choose a car and a charging time. What happens if both bays are full?',64,258,1070,134,43)
text('Ask us to show you the alternative station, the operator’s queue and how the missed request changes the planning map.',64,435,1060,172,36,{color:lime})
footer()
await (await PresentationFile.exportPptx(deck)).save('priced.pptx')
for(const [i,slide] of deck.slides.items.entries()){let png=await deck.export({slide,format:'png',scale:0.5});await fs.writeFile('s'+i+'.png',new Uint8Array(await png.arrayBuffer()))}
execFileSync(rt+'/python/python.exe',['priced-loop.py'],{stdio:'inherit'})


