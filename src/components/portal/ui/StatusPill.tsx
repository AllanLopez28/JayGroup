import type { ReactNode } from "react";
export function StatusPill({children,ok=false}:{children:ReactNode;ok?:boolean}){return <span className={"p-status"+(ok?" p-status-ok":"")}>{children}</span>;}
