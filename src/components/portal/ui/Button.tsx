import type { ButtonHTMLAttributes,ReactNode } from "react";
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>{variant?:"primary"|"ghost";sm?:boolean;arrow?:boolean;children:ReactNode}
export function Button({variant="primary",sm=false,arrow=false,className="",children,...props}:ButtonProps){return <button type="button" {...props} className={["p-button",variant==="ghost"?"p-button-ghost":"",sm?"p-button-sm":"",arrow?"p-button-arrow":"",className].join(" ")}>{children}{arrow&&<span className="p-arrow" aria-hidden="true">→</span>}</button>;}
