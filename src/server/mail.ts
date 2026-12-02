// Sends email through SMTP when SMTP_URL is set; otherwise prints it to the terminal, so a
// local install can sign in and invite people without any mail account.

import nodemailer from 'nodemailer';
import type { Config } from './config.ts';

export type Mail = { to: string; subject: string; text: string; html: string };
export type Mailer = { delivery: 'smtp' | 'console'; send: (mail: Mail) => Promise<void>; sent: Mail[] };

export function createMailer(config: Config, opts: { quiet?: boolean } = {}): Mailer {
  const sent: Mail[] = [];
  if (!config.smtpUrl) {
    return {
      delivery: 'console',
      sent,
      async send(mail) {
        sent.push(mail);
        if (sent.length > 50) sent.shift();
        if (!opts.quiet) {
          console.log(`\n[mail] To: ${mail.to}\n[mail] Subject: ${mail.subject}\n${mail.text.replace(/^/gm, '[mail] ')}\n`);
        }
      },
    };
  }
  const transport = nodemailer.createTransport(config.smtpUrl);
  return {
    delivery: 'smtp',
    sent,
    async send(mail) {
      await transport.sendMail({ from: config.mailFrom, ...mail });
    },
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A short message with one button. Plain on purpose: it must render in every mail client. */
export function actionMail(to: string, subject: string, lines: string[], action: { label: string; url: string }): Mail {
  const text = `${lines.join('\n\n')}\n\n${action.label}: ${action.url}\n\nIf you did not expect this email, you can ignore it.`;
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1c1f23;line-height:1.5;max-width:520px;margin:24px auto;padding:0 16px">
${lines.map((l) => `<p>${esc(l)}</p>`).join('\n')}
<p><a href="${esc(action.url)}" style="display:inline-block;background:#1f5f4a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(action.label)}</a></p>
<p style="color:#666;font-size:13px">Or open this link: ${esc(action.url)}<br>If you did not expect this email, you can ignore it.</p>
</body></html>`;
  return { to, subject, text, html };
}
