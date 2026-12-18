import {icon as I} from './icons.js'
import {drawHeart,plot} from './art.js'
import {mean,windows,filter,relative,pos,signalChannel,WARMUP} from './signal.js'
import {version,summarize,explanations} from './quality.js'
import {capture,durationFor} from './camera.js'
import {fingertipScan,liveIssue,ACTIVE_LIMIT,RESUME_MS} from './recovery.js'
import {simulate} from './sim.js'
import {csv,framesCsv,toLabel,download,labelKeys} from './export.js'
import * as V from './views.js'

function read(key,fallback){
  try{return JSON.parse(localStorage.getItem('pulse.'+key))??fallback}catch{return fallback}
}
function write(key,value){
  try{localStorage.setItem('pulse.'+key,JSON.stringify(value));return true}catch{return false}
}
const defaults={torch:true,history:true,diagnostics:true,fault:'clean'}
const descriptions={
  Monitor:['Pulse monitor','Measure your heart rate using your device’s camera.'],
  History:['Session history','Review camera scans saved in this browser.'],
  Insights:['Insights','Explore signal quality and accuracy across your saved sessions.']
}
export function mount(root) {
  root.innerHTML=V.layout()
  const iconPath=document.querySelector('link[rel="icon"]')?.href
  if(iconPath)root.querySelector('.brand img').src=iconPath
  const $=id=>root.querySelector('#'+id), q=sel=>root.querySelector(sel)
  const dialog=q('dialog'),video=q('video')
  let mode='fingertip', prefs={...defaults,...read('settings',{})}, items=read('sessions',[])
  let busy=false, demo=false, rows=[], last=null, selected=null, filterBy='all'
  let stopCamera,interval,notifier,epoch=0,activePage='Monitor',stats=null
  let scan=null,pausedUntil=0,active=0,runStart=0,started=null,expiry,slipDemo=false
  drawHeart($('heart'))
  function notify(msg){
    clearTimeout(notifier);$('toast').textContent=msg;$('toast').hidden=false
    notifier=setTimeout(()=>$('toast').hidden=true,4200)
  }
  function modal(name,body){
    $('modalTitle').textContent=name;$('dialogContent').innerHTML=body
    if(!dialog.open)dialog.showModal()
  }
  function saveItems(){if(!write('sessions',items))notify('Browser storage unavailable. Session kept in memory only.')}
  function page(name) {
    if(busy||pausedUntil)return
    activePage=name
    root.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.nav===name?'page':'false'))
    q('h1').textContent=descriptions[name][0];$('subtitle').textContent=descriptions[name][1]
    $('monitor').hidden=name!=='Monitor';$('other').hidden=name==='Monitor'
    $('other').innerHTML=name==='History'?V.historyView(items,filterBy):name==='Insights'?V.insights(items):''
    if(name==='Monitor'&&last&&last.trace.length)plot($('trace'),last.trace)
  }
  const action=k=>q('[data-action="'+k+'"]')
  function controls(){
    const locked=busy||!!pausedUntil
    root.querySelectorAll('[data-mode]').forEach(b=>{b.disabled=locked;b.setAttribute('aria-pressed',b.dataset.mode===mode)})
    root.querySelectorAll('header button,.privacy').forEach(b=>b.disabled=locked)
    q('.controls').classList.toggle('activeScan',locked)
    q('.buttons').classList.toggle('paired',locked&&!!scan&&!demo)
    const start=action('start'),trial=action('demo')
    start.innerHTML=pausedUntil?I('Camera',19)+'Resume':busy?I('Square',17,'fill')+'Stop scan':I('Camera',21)+(last?'Measure again':'Start measurement')
    trial.hidden=busy&&(!scan||demo)
    trial.innerHTML=pausedUntil?'Discard':busy?'Pause':I('CirclePlay',20)+(last?.demo?'Replay demo':'Try demo')
    $('guide').innerHTML=V.instructions(mode,prefs.torch)
    if(pausedUntil){
      $('guide').innerHTML='<h3>Camera and flash off</h3><p>Tap Resume to continue on this phone. Reloading or leaving for over 30 seconds clears this scan.</p>'
    }else if(busy){
      $('guide').innerHTML+='<div class="note">'+(demo?'Simulated signal · 4× speed. No camera or saved history.':'Keep this tab open until the scan ends.')+'</div>'
    }else if(last?.demo&&slipDemo){
      $('guide').innerHTML='<h3>Simulated recovery</h3><p>The demo skipped a 5-second slip. Two separate 10-second sections passed, so the estimate appeared after 30 seconds.</p>'
    }else if(last&&!last.demo){
      $('guide').innerHTML='<h3>Session summary</h3><p>'+last.accepted+' of '+last.total+(scan?' ten-second sections':' signal windows')+' passed.<br>'+V.safe(last.channel)+' · '+last.count+' frames</p>'+
        (last.recovered?'<p class="recoveryNote">Interruption handled. Only the two steady sections contributed to the estimate.</p>':'')+'<div class="row">'+
        (rows.length?'<button class="secondary" data-action="frames">'+I('Download',16)+'Data CSV</button>':'')+
        '<button class="secondary" data-action="currentLabel">'+I('ClipboardList',16)+(last.label?'Edit':'Add')+' reference</button></div>'
    }
    if(!locked&&mode==='fingertip'&&!slipDemo)$('guide').insertAdjacentHTML('beforeend','<button class="previewSlip" data-action="slip">'+I('CirclePlay',17)+'Try a finger-slip demo</button>')
    $('total').textContent=' / '+V.time(last?.duration||durationFor(mode))
    $('saved').hidden=!locked||!scan
  }
  function setState(label,style=''){
    $('state').className='badge '+style;$('state').textContent=label
  }
  function elapsed(sec,limit=durationFor(mode)){
    $('elapsed').textContent=V.time(Math.floor(sec))
    $('total').textContent=' / '+V.time(Math.ceil(limit))
    $('progress').style.width=Math.min(100,100*sec/limit)+'%'
  }
  function metrics(data){
    stats=data
    for(const k of ['light','motion','fps','clip'])$(k).textContent=data?data[k]+({clip:'%',fps:' fps'}[k]||''):'--'
    const light=mode==='face'?'Face uses RGB. Lighting uses green.':'Fingertip uses green by default. If green is too dark, the app checks red instead.'
    $('details').innerHTML='<p>'+light+' Motion flags sudden changes in the signal. Clipping counts very bright or dark pixels.</p>'+
      (stats?'<p>'+V.safe(stats.channel)+' · '+stats.count+' frames captured</p>':'')+
      (last?.reason?'<p>Each failed window scores at most 49%. The displayed score averages all windows. It does not measure accuracy.</p>':'')+
      '<p>Quality gate · '+V.safe(version)+(last?' · '+last.accepted+' / '+last.total+' windows passed':'')+'</p>'
  }
  function reset(){
    clearTimeout(expiry);pausedUntil=0;scan=null;started=null;active=runStart=0;slipDemo=false
    $('saved').textContent='';$('saved').classList.remove('banked')
    $('trace').width=$('trace').width
    last=null;demo=false;rows=[];elapsed(0);metrics(null)
    $('captureInfo').hidden=true;$('captureInfo').textContent=''
    $('stage').className='stage';$('preview').hidden=true
    $('message').textContent='';$('rate').textContent='--';$('quality').textContent='--'
    setState('Standby');controls()
  }
  function summarizeFrames(batch,channel,unstable=false) {
    const red=channel==='red', key=red?'r':'g'
    const level=mean(batch.map(r=>r[key]))
    const motion=unstable||batch.some((r,i)=>i&&Math.abs(r[key]-batch[i-1][key])>Math.max(3,level*.075))
    const length=batch.length
    const bright=mean(batch.map(r=>red?r.red_white:r.white)),dark=mean(batch.map(r=>red?r.red_black:r.black))
    return {channel:red?'Red channel':channel==='RGB'?'RGB signal':'Green channel',
      light:level>246||bright>.15?'Too bright':level<12||dark>.20?'Dim':'Good',motion:motion?'Detected':'Steady',
      fps:length>1?Math.round((length-1)/(batch.at(-1).t-batch[0].t)):0,
      clip:+(100*Math.min(1,bright+dark)).toFixed(1),count:rows.length}
  }
  function cleanup(){
    epoch++;clearInterval(interval);stopCamera?.();stopCamera=null
    busy=false;$('preview').hidden=true
  }
  function expire(){
    if(!pausedUntil||Date.now()<pausedUntil)return false
    cleanup();reset();notify('The 30-second pause ended. Start a new scan.')
    return true
  }
  function pause(seconds){
    if(!busy||!scan||demo)return
    active=Math.min(ACTIVE_LIMIT,runStart+(seconds??(started==null?0:(performance.now()-started)/1000)))
    rows=rows.filter(f=>f.t<active)
    if(scan.advance(rows,active)){finish();return}
    cleanup()
    pausedUntil=Date.now()+RESUME_MS
    expiry=setTimeout(expire,RESUME_MS)
    setState('Paused','hold')
    $('stage').className='stage error'
    $('captureInfo').hidden=true
    controls()
    elapsed(active,Math.max(25,scan.nextEnd))
    const countdown=()=>{
      if(expire())return
      const left=Math.ceil((pausedUntil-Date.now())/1000)
      $('message').innerHTML='<b>Resume within '+left+' seconds</b><span>'+(scan.seconds?'10 seconds saved.':'No complete section yet.')+' Camera off.</span>'
      $('saved').textContent=scan.seconds+' of 20 seconds saved'
    }
    countdown();interval=setInterval(countdown,1000)
  }
  function fail(msg){
    cleanup();reset();setState('Interrupted','warn')
    $('stage').className='stage error'
    action('start').innerHTML=I('RefreshCw',19)+'Retry camera'
    $('message').innerHTML=I('CameraOff',28)+'<b>Scan unavailable</b><span>'+V.safe(msg)+'</span>'
  }
  function finish(){
    if(!busy)return
    cleanup()
    $('captureInfo').hidden=true
    if(rows.length<2){fail('The camera stream stopped. Try a new scan in Safari.');return}
    const duration=scan?Math.min(ACTIVE_LIMIT,Math.round(active)):durationFor(mode)
    elapsed(duration,duration)
    let wins,result
    try{
      if(scan){
        const output=scan.result()
        wins=output.wins;result=output.summary
      }else{
        wins=windows(rows,mode,duration);result=summarize(wins)
      }
    }catch{fail('Frame timestamps were invalid. Restart the scan.');return}
    const measured=rows.filter(f=>f.t>=WARMUP)
    const info=summarizeFrames(measured,wins.at(-1)?.channel??signalChannel(measured,mode),!!result.reasons.motion)
    if(scan&&new Set(wins.map(w=>w.channel)).size>1)info.channel='Red and green'
    last={...result,...info,id:crypto.randomUUID?.()||('s'+Date.now()),mode,demo,version,date:Date.now(),duration,
      device:/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)?'Mobile':'Desktop',
      trace:Array.from(wins.at(-1)?.signal.slice(-200)??[])}
    const prefix=demo?'Demo · ':''
    setState(prefix+(last.reason?'Rejected':'Complete'),last.reason?'warn':'good')
    $('stage').className='stage done'+(last.reason?' rejected':'')
    $('message').innerHTML=last.reason?'<b>Reading withheld</b><span>'+V.safe(explanations[last.reason])+'</span>':
      '<b>'+I('CircleCheck',17)+(demo?'Simulated reading':last.recovered?'Estimate after interruption':'Signal checks passed')+'</b>'
    $('quality').textContent=last.quality
    $('rate').textContent=last.bpm??'--'
    if(!last.trace.length)$('trace').width=$('trace').width
    else plot($('trace'),last.trace)
    metrics(info)
    if(!demo){
      if(prefs.history){
        const {trace,...entry}=last
        items=[entry,...items].slice(0,200);saveItems()
      }
    }
    if(!prefs.diagnostics||demo)rows=[]
    controls()
  }
  function begin(simulated,resuming=false,slip=false) {
    if(resuming){
      if(expire()||!pausedUntil)return
      clearTimeout(expiry);clearInterval(interval);pausedUntil=0
      scan.resume(active)
    }else{
      reset()
      if(mode==='fingertip')scan=fingertipScan()
    }
    runStart=active;started=null
    busy=true;demo=simulated;slipDemo=slip;controls()
    const id=++epoch,duration=scan?ACTIVE_LIMIT:durationFor(mode)
    const source=demo?simulate(mode,72,slip?'slip':prefs.fault,113,duration):null
    if(innerWidth<780)q('.display').scrollIntoView({block:'start',behavior:'smooth'})
    setState(demo?'Demo':'Requesting camera','live')
    $('stage').className='stage waiting'+(mode==='face'&&!demo?' framing':'')
    // Show the inline preview before assigning the stream on iOS.
    $('preview').hidden=demo
    let scanLight=false,reader='video'
    function status({path,lit}){
      if(id!==epoch)return
      scanLight=lit;reader=path
      if(!scan&&$('stage').classList.contains('scanning'))setState(lit?'Scanning · Flash on':'Scanning','live')
    }
    $('message').textContent=demo?'Preparing demo…':'Starting camera… Allow access if asked.'
    function ready(lit){
      scanLight=!!lit
      if(id!==epoch)return
      
      const start=performance.now();started=start
      $('stage').className='stage scanning'+(mode==='face'&&!demo?' framing':'')
      $('preview').hidden=demo
      setState(demo?'Simulated · 4×':lit?'Scanning · Flash on':'Scanning','live')
      const update=()=>{
        if(id!==epoch)return
        const t=Math.min(duration,runStart+(performance.now()-start)/1000*(demo?4:1))
        if(demo){
          while(rows.length<source.length&&source[rows.length].t<=t)rows.push(source[rows.length])
          if(!scan&&t>=duration){finish();return}
        }
        active=t
        if(scan&&scan.advance(rows,t)){finish();return}
        const target=scan?scan.nextEnd:duration
        elapsed(t,target)
        const sample=rows.filter(f=>f.t>=Math.max(runStart,t<WARMUP?0:WARMUP))
        const batch=sample.slice(-180), channel=signalChannel(sample,mode)
        if(batch.length>4)metrics(summarizeFrames(batch,channel))
        const settling=t<Math.max(WARMUP,runStart+2)
        if(scan){
          const problem=settling?'':liveIssue(sample,t)
          const hint={dark:'Cover the lens again',clipping:'Shift your finger slightly',motion:'Let your finger settle',timing:'Waiting for fresh frames'}
          const state=settling?'Settling':problem?'Adjusting':scan.recovering?'Recovering':'Scanning'
          const label=demo?'Demo · '+state:state
          if($('state').textContent!==label)setState(label,problem?'hold':'live')
          $('saved').textContent=scan.seconds?'10s saved · 10s to go':'Collecting first 10s'
          $('saved').classList.toggle('banked',!!scan.seconds)
          $('message').textContent=settling?'Finding your signal':problem?(slipDemo?'Simulating a finger slip':hint[problem]):
            scan.recovering?'Collecting steady signal · '+Math.ceil(duration-t)+'s max':
            'Keep light contact · '+Math.ceil(target-t)+'s left'
          $('captureInfo').textContent=demo?'Simulation · 4× speed':rows.length+' frames · '+channel+(scanLight?' · Flash on':'')+(reader==='poll'?' · Backup':'')
          $('captureInfo').hidden=false
        }else{
          if(!demo){
            $('captureInfo').textContent=rows.length+' frames'+(reader==='poll'?' · Backup capture':'')
            $('captureInfo').hidden=false
          }
          $('message').textContent=(t<5?'Stabilizing':demo?'Simulated signal':'Keep your face centered')+' · '+Math.ceil(duration-t)+'s left'
        }
        if(batch.length>=55){
          const [r,g,b]=['r','g','b'].map(k=>Float64Array.from(batch,x=>x[k]))
          plot($('trace'),filter(mode==='face'?pos(r,g,b):relative(channel==='red'?r:g)))
        }
      }
      update();interval=setInterval(update,100)
    }
    if(demo)ready(false)
    else stopCamera=capture({video,mode,torch:prefs.torch,duration:duration-runStart,onReady:ready,onStatus:status,
      onFrame:r=>{if(id===epoch&&r.t+runStart<duration)rows.push(scan?{...r,t:r.t+runStart,run_start:runStart}:r)},
      onInterrupt:scan?seconds=>{if(id===epoch)pause(seconds)}:undefined,
      onEnd:()=>{if(id===epoch){active=duration;scan?.advance(rows,duration);finish()}},onError:msg=>{if(id===epoch)fail(msg)}})
  }
  function reference(s){
    selected=s
    modal('Reference label',V.referenceForm(s))
    const form=$('reference')
    for(const [k,v] of Object.entries(s.label||{}))if(form.elements[k])form.elements[k].value=v
  }
  function click(e){
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    const d=b.dataset
    if(d.nav){page(d.nav);window.scrollTo(0,0);return}
    if(d.mode){if(mode!==d.mode){mode=d.mode;reset()}return}
    if(d.id){selected=items.find(s=>s.id===d.id);modal('Session details',V.sessionView(selected));return}
    switch(d.action){
      case 'help':modal('How it works',V.guideText);break
      case 'privacy':modal('Your data',V.privacyText);break
      case 'settings':modal('Settings',V.settings(prefs));break
      case 'close':dialog.close();break
      case 'start':if(busy){cleanup();reset();notify('Scan stopped. No data saved.')}else begin(false,!!pausedUntil);break
      case 'demo':if(pausedUntil){cleanup();reset()}else if(busy)pause();else begin(true,false,slipDemo);break
      case 'slip':if(!busy&&!pausedUntil)begin(true,false,true);break
      case 'expand':{
        const open=$('details').hidden
        $('details').hidden=!open;b.setAttribute('aria-expanded',open)
        $('more').innerHTML=(open?'Less':'Details')+I('ChevronDown',17)
        break
      }
      case 'summary':download('sessions.csv',csv(items,['id','date','mode','bpm','reason','quality','accepted','total','device','light','motion','fps','clip','version','channel','count','duration','recovered','resumed']));break
      case 'labels':download('labels.csv',csv(items.filter(x=>x.label).map(x=>x.label),labelKeys));break
      case 'frames':download(last.id+'.csv',framesCsv(rows,scan?active:undefined));break
      case 'currentLabel':reference(last);break
      case 'label':reference(selected);break
      case 'clear':case 'delete':{
        const all=d.action==='clear'
        modal(all?'Clear history?':'Delete session?','<p>This removes '+(all?'all saved sessions':'this session')+' from this browser. Exported files are unaffected.</p><button class="primary" data-action="'+(all?'clearAll':'remove')+'">Confirm deletion</button>')
        break
      }
      case 'clearAll':case 'remove':{
        items=d.action==='clearAll'?[]:items.filter(s=>s.id!==selected.id)
        if(last&&(d.action==='clearAll'||last.id===selected.id))reset()
        saveItems();filterBy='all';dialog.close();page(activePage);break
      }
    }
  }
  function submit(e){
    e.preventDefault()
    const form=e.target
    if(form.id==='prefs'){
      const formData=new FormData(form)
      for(const k of Object.keys(defaults))prefs[k]=k==='fault'?formData.get(k):formData.has(k)
      if(!prefs.diagnostics)rows=[]
      const saved=write('settings',prefs)
      dialog.close();controls();notify(saved?'Settings saved':'Settings kept for this visit only.')
    }
    if(form.id==='reference'){
      const label=toLabel(form,selected)
      if(last?.id===selected.id)last.label=label
      const item=items.find(s=>s.id===selected.id)
      if(item){item.label=label;saveItems()}
      download('label-'+selected.id+'.csv',csv([label],labelKeys))
      dialog.close();controls();page(activePage)
      notify('Reference median · '+label.ref_bpm+' BPM')
    }
  }
  const change=e=>{if(e.target.id==='filter'){filterBy=e.target.value;page('History')}}
  const resize=()=>{if(last?.trace.length)plot($('trace'),last.trace)}
  root.addEventListener('click',click);root.addEventListener('submit',submit);root.addEventListener('change',change)
  window.addEventListener('resize',resize)
  document.addEventListener('visibilitychange',expire)
  reset();page('Monitor')
  return ()=>{cleanup();clearTimeout(expiry);clearTimeout(notifier);document.removeEventListener('visibilitychange',expire);root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('change',change);window.removeEventListener('resize',resize)}
}

