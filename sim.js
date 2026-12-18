// Deterministic simulated camera measurements. Never used as a camera fallback.
export function simulate(mode='fingertip', bpm=72, fault='clean', seed=113, seconds=mode==='face'?40:25) {
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const face=mode==='face', frames=[]
  for(let i=0;i<seconds*30;i++){
    const t=(i+(i?(random()-.5)*.2:0))/30
    if(fault==='timing'&&i%120<15)continue
    const phase=2*Math.PI*(bpm/60*t+.025*Math.sin(t*1.9))
    const v=Math.sin(phase)+.23*Math.sin(phase*2-.55)+.08*Math.sin(phase*3)
    const delta=fault==='motion'&&i%89<5?42:0, white=+(fault==='clipping'), noise=(random()-.5)*.14
    const p=fault==='weak'?0:v
    if(fault==='slip'&&t>=15&&t<20){
      frames.push({t,r:3,g:2,b:1,region:0,white:0,black:1})
      continue
    }
    frames.push({t,r:(face?162:213)+.14*p+noise+delta,g:white?253:(face?118:78)+1.08*p+noise+delta,
      b:(face?92:41)+.09*p+delta,region:(random()-.5)*.005,white,black:0})
  }
  return frames
}
