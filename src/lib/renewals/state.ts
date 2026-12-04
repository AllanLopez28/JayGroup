import type { AuditEvent, RenewalCommand, RenewalOffer, RenewalView, SigningMethod, SigningTrack, Term } from "./types";
export const offerTransitions = {not_due:{publish:"offered"},offered:{view:"offered",accept:"accepted",decline:"declined"},accepted:{chooseMethod:"accepted",changeMethod:"accepted",staffCountersign:"completed"},completed:{},declined:{}} as const;
export const signingTransitions = {
 esign:{requested:{staffSent:"sent"},sent:{staffSign:"sent"},signed:{}},
 visit:{picking:{requestVisit:"requested"},requested:{requestVisit:"requested",staffConfirmVisit:"scheduled",staffProposeVisit:"scheduled",cancelVisit:"picking"},scheduled:{staffConfirmVisit:"scheduled",requestVisit:"requested",cancelVisit:"picking",staffVisitSigned:"signed",staffProposeVisit:"scheduled"},signed:{}},
 upload:{picking:{upload:"review"},review:{staffApproveUpload:"signed",staffRequestChanges:"changes"},changes:{upload:"review"},signed:{}}
} as const;
function fail(): never { throw new Error("Invalid renewal transition"); }
export function isFinal(offer: RenewalOffer): boolean {return offer.status==="completed"||offer.status==="declined";}
export function allSigned(offer: RenewalOffer): boolean { return !!offer.signing && offer.signing.signers.length>0 && offer.signing.signers.every(s=>!!s.signedAt); }
function newTrack(offer: RenewalOffer,method: SigningMethod): SigningTrack {
 const signers=offer.signers.map(s=>({...s,signedAt:undefined}));
 if(method==="esign")return {method,status:"requested",signers,email:offer.signers[0].email};
 if(method==="visit")return {method,status:"picking",signers};
 return {method,status:"picking",signers,versions:[],reasons:[]};
}
export function transition(input: RenewalOffer,command: RenewalCommand,actor: string,at: string): {offer:RenewalOffer;event:AuditEvent} {
 if((command.type.startsWith("staff")||command.type==="publish") && actor!=="staff:demo")fail();
 const offer=structuredClone(input),from=input.status+":"+(input.signing?.status??"none");
 const allowed = (offerTransitions[input.status] as Record<string,string>)[command.type];
 if(command.type==="staffReset"){const reset=structuredClone(command.offer);reset.revision=input.revision+1;return {offer:reset,event:{id:crypto.randomUUID(),offerId:input.id,actor,action:command.type,at,from,to:reset.status}};}
 if(command.type==="publish"){if(!allowed)fail();offer.status="offered";}
 else if(command.type==="view"){if(!allowed)fail();offer.viewedAt??=at;}
 else if(command.type==="accept"){
  if(!allowed||offer.accepted)fail();
  const option=offer.options.find(o=>o.term===command.term);if(!option)fail();offer.accepted=structuredClone(option);offer.status="accepted";
 } else if(command.type==="decline"){if(!allowed)fail();offer.status="declined";offer.signing=undefined;}
 else if(command.type==="chooseMethod"||command.type==="changeMethod"){
  if(offer.status!=="accepted"||!offer.accepted)fail();
  if(command.type==="chooseMethod"&&offer.signing)fail();
  offer.signing=newTrack(offer,command.method);
 } else if(command.type==="staffCountersign"){
  if(offer.status!=="accepted"||!allSigned(offer)||!offer.accepted)fail();offer.status="completed";offer.completedAt=at;
 } else if(command.type==="message"){
  // Messages are audit events; they never change the agreed financial terms.
 } else if(command.type==="emailCorrection"){
  if(offer.status!=="accepted"||offer.signing?.method!=="esign")fail();offer.signing.email=command.email;
 } else if(command.type==="emailNotReceived"||command.type==="reminder"){
  if(offer.status!=="accepted"||offer.signing?.method!=="esign")fail();
  if(command.type==="reminder"&&(!offer.signing.signers.some(s=>s.id===command.signerId&&!s.signedAt)||offer.signing.status!=="sent"))fail();
 } else {
  if(offer.status!=="accepted"||!offer.signing)fail();
  const track=offer.signing;
  const table=signingTransitions[track.method] as unknown as Record<string,Record<string,string>>;
  if(!table[track.status]?.[command.type])fail();
  if(command.type==="requestVisit"&&track.method==="visit"){track.visit=structuredClone(command.visit);track.status="requested";}
  else if(command.type==="cancelVisit"&&track.method==="visit"){offer.signing=undefined;}
  else if(command.type==="upload"&&track.method==="upload"){track.versions.push({number:track.versions.length+1,submittedAt:at,files:command.files});track.reasons=[];track.comment=undefined;track.status="review";}
  else if(command.type==="staffSent"&&track.method==="esign")track.status="sent";
  else if(command.type==="staffSign"&&track.method==="esign"){const signer=track.signers.find(s=>!s.signedAt);if(!signer)fail();signer.signedAt=at;if(track.signers.every(s=>s.signedAt))track.status="signed";}
  else if(command.type==="staffConfirmVisit"&&track.method==="visit"){if(!track.visit)fail();track.visit.proposed=false;track.status="scheduled";}
  else if(command.type==="staffProposeVisit"&&track.method==="visit"){track.visit={...command.visit,proposed:true};track.status="scheduled";}
  else if(command.type==="staffVisitSigned"&&track.method==="visit"){track.signers.forEach(s=>s.signedAt=at);track.status="signed";}
  else if(command.type==="staffApproveUpload"&&track.method==="upload"){track.signers.forEach(s=>s.signedAt=at);track.status="signed";}
  else if(command.type==="staffRequestChanges"&&track.method==="upload"){track.reasons=command.reasons;track.comment=command.comment;track.status="changes";}
  else fail();
 }
 // Once accepted, the financial snapshot is write-once, including when changing signing method.
 if(input.accepted&&JSON.stringify(input.accepted)!==JSON.stringify(offer.accepted))fail();
 offer.revision=input.revision+1;
 return {offer,event:{id:crypto.randomUUID(),offerId:offer.id,actor,action:command.type,at,from,details:structuredClone(command),to:offer.status+":"+(offer.signing?.status??"none")}};
}
export function validStep(offer:RenewalOffer,step:unknown,term?:unknown): "review"|"visit_pick"|undefined {
 if(step==="review"&&offer.status==="offered"&&offer.options.some(o=>o.term===Number(term)))return "review";
 if(step==="visit_pick"&&offer.status==="accepted"&&offer.signing?.method==="visit"&&offer.signing.status!=="signed")return "visit_pick";
 return undefined;
}
export function deriveView(offer:RenewalOffer,step?:unknown,term?:Term):RenewalView {
 const validated=validStep(offer,step,term);
 if(offer.status==="not_due")return "not_due";if(offer.status==="offered")return validated==="review"?"review":"offer";
 if(offer.status==="declined")return "declined";if(offer.status==="completed")return "completed";
 if(!offer.signing)return "method";if(allSigned(offer))return "countersign";
 const track=offer.signing;
 if(track.method==="esign")return track.status==="requested"?"esign_requested":"esign_sent";
 if(track.method==="visit")return validated==="visit_pick"||track.status==="picking"?"visit_pick":track.status==="requested"?"visit_requested":"visit_scheduled";
 return track.status==="review"?"upload_review":track.status==="changes"?"changes":"upload";
}
