import { authorizationErrorResponse, requireAuthenticatedUser } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAnnualBoys, resolveAnnualYear, writeAnnualBoy, type AnnualCensus } from '@/lib/annualRoster/server'

export const dynamic = 'force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const failure=(error:unknown)=>authorizationErrorResponse(error)||reply({error:error instanceof Error?error.message:'Operazione non riuscita'},400)

export async function GET(request: Request) {
  try {
    await requireAuthenticatedUser()
    const params = new URL(request.url).searchParams
    const year = await resolveAnnualYear(params.has('year') ? params.get('year') : undefined)
    return reply({data:await getAnnualBoys(year,params.get('includeArchived')!=='false'),year})
  } catch(error) { return failure(error) }
}

async function write(request: Request, create: boolean) {
  let actorId: string | null = null
  let auditBoyId: string | null = null
  let auditYear: string | null = null
  let censusPaymentTouched = false
  let auditAfterState: Record<string, unknown> = {}
  const writeCensusAudit = async (outcome: 'SUCCESS' | 'FAILED', errorMessage?: string) => {
    if (!actorId || !auditBoyId || !censusPaymentTouched) return
    try {
      const admin = createAdminClient()
      const { error } = await (admin as any).from('payment_audit_logs').insert({
        actor_id: actorId,
        source_table: 'api_sync',
        source_id: auditBoyId,
        operation: 'SYNC',
        ragazzo_id: auditBoyId,
        paid_after: auditAfterState.quota_censimento ?? null,
        amount_after: auditAfterState.importo_censimento ?? null,
        method_after: auditAfterState.metodo ?? null,
        outcome,
        error_message: errorMessage || null,
        after_data: { anno_scout: auditYear, ...auditAfterState }
      })
      if (error) throw error
    } catch (error) {
      console.error('[CENSUS_AUDIT_WRITE_FAILED]', JSON.stringify({
        ragazzoId: auditBoyId,
        outcome,
        error: error instanceof Error ? error.message : 'Errore scrittura audit'
      }))
    }
  }

  try {
    const user = await requireAuthenticatedUser()
    actorId = user.id
    if(request.headers.get('sec-fetch-site')==='cross-site'||(request.headers.get('origin')&&request.headers.get('origin')!==new URL(request.url).origin))return reply({error:'Richiesta non consentita'},403)
    if(Number(request.headers.get('content-length')||0)>200000)throw new Error('Dati troppo grandi')
    const input=await request.json()
    if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Dati non validi')
    if(!create&&typeof input.id!=='string')throw new Error('Ragazzo non valido')
    if(input.census!==undefined&&(!input.census||typeof input.census!=='object'||Array.isArray(input.census)||Object.keys(input.census).some(key=>!['method','date'].includes(key))))throw new Error('Dati censimento non validi')
    const year=await resolveAnnualYear(input.year)
    const changes = input.changes && typeof input.changes === 'object' && !Array.isArray(input.changes)
      ? input.changes as Record<string, unknown>
      : {}
    censusPaymentTouched = Object.prototype.hasOwnProperty.call(changes, 'quota_censimento') || input.census !== undefined
    auditBoyId = create ? null : input.id
    auditYear = year
    const data=await writeAnnualBoy(year,create?null:input.id,changes,input.census as AnnualCensus|undefined)
    auditBoyId = create ? data.id : input.id
    auditYear = year
    auditAfterState = {
      quota_censimento: data.quota_censimento,
      importo_censimento: data.importo_censimento,
      metodo: input.census?.method ?? null,
      data: input.census?.date ?? null
    }
    await writeCensusAudit('SUCCESS')
    return reply({data,year},create?201:200)
  }catch(error){
    await writeCensusAudit('FAILED', error instanceof Error ? error.message : 'Operazione non riuscita')
    return failure(error)
  }
}
export async function POST(request: Request) { return write(request,true) }
export async function PATCH(request: Request) { return write(request,false) }
