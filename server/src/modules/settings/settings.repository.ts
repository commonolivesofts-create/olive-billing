import type { PoolConnection,RowDataPacket,ResultSetHeader } from 'mysql2/promise';
import {pool} from '../../database/pool.js';
import {withTransaction} from '../../database/transaction.js';
interface JsonRow extends RowDataPacket {payload:string|Record<string,unknown>;encrypted_password:string|null;id:string;is_default:number}
export const parseJson=(value:unknown):Record<string,unknown>=>typeof value==='string'?JSON.parse(value) as Record<string,unknown>:value as Record<string,unknown>;
export async function readSingleton(table:'company_settings'|'billing_settings'|'tax_settings'|'email_settings'){
 const conn=await pool.getConnection();try{const [rows]=await conn.execute<JsonRow[]>(`SELECT * FROM ${table} WHERE id=1`);return rows[0]??null;}finally{conn.release();}
}
export async function writeSingleton(table:'company_settings'|'billing_settings'|'tax_settings',value:unknown){
 await withTransaction(async conn=>{await conn.execute(`INSERT INTO ${table} (id,payload) VALUES (1,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)`,[JSON.stringify(value)]);});
}
export async function writeEmail(value:unknown,encrypted:string|null,replace:boolean){
 await withTransaction(async conn=>{await conn.execute('INSERT INTO email_settings (id,payload,encrypted_password) VALUES (1,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload),encrypted_password=IF(?,VALUES(encrypted_password),encrypted_password)',[JSON.stringify(value),encrypted,replace?1:0]);});
}
export async function readBanks(){const conn=await pool.getConnection();try{const [rows]=await conn.execute<JsonRow[]>('SELECT id,payload,is_default FROM bank_accounts ORDER BY id');return rows.map(r=>({...parseJson(r.payload),id:String(r.id),isDefault:r.is_default===1}));}finally{conn.release();}}
export async function readBank(id:string){const conn=await pool.getConnection();try{const [rows]=await conn.execute<JsonRow[]>('SELECT id,payload,is_default FROM bank_accounts WHERE id=?',[id]);const r=rows[0];return r?{...parseJson(r.payload),id:String(r.id),isDefault:r.is_default===1}:null;}finally{conn.release();}}
export async function bankWrite(value:Record<string,unknown>,id?:string){return withTransaction(async conn=>{
 const [rows]=await conn.query<JsonRow[]>('SELECT id FROM bank_accounts ORDER BY id FOR UPDATE');
 if(id&&!rows.some(r=>String(r.id)===id))return null;
 if(value.isDefault)await conn.execute('UPDATE bank_accounts SET is_default=0 WHERE is_default=1');
 const payload={...value};delete payload.isDefault;
 let resultId=id;
 if(id)await conn.execute('UPDATE bank_accounts SET payload=?,is_default=? WHERE id=?',[JSON.stringify(payload),value.isDefault?1:0,id]);
 else {const [r]=await conn.execute<ResultSetHeader>('INSERT INTO bank_accounts (payload,is_default) VALUES (?,?)',[JSON.stringify(payload),value.isDefault?1:0]);resultId=String(r.insertId);}
 return {...payload,id:resultId!,isDefault:value.isDefault===true};
});}
/** Make a bank the default without rewriting its account details from a stale read. */
export async function setDefaultBank(id:string){return withTransaction(async conn=>{
 const [locked]=await conn.query<JsonRow[]>('SELECT id FROM bank_accounts ORDER BY id FOR UPDATE');
 if(!locked.some(r=>String(r.id)===id))return null;
 await conn.execute('UPDATE bank_accounts SET is_default=0 WHERE is_default=1 AND id<>?',[id]);
 await conn.execute('UPDATE bank_accounts SET is_default=1 WHERE id=?',[id]);
 const [rows]=await conn.execute<JsonRow[]>('SELECT id,payload,is_default FROM bank_accounts WHERE id=?',[id]);
 const r=rows[0];return r?{...parseJson(r.payload),id:String(r.id),isDefault:r.is_default===1}:null;
});}
export async function deleteBank(id:string){return withTransaction(async conn=>{
 const [rows]=await conn.query<JsonRow[]>('SELECT id FROM bank_accounts ORDER BY id FOR UPDATE');
 if(!rows.some(r=>String(r.id)===id))return false;
 await conn.execute('DELETE FROM bank_accounts WHERE id=?',[id]);return true;
});}
export async function saveAsset(kind:'logo'|'signature',mime:string,bytes:Buffer){return withTransaction(async conn=>{const [r]=await conn.execute<ResultSetHeader>('INSERT INTO company_assets (kind,mime_type,bytes) VALUES (?,?,?)',[kind,mime,bytes]);return String(r.insertId);});}
interface AssetRow extends RowDataPacket {mime_type:string;bytes:Buffer;kind:string}
export async function readAsset(id:string){const conn=await pool.getConnection();try{const [rows]=await conn.execute<AssetRow[]>('SELECT mime_type,bytes,kind FROM company_assets WHERE id=?',[id]);return rows[0]??null;}finally{conn.release();}}
export async function verifyAssets(conn:PoolConnection,logoId:string|null,signatureId:string|null){
 for(const [kind,id] of [['logo',logoId],['signature',signatureId]] as const){
  if(!id)continue;
  const [rows]=await conn.execute<RowDataPacket[]>('SELECT id FROM company_assets WHERE id=? AND kind=?',[id,kind]);
  if(rows.length!==1)return false;
 }
 return true;
}
