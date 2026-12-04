import type { ReactNode } from "react";
export function KeyValueList({rows}:{rows:readonly {label:string;value:ReactNode}[]}){return <dl className="p-key-values">{rows.map(row=><div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>;}
