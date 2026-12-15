'use strict';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (text, action, cls='secondary', extra='') => `<button type="button" class="${cls}" data-action="${action}" ${extra}>${text}</button>`;
const rabbitPoses={welcome:['mongle-rabbit.svg','작은 눈과 미소로 반기는 토끼 몽글이'],thinking:['mongle-rabbit-thinking.svg','고개를 기울여 첫 문장을 고민하는 토끼 몽글이'],profile:['mongle-rabbit-profile.svg','옆모습으로 원고를 바라보는 토끼 몽글이'],happy:['mongle-rabbit-happy.svg','눈웃음을 지으며 두 손을 든 토끼 몽글이'],reading:['mongle-rabbit-reading.svg','작은 책을 안고 있는 토끼 몽글이']};
const character=(small=false,pose)=>{const selected=pose||({auth:'welcome',home:'welcome',generator:'thinking',firstLine:'profile',editor:'profile',finish:'happy',library:'reading',read:'reading'}[screen]||'welcome');const [file,alt]=rabbitPoses[selected];return `<div class="${small?'small-character':''}" data-pose="${selected}"><div class="scene"><img class="mascot" src="assets/${file}?v=small-eyes-1" width="320" height="260" alt="${alt}"></div></div>`;};
const subjects = ['늦잠 잔 마녀','말 없는 우체부','길을 잃은 고양이','마지막 손님','잠들지 못한 아이','은퇴한 탐정','낯선 이웃','겁 많은 용'];
const objects = ['내일 도착할 편지','이름 없는 열쇠','비에 젖은 지도','빛을 잃은 별','잊어버린 약속','주인 없는 여행 가방','아무도 모르는 비밀','파란색 초대장'];
const verbs = ['발견했다','숨겼다','기다렸다','떠올렸다','바라보았다','찾아 나섰다','누군가에게 건넸다','끝내 놓아주었다'];
function particle(word, consonant, vowel) { const n=word.charCodeAt(word.length-1)-0xAC00;return word+(n>=0&&n<=11171&&n%28?consonant:vowel); }
function randomItem(items) { const array=new Uint32Array(1);crypto.getRandomValues(array);return items[array[0]%items.length]; }
let screen='auth', authMode='login', user=null, demo=false, demoDrafts=[];
let sentenceParts=null, generatorFrom='home', firstLine='', doc=null, drafts=[], readId=null;
let help=false, saving=false, saveError='', saveChain=Promise.resolve(), saveTimer=null;
let sessionStart=0, sessionEnd=0, baseSeconds=0, timer=null, expired=false, noticeTimer=null, navigationBusy=false;
const config=window.MONGLE_CONFIG||{};
const backendAvailable=config.backend==='supabase'&&!!config.url&&!!config.publishableKey;
const store=backendAvailable&&window.supabase&&window.createMongleStore?window.createMongleStore(window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'mongle-auth-v1'}})):null;
let authEmail='',authName='',authInfo='',authSubmitting=false,docOwner=null,pendingSaves=0;
const appUrl=new URL('./',location.href);appUrl.hash='';appUrl.search='';
function notify(message){clearTimeout(noticeTimer);$('toast').textContent=message;$('toast').hidden=false;noticeTimer=setTimeout(()=>$('toast').hidden=true,4000);}
function message(title,text){$('messageTitle').textContent=title;$('messageText').textContent=text;$('messageActions').innerHTML=button('알겠어요','closeMessage','primary');$('message').showModal();}
function currentSentence(){return sentenceParts?`${particle(sentenceParts[0],'이','가')} ${particle(sentenceParts[1],'을','를')} ${sentenceParts[2]}.`:'';}
function clock(){if(!sessionEnd)return '10:00';const s=Math.max(0,Math.ceil((sessionEnd-Date.now())/1000));return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
function elapsed(){return baseSeconds+(sessionStart?Math.floor((Date.now()-sessionStart)/1000):0);}
function startClock(minutes=10){clearInterval(timer);baseSeconds=doc.seconds||0;sessionStart=Date.now();sessionEnd=Date.now()+minutes*60000;expired=false;timer=setInterval(()=>{if($('clock'))$('clock').textContent=clock();if(!expired&&Date.now()>=sessionEnd){expired=true;if(screen==='editor')render();}},1000);}
function pauseClock(){if(doc&&sessionStart)doc.seconds=elapsed();baseSeconds=doc?.seconds||0;sessionStart=0;sessionEnd=0;clearInterval(timer);timer=null;}
function titleFor(text){return text.trim().split('\n')[0].slice(0,45)||'아직 쓰지 않은 이야기';}
function snapshot(){if(sessionStart)doc.seconds=elapsed();return {title:doc.title||titleFor(doc.body),body:doc.body,memo:doc.memo,sentence:doc.sentence,kind:doc.kind,status:doc.status,seconds:doc.seconds};}
function status(){const element=$('saveStatus');if(element){element.textContent=saveError?'저장하지 못했어요':saving?'저장 중…':demo?'둘러보기 · 서버에 저장하지 않아요':'서버에 저장했어요';element.className='caption '+(saveError?'status-error':'status-ok');}if($('saveError')){$('saveError').innerHTML=saveError?esc(saveError)+(user?.email?button('다시 로그인','reauthenticate','text-button'):''):'';}if($('retrySave'))$('retrySave').hidden=!saveError;}
function queueSave(){
 clearTimeout(saveTimer);saveTimer=null;
 if(!doc)return Promise.resolve();
 const target=doc,payload=snapshot(),isDemo=demo,owner=docOwner;pendingSaves++;saving=true;status();
 const task=saveChain.catch(()=>{}).then(async()=>{
  let saved;
  if(isDemo){saved={...payload,id:target.id||crypto.randomUUID(),version:(target.version||0)+1,updated:Date.now()};const index=demoDrafts.findIndex(d=>d.id===saved.id);if(index<0)demoDrafts.unshift(saved);else demoDrafts[index]=saved;}
  else {if(!store||!user||user.id!==owner)throw new Error('원고를 쓰던 계정으로 다시 로그인해주세요.');saved=await store.save(target.id,target.version,payload,owner);}
  target.id=saved.id;target.version=saved.version;target.updated=saved.updated;saveError='';
 });
 saveChain=task;
 return task.then(()=>{pendingSaves--;saving=pendingSaves>0;status();},error=>{pendingSaves--;saving=pendingSaves>0;saveError=error.message;status();throw error;});
}
function scheduleSave(){clearTimeout(saveTimer);if($('saveStatus'))$('saveStatus').textContent=demo?'변경 내용 반영 중…':'저장 대기 중…';saveTimer=setTimeout(()=>queueSave().catch(()=>{}),850);}
async function loadDrafts(){drafts=demo?[...demoDrafts].sort((a,b)=>b.updated-a.updated):await store.list();}
function go(next){screen=next;render();$('app').focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
function busy(work){return async()=>{if(navigationBusy)return;navigationBusy=true;try{await work();}catch(error){message('잠깐만요',error.message);}finally{navigationBusy=false;}};}
function formError(error){const el=$('authError');if(el)el.textContent=error.message;else message('잠깐만요',error.message);}
function reauthenticate(){
 if(!user?.email)return;
 $('messageTitle').textContent='쓰던 글은 그대로 두고, 다시 로그인해요.';
 $('messageText').textContent=user.email;
 $('messageActions').innerHTML=`<form id="reauthForm"><label for="reauthPassword">비밀번호</label><input id="reauthPassword" type="password" autocomplete="current-password" minlength="8" maxlength="128" required><p id="reauthError" class="error" role="alert"></p><div class="actions"><button class="primary" type="submit">다시 로그인하고 저장</button>${button('닫기','closeMessage','text-button')}</div></form>`;
 $('message').showModal();$('reauthPassword').focus();
 $('reauthForm').addEventListener('submit',async event=>{
  event.preventDefault();if(authSubmitting)return;authSubmitting=true;const submit=event.currentTarget.querySelector('[type=submit]');submit.disabled=true;
  try{const result=await store.signIn(user.email,$('reauthPassword').value);$('reauthPassword').value='';if(result.id!==docOwner)throw new Error('이 원고를 작성한 계정으로 로그인해주세요.');user=result;await queueSave();$('message').close();notify('다시 로그인하고 원고를 저장했어요.');}
  catch(error){$('reauthError').textContent=error.message;submit.disabled=false;}finally{authSubmitting=false;}
 });
}

function render(){
 $('previewBar').hidden=!demo;
 $('nav').innerHTML=user?`<span class="nav-name">${esc(user.name)} 작가님</span>${button('내 글','library','nav-button')}${backendAvailable?button(demo?'둘러보기 끝':'로그아웃',demo?'exitDemo':'logout','nav-button'):''}`:'';
 if(!backendAvailable)$('previewBar').textContent='공개 체험판 · 글은 임시로 유지되며 새로고침하면 사라져요. 계정 저장은 서버 버전에서 제공해요.';
 document.title=(screen==='editor'?'집필 중 · ':'')+'몽글작업실';
 let html='';
 if(screen==='auth'){
  html=`<div class="auth-layout"><section class="auth-welcome"><h1>어떤 이야기든,<br>작은 한 문장부터.</h1>${character()}<p>오늘의 문장을 남겨두면,<br>다음에 같은 자리에서 이어갈 수 있어요.</p></section><section class="auth-form"><div class="tabs" role="tablist" aria-label="작업실 입장 방식"><button role="tab" aria-selected="${authMode==='login'}" data-action="loginTab">다시 왔어요</button><button role="tab" aria-selected="${authMode==='register'}" data-action="registerTab">처음이에요</button></div><h2>${authMode==='login'?'나의 작업실로 들어가기':'나만의 작업실 만들기'}</h2><p class="muted">${authMode==='login'?'이메일과 비밀번호로 지난 글을 불러와요.':'이메일과 비밀번호로 나의 글을 보관해요.'}</p>${authInfo?`<p class="auth-info" role="status">${esc(authInfo)}</p>`:''}<form id="authForm">${authMode==='register'?`<label for="displayName">작가 이름 · 닉네임</label><input id="displayName" name="nickname" autocomplete="nickname" minlength="1" maxlength="24" value="${esc(authName)}" required placeholder="몽글이가 불러줄 이름">`:''}<label for="email">이메일</label><input id="email" name="email" type="email" autocomplete="username" maxlength="254" value="${esc(authEmail)}" required placeholder="writer@example.com"><label for="password">비밀번호</label><input id="password" name="password" type="password" autocomplete="${authMode==='login'?'current-password':'new-password'}" minlength="8" maxlength="128" required placeholder="8자 이상 입력해주세요"><p class="error" id="authError" role="alert"></p><button class="primary full" type="submit">${authMode==='login'?'작업실 들어가기':'작업실 만들기'}</button></form><p class="caption" style="margin-top:17px">이메일은 로그인에, 작가 이름은 닉네임으로 사용해요.${authMode==='register'?'<br>가입 확인 메일이 오면 링크를 눌러주세요.':''}</p>${button('로그인 없이 화면만 둘러보기','demo','text-button')}</section></div>`;
 }else if(screen==='home'){
  html=`<section class="page home center">${character()}<div class="home-introduction"><h1>몽글작업실은 한 번쯤 짧은 소설을 써보고 싶었던 작가님을 위해 만들어진 웹사이트예요.</h1><p>몽글작업실에서 작가님은 당장 쓰고 싶은 소재를 모르겠어도 소설 집필을 시작할 수 있고, 소설 쓰기가 너무 막막해도 시작할 수 있어요.<br><strong>우리가 도와줄게요!</strong></p><div class="home-question"><h2>먼저, 작가님은 지금 쓰고 싶은 장면이 있나요,<br class="desktop-break"> 아니면 막막한가요?</h2><p>골라주기만 하면, 우리가 시작을 도와줄게요!</p></div></div><div class="choices"><button class="choice mint" data-action="seed"><div class="icon" aria-hidden="true"><div class="sprout"><i class="stem"></i><i class="leaf"></i><i class="leaf r"></i></div></div><strong>아직 뭘 쓸지<br>모르겠어요</strong></button><button class="choice peach" data-action="scene"><div class="icon" aria-hidden="true"><div class="cloud"></div></div><strong>쓰고 싶은<br>장면이 있어요</strong></button><button class="choice lavender" data-action="continue"><div class="icon" aria-hidden="true"><div class="notebook"></div></div><strong>이어 쓰기 ↗</strong></button></div></section>`;
 }else if(screen==='generator'){
  const generated=!!sentenceParts;
  html=`<section class="page generator center"><div class="back-row">${button(generatorFrom==='scene'?'← 내 문장으로 돌아가기':'← 다시 고르기','backGenerator','text-button')}</div>${character(true)}<h1>첫 문장은 이거 어떤가요?</h1><p class="muted lead">작은 말 조각 세 개로, 뜻밖의 이야기를 만나봐요.</p><div class="generator-box"><div class="sentence-pieces ${generated?'is-generated pulse':''}" aria-label="문장 조각" aria-live="polite" aria-atomic="true">${['주어','목적어','서술어'].map((label,i)=>`<div class="piece ${['mint','peach','lavender'][i]}">${generated?'':`<span>${label}</span>`}<strong>${generated?esc(i===0?particle(sentenceParts[i],'이','가'):i===1?particle(sentenceParts[i],'을','를'):sentenceParts[i]):'?'}</strong></div>`).join('')}</div><div class="actions">${button(`<span class="shuffle" aria-hidden="true">⤨</span>${generated?'다시 섞어보기':'문장 만들기'}`,'shuffle','spin')}${generated?button('이 문장으로 이어 쓰기 →','useGenerated','primary'):''}</div><p class="help-line">조금 엉뚱해도 괜찮아요. 쓰면서 내 이야기로 바꿔보세요.</p></div></section>`;
 }else if(screen==='firstLine'){
  html=`<section class="page center"><div class="back-row">${button('← 다시 고르기','home','text-button')}</div>${character(true)}<h1>그럼 한 문장만<br>지금 작성해볼까요?</h1><p class="muted">떠오르는 장면에서, 가장 먼저 보이는 것부터요.</p><form id="firstLineForm" class="first-line"><label for="firstLine">나의 첫 문장</label><textarea id="firstLine" maxlength="500" required placeholder="그날, 나는…">${esc(firstLine)}</textarea><div class="actions"><button class="primary" type="submit">이 문장으로 이어 쓰기 →</button></div></form>${button('문장이 생각나지 않아요','needSentence','text-button')}</section>`;
 }else if(screen==='editor'){
  html=`<section class="page editor-page"><div class="editor-top row between"><div class="editor-heading"><div class="editor-companion" aria-hidden="true">${character(true,'profile')}</div><div><p class="editor-label">지금은, 이야기를 이어갈 시간</p><h1>${esc(doc.sentence||doc.title)}</h1></div></div><span class="timer" id="clock" role="timer" aria-label="남은 집필 시간">${clock()}</span></div>${expired?`<div class="banner"><strong>첫 10분을 썼어요.</strong> 지금 문장을 마치고 정리해도 좋아요.<div class="row">${button('마무리하기','finish','primary')}${button('5분 더 쓰기','extend','secondary')}</div></div>`:''}${doc.memo?`<p class="muted">지난번 남긴 메모 · ${esc(doc.memo)}</p>`:''}<div class="paper"><label for="manuscript" class="caption" style="margin:0 0 10px">나의 원고</label><textarea class="manuscript" id="manuscript" maxlength="100000" placeholder="한 문장 뒤에, 또 한 문장을 이어보세요.">${esc(doc.body)}</textarea></div>${help?`<div class="tip"><strong>몽글이의 작은 힌트</strong><p style="margin:5px 0">다음 문장이 막히면, 인물의 손이 무엇을 하는지 써보세요. 이유는 나중에 설명해도 괜찮아요.</p>${button('접기','help','text-button')}</div>`:''}<div class="editor-bottom"><span id="saveStatus" class="caption"></span><div class="row">${button('막혔어요','help','text-button')}${button('여기까지 쓰기','finish','primary')}</div></div><p id="saveError" class="error" role="alert"></p>${button('저장 재시도','retrySave','text-button','id="retrySave" hidden')}</section>`;
 }else if(screen==='finish'){
  const hasText=!!doc.body.trim();
  html=`<section class="page finish center">${character(true)}<h1>${hasText?'다음에는 여기서 이어가요.':'고른 문장은 남겨둘게요.'}</h1><p class="muted">${hasText?'오늘 쓴 글에, 작은 책갈피 하나.':'오늘은 여기까지여도 괜찮아요.'}</p><div class="paper excerpt" style="margin:25px 0">${esc(hasText?doc.body.slice(-300):doc.sentence)}</div><label for="nextMemo">다음에 쓸 장면이 떠오르면 한 줄만. <span class="caption">선택</span></label><textarea id="nextMemo" maxlength="1000" placeholder="예: 열쇠를 들고 옆집 문을 두드리는 장면">${esc(doc.memo)}</textarea><div class="actions">${button('오늘은 여기까지','complete','primary')}${button('조금 더 쓰기','resumeCurrent','text-button')}</div><p id="saveError" class="error" role="alert"></p>${button('저장 재시도','retrySave','text-button','id="retrySave" hidden')}</section>`;
 }else if(screen==='library'){
  html=`<section class="page"><div class="shelf-title row between"><div class="shelf-heading"><div class="page-companion">${character(true,'reading')}</div><div><h1>나의 작은 책장</h1><p class="muted">잠시 멈춘 이야기들을 이어가요.</p></div></div>${button('새 글 시작하기','home','secondary')}</div>${drafts.length?drafts.map(d=>`<article class="book-card"><div class="book-spine" aria-hidden="true">≋</div><div class="book-content"><h2>${esc(d.title||titleFor(d.body))}</h2><p>${new Date(d.updated).toLocaleDateString('ko-KR')} · ${d.status==='finished'?'이번 작업 마침':'작성 중'}</p>${d.memo?`<p>다음 장면 · ${esc(d.memo)}</p>`:''}</div><div class="book-actions">${button('이어 쓰기','resume','secondary',`data-id="${esc(d.id)}"`)}${button('읽어보기','read','text-button',`data-id="${esc(d.id)}"`)}</div></article>`).join(''):`<div class="empty"><h2>아직 책장이 비어 있어요.</h2><p class="muted">첫 문장 하나부터 남겨볼까요?</p><div class="actions">${button('첫 글 시작하기','home','primary')}</div></div>`}</section>`;
 }else if(screen==='read'){
  const d=drafts.find(d=>d.id===readId);
  html=`<section class="page"><div class="back-row">${button('← 내 글로','library','text-button')}</div><div class="reading-companion page-companion">${character(true,'reading')}</div><label for="readingTitle">글 제목</label><input class="title-input" id="readingTitle" maxlength="120" value="${esc(d.title)}"><p class="muted">${new Date(d.updated).toLocaleDateString('ko-KR')}</p><div class="paper reading">${esc(d.body||'아직 원고를 쓰지 않았어요.')}</div>${d.memo?`<div class="tip">다음에 쓸 장면 · ${esc(d.memo)}</div>`:''}<div class="actions">${button('이어서 쓰기','resume','primary',`data-id="${esc(d.id)}"`)}${button('제목 저장','rename','text-button')}</div><p id="saveError" class="error" role="alert"></p></section>`;
 }
 $('app').innerHTML=html;
 if(screen==='editor')status();
 if(screen==='auth')$('authForm').addEventListener('submit',submitAuth);
 if(screen==='firstLine')$('firstLineForm').addEventListener('submit',event=>{event.preventDefault();firstLine=$('firstLine').value.trim();if(firstLine)startDocument(firstLine,'scene');});
 if($('firstLine'))$('firstLine').addEventListener('input',event=>firstLine=event.target.value);
 if($('manuscript'))$('manuscript').addEventListener('input',event=>{doc.body=event.target.value;scheduleSave();});
 if($('nextMemo'))$('nextMemo').addEventListener('input',event=>{doc.memo=event.target.value;scheduleSave();});
}

async function submitAuth(event){
 event.preventDefault();if(authSubmitting)return;const form=event.currentTarget,submit=form.querySelector('[type=submit]');submit.disabled=true;authSubmitting=true;$('authError').textContent='';authEmail=$('email').value.trim();authName=$('displayName')?.value.trim()||authName;
 try {
  if(!store)throw new Error('로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해주세요.');
  const password=$('password').value;
  if(authMode==='register'){
   const result=await store.signUp(authEmail,password,authName,appUrl.href);$('password').value='';
   if(result.needsConfirmation){authInfo='가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해주세요. 메일이 없으면 스팸함도 확인해주세요.';authMode='login';render();return;}
   user=result.user;
  }else{user=await store.signIn(authEmail,password);$('password').value='';}
  authInfo='';go('home');
 }catch(error){formError(error);submit.disabled=false;}finally{authSubmitting=false;}
}
function startDocument(sentence,kind){
 if(navigationBusy)return;
 doc={id:crypto.randomUUID(),version:0,title:titleFor(sentence),body:sentence+'\n',memo:'',sentence,kind,status:'draft',seconds:0};docOwner=user?.id;saveError='';help=false;startClock();go('editor');queueSave().catch(()=>{});setTimeout(()=>{const el=$('manuscript');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length);}},0);
}
async function leaveEditor(){if(doc&&['editor','finish','read'].includes(screen)){await queueSave();pauseClock();}}
async function openLibrary(){await leaveEditor();await loadDrafts();go('library');}
async function resume(id){const d=drafts.find(d=>d.id===id);if(!d)return;doc={...d};docOwner=user?.id;doc.status='draft';saveError='';help=false;startClock();go('editor');await queueSave();}

document.addEventListener('click',event=>{
 const target=event.target.closest('[data-action]');if(!target)return;
 const action=target.dataset.action;
 const routes={
  closeMessage:()=> $('message').close(),reauthenticate,
  loginTab:()=>{authMode='login';render();},registerTab:()=>{authMode='register';render();},
  demo:()=>{demo=true;demoDrafts=[];user={name:'둘러보는'};go('home');},
  exitDemo:()=>{clearTimeout(saveTimer);pauseClock();demo=false;user=null;doc=null;saveError='';authMode='login';go('auth');},
  home:async()=>{if(!user){go('auth');return;}await leaveEditor();go('home');},
  seed:()=>{sentenceParts=null;generatorFrom='home';go('generator');},
  scene:()=>{firstLine='';go('firstLine');},
  needSentence:()=>{sentenceParts=null;generatorFrom='scene';go('generator');},
  backGenerator:()=>go(generatorFrom==='scene'?'firstLine':'home'),
  shuffle:()=>{const old=currentSentence();do{sentenceParts=[randomItem(subjects),randomItem(objects),randomItem(verbs)];}while(currentSentence()===old);render();},
  useGenerated:()=>{if(sentenceParts)startDocument(currentSentence(),'seed');},
  help:()=>{help=!help;render();},
  extend:()=>{if(sessionStart)doc.seconds=elapsed();startClock(5);render();},
  finish:async()=>{await queueSave();pauseClock();go('finish');},
  resumeCurrent:()=>{startClock();go('editor');},
  retrySave:async()=>{await queueSave();notify(demo?'변경 내용을 반영했어요.':'서버에 저장했어요.');},
  complete:async()=>{doc.status='finished';await queueSave();pauseClock();go('home');notify(demo?'둘러보기 책장에 임시로 남겨뒀어요.':'오늘의 글을 책장에 남겨뒀어요.');},
  library:openLibrary,
  continue:async()=>{await loadDrafts();if(drafts.length===1)await resume(drafts[0].id);else go('library');},
  resume:()=>resume(target.dataset.id),
  read:()=>{readId=target.dataset.id;doc={...drafts.find(d=>d.id===readId)};docOwner=user?.id;saveError='';go('read');},
  rename:async()=>{const title=$('readingTitle').value.trim();if(!title)throw new Error('제목을 한 글자 이상 적어주세요.');doc={...drafts.find(d=>d.id===readId),title};await queueSave();await loadDrafts();notify('제목을 바꿨어요.');},
  logout:async()=>{await leaveEditor();await store.signOut();user=null;doc=null;docOwner=null;drafts=[];go('auth');}
 };
 if(routes[action]){
  const syncActions=['closeMessage','reauthenticate','loginTab','registerTab','demo','exitDemo','seed','scene','needSentence','backGenerator','shuffle','help','extend','resumeCurrent','read'];
  if(action==='useGenerated')routes[action]();else if(syncActions.includes(action)){if(!navigationBusy)routes[action]();}else busy(routes[action])();
 }
});
window.addEventListener('beforeunload',event=>{if(!demo&&(saving||saveTimer||saveError)&&doc){event.preventDefault();event.returnValue='';}});
async function init(){
 if(!backendAvailable){demo=true;user={name:'체험 중인'};go('home');return;}
 render();
 if(!store){$('authError').textContent='로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해주세요.';return;}
 try{user=await store.currentUser();if(user)go('home');}catch(error){$('authError').textContent=error.message;}
 store.onChange((event,nextUser)=>{
  if(demo||authSubmitting)return;
  // Never run async Supabase calls inside the SDK's auth callback.
  if(event==='SIGNED_OUT'&&user){
   if(doc&&['editor','finish','read'].includes(screen)) {saveError='로그인이 해제됐어요. 원고를 복사해 둔 뒤 다시 로그인해주세요.';status();}
   else{user=null;doc=null;drafts=[];go('auth');}
  }else if(nextUser){
   if(user&&user.id!==nextUser.id&&doc){saveError='다른 계정으로 바뀌었어요. 원고를 복사해 둔 뒤 새로고침해주세요.';status();return;}
   user=nextUser;if(screen==='auth')go('home');
  }
 });
}
init();
