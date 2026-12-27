import React,{useState as state,useEffect as effect} from 'react'
import {createRoot} from 'react-dom/client'
import {Blocks,Search,ArrowRight,CalendarDays,LayoutGrid,LogOut,ScanLine,ChartColumn,History,Users,MapPin,Microscope,Projector,Presentation,Volleyball,Armchair,Box,Plus,X,ChevronLeft,ChevronRight,Pencil,Settings2,Clock,TicketCheck} from 'lucide-react'
import './styles.css'
type User={name:string,email:string,role:string}
type Resource={id:number,name:string,category:string,capacity:number,location:string,busy?:string,active:boolean,total:string}
type Range={starts:string,ends:string}
type Booking=Range&{id:number,name:string,email:string,location:string,status:string,checked:string}
const icons={Laboratory:Microscope,Equipment:Projector,Sports:Volleyball,'Seminar hall':Presentation,'Meeting room':Armchair,Other:Box}
const categories=Object.keys(icons)
const fmt=(d:string)=>new Date(d).toLocaleString([],{dateStyle:'medium',timeStyle:'short'})
const time=(d:string)=>new Date(d).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
function local(d:Date){return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
async function api(path:string,body?:unknown){
 const r=await fetch('/api/'+path,body?{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{})
 const data=await r.json()
 if(!r.ok){if(r.status===401&&path!=='login')setUser(null);throw Error(data.error)}
 return data
}
let setUser:(u:User|null)=>void
function Brand(){return <div className="brand"><Blocks size={30}/> CampusGrid</div>}
function Login(){
 const [register,toggle]=state(false),[error,fail]=state(''),[busy,set]=state(false)
 return <main className="login"><section><Brand/><div><small>YOUR CAMPUS · ONE CALENDAR</small><h1>Find a space.<br/>Make it yours.</h1><p>Reserve labs, equipment, meeting rooms and courts across campus.</p></div><Campus/></section>
 <form onSubmit={async e=>{e.preventDefault();set(true);try{setUser(await api(register?'register':'login',Object.fromEntries(new FormData(e.currentTarget))))}catch(e){fail(String(e))}finally{set(false)}}}>
 <h2>{register?'Create account':'Welcome back'}</h2><p>{register?'Register for student access.':'Sign in to your campus workspace.'}</p>
 {register&&<label>Full name<input name="name" minLength={2} required autoComplete="name"/></label>}
 <label>Email address<input type="email" name="email" placeholder="you@campus.edu" required autoComplete="email"/></label>
 <label>Password<input type="password" name="password" placeholder="At least 12 characters" minLength={12} maxLength={128} required autoComplete={register?'new-password':'current-password'}/></label>
 {error&&<p role="alert">{error}</p>}<button className="primary w-full" disabled={busy}>{register?'Create account':'Sign in'}<ArrowRight size={18}/></button>
 <button type="button" className="link w-full" onClick={()=>{toggle(!register);fail('')}}>{register?'Already registered? Sign in':'New here? Create account'}</button></form></main>
}
function Campus(){return <svg className="campus" viewBox="0 0 660 265" aria-hidden="true">
 <circle cx="480" cy="124" r="112" fill="#ffcf85"/><path fill="#668af8" d="M0 180L155 127L341 196L660 100V265H0Z"/>
 {[20,432].map(x=><g key={x} transform={'translate('+x+' 130)'}><rect width="203" height="135" fill="#e4edff"/>{Array.from({length:14},(_,i)=><rect key={i} width="15" height="34" x={12+i%7*27} y={17+Math.floor(i/7)*53} fill="#3655bb"/>)}</g>)}
 <path fill="#fff7e8" d="M190 265V92L329 21L470 92V265Z"/><path fill="#223b91" d="M172 98L329 14L488 98Z"/><circle cx="330" cy="65" r="17" fill="white"/><path d="M330 54V65L338 69" stroke="#17265a" strokeWidth="3" fill="none"/>
 {[212,254,296,338,380,422].map(x=><rect key={x} x={x} y="112" width="26" height="130" fill="#3655bb"/>)}
 <path stroke="white" strokeWidth="12" d="M180 244H480M164 260H496"/>
 {[38,119,550,620].map(x=><g key={x}><ellipse cx={x} cy="194" rx="33" ry={x%2?47:67} fill="#45caba"/><path stroke="#173c71" strokeWidth="5" d={'M'+x+' 265v-80'}/></g>)}</svg>}
function App(){
 const [user,update]=state<User|null>(),[offline,setOffline]=state(false)
 setUser=update
 effect(()=>{api('me').then(update).catch(()=>{update(u=>{if(u===undefined)setOffline(true);return u})})},[])
 return user?<Dashboard user={user}/>:user===null?<Login/>:<div className="p-10">{offline?'Connection failed. Reload to retry.':'Loading…'}</div>
}
function Dashboard({user}:{user:User}){
 const admin=user.role==='admin',staff=user.role!=='student'
 const [tab,go]=state('Explore'),[page,paginate]=state(1),[search,find]=state(''),[category,filter]=state('')
 const [resources,list]=state<Resource[]>([]),[bookings,book]=state<Booking[]>([]),[report,show]=state<any[]>([])
 const [selected,select]=state<Resource>(),[edit,modify]=state<Partial<Resource>>(),[pass,display]=state<{url:string,secret:string,deadline:string}>()
 const [message,say]=state(''),[rev,refresh]=state(0),[live,online]=state(false)
 const reload=()=>refresh(n=>n+1)
 const error=(e:unknown)=>say(String(e))
 effect(()=>{
 let closed=false,ws:WebSocket,timer:number
 function connect(){
 ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/live')
 ws.onopen=()=>{online(true);reload()}
 ws.onmessage=reload
 ws.onclose=()=>{online(false);if(!closed)timer=window.setTimeout(connect,4000)}
 }
 connect()
 const poll=setInterval(reload,30000)
 return ()=>{closed=true;ws.close();clearInterval(timer);clearInterval(poll)}
 },[])
 effect(()=>{if(message){const timer=setTimeout(()=>say(''),5000);return()=>clearTimeout(timer)}},[message])
 const manage=tab==='Resources'
 effect(()=>{
 let active=true
 const timer=setTimeout(async()=>{
 try{
 if(tab==='Explore'||manage){
 const rows=await api('resources?'+new URLSearchParams({page:String(page),search,category,all:manage?'yes':'no'}))
 if(active)list(rows)
 }
 if(['Explore','My bookings','All bookings'].includes(tab)){
 const rows=await api('bookings?all='+(tab==='All bookings'?'yes':'no'))
 if(active)book(rows)
 }
 if(tab==='Analytics'||tab==='Audit log'){
 const rows=await api(tab==='Analytics'?'analytics':'audit')
 if(active)show(rows)
 }
 }catch(e){if(active)error(e)}
 },120)
 return()=>{active=false;clearTimeout(timer)}
 },[tab,page,category,search,rev])
 const nav:Record<string,typeof LayoutGrid>={'Explore':LayoutGrid,'My bookings':CalendarDays}
 if(staff)nav['Check-in']=ScanLine
 if(admin)Object.assign(nav,{'Resources':Settings2,'All bookings':TicketCheck,Analytics:ChartColumn,'Audit log':History})
 function navigate(t:string){go(t);show([]);book([]);list([]);filter('');find('');paginate(1)}
 const upcoming=bookings.filter(b=>b.status==='confirmed'&&Date.parse(b.ends)>Date.now())
 const next=upcoming[0]
 return <div className="shell"><aside><Brand/><nav>{Object.entries(nav).map(([t,Icon])=><button key={t} className={tab===t?'active':''} onClick={()=>navigate(t)}><Icon size={19}/>{t}</button>)}</nav>
 <button className="logout" onClick={()=>api('logout',{}).then(()=>setUser(null)).catch(error)}><LogOut size={18}/> Sign out</button></aside>
 <main className="content"><header><span className={'status '+(live?'':'off')}>{live?'Live updates':'Reconnecting'}</span><div className="flex items-center gap-3"><div className="text-right"><strong>{user.name}</strong><p className="capitalize">{user.role}</p></div><b className="avatar">{user.name[0].toUpperCase()}</b></div></header>
 <article><div className="row"><div><small>{new Date().toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'})}</small><h2>{tab==='Explore'?'Hello, '+user.name.split(' ')[0]:tab}</h2></div>
 {manage&&<button className="primary" onClick={()=>modify({})}><Plus/> Add resource</button>}</div>
 {tab==='Explore'&&<div className="banner"><div><small>UP NEXT · {upcoming.length} UPCOMING</small><h3>{next?next.name:'Your calendar is clear'}</h3><p>{next?fmt(next.starts)+' · '+next.location:'Choose a resource below to reserve your first slot.'}</p></div><button onClick={()=>navigate('My bookings')}>My bookings <ArrowRight size={16}/></button></div>}
 {(manage||tab==='Explore')&&<>
 <div className="row tools"><h3>{manage?'Catalog':'Find a resource'}</h3><div className="flex gap-2 flex-wrap"><label className="search"><Search size={17}/><input aria-label="Search" placeholder="Search name or location" value={search} onChange={e=>{find(e.target.value);paginate(1)}}/></label>
 <select aria-label="Category" value={category} onChange={e=>{filter(e.target.value);paginate(1)}}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div></div>
 <div className="cards">{resources.map(x=>{
 const Icon=icons[x.category as keyof typeof icons]||Box
 return <button className="card" key={x.id} onClick={()=>manage?modify(x):select(x)}><div className="row"><i className={'icon c'+categories.indexOf(x.category)}><Icon/></i><span className={'status '+(!x.active||x.busy?'off':'')}>{!x.active?'Archived':x.busy?'Busy until '+time(x.busy):'Available now'}</span></div><small>{x.category}</small><h3>{x.name}</h3><p><MapPin/>{x.location}</p><div className="row foot"><p><Users/>Capacity {x.capacity}</p>{manage?<Pencil/>:<ArrowRight/>}</div></button>})}</div>
 {!resources.length&&<p>No matching resources.</p>}
 <div className="pager"><button aria-label="Previous" disabled={page===1} onClick={()=>paginate(page-1)}><ChevronLeft/></button>{page} / {Math.max(1,Math.ceil(Number(resources[0]?.total||0)/6))}<button aria-label="Next" disabled={page*6>=Number(resources[0]?.total||0)} onClick={()=>paginate(page+1)}><ChevronRight/></button></div></>}
 {tab.endsWith('bookings')&&<div className="stack">{!bookings.length&&<p>No reservations yet.</p>}{bookings.map(b=>{
 const active=Date.parse(b.ends)>Date.now()&&!b.checked&&['confirmed','waiting'].includes(b.status)
 return <section key={b.id} className="panel row"><div><small>#{b.id} · {b.checked?'Checked in':!active&&b.status==='confirmed'?'Completed':b.status}</small><h3>{b.name}</h3><p>{fmt(b.starts)} – {fmt(b.ends)}</p><p>{b.location} · {b.email}</p></div>
 {active&&<div className="flex gap-2">{b.email===user.email&&b.status==='confirmed'&&<button className="primary" onClick={async()=>{try{const p=await api('bookings/'+b.id+'/pass',{});display({...p,url:await (await import('qrcode')).toDataURL(p.secret,{width:300})})}catch(e){error(e)}}}>Get QR pass</button>}
 <button className="outline" onClick={()=>confirm('Cancel booking #'+b.id+'?')&&api('bookings/'+b.id+'/cancel',{}).then(reload).catch(error)}>Cancel</button></div>}</section>})}</div>}
 {tab==='Check-in'&&<Scanner/>}
 {tab==='Analytics'&&<div className="stack"><p>Reserved hours over the past 30 days · 720 hours per resource</p>{report.map(x=><div className="panel" key={x.name}><div className="row"><strong>{x.name}</strong>{x.hours} h · {(x.hours/7.2).toFixed(2)}%</div><progress max={720} value={x.hours}/><p>{x.bookings} bookings · {x.visits} check-ins</p></div>)}</div>}
 {tab==='Audit log'&&<div className="stack">{report.map(x=><section className="panel" key={x.id}><strong>{x.action} · {x.email}</strong><p>{fmt(x.created)}</p><code>{JSON.stringify(x.detail)}</code></section>)}</div>}
 </article></main>
 {selected&&<Modal close={()=>select(undefined)} title={selected.name}><Calendar resource={selected} rev={rev} done={s=>{select(undefined);say(s);reload()}}/></Modal>}
 {edit&&<Modal title={edit.name||'New resource'} close={()=>modify(undefined)}><Editor data={edit} done={()=>{modify(undefined);reload()}}/></Modal>}
 {pass&&<Modal title="Check-in pass" close={()=>display(undefined)}><img className="mx-auto" src={pass.url} alt="Single-use ticket"/><p>Show staff before {time(pass.deadline)}. This code works once.</p><button className="outline mt-3" onClick={()=>navigator.clipboard.writeText(pass.secret).then(()=>say('Copied')).catch(error)}>Copy code</button></Modal>}
 {message&&<button role="status" className="toast" onClick={()=>say('')}>{message}<X size={16}/></button>}</div>
}
function Modal({title,children,close}:{title:string,children:React.ReactNode,close:()=>void}){
 effect(()=>{const handler=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[])
 return <div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&close()}><section role="dialog" aria-modal="true" aria-label={title} className="modal"><div className="row"><h3>{title}</h3><button aria-label="Close" onClick={close}><X/></button></div>{children}</section></div>
}
function Calendar({resource,rev,done}:{resource:Resource,rev:number,done:(s:string)=>void}){
 const initial=new Date(Math.ceil((Date.now()+60000)/1800000)*1800000)
 const [day,date]=state(local(initial)),[start,set]=state(initial.toTimeString().slice(0,5)),[duration,length]=state(60),[busy,list]=state<Range[]>([]),[error,fail]=state(''),[pending,send]=state(false)
 const begins=new Date(day+'T'+start),ends=new Date(+begins+duration*60000)
 const occupied=busy.some(b=>Date.parse(b.starts)<+ends&&Date.parse(b.ends)>+begins)
 const midnight=new Date(day+'T00:00')
 function offset(i:number){const d=new Date(midnight);d.setDate(d.getDate()+i);return d}
 effect(()=>{
 let current=true
 const fetchDay=async()=>{
 const ranges:Range[]=[]
 for(let from=+midnight;from<+offset(1);from+=86400000){
 const query=new URLSearchParams({rid:String(resource.id),starts:new Date(from).toISOString(),ends:new Date(Math.min(from+86400000,+offset(1))).toISOString()})
 ranges.push(...await api('availability?'+query))
 }
 if(current)list(ranges)
 }
 fetchDay().catch(e=>fail(String(e)))
 return()=>{current=false}
 },[day,rev])
 return <form onSubmit={async e=>{e.preventDefault();send(true);try{
 const b=await api('bookings',{rid:resource.id,starts:begins.toISOString(),ends:ends.toISOString(),wait:occupied})
 done(b.status==='confirmed'?'Reservation confirmed':'Added to waiting list')
 }catch(e){fail(String(e))}finally{send(false)}}}>
 <p>{resource.location} · Capacity {resource.capacity}</p>
 <label>Reservation date<input type="date" min={local(new Date())} value={day} onChange={e=>{if(e.target.value)date(e.target.value)}}/></label>
 <div className="days">{Array.from({length:7},(_,i)=><button type="button" key={i} className={i===0?'active':''} onClick={()=>date(local(offset(i)))}>{offset(i).toLocaleDateString([],{weekday:'short'})}<strong>{offset(i).getDate()}</strong></button>)}</div>
 <p><Clock/> {busy.length?'Reserved times':'No reserved times for this day'}</p>
 {busy.map(b=><button className="busy" type="button" key={b.starts} onClick={()=>set(new Date(Math.max(+midnight,Date.parse(b.starts))).toTimeString().slice(0,5))}>{time(b.starts)} – {time(b.ends)}</button>)}
 <div className="grid grid-cols-2 gap-3"><label>Start time<input type="time" value={start} required onChange={e=>set(e.target.value)}/></label><label>Duration<select value={duration} onChange={e=>length(Number(e.target.value))}>{[30,60,90,120,180,240].map(n=><option key={n} value={n}>{n} min</option>)}</select></label></div>
 <p>Ends {isNaN(+ends)?'—':fmt(ends.toISOString())} · Local time</p>
 {error&&<p role="alert">{error}</p>}
 <button className="primary w-full mt-5" disabled={pending||+begins<=Date.now()||+ends>+offset(1)}>{+begins<=Date.now()?'Select a future time':+ends>+offset(1)?'Choose a shorter slot':occupied?'Join waiting list':'Confirm booking'}<ArrowRight size={18}/></button></form>
}
function Editor({data,done}:{data:Partial<Resource>,done:()=>void}){
 const [error,fail]=state('')
 return <form onSubmit={async e=>{e.preventDefault();const form=new FormData(e.currentTarget);try{await api('resources'+(data.id?'/'+data.id:''),{...Object.fromEntries(form),active:form.has('active')});done()}catch(e){fail(String(e))}}}>
 <label>Name<input name="name" required defaultValue={data.name}/></label><label>Category<select name="category" defaultValue={data.category}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Location<input name="location" defaultValue={data.location} required/></label><label>Capacity<input name="capacity" type="number" min="1" defaultValue={data.capacity||1} required/></label><label><input type="checkbox" name="active" defaultChecked={data.active??true}/> Active</label>{error&&<p role="alert">{error}</p>}<button className="primary">Save resource</button></form>
}
function Scanner(){
 const [secret,set]=state(''),[msg,say]=state(''),[camera,open]=state(false)
 async function verify(code:string){open(false);try{const b=await api('check-in',{secret:code});say('Checked in · Booking #'+b.id);set('')}catch(e){say(String(e))}}
 effect(()=>{
 if(!camera)return
 let stopped=false,controls:{stop:()=>void}|undefined
 import('@zxing/browser').then(async({BrowserQRCodeReader})=>{
 if(stopped)return
 controls=await new BrowserQRCodeReader().decodeFromVideoDevice(undefined,'camera',(result,_,c)=>{if(result&&!stopped){stopped=true;c.stop();verify(result.getText())}})
 if(stopped)controls.stop()
 }).catch(()=>{say('Camera unavailable. Paste the pass code below.');open(false)})
 return()=>{stopped=true;controls?.stop()}
 },[camera])
 return <section className="panel max-w-lg"><video hidden={!camera} id="camera"/><button className="primary" onClick={()=>open(!camera)}>{camera?'Stop camera':'Scan QR code'}</button><label>Single-use pass code<input value={secret} onChange={e=>set(e.target.value)}/></label><button className="outline" onClick={()=>verify(secret)}>Check in</button><p role="status">{msg}</p></section>
}
createRoot(document.getElementById('root')!).render(<App/>)
