// Accounts: email and password, a sign-in link by email, and GitHub or Google when their
// keys are set. Sessions are HTTP-only cookies. Handled by Better Auth under /api/auth/*.

import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { magicLink } from 'better-auth/plugins/magic-link';
import { APIError } from 'better-auth/api';
import type { Config } from './config.ts';
import type { DB } from './db.ts';
import { actionMail, type Mailer } from './mail.ts';

export type AuthHooks = {
  /** True if this email may create an account when sign-up is invite-only. */
  hasPendingInvite: (email: string) => boolean;
  /** Removes files kept outside the database before an account is deleted. */
  beforeUserDelete: (userId: string) => Promise<void>;
};

export function authOptions(config: Config, db: DB, mailer: Mailer, hooks: AuthHooks, opts: { testing?: boolean } = {}): BetterAuthOptions {
  const socialProviders: BetterAuthOptions['socialProviders'] = {};
  if (config.github) socialProviders.github = config.github;
  if (config.google) socialProviders.google = config.google;

  return {
    appName: 'paperclip',
    database: db,
    baseURL: config.appUrl,
    secret: config.secret,
    trustedOrigins: [config.appUrl],
    rateLimit: { enabled: !opts.testing },
    // With real email delivery, a password account must confirm its address before it can sign
    // in, so nobody can claim someone else's email (and the invites sent to it). A local
    // install that prints emails to the terminal skips this.
    emailVerification: {
      sendOnSignUp: config.smtpUrl !== null,
      autoSignInAfterVerification: true,
      async sendVerificationEmail({ user, url }) {
        await mailer.send(actionMail(user.email, 'Confirm your email for paperclip',
          ['Confirm this address to finish creating your paperclip account.'], { label: 'Confirm my email', url }));
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification: config.smtpUrl !== null,
      autoSignIn: true,
      async sendResetPassword({ user, url }) {
        await mailer.send(actionMail(user.email, 'Reset your paperclip password',
          ['Someone asked to reset the password of your paperclip account.'], { label: 'Choose a new password', url }));
      },
    },
    socialProviders,
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => { await hooks.beforeUserDelete(user.id); },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const email = user.email.toLowerCase();
            const allowed = config.allowedEmails.some((a) => (a.startsWith('@') ? email.endsWith(a) : email === a));
            if (config.signup === 'invite-only' && !allowed && !hooks.hasPendingInvite(email)) {
              throw new APIError('FORBIDDEN', { message: 'This server only creates accounts for people who were invited.' });
            }
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 15 * 60,
        async sendMagicLink({ email, url }) {
          await mailer.send(actionMail(email, 'Your paperclip sign-in link',
            ['Use this link to sign in to paperclip. It works once, for 15 minutes.'], { label: 'Sign in', url }));
        },
      }),
    ],
  };
}

export function createAuth(options: BetterAuthOptions) {
  return betterAuth(options);
}

export type Auth = ReturnType<typeof createAuth>;
