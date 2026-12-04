"use client";
import { useEffect,useRef,useState } from "react";
import { usePathname } from "next/navigation";
export function usePortalNavigation(){
 const pathname=usePathname(),[drawer,setDrawer]=useState(false),[notifications,setNotifications]=useState(false),notificationRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{setDrawer(false);setNotifications(false);const id=requestAnimationFrame(()=>{const h1=document.querySelector<HTMLElement>(".resident-dashboard h1");h1?.focus({preventScroll:true});window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});});return ()=>cancelAnimationFrame(id);},[pathname]);
 useEffect(()=>{if(!notifications)return;const outside=(event:PointerEvent)=>{if(!notificationRef.current?.contains(event.target as Node))setNotifications(false);};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")setNotifications(false);};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};},[notifications]);
 useEffect(()=>{const query=matchMedia("(min-width:960px)"),listener=()=>{if(query.matches)setDrawer(false);};query.addEventListener("change",listener);return ()=>query.removeEventListener("change",listener);},[]);
 return {pathname,drawer,setDrawer,notifications,setNotifications,notificationRef};
}
