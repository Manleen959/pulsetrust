import {features,signalChannel,mean,WARMUP} from './signal.js'
import {assess,summarize} from './quality.js'

export const SECTION=10
export const ACTIVE_LIMIT=40
export const RESUME_MS=30000
const step=.5
const mode='fingertip'

// Check the source frames before interpolating. A brief slip must not get
// hidden by the average exposure of an otherwise clean ten-second section.
function interruption(batch,start,end,channel){
  const red=channel==='red',key=red?'r':'g'
  if(batch.length<2||batch[0].t-start>.26||end-batch.at(-1).t>.26)return 'timing'
  for(let i=0;i<batch.length;i++){
    const f=batch[i], prev=batch[i-1]
    if(prev&&(f.t-prev.t>.26||f.run_start!==prev.run_start))return 'timing'
    if(f[key]<6||(red?f.red_black:f.black)>.2)return 'dark'
    if(f[key]>248||(red?f.red_white:f.white)>.15)return 'clipping'
    if(prev&&Math.abs(f[key]-prev[key])>Math.max(4,.085*prev[key]))return 'motion'
  }
  return ''
}

export function liveIssue(rows,now){
  const recent=rows.filter(f=>f.t>=now-.7&&f.t<=now)
  if(!recent.length||now-recent.at(-1).t>.26)return 'timing'
  if(recent.length<3)return ''
  return interruption(recent,recent[0].t,now,signalChannel(recent,mode))
}

function candidate(rows,start){
  const end=start+SECTION
  const batch=rows.filter(f=>f.t>=start&&f.t<end)
  const channel=signalChannel(batch,mode)
  const fault=interruption(batch,start,end,channel)
  if(fault)return {start,channel,f:null,signal:[],check:{reason:fault,score:0,bpm:null}}
  const w=features(batch,mode,start,channel,SECTION)
  // The optional legacy model was trained on 15-second windows. Short
  // sections must pass the full rule gate regardless of that model.
  return {start,channel,...w,check:assess(w.f,null)}
}

// Retain the first two eligible, non-overlapping sections in time order.
// Selection never sees a target rate. Conflicting estimates end the scan.
export function fingertipScan(){
  const saved=[]
  let cursor=WARMUP, checked=WARMUP, skipped=false, rejected=null, resumed=false
  function advance(rows,now){
    const end=Math.min(now,ACTIVE_LIMIT)
    while(saved.length<2&&checked+step<=end+1e-7){
      const start=checked
      checked+=step
      const slice=rows.filter(f=>f.t>=start&&f.t<checked)
      const channel=signalChannel(slice,mode)
      const issue=interruption(slice,start,checked,channel)
      if(issue){
        // A missing or disturbed half-second is a break, not a new pulse.
        cursor=checked
        skipped=true
        rejected={start,channel,f:null,signal:[],check:{reason:issue,score:0,bpm:null}}
        continue
      }
      if(cursor+SECTION>checked)continue
      const w=candidate(rows,cursor)
      if(w.check.reason){
        rejected=w
        skipped=true
        cursor+=step
      }else{
        saved.push(w)
        rejected=null
        cursor+=SECTION
      }
    }
    return saved.length===2||now>=ACTIVE_LIMIT
  }
  function resume(at){
    resumed=true
    skipped=true
    // Start a new continuous section after the camera has settled. Never
    // count the time spent in the background or join peaks across the break.
    cursor=checked=Math.max(WARMUP,Math.ceil((at+2)/step)*step)
    rejected=null
  }
  function result(){
    const wins=saved.slice()
    if(wins.length===2){
      const summary=summarize(wins,null)
      if(Math.abs(wins[0].check.bpm-wins[1].check.bpm)>5){
        summary.bpm=null
        summary.reason='inconsistent'
        summary.reasons={inconsistent:1}
      }
      return {wins,summary:{...summary,recovered:skipped&&!summary.reason,resumed}}
    }
    const reason=rejected?.check.reason||'timing'
    const missing=2-saved.length
    const checks=saved.map(w=>w.check.score)
    if(rejected)wins.push(rejected)
    const score=mean([...checks,...Array(missing).fill(rejected?.check.score||0)])
    return {wins,summary:{bpm:null,quality:Math.round(score*100),reason,
      accepted:saved.length,total:2,reasons:{[reason]:missing},recovered:false,resumed}}
  }
  return {advance,resume,result,get seconds(){return SECTION*saved.length},
    get nextEnd(){return Math.min(ACTIVE_LIMIT,cursor+SECTION*(2-saved.length))},
    get recovering(){return skipped},get sections(){return saved.slice()}}
}

// Reproduce a scan from its timestamped export including camera restarts.
export function replayFingertip(rows,duration){
  const scan=fingertipScan()
  let start=0
  for(const row of rows){
    const run=row.run_start??0
    if(run!==start){
      if(run<start||run>row.t)throw Error('Invalid camera restart')
      if(scan.advance(rows,run))break
      scan.resume(run)
      start=run
    }
  }
  scan.advance(rows,duration)
  return scan.result()
}
