"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getPortalContext } from "@/lib/portal/context";
import { portalCopy,portalPaths } from "@/lib/data/portal";
import { now,formatMoney } from "./clock";
import { getEsignAdapter,getNotifier,type StoredFile } from "./repository";
import { detectFileType,validateUploadFiles } from "./rules";
import { transition } from "./state";
import { FieldError,parseVisit,text,validEmail } from "./validation";
import type { ActionState,RenewalCommand,SigningMethod,Term,UploadFile } from "./types";
type ActionName="accept"|"chooseMethod"|"changeMethod"|"requestVisit"|"cancelVisit"|"upload"|"emailNotReceived"|"emailCorrection"|"reminder"|"message"|"decline"|"view";
function revalidatePortal(){[portalPaths.renewal,portalPaths.root,portalPaths.documents,portalPaths.payments].forEach(p=>revalidatePath(p,"page"));revalidatePath(portalPaths.root,"layout");}
async function perform(name:ActionName,prev:ActionState,form:FormData):Promise<ActionState>{
 try{
  const {session,offer,repository}=await getPortalContext();
  let command:RenewalCommand;const stored:StoredFile[]=[];let message="Your request was sent to the building team.",next:string|undefined;
  switch(name){
   case "accept":{next=portalPaths.renewal;const term=Number(form.get("term"));if(term!==12&&term!==24)throw new FieldError({term:"Choose 12 or 24 months to continue."});command={type:"accept",term:term as Term};message="Offer accepted: "+term+" months at "+formatMoney(offer.options.find(o=>o.term===term)!.rentCents)+"/month. Your rent and term are reserved.";break;}
   case "chooseMethod":case "changeMethod":{const method=text(form,"method",20,false);if(!["esign","visit","upload"].includes(method))throw new FieldError({method:"Choose how you'd like to sign."});if(method==="esign")getEsignAdapter();command={type:name,method:method as SigningMethod};message=name==="changeMethod"?"Previous request cancelled. Your rent and term stay the same.":"Signing method selected.";next=method==="visit"?portalPaths.renewal+"?step=visit_pick":portalPaths.renewal;break;}
   case "requestVisit":command={type:"requestVisit",visit:parseVisit(form,offer)};message="Visit requested. We'll confirm your visit by email, usually within 1 business day.";next=portalPaths.renewal;break;
   case "cancelVisit":command={type:"cancelVisit"};message="Visit cancelled. Choose another way to sign, or schedule a new visit.";next=portalPaths.renewal;break;
   case "upload":{
    const files=form.getAll("files").filter((v):v is File=>typeof v!=="string"&&v.size>0);
    const error=validateUploadFiles(files);if(error)throw new FieldError({files:error});
    if(form.get("confirm")!=="on")throw new FieldError({confirm:"Please confirm every resident signed."});
    const descriptors:UploadFile[]=[];
    for(const file of files){const bytes=new Uint8Array(await file.arrayBuffer()),type=detectFileType(bytes);if(!type||type!==file.type)throw new FieldError({files:"A file's contents do not match its PDF, JPG or PNG type."});
     const id=crypto.randomUUID(),name=file.name.replace(/[\r\n/\\]/g,"_").slice(0,180);
     descriptors.push({id,name,size:file.size,type,hash:createHash("sha256").update(bytes).digest("hex")});stored.push({id,name,offerId:offer.id,bytes,type});
    }command={type:"upload",files:descriptors};message="Received, thank you. We'll email you once your lease is reviewed.";break;
   }
   case "emailNotReceived":command={type:"emailNotReceived"};message="Thanks. Our team will check and resend your signing email.";break;
   case "emailCorrection":{const email=text(form,"email",254);if(!validEmail(email))throw new FieldError({email:"Enter a valid email address, like name@email.com."});command={type:"emailCorrection",email};message="Thanks. Our team will update the recipient and resend.";break;}
   case "reminder":{const signerId=text(form,"signerId",80);command={type:"reminder",signerId};message="Reminder requested. Our team will resend it from Dropbox Sign.";break;}
   case "message":command={type:"message",subject:text(form,"subject",120),message:text(form,"message",1000)};message="Message sent. Your leasing manager will reply within 1 business day.";break;
   case "decline":command={type:"decline",reason:text(form,"reason",1000,false)};message="We've received your decision. The building team will contact you with move-out details.";break;
   case "view":if(offer.viewedAt||offer.status!=="offered")return {status:"success",seq:prev.seq+1};command={type:"view"};message="";break;
  }
  const at=now().toISOString(),result=transition(offer,command,"resident:"+session.residentId,at);
  await repository.commit(result.offer,result.event,offer.revision,stored);
  if(name!=="view"){try{await getNotifier().notify(offer.id,command.type,at);}catch(error){console.error("Renewal notification failed",error);}revalidatePortal();}
  return {status:"success",message,seq:prev.seq+1,next};
 }catch(error){if(error instanceof FieldError)return {status:"error",errors:error.fields,seq:prev.seq+1};console.error("Renewal action failed",error);return {status:"error",message:portalCopy.unavailable,seq:prev.seq+1};}
}
export async function acceptOffer(p:ActionState,f:FormData){return perform("accept",p,f);}
export async function chooseSigningMethod(p:ActionState,f:FormData){return perform("chooseMethod",p,f);}
export async function changeSigningMethod(p:ActionState,f:FormData){return perform("changeMethod",p,f);}
export async function requestVisit(p:ActionState,f:FormData){return perform("requestVisit",p,f);}
export async function cancelVisit(p:ActionState,f:FormData){return perform("cancelVisit",p,f);}
export async function uploadSignedLease(p:ActionState,f:FormData){return perform("upload",p,f);}
export async function reportEmailNotReceived(p:ActionState,f:FormData){return perform("emailNotReceived",p,f);}
export async function requestEmailCorrection(p:ActionState,f:FormData){return perform("emailCorrection",p,f);}
export async function requestSignerReminder(p:ActionState,f:FormData){return perform("reminder",p,f);}
export async function askManager(p:ActionState,f:FormData){return perform("message",p,f);}
export async function declineRenewal(p:ActionState,f:FormData){return perform("decline",p,f);}
export async function markOfferViewed(p:ActionState,f:FormData){return perform("view",p,f);}

export async function handleRenewalForm(prev:ActionState,form:FormData):Promise<ActionState>{
 const intent=form.get("intent");
 if(intent==="review"){
  try{const {offer}=await getPortalContext(),term=Number(form.get("term"));if(offer.status!=="offered"||!offer.options.some(o=>o.term===term))throw new FieldError({term:"Choose 12 or 24 months to continue."});return {status:"success",seq:prev.seq+1,next:portalPaths.renewal+"?step=review&term="+term};}catch(error){if(error instanceof FieldError)return {status:"error",errors:error.fields,seq:prev.seq+1};return {status:"error",message:portalCopy.unavailable,seq:prev.seq+1};}
 }
 if(typeof intent==="string"&&intent.startsWith("reminder:")){form.set("signerId",intent.slice(9));return perform("reminder",prev,form);}
 const allowed:ActionName[]=["accept","chooseMethod","changeMethod","requestVisit","cancelVisit","upload","emailNotReceived","emailCorrection","message","decline"];
 if(typeof intent!=="string"||!allowed.includes(intent as ActionName))return {status:"error",message:portalCopy.unavailable,seq:prev.seq+1};
 return perform(intent as ActionName,prev,form);
}
