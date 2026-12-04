import { getSession } from "@/lib/auth/session";
import { getPortalContext } from "@/lib/portal/context";
import { demoPdf } from "@/lib/renewals/documents";
export async function GET(){if(!await getSession())return new Response("Sign in required",{status:401});try{const {offer}=await getPortalContext();if(offer.status!=="completed"||!offer.accepted)return new Response("Signed lease not available",{status:409});return await demoPdf("renewal-"+offer.accepted.term+"-signed-demo.pdf",offer.id+"-signed-renewal-demo.pdf");}catch(error){console.error("Signed lease download failed",error);return new Response("Document unavailable",{status:403});}}
