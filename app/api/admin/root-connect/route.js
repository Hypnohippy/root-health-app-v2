import {requireRootAdmin,createRootAdminClient} from "../../../../lib/rootAdminAuth";
import {createConnectHandler} from "../../../../lib/connect/controller.server.js";
export const runtime="nodejs";
export const POST=createConnectHandler({authorise:requireRootAdmin,client:createRootAdminClient});
