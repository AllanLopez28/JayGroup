import { getSession } from "@/lib/auth/session";
import { getPortalContext } from "@/lib/portal/context";
import { portalDocuments } from "@/lib/data/portal";
import { demoPdf } from "@/lib/renewals/documents";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 if(!await getSession())return new Response("Sign in required",{status:401});
 try{await getPortalContext();const {id}=await params,doc=portalDocuments.find(d=>d.id===id);if(!doc||"renewal" in doc)return new Response("Not found",{status:404});return await demoPdf(doc.id+"-demo.pdf",doc.id+"-demo.pdf");}catch(error){console.error("Document download failed",error);return new Response("Document unavailable",{status:403});}
}
