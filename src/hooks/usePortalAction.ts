"use client";
import { useActionState,useEffect,useRef } from "react";
import { useRouter } from "next/navigation";
import { initialActionState,type ActionState } from "@/lib/renewals/types";
export type PortalAction=(previous:ActionState,form:FormData)=>Promise<ActionState>;
export function usePortalAction(action:PortalAction){
 const [state,dispatch,pending]=useActionState(action,initialActionState),ref=useRef<HTMLFormElement>(null),router=useRouter();
 useEffect(()=>{if(state.status==="error"&&state.errors){const name=Object.keys(state.errors)[0];const field=(document.querySelector("dialog[open]")??ref.current)?.querySelector<HTMLElement>('[name="'+CSS.escape(name)+'"]');field?.focus();field?.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});}if(state.status==="success"&&state.next)router.replace(state.next);},[state,router]);
 return {state,dispatch,pending,ref,errors:state.errors??{}};
}
