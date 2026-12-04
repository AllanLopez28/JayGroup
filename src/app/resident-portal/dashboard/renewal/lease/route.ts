import { getSession } from "@/lib/auth/session";
import { getPortalContext } from "@/lib/portal/context";
import { demoPdf } from "@/lib/renewals/documents";
export async function GET(){if(!await getSession())return new Response("Sign in required",{status:401});try{const {offer}=await getPortalContext();if(!offer.accepted||offer.status==="declined")return new Response("Lease not available",{status:409});return await demoPdf("renewal-"+offer.accepted.term+"-unsigned-demo.pdf",offer.id+"-renewal-demo.pdf");}catch(error){console.error("Lease download failed",error);return new Response("Document unavailable",{status:403});}}
