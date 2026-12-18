import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate} from './sim.js'
import {replayFingertip} from './recovery.js'

// Deterministic software test. These are generated waveforms, never clinical data.
test('320 simulated interruptions across rates, frame cadences, slip times and channels',()=>{
  let count=0
  for(const rate of [50,60,72,85,100,120,150,180]){
    for(const fps of [15,17,24,30]){
      for(const [at,len] of [[6.2,2],[11.8,3],[15,5],[18.3,1.5],[23,2]]){
        for(const red of [false,true]){
          let last=-1
          const data=simulate('fingertip',rate,'clean',210+rate,40).filter(r=>{
            const pick=Math.round(r.t*fps)
            if(pick===last)return false
            last=pick
            return true
          }).map(r=>{
            if(r.t>=at&&r.t<at+len)return {...r,r:2,g:1,b:1,black:1,red_black:1,red_white:0,red_region:0}
            return !red?r:{...r,g:.5,b:18,r:123+r.g,red_black:0,red_white:0,red_region:.002}
          })
          const {summary,wins}=replayFingertip(data,40)
          assert.equal(summary.recovered,true)
          assert.ok(Math.abs(summary.bpm-rate)<=1)
          assert.ok(wins.every(w=>w.start+10<=at||w.start>=at+len))
          count++
        }
      }
    }
  }
  assert.equal(count,320)
})
