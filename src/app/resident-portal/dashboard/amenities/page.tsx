import type { Metadata } from "next";
import { AmenityForm } from "@/components/portal/AmenityForm";
import { amenitiesContent } from "@/lib/data/residentDashboard";
import { getPortalContext } from "@/lib/portal/context";
import { isoDate,now } from "@/lib/renewals/clock";
export const metadata:Metadata={title:"Book a space"};
export default async function AmenitiesPage(){const {building,requests}=await getPortalContext();return <AmenityForm spaces={amenitiesContent.spaces} guests={amenitiesContent.guestOptions} startHours={amenitiesContent.startHours} durations={amenitiesContent.durations} minDate={isoDate(now("portal"))} building={building.name} requests={requests.filter(r=>r.kind==="booking")} initialSpace={amenitiesContent.defaultSpaceId}/>;}
