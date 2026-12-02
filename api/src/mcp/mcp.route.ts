// /api/mcp, outside Nest like /api/auth: the MCP SDK and Better Auth's token check both
// speak web Requests. Mounted in app.factory.ts, before the JSON body parser.

import type { QueryBus } from '@nestjs/cqrs';
import { requireMcpAuth } from '@better-auth/mcp';
import { toNodeHandler } from 'better-auth/node';
import type { Auth } from '../auth/auth';
import { HasAcceptedTermsQuery } from '../accounts/queries/has-accepted-terms/has-accepted-terms.query';
import type { AppUser } from './queries/get-app-user/get-app-user.handler';
import { GetAppUserQuery } from './queries/get-app-user/get-app-user.query';
import type { McpServerService } from './mcp-server.service';

const claim = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * Checks the app's token (signature, issuer, audience /api/mcp, expiry), then that the
 * person still has the app connected: disconnecting it in settings takes effect at once,
 * not when its last token expires. On a server with terms, the person must have accepted
 * the current ones (lot 12), as on every other route.
 */
export function mcpRoute(auth: Auth, mcp: McpServerService, queries: QueryBus, mcpUrl: string) {
  const metadata = `${new URL(mcpUrl).origin}/.well-known/oauth-protected-resource${new URL(mcpUrl).pathname}`;
  const handler = requireMcpAuth(auth, async (request, claims) => {
    const userId = claim(claims.sub);
    const clientId = claim(claims.azp) || claim(claims.client_id);
    const appUser = userId && clientId ? await queries.execute<GetAppUserQuery, AppUser | null>(new GetAppUserQuery(userId, clientId)) : null;
    if (!appUser) {
      return Response.json(
        { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'This app is no longer connected to a paperclip account. Connect it again.' } },
        { status: 401, headers: { 'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${metadata}"` } },
      );
    }
    if (!(await queries.execute<HasAcceptedTermsQuery, boolean>(new HasAcceptedTermsQuery(userId)))) {
      return Response.json(
        { jsonrpc: '2.0', id: null, error: { code: -32003, message: `Accept the terms of use of this paperclip server first: open ${new URL(mcpUrl).origin}, accept them, then try again.` } },
        { status: 403 },
      );
    }
    const scopes = claim(claims.scope).split(' ').filter(Boolean);
    return mcp.handler.fetch(request, { authInfo: { token: '', clientId, scopes, extra: { appUser } } });
  }, { resource: mcpUrl });
  return toNodeHandler(handler);
}
