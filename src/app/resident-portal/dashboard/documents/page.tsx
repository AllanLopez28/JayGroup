import type { Metadata } from "next";
import { DocumentsView,type DocumentItem } from "@/components/portal/DocumentsView";
import { portalDocuments,portalPaths } from "@/lib/data/portal";
import { getPortalContext } from "@/lib/portal/context";
import { formatDate } from "@/lib/renewals/clock";
export const metadata:Metadata={title:"Documents"};
export default async function DocumentsPage(){
 const {offer}=await getPortalContext();
 const documents:DocumentItem[]=portalDocuments.map(doc=>({id:doc.id,group:doc.group,title:doc.title,meta:doc.meta,flag:"flag" in doc?doc.flag:undefined,href:"renewal" in doc?portalPaths.renewal:portalPaths.documents+"/download/"+doc.id}));
 if(offer.status==="completed"&&offer.accepted)documents.unshift({id:"signed-renewal",group:"lease",title:"Renewal lease (fully signed)",meta:offer.id+" · "+offer.accepted.term+" months from "+formatDate(offer.accepted.start),href:portalPaths.renewal+"/signed-lease"});
 return <DocumentsView documents={documents}/>;
}
