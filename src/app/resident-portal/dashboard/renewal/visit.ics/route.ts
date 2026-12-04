import { getSession } from "@/lib/auth/session";
import { getPortalContext } from "@/lib/portal/context";
import { renewalDemo } from "@/lib/data/portal";
import { now } from "@/lib/renewals/clock";
const escape=(v:string)=>v.replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");
export async function GET(){
 if(!await getSession())return new Response("Sign in required",{status:401});
 try{const {offer,resident,building}=await getPortalContext();const visit=offer.signing?.method==="visit"?offer.signing.visit:undefined;if(!visit||offer.signing?.status!=="scheduled"||visit.proposed)return new Response("Confirmed visit not available",{status:409});const window=renewalDemo.windows.find(w=>w.id===visit.window)!;const stamp=now().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//The Jay Group//Resident Portal Demo//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VTIMEZONE","TZID:America/New_York","BEGIN:DAYLIGHT","DTSTART:19700308T020000","RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU","TZOFFSETFROM:-0500","TZOFFSETTO:-0400","TZNAME:EDT","END:DAYLIGHT","BEGIN:STANDARD","DTSTART:19701101T020000","RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU","TZOFFSETFROM:-0400","TZOFFSETTO:-0500","TZNAME:EST","END:STANDARD","END:VTIMEZONE","BEGIN:VEVENT","UID:"+offer.id+"-"+offer.revision+"@jaygroupny.com","DTSTAMP:"+stamp,"DTSTART;TZID=America/New_York:"+visit.date.replaceAll("-","")+"T"+window.id.replace(":","")+"00","DTEND;TZID=America/New_York:"+visit.date.replaceAll("-","")+"T"+window.end.replace(":","")+"00","SUMMARY:Lease renewal signing visit","LOCATION:"+escape(resident.unit+" - "+building.name),"DESCRIPTION:"+escape("Signing visit with "+building.manager.name+". "+building.manager.phone+" - demo calendar event."),"END:VEVENT","END:VCALENDAR"];
 return new Response(lines.join("\r\n")+"\r\n",{headers:{"Content-Type":"text/calendar; charset=utf-8","Content-Disposition":'attachment; filename="lease-signing-visit.ics"',"Cache-Control":"private, no-store"}});
 }catch(error){console.error("Calendar download failed",error);return new Response("Calendar unavailable",{status:403});}
}
