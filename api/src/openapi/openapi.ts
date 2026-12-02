import fs from 'node:fs';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { ErrorDto } from '../common/dto/error.dto';

const version = (JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8')) as { version: string }).version;

/** The API's contract. The web app's types are generated from it (web/src/server/schema.d.ts). */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('paperclip API')
    .setDescription(
      'The API of paperclip. Sessions are cookies set by Better Auth under /api/auth (not listed here). ' +
        'Errors are `{ error, code }`, with the codes in docs/API.md. Writes from another origin are refused.',
    )
    .setVersion(version)
    .addCookieAuth('better-auth.session_token')
    .build();
  return SwaggerModule.createDocument(app, config, { extraModels: [ErrorDto] });
}

/** Swagger UI at /api/docs, and the document at /api/docs-json. */
export function setupOpenApi(app: INestApplication): void {
  SwaggerModule.setup('api/docs', app, () => buildOpenApiDocument(app), { useGlobalPrefix: false });
}

/** JSON with sorted keys, so the committed file changes only when the contract does. */
export function stableJson(value: unknown): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]));
    }
    return v;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}
