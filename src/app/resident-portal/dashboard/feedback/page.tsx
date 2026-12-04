import type { Metadata } from "next";
import { FeedbackForm } from "@/components/portal/FeedbackForm";
import { getPortalContext } from "@/lib/portal/context";
export const metadata:Metadata={title:"Feedback"};
export default async function FeedbackPage(){const {building}=await getPortalContext();return <FeedbackForm team={building.manager}/>;}
