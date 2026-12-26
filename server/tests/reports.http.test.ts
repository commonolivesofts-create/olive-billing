import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestIdMiddleware } from '../src/middleware/request-id.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { AppError } from '../src/utils/app-error.js';
const m=vi.hoisted(()=>({findAuthUserById:vi.fn(),dashboard:vi.fn(),customerHistory:vi.fn(),exportHistory:vi.fn()}));
vi.mock('../src/modules/auth/user.repository.js',()=>({findAuthUserById:m.findAuthUserById}));
vi.mock('../src/modules/reports/reports.repository.js',()=>m);
import router from '../src/modules/reports/reports.routes.js';
const app=express();
app.use(requestIdMiddleware,(req,_res,next)=>{req.session={userId:req.get('X-Test-User')} as typeof req.session;next();});
app.use('/reports',router);app.use(errorHandler);
const auth={'X-Test-User':'1'},base='/reports';
beforeEach(()=>{
  m.findAuthUserById.mockResolvedValue({isActive:true});
  m.dashboard.mockResolvedValue({asOf:'2026-12-25',currencySummary:[]});
  m.customerHistory.mockResolvedValue({asOf:'2026-12-25',currencySummary:[],items:[],pagination:{totalRecords:0}});
  m.exportHistory.mockResolvedValue([]);
});
describe('P12 authenticated GET API',()=>{
  it.each(['/dashboard','/customer-history','/customer-history/export'])('rejects anonymous %s',async path=>{
    const r=await request(app).get(base+path);
    expect(r.status).toBe(401);expect(r.headers['cache-control']).toContain('no-store');
    expect(m.dashboard).not.toHaveBeenCalled();expect(m.customerHistory).not.toHaveBeenCalled();expect(m.exportHistory).not.toHaveBeenCalled();
  });
  it('rejects inactive user',async()=>{m.findAuthUserById.mockResolvedValueOnce({isActive:false});expect((await request(app).get(base+'/dashboard').set(auth)).status).toBe(401);});
  it('returns envelope and defaults for dashboard',async()=>{
    const r=await request(app).get(base+'/dashboard?currency=USD&customerId=8').set(auth);
    expect(r.status).toBe(200);expect(r.body.success).toBe(true);expect(r.body.requestId).toBe(r.headers['x-request-id']);
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(m.dashboard).toHaveBeenCalledWith({customerId:'8',currency:'USD',page:1,limit:25});
  });
  it('returns history with service dates and payment status',async()=>{
    const r=await request(app).get(base+'/customer-history?financialYear=2026-27&periodFrom=2026-05-01&periodTo=2026-05-31&paymentStatus=PAID&page=2&limit=10').set(auth);
    expect(r.status).toBe(200);expect(m.customerHistory).toHaveBeenCalledWith({financialYear:'2026-27',periodFrom:'2026-05-01',periodTo:'2026-05-31',paymentStatus:'PAID',page:2,limit:10});
  });
  it.each(['currency=usd','customerId=0','customerId=18446744073709551616','dateFrom=2026-02-30',
    'dateFrom=2026-12-02&dateTo=2026-12-01','limit=101','page=0','unknown=x','currency=INR&currency=USD'])('rejects bad dashboard query %s',async query=>{
    const r=await request(app).get(base+'/dashboard?'+query).set(auth);expect(r.status).toBe(422);expect(r.body.error.code).toBe('VALIDATION_ERROR');expect(m.dashboard).not.toHaveBeenCalled();
  });
  it.each(['financialYear=2026-29','periodFrom=2026-10-01&periodTo=2026-09-01','status=PAID','paymentStatus=OPEN'])('rejects bad history query %s',async query=>{
    expect((await request(app).get(base+'/customer-history?'+query).set(auth)).status).toBe(422);expect(m.customerHistory).not.toHaveBeenCalled();
  });
  it('returns attachment and no-store headers for CSV',async()=>{
    const r=await request(app).get(base+'/customer-history/export?currency=INR').set(auth);
    expect(r.status).toBe(200);expect(r.headers['content-type']).toContain('text/csv');
    expect(r.headers['content-disposition']).toBe('attachment; filename="customer-billing-history.csv"');
    expect(r.headers['x-content-type-options']).toBe('nosniff');expect(r.headers['cache-control']).toContain('no-store');
    expect(m.exportHistory).toHaveBeenCalledWith({currency:'INR'});expect(r.text).toContain('invoiceNo');
  });
  it('rejects pagination on full export rather than silently exporting a page',async()=>{
    expect((await request(app).get(base+'/customer-history/export?page=1').set(auth)).status).toBe(422);
    expect(m.exportHistory).not.toHaveBeenCalled();
  });
  it('responds with standard JSON error for over-limit instead of partial CSV',async()=>{
    m.exportHistory.mockRejectedValueOnce(new AppError(422,'VALIDATION_ERROR','Narrow filters.'));
    const r=await request(app).get(base+'/customer-history/export').set(auth);
    expect(r.status).toBe(422);expect(r.headers['content-type']).toContain('application/json');expect(r.body.error.code).toBe('VALIDATION_ERROR');
  });
  it('does not leak database error content',async()=>{
    m.dashboard.mockRejectedValueOnce(new Error('SQL details must remain private'));
    const r=await request(app).get(base+'/dashboard').set(auth);
    expect(r.status).toBe(500);expect(r.text).not.toContain('SQL details');
  });
  it('does not expose mutating report methods',async()=>{
    expect((await request(app).post(base+'/dashboard').set(auth).send({})).status).toBe(404);
    expect(m.dashboard).not.toHaveBeenCalled();
  });
});
