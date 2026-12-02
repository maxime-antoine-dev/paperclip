import fs from 'node:fs';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { CONFIG, type Config } from '../../../config/config';
import { MailService } from '../../../mail/mail.service';
import { GetServerConfigQuery } from './get-server-config.query';

export type ServerConfig = {
  version: string;
  signup: 'open' | 'invite-only';
  emailDelivery: 'smtp' | 'console';
  emailVerification: boolean;
  providers: ('github' | 'google')[];
  /** Upload limits in bytes, so the app can refuse a file before sending it. */
  limits: { image: number; document: number };
  /** Pieces can be published at a public address (lot 9, PUBLISHING=on). */
  publishing: boolean;
};

/** api/package.json, from src/ in the tests and from dist/ once built. */
const version = (JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'package.json'), 'utf8')) as { version: string }).version;

@QueryHandler(GetServerConfigQuery)
export class GetServerConfigHandler implements IQueryHandler<GetServerConfigQuery, ServerConfig> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly mail: MailService,
  ) {}

  execute(): Promise<ServerConfig> {
    const providers: ServerConfig['providers'] = [];
    if (this.config.github) providers.push('github');
    if (this.config.google) providers.push('google');
    return Promise.resolve({
      version,
      signup: this.config.signup,
      emailDelivery: this.mail.delivery,
      emailVerification: this.config.smtpUrl !== null,
      providers,
      limits: { image: this.config.maxUploadBytes, document: this.config.maxDocumentBytes },
      publishing: this.config.publishing,
    });
  }
}
