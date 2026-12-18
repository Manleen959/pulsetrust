import test from 'node:test'
import assert from 'node:assert/strict'
import {fingertipScan,liveIssue,replayFingertip,ACTIVE_LIMIT,RESUME_MS} from './recovery.js'
import {simulate} from './sim.js'
import {framesCsv} from './export.js'

const fixture=(rate=72,fault='clean')=>simulate('fingertip',rate,fault,113,40)
const interrupted=(rows,from,to,edit)=>rows.map(f=>f.t>=from&&f.t<to?{...f,...edit}:f)
const dark={g:0,r:2,b:0,black:1}
function run(rows){
  const scan=fingertipScan()
  for(let tick=1;tick<=400;tick++){
    const now=tick/10
    if(scan.advance(rows.filter(f=>f.t<now),now)){
      const result=scan.result()
      assert.deepEqual(result.summary,replayFingertip(rows,now).summary)
      return {now,...result}
    }
  }
  assert.fail('No hard stop')
}
test('the approved five-second slip keeps the first section and finishes at 30s',()=>{
  const rows=fixture(72,'slip'),scan=fingertipScan()
  assert.equal(scan.advance(rows,15),false)
  assert.equal(scan.seconds,10)
  assert.equal(liveIssue(rows,18),'dark')
  assert.equal(scan.advance(rows,20),false)
  assert.equal(scan.seconds,10)
  assert.equal(scan.nextEnd,30)
  const {now,summary,wins}=run(rows)
  assert.equal(now,30)
  assert.deepEqual(wins.map(w=>w.start),[5,20])
  assert.equal(summary.bpm,72)
  assert.equal(summary.recovered,true)
})
test('steady scans finish at 25s with two disjoint sections',()=>{
  const {now,summary,wins}=run(fixture())
  assert.equal(now,25)
  assert.deepEqual(wins.map(w=>w.start),[5,15])
  assert.equal(summary.recovered,false)
  assert.equal(summary.bpm,72)
})
for(const rate of [50,60,75,90,120,150,180])test('recovers '+rate+' BPM at 15 fps after a short disturbance',()=>{
  const rows=interrupted(fixture(rate),11.1,13.3,{r:249,g:176,b:105}).filter((_,i)=>i%2===0)
  const {summary,wins,now}=run(rows)
  assert.ok(now<=40&&now>25)
  assert.equal(summary.recovered,true)
  assert.ok(Math.abs(summary.bpm-rate)<=2)
  assert.ok(wins.every(w=>w.start>=13.3))
})
test('no interpolation across a lost camera feed',()=>{
  const rows=fixture(84).filter(f=>f.t<=17||f.t>=19)
  const {summary,wins}=run(rows)
  assert.ok(Math.abs(summary.bpm-84)<2)
  assert.equal(wins[0].start,5)
  assert.ok(wins[1].start>=19)
})
test('exposure change permits different channels in separate clean sections',()=>{
  const rows=fixture(90,'slip').map(f=>f.t<20?f:{...f,g:.3,r:f.g+120,red_region:0,red_black:0,red_white:0})
  const {summary,wins}=run(rows)
  assert.deepEqual(wins.map(w=>w.channel),['green','red'])
  assert.ok(Math.abs(summary.bpm-90)<=1)
})
test('early movement, overexposure and a later slip never reuse overlapping data',()=>{
  const rows=interrupted(interrupted(fixture(),6.1,7.4,{g:254,white:1}),20.2,21.4,dark)
  const {wins,summary}=run(rows)
  assert.equal(summary.bpm,72)
  assert.ok(wins[0].start>=7.4)
  assert.ok(wins[1].start>=21.4)
})
test('conflicting clean rates stop immediately rather than searching for another pair',()=>{
  const b=fixture(110)
  const {summary,now}=run(fixture(70).map((r,i)=>r.t>=15&&r.t<25?b[i]:r))
  assert.equal(summary.reason,'inconsistent')
  assert.equal(summary.bpm,null)
  assert.equal(now,25)
})
test('one section alone cannot produce a rate, including at the 40s limit',()=>{
  const {now,summary}=run(interrupted(fixture(),15,40,dark))
  assert.equal(now,40)
  assert.equal(summary.bpm,null)
  assert.equal(summary.accepted,1)
})
for(const fault of ['timing','clipping','weak','motion'])test('sustained '+fault+' fails closed at the deadline',()=>{
  const {summary,now}=run(fixture(72,fault))
  assert.equal(now,ACTIVE_LIMIT)
  assert.equal(summary.bpm,null)
  assert.equal(summary.recovered,false)
})
test('a restart preserves a complete section, rejects a partial one, and replays exactly',()=>{
  assert.equal(RESUME_MS,30000)
  for(const at of [10,17]){
    const rows=fixture().map(f=>({...f,run_start:f.t>=at?at:0}))
    const live=fingertipScan()
    live.advance(rows,at)
    assert.equal(live.seconds,at===10?0:10)
    live.resume(at)
    const end=at+2+(at===10?20:10)
    assert.equal(live.advance(rows,end-.01),false)
    assert.equal(live.advance(rows,end),true)
    const {wins,summary}=live.result()
    assert.equal(summary.bpm,72)
    assert.equal(summary.resumed,true)
    assert.deepEqual(wins.map(w=>w.start),at===10?[12,22]:[5,19])
    assert.deepEqual(summary,replayFingertip(rows,end).summary)
    assert.match(framesCsv(rows,end).split('\r\n')[0],/run_start,active_duration$/)
  }
})
