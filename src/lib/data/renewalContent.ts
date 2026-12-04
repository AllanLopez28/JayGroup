// DEMO DATA — valores de la preview, reemplazar por datos reales.
import type { RenewalView } from "@/lib/renewals/types";
export const renewalViewCopy:Record<RenewalView,{title:string;description:string;tag?:string}>={
 not_due:{tag:"Coming soon",title:"Your renewal offer isn't ready yet",description:"Your offer will appear here around {estimatedOffer}, and we'll email you as soon as it's available. There's nothing you need to do for now."},
 offer:{title:"{firstName}, we'd be glad to have you stay at {building}.",description:"Choose the lease term that suits you. Your new lease would start {start}, right after your current one ends."},
 review:{title:"Review your renewal",description:"Check the details below. You'll choose how to sign in the next step."},
 method:{title:"How would you like to sign?",description:"Everyone on the lease signs. Please finish by {signBy}. You can switch methods until the lease is signed."},
 esign_requested:{tag:"Electronic signature",title:"We're preparing your lease",description:"{manager} will send it through Dropbox Sign within 1 business day. We'll email you the moment it's on its way."},
 esign_sent:{tag:"Electronic signature",title:"Check your email to sign",description:"Your lease is waiting in Dropbox Sign. Please sign by {signBy}."},
 visit_pick:{tag:"Visit",title:"Schedule a signing visit",description:"A team member brings your printed lease to your apartment. It takes about 20 minutes."},
 visit_requested:{tag:"Visit",title:"Waiting for confirmation",description:"We'll confirm your visit by email, usually within 1 business day."},
 visit_scheduled:{title:"Your visit is confirmed",description:"Please have every resident who's signing there with a photo ID. We'll send a reminder 24 hours before."},
 upload:{tag:"Upload",title:"Print, sign and upload",description:"Please upload by {signBy}."},
 changes:{tag:"Upload",title:"Upload your lease again",description:"Please upload by {signBy}."},
 upload_review:{tag:"Upload",title:"Your signed lease is under review",description:"We check every page, usually within 1 business day, and email you the result."},
 countersign:{title:"Waiting for the final signature",description:"{manager}, your Leasing Manager, adds the last signature, usually within 2 business days. You'll get an email, and the signed lease will appear in Documents."},
 completed:{title:"Your lease is renewed",description:"Thank you for staying with us at {building}. A copy of your fully signed lease has been emailed to every resident and saved in Documents."},
 declined:{tag:"Not renewing",title:"We've received your decision",description:"Your lease ends {currentEnd}. {manager} will contact you with move-out details."}
};
export const renewalUi={
 declineReasons:["Prefer not to say","Moving out of NYC","Buying a home","Need a different size","Price","Other"],
 messageSubjects:["A different lease term","The rent offer","Something in my apartment","Signing my lease","Other"],
 steps:["Choose term","Accept","Sign","Final signature"],
 methodNames:{esign:"Signing electronically",visit:"Signing at a visit",upload:"Signing by upload"},
 nothingSigned:"Accepting reserves this rent and term for you. Your renewal is final once every resident signs and The Jay Group adds the final signature.",
 switchWarning:"We'll cancel your current signing request. Your rent and lease term stay the same.",
 signedSwitchWarning:"Any signatures already collected won't transfer to the new method. Every resident will need to sign again.",
 anonymousNotice:"Your name won't be shared, which also means we can't reply to you."
};
export function fillRenewalText(template:string,values:Record<string,string>):string{return template.replace(/\{(\w+)\}/g,(_,name:string)=>values[name]??"");}
