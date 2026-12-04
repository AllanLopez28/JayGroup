import type { ReactNode } from "react";
export function Field({name,label,error,hint,children}:{name:string;label:string;error?:string;hint?:string;children:ReactNode}){return <div className="p-field"><label htmlFor={name}>{label}</label>{children}{hint&&<p className="p-hint" id={name+"-hint"}>{hint}</p>}{error&&<p className="p-error" id={name+"-error"}>{error}</p>}</div>;}
