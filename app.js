const ymd=d=>{d=new Date(d);return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const add=(n,b=new Date())=>{const d=new Date(b);d.setDate(d.getDate()+n);return ymd(d)};
const uid=()=>Math.random().toString(36).slice(2,9),T=h=>String(h).padStart(2,'0')+':00',fd=s=>new Date(s+'T00:00').toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
const E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),cap=s=>s[0].toUpperCase()+s.slice(1);
const today=()=>ymd(new Date()),nowH=()=>{const d=new Date();return d.getHours()+d.getMinutes()/60};
let DB,me,page='dashboard',st={};
const $=s=>document.querySelector(s),val=id=>$('#'+id).value;
const P={home:'M3 11l9-8 9 8v10H3z',flask:'M9 3h6M10 3v6L4 20h16L14 9V3',building:'M4 21V4h12v17M16 9h4v12M8 8h4M8 12h4M8 16h4',calendar:'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',plus:'M12 5v14M5 12h14',bell:'M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4',user:'M12 12a4 4 0 100-8 4 4 0 000 8M4 21c0-4 4-6 8-6s8 2 8 6',shield:'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'};
const ic=n=>`<svg class=i viewBox="0 0 24 24"><path d="${P[n]}"/></svg>`;
const fn=id=>DB.fa.find(f=>f.id==id)||{name:'?'},cn=c=>DB.co.find(x=>x.code==c)||{name:'',lect:''},un=id=>DB.us.find(u=>u.id==id)||{name:'Unknown'};
const can={book:()=>['lecturer','rep','admin'].includes(me.role),admin:()=>me.role=='admin'};
const ov=(a,b)=>a.s<b.e&&b.s<a.e,cmp=(a,b)=>a.date.localeCompare(b.date)||a.s-b.s;
const clash=(fac,date,s,e,ex)=>DB.tt.find(t=>t.id!=ex&&t.status!='cancelled'&&t.fac==fac&&t.date==date&&ov(t,{s,e}));
const live=t=>t.status!='cancelled'&&t.date==today()&&t.s<=nowH()&&nowH()<t.e;
const mine=t=>me.role=='student'?me.courses.includes(t.course):me.role=='lecturer'?cn(t.course).lect==me.id:me.role=='admin'||t.dept==me.dept;
const notify=(to,type,text)=>{DB.nt.unshift({id:uid(),to,type,text,at:Date.now()})};
const vis=n=>n.to=='all'||n.to=='user:'+me.id||n.to=='role:'+me.role||(n.to.startsWith('course:')&&(me.courses.includes(n.to.slice(7))||cn(n.to.slice(7)).lect==me.id));
const nu=()=>DB.nt.filter(n=>vis(n)&&!me.read.includes(n.id)).length;
const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const toast=m=>{const t=$('#ts');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2600)};
const md=h=>{const m=$('#md');m.innerHTML=h?`<div class=card>${h}</div>`:'';m.classList.toggle('on',!!h)};

const sess=(t,adm)=>{const c=cn(t.course),x=t.status=='cancelled';return `<div class="row ${x?'x':''}"><div class=tm>${T(t.s)}<br>${T(t.e)}</div><div><b>${t.course}</b> ${E(c.name)}<br><small>${E(fn(t.fac).name)}, ${E(t.dept)}, ${E(un(c.lect).name)}, ${fd(t.date)}</small></div><span class="tag ${t.type}">${cap(t.type)}</span>${x?'<span class="tag cancelled">Cancelled</span>':''}${adm&&can.admin()?`<button class="sm o" onclick="A.edit('${t.id}','tt')">Reschedule</button><button class="sm o" onclick="A.cx('${t.id}')">${x?'Restore':'Cancel'}</button>`:''}</div>`};
const list=a=>a.length?a.map(t=>sess(t)).join(''):'<p class=mut>Nothing scheduled.</p>';
const notes=n=>{const a=DB.nt.filter(vis).slice(0,n);return a.length?a.map(x=>`<div class="row ${me.read.includes(x.id)?'':'new'}"><div class=dot></div><div>${E(x.text)}<br><small>${ago(x.at)}</small></div></div>`).join(''):'<p class=mut>No notifications yet.</p>'};
const fo=sel=>DB.fa.filter(f=>f.active||f.id==sel).map(f=>`<option value="${f.id}" ${f.id==sel?'selected':''}>${E(f.name)} (${f.type=='lab'?'Lab':'Classroom'})</option>`).join('');
const ho=(sel,end)=>Array.from({length:10},(_,i)=>i+(end?9:8)).map(h=>`<option value=${h} ${h==sel?'selected':''}>${T(h)}</option>`).join('');
const bkrow=(b,adm)=>{const c1=b.status=='pending'&&clash(b.fac,b.date,b.s,b.e),c2=b.status=='pending'&&DB.bk.find(x=>x.id!=b.id&&x.status=='pending'&&x.fac==b.fac&&x.date==b.date&&ov(x,b));
return `<div class=row><div class=tm>${fd(b.date)}</div><div><b>${b.course}</b>, ${E(fn(b.fac).name)}<br><small>${T(b.s)} to ${T(b.e)}, ${E(b.dept)}, requested by ${E(un(b.by).name)}<br>${E(b.purpose)}${b.note?'<br>Note: '+E(b.note):''}</small>${c1?`<br><small class=err>Clashes with ${c1.course} (${T(c1.s)} to ${T(c1.e)}) already on the timetable.</small>`:c2?`<br><small class=err>Overlaps another pending request for the same room.</small>`:''}</div><span class="tag ${b.status}">${cap(b.status)}</span>${adm&&b.status=='pending'?`<input id="n_${b.id}" placeholder="Note to requester (optional)"><button class=sm onclick="A.dec('${b.id}','approved')">Approve</button><button class="sm d" onclick="A.dec('${b.id}','rejected')">Reject</button><button class="sm o" onclick="A.edit('${b.id}','bk')">Reschedule</button>`:''}</div>`};

const NV=[['dashboard','Home','home'],['labs','Labs','flask'],['rooms','Classrooms','building'],['timetable','Timetable','calendar'],['book','Book','plus','book'],['notifications','Alerts','bell'],['profile','Profile','user'],['admin','Admin','shield','admin']];
function shell(c){const nav=NV.filter(n=>!n[3]||can[n[3]]()),u=nu(),bd=u?`<b class=bd>${u}</b>`:'';
$('#app').innerHTML=`<aside class=sb><div class=logo>AcadSync<small>Plan • Schedule • Learn</small></div>${nav.map(n=>`<a href="#${n[0]}" class="${page==n[0]?'on':''}">${ic(n[2])}${n[1]=='Alerts'?'Notifications':n[1]}${n[0]=='notifications'?bd:''}</a>`).join('')}<button class=ghost onclick="A.out()">Sign out</button></aside>
<header class=tb><span class=logo>AcadSync</span><span>${can.book()?`<a class=ib href="#book" aria-label="Book">${ic('plus')}</a>`:''}${can.admin()?`<a class=ib href="#admin" aria-label="Admin">${ic('shield')}</a>`:''}<a class=ib href="#profile" aria-label="Profile">${ic('user')}</a></span></header>
<main>${c}</main><nav class=bn>${nav.filter(n=>['dashboard','labs','rooms','timetable','notifications'].includes(n[0])).map(n=>`<a href="#${n[0]}" class="${page==n[0]?'on':''}">${ic(n[2])}${n[1]}</a>`).join('')}</nav>`}

const PG={
dashboard(){const td=today(),up=DB.tt.filter(t=>t.status!='cancelled'&&mine(t)&&(t.date>td||t.date==td&&t.e>nowH())).sort(cmp),fr=ty=>DB.fa.filter(f=>f.type==ty&&f.active&&!DB.tt.some(t=>t.fac==f.id&&live(t))).length;
const cs=me.role=='student'?me.courses.map(cn2c):DB.co.filter(c=>me.role=='lecturer'?c.lect==me.id:me.role=='admin'||c.dept==me.dept);
return `<div class=hero2><h1>Welcome, ${E(me.name.split(' ')[0])}</h1><p>${cap(me.role)}, ${E(me.dept)}<br>${E(me.email)}</p></div>
<div class=g4>${[['Labs free now',fr('lab'),'labs'],['Classrooms free now',fr('room'),'rooms'],['Sessions today',up.filter(t=>t.date==td).length,'timetable'],['Unread alerts',nu(),'notifications']].map(([a,b,h])=>`<a class="card stat" href="#${h}"><b>${b}</b>${a}</a>`).join('')}</div>
<h2>Upcoming lectures</h2>${list(up.filter(t=>t.type=='lecture').slice(0,3))}<h2>Upcoming practicals</h2>${list(up.filter(t=>t.type=='practical').slice(0,3))}
<h2>${me.role=='student'?'Registered courses':'Courses'}</h2><div class=chips>${cs.map(c=>`<span class=chip>${c.code} ${E(c.name)}</span>`).join('')||'<span class=mut>None yet. Add courses in your profile.</span>'}</div>
<h2>Recent updates</h2>${notes(4)}`},
labs:()=>facs('lab'),rooms:()=>facs('room'),
timetable(){const d=st.td||today(),v=st.v||'day',b=new Date(d+'T00:00'),wk=v=='day'?[d]:Array.from({length:7},(_,i)=>add(i-((b.getDay()+6)%7),b));
return `<h1>Timetable</h1><div class=bar><div class=seg><button class="${v=='day'?'on':''}" onclick="st.v='day';go()">Day</button><button class="${v=='week'?'on':''}" onclick="st.v='week';go()">Week</button></div><div class=seg><button onclick="A.nav(-1)">Prev</button><button onclick="st.td=today();go()">Today</button><button onclick="A.nav(1)">Next</button></div><div class=seg><button class="${st.all?'':'on'}" onclick="st.all=0;go()">My sessions</button><button class="${st.all?'on':''}" onclick="st.all=1;go()">All</button></div></div>
${wk.map(x=>{const r=DB.tt.filter(t=>t.date==x&&(st.all||mine(t))).sort(cmp);return `<h3>${fd(x)}</h3>`+(r.length?r.map(t=>sess(t,1)).join(''):'<p class=mut>No sessions.</p>')}).join('')}`},
book(){const p=st.pre||{};st.pre=null;const cs=DB.co.filter(c=>me.role=='admin'||(me.role=='lecturer'?c.lect==me.id:c.dept==me.dept));
return `<h1>Request a booking</h1><div class=card><form onsubmit="return A.req(event)"><label>Facility<select id=bf onchange="A.hint()">${fo(p.fac)}</select></label><label>Date<input id=bd type=date min="${today()}" value="${p.date||today()}" onchange="A.hint()" required></label><div class=two><label>Start<select id=bs onchange="A.hint()">${ho(p.s||8)}</select></label><label>End<select id=be onchange="A.hint()">${ho((p.s||8)+1,1)}</select></label></div><label>Course<select id=bc>${cs.map(c=>`<option value="${c.code}">${c.code} ${E(c.name)}</option>`).join('')}</select></label><label>Purpose<input id=bp placeholder="e.g. Enzyme kinetics practical" required></label><p id=ht class=err></p><button class=pri>Send request</button></form></div>
<h2>My requests</h2>${DB.bk.filter(b=>b.by==me.id).sort((a,b)=>b.at-a.at).map(b=>bkrow(b)).join('')||'<p class=mut>No requests yet.</p>'}`},
notifications(){const td=today(),r=DB.tt.filter(t=>t.status!='cancelled'&&mine(t)&&t.date==td&&t.s>nowH()&&t.s-nowH()<=24);
return `<h1>Notifications</h1><div class=bar><button class=ghost onclick="A.readAll()">Mark all as read</button></div>${r.length?'<h3>Reminders for today</h3>'+r.map(t=>`<div class=row><div class=dot></div><div><b>${t.course}</b> ${t.type} at ${T(t.s)} in ${E(fn(t.fac).name)}</div></div>`).join(''):''}<h3>All updates</h3>${notes(50)}`},
profile(){return `<h1>Profile</h1><div class=card><form onsubmit="return A.prof(event)"><label>Full name<input id=pn value="${E(me.name)}" required></label><label>Email<input value="${E(me.email)}" disabled></label><label>Role and department<input value="${cap(me.role)}, ${E(me.dept)}" disabled></label>${me.role=='student'?'<label>Registered courses</label>'+DB.co.map(c=>`<label class=ck><input type=checkbox name=cc value="${c.code}" ${me.courses.includes(c.code)?'checked':''}>${c.code} ${E(c.name)}</label>`).join(''):''}<p><button class=pri>Save profile</button> <button type=button class=ghost onclick="A.out()">Sign out</button></p></form></div>`},
admin(){const tb=st.tab||'req',pend=DB.bk.filter(b=>b.status=='pending'),T2=[['req',`Requests (${pend.length})`],['con','Conflicts'],['fac','Facilities'],['dep','Departments'],['usr','Users']];
let c='';
if(tb=='req')c=(pend.map(b=>bkrow(b,1)).join('')||'<p class=mut>No pending requests.</p>')+'<h3>Decided</h3>'+DB.bk.filter(b=>b.status!='pending').map(b=>bkrow(b)).join('');
if(tb=='con'){const o=[];pend.forEach(b=>{const c1=clash(b.fac,b.date,b.s,b.e);if(c1)o.push(`${E(un(b.by).name)}'s request for ${E(fn(b.fac).name)} on ${fd(b.date)} (${T(b.s)} to ${T(b.e)}) clashes with ${c1.course} on the timetable.`);pend.forEach(x=>{if(x.id>b.id&&x.fac==b.fac&&x.date==b.date&&ov(x,b))o.push(`Requests for ${b.course} and ${x.course} both want ${E(fn(b.fac).name)} on ${fd(b.date)} at overlapping times.`)})});
DB.tt.forEach((a,i)=>DB.tt.slice(i+1).forEach(b=>{if(a.status!='cancelled'&&b.status!='cancelled'&&a.fac==b.fac&&a.date==b.date&&ov(a,b))o.push(`Timetable: ${a.course} and ${b.course} overlap in ${E(fn(a.fac).name)} on ${fd(a.date)}.`)}));
c=o.length?o.map(x=>`<div class=row><span class="tag no">Conflict</span><div>${x}</div></div>`).join(''):'<p class=okm>No conflicts found.</p>'}
if(tb=='fac')c=`<div class=card><form onsubmit="return A.addF(event)"><div class=two><label>Name<input id=fnm required></label><label>Type<select id=fty><option value=lab>Laboratory</option><option value=room>Classroom</option></select></label></div><div class=two><label>Department<select id=fdp>${[...DB.de,'Shared'].map(d=>`<option>${E(d)}</option>`).join('')}</select></label><label>Capacity<input id=fcp type=number min=1 value=40></label></div><p><button class=pri>Add facility</button></p></form></div><h3>All facilities</h3>`+DB.fa.map(f=>`<div class=row><div><b>${E(f.name)}</b><br><small>${f.type=='lab'?'Laboratory':'Classroom'}, ${E(f.dept)}, capacity ${f.cap}</small></div><div></div><span class="tag ${f.active?'ok':'no'}">${f.active?'In service':'Unavailable'}</span><button class="sm o" onclick="A.fa('${f.id}')">${f.active?'Mark unavailable':'Mark available'}</button></div>`).join('');
if(tb=='dep')c=`<div class=card><form onsubmit="return A.addD(event)"><label>New department<input id=dnm required></label><p><button class=pri>Register department</button></p></form></div><h3>Departments</h3>`+DB.de.map(d=>`<div class=row><b>${E(d)}</b><small>${DB.us.filter(u=>u.dept==d).length} users, ${DB.fa.filter(f=>f.dept==d).length} facilities</small></div>`).join('');
if(tb=='usr')c=DB.us.map(u=>`<div class=row><div><b>${E(u.name)}</b><br><small>${E(u.dept)}</small></div><div></div>${u.id==me.id?'<span class=tag>You</span>':`<select style="width:auto" onchange="A.role('${u.id}',this.value)">${['student','lecturer','technician','rep','admin'].map(r=>`<option ${r==u.role?'selected':''} value=${r}>${r=='rep'?'Course rep':cap(r)}</option>`).join('')}</select><button class="sm ${u.active?'d':'o'}" onclick="A.ua('${u.id}')">${u.active?'Disable':'Enable'}</button>`}</div>`).join('');
return `<h1>Administrator dashboard</h1><div class=tabs>${T2.map(([k,l])=>`<button class="${k==tb?'on':''}" onclick="st.tab='${k}';go()">${l}</button>`).join('')}</div>${c}`}};
const cn2c=c=>({code:c,name:cn(c).name});

function facs(ty){const d=st.fd||today(),isT=d==today();
return `<h1>${ty=='lab'?'Laboratories':'Classrooms'}</h1><div class=bar><label>Date<input type=date value="${d}" onchange="st.fd=this.value;go()"></label><span class=lg><i class=free></i>Available<i class=busy></i>Occupied<i class=pend></i>Requested</span></div><div class=g2>${DB.fa.filter(f=>f.type==ty).map(f=>{
const ss=DB.tt.filter(t=>t.fac==f.id&&t.date==d&&t.status!='cancelled').sort(cmp),pc=DB.ps.filter(b=>b.fac==f.id&&b.date==d);
const s=!f.active?['no','Unavailable']:isT&&ss.some(live)?['wn','Occupied now']:['ok','Available'];
const ch=Array.from({length:10},(_,i)=>8+i).map(h=>{const b=ss.some(t=>t.s<=h&&h<t.e),p=pc.some(x=>x.s<=h&&h<x.e);return !f.active||b?`<span class="chip busy">${T(h)}</span>`:p?`<span class="chip pend">${T(h)}</span>`:can.book()?`<button class="chip free" onclick="A.pre('${f.id}','${d}',${h})">${T(h)}</button>`:`<span class="chip" style="background:var(--okb);color:var(--ok)">${T(h)}</span>`}).join('');
return `<div class=card><div style="display:flex;justify-content:space-between;gap:8px"><b>${E(f.name)}</b><span class="tag ${s[0]}">${s[1]}</span></div><small>${E(f.dept)}, capacity ${f.cap}</small><div class=chips style="margin:10px 0">${ch}</div><small>${ss.length?'Booked: '+ss.map(t=>`${T(t.s)} to ${T(t.e)} ${t.course}`).join('; '):'No sessions booked on this date.'}${pc.length?` (${pc.length} pending request${pc.length>1?'s':''})`:''}</small></div>`}).join('')}</div>`}

let sb;const q=async p=>{const r=await p;if(r.error)throw new Error(r.error.message);return r.data},rpc=(n,a)=>q(sb.rpc(n,a));
const load=async()=>{me=null;const {data:{session}}=await sb.auth.getSession();
const [de,fa,tt]=await Promise.all([q(sb.from('de').select('name').order('name')),q(sb.from('fa').select('*').order('name')),q(sb.from('tt').select('*'))]);
DB={de:de.map(x=>x.name),fa,tt,co:[],us:[],bk:[],ps:[],nt:[]};if(!session)return;
const [co,us,bk,ps,nt]=await Promise.all([q(sb.from('co').select('*')),q(sb.from('profiles').select('id,name,role,dept,active,courses,rd')),q(sb.from('bk').select('*').order('at',{ascending:false})),q(sb.from('pending_slots').select('*')),q(sb.from('nt').select('*').order('at',{ascending:false}).limit(200))]);
const p=us.find(u=>u.id==session.user.id);if(!p||!p.active){await sb.auth.signOut();throw new Error('This account is disabled. Contact the facility coordinator.')}
bk.forEach(b=>b.by=b.by_);nt.forEach(n=>n.to=n.to_);Object.assign(DB,{co,us,bk,ps,nt});me={...p,email:session.user.email,read:p.rd||[],courses:p.courses||[]}};
const act=async(f,m)=>{try{await f();await load();if(m)toast(m);go()}catch(e){toast(e.message)}};
const A={
nav(n){st.td=add(n*(st.v=='week'?7:1),new Date((st.td||today())+'T00:00'));go()},
pre(fac,date,s){st.pre={fac,date,s};location.hash='book'},
async out(){await sb.auth.signOut();await load();location.hash='';go()},
readAll(){act(()=>rpc('mark_read'))},
prof(e){e.preventDefault();act(()=>rpc('update_profile',{p_name:val('pn'),p_courses:[...document.querySelectorAll('[name=cc]:checked')].map(x=>x.value)}),'Profile saved');return false},
hint(){const f=val('bf'),d=val('bd'),s=+val('bs'),en=+val('be'),h=$('#ht');if(!h)return;if(en<=s){h.className='err';h.textContent='End time must be after start time.';return}const c=clash(f,d,s,en);h.className=c?'err':'okm';h.textContent=c?`Not available: ${c.course} is booked ${T(c.s)} to ${T(c.e)}.`:'This slot is free.'},
req(e){e.preventDefault();act(()=>q(sb.from('bk').insert({fac:val('bf'),date:val('bd'),s:+val('bs'),e:+val('be'),course:val('bc'),purpose:val('bp').trim()})),'Request sent');return false},
dec(id,s){act(()=>rpc('decide_booking',{p_id:id,p_status:s,p_note:($('#n_'+id)||{}).value||''}),cap(s))},
edit(id,k){const o=(k=='tt'?DB.tt:DB.bk).find(x=>x.id==id);md(`<h2>${k=='tt'?'Reschedule or change venue':'Reschedule request'}</h2><form onsubmit="return A.sv(event,'${id}','${k}')"><label>Venue<select id=ef>${fo(o.fac)}</select></label><label>Date<input id=ed type=date value="${o.date}" required></label><div class=two><label>Start<select id=es>${ho(o.s)}</select></label><label>End<select id=ee>${ho(o.e,1)}</select></label></div><p id=er class=err></p><button class=pri>Save changes</button> <button type=button class=ghost onclick="md()">Close</button></form>`)},
async sv(e,id,k){e.preventDefault();try{await rpc('reschedule',{p_kind:k,p_id:id,p_fac:val('ef'),p_date:val('ed'),p_s:+val('es'),p_e:+val('ee')});md();await load();toast('Saved');go()}catch(x){$('#er').textContent=x.message}return false},
cx(id){act(()=>rpc('toggle_session',{p_id:id}))},
addF(e){e.preventDefault();act(()=>q(sb.from('fa').insert({name:val('fnm').trim(),type:val('fty'),dept:val('fdp'),cap:+val('fcp')})),'Facility added');return false},
fa(id){act(()=>q(sb.from('fa').update({active:!fn(id).active}).eq('id',id)))},
addD(e){e.preventDefault();act(()=>q(sb.from('de').upsert({name:val('dnm').trim()},{ignoreDuplicates:true})),'Department registered');return false},
role(id,r){act(()=>rpc('admin_set_user',{p_id:id,p_role:r}),'Role updated')},ua(id){act(()=>rpc('admin_set_user',{p_id:id,p_toggle:true}))},
async login(e){e.preventDefault();try{await q(sb.auth.signInWithPassword({email:val('em').trim(),password:val('pw')}));await load();location.hash='';go()}catch(x){$('#er').textContent=/invalid login/i.test(x.message)?'Email or password is incorrect.':x.message}return false},
async reg(e){e.preventDefault();try{const r=await q(sb.auth.signUp({email:val('em').trim(),password:val('pw'),options:{data:{name:val('nm').trim(),role:val('rl'),dept:val('dp')}}}));if(!r.session){$('#er').className='okm';$('#er').textContent='Account created. Confirm your email, then sign in.';return false}await load();location.hash='';go()}catch(x){$('#er').textContent=x.message}return false},
fill(em){$('#em').value=em;$('#pw').value='demo1234'}};

function auth(m){const r=m=='register';return `<div class=auth><a href="#">Back</a><h1>${r?'Create your account':'Sign in to AcadSync'}</h1><div class=card><form onsubmit="return A.${r?'reg':'login'}(event)">${r?`<label>Full name<input id=nm required></label>`:''}<label>Email<input id=em type=email required></label><label>Password<input id=pw type=password required></label>${r?`<label>Role<select id=rl><option value=student>Student</option><option value=lecturer>Lecturer</option><option value=technician>Laboratory technician</option><option value=rep>Course representative</option></select></label><label>Department<select id=dp>${DB.de.map(d=>`<option>${E(d)}</option>`).join('')}</select></label>`:''}<p id=er class=err></p><button class=pri style="width:100%">${r?'Create account':'Sign in'}</button></form><p style="text-align:center">${r?'Have an account? <a href="#login">Sign in</a>':'New here? <a href="#register">Create an account</a>'}</p></div>
${r?'<p class=mut>Coordinator accounts are created by an existing administrator.</p>':`<h3>Demo accounts (password demo1234)</h3><div class=chips>${[['Student','student'],['Lecturer','lecturer'],['Technician','tech'],['Course rep','rep'],['Coordinator','admin']].map(([l,x])=>`<button class=chip onclick="A.fill('${x}@acadsync.edu')">${l}</button>`).join('')}</div>`}</div>`}
function landing(){const d=today();return `<div class=land><div class=logo style="color:var(--nv)">AcadSync</div><h1>Plan. Schedule. Learn.</h1><p class=lead>One place for the Faculty of Basic Medical Sciences to book labs and classrooms, avoid clashes and keep students and lecturers informed.</p><p><a class=pri href="#login">Sign in</a> <a class=ghost href="#register">Create account</a></p>
<h2>Right now in the faculty</h2><div class=g2>${DB.fa.map(f=>{const o=f.active&&DB.tt.some(t=>t.fac==f.id&&live(t));return `<div class=row><div><b>${E(f.name)}</b><br><small>${E(f.dept)}, capacity ${f.cap}</small></div><div></div><span class="tag ${!f.active?'no':o?'wn':'ok'}">${!f.active?'Unavailable':o?'Occupied':'Available'}</span></div>`}).join('')}</div></div>`}

function go(){let h=location.hash.slice(1);md();
if(!me){if(!['login','register'].includes(h))h='';$('#app').innerHTML=h?auth(h):landing();return}
if(!h||['login','register'].includes(h))h=me.role=='admin'?'admin':'dashboard';
if(!PG[h]||(h=='book'&&!can.book())||(h=='admin'&&!can.admin()))h='dashboard';
page=h;shell(PG[h]());if(h=='book')A.hint()}
(async()=>{if(!window.CFG||/YOUR_/.test(CFG.url)){$('#app').innerHTML='<div class=auth><h1>Almost there</h1><p>Add your Supabase URL and anon key to config.js, then reload.</p></div>';return}
sb=window.supabase.createClient(CFG.url,CFG.key);try{await load()}catch(e){DB=DB||{de:[],fa:[],tt:[],ps:[]};me=null;toast(e.message)}go();addEventListener('hashchange',()=>{window.scrollTo(0,0);go()})})();
