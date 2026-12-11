import {getAppRole,getStaffRole} from '@/lib/security/roles'
import {requireApplicationUser} from '@/lib/security/auth'
import {createAdminClient} from '@/lib/supabase/admin'
import {failure,reply,sameOrigin} from '@/lib/issuedReceipts/server'
import {canValidateReimbursement,validId,validDate,todayInItaly} from '@/lib/reimbursements/model'
import {freshUser,staffOptions} from '@/lib/reimbursements/server'
import {cents} from '@/lib/staffAdvances/model'
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const user=await freshUser((await requireApplicationUser()).user);sameOrigin(request)
 const manager=canValidateReimbursement(user,process.env.ADMIN_EMAILS||''),role=getAppRole(user,process.env.ADMIN_EMAILS||''),isRS=role==='rs'
 const quota=validId((await params).id),body=await request.json(),db=createAdminClient()
 if(body.action==='request'){
  if(manager||isRS||!getStaffRole(user,process.env.ADMIN_EMAILS||''))return reply({error:'Solo un capo o aiuto capo può segnalare la restituzione della propria quota'},403)
  const {data:share,error}=await db.from('quote_anticipi_capi').select('staff_id').eq('id',quota).maybeSingle()
  if(error||!share||share.staff_id!==user.id)return reply({error:'Puoi inviare una richiesta soltanto per la tua quota'},403)
  const amount=cents(body.amount),date=validDate(body.date),method=String(body.method||'')
  if(date>todayInItaly()||!['Contanti','Carta','Bonifico'].includes(method))throw Error('Data o metodo non validi')
  if(body.confirmed!==true)throw Error('Conferma di aver già restituito il denaro alla cassa')
  const actorName=typeof user.user_metadata?.name==='string'&&user.user_metadata.name.trim()?user.user_metadata.name.trim():user.email||'Utente'
  const {data,error:rpcError}=await db.rpc('request_staff_return',{p_id:validId(body.id),p_quota:quota,p_actor:user.id,p_actor_name:actorName,p_amount:amount/100,p_date:date,p_method:method})
  if(rpcError)throw Error(rpcError.message||'Richiesta non inviata: controlla il residuo e le richieste già in attesa')
  return reply({ok:true,id:data},201)
 }
 if(body.action==='approve'||body.action==='reject'){
  if(!manager)return reply({error:'Solo tesoriere o admin possono autorizzare le restituzioni'},403)
  const requestId=validId(body.requestId),actor=(await staffOptions()).find(u=>u.id===user.id)
  if(!actor)throw Error('Account non abilitato')
  const {data,error}=await db.rpc('review_staff_return_request',{p_id:requestId,p_actor:user.id,p_actor_name:actor.name,p_approve:body.action==='approve'})
  if(error)throw Error(error.message||'Impossibile gestire la richiesta')
  return reply({ok:true,movementId:data})
 }
 if(!manager)return reply({error:'Solo tesoriere o admin possono registrare direttamente una restituzione'},403)
 if(body.confirmed!==true)throw Error('Conferma che il denaro sia stato effettivamente restituito')
 const id=validId(body.id),amount=cents(body.amount),date=validDate(body.date),method=String(body.method||'')
 const {data:share,error:shareError}=await db.from('quote_anticipi_capi').select('quota').eq('id',quota).maybeSingle()
 if(shareError||!share)return reply({error:'Quota non disponibile'},404)
 if(amount>Math.round(Number(share.quota)*100))throw Error('Importo non valido')
 if(date>todayInItaly()||!['Contanti','Carta','Bonifico'].includes(method))throw Error('Data o metodo non validi')
 const actor=(await staffOptions()).find(u=>u.id===user.id);if(!actor)throw Error('Account non abilitato')
 if(id===quota)throw Error('Identificativo restituzione non valido')
 const {data,error}=await db.rpc('record_staff_return',{p_id:id,p_quota:quota,p_actor:user.id,p_actor_name:actor.name,p_amount:amount/100,p_date:date,p_method:method})
 if(error)throw Error('Restituzione non confermata: verifica importo residuo, data e anno aperto. Ricarica l’elenco prima di riprovare.')
 return reply({ok:true,id:data})
}catch(e){return failure(e)}}