import { handleMcpRequest } from '@zmnatz/usa-club-rugby-mcp';
import { published } from '@/utils/published';

// The remote MCP server (ADR 024): the same read-only tools as the npm package's command, over
// Streamable HTTP at /mcp/, answering from this deploy's published data.
export const dynamic = 'force-dynamic';

const handle = (request: Request) => handleMcpRequest(request, published);

export { handle as DELETE, handle as GET, handle as OPTIONS, handle as POST };
