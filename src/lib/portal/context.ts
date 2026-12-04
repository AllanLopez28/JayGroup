import "server-only";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { portalBuilding,portalResident } from "@/lib/data/portal";
import { getRenewalsRepository } from "@/lib/renewals/repository";
export async function getPortalContext() {
 const session=await getSession();if(!session)redirect("/resident-portal/login");
 if(session.residentId!==portalResident.id)throw new Error("Resident does not belong to this contract");
 const repository=getRenewalsRepository(),offer=await repository.get(portalResident.contractId);
 if(!offer.residentIds.includes(session.residentId)||offer.contractId!==portalResident.contractId)throw new Error("Contract membership denied");
 return {session,resident:portalResident,building:portalBuilding,offer,repository,requests:await repository.requests(session.residentId)};
}
