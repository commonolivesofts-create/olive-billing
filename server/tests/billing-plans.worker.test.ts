import { afterEach, describe, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({check:vi.fn(),candidates:vi.fn(),generate:vi.fn()}));
vi.mock('../src/database/readiness.js',()=>({checkDatabaseReadiness:m.check}));
vi.mock('../src/modules/billing-plans/billing-plans.repository.js',()=>({automaticCandidates:m.candidates,generateCycle:m.generate}));
import { startRecurringDraftWorker,runAutomaticDraftPoll } from '../src/modules/billing-plans/billing-plans.worker.js';
afterEach(()=>vi.useRealTimers());
describe('Automatic generation control',()=>{
 it('does nothing when disabled',()=>{const poll=vi.fn();const stop=startRecurringDraftWorker(false,poll);stop();expect(poll).not.toHaveBeenCalled();});
 it('does not overlap slow polls; stop prevents further work',async()=>{
  vi.useFakeTimers();
  let unblock!:()=>void;
  const poll=vi.fn(()=>new Promise<void>(resolve=>{unblock=resolve;}));
  const stop=startRecurringDraftWorker(true,poll,1000);
  await vi.advanceTimersByTimeAsync(3000);expect(poll).toHaveBeenCalledTimes(1);
  unblock();await vi.advanceTimersByTimeAsync(1000);expect(poll).toHaveBeenCalledTimes(2);
  stop();unblock();await vi.advanceTimersByTimeAsync(3000);expect(poll).toHaveBeenCalledTimes(2);
 });
 it('never writes if readiness fails',async()=>{m.check.mockResolvedValue(false);await runAutomaticDraftPoll();expect(m.candidates).not.toHaveBeenCalled();});
 it('passes a system actor and expected period for due plans',async()=>{
  m.check.mockResolvedValue(true);m.candidates.mockResolvedValue([{id:'9',version:2,periodStart:'2026-01-01'}]);
  await runAutomaticDraftPoll();expect(m.generate).toHaveBeenCalledWith('9',{periodStart:'2026-01-01',fxRate:null,fxRateDate:null,confirmPartialFullRate:false},'"2"',expect.objectContaining({userId:null}),true,expect.any(String));
 });
});
