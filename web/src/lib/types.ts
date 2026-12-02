// Shapes the API returns. Replaced by the types generated from api/openapi.json (lot 10, step 5).
import type { Role, Summary } from '@paperclip/core/model';

export type ProjectListItem = {
  id: string;
  title: string;
  role: Role;
  summary: Summary;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; name: string; email: string };
};

export type Sharing = {
  members: { userId: string; role: Role; viaLink: boolean; name: string; email: string; image: string | null; since: string }[];
  invites: { id: string; email: string; role: 'editor' | 'viewer'; createdAt: string; expiresAt: string }[];
  link: { role: 'editor' | 'viewer'; token: string; createdAt: string } | null;
  inviteLink?: string | null;
};
