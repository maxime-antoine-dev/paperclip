// Accounts: email and password, a sign-in link by email, and GitHub or Google when their
// keys are set. Sessions are HTTP-only cookies. Better Auth answers everything under
// /api/auth/*, mounted in app.factory.ts, on its own connection to the database.
//
// It is also the OAuth server AI apps sign in through to reach the MCP connector (lot 3):
// an app registers itself (dynamic registration, or a client metadata document), the person
// signs in and agrees on /consent, and the app gets a token bound to the /api/mcp address.

import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { magicLink } from 'better-auth/plugins/magic-link';
import { jwt } from 'better-auth/plugins/jwt';
import { APIError } from 'better-auth/api';
import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import type Database from 'better-sqlite3';
import type { Config } from '../config/config';
import { clientIpOf, MailLimits } from './mail-limits';
import { actionMail } from '../mail/action-mail';
import type { Mail } from '../mail/mail.service';

export type AuthHooks = {
  /** True if this email may create an account when sign-up is invite-only. */
  hasPendingInvite: (email: string) => Promise<boolean>;
  /** Removes files kept outside the database before an account is deleted. */
  beforeUserDelete: (userId: string) => Promise<void>;
};

export function authOptions(
  config: Config,
  db: Database.Database,
  mail: { send: (m: Mail) => Promise<void> },
  hooks: AuthHooks,
): BetterAuthOptions {
  // Sign-in links, resets and confirmations to one address are limited (lot 7, mail-limits.ts)
  // once they really go out: printed in the terminal, they reach nobody.
  const limits = config.smtpUrl === null ? null : new MailLimits();
  const sendTo = async (to: string, m: Mail, headers: Headers | undefined) => {
    if (!limits || limits.allow(to, clientIpOf(headers))) await mail.send(m);
  };
  const suspended = (userId: string) => Boolean(db.prepare('select 1 from account_suspension where user_id = ?').get(userId));
  const socialProviders: BetterAuthOptions['socialProviders'] = {};
  if (config.github) socialProviders.github = config.github;
  if (config.google) socialProviders.google = config.google;

  // AI apps over MCP: tokens are JWTs signed with keys kept in the database, checked on
  // /api/mcp without a round trip. Off when the app is not on HTTPS (see config.mcpUrl).
  const mcpPlugins = config.mcpUrl
    ? [
        jwt({ disableSettingJwtHeader: true }),
        mcp({
          loginPage: '/signin',
          consentPage: '/consent',
          resource: config.mcpUrl,
          // Claude and ChatGPT register themselves when someone adds the connector.
          allowDynamicClientRegistration: true,
          allowUnauthenticatedClientRegistration: true,
          // Tokens always stand for a person: no app-only (client credentials) tokens.
          grantTypes: ['authorization_code', 'refresh_token'],
        }),
        // Clients that name themselves by the address of a metadata document. The fetch
        // refuses private addresses, so a client id cannot make the server call inside.
        cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
      ]
    : [];

  return {
    appName: 'paperclip',
    database: db,
    baseURL: config.appUrl,
    secret: config.secret,
    trustedOrigins: [config.appUrl],
    // Per visitor address, in memory. Better Auth's own limits (3 sign-ins in 10 s) stay;
    // these add hourly ones on what creates accounts or sends mail (lot 7), and on AI apps
    // registering themselves (lot 12): the OAuth provider allows 5 a minute, which a script
    // could keep up all day, one row each. An app's servers register once per person who
    // adds it, so the hour leaves room for several; apps known by a metadata document
    // (cimd) do not register at all.
    rateLimit: {
      enabled: !config.testing,
      customRules: {
        '/sign-up/email': { window: 3600, max: 10 },
        '/sign-in/magic-link': { window: 900, max: 5 },
        '/request-password-reset': { window: 900, max: 5 },
        '/send-verification-email': { window: 900, max: 5 },
        '/oauth2/register': { window: 3600, max: 30 },
      },
    },
    // With real email delivery, a password account must confirm its address before it can sign
    // in, so nobody can claim someone else's email (and the invites sent to it). A local
    // install that prints emails to the terminal skips this.
    emailVerification: {
      sendOnSignUp: config.smtpUrl !== null,
      autoSignInAfterVerification: true,
      async sendVerificationEmail({ user, url }, request) {
        await sendTo(user.email, actionMail(user.email, 'Confirm your email for paperclip',
          ['Confirm this address to finish creating your paperclip account.'], { label: 'Confirm my email', url }), request?.headers);
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification: config.smtpUrl !== null,
      autoSignIn: true,
      async sendResetPassword({ user, url }, request) {
        await sendTo(user.email, actionMail(user.email, 'Reset your paperclip password',
          ['Someone asked to reset the password of your paperclip account.'], { label: 'Choose a new password', url }), request?.headers);
      },
    },
    socialProviders,
    // A session token for other uses is not needed: only the OAuth flow issues tokens.
    disabledPaths: config.mcpUrl ? ['/token'] : [],
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          await hooks.beforeUserDelete(user.id);
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const email = user.email.toLowerCase();
            const allowed = config.allowedEmails.some((a) => (a.startsWith('@') ? email.endsWith(a) : email === a));
            const invited = allowed || (await hooks.hasPendingInvite(email));
            if (config.signup === 'invite-only' && !invited) {
              throw new APIError('FORBIDDEN', { message: 'This server only creates accounts for people who were invited.' });
            }
            // A full server (MAX_USERS, lot 7) still lets in the people its members invite.
            if (config.maxUsers !== null && !invited && (db.prepare('select count(*) from "user"').pluck().get() as number) >= config.maxUsers) {
              throw new APIError('FORBIDDEN', { message: 'This server is not taking new accounts for now.' });
            }
          },
        },
      },
      // Every way of signing in makes a session: a suspended account gets none (lot 7).
      session: {
        create: {
          before: (session) => {
            if (suspended(session.userId)) {
              return Promise.reject(new APIError('FORBIDDEN', { message: 'This account is suspended. Write to the operator of this server.' }));
            }
            return Promise.resolve();
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 15 * 60,
        async sendMagicLink({ email, url }, ctx) {
          await sendTo(email, actionMail(email, 'Your paperclip sign-in link',
            ['Use this link to sign in to paperclip. It works once, for 15 minutes.'], { label: 'Sign in', url }), ctx?.headers ?? ctx?.request?.headers);
        },
      }),
      ...mcpPlugins,
    ],
  };
}

export function createAuth(options: BetterAuthOptions) {
  return betterAuth(options);
}

export type Auth = ReturnType<typeof createAuth>;

/** The injection token of the Better Auth instance. */
export const AUTH = Symbol('AUTH');
