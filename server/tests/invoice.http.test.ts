import express from 'express';
import request from 'supertest';
import {beforeEach,describe,it,expect,vi} from 'vitest';
import {requestIdMiddleware} from '../src/middleware/request-id.js';
import {errorHandler} from '../src/middleware/error-handler.js';
import {AppError} from '../src/utils/app-error.js';
const mocks=vi.hoisted(()=>({findAuthUserById:vi.fn(),listInvoices:vi.fn(),getInvoice:vi.fn(),preview:vi.fn(),duplicateInvoice:vi.fn(),saveDraft:vi.fn(),issueInvoice:vi.fn(),attachIrn:vi.fn(),cancelInvoice:vi.fn(),generateDocument:vi.fn(),getDocument:vi.fn(),deliverInvoice:vi.fn(),emailHistory:vi.fn(),reconcileEmail:vi.fn()}));
vi.mock('../src/modules/auth/user.repository.js',()=>({findAuthUserById:mocks.findAuthUserById}));
vi.mock('../src/modules/invoices/invoices.repository.js',()=>mocks);
vi.mock('../src/modules/invoices/invoice.email.js',()=>mocks);
import router from '../src/modules/invoices/invoices.routes.js';
const app=express();app.use(requestIdMiddleware,express.json(),(req,_res,next)=>{req.session={userId:req.get('X-Test-User'),csrfToken:'test-csrf'} as typeof req.session;next();});app.use('/invoices',router);app.use(errorHandler);
const auth={'X-Test-User':'1','X-CSRF-Token':'test-csrf'};
const draft={customerId:'1',documentType:'ONE_TIME',invoiceDate:'2026-12-23',dueDate:'2027-01-23',poReference:null,periodStart:null,periodEnd:null,currency:'INR',fxRate:null,fxRateDate:null,placeOfSupply:null,taxTreatment:'NON_GST',bankAccountId:null,notes:null,terms:null,lines:[]};
beforeEach(()=>{mocks.findAuthUserById.mockResolvedValue({isActive:true});mocks.saveDraft.mockResolvedValue({id:'1',version:1});mocks.issueInvoice.mockResolvedValue({id:'1',version:2,status:'ISSUED'});mocks.getDocument.mockResolvedValue(Buffer.from('%PDF-1.4'));mocks.listInvoices.mockResolvedValue({data:[],meta:{pagination:{totalRecords:0}}});});
describe('Package01 protected HTTP surface',()=>{
 it.each(['/invoices','/invoices/1','/invoices/1/pdf','/invoices/1/emails'])('rejects anonymous %s',async path=>expect((await request(app).get(path)).status).toBe(401));
 it.each(['/invoices','/invoices/preview','/invoices/1/issue','/invoices/1/irn','/invoices/1/cancel','/invoices/1/pdf','/invoices/1/emails'])('rejects mutations without CSRF %s',async path=>expect((await request(app).post(path).set('X-Test-User','1').send({})).status).toBe(403));
 it('rejects untrusted origin',async()=>expect((await request(app).post('/invoices').set(auth).set('Origin','https://untrusted.invalid').send(draft)).status).toBe(403));
 it('validates and sets ETag on creation',async()=>{const r=await request(app).post('/invoices').set(auth).send(draft);expect(r.status).toBe(201);expect(r.headers.etag).toBe('"1"');expect(r.headers['cache-control']).toContain('no-store');});
 it('rejects bad fields',async()=>expect((await request(app).post('/invoices').set(auth).send({...draft,grandTotal:'4'})).status).toBe(422));
 it('passes If-Match and exposes version conflict',async()=>{mocks.saveDraft.mockRejectedValueOnce(new AppError(412,'VERSION_CONFLICT','Refresh'));expect((await request(app).put('/invoices/1').set(auth).set('If-Match','"7"').send(draft)).status).toBe(412);expect(mocks.saveDraft).toHaveBeenCalledWith(expect.anything(),'1','"7"',expect.anything());});
 it('issues and returns ETag',async()=>{const r=await request(app).post('/invoices/1/issue').set(auth).set('If-Match','"1"').send({});expect(r.status).toBe(200);expect(r.headers.etag).toBe('"2"');});
 it('streams protected PDF attachment',async()=>{const r=await request(app).get('/invoices/1/pdf?download=1').set(auth);expect(r.status).toBe(200);expect(r.headers['content-type']).toContain('application/pdf');expect(r.headers['content-disposition']).toContain('attachment');});
 it('returns standard list envelope',async()=>expect((await request(app).get('/invoices').set(auth)).body.meta.pagination.totalRecords).toBe(0));
});

it("duplicates one-time invoice with CSRF and returns ETag",async()=>{mocks.duplicateInvoice.mockResolvedValue({id:"2",version:1});const r=await request(app).post("/invoices/1/duplicate").set(auth).send({invoiceDate:"2026-12-24",dueDate:"2026-12-24",fxRate:null,fxRateDate:null});expect(r.status).toBe(201);expect(r.headers.etag).toBe('"1"');});
