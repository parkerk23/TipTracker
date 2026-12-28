/* Runs before the tracker's own script. Gives it the same storage calls as the web version, kept on the phone. */
{
const raw=Phone.load();
let all=null,listener=null;
try{all=raw===''?{...(window.STARTER||{})}:raw==null?null:JSON.parse(raw)}catch{all=null}
if(raw===''&&all&&Object.keys(all).length)Phone.save(JSON.stringify(all));
const send=()=>listener?.({docs:Object.entries(all).map(([id,v])=>({id,data:()=>v})),metadata:{fromCache:false}});
/* Memory changes only after the phone has stored the new version. */
const put=next=>{if(!Phone.save(JSON.stringify(next)))throw{code:'unavailable'};all=next;send()};
const db={collection:()=>({onSnapshot:f=>{listener=f;send()}}),
  doc:path=>{const id=path.split('/')[1];return{
    set:async v=>put({...all,[id]:v}),
    delete:async()=>{const n={...all};delete n[id];put(n)}}}};
/* Unreadable data gives no storage at all, so it can never be overwritten with an empty list. */
window.claude={use:async n=>n==='db'&&all?db:null};
const good=s=>s&&typeof s==='object'&&/^\d{4}-\d\d-\d\d$/.test(s.date)&&[s.cash,s.card].every(n=>Number.isFinite(n)&&n>=0)&&(s.hours==null||Number.isFinite(s.hours)&&s.hours>0);
window.phoneSays=t=>{document.getElementById('phoneMsg').textContent=t};
window.phoneImport=text=>{
  let d;try{d=JSON.parse(text)}catch{return phoneSays('That is not a Service Tracker backup.')}
  const e=d&&typeof d==='object'&&!Array.isArray(d)?Object.entries(d).filter(([id,s])=>/^[\w.-]+$/.test(id)&&good(s)):[];
  if(!e.length)return phoneSays('No shifts were found in that file.');
  if(!all)return phoneSays('Your saved shifts could not be read, so nothing was imported.');
  const add=e.filter(([id])=>!Object.hasOwn(all,id));
  try{put({...all,...Object.fromEntries(add)});phoneSays(add.length?`Added ${add.length} ${add.length===1?'shift':'shifts'} from the backup.`:'Every shift in that backup is already here.')}
  catch{phoneSays('The backup could not be saved to the phone.')}};
document.addEventListener('DOMContentLoaded',()=>{
  const box=document.createElement('section');box.id='phone';box.className='c';box.style.cssText='margin-top:48px;max-width:560px';
  box.innerHTML=`<h2>Reminder and backup</h2>
  <p>You get a notification at this time if that day's tips aren't in yet.</p>
  <div class="act" style="align-items:center"><label style="margin:0;display:flex;gap:10px;align-items:center;min-height:48px"><input type="checkbox" id="remOn" style="width:24px;height:24px;accent-color:var(--bar)">Remind me at</label>
  <input type="time" id="remAt" aria-label="Reminder time" class="btn" style="width:auto"></div>
  <p id="remOff" hidden style="margin-block:8px;color:var(--bad)">Notifications are turned off for this app. <button type="button" id="remFix" class="btn">Turn them on</button></p>
  <p>Your shifts are stored only on this phone. Save a backup to keep a copy or move to a new phone.</p>
  <div class="act"><button type="button" class="btn" id="bkSave">Save a backup</button><button type="button" class="btn" id="bkLoad">Load a backup</button></div>
  <p id="phoneMsg" role="status" style="min-height:24px;margin-top:10px"></p>`;
  document.querySelector('main').append(box);
  const $=id=>document.getElementById(id),pad=n=>String(n).padStart(2,'0');
  window.phoneChanged=()=>{const r=JSON.parse(Phone.reminder());$('remOn').checked=r.on;$('remAt').value=pad(r.hour)+':'+pad(r.minute);$('remOff').hidden=r.allowed||!r.on};
  const save=()=>{if(!$('remAt').value)return phoneChanged();const[h,m]=$('remAt').value.split(':').map(Number);Phone.setReminder($('remOn').checked,h,m);phoneChanged();phoneSays($('remOn').checked?'Reminder set.':'Reminder turned off.')};
  $('remOn').onchange=$('remAt').onchange=save;
  $('remFix').onclick=()=>Phone.notificationSettings();
  $('bkSave').onclick=()=>{const d=new Date();Phone.exportBackup(`tips-backup-${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}.json`)};
  $('bkLoad').onclick=()=>Phone.importBackup();
  phoneChanged()});
}
