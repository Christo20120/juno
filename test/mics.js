// Lists microphones and how loud each one is right now. Loudness only: nothing is recorded, saved or turned into words.
const { app, BrowserWindow } = require('electron'), path = require('node:path')
app.setPath('userData', path.join(app.getPath('temp'), 'juno-mics'))
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } })
  await w.loadFile(path.join(__dirname, '../ui/overlay.html')).catch(() => {})
  const r = await w.webContents.executeJavaScript(`(async()=>{
    (await navigator.mediaDevices.getUserMedia({audio:true})).getTracks().forEach(t=>t.stop())
    const list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput')
    const test=async(d,clean)=>{try{
      const s=await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:d.deviceId},echoCancellation:clean,noiseSuppression:clean,autoGainControl:clean}})
      const c=new AudioContext({sampleRate:16000});await c.resume();const a=c.createAnalyser();a.fftSize=2048;c.createMediaStreamSource(s).connect(a);const b=new Float32Array(2048);let peak=0,sum=0,n=0
      for(let i=0;i<80;i++){await new Promise(r=>setTimeout(r,100));a.getFloatTimeDomainData(b);for(const v of b){peak=Math.max(peak,Math.abs(v));sum+=v*v;n++}}
      const t=s.getTracks()[0],m=t.muted;t.stop();const db=x=>x?Math.round(20*Math.log10(x))+' dB':'pure silence';return d.label+(clean?' [as Juno hears it]':' [raw]')+' | peak '+db(peak)+', average '+db(Math.sqrt(sum/n))+(m?' | MUTED':'')}catch(e){return d.label+' | '+e.name}}
    return Promise.all(list.flatMap(d=>[test(d,false),test(d,true)]))})()`, true)
  console.log(r.join('\n')); app.exit(0)
}).catch((e) => { console.log(e.message); app.exit(1) })
