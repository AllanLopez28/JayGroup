"use server";
import { revalidatePath } from "next/cache";
import { getPortalContext } from "./context";
import { amenitiesContent } from "@/lib/data/residentDashboard";
import { portalCopy,portalForms,portalPaths } from "@/lib/data/portal";
import { formatMoney,isoDate,now } from "@/lib/renewals/clock";
import { FieldError,text } from "@/lib/renewals/validation";
import { validISODate } from "@/lib/renewals/rules";
import { quoteBooking,formatHour } from "./amenities";
import type { ActionState } from "@/lib/renewals/types";
import type { AmenityBookingRequestInput,AmenityBookingRequestResult,ExtraKeyFormData,FeedbackFormData,RenewalSubmissionData } from "@/lib/types";
function refresh(){revalidatePath(portalPaths.root,"layout");}
function resultError(error:unknown,prev:ActionState):ActionState {if(error instanceof FieldError)return {status:"error",errors:error.fields,seq:prev.seq+1};console.error("Resident request failed",error);return {status:"error",message:portalCopy.unavailable,seq:prev.seq+1};}
export async function requestExtraKey(prev:ActionState,form:FormData):Promise<ActionState>{
 try{const {resident,repository}=await getPortalContext();const keyType=text(form,"keyType",30,false),quantity=Number(form.get("quantity")),reason=text(form,"reason",300,false),errors:Record<string,string>={};
 const type=portalForms.keyTypes.find(t=>t.id===keyType);if(!type)errors.keyType="Choose a key type.";if(!Number.isInteger(quantity)||quantity<1||quantity>portalForms.maxKeys)errors.quantity="Choose between 1 and 4 keys.";if(Object.keys(errors).length)throw new FieldError(errors);
 const id=crypto.randomUUID(),totalCents=quantity*portalForms.keyFeeCents;
 await repository.addRequest({id,residentId:resident.id,kind:"key",title:quantity+" × "+type!.label,meta:formatMoney(totalCents,true)+" · "+portalForms.keyReady,status:"Pending approval",createdAt:now("portal").toISOString(),totalCents,keyType,quantity,reason});refresh();
 return {status:"success",message:"Request sent: "+quantity+" × "+type!.label+". We'll email you when it's ready for pickup at the management office.",seq:prev.seq+1};
 }catch(error){return resultError(error,prev);}
}
export async function sendFeedback(prev:ActionState,form:FormData):Promise<ActionState>{
 try{const {resident,repository}=await getPortalContext(),rating=Number(form.get("rating")),topic=text(form,"topic",100,false),message=text(form,"message",1000,false),anonymous=form.get("anonymous")==="on",errors:Record<string,string>={};
 if(!Number.isInteger(rating)||rating<1||rating>5)errors.rating="Choose a rating from 1 to 5.";if(!message)errors.message="Write a short message.";if(!portalForms.feedbackTopics.includes(topic))errors.topic="Choose a topic.";if(Object.keys(errors).length)throw new FieldError(errors);
 await repository.addFeedback({id:crypto.randomUUID(),...(anonymous?{}:{residentId:resident.id}),rating,topic,message,anonymous,createdAt:now("portal").toISOString()});
 return {status:"success",message:"Your feedback was sent to the building team. "+(anonymous?"You sent it anonymously, so we won't be able to reply.":"If you asked a question, we'll reply by email."),seq:prev.seq+1};
 }catch(error){return resultError(error,prev);}
}
async function book(input:AmenityBookingRequestInput){
 const {resident,repository}=await getPortalContext(),space=amenitiesContent.spaces.find(s=>s.id===input.spaceId),errors:Record<string,string>={};
 if(!space)throw new FieldError({spaceId:"Choose a space."});
 const guest=amenitiesContent.guestOptions.find(g=>g.id===input.guestOptionId);
 if(!validISODate(input.date)||input.date<isoDate(now("portal")))errors.date="Choose today or a future date.";
 if(!(amenitiesContent.startHours as readonly number[]).includes(input.startHour))errors.startHour="Choose a start time.";
 if(!(amenitiesContent.durations as readonly number[]).includes(input.hours)||!Number.isInteger(input.hours))errors.hours="Choose a duration.";
 if(input.startHour+input.hours>space.closeHour||input.startHour<space.openHour)errors.startHour="Your booking must fit within the space's opening hours.";
 if(!guest||guest.maxGuests>(space.pricing?.maxGuests??30))errors.guestOptionId="Choose a valid guest range.";
 if(space.agreement&&!input.agreedToTerms)errors.agreedToTerms="Please read and accept the reservation terms.";
 if(Object.keys(errors).length)throw new FieldError(errors);
 const quote=quoteBooking(space,input.hours),id=crypto.randomUUID(),totalCents=quote?.totalCents??0;
 await repository.addRequest({id,residentId:resident.id,kind:"booking",title:space.name,meta:input.date+" · "+formatHour(input.startHour)+"–"+formatHour(input.startHour+input.hours)+" · "+guest!.label,status:"Pending approval",createdAt:now("portal").toISOString(),totalCents,spaceId:space.id,date:input.date,startHour:input.startHour,hours:input.hours,guests:guest!.label});refresh();
 return {id,status:"pending_approval" as const,...(quote?{totalCents}:{} )};
}
export async function requestAmenityBooking(input:AmenityBookingRequestInput):Promise<AmenityBookingRequestResult>{
 try{return {ok:true,request:await book(input)};}catch(error){if(error instanceof FieldError)return {ok:false,error:Object.values(error.fields)[0]};console.error("Booking failed",error);return {ok:false,error:portalCopy.unavailable};}
}
export async function reserveSpace(prev:ActionState,form:FormData):Promise<ActionState>{
 try{await book({spaceId:text(form,"spaceId",60,false),date:text(form,"date",10,false),startHour:Number(form.get("startHour")??NaN),hours:Number(form.get("hours")),guestOptionId:text(form,"guestOptionId",30,false),agreedToTerms:form.get("agreedToTerms")==="on"});return {status:"success",message:"Reservation requested. The building team will confirm by email.",seq:prev.seq+1};}catch(error){return resultError(error,prev);}
}
// Compatibility for the older dashboard components; all writes use the same validated services.
export async function submitExtraKeyRequest(data:ExtraKeyFormData):Promise<void>{const f=new FormData();Object.entries(data).forEach(([k,v])=>f.set(k,String(v)));const result=await requestExtraKey({status:"idle",seq:0},f);if(result.status==="error")throw new Error(portalCopy.unavailable);}
export async function submitResidentFeedback(data:FeedbackFormData):Promise<void>{const f=new FormData();Object.entries(data).forEach(([k,v])=>f.set(k,typeof v==="boolean"?(v?"on":""):String(v)));const result=await sendFeedback({status:"idle",seq:0},f);if(result.status==="error")throw new Error(portalCopy.unavailable);}
export async function submitRenewalDocuments(data:RenewalSubmissionData):Promise<void>{void data;throw new Error("Use the signed lease upload form.");}
