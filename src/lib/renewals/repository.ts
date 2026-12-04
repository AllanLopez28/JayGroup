import "server-only";
import { createDemoOffer } from "@/lib/data/portal";
import type { AuditEvent, Feedback, PortalRequest, RenewalOffer } from "./types";
export interface StoredFile { id:string; offerId:string; bytes:Uint8Array; type:string; name:string }
interface Store { offers:Map<string,RenewalOffer>; audit:AuditEvent[]; files:Map<string,StoredFile>; requests:PortalRequest[]; feedback:Feedback[]; notices:{offerId:string;action:string;at:string}[] }
const holder=globalThis as unknown as {__jgResidentPortal?:Store};
function store():Store {return holder.__jgResidentPortal??=( {offers:new Map(),audit:[],files:new Map(),requests:[],feedback:[],notices:[]} );}
export interface RenewalsRepository {
 get(contractId:string):Promise<RenewalOffer>;
 commit(offer:RenewalOffer,event:AuditEvent,expectedRevision:number,files?:StoredFile[]):Promise<void>;
 file(id:string):Promise<StoredFile|null>;
 requests(residentId:string):Promise<PortalRequest[]>;
 addRequest(request:PortalRequest):Promise<void>;
 addFeedback(feedback:Feedback):Promise<void>;
 notify(offerId:string,action:string,at:string):Promise<void>;
 resetDemoData(residentId:string,offerId:string):Promise<void>;
}
class MemoryRepository implements RenewalsRepository {
 async get(contractId:string) {
  const s=store();if(!s.offers.has(contractId)){const initial=createDemoOffer();if(initial.contractId!==contractId)throw new Error("Unknown contract");s.offers.set(contractId,initial);}
  return structuredClone(s.offers.get(contractId)!);
 }
 async commit(offer:RenewalOffer,event:AuditEvent,expectedRevision:number,files:StoredFile[]=[]){
  const s=store(),existing=s.offers.get(offer.contractId);
  if(!existing||existing.revision!==expectedRevision||offer.revision!==expectedRevision+1)throw new Error("Renewal changed; refresh and retry");
  if(files.some(file=>file.offerId!==offer.id||s.files.has(file.id)))throw new Error("Invalid file transaction");
  // No await between the compare and mutations: offer, files and audit are one atomic memory transaction.
  const next=structuredClone(offer),audit=structuredClone(event);
  files.forEach(file=>s.files.set(file.id,structuredClone(file)));s.offers.set(offer.contractId,next);s.audit.push(audit);
 }
 async file(id:string){const f=store().files.get(id);return f?structuredClone(f):null;}
 async requests(residentId:string){return structuredClone(store().requests.filter(r=>r.residentId===residentId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));}
 async addRequest(request:PortalRequest){store().requests.unshift(structuredClone(request));}
 async addFeedback(feedback:Feedback){if(feedback.anonymous&&feedback.residentId)throw new Error("Anonymous feedback must not carry resident identity");store().feedback.push(structuredClone(feedback));}
 async notify(offerId:string,action:string,at:string){store().notices.push({offerId,action,at});}
 async resetDemoData(residentId:string,offerId:string){const s=store();s.requests=s.requests.filter(r=>r.residentId!==residentId);s.feedback=[];s.notices=s.notices.filter(n=>n.offerId!==offerId);for(const [id,file] of s.files)if(file.offerId===offerId)s.files.delete(id);}
}
const memoryRepository=new MemoryRepository();
export function getRenewalsRepository():RenewalsRepository {if((process.env.RENEWALS_REPO??"mock")!=="mock")throw new Error("Renewals repository is not configured");return memoryRepository;}
export function getRenewalsStorage(){if((process.env.RENEWALS_STORAGE??"memory")!=="memory")throw new Error("Renewals storage is not configured");return {get:(id:string)=>getRenewalsRepository().file(id)};}
export function getNotifier(){if((process.env.NOTIFY_MODE??"mock")!=="mock")throw new Error("Notifier is not configured");return {notify:(offerId:string,action:string,at:string)=>getRenewalsRepository().notify(offerId,action,at)};}
export function getEsignAdapter(){if((process.env.ESIGN_MODE??"manual")!=="manual")throw new Error("E-signature adapter is not configured");return {mode:"manual" as const};}
export function demoControlsEnabled():boolean{return (process.env.RENEWALS_REPO??"mock")==="mock"&&process.env.NODE_ENV!=="production";}
