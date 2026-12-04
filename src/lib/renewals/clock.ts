import { portalDemoDates } from "@/lib/data/portal";
export type Clock = () => Date;
export function now(scope: "portal" | "renewal" = "renewal", clock?: Clock): Date {
 if(clock) return clock();
 return new Date((process.env.RENEWALS_REPO ?? "mock") === "mock" ? portalDemoDates[scope] : Date.now());
}
export function isoDate(date: Date): string { return new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(date); }
export function formatDate(date: string, options: Intl.DateTimeFormatOptions = {month:"short",day:"numeric",year:"numeric"}): string { return new Intl.DateTimeFormat("en-US",{...options,timeZone:"America/New_York"}).format(new Date(date.length===10?date+"T12:00:00Z":date)); }
export function formatMoney(cents: number, decimals=false): string { return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:decimals?2:0,maximumFractionDigits:2}).format(cents/100); }
export function daysLeft(date: string, clock: Clock = ()=>now()): number { return Math.ceil((Date.parse(date+"T12:00:00Z")-Date.parse(isoDate(clock())+"T12:00:00Z"))/86400000); }
