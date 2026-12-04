"use client";
import { loadDemoStage,staffDemoAction } from "@/lib/renewals/demo-actions";
import { usePortalAction } from "@/hooks/usePortalAction";
import { renewalStages } from "@/lib/data/portal";
import { deriveView } from "@/lib/renewals/state";
import type { RenewalOffer } from "@/lib/renewals/types";
import { Button } from "./ui";
import { ActionNotice } from "./ActionNotice";
export function PortalDemoPanel({offer}:{offer:RenewalOffer}){
 const load=usePortalAction(loadDemoStage),staff=usePortalAction(staffDemoAction),view=deriveView(offer),track=offer.signing;
 const operations:{value:string;label:string}[]=[];
 if(track?.method==="esign"&&track.status==="requested")operations.push({value:"staffSent",label:"Mark e-sign sent"});
 if(track?.method==="esign"&&track.status==="sent")operations.push({value:"staffSign",label:"Next resident signs"});
 if(track?.method==="visit"&&track.status==="requested")operations.push({value:"staffConfirmVisit",label:"Confirm visit"},{value:"staffProposeVisit",label:"Propose another time"});
 if(track?.method==="visit"&&track.status==="scheduled"&&track.visit?.proposed)operations.push({value:"staffConfirmVisit",label:"Confirm proposed visit"});
 if(track?.method==="visit"&&track.status==="scheduled"&&!track.visit?.proposed)operations.push({value:"staffVisitSigned",label:"Visit completed — signed"});
 if(track?.method==="upload"&&track.status==="review")operations.push({value:"staffApproveUpload",label:"Approve upload"},{value:"staffRequestChanges",label:"Request upload changes"});
 if(view==="countersign")operations.push({value:"staffCountersign",label:"Add final signature"});
 return <details className="p-demo"><summary>Demo controls — not visible in production</summary><ActionNotice state={load.state}/><ActionNotice state={staff.state}/><form action={load.dispatch} ref={load.ref} className="p-row"><label htmlFor="demo-stage">Renewal stage</label><select id="demo-stage" name="stage" key={view} defaultValue={view}>{renewalStages.map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select><Button type="submit" disabled={load.pending}>Load stage</Button></form><form action={staff.dispatch} className="p-row">{operations.map(op=><Button key={op.value} type="submit" name="operation" value={op.value} disabled={staff.pending} variant="ghost">{op.label}</Button>)}</form><form action={load.dispatch}><input type="hidden" name="stage" value="not_due"/><input type="hidden" name="reset" value="on"/><Button variant="ghost" type="submit" disabled={load.pending}>Reset demo data</Button></form></details>;
}
