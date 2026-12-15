'use strict';
// Supabase SDK is kept outside the UI so auth/storage behavior can be checked independently.
window.createMongleStore = function createMongleStore(client) {
 const columns='id,user_id,title,body,memo,sentence,kind,status,seconds,version,last_write_id,updated_at';
 const friendly = error => {
  const code=error?.code||'';
  const messages={invalid_credentials:'이메일이나 비밀번호가 맞지 않아요.',email_not_confirmed:'가입 확인 메일의 링크를 먼저 눌러주세요.',user_already_exists:'이미 가입한 이메일이에요. 다시 왔어요에서 로그인해주세요.',over_email_send_rate_limit:'메일 전송 요청이 많아요. 잠시 후 다시 시도해주세요.',over_request_rate_limit:'요청이 많아요. 잠시 후 다시 시도해주세요.',weak_password:'비밀번호는 8자 이상으로 더 강하게 정해주세요.',signup_disabled:'현재 새 가입이 닫혀 있어요.',email_address_invalid:'올바른 이메일 주소를 입력해주세요.',PGRST205:'글 저장 공간이 아직 준비되지 않았어요. 잠시 후 다시 시도해주세요.', '42501':'이 글에 접근할 권한이 없어요. 다시 로그인해주세요.'};
  if(code==='email_address_not_authorized')messages[code]='현재 가입 메일은 프로젝트에 등록된 이메일로만 보낼 수 있어요. 다른 이메일 가입은 발송 설정이 필요해요.';
  return Object.assign(new Error(messages[code]||(error?.status===0||/fetch|network/i.test(error?.message||'')?'연결이 끊겼어요. 입력한 글은 그대로 두고 저장을 다시 시도해주세요.':'요청을 완료하지 못했어요. 잠시 후 다시 시도해주세요.')),{code,status:error?.status});
 };
 const check = result => {if(result.error)throw friendly(result.error);return result.data;};
 const profile = u => u?{id:u.id,email:u.email,name:u.user_metadata?.display_name||u.email?.split('@')[0]||'몽글'}:null;
 const draft = row => ({...row,updated:Date.parse(row.updated_at)});
 async function account() {const data=check(await client.auth.getUser());if(!data.user)throw Object.assign(new Error('다시 로그인해주세요. 입력 중인 글은 화면에 남아 있어요.'),{status:401});return data.user;}
 const conflict=()=>Object.assign(new Error('다른 창에서 이 글이 바뀌었어요. 현재 원고를 복사해 둔 뒤 새로고침해주세요.'),{code:'CONFLICT'});
 return {
  async currentUser(){const {data,error}=await client.auth.getSession();if(error)throw friendly(error);return profile(data.session?.user);},
  async signIn(email,password){const data=check(await client.auth.signInWithPassword({email,password}));return profile(data.user);},
  async signUp(email,password,name,redirectTo){const data=check(await client.auth.signUp({email,password,options:{data:{display_name:name},emailRedirectTo:redirectTo}}));return {user:data.session?profile(data.user):null,needsConfirmation:!data.session};},
  async signOut(){check(await client.auth.signOut({scope:'local'}));},
  async list(){await account();return check(await client.from('mongle_drafts').select(columns).order('updated_at',{ascending:false})).map(draft);},
  async save(id,version,payload,expectedUserId){
   const u=await account();if(expectedUserId&&u.id!==expectedUserId)throw new Error('원고를 쓰던 계정으로 다시 로그인해주세요.');const writeId=crypto.randomUUID();
   const safe={title:payload.title,body:payload.body,memo:payload.memo,sentence:payload.sentence,kind:payload.kind,status:payload.status,seconds:payload.seconds,last_write_id:writeId};
   const query=version>0?client.from('mongle_drafts').update(safe).eq('id',id).eq('version',version):client.from('mongle_drafts').insert({...safe,id,user_id:u.id});
   const result=await query.select(columns).maybeSingle();
   if(!result.error&&result.data)return draft(result.data);
   // If the response was lost after a successful write, acknowledge that same write.
   const recovered=await client.from('mongle_drafts').select(columns).eq('id',id).maybeSingle();
   if(recovered.data?.last_write_id===writeId)return draft(recovered.data);
   if(!result.error||result.error.code==='23505')throw conflict();
   throw friendly(result.error);
  },
  onChange(callback){return client.auth.onAuthStateChange((event,session)=>callback(event,profile(session?.user)));},
  friendly
 };
};
