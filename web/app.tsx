import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import './app.css'

type Device={id:number,name:string,ip:string,site:string,vendor:string,tags:string}
type Data={role:string,devices:Device[]}
const icons={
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
function App(){
 const [data,set]=useState<Data|null>(null),[loading,load]=useState(true),[busy,lock]=useState(false)
 const [msg,say]=useState(''),[modal,show]=useState(''),[query,search]=useState(''),[site,filter]=useState(''),[page,go]=useState(0)
 async function api(path='devices',method='GET',body?:any,csv=false){
  const res=await fetch('/api/'+path,{method,body:csv?body:JSON.stringify(body),headers:{'Content-Type':csv?'text/csv':'application/json'}})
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
 async function refresh(){set(await api())}
 useEffect(()=>{run(refresh)},[])
 if(loading)return <main>Memuat NMS…</main>
 if(!data)return <div className="login"><form onSubmit={e=>{
  e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget))
  run(async()=>{await api('login','POST',body);await refresh()})
 }}>{brand}<h1>Masuk ke konsol</h1><p>Kelola inventaris jaringan dari satu tempat.</p>
 <label>Nama pengguna<input autoComplete="username" required name="username" placeholder="admin"/></label>
 <label>Password<input type="password" autoComplete="current-password" name="password" required/></label>
 {msg&&<p role="alert">{msg}</p>}<button disabled={busy}>Masuk →</button></form></div>
 const admin=data.role==='admin',all=data.devices
 const sites=[...new Set(all.map(d=>d.site))].sort()
 const rows=all.filter(d=>(!site||d.site===site)&&[d.name,d.ip,d.vendor,d.site,d.tags].join(' ').toLowerCase().includes(query.toLowerCase()))
 const stats=[['server','Perangkat',all.length],['site','Site',sites.length],['box','Vendor',new Set(all.map(d=>d.vendor).filter(Boolean)).size]]
 function open(name:string){say('');show(name)}
 async function submit(form:FormData){
  const csv=modal==='Impor CSV'
  const file=form.get('file') as File
  if(csv&&file.size>1048576)throw Error('Ukuran maksimal 1 MB')
  const result=await api('devices','POST',csv?await file.text():Object.fromEntries(form),csv)
  show('');search('');filter('');await refresh()
  say(result.added+' perangkat ditambahkan · '+result.skipped+' duplikat dilewati')
 }
 return <div className="shell"><aside>{brand}<nav>{['Ringkasan','Inventaris'].map((label,i)=><button key={i} className={page===i?'active':''} onClick={()=>{go(i);search('');filter('');say('')}}><I n={i?'server':'grid'}/>{label}</button>)}</nav>
 <button className="logout" onClick={()=>run(async()=>{await api('logout','POST');set(null);go(0);search('');filter('')})}><I n="exit"/>Keluar</button></aside>
 <main><header><span>Network Operations</span><b><i>{data.role[0].toUpperCase()}</i>{data.role}</b></header>
 <section><div className="row"><h1>{page?'Inventaris perangkat':'Ringkasan jaringan'}</h1>
 {admin&&<div className="actions"><button className="light" onClick={()=>open('Impor CSV')}><I n="up"/>Impor CSV</button><button onClick={()=>open('Tambah perangkat')}><I n="plus"/>Tambah perangkat</button></div>}</div>
 {!page&&<><div className="cards">{stats.map(([icon,label,count])=><article key={label}><i><I n={icon as keyof typeof icons}/></i><div>{label}<strong>{count}</strong></div></article>)}</div>
 <p className="notice"><I n="network"/>Polling belum aktif. Status koneksi dan trafik belum diukur.</p></>}
 {msg&&!modal&&<p role="status">{msg}</p>}
 <div className="panel"><div className="row tools"><h2>Perangkat <em>{rows.length}</em></h2><div className="actions"><div className="search"><I n="search"/><input aria-label="Cari perangkat" placeholder="Cari nama, IP, tag…" value={query} onChange={e=>search(e.target.value)}/></div>
 <select aria-label="Site" value={site} onChange={e=>filter(e.target.value)}><option value="">Semua site</option>{sites.map(s=><option key={s}>{s}</option>)}</select></div></div>
 <div className="scroll"><table><thead><tr>{['Nama','Alamat IP','Site','Vendor','Tag',...(admin?['Aksi']:[])].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map(d=><tr key={d.id}><td><b>{d.name}</b></td><td><code>{d.ip}</code></td><td>{d.site}</td><td>{d.vendor||'—'}</td><td>{d.tags||'—'}</td>{admin&&<td><button className="delete" disabled={busy} aria-label={'Hapus '+d.name} onClick={()=>confirm('Hapus '+d.name+' ('+d.ip+') dari inventaris?')&&run(async()=>{await api('devices','DELETE',{id:d.id});filter('');await refresh()})}><I n="trash"/></button></td>}</tr>)}</tbody></table></div>
 {!rows.length&&<div className="empty"><i><I n="server"/></i><h2>{all.length?'Perangkat tidak ditemukan':'Inventaris masih kosong'}</h2><p>{all.length?'Coba kata kunci atau site lain.':admin?'Tambahkan perangkat pertama atau impor daftar dari CSV.':'Admin belum menambahkan perangkat.'}</p></div>}</div></section></main>
 {modal&&<div className="overlay"><form role="dialog" aria-modal="true" aria-label={modal} onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);run(()=>submit(form))}}><h2>{modal}</h2>
 {modal==='Impor CSV'?<><p>Maksimal 500 baris, 1 MB. Header wajib</p><code>name,ip,site,vendor,tags</code><input required type="file" name="file" accept=".csv" aria-label="CSV"/></>:
 [['name','Nama','edge-01'],['ip','Alamat IP','192.0.2.1'],['site','Site','Jakarta'],['vendor','Vendor (opsional)','Cisco'],['tags','Tag (opsional)','core, wan']].map(([key,label,hint],i)=><label key={key}>{label}<input autoFocus={!i} required={i<3} name={key} placeholder={hint} maxLength={128}/></label>)}
 {msg&&<p role="alert">{msg}</p>}<div className="actions"><button type="button" className="light" disabled={busy} onClick={()=>open('')}>Batal</button><button disabled={busy}>Simpan</button></div></form></div>}</div>
}
createRoot(document.getElementById('root')!).render(<App/>)
