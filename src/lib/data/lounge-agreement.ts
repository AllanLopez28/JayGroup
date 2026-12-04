// DEMO DATA — valores de la referencia, reemplazar por datos reales.

export interface LoungeClause {
  readonly number: string;
  readonly title: string;
  readonly body: string;
}

export interface LoungeAgreementSection {
  readonly title: string;
  readonly clauses: readonly LoungeClause[];
}

export interface LoungeAgreementData {
  readonly version: string;
  readonly documentTitle: string;
  readonly documentSubtitle: string;
  readonly pdfUrl: string;
  readonly pdfFilename: string;
  readonly headerNotice: string;
  readonly footerNotice: string;
  readonly sections: readonly LoungeAgreementSection[];
  readonly consentLabel: string;
  readonly generalSpaceNotice: string;
  readonly generalSpaceConsentLabel: string;
}

export const loungeAgreementData: LoungeAgreementData = {
  version: "2026-01",
  documentTitle: "The Fleet Resident Lounge Agreement",
  documentSubtitle: "Agreement, Event Rules Rider and Guest List · 8-page PDF",
  pdfUrl: "/documents/the-fleet-resident-lounge-agreement.pdf",
  pdfFilename: "The_Fleet_Resident_Lounge_Agreement.pdf",
  headerNotice:
    "The lounge is $250 per hour, with a three-hour minimum, plus a $150 cleaning fee. All access, setup, cleanup and departure must finish by 11:00 PM.",
  footerNotice:
    "The Event Rules Rider and Guest List form part of the Agreement. Submit the guest list at least 48 hours before the event. The reservation requires The Fleet’s written approval.",
  sections: [
    {
      title: "Terms of the Agreement",
      clauses: [
        {
          number: "01",
          title: "Rental and permitted use",
          body: "The Fleet grants Resident a temporary license to use only the reserved party room for the stated event during the approved access period. Resident must host the event personally, remain present throughout, and may not assign the reservation or allow another person or entity to conduct the event without prior written consent. The event must be orderly and must not interfere with building operations, access, or other residents.",
        },
        {
          number: "02",
          title: "Rental charges and overtime",
          body: "The Fleet will charge the rental fee and cleaning fee of $150 to Resident’s account after the event. Use beyond the reserved access period is charged at $250 per hour, prorated in 15-minute increments ($62.50 per increment), with each commenced increment charged. Overtime charges do not authorize continued occupancy or extend the 11:00 PM closing time.",
        },
        {
          number: "03",
          title: "Cancellation",
          body: "Resident may cancel without charge by written notice received at least ten days before the event. Cancellation less than ten days before the event is subject to a $200 cancellation fee.",
        },
        {
          number: "04",
          title: "Condition and damage",
          body: "Resident must take good care of the room, return all furniture to its original position, remove personal property and decorations, and leave the room in its original condition. Resident is responsible for damage caused by Resident, guests, vendors, or equipment, including damage to furniture, walls, floors, fixtures, doors, and building property. Resident shall pay reasonable repair or replacement costs upon demand. The standard cleaning fee does not cover damage, excessive trash, or extraordinary cleaning; reasonable additional costs may be charged without duplicating work covered by the standard fee.",
        },
        {
          number: "05",
          title: "Enforcement and termination",
          body: "The Fleet may immediately terminate the event for a breach of this Agreement, the Rider, or building rules. Upon notice, Resident and guests must cease use and leave as directed. Termination does not release Resident from accrued charges or responsibility for damage. Resident must promptly report injuries, damage, or disturbances to management and contact emergency services when needed.",
        },
        {
          number: "06",
          title: "Indemnification",
          body: "To the extent permitted by law, Resident shall indemnify, defend, and hold harmless The Fleet and its owners, affiliates, officers, directors, and employees from claims, losses, liabilities, damages to persons or property, and reasonable attorneys’ fees and court costs arising from Resident’s use of the party room, Resident’s breach of this Agreement, or any act, omission, negligence, or willful misconduct of Resident or Resident’s guests or vendors. Upon written notice of a covered claim, Resident shall provide a defense at Resident’s expense through counsel reasonably acceptable to The Fleet. This obligation survives the event and termination of this Agreement and does not extend to liability that cannot lawfully be transferred or waived.",
        },
        {
          number: "07",
          title: "Liability",
          body: "To the extent permitted by law, The Fleet shall not be responsible for injury, loss, theft, or damage to Resident or guests or their property arising from the event, except to the extent caused by The Fleet’s gross negligence, willful misconduct, or other liability that cannot lawfully be excluded. Resident waives claims only to that permitted extent. Nothing in this Agreement waives a guest’s independent rights or guarantees that a guest cannot bring a claim. Neither party is liable for consequential, incidental, lost-profit, special, or punitive damages except where such exclusion is prohibited by law.",
        },
        {
          number: "08",
          title: "General terms",
          body: "New York law governs this Agreement. An invalid provision does not invalidate the remaining provisions. This Agreement and its attached Rider contain the entire understanding concerning the reservation and supersede prior oral or written agreements on that subject. Amendments must be written and signed by both parties. No assignment is permitted without The Fleet’s written consent. In a dispute concerning this Agreement, the prevailing party may recover reasonable attorneys’ fees and costs to the extent permitted by law. This Agreement may be signed in counterparts.",
        },
      ],
    },
    {
      title: "Event Rules Rider",
      clauses: [
        {
          number: "01",
          title: "Guest limit and supervision",
          body: "A maximum of 30 guests may attend. Resident must remain present and is responsible for guest conduct and compliance. Attendance must also remain within the room’s applicable lawful occupancy limit.",
        },
        {
          number: "02",
          title: "Guest list and entry screening",
          body: "Submit the complete guest list at least 48 hours before the event. Guests must check in with building staff and may be required to show identification matching the list. Additions require management approval. Unlisted guests may be denied entry. The Fleet will keep the list confidential, subject to lawful disclosure and its use for event administration and security.",
        },
        {
          number: "03",
          title: "Restricted access",
          body: "Guests must remain in the reserved party room, except when using the designated route for arrival, departure, and approved restrooms. The reservation does not provide access to the rooftop, other amenities, residential floors, or other building areas. Resident must communicate and enforce these restrictions.",
        },
        {
          number: "04",
          title: "Hours and preparation",
          body: "The room closes at 11:00 PM without exception. Setup and cleanup must occur within the paid reservation unless extra preparation time is approved in writing. Extra preparation time does not extend closing time.",
        },
        {
          number: "05",
          title: "Furniture and decorations",
          body: "Return existing furniture to its original location. No wall decorations, tape, nails, screws, hooks, adhesives, or attachments to walls, ceilings, doors, or fixtures are permitted without written management approval. No alterations or installations are permitted. Freestanding decorations must be approved and removed after the event. Extra furniture or equipment requires prior written approval and must not obstruct exits or access.",
        },
        {
          number: "06",
          title: "Alcohol",
          body: "Alcohol is permitted for guests age 21 and older without prior written management approval. No person under 21 may consume alcohol. Resident is responsible for lawful service and guest behavior. Sale of alcohol is prohibited without required legal authorizations.",
        },
        {
          number: "07",
          title: "Music and DJs",
          body: "DJs, live performers, amplified sound systems, and additional speakers are permitted without prior written management approval. Music must remain at a reasonable volume and must be lowered or stopped immediately upon staff request. No sound equipment may be used outside the party room.",
        },
        {
          number: "08",
          title: "Animals and smoking",
          body: "No dogs or other pets are permitted at the event, subject to applicable requirements concerning service animals and legally required accommodations. Smoking and vaping are prohibited.",
        },
        {
          number: "09",
          title: "Guest safety and responsibility",
          body: "Resident is responsible for supervising the event and guests, maintaining clear exits, and reporting any incident promptly. The damage, indemnification, and liability provisions of the Agreement apply. Guest screening does not constitute a guarantee of guest safety.",
        },
      ],
    },
  ],
  consentLabel:
    "I have read and agree to The Fleet Resident Lounge Agreement and the Event Rules Rider. I understand the reservation requires The Fleet’s written approval.",
  generalSpaceNotice:
    "Use this space only during its opening hours. Keep exits clear, respect other residents, and leave the space tidy. Your request requires the building team’s approval.",
  generalSpaceConsentLabel:
    "I have read the conditions above and understand this reservation requires the building team’s approval.",
};
