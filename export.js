import {median} from './signal.js'
export const labelKeys=['session_id','participant_id','phone','mode','lighting','motion','contact','state','ref_bpm','ref_device','ref_start','ref_mid','ref_end']
export function csv(rows,keys) {
  const field=v=>'"'+String(v??'').replaceAll('"','""')+'"'
  return [keys.join(','),...rows.map(row=>keys.map(k=>field(row[k])).join(','))].join('\r\n')+'\r\n'
}
export function download(name,content){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}))
  a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
export function framesCsv(rows,active) {
  const keys=['t','r','g','b','white','black','region','fps']
  if(rows.some(r=>r.red_white!=null))keys.push('red_white','red_black','red_region')
  if(active!=null)keys.push('run_start','active_duration')
  return csv(rows.map((f,i)=>({...f,active_duration:active,fps:i&&f.run_start===rows[i-1].run_start?1/(f.t-rows[i-1].t):null})),keys)
}
export function toLabel(form,session){
  const d=Object.fromEntries(new FormData(form))
  return {...d,session_id:session.id,mode:session.mode,ref_bpm:median([+d.ref_start,+d.ref_mid,+d.ref_end])}
}
