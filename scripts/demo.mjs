import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolve } from "node:path";
const client = new Client({name:"reuse-lens-demo",version:"1"});
const targetFile="examples/modules/orders/Page.tsx";
try {
  await client.connect(new StdioClientTransport({command:process.execPath,args:[resolve("dist/server.js"),process.cwd()]}));
  const query=async(name,args={})=>{
    const reply=await client.callTool({name,arguments:{targetFile,...args}});
    if(reply.isError)throw new Error(reply.content[0].text);
    return reply.structuredContent.result;
  };
  const {libraries}=await query("discover_libraries");
  console.log("Detected:",libraries);
  const {candidates}=await query("search_components",{query:"amount"});
  for (const {componentId} of candidates.slice(0,2)){
    const api=await query("get_component_api",{componentId});
    console.log(api.name,api.importPath,api.props);
    const {evidence}=await query("find_behavior_evidence",{componentId,requirement:"first digit"});
    if(evidence.length)console.log(evidence[0].file,evidence[0].line,evidence[0].snippet);
  }
  console.log("These are source excerpts. Run pnpm check to execute the assertions.");
} finally {await client.close()}
