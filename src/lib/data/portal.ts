// DEMO DATA — valores de la preview, reemplazar por datos reales.
import type { LeaseOption, RenewalOffer, RenewalView } from "@/lib/renewals/types";
export const portalPaths = { root: "/resident-portal/dashboard", renewal: "/resident-portal/dashboard/renewal", payments: "/resident-portal/dashboard/payments", documents: "/resident-portal/dashboard/documents", keys: "/resident-portal/dashboard/extra-key", amenities: "/resident-portal/dashboard/amenities", feedback: "/resident-portal/dashboard/feedback" } as const;
export const portalResident = { id: "dr", contractId: "fleet-14c", firstName: "Daniel", name: "Daniel Reyes", initials: "DR", email: "daniel.reyes@example.com", unit: "Unit 14C", buildingId: "the-fleet", rentCents: 325000, leaseEnd: "2027-08-31", account: "JG-104827", nextDue: "2026-12-01", bank: "checking ending in 4417", autopay: true } as const;
export const portalBuilding = { id: "the-fleet", name: "The Fleet Brooklyn", image: { src: "/images/story/the-fleet.jpg", alt: "The Fleet Brooklyn residential tower" }, manager: { name: "Mimi", role: "Leasing Manager", phone: "(718) 963-0536", phoneHref: "tel:+17189630536", email: "info@jaygroupny.com" } } as const;
export const portalDemoDates = { portal: "2026-12-02T17:00:00.000Z", renewal: "2027-05-06T16:00:00.000Z" } as const;
export const leaseOptions: LeaseOption[] = [
 { term: 12, rentCents: 329600, start: "2027-09-01", end: "2028-08-31", fixedUntil: "2028-08-31" },
 { term: 24, rentCents: 336000, start: "2027-09-01", end: "2029-08-31", fixedUntil: "2029-08-31" }
];
export const renewalDemo = { reference: "JG-REN-1042", respondBy: "2027-06-15", signBy: "2027-08-01", estimatedOffer: "early May 2027", expectedEmail: "2027-05-07", pdfPages: 8, maxFiles: 10, maxFileBytes: 10*1024*1024, residents: [{id:"dr",name:"Daniel Reyes",initials:"DR",email:"daniel.reyes@example.com"},{id:"ar",name:"Ana Reyes",initials:"AR",email:"ana.reyes@example.com"}], windows: [{id:"09:00",end:"11:00",label:"9–11 AM"},{id:"11:00",end:"13:00",label:"11 AM–1 PM"},{id:"14:00",end:"16:00",label:"2–4 PM"},{id:"16:00",end:"18:00",label:"4–6 PM"}], full: {"2027-05-11":["11:00"],"2027-05-13":["09:00","14:00"]} as Record<string,string[]>, visitDates: ["2027-05-10","2027-05-11","2027-05-12","2027-05-13","2027-05-14","2027-05-17","2027-05-18","2027-05-19"], languages:["English","Español"], changes:["Missing signature: Ana Reyes (page 6)","Page 3 is hard to read"], changesComment:"Please upload all pages again with Ana's signature on page 6.", suggestedVisit: {date:"2027-05-13",window:"16:00"}, defaultVisit:{date:"2027-05-12",window:"14:00",phone:"(555) 010-0000",attendees:["dr","ar"],language:"English",notes:""} };
export function createDemoOffer(): RenewalOffer {
 return { id:renewalDemo.reference, contractId:portalResident.contractId, residentIds:renewalDemo.residents.map(r=>r.id), revision:0, status:"not_due", currentRentCents:portalResident.rentCents, currentEnd:portalResident.leaseEnd, respondBy:renewalDemo.respondBy, signBy:renewalDemo.signBy, options:structuredClone(leaseOptions), signers:structuredClone(renewalDemo.residents) };
}
export const renewalStages: RenewalView[] = ["not_due","offer","review","method","esign_requested","esign_sent","visit_pick","visit_requested","visit_scheduled","upload","changes","upload_review","countersign","completed","declined"];
export const signingMethods = [
 {id:"esign",title:"Sign electronically",description:"From your phone or computer, through Dropbox Sign. Free, no account needed.",time:"About 5 minutes",need:"Each resident gets their own email",recommended:true},
 {id:"visit",title:"Schedule a visit",description:"A team member brings the printed lease to your apartment.",time:"About 20 minutes",need:"Bring a photo ID",recommended:false},
 {id:"upload",title:"Print, sign and upload",description:"Download the lease, sign every page and upload a scan or photos.",time:"About 20 minutes",need:"Needs a printer",recommended:false}
] as const;
export const portalForms = { keyFeeCents:2500,maxKeys:4,keyReady:"ready in 2 business days",keyTypes:[{id:"apartment",label:"Apartment key",icon:"key"},{id:"mailbox",label:"Mailbox key",icon:"documents"},{id:"fob",label:"Building fob",icon:"lock"}],feedbackTopics:["Amenities","Maintenance","Building team","Noise","Packages and mail","Other"],ratings:["Poor","Fair","Okay","Good","Excellent"],paymentHistory:[{id:"2026-11",date:"2026-11-01",description:"November rent"},{id:"2026-10",date:"2026-10-01",description:"October rent"},{id:"2026-09",date:"2026-09-01",description:"September rent"},{id:"2026-08",date:"2026-08-01",description:"August rent"}] };
export const portalDocuments = [
 {id:"lease-agreement",group:"lease",title:"Lease agreement",meta:"Unit 14C · Signed Sep 1, 2025",private:true},
 {id:"lease-renewal-form",group:"lease",title:"Lease renewal form",meta:"Fill out, sign and upload in Lease renewal",renewal:true,private:true},
 {id:"house-rules",group:"building",title:"House rules & building policies",meta:"Apartment and common-area rules · Updated Jan 2026",private:false},
 {id:"move-in-guide",group:"building",title:"Move-in guide",meta:"Utilities, mail, packages and trash",private:false},
 {id:"amenity-guidelines",group:"building",title:"Amenity guidelines",meta:"Hours and booking rules for common spaces",private:false},
 {id:"emergency-procedures",group:"building",title:"Emergency procedures",meta:"Fire safety and building contacts",flag:true,private:false}
];
export const portalCopy = {
 unavailable:"We couldn't complete your request. Please try again.",expired:"Your session has expired. Please sign in again.",
 keyTitle:"Request an extra key",keyDescription:"Approved keys are ready for pickup at the management office within 2 business days.",keyReason:"A spare set for my partner, who is moving in next month.",
 feedbackTitle:"Tell us how we're doing",feedbackDescription:"Your feedback goes straight to your building team and helps us improve life in the building.",feedbackPlaceholder:"The rooftop is great. It would help to have a few more evening slots on weekends.",
 emptyRequests:"Requests you send to the building team will appear here.",emptyBookings:"Reservations you request will show up here.",
 esignSteps:["Open the email and select Review & sign.","Agree to use electronic records and signatures.","Follow the arrows to each place to sign, initial or date.","Type, draw or upload your signature.","Select Finish. A copy is emailed to you.","Mimi signs last; the final lease appears in Documents."],
 uploadSteps:[{title:"Download and print every page",description:"Renewal lease"},{title:"Every resident signs and initials where marked",description:"Please don't change or cross out anything."},{title:"Scan or photograph all pages",description:"Good light, flat pages. A phone scanning app works best."}],
 notDueSteps:[{title:"Choose your term",description:"12 or 24 months, with the rent for each shown up front."},{title:"Accept online",description:"Review the details before anything is signed."},{title:"Sign your way",description:"Electronically, at a visit, or by uploading a signed copy."}],
 declinedSteps:[{title:"Move-out details",description:"Mimi will reach out to plan keys, the walkthrough and your deposit."},{title:"Apartment walkthrough",description:"Scheduled at a time that works for you, and you're welcome to be there."}]
};
