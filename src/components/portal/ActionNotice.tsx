import type { ActionState } from "@/lib/renewals/types";
import { Alert } from "./ui";
export function ActionNotice({state}:{state:ActionState}){return state.message?<Alert tone={state.status==="error"?"err":"ok"}>{state.message}</Alert>:null;}
