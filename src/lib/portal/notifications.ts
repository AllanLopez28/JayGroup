import { portalPaths } from "@/lib/data/portal";
import { renewalStatusSummary } from "@/lib/renewals/rules";
import type { Notification,PortalRequest,RenewalOffer } from "@/lib/renewals/types";
export function portalNotifications(offer:RenewalOffer,requests:PortalRequest[]):Notification[]{
 const summary=renewalStatusSummary(offer),notifications:Notification[]=[];
 if(summary.attention)notifications.push({id:"renewal",title:summary.title,description:summary.description,href:portalPaths.renewal});
 requests.slice(0,3).forEach(r=>notifications.push({id:r.id,title:r.status+": "+r.title,description:r.meta,href:r.kind==="key"?portalPaths.keys:portalPaths.amenities}));
 return notifications;
}
