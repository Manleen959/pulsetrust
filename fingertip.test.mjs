import test from 'node:test'
import assert from 'node:assert/strict'
import {extract} from './camera.js'
import {signalChannel,windows} from './signal.js'
import {summarize,assess} from './quality.js'
import {framesCsv} from './export.js'
import {plot} from './art.js'

// Synthetic, low-rate, red-dominant camera. Include normal green during setup.
function redFrames(bpm=84){
  const rows=[]
  for(let i=0;i<400;i++){
    const t=i/16, r=190+1.8*Math.sin(2*Math.PI*bpm*t/60)
    const pixels=new Uint8ClampedArray(64*4)
    for(let j=0;j<64;j++)pixels.set([Math.floor(r+(j%32)/32),t<5?70:j%2,0,255],4*j)
    rows.push({t,...extract(pixels)})
  }
  return rows
}
const scan=rows=>windows(rows,'fingertip',25)
test('typed live signal produces finite canvas coordinates',t=>{
  const before=globalThis.window
  t.after(()=>{if(before===undefined)delete globalThis.window;else globalThis.window=before})
  globalThis.window={devicePixelRatio:2}
  const points=[]
  const ctx={scale(){},beginPath(){},moveTo(...v){points.push(v)},lineTo(...v){points.push(v)},
    stroke(){},closePath(){},createLinearGradient:()=>({addColorStop(){}}),fill(){},arc(){}}
  const signal=scan(redFrames())[0].signal
  plot({clientWidth:300,clientHeight:100,getContext:()=>ctx},signal)
  assert.equal(points.length,signal.length+2)
  assert.ok(points.flat().every(Number.isFinite))
})
for(const bpm of [60,84,120])test('red fingertip at 16 fps, '+bpm+' BPM',()=>{
  const wins=scan(redFrames(bpm))
  assert.ok(wins.every(w=>w.channel==='red'&&w.f.red===1&&w.f.red_missing===0))
  const result=summarize(wins)
  assert.equal(result.accepted,2)
  assert.ok(Math.abs(result.bpm-bpm)<=1)
})
test('blue brightness does not block the red fallback when green is dark',()=>{
  const rows=redFrames(96).map(f=>({...f,b:32+0.1*Math.sin(f.t)}))
  const wins=scan(rows)
  assert.deepEqual(wins.map(w=>w.channel),['red','red'])
  assert.equal(summarize(wins).accepted,2)
  assert.equal(summarize(wins).bpm,96)
  assert.equal(summarize(scan(rows.map(f=>({...f,red_white:.35})))).reason,'clipping')
  assert.equal(summarize(scan(rows.map(f=>({...f,r:195})))).reason,'weak')
  assert.equal(summarize(scan(rows.map(f=>({...f,r:3})))).reason,'dark')
  assert.equal(signalChannel(rows,'face'),'RGB')
})
test('no second attempt on red when green is bright enough but flat',()=>{
  const wins=scan(redFrames().map(r=>({...r,g:28})))
  assert.ok(wins.every(w=>w.channel==='green'))
  assert.equal(summarize(wins).reason,'weak')
  assert.equal(signalChannel(redFrames().slice(100),'face'),'RGB')
  assert.equal(signalChannel([{r:0,g:0,b:0}],'fingertip'),'green')
})
test('use one channel across both windows regardless of different local exposure',()=>{
  const wins=scan(redFrames().map(f=>f.t>=20?{...f,g:40}:f))
  assert.deepEqual(wins.map(w=>w.channel),['green','green'])
  assert.equal(summarize(wins).bpm,null)
})
test('red clipping and patch imbalance are measured independently of green',()=>{
  const p=extract([255,0,0,255,0,0,0,255],2)
  assert.equal(p.white,0)
  assert.equal(p.red_white,.5)
  assert.equal(p.red_black,.5)
  assert.ok(p.red_region>.99)
  assert.equal(p.region,0)
  const rows=redFrames()
  for(const [reason,edit] of [
    ['clipping',()=>({red_white:.2})],['clipping',()=>({r:252})],
    ['dark',()=>({red_black:.3})],['weak',()=>({r:180})],
    ['motion',f=>({red_region:Math.sin(f.t)*.1})],
    ['motion',f=>({r:f.r+(f.t>12&&f.t<12.5?35:0)})]]){
    const result=summarize(scan(rows.map(f=>({...f,...edit(f)}))))
    assert.equal(result.reason,reason)
    assert.equal(result.bpm,null)
  }
})
test('timing, agreement and majority vetoes still apply to red',()=>{
  const rows=redFrames()
  assert.equal(summarize(scan(rows.filter(r=>r.t<13||r.t>=14))).reason,'timing')
  const [w]=scan(rows)
  assert.equal(assess({...w.f,agree:6}).reason,'disagreement')
  assert.equal(summarize([w,{f:null}]).bpm,null)
})
test('CSV keeps per-channel stats, older red-only exports fail closed',()=>{
  const rows=redFrames()
  assert.match(framesCsv(rows).split('\r\n')[0],/,red_white,red_black,red_region$/)
  const old=rows.map(({red_white,red_black,red_region,...rest})=>rest)
  const result=summarize(scan(old))
  assert.equal(result.bpm,null)
  assert.equal(result.reason,'incomplete')
})
