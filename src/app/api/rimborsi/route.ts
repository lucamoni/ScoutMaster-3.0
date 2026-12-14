import {createHash} from 'node:crypto'
import {requireApplicationUser} from '@/lib/security/auth'
import {createAdminClient} from '@/lib/supabase/admin'
import {failure,reply,sameOrigin} from '@/lib/issuedReceipts/server'
import {validateReceiptFile} from '@/lib/receipts'
import {parseRequest,canValidateReimbursement} from '@/lib/reimbursements/model'
import {getAppRole} from '@/lib/security/roles'
import {freshUser,staffOptions,listRequests} from '@/lib/reimbursements/server'
export const dynamic='force-dynamic'
export async function GET(){try{const user=await freshUser((await requireApplicationUser()).user);const isRS=getAppRole(user,process.env.ADMIN_EMAILS||'')==='rs';return reply({requests:await listRequests(user),users:isRS?[]:await staffOptions(),canValidate:canValidateReimbursement(user,process.env.ADMIN_EMAILS||'')})}catch(e){return failure(e)}}
export async function POST(request:Request){try{
 const user=await freshUser((await requireApplicationUser()).user);sameOrigin(request)
 const isJSON=request.headers.get('content-type')?.includes('application/json')||false
 const body=isJSON?await request.json() as Record<string,unknown>:null
 const form=isJSON?null:await request.formData()
 const isRS=getAppRole(user,process.env.ADMIN_EMAILS||'')==='rs'
 const source=isJSON?(body?.metadata as Record<string,unknown>||{}):Object.fromEntries(form!.entries())
 const data=parseRequest({...source,beneficiary:isRS?user.id:source.beneficiary})
 const options=isRS?[]:await staffOptions(),beneficiary=isRS?{id:user.id,name:typeof user.user_metadata?.name==='string'&&user.user_metadata.name.trim()?user.user_metadata.name.trim():user.email||'Utente R/S'}:options.find(u=>u.id===data.beneficiary)
 if(!beneficiary)throw Error('Scegli un utente attivo per il rimborso')
 const creator={id:user.id,name:typeof user.user_metadata?.name==='string'&&user.user_metadata.name.trim()?user.user_metadata.name.trim():user.email||'Utente'}
 const db=createAdminClient(),file=isJSON?null:form!.get('file')
 let bytes:Uint8Array|null=null,contentType='',filename:string|null=null,path:string|null=null
 if(isJSON){
  filename=typeof body?.fileName==='string'?body.fileName.slice(0,160):null
  path=typeof body?.filePath==='string'?body.filePath:null
  if(path){
   if(!filename||!path.startsWith(`${user.id}/${data.id}/`)||path.includes('..'))throw Error('Percorso allegato non valido')
   const folder=`${user.id}/${data.id}`,basename=path.slice(folder.length+1)
   const listed=await db.storage.from('rimborsi').list(folder,{limit:100,search:basename})
   if(listed.error||!listed.data?.some(item=>item.name===basename))throw Error('Allegato non trovato nello spazio privato')
  }else if(filename)throw Error('Percorso allegato mancante')
 }else if(file instanceof File&&file.size){
  contentType=validateReceiptFile(file);if(file.size>3145728)throw Error('Allegato troppo grande: usa il nuovo caricamento fino a 10 MB')
  bytes=new Uint8Array(await file.arrayBuffer());filename=file.name.slice(0,160);path=`${user.id}/${data.id}/${filename.normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g,'_')}`
 }
 if(isRS&&data.beneficiary!==user.id)throw Error('Un account R/S può richiedere rimborsi soltanto per sé')
 const fingerprint=createHash('sha256').update(JSON.stringify(data)).update(filename||'').update(isJSON?String(body?.fileSize||''):path||'').update(bytes||'').digest('hex')
 const {data:existing,error:readError}=await db.from('rimborsi').select('created_by,fingerprint,file_path').eq('id',data.id).maybeSingle()
 if(readError)throw Error('Impossibile verificare la richiesta')
 if(existing){if(existing.created_by===user.id&&existing.fingerprint===fingerprint){if(path&&existing.file_path!==path)await db.storage.from('rimborsi').remove([path]);return reply({ok:true,id:data.id})}throw Error('Richiesta già salvata: ricarica la pagina per inserirne una nuova')}
 if(bytes&&path){const {error}=await db.storage.from('rimborsi').upload(path,bytes,{contentType,upsert:false});if(error)throw Error('Allegato non salvato. Riprova senza chiudere la finestra.')}
 const {error}=await db.from('rimborsi').insert({id:data.id,created_by:user.id,created_by_name:creator.name,beneficiary_id:beneficiary.id,beneficiary_name:beneficiary.name,anno_scout:data.year,data_spesa:data.date,importo:data.amount,categoria:data.category,momento_anno:data.period,note:data.note,file_path:path,file_name:filename,fingerprint})
 if(error){const check=await db.from('rimborsi').select('created_by,fingerprint').eq('id',data.id).maybeSingle();if(check.data?.created_by===user.id&&check.data.fingerprint===fingerprint){if(path&&check.data.file_path!==path)await db.storage.from('rimborsi').remove([path]);return reply({ok:true,id:data.id)}if(path&&!check.error&&!check.data)await db.storage.from('rimborsi').remove([path]);throw Error('Richiesta non confermata: ricarica l’elenco prima di riprovare')}
 return reply({ok:true,id:data.id},201)
}catch(e){return failure(e)}}
