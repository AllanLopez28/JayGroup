// Browser side of a signed upload: sends the file straight to the private bucket with the
// one-time token the server issued. Uses only the publishable key (safe in the browser);
// the bucket stays private and the server verifies the object before using it.

import { createClient } from "@supabase/supabase-js";

export interface BrowserUploadGrant {
  key: string;
  token: string;
  bucket: string;
  ticket: string;
}

let client: ReturnType<typeof createClient> | null = null;

function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Uploads are not configured.");
  if (!client) client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

/** Returns the ticket to hand back to the server, or an error to show. */
export async function sendSignedUpload(grant: BrowserUploadGrant, file: File): Promise<{ ticket: string } | { error: string }> {
  try {
    const { error } = await supabase().storage.from(grant.bucket).uploadToSignedUrl(grant.key, grant.token, file, {
      contentType: file.type,
    });
    if (error) return { error: "The upload failed. Try again." };
    return { ticket: grant.ticket };
  } catch {
    return { error: "The upload failed. Check your connection and try again." };
  }
}
