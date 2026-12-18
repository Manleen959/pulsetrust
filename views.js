import {icon as I} from './icons.js'
import {idleWave} from './art.js'
import {explanations,version} from './quality.js'
export const fmt=n=>String(n).padStart(2,'0')
export const time=n=>fmt(Math.floor(n/60))+':'+fmt(n%60)
export const title=m=>m==='face'?'Face':'Fingertip'
export const modeIcon=m=>m==='face'?'ScanFace':'Fingerprint'
export const date=s=>new Date(s.date).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export const safe=s=>String(s??'').replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';')
const navItems=[['Monitor','Activity'],['History','History'],['Insights','ChartColumn']]
export function layout(){
  return `<header><div class="wrap top">
  <button class="brand" data-nav="Monitor"><img alt="" width="37" height="37">PulseTrust</button>
  <nav aria-label="Main">${navItems.map(([v,k])=>`<button data-nav="${v}">${I(k,19)}${v}</button>`).join('')}</nav>
  <div class="actions"><button class="help" data-action="help" aria-label="How it works">${I('CircleHelp',19)}<span>How it works</span></button><button class="gear" aria-label="Settings" title="Settings" data-action="settings">${I('Settings',20)}</button></div>
  </div></header>
  <main class="wrap"><div class="intro"><div><h1></h1><p id="subtitle"></p></div>
  <button class="privacy" data-action="privacy">${I('ShieldCheck',18)}On-device processing</button></div>
  <section id="monitor">
  <div class="columns">
  <section class="card display">
    <div class="spread"><h2>${I('Activity',22,'accent')}Live signal</h2>
    <span id="state" class="badge" aria-live="polite">Standby</span></div>
    <div class="stage" id="stage">
      <div class="art">${idleWave()}<div class="orbit"></div><div class="orbit ring2"></div>
      <canvas id="heart" aria-hidden="true"></canvas></div>
      <div class="crosses" aria-hidden="true"><b>+</b><b>+</b><b>+</b><b>+</b></div>
      <canvas id="trace" aria-label="Pulse signal over time"></canvas>
      <div id="preview" hidden><video playsinline muted autoplay></video><div></div></div>
      <span id="saved" hidden></span><span id="captureInfo" hidden></span><div id="message" role="status"></div>
    </div>
    <div class="readings">
      <div><span>${I('Heart',18,'accent fill')}Heart rate</span><strong id="rate" aria-live="polite">--</strong> <small>BPM</small></div>
      <div><span>${I('Signal',19,'green')}Signal quality</span><strong id="quality">--</strong> <small>%</small></div>
      <div><span>${I('Timer',18,'blue')}Elapsed time</span><strong id="elapsed">00:00</strong><small id="total"> / 00:25</small></div>
    </div>
    <div class="progress"><div id="progress"></div></div>
  </section>
  <section class="card controls">
    <h2>Measurement mode</h2>
    <div class="modes" role="group" aria-label="Measurement mode"><button data-mode="fingertip">${I('Fingerprint',23)}Fingertip</button><button data-mode="face">${I('ScanFace',23)}Face</button></div>
    <div id="guide"></div>
    <div class="buttons">
      <button class="primary" data-action="start"></button>
      <button class="secondary" data-action="demo"></button>
    </div>
  </section>
  </div>
  <section class="card diagnostics"><button class="spread" data-action="expand" aria-controls="details" aria-expanded="false"><span class="heading">${I('SlidersHorizontal',20)}Signal diagnostics</span><span id="more">Details ${I('ChevronDown',17)}</span></button>
  <div class="metrics">${[['Sun','Lighting','light','gold'],['Vibrate','Motion','motion','purple'],['Video','Frame rate','fps','blue'],['Waves','Clipping','clip','teal']].map(([ic,name,key,col])=>`<div><i class="${col}">${I(ic,21)}</i><div><span>${name}</span><b id="${key}">--</b></div></div>`).join('')}</div>
  <div id="details" hidden></div></section>
  </section>
  <section id="other" hidden></section>
  <footer><span>${I('LockKeyhole',15)}PulseTrust v1.3 · Video stays on your device</span><span>For research only · Not a medical device</span></footer>
  </main>
  <dialog aria-labelledby="modalTitle"><div class="spread"><h2 id="modalTitle"></h2><button aria-label="Close" class="gear" data-action="close">${I('X')}</button></div><div id="dialogContent"></div></dialog>
  <div role="status" id="toast" hidden></div>`
}
export function instructions(mode,torch){
  const steps=mode==='face'?['Face the front camera in even light.','Center your face inside the guide.','Keep still and look ahead for 40 seconds.']:
    [torch?'Gently cover the active rear lens. Flash may turn on.':'Cover the active rear lens gently in steady light.','A scan takes 25 seconds. Brief slips can extend it to 40 seconds.','You can pause and resume. Stop if the phone feels warm.']
  return `<h3>How to measure</h3><ol>${steps.map(s=>'<li>'+s+'</li>').join('')}</ol>`
}
export const settings=prefs=>`<form id="prefs">${[
  ['torch','Use flash when available','Fingertip mode only. Stop if the device gets warm.'],
  ['history','Save session summaries','Keep up to 200 results in this browser. Demos are excluded.'],
  ['diagnostics','Diagnostic CSV','Keep frame averages in memory until the next scan or refresh.'],
].map(([k,name,text])=>`<label class="toggle"><span><b>${name}</b><small>${text}</small></span><input type="checkbox" name="${k}" ${prefs[k]?'checked':''}></label>`).join('')}
<label class="field">Demo signal<select name="fault">${Object.entries({clean:'Steady pulse',weak:'Weak signal',clipping:'Overexposure',motion:'Movement',timing:'Dropped frames'}).map(([k,v])=>`<option value="${k}" ${prefs.fault===k?'selected':''}>${v}</option>`).join('')}</select></label>
<button class="primary">Save settings</button></form>`
export const guideText=`<h3>1. Choose a camera</h3><p>On a phone, cover the rear lens gently for a fingertip scan. Stop if the device feels warm. For a webcam, choose Face and keep your face inside the guide in even light.</p>
<h3>2. Let the signal settle</h3><p>Fingertip mode skips five seconds of setup, then collects two separate 10-second sections. If contact or light changes, it keeps completed sections and allows up to 40 seconds of active scanning. Face mode uses overlapping 15-second windows.</p>
<h3>Pause a fingertip scan</h3><p>Tap Pause or switch apps. The camera and flash turn off. Return to this tab and tap Resume within 30 seconds. A reload, a closed tab or an expired pause clears the scan.</p>
<h3>3. Review the signal</h3><p>Both fingertip sections must pass the signal checks and agree within 5 BPM. Signal quality reflects consistency. It cannot tell you how close the estimate is to your actual heart rate.</p>
<p>Try the simulated demo without camera access. Change the demo signal in Settings to explore failed readings.</p>
<div class="note">Experimental research software. No clinical validation. Do not use for diagnosis or treatment.</div>`
export const privacyText=`<p>PulseTrust processes frames on this device and discards images. The camera turns off at the end of a scan, on Stop, or when the page is hidden.</p><p>History stores summaries and optional reference labels in this browser. Clear these under History. Diagnostic CSVs contain numeric samples. Treat exported files as sensitive and store them privately.</p><p>This site does not send scan data to a server.</p><p>Active quality gate · ${safe(version)}</p>`
export function referenceForm(session) {
  const sel=(label,key,list)=>`<label>${label}<select name="${key}">${list.map(v=>`<option value="${v}">${v.replace('_',' ')}</option>`).join('')}</select></label>`
  return `<p>Use a separate reference device during the same scan. Record adult consent separately. Use codes only.</p><form id="reference"><div class="fields">
  <label>Participant ID<input required pattern="P[0-9]{2,5}" name="participant_id" placeholder="P01"></label>
  <label>Phone code<input name="phone" pattern="[A-Za-z][A-Za-z0-9_]{0,21}" required placeholder="PhoneA"></label>
  ${sel('Lighting','lighting',['bright','dim','daylight'])}${sel('Movement','motion',['still','slight'])}
  ${sel('State','state',['rest','post_exercise'])}${sel('Reference','ref_device',['strap','watch','oximeter'])}
  ${sel('Contact','contact',session.mode==='face'?['none']:['light','firm'])}</div>
  <h3>Reference BPM</h3><div class="fields triple">${[['start','Start'],['mid','Middle'],['end','End']].map(([k,v])=>`<label>${v}<input name="ref_${k}" type="number" required min="20" max="260"></label>`).join('')}</div>
  <p>The median of these values becomes the reference for this session.</p><button class="primary">Save and export label</button></form>`
}
export function historyView(items,filter) {
  const rows=items.filter(s=>filter==='all'||s.mode===filter||(filter==='rejected'&&s.reason))
  return `<section class="card panel"><div class="spread"><h2>Sessions (${rows.length})</h2><select aria-label="Filter sessions" id="filter">${['all','fingertip','face','rejected'].map(v=>`<option value="${v}" ${v===filter?'selected':''}>${v==='all'?'All sessions':v[0].toUpperCase()+v.slice(1)}</option>`).join('')}</select></div>
  ${rows.length?rows.map(s=>`<button class="session" data-id="${safe(s.id)}"><i class="rose">${I(modeIcon(s.mode))}</i><span><b>${title(s.mode)}</b><small>${date(s)}</small></span><span>${s.bpm?Number(s.bpm)+' BPM':'Rejected'}<small>${Number(s.quality)}% quality</small></span>${I('ChevronRight',16)}</button>`).join(''):
  empty('History',items.length?'No matching sessions':'No sessions yet',items.length?'Change the filter to see more results.':'Completed camera scans appear here when history is enabled. Demos stay out of your records.')}
  ${items.length?`<div class="row"><button class="secondary" data-action="summary">${I('Download',17)}Summaries</button>${items.some(s=>s.label)?'<button data-action="labels" class="secondary">Labels CSV</button>':''}<button class="destructive" data-action="clear">Clear history</button></div>`:''}</section>`
}
function empty(ic,heading,body){return `<div class="empty"><i class="rose">${I(ic,26)}</i><h2>${heading}</h2><p>${body}</p><button class="primary" data-nav="Monitor">Open monitor</button></div>`}
export function sessionView(s){
  return `<p>${date(s)} · ${title(s.mode)} · ${s.demo?'Simulated':'Camera'}</p>
  <h3>${s.bpm?Number(s.bpm)+' BPM':'Reading withheld'}</h3><p>${explanations[s.reason]||'The signal passed the quality checks.'}</p>
  ${s.channel?'<p>'+safe(s.channel)+' · '+Number(s.count)+' frames</p>':''}
  ${s.recovered?'<p class="recoveryNote">Recovered estimate from two steady sections.</p>':''}
  <div class="metrics detail">${[['Quality',Number(s.quality)+'%'],['Windows passed',s.accepted+' / '+s.total],['Frame rate',s.fps+' fps'],['Clipping',s.clip+'%'],['Lighting',s.light],['Gate',s.version]].map(([k,v])=>`<div><span>${k}</span><b>${safe(v)}</b></div>`).join('')}</div>
  ${s.label?'<p>Reference · '+Number(s.label.ref_bpm)+' BPM</p>':''}<div class="row"><button class="secondary" data-action="label">${I('ClipboardList',17)}${s.label?'Edit':'Add'} reference</button><button class="destructive" data-action="delete">Delete</button></div>`
}
export function insights(items){
  if(!items.length)return `<section class="card panel">${empty('ChartColumn','No measurements yet','Run a camera scan with history enabled to see acceptance rates, signal quality and rejection reasons.')}</section>`
  const accepted=items.filter(s=>s.bpm), labeled=accepted.filter(s=>s.label)
  const avg=a=>a.length?(a.reduce((p,c)=>p+c,0)/a.length).toFixed(1):'—'
  const breakdown=(heading,key)=>{
    const values=[...new Set(items.map(s=>s[key]))]
    return `<div class="card panel"><h2>${heading}</h2>${values.map(v=>{
      const group=items.filter(s=>s[key]===v), n=group.filter(s=>s.bpm).length
      return `<div class="bar"><div class="spread"><b>${safe(v)}</b><span>${n} of ${group.length} accepted</span></div><progress value="${n}" max="${group.length}"></progress></div>`
    }).join('')}</div>`
  }
  const reasons=items.filter(s=>s.reason).map(s=>s.reason)
  return `<div class="card panel"><h2>Camera sessions</h2><div class="metrics detail">${[['Total scans',items.length],['Accepted',Math.round(accepted.length/items.length*100)+'%'],['Mean quality',avg(items.map(s=>s.quality))+'%'],['Reference MAE',labeled.length?avg(labeled.map(s=>Math.abs(s.label.ref_bpm-s.bpm)))+' BPM':'—']].map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('')}</div><p>Mean absolute error uses ${labeled.length} labeled ${labeled.length===1?'scan':'scans'} that passed the checks. This is a local summary, not clinical validation.</p></div>
  <div class="insights">${breakdown('By mode','mode')}${breakdown('By lighting','light')}${breakdown('By device class','device')}<div class="card panel"><h2>Rejection reasons</h2>${reasons.length?[...new Set(reasons)].map(r=>'<div class="spread bar"><b>'+safe(r)+'</b>'+reasons.filter(v=>v===r).length+'</div>').join(''):'<p>No rejected scans.</p>'}</div></div>`
}
