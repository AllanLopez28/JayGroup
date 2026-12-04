"use client";
import Link from "next/link";
import { useState } from "react";
import { Card,EmptyState,LinkButton,Tag } from "./ui";
export interface DocumentItem {id:string;group:string;title:string;meta:string;href:string;flag?:boolean}
export function DocumentsView({documents}:{documents:DocumentItem[]}){
 const [query,setQuery]=useState(""),filtered=documents.filter(d=>(d.title+" "+d.meta).toLocaleLowerCase().includes(query.toLocaleLowerCase()));
 return <><header className="p-page-head"><div><p className="p-eyebrow">Your home</p><h1 tabIndex={-1}>Documents</h1><p className="p-subtitle">Your lease, building rules and guides.</p></div><div className="p-search"><label htmlFor="document-search" className="sr-only">Search documents</label><input id="document-search" type="search" placeholder="Search documents" value={query} onChange={e=>setQuery(e.target.value)}/></div></header><Card>{[{id:"lease",label:"Your lease"},{id:"building",label:"Building guides"}].map(group=>{const items=filtered.filter(d=>d.group===group.id);return items.length>0&&<section key={group.id}><h2>{group.label}</h2><ul className="p-docs">{items.map(doc=><li key={doc.id}><span className="p-doc-pdf" aria-hidden="true">PDF</span><div className="p-doc-info"><strong>{doc.title}</strong>{doc.flag&&<Tag>Keep handy</Tag>}<small>{doc.meta}</small></div>{doc.id==="lease-renewal-form"?<Link className="p-button p-button-ghost" href={doc.href}>Open renewal</Link>:<LinkButton href={doc.href} ghost download ariaLabel={"Download "+doc.title+", PDF"}>Download</LinkButton>}</li>)}</ul></section>})}{filtered.length===0&&<EmptyState title="No documents match" description="Try another word, or ask the building team."/>}</Card></>;
}
