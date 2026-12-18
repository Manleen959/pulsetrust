// Input timestamps are monotonic seconds. Frame data never includes an image.
export const FS = 30, WINDOW = 15, STEP = 5, WARMUP = 5
export const mean = x => x.length ? x.reduce((s,v)=>s+v,0) / x.length : 0
export const sd = x => {const m=mean(x);return Math.sqrt(mean(x.map(v=>(v-m)**2)))}
export function median(x) {
  const a=Array.from(x).sort((a,b)=>a-b), i=a.length>>1
  return a.length ? (a[i]+a[(a.length-1)>>1])/2 : 0
}
export function interpolate(rows, key, start, n=FS*WINDOW) {
  const out=new Float64Array(n)
  let j=0
  for(let i=0;i<n;i++) {
    const t=start+i/FS
    while(j+1<rows.length-1 && rows[j+1].t<t) j++
    const a=rows[j],b=rows[j+1]
    const w=Math.min(1,Math.max(0,(t-a.t)/(b.t-a.t)))
    out[i]=a[key]+w*(b[key]-a[key])
  }
  return out
}
export function relative(x) {
  const sum=new Float64Array(x.length+1)
  x.forEach((v,i)=>sum[i+1]=sum[i]+v)
  return x.map((v,i)=>{
    const a=Math.max(0,i-FS), b=Math.min(x.length,i+FS+1)
    return v/Math.max(5,(sum[b]-sum[a])/(b-a))-1
  })
}
// Overlap-add POS on 1.6 s normalized RGB windows, Wang et al. (2017).
export function pos(r,g,b) {
  const out=new Float64Array(r.length), L=48
  for(let i=0;i<=r.length-L;i++) {
    const [R,G,B]=[r,g,b].map(x=>{const v=x.subarray(i,i+L), m=mean(v);return v.map(c=>c/(m+1e-9))})
    const s=G.map((v,j)=>v-B[j]), q=G.map((v,j)=>v+B[j]-2*R[j])
    const w=sd(s)/(sd(q)+1e-9)
    const h=s.map((v,j)=>v+w*q[j]), m=mean(h)
    for(let j=0;j<L;j++) out[i+j]+=(h[j]-m)/L
  }
  return out
}
// Butterworth high and low biquads, reflected edges, forward and reverse.
function biquad(x,hz,high){
  const k=Math.tan(Math.PI*hz/FS), a=1/(1+Math.SQRT2*k+k*k)
  const b0=(high?1:k*k)*a,b1=(high?-2:2)*b0
  const a1=2*(k*k-1)*a,a2=(1-Math.SQRT2*k+k*k)*a
  let x1=x[0], x2=x1, y1=high?0:x1, y2=y1
  return x.map(v=>{
    const y=b0*v+b1*x1+b0*x2-a1*y1-a2*y2
    x2=x1;x1=v;y2=y1;y1=y
    return y
  })
}
export function filter(x) {
  const n=45, padded=Float64Array.from([...x.slice(1,n+1).reverse(),...x,...x.slice(-n-1,-1).reverse()])
  const pass=y=>biquad(biquad(y,0.7,true),3.5,false)
  const f=pass(pass(padded).reverse()).reverse().slice(n,-n)
  return f.map((v,i)=>(2*v+(f[i-1]??v)+(f[i+1]??v))/4)
}
export function spectrum(x) {
  const n=4096, re=new Float64Array(n), im=new Float64Array(n), m=mean(x)
  x.forEach((v,i)=>re[i]=(v-m)*(.5-.5*Math.cos(2*Math.PI*i/(x.length-1))))
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1
    for(;j&bit;bit>>=1)j^=bit
    j^=bit
    if(i<j)[re[i],re[j]]=[re[j],re[i]]
  }
  for(let len=2;len<=n;len*=2) {
    const h=len>>1
    for(let k=0;k<h;k++) {
      const c=Math.cos(2*Math.PI*k/len), s=-Math.sin(2*Math.PI*k/len)
      for(let i=k;i<n;i+=len){
        const j=i+h, a=re[j]*c-im[j]*s, b=im[j]*c+re[j]*s
        re[j]=re[i]-a; im[j]=im[i]-b; re[i]+=a; im[i]+=b
      }
    }
  }
  const bins=[]
  for(let k=Math.ceil(.7*n/FS);k<=Math.floor(3.5*n/FS);k++)bins.push({bpm:60*k*FS/n,p:re[k]**2+im[k]**2})
  const best=bins.reduce((a,b)=>a.p>=b.p?a:b)
  const side=bins.filter(b=>Math.abs(b.bpm-best.bpm)>8).map(b=>b.p)
  const power=bins.reduce((a,b)=>a+b.p,0)
  return {bpm_b:power>1e-15?best.bpm:0,snr:best.p/(median(side)+1e-12),peak_ratio:best.p/(Math.max(...side)+1e-12), concentration:1-side.reduce((a,b)=>a+b,0)/(power+1e-12)}
}
// Local peak prominence, bounded to 18 samples on each side. A higher
// sample ends the search in that direction. Equal heights can be crossed.
function sideMinimum(x,i,step) {
  let low=x[i]
  for(let j=i+step;j>=0&&j<x.length&&Math.abs(j-i)<=18;j+=step){
    if(x[j]>x[i])break
    low=Math.min(low,x[j])
  }
  return low
}
export function peaks(x) {
  const amp=sd(x), points=[]
  for(let i=2;i<x.length-2;i++){
    if(x[i]<=x[i-1]||x[i]<x[i+1]||x[i]<.12*amp)continue
    const p=x[i]-Math.max(sideMinimum(x,i,-1),sideMinimum(x,i,1))
    if(p<.48*amp)continue
    const t=i+.5*(x[i-1]-x[i+1])/(x[i-1]-2*x[i]+x[i+1])
    const prev=points.at(-1)
    if(prev&&t-prev.t<FS*60/214){if(x[i]<=prev.h)continue;points.pop()}
    points.push({t,h:x[i],p})
  }
  const ibi=points.slice(1).map((p,i)=>(p.t-points[i].t)/FS), mid=median(ibi)
  return {bpm_a:ibi.length>=3?60/mid:0,ibi_sd:sd(ibi),ibi_cv:sd(ibi)/(mean(ibi)+1e-9),
    regularity:ibi.length?ibi.filter(v=>Math.abs(v-mid)<.2*mid).length/ibi.length:0,
    n_beats:points.length,prominence:mean(points.map(p=>p.p))}
}
// Choose from exposure before either estimator runs. A continuous section
// never splices channels or retries a failed estimate on a different channel.
export function signalChannel(rows,mode){
  if(mode==='face')return 'RGB'
  // Only the two candidate channels matter. A lit blue channel can coexist
  // with unusable green. Red still needs its own pixel and signal checks.
  return mean(rows.map(x=>x.g))<6 && mean(rows.map(x=>x.r))>=12 ? 'red' : 'green'
}
export function features(rows,mode,start=rows[0]?.t,channel=signalChannel(rows,mode),seconds=WINDOW){
  if(rows.length<2||rows.some((f,i)=>!['t','r','g','b','white','black'].every(k=>Number.isFinite(f[k]))||(i&&f.t<=rows[i-1].t)))throw Error('Invalid camera samples')
  const dt=rows.slice(1).map((v,i)=>v.t-rows[i].t), period=median(dt)
  const [r,g,b]=['r','g','b'].map(c=>interpolate(rows,c,start,FS*seconds))
  const red=mode==='fingertip'&&channel==='red'
  const redStats=red&&rows.every(v=>v.red_white>=0&&v.red_white<=1&&v.red_black>=0&&
    v.red_black<=1&&Number.isFinite(v.red_region)&&Math.abs(v.red_region)<=1)
  const lum=g.map((v,i)=>(r[i]+2*v+b[i])/4)
  const raw=mode==='face'?pos(r,g,b):relative(red?r:g)
  const signal=filter(raw), amp=sd(signal), a=peaks(signal), sp=spectrum(signal)
  const meanLum=mean(lum)
  const jumps=lum.slice(1).map((v,i)=>Math.abs(v-lum[i])/(meanLum+1))
  const smooth=lum.map((_,i)=>mean(lum.subarray(Math.max(0,i-30),i+31)))
  const mid=(lum.length-1)/2
  const drift=mean(lum.map((v,i)=>v*(i-mid)))*FS*12/(lum.length**2-1)
  const chunks=Array.from({length:seconds},(_,i)=>sd(signal.subarray(i*FS,(i+1)*FS)))
  const f={...a,...sp,agree:a.bpm_a&&sp.bpm_b?Math.abs(a.bpm_a-sp.bpm_b):999,
    amp,white:mean(rows.map(f=>redStats?f.red_white:f.white)),black:mean(rows.map(f=>redStats?f.red_black:f.black)),
    r:mean(r),g:mean(g),b:mean(b),red:Number(red),red_missing:Number(red&&!redStats),
    drift,low:sd(smooth)/(meanLum+1),jump:Math.max(...jumps),spike:Math.max(...chunks)/(median(chunks)+1e-9),
    region:sd(rows.map(f=>red?(f.red_region??0):(f.region??0))),face:Number(mode==='face'),
    fps_mean:1/mean(dt),fps_std:sd(dt.map(v=>1/v)),max_gap:Math.max(...dt,rows[0].t-start,start+seconds-rows.at(-1).t),
    dropped:dt.reduce((s,v)=>s+Math.max(0,Math.round(v/period)-1),0)}
  return {f,signal}
}
export function windows(rows,mode,duration=rows.at(-1)?.t??0) {
  const out=[]
  const channel=signalChannel(rows.filter(f=>f.t>=WARMUP&&f.t<duration),mode)
  for(let t=WARMUP;t+WINDOW<=duration+.001;t+=STEP) {
    const slice=rows.filter(r=>r.t>=t&&r.t<t+WINDOW)
    out.push({start:t,channel,...(slice.length>=2?features(slice,mode,t,channel):{f:null,signal:[]})})
  }
  return out
}
