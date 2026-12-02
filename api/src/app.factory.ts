// Builds the HTTP app: the Nest modules, plus the Express middleware that must run before
// them. Used by main.ts, the test harness and the OpenAPI export, so all three serve the
// same thing.

import type { LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { QueryBus } from '@nestjs/cqrs';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import type { Request, Response } from 'express';
import { AppModule } from './app.module';
import { AUTH, type Auth } from './auth/auth';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppLogger } from './common/http/app-logger';
import { securityHeaders, sameOriginWrites } from './common/http/security';
import { JsonObjectBodyPipe, validationPipe } from './common/http/validation';
import { sessionMiddleware } from './common/session/session.middleware';
import type { Config } from './config/config';
import { McpServerService } from './mcp/mcp-server.service';
import { mcpRoute } from './mcp/mcp.route';
import { setupOpenApi } from './openapi/openapi';

/** Large enough for a board file at its 5 MB cap, with its sources. */
const JSON_LIMIT = '10mb';

/**
 * Better Auth under /api/auth. Its sign-in rate limits are per client IP: behind a reverse
 * proxy (TRUST_PROXY=true) the proxy's X-Forwarded-For, otherwise the connection's own
 * address, so a client cannot fake it.
 */
function betterAuthHandler(auth: Auth, config: Config) {
  const handler = toNodeHandler(auth);
  return (req: Request, res: Response) => {
    if (!config.trustProxy && req.socket.remoteAddress) req.headers['x-forwarded-for'] = req.socket.remoteAddress;
    return handler(req, res);
  };
}

export async function createApp(config: Config, opts: { logger?: LogLevel[] | false } = {}): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    // Registered below, after Better Auth, which reads the raw body itself.
    bodyParser: false,
    logger: opts.logger === false ? false : new AppLogger(opts.logger ?? ['log', 'warn', 'error'], config.logJson),
    abortOnError: false,
  });
  const auth = app.get<Auth>(AUTH);
  app.disable('x-powered-by');
  // req.ip is the address the one proxy in front saw (the web container, or the host's).
  if (config.trustProxy) app.set('trust proxy', 1);
  // Order matters: these run before any route, Better Auth's included.
  app.use(securityHeaders());
  app.use(sameOriginWrites(config.appUrl));
  const express = app.getHttpAdapter().getInstance();
  express.all('/api/auth/*splat', betterAuthHandler(auth, config));
  if (config.mcpUrl) {
    // AI apps find how to sign in from these (RFC 9728, RFC 8414); Better Auth answers them.
    express.get('/.well-known/*splat', betterAuthHandler(auth, config));
    express.all('/api/mcp', mcpRoute(auth, app.get(McpServerService), app.get(QueryBus), config.mcpUrl));
  }
  app.useBodyParser('json', { limit: JSON_LIMIT });
  app.use(sessionMiddleware(auth));
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(new JsonObjectBodyPipe(), validationPipe());
  setupOpenApi(app);
  return app;
}
