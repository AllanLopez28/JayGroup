"use server";
import { revalidatePath } from "next/cache";
import { createDemoOffer,portalPaths,renewalDemo,renewalStages } from "@/lib/data/portal";
import { getPortalContext } from "@/lib/portal/context";
import { demoControlsEnabled } from "./repository";
import { now } from "./clock";
import { transition } from "./state";
import type { ActionState,RenewalCommand,RenewalOffer,RenewalView } from "./types";
function guard(){if(!demoControlsEnabled())throw new Error("Demo controls are disabled");}
function stageOffer(view:RenewalView):RenewalOffer {
 let offer=createDemoOffer();const at=now().toISOString();
 const apply=(command:RenewalCommand)=>{offer=transition(offer,command,"staff:demo",at).offer;};
 if(view==="not_due")return offer;
 apply({type:"publish"});if(view==="offer"||view==="review")return offer;
 if(view==="declined"){apply({type:"decline"});return offer;}
 apply({type:"accept",term:12});if(view==="method")return offer;
 if(view.startsWith("visit_")){
  apply({type:"chooseMethod",method:"visit"});if(view==="visit_pick")return offer;
  apply({type:"requestVisit",visit:structuredClone(renewalDemo.defaultVisit)});if(view==="visit_scheduled")apply({type:"staffConfirmVisit"});return offer;
 }
 if(["upload","upload_review","changes"].includes(view)){
  apply({type:"chooseMethod",method:"upload"});if(view==="upload")return offer;
  apply({type:"upload",files:[{id:"demo-signed-lease",name:"signed-lease.pdf",size:2400000,type:"application/pdf",hash:"demo"}]});
  if(view==="changes")apply({type:"staffRequestChanges",reasons:renewalDemo.changes,comment:renewalDemo.changesComment});return offer;
 }
 apply({type:"chooseMethod",method:"esign"});if(view==="esign_requested")return offer;
 apply({type:"staffSent"});if(view==="esign_sent")return offer;
 offer.signers.forEach(()=>apply({type:"staffSign"}));if(view==="completed")apply({type:"staffCountersign"});return offer;
}
export async function loadDemoStage(prev:ActionState,form:FormData):Promise<ActionState>{
 guard();try{
  const view=form.get("stage");if(typeof view!=="string"||!renewalStages.includes(view as RenewalView))throw new Error("Invalid demo stage");
  const {offer,repository,session}=await getPortalContext(),target=stageOffer(view as RenewalView);
  const result=transition(offer,{type:"staffReset",offer:target},"staff:demo",now().toISOString());
  await repository.commit(result.offer,result.event,offer.revision);
  if(form.get("reset")==="on")await repository.resetDemoData(session.residentId,offer.id);
  revalidatePath(portalPaths.root,"layout");
  return {status:"success",message:"Demo stage loaded.",seq:prev.seq+1,next:portalPaths.renewal+(view==="review"?"?step=review&term=12":view==="visit_pick"?"?step=visit_pick":"")};
 }catch(error){console.error("Demo stage failed",error);return {status:"error",message:"Unable to load that demo stage.",seq:prev.seq+1};}
}
export async function staffDemoAction(prev:ActionState,form:FormData):Promise<ActionState>{
 guard();try{
  const {offer,repository}=await getPortalContext(),type=form.get("operation");let command:RenewalCommand;
  if(type==="staffRequestChanges")command={type,reasons:renewalDemo.changes,comment:renewalDemo.changesComment};
  else if(type==="staffProposeVisit"){if(offer.signing?.method!=="visit"||!offer.signing.visit)throw new Error("No visit");command={type,visit:{...offer.signing.visit,...renewalDemo.suggestedVisit}};}
  else if(["staffSent","staffSign","staffConfirmVisit","staffVisitSigned","staffApproveUpload","staffCountersign"].includes(String(type)))command={type} as RenewalCommand;
  else throw new Error("Invalid staff operation");
  const result=transition(offer,command,"staff:demo",now().toISOString());await repository.commit(result.offer,result.event,offer.revision);
  revalidatePath(portalPaths.root,"layout");return {status:"success",message:"Demo staff action saved.",seq:prev.seq+1};
 }catch(error){console.error("Demo staff action failed",error);return {status:"error",message:"This action is not available at the current stage.",seq:prev.seq+1};}
}
