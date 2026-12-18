import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate} from './sim.js'
import {features,windows} from './signal.js'
import {assess,summarize,predict} from './quality.js'
import {framesCsv} from './export.js'
import {extract} from './camera.js'

for(const mode of ['fingertip','face']){
  const duration=mode==='face'?40:25
  for(const bpm of [50,60,75,120,180])test(mode+' · '+bpm+' BPM with jitter and missing frames',()=>{
    const rows=simulate(mode,bpm).filter((r,i)=>i%29!==0)
    const w=windows(rows,mode,duration)
    assert.equal(w.length,mode==='face'?5:2)
    assert.ok(w.every(a=>a.start>=5&&a.f.dropped>0))
    assert.ok(Math.abs(summarize(w).bpm-bpm)<=2)
  })
  for(const reason of ['weak','timing','clipping','motion'])test(mode+' rejects '+reason,()=>{
    const w=windows(simulate(mode,72,reason),mode,duration)
    const s=summarize(w)
    assert.equal(s.bpm,null);assert.equal(s.reason,reason)
  })
}
test('flat, black and truncated frames fail closed',()=>{
  const frames=simulate().map(r=>({...r,g:60}))
  assert.equal(assess(features(frames.slice(0,450),'fingertip').f).reason,'weak')
  assert.equal(assess(features(frames.slice(0,450).map(r=>({...r,black:.4})),'fingertip').f).reason,'dark')
  assert.equal(summarize(windows(frames.slice(0,300),'fingertip',25)).reason,'timing')
  assert.throws(()=>features([frames[0],frames[0]],'face'))
})
test('model thresholds and persistent vetoes',()=>{
  const f=windows(simulate(),'fingertip',25)[0].f
  const m={base:0,trees:[[0,.5,3,-3]],features:['white'],threshold:.8}
  assert.ok(predict(m,f)>.9)
  assert.equal(assess(f,m).reason,'')
  assert.equal(assess({...f,white:1},m).reason,'clipping')
  assert.equal(assess(f,{...m,base:-5}).reason,'model')
  assert.equal(assess({...f,agree:12},m).reason,'disagreement')
  assert.equal(summarize([{f},{f:null}]).bpm,null)
  assert.equal(summarize([{f},{f:{...f,bpm_a:105,bpm_b:106}}]).reason,'inconsistent')
})
test('numeric export and clipping statistics',()=>{
  const vals=extract([255,255,255,255,0,0,0,255],2)
  assert.equal(vals.white,.5);assert.equal(vals.black,.5)
  assert.equal(framesCsv(simulate().slice(0,2)).split('\r\n')[0],'t,r,g,b,white,black,region,fps')
})
