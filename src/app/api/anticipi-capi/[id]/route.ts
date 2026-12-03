import {getAppRole} from '@/lib/security/roles'
import {requireApplicationUser} from '@/lib/security/auth'
import {createAdminClient} from '@/lib/supabase/admin'
import {failure,reply,sameOrigin} from '@/lib/issuedReceipts/server'
import {canValidateReimbursement,validId,validDate,todayInItaly} from '@/lib/reimbursements/model'
import {freshUser,staffOptions} from '@/lib/reimbursements/server'
import {cents} from '@/lib/staffAdvances/model'
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const user=await freshUser((await requireApplicationUser()).user);sameOrigin(request)
 const manager=canValidateReimbursement(user,process.env.ADMIN_EMAILS||''),isRS=getAppRole(user,process.env.ADMIN_EMAILS||'')==='rs'
 if(!manager&&!isRS)return reply({error:'Permessi insufficienti per registrare la restituzione'},403)
 const quota=validId((await params).id),body=await request.json(),id=validId(body.id),amount=cents(body.amount),date=validDate(body.date),method=String(body.method||'')
 const db=createAdminClient();const {data:share,error:shareError}=await db.from('quote_anticipi_capi').select('staff_id,staff_name,quota').eq('id',quota).maybeSingle()
 if(shareError||!share||(!manager&&share.staff_id!==user.id))return reply({error:'Puoi registrare soltanto la restituzione della tua quota'},403)
 if(amount>Math.round(Number(share.quota)*100))throw Error('Importo non valido')

 if(body.confirmed!==true)throw Error('Conferma che il denaro sia stato effettivamente restituito')
 if(date>todayInItaly()||!['Contanti','Carta','Bonifico'].includes(method))throw Error('Data o metodo non validi')
 const actor=manager?(await staffOptions()).find(u=>u.id===user.id):null,actorName=actor?.name||(typeof user.user_metadata?.name==='string'&&user.user_metadata.name.trim()?user.user_metadata.name.trim():user.email||'Utente R/S')
 if(manager&&!actor)throw Error('Account non abilitato')
 if(id===quota)throw Error('Identificativo restituzione non valido')
 const {data,error}=await db.rpc('record_staff_return',{p_id:id,p_quota:quota,p_actor:user.id,p_actor_name:actorName,p_amount:amount/100,p_date:date,p_method:method})
 if(error)throw Error('Restituzione non confermata: verifica importo residuo, data e anno aperto. Ricarica l’elenco prima di riprovare.')
 return reply({ok:true,id:data})
}catch(e){return failure(e)}}
