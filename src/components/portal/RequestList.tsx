import { EmptyState,StatusPill } from "./ui";
import type { PortalRequest } from "@/lib/renewals/types";
export function RequestList({requests,empty="No requests yet",description}:{requests:PortalRequest[];empty?:string;description?:string}){return requests.length?<ul className="p-requests">{requests.map(r=><li key={r.id}><div><strong>{r.title}</strong><small>{r.meta}</small></div><StatusPill>{r.status}</StatusPill></li>)}</ul>:<EmptyState title={empty} description={description}/>;}
