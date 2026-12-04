"use client";
import { useRef,useState } from "react";
import { validateUploadFiles } from "@/lib/renewals/rules";
import { Button } from "./Button";
export function Dropzone({error}:{error?:string}){
 const input=useRef<HTMLInputElement>(null),[files,setFiles]=useState<File[]>([]),[localError,setError]=useState("");
 function replace(next:File[]){const transfer=new DataTransfer();next.forEach(f=>transfer.items.add(f));if(input.current)input.current.files=transfer.files;setFiles(next);}
 function add(incoming:File[]){const next=[...files,...incoming],problem=validateUploadFiles(next);if(problem){setError(problem);replace(files);return}setError("");replace(next);}
 return <div><div className="p-dropzone" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();add(Array.from(e.dataTransfer.files));}}><span aria-hidden="true">⇧</span><strong>Drop your signed pages here</strong><p>One PDF or several photos · PDF, JPG or PNG up to 10 MB each</p><label className="p-button p-button-ghost">Choose files<input ref={input} type="file" name="files" multiple accept="application/pdf,image/jpeg,image/png" className="p-file-input" aria-label="Choose signed lease files" aria-invalid={!!(localError||error)} aria-describedby={(localError||error)?"files-error":undefined} onChange={e=>add(Array.from(e.currentTarget.files??[]))}/></label></div>{(localError||error)&&<p id="files-error" className="p-error">{localError||error}</p>}<ul className="p-files">{files.map((file,i)=><li key={file.name+i}><span>{file.name}<small>{(file.size/1000000).toFixed(1)} MB</small></span><Button variant="ghost" sm aria-label={"Remove "+file.name} onClick={()=>{replace(files.filter((_,n)=>n!==i));input.current?.focus();}}>×</Button></li>)}</ul></div>;
}
