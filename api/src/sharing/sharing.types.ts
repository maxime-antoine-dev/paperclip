import type { Role } from '@paperclip/core/model';

export type SharedRole = 'editor' | 'viewer';

export type Sharing = {
  members: { userId: string; role: Role; viaLink: boolean; name: string; email: string; image: string | null; since: string }[];
  invites: { id: string; email: string; role: SharedRole; createdAt: string; expiresAt: string }[];
  link: { role: SharedRole; token: string; createdAt: string } | null;
};

export type InviteStatus = 'pending' | 'accepted' | 'revoked' | 'expired';
