import type { Metadata } from "next";
import { RenewalClient } from "@/components/portal/RenewalClient";
import { getPortalContext } from "@/lib/portal/context";
import { deriveView,validStep } from "@/lib/renewals/state";
import { availableVisitDates } from "@/lib/renewals/rules";
import { daysLeft,now } from "@/lib/renewals/clock";
import type { Term } from "@/lib/renewals/types";
export const metadata:Metadata={title:"Lease renewal"};
export default async function RenewalPage({searchParams}:{searchParams:Promise<{step?:string|string[];term?:string|string[]}>}){
 const {offer,resident,building}=await getPortalContext(),params=await searchParams;
 const valid=validStep(offer,params.step,typeof params.term==="string"?params.term:undefined),term=valid==="review"?Number(params.term) as Term:undefined,view=deriveView(offer,valid,term);
 const deadline=["not_due","countersign","completed","declined"].includes(view)?undefined:{label:offer.status==="offered"?"Respond by":"Sign by",date:offer.status==="offered"?offer.respondBy:offer.signBy,days:daysLeft(offer.status==="offered"?offer.respondBy:offer.signBy)};
 return <RenewalClient offer={offer} view={view} selectedTerm={term} resident={resident} building={building} today={now().toISOString()} visitDates={availableVisitDates(offer)} deadline={deadline}/>;
}
