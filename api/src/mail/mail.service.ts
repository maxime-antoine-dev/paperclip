import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { CONFIG, type Config } from '../config/config';

export type Mail = { to: string; subject: string; text: string; html: string };

/**
 * Sends email through SMTP when SMTP_URL is set; otherwise prints it to the terminal, so a
 * local install can sign in and invite people without any mail account.
 */
@Injectable()
export class MailService {
  readonly delivery: 'smtp' | 'console';
  /** The last emails printed to the terminal, oldest first (the tests read them). */
  readonly sent: Mail[] = [];
  private readonly transport: Transporter | null;
  private readonly logger = new Logger('Mail');

  constructor(@Inject(CONFIG) private readonly config: Config) {
    this.delivery = config.smtpUrl ? 'smtp' : 'console';
    this.transport = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null;
  }

  async send(mail: Mail): Promise<void> {
    if (this.transport) {
      await this.transport.sendMail({ from: this.config.mailFrom, ...mail });
      return;
    }
    this.sent.push(mail);
    if (this.sent.length > 50) this.sent.shift();
    if (!this.config.testing) {
      this.logger.log(`\n[mail] To: ${mail.to}\n[mail] Subject: ${mail.subject}\n${mail.text.replace(/^/gm, '[mail] ')}\n`);
    }
  }
}
