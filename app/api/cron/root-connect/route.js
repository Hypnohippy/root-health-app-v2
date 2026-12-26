import {createRootAdminClient} from "../../../../lib/rootAdminAuth";
import {scheduledHandler} from "../../../../lib/connect/hosted.server.js";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=150;
export const GET=scheduledHandler({client:createRootAdminClient});
// Never let Next's automatic HEAD implementation trigger imports.
export function HEAD(){return new Response(null,{status:405})}
