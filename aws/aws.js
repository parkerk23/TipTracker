/* Runs before the tracker's own script. Gives it the same storage calls as the Claude
   and Android versions, backed by a Cognito login and the shifts API.
   window.TIPS = {api, cognito, client} comes from config.js. */
{
const KEY='tips-refresh';
const store={get(){try{return localStorage.getItem(KEY)}catch{return null}},set(v){try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch{}}};
let refresh=store.get(),access=null,expires=0,pending=null,all={},listener=null;

async function cognito(action,body){
  const r=await fetch(TIPS.cognito,{method:'POST',headers:{'content-type':'application/x-amz-json-1.1','x-amz-target':'AWSCognitoIdentityProviderService.'+action},body:JSON.stringify({ClientId:TIPS.client,...body})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw{code:String(d.__type||'unavailable').split('#').pop(),message:d.message};
  return d}
function keep(r){access=r.AccessToken;expires=Date.now()+(r.ExpiresIn-60)*1000;if(r.RefreshToken){refresh=r.RefreshToken;store.set(refresh)}}

/* A valid access token, asking for a new login only when the saved one has run out. */
function token(){
  if(access&&Date.now()<expires)return Promise.resolve(access);
  return pending??=(async()=>{
    if(refresh)try{keep((await cognito('InitiateAuth',{AuthFlow:'REFRESH_TOKEN_AUTH',AuthParameters:{REFRESH_TOKEN:refresh}})).AuthenticationResult);return access}
      catch(e){if(e.code!=='NotAuthorizedException')throw e;refresh=null;store.set(null)}
    await login();return access})().finally(()=>pending=null)}
async function api(method,path,body){
  const send=async()=>fetch(TIPS.api+path,{method,headers:{authorization:'Bearer '+await token(),...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)});
  let r=await send();
  if(r.status===401){access=null;r=await send()}
  if(!r.ok)throw{code:'unavailable',status:r.status};
  return r.json()}

const tell=()=>listener?.({docs:Object.entries(all).map(([id,v])=>({id,data:()=>v})),metadata:{fromCache:false}});
let changes=0;
async function load(){const seen=changes,next=await api('GET','/shifts');if(seen===changes){all=next;tell()}}
/* Memory changes only after AWS has stored the new version. */
const put=async(id,v)=>{changes++;await api('PUT','/shifts/'+encodeURIComponent(id),v);changes++;all={...all,[id]:v}};
const db={collection:()=>({onSnapshot:(f,lost)=>{listener=f;load().catch(lost)}}),
  doc:path=>{const id=path.split('/')[1];return{
    set:async v=>{await put(id,v);tell()},
    delete:async()=>{changes++;await api('DELETE','/shifts/'+encodeURIComponent(id));changes++;const n={...all};delete n[id];all=n;tell()}}}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&listener)load().catch(()=>{})});

const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
const field=(label,props)=>{const i=el('input',{className:'tipsIn',required:true,...props});return[el('label',{htmlFor:props.id},label),i]};

/* Resolves once someone is signed in. */
function login(){return new Promise(done=>{
  const box=el('dialog',{id:'login'});box.setAttribute('aria-labelledby','loginTitle');box.addEventListener('cancel',e=>e.preventDefault());
  document.body.append(box);
  const WORDS={NotAuthorizedException:'That email and password don\'t match.',UserNotFoundException:'That email and password don\'t match.',CodeMismatchException:'That code is not right.',ExpiredCodeException:'That code is not right, or it has expired. Ask for a new one.',LimitExceededException:'Too many tries. Wait a while and try again.',TooManyRequestsException:'Too many tries. Wait a while and try again.',InvalidPasswordException:'Use at least 10 characters.',PasswordResetRequiredException:'Your password needs a reset. Use "Forgot password".'};
  /* One small form at a time. go() gets the typed values. */
  function step(title,help,fields,button,go,other){
    const msg=el('p',{className:'bad'});msg.setAttribute('role','alert');
    const b=el('button',{className:'btn go',type:'submit'},button);
    const f=el('form',{},el('h2',{id:'loginTitle'},title),...(help?[el('p',{},help)]:[]),...fields.map(([l,p])=>el('div',{},...field(l,p))),msg,el('div',{className:'act'},b,...(other?[el('button',{className:'btn',type:'button',onclick:other[1]},other[0])]:[])));
    f.onsubmit=async e=>{e.preventDefault();b.disabled=true;msg.textContent='';
      try{await go(Object.fromEntries([...f.querySelectorAll('input')].map(i=>[i.id,i.value])))}
      catch(x){msg.textContent=WORDS[x?.code]||'Could not reach the login. Check your connection and try again.'}
      b.disabled=false};
    box.replaceChildren(f);f.querySelector('input').focus()}
  const finish=r=>{keep(r);box.close();box.remove();done()};
  const NEW=['New password (10 or more characters)',{id:'lgNew',type:'password',autocomplete:'new-password',minLength:10}];
  const signIn=(email='',help='')=>step('Sign in',help,[['Email',{id:'lgEmail',type:'email',autocomplete:'username',value:email}],['Password',{id:'lgPass',type:'password',autocomplete:'current-password'}]],'Sign in',async v=>{
    const mail=v.lgEmail.trim(),r=await cognito('InitiateAuth',{AuthFlow:'USER_PASSWORD_AUTH',AuthParameters:{USERNAME:mail,PASSWORD:v.lgPass}});
    if(r.AuthenticationResult)return finish(r.AuthenticationResult);
    if(r.ChallengeName!=='NEW_PASSWORD_REQUIRED')throw{};
    step('Choose a password','This replaces the temporary one from your email.',[NEW],'Save password',async w=>
      finish((await cognito('RespondToAuthChallenge',{ChallengeName:r.ChallengeName,Session:r.Session,ChallengeResponses:{USERNAME:r.ChallengeParameters?.USER_ID_FOR_SRP||mail,NEW_PASSWORD:w.lgNew}})).AuthenticationResult))
  },['Forgot password',forgot]);
  const forgot=()=>step('Reset your password','We\'ll email you a code.',[['Email',{id:'lgEmail',type:'email',autocomplete:'username'}]],'Email me a code',async v=>{
    const mail=v.lgEmail.trim();await cognito('ForgotPassword',{Username:mail});
    step('Enter the code','If '+mail+' has an account, a code is on its way.',[['Code',{id:'lgCode',inputMode:'numeric',autocomplete:'one-time-code'}],NEW],'Change password',async w=>{
      await cognito('ConfirmForgotPassword',{Username:mail,ConfirmationCode:w.lgCode.trim(),Password:w.lgNew});signIn(mail,'Password changed. Sign in with the new one.')},['Back',()=>signIn(mail)])
  },['Back',()=>signIn()]);
  signIn();box.showModal()})}

const page=new Promise(r=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',r):r());
/* The tracker starts only after sign-in. If AWS can't be reached, it starts and says so. */
window.claude={use:async n=>n==='db'?db:null,hot:{ready:start=>page.then(token).catch(()=>{}).then(()=>start())}};

const good=s=>s&&typeof s==='object'&&/^\d{4}-\d\d-\d\d$/.test(s.date)&&[s.cash,s.card].every(n=>Number.isFinite(n)&&n>=0)&&(s.hours==null||Number.isFinite(s.hours)&&s.hours>0&&s.hours<=24);
page.then(()=>{
  document.head.append(el('style',{},`#login{border:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;background:var(--bg);color:var(--ink)}#login form{max-width:420px;margin:12vh auto 0}#login h2{margin:0}.tipsIn{display:block;width:100%;min-height:48px;padding:0 12px;border:1px solid var(--soft);border-radius:6px;background:var(--bg)}#login .bad{color:var(--bad)}#login .bad:empty{display:none}`));
  const msg=el('p',{});msg.setAttribute('role','status');
  const file=el('input',{type:'file',accept:'.json,application/json',hidden:true,id:'bkFile'});
  file.onchange=async()=>{const f=file.files[0];file.value='';if(!f)return;
    let d;try{d=JSON.parse(await f.text())}catch{return msg.textContent='That is not a Service Tracker backup.'}
    const rows=d&&typeof d==='object'&&!Array.isArray(d)?Object.entries(d):[],e=rows.filter(([id,s])=>/^[\w.-]{1,64}$/.test(id)&&good(s));
    if(!e.length)return msg.textContent='No shifts were found in that file.';
    let n=0;try{await load();for(const[id,s]of e)if(!Object.hasOwn(all,id)){await put(id,s);msg.textContent=`Added ${++n}…`}
      msg.textContent=(n?`Added ${n} ${n===1?'shift':'shifts'} from the backup.`:'Every shift in that backup is already here.')+(rows.length>e.length?` ${rows.length-e.length} could not be read and were skipped.`:'')}
    catch{msg.textContent=`Stopped after ${n}. Load the same file again to finish.`}
    tell()};
  const btn=(t,onclick)=>el('button',{type:'button',className:'btn',onclick},t);
  const box=el('section',{id:'account',className:'c'},el('h2',{},'Backup and account'),
    el('p',{},'Your shifts are saved to your account, so they show up anywhere you sign in. A backup from the phone app loads here too.'),
    el('div',{className:'act'},
      btn('Save a backup',async()=>{try{await load()}catch{return msg.textContent='Could not reach your shifts, so no backup was saved.'}
        const a=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify(all,null,1)],{type:'application/json'})),download:'tips-backup-'+new Date().toLocaleDateString('sv')+'.json'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}),
      btn('Load a backup',()=>file.click()),
      btn('Sign out',async()=>{const t=refresh;store.set(null);if(t)await cognito('RevokeToken',{Token:t}).catch(()=>{});location.reload()})),file,msg);
  box.style.cssText='margin-top:48px;max-width:560px';document.querySelector('main').append(box)});
}
