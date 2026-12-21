import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import './app.css'

type Sample={at:number,state:string,latency:number|null,loss:number|null,agent:string,uptime:number|null}
type Device={last:number,paused:boolean,enabled:boolean,snmp:boolean,history:Sample[],id:number,name:string,ip:string,site:string,vendor:string,tags:string}
type Data={role:string,devices:Device[]}
const icons={
 refresh:'M20 10a8 8 0 1 0-2 8M20 4v6h-6',
 alert:'M12 3 2 21h20zM12 10v4m0 3v1',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
 edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
 down:'M12 3v13l-5-5M12 16l5-5M3 15v6h18v-6',
 close:'M6 6l12 12M6 18L18 6',
 network:'M2 12h5l3-9 4 18 3-9h5',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 server:'M2 4h20v6H2zM2 14h20v6H2zM6 7h1M6 17h1',
 site:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4l9 5',
 exit:'M10 3H3v18h7M8 12h14l-5-5M22 12l-5 5',
 up:'M12 16V3l-5 5M12 3l5 5M3 15v6h18v-6',
 plus:'M12 4v16M4 12h16',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7'
}
function I({n}:{n:keyof typeof icons}){return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={icons[n]}/></svg>}
const brand=<div className="brand"><i><I n="network"/></i>NMS <small>SYSTEM</small></div>
const labels:Record<string,string>={up:'Up',down:'Down',degraded:'Loss',unknown:'Unknown',pending:'Menunggu',off:'Belum aktif',paused:'Dijeda',stale:'Data lama'}
function state(d:Device){
 if(d.paused)return 'paused'
 if(!d.enabled)return 'off'
 const s=d.history[0]
 if(!s)return d.last?'stale':'pending'
 return Date.now()/1000-s.at>135?'stale':s.state
}
const time=(at:number)=>new Date(at*1000).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour12:false}).replaceAll('.',':')
const fmt=(n:number|null|undefined,unit:string)=>n==null?'—':Number(n.toFixed(2)) + unit
const issue=(d:Device)=>['down','degraded','unknown','stale'].includes(state(d))
const latest=(d:Device)=>['up','down','degraded'].includes(state(d))?d.history[0]:undefined
function agent(d:Device){
 if(!d.snmp||!d.enabled||d.paused)return '—'
 const s=d.history.find(x=>x.agent)
 if(!s)return 'Menunggu'
 if(Date.now()/1000-s.at>630)return 'Data lama'
 if(s.agent!=='ok')return 'Gagal'
 return 'Aktif'
}
function Badge({d}:{d:Device}){return <span className={'badge '+state(d)}>{labels[state(d)]}</span>}
function Sky(){
 return <svg className="sky" viewBox="0 0 600 300" aria-hidden="true">
 <defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1" fill="white" opacity=".35"/></pattern></defs>
 <rect width="600" height="300" fill="url(#dots)"/>
 {[50,92,137,188,245].map(r=><circle key={r} cx="300" cy="150" r={r} fill="none" stroke="white" opacity=".25"/>)}
 {[[80,170],[162,51],[188,251],[404,58],[510,177],[396,249]].map(([x,y],i)=><g key={x}><path d={'M300 150 L'+x+' '+y} stroke="white" strokeDasharray="5 4" opacity=".75"/><circle cx={x} cy={y} r="20" fill="white" opacity=".2"/><circle cx={x} cy={y} r="9" fill={i%2?'#84edff':'white'} stroke="white" strokeWidth="3"/></g>)}
 <circle cx="300" cy="150" r="46" fill="white"/><path d="M264 150h16l10-22 17 46 11-24h18" stroke="#079ade" strokeWidth="6" fill="none" strokeLinejoin="round"/></svg>
}
function Trend({devices}:{devices:Device[]}){
 const [metric,change]=useState<'latency'|'loss'>('latency')
 const now=Math.floor(Date.now()/60000)
 const buckets=Array.from({length:60},()=>({sum:0,n:0}))
 devices.forEach(d=>d.history.forEach(s=>{
  const b=buckets[59-now+Math.floor(s.at/60)],v=s[metric]
  if(b&&v!=null){b.sum+=v;b.n++}
 }))
 const vals=buckets.map(b=>b.n?b.sum/b.n:null)
 const max=metric==='loss'?100:Math.max(1,...vals.map(v=>Math.ceil(v||0)))
 const unit=metric==='loss'?'%':' ms'
 const [point,hover]=useState<number|null>(null)
 const x=(i:number)=>10+680*i/59,y=(v:number)=>140-125*v/max
 const last=point??vals.findLastIndex(v=>v!=null)
 return <div className="panel chart"><div className="row"><h2>Tren 60 menit</h2><div className="switch">{(['latency','loss'] as const).map(k=><button key={k} className={metric===k?'selected':''} onClick={()=>change(k)}>{k==='latency'?'Latensi':'Packet loss'}</button>)}</div></div>
 <p>{last<0?'Rata-rata per menit':time((now-59+last)*60)+' WIB · '+fmt(vals[last],unit)}</p>
 <div className="plot"><svg viewBox="0 0 700 150" preserveAspectRatio="none" onPointerLeave={()=>hover(null)} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();hover(Math.max(0,Math.min(59,Math.round(((e.clientX-r.left)/r.width*700-10)*59/680))))}}>
 {[15,46,78,109,140].map(n=><path key={n} d={'M0 '+n+'H700'} stroke="#d3e6f6" strokeDasharray="5 5"/>)}
 {vals.map((v,i)=>{if(v==null)return null
 const prev=vals[i-1]
 return <g key={i}>{prev!=null&&<><path d={'M'+x(i-1)+' 140V'+y(prev)+'L'+x(i)+' '+y(v)+'V140Z'} fill="#d4f1ff"/><line x1={x(i-1)} y1={y(prev)} x2={x(i)} y2={y(v)} stroke="#048dd8" strokeWidth="3"/></>}<circle cx={x(i)} cy={y(v)} r={i===last?5:2.7} fill="#048dd8"/></g>})}</svg>
 {vals.every(v=>v===null)&&<span>Belum ada sampel {metric==='loss'?'packet loss':'latensi'}</span>}</div>
 <div className="row axis"><span>−59 m</span><span>−30 m</span><span>Sekarang</span></div></div>
}
function exportCSV(rows:Device[]){
 const cell=(s:string)=>'"'+(/^[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"'
 const csv='name,ip,site,vendor,tags\r\n'+rows.map(d=>[d.name,d.ip,d.site,d.vendor,d.tags].map(cell).join(',')).join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='inventaris.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function App(){
 const [data,set]=useState<Data|null>(null),[loading,load]=useState(true),[busy,lock]=useState(false)
 const [msg,say]=useState(''),[modal,show]=useState(''),[query,search]=useState(''),[site,filter]=useState(''),[page,go]=useState(0)
 const [key,select]=useState(0),[status,choose]=useState(''),[updated,stamp]=useState(0),[stale,offline]=useState(false)
 const [visible,more]=useState(false)
 const sequence=React.useRef(0)
 async function api(path='devices',method='GET',body?:any,csv=false){
  const res=await fetch('/api/'+path,{method,body:csv?body:JSON.stringify(body),headers:{'Content-Type':csv?'text/csv':'application/json'},signal:AbortSignal.timeout(15000)})
  if(res.status===401){set(null);show('');if(loading)return null}
  if(!res.ok)throw Error(await res.text())
  return res.json()
 }
 async function run(action:()=>Promise<void>){
  if(busy)return
  say('');lock(true)
  try{await action()}catch(e){say(e instanceof Error?e.message:'Koneksi gagal')}
  finally{lock(false);load(false)}
 }
 async function refresh(){
  const id=++sequence.current
  try{const next=await api();if(id===sequence.current){set(next);stamp(Date.now()/1000);offline(false)}}
  catch(e){offline(true);throw e}
 }
 useEffect(()=>{run(refresh)},[])
 useEffect(()=>{
  if(!data||busy)return
  const timer=setInterval(()=>refresh().catch(()=>{}),30000)
  return ()=>clearInterval(timer)
 },[!!data,busy])
 useEffect(()=>{function esc(e:KeyboardEvent){if(e.key==='Escape'&&!busy&&modal)open('')}
 window.addEventListener('keydown',esc);return ()=>window.removeEventListener('keydown',esc)},[busy,modal])
 if(loading)return <main>Memuat NMS…</main>
 if(!data)return <div className="login"><div className="hero">{brand}<div><small>NETWORK OPERATIONS</small><h1>Pantau jaringan.<br/>Temukan gangguan.</h1><Sky/></div><span>Network Management System · v0.2</span></div><form onSubmit={e=>{
  e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget))
  run(async()=>{await api('login','POST',body);await refresh()})
 }}><i><I n="network"/></i><h1>Masuk ke konsol</h1><p>Gunakan akun NMS untuk melihat jaringan.</p>
 <label>Nama pengguna<input autoComplete="username" required name="username" placeholder="admin"/></label>
 <label>Password<input type={visible?'text':'password'} autoComplete="current-password" name="password" required/></label>
 <label className="check"><input type="checkbox" checked={visible} onChange={()=>more(!visible)}/>Tampilkan password</label>
 {msg&&<p role="alert">{msg}</p>}<button disabled={busy}>Masuk →</button></form></div>
 const admin=data.role==='admin',all=data.devices
 const sites=[...new Set(all.map(d=>d.site))].sort()
 const group=all.filter(d=>!site||d.site===site)
 const problems=(d:Device)=>issue(d)||agent(d)==='Gagal'||agent(d)==='Data lama'
 const rows=group.filter(d=>(page!==2||problems(d))&&(!status||state(d)===status)&&[d.name,d.ip,d.vendor,d.site,d.tags].join(' ').toLowerCase().includes(query.toLowerCase()))
 const detail=all.find(d=>d.id===key),sn=detail?.history.find(s=>s.agent)
 function open(name:string,id=0){say('');show(name);select(id)}
 function navigate(i:number){go(i);search('');filter('');choose('');say('')}
 async function submit(form:FormData){
  if(modal==='Edit perangkat'&&detail){
   await api('devices','PUT',{...Object.fromEntries(form),id:key,ip:detail.ip,paused:form.has('paused')})
   show('');filter('');await refresh();say('Perangkat diperbarui');return
  }
  const csv=modal==='Impor CSV'
  const file=form.get('file') as File
  if(csv&&file.size>1048576)throw Error('Ukuran maksimal 1 MB')
  const result=await api('devices','POST',csv?await file.text():Object.fromEntries(form),csv)
  show('');navigate(1);await refresh()
  say(result.added+' perangkat ditambahkan · '+result.skipped+' duplikat dilewati')
 }
 const pages=['Dashboard','Inventaris','Gangguan']
 const stats=[['','Total perangkat','server'],['up','Up','network'],['degraded','Packet loss','alert'],['down','Down','down']]
 const other=group.filter(d=>!latest(d)).length
 const colors=['#078de1','#12b493','#f5ad39','#ef626c','#cfdfed']
 let start=0
 const segments=[...stats.slice(1).map(([k])=>group.filter(d=>state(d)===k).length),other].map((n,i)=>{
 const a=start;start+=n*100/(group.length||1);return colors[i+1]+' '+a+'% '+start+'%'})
 return <div className="shell"><aside>{brand}<nav>{pages.map((label,i)=><button key={i} className={page===i?'active':''} onClick={()=>navigate(i)}><I n={(['grid','server','alert'] as const)[i]}/>{label}{i===2&&<em>{all.filter(problems).length}</em>}</button>)}</nav>
 <button className="logout" disabled={busy} onClick={()=>run(async()=>{await api('logout','POST');sequence.current++;set(null);navigate(0);more(false)})}><I n="exit"/>Keluar</button></aside>
 <main><header><span>Network Operations</span><div className="actions"><button className="sync" disabled={busy} onClick={()=>run(refresh)}><I n="refresh"/>{time(updated)} WIB</button><b><i>{data.role[0].toUpperCase()}</i>{data.role}</b></div></header>
 <section><div className="row"><div><h1>{['Ringkasan jaringan','Inventaris perangkat','Gangguan aktif'][page]}</h1><p>{page===2?'ICMP bermasalah, data lama, atau SNMP gagal':sites.length+' site · '+new Set(all.map(d=>d.vendor).filter(Boolean)).size+' vendor · Diperbarui tiap 30 detik'}</p></div>
 <div className="actions"><select aria-label="Site" value={site} onChange={e=>filter(e.target.value)}><option value="">Semua site</option>{sites.map(s=><option key={s}>{s}</option>)}</select>
 {admin&&<button onClick={()=>open('Tambah perangkat')}><I n="plus"/>Tambah perangkat</button>}</div></div>
 {stale&&<p role="alert">Koneksi gagal. Menampilkan data terakhir.</p>}
 {page===0&&<><div className="cards">{stats.map(([k,label,icon],i)=><button className={'stat '+k+(status===k?' chosen':'')} key={k} onClick={()=>{choose(k===status?'':k);search('')}}><i><I n={icon as keyof typeof icons}/></i><div>{label}<strong>{i?group.filter(d=>state(d)===k).length:group.length}</strong></div></button>)}</div>
 <div className="charts"><Trend devices={group}/><div className="panel summary"><h2>Status ICMP</h2><div className="distribution"><div className="ring" style={{background:group.length?'conic-gradient('+segments.join(',')+')':'#daebf7'}}><div><strong>{group.length-other}</strong>Terukur</div></div>
 <div>{['Up','Loss','Down','Lainnya'].map((l,i)=><div className="legend" key={l}><span style={{background:colors[i+1]}}/>{l}<b>{i===3?other:group.filter(d=>state(d)===stats[i+1][0]).length}</b></div>)}</div></div></div></div></>}
 {msg&&!modal&&<p role="status">{msg}</p>}
 <div className="panel table"><div className="row tools"><h2>Perangkat <em>{rows.length}</em></h2><div className="actions"><div className="search"><I n="search"/><input aria-label="Cari perangkat" placeholder="Cari nama, IP, tag…" value={query} onChange={e=>search(e.target.value)}/></div>
 <select value={status} aria-label="Status" onChange={e=>choose(e.target.value)}><option value="">Semua status</option>{Object.entries(labels).map(([k,l])=><option value={k} key={k}>{l}</option>)}</select>
 {admin&&<button className="light" onClick={()=>open('Impor CSV')}><I n="up"/>Impor CSV</button>}
 <button className="light" disabled={!rows.length} onClick={()=>exportCSV(rows)}><I n="down"/>Ekspor</button></div></div>
 <div className="scroll"><table><thead><tr>{['Nama & IP','Site','ICMP','Latensi','Loss','SNMP','Terakhir (WIB)',...(admin?['Aksi']:[])].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map(d=><tr key={d.id}><td><button className="link" onClick={()=>open('Detail',d.id)}>{d.name}</button><code>{d.ip}</code></td><td>{d.site}</td><td><Badge d={d}/></td><td>{fmt(latest(d)?.latency,' ms')}</td><td>{fmt(latest(d)?.loss,'%')}</td><td>{agent(d)}</td><td>{d.last?new Date(d.last*1000).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'short',timeStyle:'short'}):'—'}</td>{admin&&<td><div className="actions"><button className="light" aria-label={'Edit '+d.name} onClick={()=>open('Edit perangkat',d.id)}><I n="edit"/></button><button className="light" disabled={busy} aria-label={'Hapus '+d.name} onClick={()=>confirm('Hapus '+d.name+' dan semua sampelnya?')&&run(async()=>{await api('devices','DELETE',{id:d.id});filter('');await refresh()})}><I n="trash"/></button></div></td>}</tr>)}</tbody></table></div>
 {!rows.length&&<div className="empty"><i><I n="server"/></i><h2>{!all.length?'Inventaris masih kosong':page===2?'Tidak ada gangguan yang cocok':'Perangkat tidak ditemukan'}</h2><p>{all.length?'Periksa filter dan status pemantauan.':admin?'Tambahkan perangkat pertama atau impor CSV.':'Admin belum menambahkan perangkat.'}</p></div>}</div>
 {all.some(d=>!d.enabled)&&<p className="note">Belum aktif berarti IP belum diizinkan di NMS_TARGETS pada server. Pilih nama perangkat untuk detail.</p>}</section></main>
 {modal&&<div className="overlay"><form role="dialog" aria-modal="true" aria-label={modal} onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);run(()=>submit(form))}}><div className="row"><h2>{modal==='Detail'?detail?.name:modal}</h2><button type="button" className="light" aria-label="Tutup" onClick={()=>open('')}><I n="close"/></button></div>
 {key&&!detail?<p>Perangkat tidak tersedia.</p>:modal==='Detail'&&detail?<><div className="row"><code>{detail.ip}</code><Badge d={detail}/></div>
 <p>{detail.site} · {detail.vendor||'Tanpa vendor'} · {detail.tags||'Tanpa tag'}</p>
 <Trend devices={[detail]}/><p>SNMP {agent(detail)} · Uptime agen {sn?.uptime!=null?Math.floor(sn.uptime/3600)+' jam '+Math.floor(sn.uptime%3600/60)+' menit':'—'} {sn&&' · '+time(sn.at)+' WIB'}</p>
 <p>{detail.paused?'Polling dijeda oleh admin.':!detail.enabled?'IP belum diizinkan di NMS_TARGETS.':'ICMP tiap menit, 3 paket per sampel. Down berarti tidak ada balasan ICMP.'}</p></>:
 <>{modal==='Impor CSV'?<><p>Maksimal 500 baris, 1 MB. Header wajib</p><code>name,ip,site,vendor,tags</code><input required type="file" name="file" accept=".csv" aria-label="CSV"/></>:
 [['name','Nama','edge-01'],['ip','Alamat IP','192.0.2.1'],['site','Site','Jakarta'],['vendor','Vendor (opsional)','Cisco'],['tags','Tag (opsional)','core, wan']].map(([k,label,hint],i)=><label key={k}>{label}<input autoFocus={!i} required={i<3} name={k} placeholder={hint} maxLength={128} defaultValue={String(detail?.[k as keyof Device]??'')} readOnly={!!detail&&k==='ip'}/></label>)}
 {detail&&<label className="check"><input type="checkbox" name="paused" defaultChecked={detail.paused}/>Jeda monitoring</label>}
 {msg&&<p role="alert">{msg}</p>}<div className="actions"><button type="button" className="light" disabled={busy} onClick={()=>open('')}>Batal</button><button disabled={busy}>Simpan</button></div></>}</form></div>}</div>
}
createRoot(document.getElementById('root')!).render(<App/>)
