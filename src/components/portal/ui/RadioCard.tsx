import type { InputHTMLAttributes,ReactNode } from "react";
export function RadioCard({children,className="",...props}:InputHTMLAttributes<HTMLInputElement>&{children:ReactNode}){return <label className={"p-radio-card "+className}><input {...props} type="radio"/><span className="p-radio-box"><span className="p-radio-dot" aria-hidden="true"/>{children}</span></label>;}
