import { randomUUID } from 'node:crypto';
import { logger } from '../../config/logger.js';
import { checkDatabaseReadiness } from '../../database/readiness.js';
import { AppError } from '../../utils/app-error.js';
import { automaticCandidates, generateCycle } from './billing-plans.repository.js';
import { businessDate } from './schedule.js';

export async function runAutomaticDraftPoll() {
  if(!await checkDatabaseReadiness())return;
  const today=businessDate();
  const candidates=await automaticCandidates(today);
  for(const p of candidates) {
    try {
      await generateCycle(p.id,{periodStart:p.periodStart,fxRate:null,fxRateDate:null,confirmPartialFullRate:false},`"${p.version}"`,{userId:null,requestId:randomUUID()},true,today);
    } catch(error) {
      // Expected validation/staleness is visible in the cycle or next-period UI;
      // do not log SQL, customer data, payloads or secrets.
      logger.warn({planId:p.id,code:error instanceof AppError?error.code:'INTERNAL_ERROR'},'Recurring draft poll did not generate a draft.');
    }
  }
}
/** Disabled until the owner explicitly enables auto generation after schedule review. */
export function startRecurringDraftWorker(enabled=process.env.RECURRING_AUTO_DRAFTS==='1',poll=runAutomaticDraftPoll,intervalMs=60000) {
  if(!enabled)return ()=>{};
  let busy=false,stopped=false;
  const tick=async()=>{
    if(busy||stopped)return;
    busy=true;
    try{await poll();}
    catch{logger.error('Recurring draft poll failed; no automatic transaction retry.');}
    finally{busy=false;}
  };
  const timer=setInterval(()=>{void tick();},intervalMs);
  timer.unref();
  void tick();
  return ()=>{stopped=true;clearInterval(timer);};
}
