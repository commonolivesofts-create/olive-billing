import {describe,it,expect,vi,beforeEach} from 'vitest';
import {billingSchema,emailSchema} from '../src/modules/settings/settings.schemas.js';
import {issuedSeriesConflicts} from '../src/modules/settings/settings.billing.js';

const {query,execute,transaction}=vi.hoisted(()=>({query:vi.fn(),execute:vi.fn(),transaction:vi.fn()}));
vi.mock('../src/database/transaction.js',()=>({withTransaction:transaction}));
vi.mock('../src/database/pool.js',()=>({pool:{getConnection:vi.fn()}}));
import {setDefaultBank,verifyAssets} from '../src/modules/settings/settings.repository.js';
const billing={financialYear:'2026-27',invoicePrefix:'INV',startingNumber:1,padding:4,creditNotePrefix:'CN',debitNotePrefix:'DN',dueDays:30,currency:'INR',terms:'',notes:'',invoiceFooter:''};
describe('P03 hardening',()=>{
 beforeEach(()=>{vi.clearAllMocks();transaction.mockImplementation(async(callback:(conn:unknown)=>Promise<unknown>)=>callback({query,execute}));});
 it('rejects unencrypted SMTP at validation boundary',()=>{
  const v={host:'smtp.example.com',port:25,encryption:'NONE',username:'u',fromName:'Name',fromEmail:'a@example.com'};
  expect(emailSchema.safeParse(v).success).toBe(false);
  expect(emailSchema.safeParse({...v,encryption:'STARTTLS'}).success).toBe(true);
 });
 it('does not alter an issued invoice series during an unrelated settings update',()=>{
  const issued=[{document_type:'INVOICE',prefix:'INV',last_issued_number:7}];
  expect(issuedSeriesConflicts(billing,billing,issued)).toBe(false);
  expect(issuedSeriesConflicts({...billing,startingNumber:8},billing,issued)).toBe(true);
  expect(issuedSeriesConflicts({...billing,invoicePrefix:'NEW'},billing,issued)).toBe(true);
  expect(issuedSeriesConflicts({...billing,padding:5},billing,issued)).toBe(true);
  expect(issuedSeriesConflicts(billing,null,issued)).toBe(true);
 });
 it('allows a valid financial-year change without consuming a sequence',()=>{
  const next={...billing,financialYear:'2027-28'};
  expect(billingSchema.safeParse(next).success).toBe(true);
  expect(issuedSeriesConflicts(next,billing,[])).toBe(false);
 });
 it('sets default bank with locked database data instead of stale pre-read values',async()=>{
  query.mockResolvedValueOnce([[{id:'7'},{id:'8'}]]);
  execute.mockResolvedValueOnce([{affectedRows:1}]).mockResolvedValueOnce([{affectedRows:1}])
   .mockResolvedValueOnce([[{id:'8',payload:'{"bankName":"CURRENT"}',is_default:1}]]);
  const result=await setDefaultBank('8');
  expect(result).toMatchObject({id:'8',bankName:'CURRENT',isDefault:true});
  expect(query).toHaveBeenCalledWith(expect.stringContaining('FOR UPDATE'));
  expect(execute.mock.calls.filter(c=>String(c[0]).includes('UPDATE bank_accounts'))).toHaveLength(2);
  expect(execute.mock.calls.some(c=>String(c[0]).includes('SET payload='))).toBe(false);
 });
 it('rejects missing bank without updating other banks',async()=>{
  query.mockResolvedValueOnce([[{id:'9'}]]);
  expect(await setDefaultBank('8')).toBeNull();expect(execute).not.toHaveBeenCalled();
 });
 it('validates company logo and signature against correct asset kinds',async()=>{
  execute.mockResolvedValueOnce([[{id:'1'}]]).mockResolvedValueOnce([[]]);
  expect(await verifyAssets({execute} as never,'1','2')).toBe(false);
  expect(execute).toHaveBeenNthCalledWith(1,expect.stringContaining('kind=?'),['1','logo']);
  expect(execute).toHaveBeenNthCalledWith(2,expect.stringContaining('kind=?'),['2','signature']);
 });
});
