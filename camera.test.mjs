import test from 'node:test'
import assert from 'node:assert/strict'
import {capture} from './camera.js'
import {windows} from './signal.js'
import {summarize} from './quality.js'

function device(t,opts={}){
  t.mock.timers.enable({apis:['setTimeout','Date'],now:0})
  const events=new Map(),listeners={
    addEventListener(k,fn){events.set(k,fn)},removeEventListener(k){events.delete(k)}}
  let callback=null,stops=0,light=0,done=0,ready=0,reads=0
  const frames=[],errors=[],statuses=[]
  const track={...listeners,stop(){stops++},getCapabilities(){return {torch:true}},
    applyConstraints(){light++;return opts.pendingTorch?new Promise(()=>{}):Promise.resolve()}}
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]}
  const ctx={canvas:{},clearRect(){},drawImage(){},getImageData(){
    if(opts.unreadable)throw Error('not ready')
    const time=opts.frozen?0:Date.now()/1000
    reads++
    const x=Math.sin(2*Math.PI*1.2*time)
    const data=new Uint8ClampedArray(64*4)
    for(let i=0;i<64;i++){
      data[4*i]=174;data[4*i+1]=88+Math.floor(2*x+i/64);data[4*i+2]=44;data[4*i+3]=255
    }
    return {data}
  }}
  globalThis.document={...listeners,createElement:()=>({getContext:()=>ctx})}
  globalThis.window=listeners
  const video={play(){return opts.playHang?new Promise(()=>{}):Promise.resolve()},pause(){},
    videoWidth:640,videoHeight:480,readyState:opts.notReady?0:4,currentTime:0,
    requestVideoFrameCallback(fn){if(opts.throws)throw Error('unsupported');callback=fn;return 1},
    cancelVideoFrameCallback(){callback=null}}
  if(opts.noCallback)delete video.requestVideoFrameCallback
  const stop=capture({video,mode:opts.mode||'fingertip',torch:true,clock:()=>Date.now(),
    onInterrupt:opts.onInterrupt,duration:opts.duration,
    media:{getUserMedia:async()=>stream},onReady:()=>ready++,onStatus:s=>statuses.push(s),
    onFrame:f=>frames.push(f),onEnd:()=>done++,onError:e=>errors.push(e)})
  const tick=ms=>t.mock.timers.tick(ms)
  function run(ms,cb=false,stuck=false){
    let n=ms
    while(n>0){
      const step=Math.min(n,32)
      tick(step);n-=step
      if(cb&&callback)callback(Date.now(),{mediaTime:stuck?0:Date.now()/1000})
    }
  }
  return {status:()=>({stops,light,done,ready,reads}),stop,run,video,track,frames,errors,statuses,
    event:k=>events.get(k)?.(),tick}
}
async function settle(){for(let i=0;i<6;i++)await Promise.resolve()}
test('recoverable scan releases camera on hide and cannot continue in background',async t=>{
  let paused
  const h=device(t,{onInterrupt:elapsed=>paused=elapsed,duration:40})
  await settle();h.run(16000,true);document.hidden=true;h.event('visibilitychange')
  assert.ok(paused>=15&&paused<=16)
  assert.equal(h.status().stops,1)
  assert.equal(h.video.srcObject,null)
  const count=h.frames.length
  h.run(40000,true)
  assert.equal(h.frames.length,count)
  assert.equal(h.status().done,0)
  assert.deepEqual(h.errors,[])
})
test('a resumed camera stops when its remaining active budget is exhausted',async t=>{
  const h=device(t,{duration:12,onInterrupt:()=>assert.fail('unexpected interruption')})
  await settle();h.run(160);h.run(11999)
  assert.equal(h.status().stops,0)
  h.tick(1)
  assert.equal(h.status().stops,1)
  assert.equal(h.status().done,1)
})
for(const mode of ['face','fingertip']){
  test(mode+' recovers a silent callback with frozen media clock',async t=>{
    const h=device(t,{mode,playHang:true,pendingTorch:true});await settle()
    assert.equal(h.video.playsInline,true);assert.equal(h.video.muted,true)
    h.run(160)
    assert.equal(h.status().ready,1)
    assert.equal(h.status().light,mode==='face'?0:1)
    assert.equal(h.statuses.at(-1).path,'poll')
    const seconds=mode==='face'?40:25
    h.run(seconds*1000-1)
    assert.equal(h.status().stops,0)
    h.tick(1)
    assert.equal(h.status().done,1);assert.equal(h.status().stops,1)
    assert.deepEqual(h.errors,[])
    assert.ok(h.frames.length>seconds*20)
    assert.equal(summarize(windows(h.frames,mode,seconds)).bpm,72)
  })
}
test('repeated mediaTime does not lock out frames',async t=>{
  const h=device(t);await settle();h.run(1600,true,true)
  assert.ok(h.frames.length>35)
  assert.ok(h.frames.every((v,i,a)=>!i||v.t>a[i-1].t))
  h.stop();h.stop()
  assert.equal(h.status().stops,1)
  h.tick(40000);assert.equal(h.status().done,0)
})
test('native callbacks can stall partway through a scan',async t=>{
  const h=device(t);await settle();h.run(1024,true)
  assert.equal(h.statuses.at(-1).path,'video')
  h.run(1500)
  assert.equal(h.statuses.at(-1).path,'poll')
  assert.ok(h.frames.length>55)
  h.stop()
})
test('camera stays off after cancellation before permission',async t=>{
  const h=device(t);h.stop();await settle()
  assert.equal(h.status().stops,1);assert.equal(h.status().light,0)
  h.tick(40000)
  assert.equal(h.status().done,0)
})
test('black or frozen video is never counted repeatedly',async t=>{
  const h=device(t,{frozen:true});await settle();h.run(3100,true)
  assert.equal(h.frames.length,1);assert.equal(h.status().stops,1)
  assert.match(h.errors[0],/froze/);assert.equal(h.status().done,0)
})
test('unusable preview fails early with no torch and countdown',async t=>{
  const h=device(t,{notReady:true});await settle();h.run(6200)
  assert.equal(h.status().ready,0);assert.equal(h.status().light,0)
  assert.match(h.errors[0],/preview never/);assert.equal(h.status().stops,1)
})
test('lack of callback support still samples video',async t=>{
  const h=device(t,{noCallback:true});await settle();h.run(1000)
  assert.ok(h.frames.length>=20);h.stop()
})
test('throwing callback falls back, tab hiding releases camera',async t=>{
  const h=device(t,{throws:true});await settle();h.run(800)
  assert.ok(h.frames.length>12)
  document.hidden=true;h.event('visibilitychange')
  assert.equal(h.status().stops,1);assert.match(h.errors[0],/interrupted/)
  assert.equal(h.video.srcObject,null)
})
test('unreadable canvas fails separately',async t=>{
  const h=device(t,{unreadable:true});await settle();h.run(1000)
  assert.match(h.errors[0],/pixels/);assert.equal(h.status().stops,1)
})
