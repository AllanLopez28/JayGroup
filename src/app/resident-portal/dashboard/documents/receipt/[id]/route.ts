import { getSession } from "@/lib/auth/session";
import { getPortalContext } from "@/lib/portal/context";
import { portalForms } from "@/lib/data/portal";
import { demoPdf } from "@/lib/renewals/documents";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 if(!await getSession())return new Response("Sign in required",{status:401});
 try{await getPortalContext();const {id}=await params,payment=portalForms.paymentHistory.find(p=>p.id===id);if(!payment)return new Response("Not found",{status:404});return await demoPdf("receipt-"+payment.id+"-demo.pdf","receipt-"+payment.id+"-demo.pdf");}catch(error){console.error("Receipt download failed",error);return new Response("Receipt unavailable",{status:403});}
}
