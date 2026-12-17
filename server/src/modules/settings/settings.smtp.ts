import net from 'node:net';
import tls from 'node:tls';
import {once} from 'node:events';

export interface SmtpConfig {host:string;port:number;encryption:'NONE'|'STARTTLS'|'TLS';username:string;password:string;fromEmail:string;fromName:string}
/** Minimal SMTP submission transport, using Node's TLS verification and no additional dependencies. */
export async function sendTestEmail(c:SmtpConfig,recipient:string):Promise<void>{
 if(c.encryption==='NONE')throw new Error('Unencrypted SMTP authentication is disabled');
 let socket:net.Socket|tls.TLSSocket=c.encryption==='TLS'?tls.connect({host:c.host,port:c.port,servername:c.host,rejectUnauthorized:true}):net.connect({host:c.host,port:c.port});
 socket.setTimeout(10000,()=>socket.destroy(new Error('SMTP timeout')));
 let buffer='';
 const read=async():Promise<{code:number;lines:string[]}>=>{
  const lines:string[]=[];
  while(true){
   const newline=buffer.indexOf('\n');
   if(newline>=0){const line=buffer.slice(0,newline).replace(/\r$/,'');buffer=buffer.slice(newline+1);if(!/^\d{3}[ -]/.test(line))throw new Error('Invalid SMTP response');lines.push(line);if(line[3]===' ')return {code:Number(line.slice(0,3)),lines};continue;}
   const chunk=await new Promise<string>((resolve,reject)=>{const onData=(d:Buffer)=>{cleanup();resolve(d.toString('utf8'));};const onError=(e:Error)=>{cleanup();reject(e)};const onClose=()=>{cleanup();reject(new Error('SMTP closed'))};const cleanup=()=>{socket.off('data',onData);socket.off('error',onError);socket.off('close',onClose)};socket.once('data',onData);socket.once('error',onError);socket.once('close',onClose);});
   buffer+=chunk;if(buffer.length>65536)throw new Error('SMTP response too long');
  }
 };
 const expect=async(code:number)=>{const r=await read();if(r.code!==code)throw new Error('SMTP command rejected');return r;};
 const cmd=async(command:string,code:number)=>{socket.write(command+'\r\n');return expect(code);};
 try{
  if(socket instanceof tls.TLSSocket)await once(socket,'secureConnect');else await once(socket,'connect');
  await expect(220);let ehlo=await cmd('EHLO olive-billing.local',250);
  if(c.encryption==='STARTTLS'){
   if(!ehlo.lines.some(x=>/STARTTLS/i.test(x)))throw new Error('SMTP STARTTLS not supported');
   await cmd('STARTTLS',220);
   socket=tls.connect({socket,servername:c.host,rejectUnauthorized:true});socket.setTimeout(10000,()=>socket.destroy(new Error('SMTP timeout')));await once(socket,'secureConnect');buffer='';ehlo=await cmd('EHLO olive-billing.local',250);
  }
  if(!ehlo.lines.some(x=>/AUTH.*PLAIN/i.test(x)))throw new Error('SMTP AUTH PLAIN unavailable');
  await cmd('AUTH PLAIN '+Buffer.from('\0'+c.username+'\0'+c.password).toString('base64'),235);
  await cmd('MAIL FROM:<'+c.fromEmail+'>',250);
  socket.write('RCPT TO:<'+recipient+'>\r\n');
  const recipientReply=await read();
  if(recipientReply.code!==250&&recipientReply.code!==251)throw new Error('SMTP recipient rejected');
  await cmd('DATA',354);
  const safeName=c.fromName.replace(/[\r\n]/g,' ');
  const body='This is a test email from Olive Billing.';
  socket.write('From: '+safeName+' <'+c.fromEmail+'>\r\nTo: <'+recipient+'>\r\nSubject: Olive Billing SMTP Test\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n'+body+'\r\n.\r\n');
  await expect(250);
  socket.write('QUIT\r\n');
 }finally{socket.destroy();}
}
