import type { ReactNode } from "react";
export function Sheet({rows}:{rows:readonly {label:string;value:ReactNode;highlight?:boolean}[]}){return <dl className="p-sheet">{rows.map(row=><div key={row.label} className={row.highlight?"p-sheet-highlight":""}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>;}
