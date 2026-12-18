export const durationFor = mode=>mode==='face'?40:25
export const cameraError = {
  NotAllowedError:'Camera access was blocked. Allow camera access in your browser settings or open the app in a separate browser tab.',
  NotFoundError:'No camera was found. Connect a camera or try the demo.',
  NotReadableError:'The camera is busy. Close other camera apps and try again.',
  OverconstrainedError:'This camera cannot use the selected settings. Try the other mode.',
  SecurityError:'Camera access needs HTTPS or localhost and a browser that permits camera use.',
  AbortError:'The camera disconnected. Check your camera and try again.'
}
export function extract(pixels, width=64) {
  let r=0,g=0,b=0,white=0,black=0,left=0,right=0
  let redWhite=0,redBlack=0,redBalance=0
  const n=pixels.length/4
  for(let p=0;p<pixels.length;p+=4){
    const R=pixels[p],G=pixels[p+1],B=pixels[p+2]
    r+=R;g+=G;b+=B
    if(G>249||(R>248&&B>248))white++
    if(Math.max(R,G,B)<10)black++
    if(R>249)redWhite++
    if(R<10)redBlack++
    if((p/4)%width<width/2){left+=G;redBalance+=R}
    else{right+=G;redBalance-=R}
  }
  return {r:r/n,g:g/n,b:b/n,white:white/n,black:black/n,region:(left-right)/(g+1),
    red_white:redWhite/n,red_black:redBlack/n,red_region:redBalance/(r+1)}
}
// Receive real frames even when a mobile browser exposes a callback that never fires.
// Timers can poll the video but never manufacture samples from an unchanged image.
export function capture({video,mode,torch,onReady,onFrame,onEnd,onError,onStatus=()=>{},onInterrupt,duration=durationFor(mode),
                         media=navigator.mediaDevices,clock=()=>performance.now()}) {
  const face=mode==='face'
  let stream,track,closed=false,firstAt,lastAt,deadline,watch,request,previousHash
  let path='video',lastMedia,offset,lastT=-1,count=0,lit=false,readErrors=0
  let connectionAt,playAttempt=0
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  const hint=face?'Keep this page in front and retry in Safari.':'Try again with flash off in Settings or open in Safari.'
  function close(){
    if(closed)return
    closed=true
    clearTimeout(deadline);clearTimeout(watch)
    // Stop physical capture first, including pending torch requests.
    stream?.getTracks().forEach(t=>t.stop())
    if(request!=null)video.cancelVideoFrameCallback?.(request)
    video.pause();video.srcObject=null
    window.removeEventListener('pagehide',interrupt)
    document.removeEventListener('visibilitychange',visibility)
    ctx?.clearRect(0,0,64,48)
  }
  function fail(message){if(!closed){close();onError(message)}}
  function interrupt(){
    if(closed)return
    if(!onInterrupt){fail('Scan interrupted. Keep the app in the foreground and try again.');return}
    const elapsed=firstAt==null?0:Math.min(duration,(clock()-firstAt)/1000)
    close()
    onInterrupt(elapsed)
  }
  function visibility(){if(document.hidden)interrupt()}
  function describe(){if(!closed)onStatus({path,lit})}
  function finish(){
    if(closed)return
    if(!onInterrupt&&(count<2||clock()-lastAt>2000)){fail('The video stopped updating. '+hint);return}
    close();onEnd()
  }
  async function light(){
    // Some camera drivers switch on their light without settling this promise.
    // Capture, manual stop and the hard deadline are independent of the driver.
    try{
      if(face||!torch||track.getSettings?.().facingMode==='user'||!track.getCapabilities?.().torch)return
      await track.applyConstraints({advanced:[{torch:true}]})
      if(closed)return
      lit=track.getSettings?.().torch??true
      describe()
    }catch{/* Continue in ambient light. */}
  }
  function sample(meta){
    if(closed||track.muted||video.readyState<2)return
    const w=video.videoWidth,h=video.videoHeight
    if(!(w>0&&h>0))return
    const now=clock()
    if(firstAt!=null&&now-firstAt>=duration*1000){finish();return}
    const size=Math.min(w,h)*(face?.36:.44)
    let pixels
    try {
      ctx.drawImage(video,(w-size)/2,h/2-size*(face?.58:.375),size,size*.75,0,0,64,48)
      pixels=ctx.getImageData(0,0,64,48).data
      readErrors=0
    }catch{
      if(++readErrors>=8)fail('The video is playing but the browser cannot read its pixels. '+hint)
      return
    }
    // Hash the sampled patch rather than retaining the last camera image.
    let hash=2166136261
    for(let i=0;i<pixels.length;i+=4){
      hash=Math.imul(hash^(pixels[i]|pixels[i+1]<<8|pixels[i+2]<<16),16777619)
    }
    if(hash===previousHash)return
    if(firstAt==null){
      firstAt=now
      clearTimeout(deadline)
      deadline=setTimeout(finish,duration*1000)
      onReady(false)
      if(closed)return
      describe()
      void light()
    }
    const elapsed=(now-firstAt)/1000
    // Prefer media timestamps. Fall back to the monotonic clock for zero,
    // repeated, missing or discontinuous timestamps after camera reconfiguration.
    const mt=meta?.mediaTime
    let t=elapsed
    if(Number.isFinite(mt)&&mt>=0){
      if(offset==null)offset=mt-elapsed
      const candidate=mt-offset
      if((lastMedia==null||mt>lastMedia)&&candidate>lastT&&Math.abs(candidate-elapsed)<.1)t=candidate
      else offset=mt-elapsed
      lastMedia=mt
    }
    if(t<=lastT||t>=duration)return
    previousHash=hash;lastAt=now;lastT=t;count++
    onFrame({t,...extract(pixels)})
  }
  function usePolling(){
    if(closed||path==='poll')return
    path='poll'
    if(request!=null)video.cancelVideoFrameCallback?.(request)
    request=null
    describe()
  }
  function schedule(){
    if(closed||path==='poll')return
    if(typeof video.requestVideoFrameCallback!=='function'){usePolling();return}
    try{
      request=video.requestVideoFrameCallback((_,meta)=>{
        request=null
        if(closed||path==='poll')return
        sample(meta)
        schedule()
      })
    }catch{usePolling()}
  }
  function play(){
    playAttempt++
    try{
      Promise.resolve(video.play()).catch(e=>{
        if(closed||count)return
        if(e.name==='NotAllowedError')fail('The browser blocked inline video playback. Open the link in Safari and tap Start measurement again.')
      })
    }catch{fail('Unable to play the camera preview. '+hint)}
  }
  function poll(){
    if(closed)return
    const now=clock()
    if(!count&&now-connectionAt>=6000){
      fail('Camera opened, but the preview never started. Close other camera apps. '+hint);return
    }
    if(count&&now-lastAt>=2500&&onInterrupt&&track.muted){interrupt();return}
    if(count&&now-lastAt>=2500&&!onInterrupt){
      fail('The preview froze after '+count+' frames. Check that the lens is not completely dark. '+hint);return
    }
    if(playAttempt<2&&now-(lastAt??connectionAt)>650&&video.paused)play()
    if(now-(lastAt??connectionAt)>145)usePolling()
    if(path==='poll')sample()
    if(!closed)watch=setTimeout(poll,32)
  }
  async function begin(){
    if(!ctx){fail('This browser cannot sample video. Open the link in Safari or Chrome.');return}
    ctx.canvas.width=64;ctx.canvas.height=48
    if(!media?.getUserMedia){fail(cameraError.SecurityError);return}
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('pagehide',interrupt)
    try{
      const s=await media.getUserMedia({audio:false,video:{facingMode:{ideal:face?'user':'environment'},
        width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}}})
      if(closed||document.hidden){s.getTracks().forEach(t=>t.stop());if(!closed)interrupt();return}
      stream=s
      track=stream.getVideoTracks()[0]
      if(!track||track.readyState==='ended'){fail(cameraError.AbortError);return}
      track.addEventListener('ended',interrupt)
      video.muted=true;video.defaultMuted=true;video.playsInline=true;video.autoplay=true
      video.setAttribute?.('webkit-playsinline','')
      video.srcObject=stream
      connectionAt=clock()
      // Start the watchdog immediately even if play() stays pending.
      play();schedule();poll()
    }catch(e){fail(cameraError[e.name]||'Camera could not start. Check permission and try again.')}
  }
  begin()
  return close
}
