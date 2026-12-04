import type { RenewalOffer, Visit } from "./types";
import { renewalDemo } from "@/lib/data/portal";
import { availableVisitSlots } from "./rules";
import { now,type Clock } from "./clock";
export class FieldError extends Error {constructor(public fields:Record<string,string>){super("Invalid fields");}}
export function text(form:FormData,name:string,max:number,required=true):string {
 const v=form.get(name);const value=typeof v==="string"?v.trim():"";
 if((required&&!value)||value.length>max)throw new FieldError({[name]:required&&!value?"Please complete this field.":"Use no more than "+max+" characters."});
 return value;
}
export function validEmail(email:string):boolean{return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=254;}
export function parseVisit(form:FormData,offer:RenewalOffer,clock:Clock=()=>now()):Visit {
 const date=text(form,"date",10,false),window=text(form,"window",5,false),phone=text(form,"phone",40,false),attendees=form.getAll("attendees").filter((v):v is string=>typeof v==="string");
 const language=text(form,"language",20),notes=text(form,"notes",500,false),errors:Record<string,string>={};
 const slots=availableVisitSlots(offer,date,clock);
 if(!slots.length)errors.date="Choose a weekday before your signing deadline.";
 if(!slots.some(s=>s.id===window&&!s.full))errors.window="Choose an available time window.";
 if(phone.replace(/\D/g,"").length!==10)errors.phone="Enter a 10-digit phone number.";
 if(!attendees.length||attendees.some(id=>!offer.residentIds.includes(id))||new Set(attendees).size!==attendees.length)errors.attendees="At least one resident needs to be there.";
 if(!(renewalDemo.languages as readonly string[]).includes(language))errors.language="Choose a language.";
 if(Object.keys(errors).length)throw new FieldError(errors);
 return {date,window,phone,attendees,language,notes};
}
