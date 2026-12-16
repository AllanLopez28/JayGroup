import { readFile } from "node:fs/promises";
import path from "node:path";
import { GUIDE_BUILDING } from "@/lib/data/portal-demo";
import { getSession } from "@/lib/auth/session";

export async function GET(request: Request) {
  const session = await getSession();
  const code = new URL(request.url).searchParams.get("floor");
  if (session?.buildingId !== GUIDE_BUILDING || !code || !["R", "03", "02", "01", "C", "SC"].includes(code)) {
    return new Response(null, { status: 404 });
  }
  const file = await readFile(path.join(process.cwd(), "src/lib/portal/guide/plans", code + ".png"));
  return new Response(new Uint8Array(file), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
}
