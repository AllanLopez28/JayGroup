import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
export async function demoPdf(filename:string,downloadName:string):Promise<Response>{
 // Callers select from server-owned whitelists; never interpolate an untrusted file path.
 if(!/^[a-z0-9-]+\.pdf$/.test(filename))throw new Error("Invalid document filename");
 const bytes=await readFile(path.join(process.cwd(),"src/lib/renewals/assets",filename));
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+downloadName.replace(/[^a-zA-Z0-9_.-]/g,"_")+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
