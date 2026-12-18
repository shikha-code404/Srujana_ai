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
const ink='#061E28',aqua='#58F1BF',white='#F3FAF7',green='#007155'
let n=0
function page(tag,light=false){start(light?white:ink);dark=!light;n++
 text('EVConnect     /     '+tag,55,30,1090,32,20,{bold:true,color:dark?aqua:green})
 text(('0'+n).slice(-2),1185,30,50,32,20,{bold:true})
 text('Pune–Mumbai pilot     /     Simulated bookings and charging activity',55,660,1120,30,17,{color:dark?'#ACCAC8':'#45645C'})
}
function title(t,size=52){text(t,54,84,1180,77,size,{bold:true})}
function pair(x,y,w,t,b,z=25){text(t,x,y,w,38,28,{bold:true,color:dark?aqua:green});text(b,x,y+48,w,Math.ceil(z*1.18*b.split('\n').length),z)}
function scene(i,x,y,w,h,c){return pic('ref'+String(i).padStart(2,'0')+'.jpg',x,y,w,h,c,'cover')}
const shot='../frontend/screenshots/'
start(ink);dark=true;n++
await scene(14,0,0,1280,431,[0,171,1920,648])
text('EVConnect',53,456,630,105,92,{bold:true})
text('Smarter Charging. Smarter Cities.',58,578,720,60,36,{color:aqua})
text('Pune–Mumbai Expressway',800,485,451,48,29,{bold:true})
text('An EV charging pilot for drivers,\nstation operators and city planners',800,547,460,88,26)
page('The journey')
title('What if Lonavala is fully booked?')
await scene(2,0,182,1280,319,[0,349,1920,479])
pair(55,519,530,'The driver needs another stop','A nearby charger only helps if the plug\nfits and a bay is free at arrival.',24)
pair(655,519,592,'The station needs a record','A successful booking in Kamshet can hide\nthe original request in Lonavala.',24)
page('How it works',true)
title('One request connects three decisions')
await scene(3,55,184,371,250,[344,156,1240,832])
await scene(9,454,184,371,250,[641,157,1276,860])
await scene(11,853,184,371,250,[498,320,819,540])
for(const [j,[h,b]] of [['Driver','Find a compatible bay and\nreserve a charging window\nbefore changing route.'],['Station operator','Protect that reservation\nwhile serving walk-ins\nbetween bookings.'],['Infrastructure planner','See where drivers repeatedly\nmiss out and investigate\nwhere to add capacity.']].entries())pair(55+399*j,462,381,h,b,24)
page('EV owner    /    Find chargers')
text('Which chargers\nfit my vehicle?',55,119,600,158,62,{bold:true})
pair(55,315,584,'Set up a car or scooter','Search for the model, then check the plug\ntype and battery capacity against the\nowner’s manual.',24)
pair(55,487,584,'Compare compatible stations','Filter by connector, inspect the tariff and\ncheck availability for the time you need.',24)
await pic('livelist.png',662,83,265,548);await pic('live2.png',946,83,265,548)
page('EV owner    /    Trip planner',true)
title('Can I reach the next charging stop?')
await pic(shot+'review-trip1366.png',515,190,712,405,[501,288,795,443])
pair(55,193,449,'Plan the route','Enter the destination and current\ncharge. Keep a battery reserve\nfor the final stretch.',24)
pair(55,392,449,'Check the alternative','Kamshet has a compatible bay.\nCheck the detour and wait time\nbefore changing the route.',24)
text('Map data © OpenStreetMap contributors',525,601,690,28,16)
page('EV owner    /    My bookings',true)
title('From a price check to a QR pass')
for(const [j,f] of ['live3','live4','live5'].entries())await pic(f+'.png',55+j*226,172,210,452)
pair(775,179,457,'Choose a window','Set a duration or a target charge.\nReview the time and tariff before\nconfirming.',23)
pair(775,341,457,'Review the deposit','The pilot uses a refundable ₹100\ntest deposit. No money changes hands.',23)
pair(775,484,457,'Check in at the bay','Open the pass in My bookings up to\n15 minutes before the slot starts.',23)
page('Station operator    /    Live operations')
title('Which bays are actually free?')
await pic('Operator.png',54,212,719,336,[99,548,1284,575])
pair(806,184,435,'Station access','Each operator sees only their\nassigned station, its reservations\nand its charger status.',23)
pair(806,350,435,'Bay availability','A session can finish while the car\nstill occupies the bay. Staff confirm\nthe vehicle has left before reuse.',23)
text('Operators can flag a fault and move an affected booking to a compatible bay.',55,571,1179,61,26,{color:aqua})
page('Station operator    /    Walk-in queue',true)
title('Can a walk-in finish before 3:30 pm?')
text('3:03 pm',54,196,620,137,112,{bold:true,color:green})
text('Latest safe start in this example',59,339,578,51,31,{bold:true})
text('The queue selects the earliest compatible\nrequest that fits the gap. A driver arriving\nat 3:04 pm needs a later opening.',59,424,610,129,27)
pair(703,191,525,'22 minutes to charge','Estimated time to deliver 20 kWh\non a 60 kW charger.')
pair(703,335,525,'5 minutes for turnover','The operator keeps time free to clear\nthe bay for the next driver.')
pair(703,479,525,'3:30 pm reservation','The database blocks overlapping\nreservations on the same charger.')
page('Station operator    /    Demand and revenue')
title('When should the station add staff?')
await pic('trends.png',55,183,1170,263,[24,121,1800,353])
pair(55,484,552,'Review the last 14 days','Compare completed sessions, energy\ndelivered and estimated charging revenue\nat the station.',24)
pair(659,484,564,'Prepare for the next shift','Weekday and weekend averages highlight\nlikely busy periods. Operators can schedule\nstaff and maintenance around them.',24)
page('Station operator    /    Unmet demand',true)
title('A missed booking still counts')
await pic('Operator.png',603,187,610,446,[99,2145,923,669])
text('28',53,187,476,132,119,{bold:true,color:green})
text('unmet requests in seven days',58,327,536,50,31,{bold:true})
text('In this Lonavala example, seven\nrequests were for the 6 pm hour.\n\nOperators can check the connector\nand reason before deciding whether\nto change staffing or add a bay.',58,389,529,232,25)
page('Infrastructure planner    /    Site selection')
title('Where would another charger help?')
await pic(shot+'Planner1366.png',54,198,696,330,[69,488,831,362])
text('Map data © OpenStreetMap contributors',58,534,673,30,16)
pair(786,179,455,'Compare five locations','The planner groups nearby requests\nwithin 3 km of each candidate site\nand removes repeated attempts.',23)
pair(786,355,455,'Check for a persistent gap','Compare missed requests with fast\ncharger use, walk-in waits and nearby\ncharging options.',23)
text('A high rank puts a site on the shortlist for a field visit.',55,579,1173,50,29,{color:aqua})
page('Infrastructure planner    /    Forecasting')
title('How might demand change over time?')
await scene(12,0,186,1280,289,[0,336,1920,434])
pair(55,499,572,'Today’s station pressure','Seven days of requests and bay use show\nwhere drivers struggled to find a slot\nin the pilot.',24)
pair(659,499,565,'Pune’s 24-month outlook','Vehicle registration trends help planners\nexplore growth by vehicle class. The forecast\ncannot predict bookings at a specific site.',23)
page('Implementation',true)
title('How the three dashboards stay in sync')
for(const [j,[h,b]] of [['Web and mobile','Next.js, React and TypeScript power the dashboards. Capacitor\npackages the driver experience for Android.'],['Booking service','FastAPI checks roles and station access. It verifies compatibility\nand the time window before reserving a bay.'],['Database and maps','PostgreSQL prevents overlapping slots. PostGIS connects requests\nto nearby stations and candidate sites.'],['Charger updates','An OCPP simulator sends meter and session events. WebSockets\nupdate the dashboards as charging progresses.']].entries()){
text(h,56,190+j*111,356,76,30,{bold:true,color:green});text(b,434,190+j*111,816,76,24)}
page('Business model')
title('Who pays for EVConnect?')
await scene(6,710,185,511,439,[766,318,780,670])
pair(55,180,630,'Station subscriptions','Operators could pay monthly for scheduling,\nqueue management and station reports.',25)
pair(55,328,630,'Booking fees','A fee per completed reservation would tie\nrevenue to successful charging visits.',25)
pair(55,476,630,'Fleet and planning licences','Future licences could support fleet scheduling\nand regional infrastructure analysis.',25)
page('Pilot outlook')
title('From a missed slot to a better network')
await scene(13,0,174,1280,295,[0,266,1920,443])
text('The driver finds a bay in Kamshet. Lonavala keeps a record of the missed request.',55,487,1180,59,27,{bold:true})
text('The next step is to test the system at live stations and measure booking success,\nwalk-in wait times and missed requests before expanding.',55,554,1170,79,26,{color:aqua})
await (await PresentationFile.exportPptx(deck)).save('canva-draft.pptx')
for(const [i,slide] of deck.slides.items.entries()){let png=await deck.export({slide,format:'png',scale:0.36});await fs.writeFile('new'+i+'.png',new Uint8Array(await png.arrayBuffer()))}

