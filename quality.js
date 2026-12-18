import {mean,median} from './signal.js'
import {model as trained} from './model.js'
const forceRules=typeof location!=='undefined'&&new URLSearchParams(location.search).get('gate')==='rules'
const model=trained && !trained.synthetic && !forceRules ? trained : null

export const explanations={
  clipping:'The image was overexposed. Move away from glare or shift your fingertip slightly.',
  dark:'Too little light reached the camera. Try brighter, even lighting.',
  timing:'Camera frames were interrupted. Keep this tab open and close other camera apps.',
  motion:'The signal changed abruptly. Rest your hand and keep the camera still.',
  incomplete:'Red channel details are missing. Try a new scan with the current app.',
  weak:'No clear pulse pattern. Check your position and try again.',
  rhythm:'The camera peaks were unevenly spaced. Keep the camera and contact steady.',
  disagreement:'The two estimates disagreed. Keep the camera steady and try a fresh scan.',
  model:'The trained model found too little evidence for a reliable estimate.',
  inconsistent:'Successive windows disagreed. Keep still throughout a new scan.'
}
export const version=model?.version||'rules-1.3'
export function predict(m,f) {
  if(!m || m.features.some(k=>!Number.isFinite(f[k])))return 0
  let logit=m.base
  for(const root of m.trees) {
    let n=root
    while(Array.isArray(n))n=f[m.features[n[0]]]<=n[1]?n[2]:n[3]
    logit+=n
  }
  return 1/(1+Math.exp(-logit))
}
export function veto(f){
  if(!f)return 'timing'
  const level=f.red?f.r:f.g
  if(f.white>.15||level>248)return 'clipping'
  if(f.black>.20||level<6)return 'dark'
  if(f.fps_mean<12||f.max_gap>.26||f.dropped>80)return 'timing'
  if(f.jump>.085||f.low>.065||Math.abs(f.drift)>2.5||f.region>.045||f.spike>5)return 'motion'
  // Old CSVs can reveal instability but cannot prove red pixels were usable.
  if(f.red_missing)return 'incomplete'
  if(f.amp<.0003||!f.bpm_a||!f.bpm_b||f.n_beats<7)return 'weak'
  if(f.agree>5 || f.bpm_a<40 || f.bpm_a>214)return 'disagreement'
  return ''
}
export function assess(f,m=model){
  let reason=veto(f)
  let score=0
  if(f){
    score=m?predict(m,f):Math.min(1,Math.max(0, .4*f.concentration+.25*f.regularity+.2*Math.max(0,1-f.agree/10)+.15*Math.min(1,f.peak_ratio/4)))
    if(!reason) {
      if(m) {if(score<m.threshold)reason='model'}
      else if(f.snr<3||f.peak_ratio<1.6||f.concentration<.38)reason='weak'
      else if(f.ibi_cv>.24||f.regularity<.7)reason='rhythm'
    }
  }
  return {score:reason?Math.min(score,.49):score,reason,bpm:reason?null:(f.bpm_a+f.bpm_b)/2}
}
export function summarize(wins,m=model) {
  const checks=wins.map(w=>assess(w.f,m))
  const ok=checks.filter(c=>!c.reason), reasons={}
  for(const c of checks)if(c.reason)reasons[c.reason]=(reasons[c.reason]||0)+1
  const bpms=ok.map(c=>c.bpm)
  let reason=''
  if(!checks.length || ok.length<=checks.length/2) reason=Object.keys(reasons).sort((a,b)=>reasons[b]-reasons[a])[0]||'timing'
  else if(Math.max(...bpms)-Math.min(...bpms)>8) reason='inconsistent'
  return {bpm:reason?null:Math.round(median(bpms)),reason,quality:Math.round(mean(checks.map(c=>c.score))*100),accepted:ok.length,total:checks.length,reasons}
}
