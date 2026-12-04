import type { Metadata } from "next";
import { ExtraKeyForm } from "@/components/portal/ExtraKeyForm";
import { getPortalContext } from "@/lib/portal/context";
export const metadata:Metadata={title:"Extra key"};
export default async function ExtraKeyPage(){const {requests}=await getPortalContext();return <ExtraKeyForm requests={requests.filter(r=>r.kind==="key")}/>;}
