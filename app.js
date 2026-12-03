import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const KEY='studyflow_data_v2', themes=[['soft','Soft lavender','Light'],['ocean','Ocean breeze','Light'],['forest','Forest','Light'],['sunset','Sunset','Light'],['rose','Rose','Light'],['mono','Minimal mono','Light'],['citrus','Citrus','Light'],['lavender','Dreamy lavender','Light'],['mint','Fresh mint','Light'],['sky','Clear sky','Light'],['sand','Desert sand','Light'],['latte','Café latte','Light'],['coral','Coral pop','Light'],['indigo','Indigo paper','Light'],['sage','Quiet sage','Light'],['teal','Deep teal','Light'],['terracotta','Terracotta','Light'],['midnight','Midnight','Dark'],['obsidian','Obsidian','Dark'],['nord','Nord frost','Dark'],['dracula','Dracula','Dark'],['tokyo','Tokyo night','Dark'],['cyber','Cyberpunk','Dark'],['emerald','Emerald night','Dark'],['ember','Ember glow','Dark'],['rosewood','Rosewood','Dark'],['deepsea','Deep sea','Dark'],['slate','Slate','Dark'],['mocha','Mocha','Dark'],['amoled','AMOLED black','Dark']], palette=['#7566e8','#29a889','#e58b57','#d66d9a','#4199b5','#9b7acb','#8c9b43'];
const cfg=window.STUDYFLOW_CONFIG||{};let supabase=null,user=null,data=fresh(),activeNote=null,charts={},timer={running:false,remaining:1500,total:1500,endsAt:null,subjectId:''},timerInterval=null,saveTimer=null,authMode='login';
let loadedOk=false,recoveryMode=false,remindersInterval=null,entering=null;
function fresh(){return{subjects:[],tasks:[],slots:[],sessions:[],notes:[],plans:[],files:[],reminders:[],theme:'soft',timerState:null}}
function normalize(x){const d=fresh();if(!x||typeof x!=='object'||Array.isArray(x))return d;for(const k of Object.keys(d)){if(k==='theme')d.theme=themes.some(t=>t[0]===x.theme)?x.theme:'soft';else if(k==='timerState')d.timerState=x.timerState&&typeof x.timerState==='object'?x.timerState:null;else d[k]=Array.isArray(x[k])?x[k].filter(v=>v&&typeof v==='object'):[]}return d}
function localLoad(){try{return normalize(JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{return fresh()}}
function save(){if(!user||!loadedOk)return;$('#syncStatus').textContent='Saving…';clearTimeout(saveTimer);saveTimer=setTimeout(syncCloud,500)}
async function syncCloud(){
  clearTimeout(saveTimer);saveTimer=null;
  if(!supabase||!user||!loadedOk)return false;
  const{error}=await supabase.from('user_data').upsert({user_id:user.id,data,updated_at:new Date().toISOString()},{onConflict:'user_id'});
  $('#syncStatus').textContent=error?'Cloud save failed — retrying on next change':'All changes saved';
  if(error){console.error(error);toast('Could not save to the cloud: '+error.message)}
  return !error;
}
function id(){return crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Date.now().toString(36)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function dateKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fmtDate(s){return s?new Date(s+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):''}
function mins(n){n=Math.max(0,Math.round(Number(n)||0));return`${Math.floor(n/60)}h ${n%60}m`}
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2600)}
function subjectName(sid){return data.subjects.find(s=>s.id===sid)?.name||'General study'}
function totalFor(a){return a.reduce((n,s)=>n+(Number(s.minutes)||0),0)}
function empty(msg){return`<div class="empty-state">${esc(msg)}</div>`}
function applyTheme(){document.documentElement.dataset.theme=data.theme;$('#themeSelect').value=data.theme}
function initTheme(){$('#themeSelect').innerHTML=['Light','Dark'].map(g=>`<optgroup label="${g} themes">${themes.filter(t=>t[2]===g).map(t=>`<option value="${t[0]}">${t[1]}</option>`).join('')}</optgroup>`).join('');applyTheme();$('#themeSelect').onchange=e=>{data.theme=themes.some(t=>t[0]===e.target.value)?e.target.value:'soft';applyTheme();save();renderCharts()}}
function navigate(p){$$('.page').forEach(x=>x.classList.toggle('active',x.id==='page-'+p));$$('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.page===p));const names={overview:'Your overview',planner:'Daily planner',subjects:'Your subjects',focus:'Focus timer',notes:'Notes & journal',analytics:'Your progress',resources:'Plans & resources',reminders:'Reminders'};$('#pageTitle').textContent=names[p]||'StudyFlow';renderAll()}
function subjectOptions(selected=''){return data.subjects.map(s=>({value:s.id,label:s.name}))}
function dialog(title,fields,onSave){$('#dialogTitle').textContent=title;$('#dialogFields').innerHTML=fields.map(f=>`<div class="dialog-field"><label>${esc(f.label)}</label>${f.type==='select'?`<select name="${f.name}" ${f.required?'required':''}>${f.options.map(o=>`<option value="${esc(o.value)}" ${String(o.value)===String(f.value??'')?'selected':''}>${esc(o.label)}</option>`).join('')}</select>`:f.type==='textarea'?`<textarea name="${f.name}" rows="3" placeholder="${esc(f.placeholder||'')}">${esc(f.value||'')}</textarea>`:`<input name="${f.name}" type="${f.type||'text'}" value="${esc(f.value??'')}" placeholder="${esc(f.placeholder||'')}" ${f.required?'required':''} ${f.min!==undefined?`min="${f.min}"`:''}>`}</div>`).join('');const form=$('#dialogForm'),d=$('#itemDialog');d.showModal();form.onsubmit=e=>{if(e.submitter?.id!=='dialogSave')return;e.preventDefault();const o=Object.fromEntries(new FormData(form).entries());if(onSave(o)!==false){d.close();save();renderAll()}}}
function addSubject(sid=null){const s=data.subjects.find(x=>x.id===sid);dialog(s?'Edit subject':'Add a subject',[{name:'name',label:'Subject name',required:true,value:s?.name||'',placeholder:'e.g. Mathematics'},{name:'goal',label:'Weekly goal (hours)',type:'number',min:0,value:s?.goal??5},{name:'color',label:'Colour',type:'select',value:s?.color||palette[0],options:palette.map((c,i)=>({value:c,label:['Violet','Green','Orange','Pink','Blue','Purple','Olive'][i]}))}],o=>{if(!o.name.trim())return false;if(s)Object.assign(s,{name:o.name.trim(),goal:+o.goal||0,color:o.color});else data.subjects.push({id:id(),name:o.name.trim(),goal:+o.goal||0,color:o.color})})}
function addTask(tid=null){const t=data.tasks.find(x=>x.id===tid);dialog(t?'Edit task':'Add a task',[{name:'title',label:'Task',required:true,value:t?.title||'',placeholder:'e.g. Revise chapter 2'},{name:'subjectId',label:'Subject',type:'select',value:t?.subjectId||'',options:[{value:'',label:'General'},...subjectOptions()]},{name:'date',label:'Date',type:'date',value:t?.date||$('#taskDate').value||dateKey()},{name:'time',label:'Time (optional)',type:'time',value:t?.time||''}],o=>{if(!o.title.trim())return false;if(t)Object.assign(t,{title:o.title.trim(),subjectId:o.subjectId,date:o.date||dateKey(),time:o.time});else data.tasks.push({id:id(),...o,title:o.title.trim(),date:o.date||dateKey(),done:false})})}
function addSlot(){dialog('Add a time slot',[{name:'title',label:'Activity',required:true},{name:'subjectId',label:'Subject',type:'select',options:[{value:'',label:'General'},...subjectOptions()]},{name:'date',label:'Date',type:'date',value:$('#taskDate').value||dateKey()},{name:'start',label:'Start time',type:'time',required:true},{name:'end',label:'End time',type:'time',required:true}],o=>{if(o.end<=o.start){toast('End time must be after start time');return false}data.slots.push({id:id(),...o})})}
function addReminder(){dialog('Add reminder',[{name:'title',label:'Reminder',required:true},{name:'date',label:'Date',type:'date',value:dateKey()},{name:'time',label:'Time',type:'time',required:true}],o=>{data.reminders.push({id:id(),...o,fired:false})})}
function addPlan(){dialog('Add a future plan',[{name:'title',label:'Plan or goal',required:true},{name:'date',label:'Target date',type:'date'},{name:'details',label:'Details',type:'textarea'}],o=>data.plans.push({id:id(),...o,done:false}))}
function renderPlanner(){const date=$('#taskDate').value||dateKey();$('#taskDate').value=date;const ts=data.tasks.filter(t=>t.date===date).sort((a,b)=>(a.time||'').localeCompare(b.time||''));$('#taskList').innerHTML=ts.map(t=>`<div class="task-row ${t.done?'done':''}"><input type="checkbox" data-task="${t.id}" ${t.done?'checked':''}><div class="task-main"><b>${esc(t.title)}</b><small>${esc(subjectName(t.subjectId))}${t.time?' · '+esc(t.time):''}</small></div><div class="row-actions"><button class="mini-btn" data-edit-task="${t.id}">Edit</button><button class="mini-btn danger" data-delete-task="${t.id}">×</button></div></div>`).join('')||empty('Nothing planned yet. Add your first task.');const slots=data.slots.filter(s=>s.date===date).sort((a,b)=>a.start.localeCompare(b.start));$('#slotList').innerHTML=slots.map(s=>`<div class="slot-row"><span class="slot-time">${esc(s.start)} – ${esc(s.end)}</span><b>${esc(s.title)} · ${esc(subjectName(s.subjectId))}</b><button class="mini-btn danger push" data-delete-slot="${s.id}">×</button></div>`).join('')||empty('No time slots yet.')}
function renderSubjects(){$('#subjectCards').innerHTML=data.subjects.map(s=>{const ss=data.sessions.filter(x=>x.subjectId===s.id),m=totalFor(ss),wk=totalFor(ss.filter(x=>x.date>=dateKey(new Date(Date.now()-6*86400000)))),pct=s.goal?Math.min(100,wk/(s.goal*60)*100):0;return`<article class="subject-card"><div style="color:${esc(s.color)}">◈</div><h3>${esc(s.name)}</h3><p>${mins(m)} studied all time</p><div class="progress-track"><span style="width:${pct}%;background:${esc(s.color)}"></span></div><div class="subject-meta"><span>${mins(wk)} this week</span><span>${s.goal||0}h goal</span></div><div class="row-actions" style="justify-content:flex-end;margin-top:12px"><button class="mini-btn" data-edit-subject="${s.id}">Edit</button><button class="mini-btn danger" data-delete-subject="${s.id}">Delete</button></div></article>`}).join('')||empty('Add your subjects to start tracking study time.')}
function renderFocus(){const chosen=timer.subjectId;$('#timerSubject').innerHTML='<option value="">General study</option>'+data.subjects.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');$('#timerSubject').value=chosen;updateTimerUI();$('#recentSessions').innerHTML=data.sessions.slice().reverse().slice(0,5).map(s=>`<div class="compact-row"><span class="compact-bullet"></span><div><b>${esc(subjectName(s.subjectId))}</b><small>${fmtDate(s.date)}</small></div><span class="push">${mins(s.minutes)}</span></div>`).join('')||empty('Your completed focus sessions will appear here.')}
function updateTimerUI(){const m=Math.max(0,Math.ceil(timer.remaining)),mm=String(Math.floor(m/60)).padStart(2,'0'),ss=String(m%60).padStart(2,'0');$('#timerDisplay').textContent=mm+':'+ss;$('#timerStatus').textContent=timer.running?'FOCUS IN PROGRESS':'READY WHEN YOU ARE';const c=2*Math.PI*112;$('#timerProgress').style.strokeDasharray=c;$('#timerProgress').style.strokeDashoffset=c*(1-(timer.total?timer.remaining/timer.total:1));$('#timerStart').textContent=timer.running?'Pause':'Start focus'}
function tickTimer(){if(!timer.running||!timer.endsAt)return;timer.remaining=Math.max(0,Math.ceil((timer.endsAt-Date.now())/1000));updateTimerUI();if(timer.remaining<=0)finishTimer()}
function persistTimer(){data.timerState={running:timer.running,remaining:timer.remaining,total:timer.total,endsAt:timer.endsAt,subjectId:timer.subjectId};save()}
function startTimer(){if(timer.running){timer.running=false;timer.endsAt=null;clearInterval(timerInterval);persistTimer();updateTimerUI();return}if(!timer.remaining)timer.remaining=timer.total;if(timer.total===timer.remaining)timer.subjectId=$('#timerSubject').value;timer.running=true;timer.endsAt=Date.now()+timer.remaining*1000;persistTimer();clearInterval(timerInterval);timerInterval=setInterval(tickTimer,250);updateTimerUI()}
function finishTimer(){clearInterval(timerInterval);const elapsed=Math.max(1,Math.round((timer.total-timer.remaining)/60));data.sessions.push({id:id(),date:dateKey(),subjectId:timer.subjectId,minutes:elapsed,createdAt:new Date().toISOString()});timer={running:false,remaining:1500,total:1500,endsAt:null,subjectId:''};data.timerState=null;save();toast('Focus session saved — well done!');renderAll()}
function stopAndSaveTimer(){if(timer.running||timer.remaining!==timer.total){timer.running=false;clearInterval(timerInterval);const elapsed=Math.floor((timer.total-timer.remaining)/60);if(elapsed>0)data.sessions.push({id:id(),date:dateKey(),subjectId:timer.subjectId,minutes:elapsed,createdAt:new Date().toISOString()});timer={running:false,remaining:1500,total:1500,endsAt:null,subjectId:''};data.timerState=null;save();renderAll()}}
function resetTimer(){stopAndSaveTimer();timer={running:false,remaining:1500,total:1500,endsAt:null,subjectId:''};data.timerState=null;save();updateTimerUI()}
function renderNotes(){$('#noteCards').innerHTML=data.notes.slice().reverse().map(n=>`<article class="note-card ${activeNote===n.id?'selected':''}" data-open-note="${n.id}"><h4>${esc(n.title||'Untitled note')}</h4><p>${esc(n.body)}</p><small>${fmtDate(n.date)} · ${esc(subjectName(n.subjectId))}</small><button class="mini-btn danger" data-delete-note="${n.id}">Delete</button></article>`).join('')||empty('Your notes will appear here.');$('#noteSubject').innerHTML='<option value="">General</option>'+subjectOptions().map(o=>`<option value="${o.value}">${esc(o.label)}</option>`).join('')}
function clearNote(){activeNote=null;$('#noteTitle').value='';$('#noteBody').value='';$('#noteSubject').value='';$('#noteEditorTitle').textContent='Write a note';renderNotes()}
function saveNote(){const title=$('#noteTitle').value.trim(),body=$('#noteBody').value.trim();if(!title&&!body){toast('Write something before saving');return}let n=data.notes.find(x=>x.id===activeNote);if(n)Object.assign(n,{title,body,subjectId:$('#noteSubject').value});else{n={id:id(),title,body,subjectId:$('#noteSubject').value,date:dateKey()};data.notes.push(n);activeNote=n.id}save();renderNotes();toast('Note saved')}
function renderResources(){$('#planList').innerHTML=data.plans.map(p=>`<div class="plan-row"><input type="checkbox" data-plan="${p.id}" ${p.done?'checked':''}><div><b>${esc(p.title)}</b><small>${p.date?fmtDate(p.date):'No target date'} ${p.details?'· '+esc(p.details):''}</small></div><button class="mini-btn danger push" data-delete-plan="${p.id}">×</button></div>`).join('')||empty('Add a goal or future plan.');$('#fileList').innerHTML=data.files.map(f=>`<div class="file-row"><span>▧</span><div><b>${esc(f.name)}</b><small>${(f.size/1024).toFixed(1)} KB · ${fmtDate(f.date)}</small></div><button class="mini-btn" data-download-file="${f.id}">Download</button><button class="mini-btn danger" data-delete-file="${f.id}">×</button></div>`).join('')||empty('No files added yet.')}
function renderReminders(){$('#reminderList').innerHTML=data.reminders.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).map(r=>`<div class="task-row"><span class="compact-bullet"></span><div class="task-main"><b>${esc(r.title)}</b><small>${fmtDate(r.date)} · ${esc(r.time)}</small></div><button class="mini-btn danger" data-delete-reminder="${r.id}">×</button></div>`).join('')||empty('No reminders set.')}
function renderOverview(){const today=dateKey(),ts=data.sessions.filter(s=>s.date===today),tasks=data.tasks.filter(t=>t.date===today),todayM=totalFor(ts);$('#todayHours').textContent=mins(todayM);$('#todaySessions').textContent=ts.length+' focus session'+(ts.length===1?'':'s');$('#taskCount').textContent=tasks.filter(t=>t.done).length+' / '+tasks.length;$('#subjectCount').textContent=data.subjects.length;const days=new Set(data.sessions.map(s=>s.date));let streak=0,d=new Date();for(let i=0;i<365;i++){const k=dateKey(d);if(days.has(k)){streak++;d.setDate(d.getDate()-1)}else if(i===0)d.setDate(d.getDate()-1);else break}$('#streakCount').textContent=streak+' days';$('#todayTaskList').innerHTML=tasks.slice(0,5).map(t=>`<div class="compact-row"><span class="compact-bullet"></span><div><b>${esc(t.title)}</b><small>${esc(subjectName(t.subjectId))}</small></div><span class="push">${t.done?'Done':esc(t.time||'')}</span></div>`).join('')||empty('Your daily tasks will show here.');const rem=data.reminders.filter(r=>r.date>=today).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,4);$('#upcomingList').innerHTML=rem.map(r=>`<div class="compact-row"><span class="compact-bullet"></span><div><b>${esc(r.title)}</b><small>${fmtDate(r.date)}</small></div><span class="push">${esc(r.time)}</span></div>`).join('')||empty('No upcoming reminders.')}
function addChart(key,canvas,type,labels,datasets,options={}){if(!window.Chart||!canvas)return;if(charts[key])charts[key].destroy();charts[key]=new Chart(canvas,{type,data:{labels,datasets},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:type==='bar'?{x:{grid:{display:false}},y:{beginAtZero:true}}:{},...options}})}
function renderCharts(){if(!window.Chart)return;const labels=[],values=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);labels.push(d.toLocaleDateString(undefined,{weekday:'short'}));values.push(totalFor(data.sessions.filter(s=>s.date===dateKey(d)))/60)}const accent=getComputedStyle(document.body).getPropertyValue('--accent').trim()||'#7566e8';const bar=[{data:values,backgroundColor:accent+'bb',borderRadius:7,maxBarThickness:32}];addChart('week',$('#weekChart'),'bar',labels,bar);addChart('aw',$('#analyticsWeekChart'),'bar',labels,bar);const sub=data.subjects.map(s=>({name:s.name,value:totalFor(data.sessions.filter(x=>x.subjectId===s.id)),color:s.color})).filter(s=>s.value>0);addChart('subj',$('#subjectChart'),'doughnut',sub.map(s=>s.name),[{data:sub.map(s=>s.value),backgroundColor:sub.map(s=>s.color),borderWidth:0}],{cutout:'75%'});$('#subjectLegend').innerHTML=sub.map(s=>`<div class="legend-item"><span class="legend-dot" style="background:${s.color}"></span>${esc(s.name)}</div>`).join('')||'<small class="muted">No subject sessions yet</small>';addChart('as',$('#analyticsSubjectChart'),'doughnut',sub.map(s=>s.name),[{data:sub.map(s=>s.value),backgroundColor:sub.map(s=>s.color),borderWidth:0}],{cutout:'65%'})}
function renderAnalytics(){const all=totalFor(data.sessions);let week=0;for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);week+=totalFor(data.sessions.filter(s=>s.date===dateKey(d)))}$('#totalHours').textContent=(all/60).toFixed(1)+'h';$('#weekHours').textContent=(week/60).toFixed(1)+'h';$('#averageHours').textContent=(week/7/60).toFixed(1)+'h';$('#sessionCount').textContent=data.sessions.length;$('#sessionTable').innerHTML=data.sessions.slice().reverse().slice(0,12).map(s=>`<div class="session-row"><span><b>${esc(subjectName(s.subjectId))}</b></span><span>${fmtDate(s.date)}</span><span>${mins(s.minutes)}</span></div>`).join('')||empty('No sessions recorded yet.')}
function renderAll(){applyTheme();renderOverview();renderPlanner();renderSubjects();renderFocus();renderNotes();renderAnalytics();renderResources();renderReminders();renderCharts()}
function exportBackup(){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='studyflow-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function importBackup(file){try{const parsed=JSON.parse(await file.text());if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();const next=normalize(parsed);if(!confirm('Replace your current StudyFlow data with this backup?'))return;data=next;save();renderAll();toast('Backup imported')}catch{toast('Invalid backup file. Your current data was not changed.')}}
async function uploadFiles(files){if(!user||!loadedOk){toast('Your account data has not loaded yet');return}for(const f of files){if(f.size>8*1024*1024){toast(`${f.name} is over 8 MB; skipped`);continue}const fileId=id(),path=`${user.id}/${fileId}/${f.name.replace(/[^A-Za-z0-9._-]+/g,'_')}`;const{error}=await supabase.storage.from('studyflow-files').upload(path,f,{upsert:false});if(error){console.error(error);toast(`Could not upload ${f.name}`);continue}data.files.push({id:fileId,name:f.name,size:f.size,type:f.type,date:dateKey(),path})}save();renderResources()}
async function downloadFile(fid){const f=data.files.find(x=>x.id===fid);if(!f)return;const{data:blob,error}=await supabase.storage.from('studyflow-files').download(f.path);if(error){toast('Could not download file');return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function deleteFile(fid){const f=data.files.find(x=>x.id===fid);if(!f)return;const{error}=await supabase.storage.from('studyflow-files').remove([f.path]);if(error){toast('Could not delete cloud file');return}data.files=data.files.filter(x=>x.id!==fid);save();renderResources()}
function checkReminders(){const now=new Date(),stamp=now.getTime();data.reminders.forEach(r=>{if(r.fired||!r.date||!r.time)return;const due=new Date(`${r.date}T${r.time}:00`).getTime();if(r.date===dateKey()&&due<=stamp){r.fired=true;save();toast('Reminder: '+r.title);if('Notification'in window&&Notification.permission==='granted')new Notification('StudyFlow reminder',{body:r.title})}})}
const AUTH_COPY={
  login:{title:'Welcome back',sub:'Log in to open your personal study space.',btn:'Log in'},
  signup:{title:'Create your account',sub:'Start tracking your study. Your data stays private to you.',btn:'Create account'},
  forgot:{title:'Reset your password',sub:"Enter your email and we'll send you a reset link.",btn:'Send reset link'},
  reset:{title:'Choose a new password',sub:'Enter a new password for your account.',btn:'Update password'}};
const AUTH_SHOW={tabs:['login','signup'],email:['login','signup','forgot'],password:['login','signup','reset'],confirm:['signup','reset'],forgot:['login'],back:['forgot']};
function setAuthMsg(text,kind=''){const m=$('#authMessage');m.textContent=text||'';m.className='auth-message'+(kind?' '+kind:'')}
function setAuthMode(mode){
  authMode=mode;const c=AUTH_COPY[mode];
  $('#authTitle').textContent=c.title;$('#authSub').textContent=c.sub;$('#authSubmit').textContent=c.btn;
  for(const[k,modes]of Object.entries(AUTH_SHOW))$$('[data-auth="'+k+'"]').forEach(el=>el.classList.toggle('hide',!modes.includes(mode)));
  $('#loginTab').classList.toggle('active',mode==='login');$('#signupTab').classList.toggle('active',mode==='signup');
  $('#authEmail').required=AUTH_SHOW.email.includes(mode);$('#authPassword').required=AUTH_SHOW.password.includes(mode);$('#authConfirm').required=AUTH_SHOW.confirm.includes(mode);
  $('#authPassword').autocomplete=mode==='login'?'current-password':'new-password';
  $('#authPassword').placeholder=mode==='login'?'Your password':'At least 8 characters';
  setAuthMsg('');
}
function friendlyAuthError(err){
  const m=String(err?.message||err||'');
  if(/invalid login credentials/i.test(m))return'Incorrect email or password.';
  if(/email not confirmed/i.test(m))return'Please confirm your email first. Check your inbox (and spam folder) for the confirmation link.';
  if(/already (been )?registered/i.test(m))return'An account with this email already exists. Please log in.';
  if(err?.status===429||/rate limit|too many|security purposes/i.test(m))return'Too many attempts or emails sent. Please wait a few minutes and try again.';
  if(/failed to fetch|networkerror|load failed/i.test(m))return'Cannot reach the server. Check your internet connection and the Supabase URL setting.';
  if(/signups? not allowed|signup.*disabled/i.test(m))return'Sign-ups are disabled for this project (Supabase > Authentication > Providers > Email).';
  if(/different from the old password|same as the old/i.test(m))return'Choose a password different from your old one.';
  return m||'Something went wrong. Please try again.';
}
async function authSubmit(e){
  e.preventDefault();
  if(!supabase){setAuthMsg('Setup required: add your Supabase URL and anon key (see README).','err');return}
  const email=$('#authEmail').value.trim(),password=$('#authPassword').value,confirmPw=$('#authConfirm').value,btn=$('#authSubmit');
  if(authMode==='signup'||authMode==='reset'){
    if(password.length<8)return setAuthMsg('Use at least 8 characters for your password.','err');
    if(password!==confirmPw)return setAuthMsg('The two passwords do not match.','err');
  }
  btn.disabled=true;setAuthMsg('Please wait…');
  try{
    if(authMode==='login'){
      const{error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;setAuthMsg('');
    }else if(authMode==='signup'){
      const{data:r,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:location.origin}});if(error)throw error;
      if(r.user&&Array.isArray(r.user.identities)&&r.user.identities.length===0)setAuthMsg('An account with this email already exists. Please log in.','err');
      else if(!r.session)setAuthMsg('Account created! We sent a confirmation link to your email. Confirm it, then log in.','ok');
      else setAuthMsg('');
    }else if(authMode==='forgot'){
      const{error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin});if(error)throw error;
      setAuthMsg('If an account exists for that email, a reset link is on its way.','ok');
    }else{
      const{error}=await supabase.auth.updateUser({password});if(error)throw error;
      recoveryMode=false;history.replaceState(null,'',location.pathname);
      const{data:{session}}=await supabase.auth.getSession();setAuthMsg('');
      if(session)await enterApp(session.user);
    }
  }catch(err){console.error(err);setAuthMsg(friendlyAuthError(err),'err')}
  finally{btn.disabled=false}
}
function enterApp(u){
  if(user&&user.id===u.id&&(loadedOk||entering))return entering;
  entering=doEnterApp(u).finally(()=>{entering=null});return entering;
}
async function doEnterApp(u){
  user=u;loadedOk=false;clearInterval(timerInterval);clearInterval(remindersInterval);
  timer={running:false,remaining:1500,total:1500,endsAt:null,subjectId:''};activeNote=null;data=fresh();
  $('#authScreen').classList.add('hide');$('#appShell').classList.remove('hide');$('#authForm').reset();
  $('#avatar').textContent=(u.email||'S').slice(0,1).toUpperCase();$('#syncStatus').textContent='Loading your account data…';
  const{data:row,error}=await supabase.from('user_data').select('data').eq('user_id',u.id).maybeSingle();
  if(error){
    // IMPORTANT: leave loadedOk=false so an empty in-memory state can never overwrite real cloud data.
    console.error(error);
    const missing=error.code==='PGRST205'||error.code==='42P01'||/does not exist|schema cache/i.test(error.message||'');
    $('#syncStatus').textContent='Could not load your data — refresh to retry';
    toast(missing?'Database table missing: run supabase/schema.sql in the Supabase SQL Editor.':'Could not load your data. Nothing was changed.');
  }else{
    loadedOk=true;
    if(row?.data)data=normalize(row.data);
    else{
      const local=localLoad(),hasLocal=Object.values(local).some(v=>Array.isArray(v)&&v.length>0);
      data=hasLocal?local:fresh();
      if(await syncCloud()&&hasLocal){localStorage.removeItem(KEY);toast('Your existing browser data was added to this account')}
    }
  }
  initTheme();
  $('#todayLabel').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'}).toUpperCase();
  $('#dateChip').textContent=new Date().toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
  $('#taskDate').value=dateKey();
  if(data.timerState){
    timer={...timer,...data.timerState};
    if(timer.running&&timer.endsAt){
      if(timer.endsAt<=Date.now()){timer.remaining=0;finishTimer()}
      else timerInterval=setInterval(tickTimer,250);
    }else timer.running=false;
  }
  renderAll();
  remindersInterval=setInterval(checkReminders,15000);
}
function showAuth(){
  clearInterval(timerInterval);clearInterval(remindersInterval);clearTimeout(saveTimer);saveTimer=null;
  user=null;loadedOk=false;data=fresh();activeNote=null;timer={running:false,remaining:1500,total:1500,endsAt:null,subjectId:''};
  Object.values(charts).forEach(c=>{try{c.destroy()}catch{}});charts={};
  $('#appShell').classList.add('hide');$('#authScreen').classList.remove('hide');
  $('#authForm').reset();setAuthMode('login');
}
async function leaveApp(){
  stopAndSaveTimer();
  await syncCloud(); // push the last changes BEFORE signing out
  try{await supabase.auth.signOut()}catch(e){console.error(e)}
  showAuth();
}
// Event handlers
$('#loginTab').onclick=()=>setAuthMode('login');$('#signupTab').onclick=()=>setAuthMode('signup');$('#forgotLink').onclick=()=>setAuthMode('forgot');$('#backLink').onclick=()=>setAuthMode('login');$('#authForm').onsubmit=authSubmit;$('#logoutBtn').onclick=leaveApp;
$('#togglePw').onclick=()=>{const show=$('#authPassword').type==='password';$('#authPassword').type=$('#authConfirm').type=show?'text':'password';$('#togglePw').textContent=show?'Hide':'Show';$('#togglePw').setAttribute('aria-label',show?'Hide password':'Show password')};
// flush pending changes when the tab is hidden/closed
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&saveTimer)syncCloud()});window.addEventListener('pagehide',()=>{if(saveTimer)syncCloud()});
$('#nav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)navigate(b.dataset.page)});document.addEventListener('click',e=>{const go=e.target.closest('[data-goto]');if(go)navigate(go.dataset.goto);const open=e.target.closest('[data-open-note]');if(open){const n=data.notes.find(x=>x.id===open.dataset.openNote);if(n){activeNote=n.id;$('#noteTitle').value=n.title||'';$('#noteBody').value=n.body||'';$('#noteSubject').value=n.subjectId||'';$('#noteEditorTitle').textContent='Edit note';renderNotes()}}const edit=e.target.closest('[data-edit-task]');if(edit)addTask(edit.dataset.editTask);const es=e.target.closest('[data-edit-subject]');if(es)addSubject(es.dataset.editSubject);const del=e.target.closest('[data-delete-task],[data-delete-slot],[data-delete-subject],[data-delete-plan],[data-delete-reminder],[data-delete-note],[data-download-file],[data-delete-file]');if(!del)return;const a=del.dataset;if(a.deleteTask)data.tasks=data.tasks.filter(x=>x.id!==a.deleteTask);if(a.deleteSlot)data.slots=data.slots.filter(x=>x.id!==a.deleteSlot);if(a.deleteSubject){if(confirm('Delete this subject? Existing sessions will remain under General study.')){data.subjects=data.subjects.filter(x=>x.id!==a.deleteSubject);['tasks','slots','notes'].forEach(k=>data[k].forEach(x=>{if(x.subjectId===a.deleteSubject)x.subjectId=''}));if(timer.subjectId===a.deleteSubject)timer.subjectId=''}}if(a.deletePlan)data.plans=data.plans.filter(x=>x.id!==a.deletePlan);if(a.deleteReminder)data.reminders=data.reminders.filter(x=>x.id!==a.deleteReminder);if(a.deleteNote){data.notes=data.notes.filter(x=>x.id!==a.deleteNote);if(activeNote===a.deleteNote)clearNote()}if(a.downloadFile){downloadFile(a.downloadFile);return}if(a.deleteFile){deleteFile(a.deleteFile);return}save();renderAll()});
document.addEventListener('change',e=>{if(e.target.matches('[data-task]')){const t=data.tasks.find(x=>x.id===e.target.dataset.task);if(t)t.done=e.target.checked;save();renderAll()}if(e.target.matches('[data-plan]')){const p=data.plans.find(x=>x.id===e.target.dataset.plan);if(p)p.done=e.target.checked;save();renderResources()}});
$('#addSubjectBtn').onclick=()=>addSubject();$('#addTaskBtn').onclick=()=>addTask();$('#addSlotBtn').onclick=addSlot;$('#addReminderBtn').onclick=addReminder;$('#addPlanBtn').onclick=addPlan;$('#addNoteBtn').onclick=clearNote;$('#saveNoteBtn').onclick=saveNote;$('#clearNoteBtn').onclick=clearNote;$('#quickAdd').onclick=()=>dialog('Quick add',[{name:'kind',label:'What would you like to add?',type:'select',options:[{value:'task',label:'Daily task'},{value:'note',label:'Note'},{value:'plan',label:'Future plan'},{value:'reminder',label:'Reminder'}]}],o=>{if(o.kind==='task')setTimeout(addTask,100);if(o.kind==='note')navigate('notes');if(o.kind==='plan')setTimeout(addPlan,100);if(o.kind==='reminder')setTimeout(addReminder,100)});
$('#taskDate').onchange=renderPlanner;$('#timerStart').onclick=startTimer;$('#timerReset').onclick=resetTimer;$('#timerSubject').onchange=e=>timer.subjectId=e.target.value;$$('.duration').forEach(b=>b.onclick=()=>{if(timer.running)return;$$('.duration').forEach(x=>x.classList.remove('active'));b.classList.add('active');timer.total=timer.remaining=+b.dataset.min*60;timer.endsAt=null;updateTimerUI()});$('#customMinutes').onchange=e=>{const n=Math.max(1,Math.min(240,+e.target.value||25));if(!timer.running){$$('.duration').forEach(x=>x.classList.remove('active'));timer.total=timer.remaining=n*60;timer.endsAt=null;updateTimerUI()}};
$('#notifyPermission').onclick=async()=>{if(!('Notification'in window)){toast('Notifications are not supported');return}const p=await Notification.requestPermission();toast(p==='granted'?'Notifications enabled':'Permission not granted')};$('#fileInput').onchange=async e=>{await uploadFiles(e.target.files);e.target.value=''};$('#exportBtn').onclick=exportBackup;$('#importInput').onchange=async e=>{if(e.target.files[0])await importBackup(e.target.files[0]);e.target.value=''};
async function boot(){
  setAuthMode('login');
  if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||cfg.SUPABASE_URL.includes('YOUR_')||cfg.SUPABASE_ANON_KEY.includes('YOUR_')){
    setAuthMsg('Setup required: Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY (see README).','err');$('#authSubmit').disabled=true;return;
  }
  const params=new URLSearchParams(location.hash.slice(1)+'&'+location.search.slice(1));
  const linkError=params.get('error_description');
  supabase=createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  if(params.get('type')==='recovery'){recoveryMode=true;setAuthMode('reset')}
  if(linkError){setAuthMsg(linkError+' Request a new link and try again.','err');history.replaceState(null,'',location.pathname)}
  const{data:{session}}=await supabase.auth.getSession();
  if(session&&!recoveryMode)await enterApp(session.user);
  supabase.auth.onAuthStateChange((event,session)=>{
    if(event==='PASSWORD_RECOVERY'){recoveryMode=true;setAuthMode('reset');return}
    if(session&&!recoveryMode&&(!user||user.id!==session.user.id))setTimeout(()=>enterApp(session.user),0);
    else if(!session&&user)showAuth();
  });
}
boot();
