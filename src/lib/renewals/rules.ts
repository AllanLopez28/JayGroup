import { portalBuilding, portalPaths, renewalDemo } from "@/lib/data/portal";
import { formatDate, formatMoney, isoDate, now, type Clock } from "./clock";
import { deriveView } from "./state";
import type { PortalIconName } from "@/lib/types";
import type { RenewalOffer } from "./types";
export function validISODate(value:string): boolean {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+"T12:00:00Z");return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function availableVisitSlots(offer:RenewalOffer,date:string,clock:Clock=()=>now()) {
 if(!validISODate(date)||date<isoDate(clock())||date>=offer.signBy||[0,6].includes(new Date(date+"T12:00:00Z").getUTCDay()))return [];
 return renewalDemo.windows.map(w=>({...w,full:(renewalDemo.full[date]??[]).includes(w.id)}));
}
export function validateUploadFiles(files:readonly {name:string;size:number;type:string}[]):string|undefined {
 if(!files.length)return "Choose at least one signed file.";
 if(files.length>renewalDemo.maxFiles)return "Upload no more than 10 files.";
 if(files.some(f=>f.size<=0||f.size>renewalDemo.maxFileBytes))return "Each file must be between 1 byte and 10 MB.";
 if(files.some(f=>!["application/pdf","image/jpeg","image/png"].includes(f.type)||!/\.(pdf|jpe?g|png)$/i.test(f.name)))return "Use PDF, JPG or PNG files.";
}
export function detectFileType(bytes:Uint8Array):string|null {
 if(bytes.length>=5&&String.fromCharCode(...bytes.slice(0,5))==="%PDF-")return "application/pdf";
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "image/jpeg";
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return "image/png";
 return null;
}
export function renewalStatusSummary(offer:RenewalOffer): {tone:"info"|"err"|"ok";icon:PortalIconName;title:string;description:string;cta:string;short:string;attention:boolean;href:string} {
 const view=deriveView(offer),option=offer.accepted??offer.options[0],manager=portalBuilding.manager.name;
 if(view==="not_due")return {tone:"info",icon:"clock",title:"Your renewal offer arrives soon",description:"Expect it around "+renewalDemo.estimatedOffer+". We'll email you, and you'll choose your term right here.",cta:"See how renewal works",short:"Offer arrives "+renewalDemo.estimatedOffer,attention:false,href:portalPaths.renewal};
 if(view==="offer"||view==="review")return {tone:"info",icon:"renewal",title:"Your renewal offer is ready",description:"Choose 12 or 24 months by "+formatDate(offer.respondBy)+".",cta:"Review my offer",short:"Offer ready · respond by "+formatDate(offer.respondBy,{month:"short",day:"numeric"}),attention:true,href:portalPaths.renewal};
 if(view==="changes")return {tone:"err",icon:"renewal",title:"Action needed on your renewal",description:"We need a corrected upload of your signed lease.",cta:"See what to fix",short:"Action needed",attention:true,href:portalPaths.renewal};
 if(view==="countersign")return {tone:"ok",icon:"check",title:"All signatures are in",description:manager+" adds the final signature next. We'll email you when it's done.",cta:"View status",short:"Final signature in progress",attention:false,href:portalPaths.renewal};
 if(view==="completed")return {tone:"ok",icon:"check",title:"Your lease is renewed",description:option.term+" months at "+formatMoney(option.rentCents)+"/month, starting "+formatDate(option.start)+".",cta:"View renewal",short:"Renewed from "+formatDate(option.start),attention:false,href:portalPaths.renewal};
 if(view==="declined")return {tone:"info",icon:"renewal",title:"You're not renewing",description:"Your lease ends "+formatDate(offer.currentEnd)+". "+manager+" will contact you about move-out.",cta:"View details",short:"Not renewing",attention:false,href:portalPaths.renewal};
 const waiting=["esign_requested","visit_requested","upload_review"].includes(view);
 return {tone:"info",icon:"renewal",title:waiting?"Your renewal is in progress":"Sign your renewal",description:view==="esign_sent"?(offer.signing?.signers.filter(s=>s.signedAt).length??0)+" of "+offer.signers.length+" residents signed. Please finish by "+formatDate(offer.signBy)+".":waiting?"We'll email you as soon as the next step is ready.":"Please sign by "+formatDate(offer.signBy)+".",cta:"Continue",short:"Sign by "+formatDate(offer.signBy,{month:"short",day:"numeric"}),attention:!waiting,href:portalPaths.renewal};
}
export function requiresAction(offer:RenewalOffer):boolean{return renewalStatusSummary(offer).attention;}

export function availableVisitDates(offer:RenewalOffer,clock:Clock=()=>now()):string[]{
 const start=[isoDate(clock()),renewalDemo.visitDates[0]].sort().at(-1)!;
 const date=new Date(start+"T12:00:00Z"),dates:string[]=[];
 for(let i=0;i<120&&dates.length<8;i++){const day=date.toISOString().slice(0,10);if(day>=offer.signBy)break;if(![0,6].includes(date.getUTCDay()))dates.push(day);date.setUTCDate(date.getUTCDate()+1);}
 return dates;
}
