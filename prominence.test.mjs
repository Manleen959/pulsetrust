import test from 'node:test'
import assert from 'node:assert/strict'
import {peaks,windows} from './signal.js'
import {summarize} from './quality.js'
import {simulate} from './sim.js'

// Synthetic pulses with a small rebound between the main peak and the trough.
// The intervening dip is only .03, even though a deep trough lies beyond it.
function waveform(depth=.03){
  const cycle=[-1,-.7,-.3,.3,1,1.4,1.2,.94,.8,.72,.66,.61,.56,
    .5,.45-depth,.45,.4,.33,.18,-.12,-.3,-.55,-.74,-.88,-.98]
  return Float64Array.from({length:450},(_,i)=>cycle[i%cycle.length])
}
for(const direction of ['forward','reverse']){
  test('a small shoulder cannot borrow the trough beyond a taller peak, '+direction,()=>{
    const x=waveform()
    if(direction==='reverse')x.reverse()
    const result=peaks(x)
    assert.equal(result.n_beats,18)
    assert.ok(Math.abs(result.bpm_a-72)<.01)
    assert.ok(result.ibi_cv<.001)
  })
}
test('a distinct peak with a deep intervening valley is retained',()=>{
  assert.equal(peaks(waveform(1.3)).n_beats,36)
})
test('a sequence of equally high peaks remains detectable',()=>{
  const x=new Float64Array(450)
  for(let i=5;i<450;i+=10)x[i]=1
  const result=peaks(x)
  assert.equal(result.n_beats,45)
  assert.equal(result.bpm_a,180)
})
test('inconsistent timing still withholds a result and caps rejected window scores',()=>{
  const wins=windows(simulate('fingertip',72),'fingertip',25)
  const out=summarize(wins.map(w=>({...w,f:{...w.f,ibi_cv:.25}})))
  assert.equal(out.reason,'rhythm')
  assert.equal(out.accepted,0)
  assert.equal(out.bpm,null)
  assert.equal(out.quality,49)
})
