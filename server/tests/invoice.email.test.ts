import {describe,it,expect,vi,beforeEach} from 'vitest';
const m=vi.hoisted(()=>({execute:vi.fn(),sendMail:vi.fn(),close:vi.fn(),createTransport:vi.fn()}));
vi.mock('../src/database/transaction.js',()=>({withTransaction:(f:(c:unknown)=>unknown)=>f({execute:m.execute})}));
vi.mock('../src/modules/invoices/invoices.repository.js',()=>({ensureDocument:async()=>({id:'1',bytes:Buffer.from('%PDF-1.4'),hash:'hash'}),conflict:()=>{throw new Error('conflict')}}));
vi.mock('../src/modules/settlements/settlements.repository.js',()=>({ensureAdjustmentDocument:async()=>({id:'8',bytes:Buffer.from('%PDF-note'),hash:'hash'})}));
vi.mock('../src/modules/settings/settings.crypto.js',()=>({decryptSecret:()=> 'test-only-secret'}));
vi.mock('nodemailer',()=>({default:{createTransport:m.createTransport}}));
import {deliverInvoice,smtpOptions} from '../src/modules/invoices/invoice.email.js';
const config={host:'smtp.example.invalid',port:587,encryption:'STARTTLS' as const,username:'test',fromEmail:'sender@example.invalid',fromName:'Test'};
const data={deliveryKey:'0f00e513-09a9-4ebc-b055-3704e77fc0da',to:'receiver@example.invalid',cc:[],subject:'Invoice',message:'TEST'};
const actor={userId:'1',requestId:'test'};
let existing:any[];
beforeEach(()=>{existing=[];m.createTransport.mockReturnValue({sendMail:m.sendMail,close:m.close});m.sendMail.mockResolvedValue({accepted:[data.to],rejected:[]});m.execute.mockImplementation(async(sql:string)=>{
 if(sql.startsWith('SELECT status,note_no'))return [[{status:'ISSUED',note_no:'CN/2026-27/001'}],[]];
 if(sql.startsWith('SELECT status,invoice_no'))return [[{status:'ISSUED',invoice_no:'I/2026-27/001'}],[]];
 if(sql.includes('WHERE delivery_key=?')&&sql.startsWith('SELECT'))return [existing,[]];
 if(sql.startsWith('SELECT id FROM invoice_emails'))return [[],[]];
 if(sql.includes('FROM email_settings'))return [[{payload:config,encrypted_password:'encrypted'}],[]];
 return [{affectedRows:1},[]];
});});
describe('Invoice SMTP delivery',()=>{
 it('requires TLS verification and no file/URL loading',()=>expect(smtpOptions(config,'test')).toMatchObject({requireTLS:true,tls:{rejectUnauthorized:true},disableFileAccess:true,disableUrlAccess:true}));
 it('persists attempt before sending PDF and records acceptance',async()=>{expect((await deliverInvoice('1',data,actor)).status).toBe('SENT');expect(m.sendMail).toHaveBeenCalledWith(expect.objectContaining({attachments:[expect.objectContaining({contentType:'application/pdf',content:Buffer.from('%PDF-1.4')})]}));expect(m.execute.mock.calls.find(([sql])=>String(sql).includes('INSERT INTO invoice_emails'))).toBeTruthy();});
 it('records rejection and uncertain outcome distinctly',async()=>{m.sendMail.mockRejectedValueOnce({responseCode:550});expect((await deliverInvoice('1',data,actor)).status).toBe('FAILED');m.sendMail.mockRejectedValueOnce({code:'ETIMEDOUT'});expect((await deliverInvoice('1',data,actor)).status).toBe('UNKNOWN');});
 it('does not send again for the same delivery key',async()=>{existing=[{invoice_id:'1',status:'SENT',to_email:data.to,cc_email:[],subject:data.subject,body:data.message}];expect((await deliverInvoice('1',data,actor)).status).toBe('SENT');expect(m.sendMail).not.toHaveBeenCalled();});
});

it('delivers adjustment-specific PDF and stores note ownership',async()=>{expect((await deliverInvoice('5',data,actor,true)).status).toBe('SENT');expect(m.sendMail).toHaveBeenCalledWith(expect.objectContaining({attachments:[expect.objectContaining({content:Buffer.from('%PDF-note')})]}));expect(m.execute.mock.calls.some(([sql])=>String(sql).includes('INSERT INTO invoice_emails(adjustment_note_id'))).toBe(true);});
it('rejects using an invoice delivery key for a note',async()=>{existing=[{invoice_id:'5',adjustment_note_id:null,status:'SENT',to_email:data.to,cc_email:[],subject:data.subject,body:data.message}];await expect(deliverInvoice('5',data,actor,true)).rejects.toThrow();expect(m.sendMail).not.toHaveBeenCalled();});
