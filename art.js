// An original parametric wire drawing. No camera data is used in the idle artwork.
export function drawHeart(canvas) {
  const ctx=canvas.getContext('2d')
  canvas.width=840;canvas.height=780
  ctx.scale(3,3);ctx.translate(140,122)
  const point=(t,u)=>{
    const x=111*Math.sin(t)**3, y=-6.95*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))
    const k=Math.sin(u*Math.PI)
    return [x*(1-.93*u)+k*(34*Math.sin(t*2-.32)-21)+u*10,
            y*(1-u*.94)+k*(26*Math.cos(2*t-.7)+23*Math.sin(t-.7))+u*9]
  }
  function loop(u) {
    ctx.beginPath()
    for(let i=0;i<=360;i++){
      const [x,y]=point(i*Math.PI/180,u)
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)
    }
    ctx.closePath()
  }
  loop(0)
  const wash=ctx.createLinearGradient(-80,-80,70,115)
  wash.addColorStop(0,'#ff6176');wash.addColorStop(.32,'#ff2949');wash.addColorStop(.7,'#da0028');wash.addColorStop(1,'#ca0938')
  ctx.fillStyle=wash;ctx.fill()
  ctx.save();ctx.clip()
  for(const [x,y,r,c] of [[-55,-46,80,'#ffc4aca8'],[44,-55,68,'#ff918d9c'],[71,3,53,'#e6002cbf'],[-41,37,69,'#ff2946df'],[21,69,68,'#ac043089']]){
    const g=ctx.createRadialGradient(x,y,2,x,y,r)
    g.addColorStop(0,c);g.addColorStop(1,c.slice(0,7)+'00');ctx.fillStyle=g;ctx.fillRect(-130,-120,260,260)
  }
  // Fine intersecting contour lines wrap around each lobe.
  for(let j=0;j<2;j++){
    ctx.save()
    if(j)ctx.scale(-1,1)
    for(let i=-105;i<108;i++){
      const a=i/96
      ctx.beginPath()
      ctx.moveTo(-146,118*a+16)
      ctx.bezierCurveTo(-89,-83+100*a,-39,-103+146*a,22,34+103*a)
      ctx.bezierCurveTo(61,110+63*a,108,60+56*a,127,-35+117*a)
      ctx.lineWidth=j?.40:.54
      ctx.strokeStyle='rgba(255,246,238,'+(j?.16:.36)+')';ctx.stroke()
    }
    ctx.restore()
  }
  for(let i=0;i<75;i++){
    loop(i/110);ctx.lineWidth=.52
    ctx.strokeStyle='rgba(255,240,224,'+(.49*(1-i/77))+')'
    ctx.stroke()
  }
  ctx.restore()
  loop(0);ctx.lineWidth=1;ctx.strokeStyle='#ff526d';ctx.stroke()
}
export function idleWave(){
  return '<svg viewBox="0 0 680 180" preserveAspectRatio="none" class="wave" aria-hidden="true">'+
    '<defs><linearGradient id="pulse"><stop stop-color="#ff4459" stop-opacity="0"/><stop offset=".15" stop-color="#ff5d6a"/><stop offset=".5" stop-color="#ff2846"/><stop offset=".85" stop-color="#ff5d6a"/><stop offset="1" stop-color="#ff4459" stop-opacity="0"/></linearGradient></defs>'+
    '<path d="M0 95 H42 Q52 95 57 88 T68 93 Q71 95 80 95 L96 95 L104 106 Q106 109 108 100 L118 45 Q120 37 122 48 L132 133 Q134 144 137 132 L144 98 Q145 95 150 95 H161 Q167 95 175 82 Q184 69 194 86 Q199 95 207 95 H442 Q450 95 457 89 Q464 83 469 91 Q472 95 479 95 H496 L505 110 Q507 113 509 102 L520 33 Q522 22 524 35 L536 141 Q538 149 540 136 L549 96 Q550 95 555 95 H569 Q575 95 583 81 Q592 70 600 84 Q608 95 618 95 H680" fill="none" stroke="url(#pulse)" stroke-width="2.25" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>'
}
export function plot(canvas,values){
  const dpr=Math.min(2,window.devicePixelRatio||1)
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  canvas.width=w*dpr;canvas.height=h*dpr
  const c=canvas.getContext('2d')
  c.scale(dpr,dpr)
  const lo=Math.min(...values),hi=Math.max(...values),mid=(hi+lo)/2
  const points=Array.from(values,(v,i)=>[i/Math.max(1,values.length-1)*(w-10)+4,h/2-(v-mid)*h*.78/Math.max(hi-lo,.0007)])
  if(points.length<2)return
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
  c.strokeStyle='#f03049';c.lineWidth=2.35;c.lineJoin='round';c.stroke()
  c.lineTo(w-6,h);c.lineTo(4,h);c.closePath()
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#ff4b643b');g.addColorStop(1,'#ff4b6400')
  c.fillStyle=g;c.fill()
  c.beginPath();c.arc(...points.at(-1),4.2,0,Math.PI*2);c.fillStyle='#ef2846';c.fill()
}

