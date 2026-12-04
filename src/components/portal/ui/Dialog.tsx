"use client";
import { useEffect,useId,useRef,type ReactNode } from "react";
import { Button } from "./Button";
export function Dialog({open,onClose,title,children,drawer=false}:{open:boolean;onClose:()=>void;title:string;children:ReactNode;drawer?:boolean}){
 const ref=useRef<HTMLDialogElement>(null),id=useId();
 useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open){const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;dialog.showModal();document.body.style.overflow="hidden";return ()=>{dialog.close();document.body.style.overflow=overflow;previous?.focus();};}},[open]);
 return <dialog ref={ref} aria-labelledby={id} className={drawer?"p-dialog p-drawer":"p-dialog"} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}><header><h2 id={id}>{title}</h2><Button variant="ghost" sm aria-label="Close dialog" onClick={onClose}>×</Button></header>{children}</dialog>;
}
