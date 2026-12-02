import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import type { Role } from '@paperclip/core/model';
import { ApiError } from '../common/api-error';
import { nowIso, secretToken, serverId, sha256 } from '../common/ids';
import type { SessionUser } from '../common/session/session-user';
import { CONFIG, type Config } from '../config/config';
import { actionMail } from '../mail/action-mail';
import { MailService } from '../mail/mail.service';
import { ProjectEntity } from '../projects/entities/project.entity';
import { ProjectsService } from '../projects/projects.service';
import { ProjectInviteEntity } from './entities/project-invite.entity';
import { ShareLinkEntity } from './entities/share-link.entity';
import { InviteRateLimiter } from './invite-rate-limiter';
import type { InviteStatus, SharedRole, Sharing } from './sharing.types';

export type { InviteStatus, SharedRole, Sharing } from './sharing.types';

const INVITE_DAYS = 14;

/** Members, invitations by email and the share link of a project. */
@Injectable()
export class SharingService {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
    private readonly mail: MailService,
    private readonly limiter: InviteRateLimiter,
  ) {}

  /** What the owner's share dialog shows. */
  async sharing(projectId: string): Promise<Sharing> {
    const members = await this.dataSource.query<
      { user_id: string; role: Role; via_link_id: string | null; created_at: string; name: string; email: string; image: string | null }[]
    >(
      `select m.user_id, m.role, m.via_link_id, m.created_at, u.name, u.email, u.image
       from project_member m join "user" u on u.id = m.user_id where m.project_id = ?
       order by case m.role when 'owner' then 0 else 1 end, m.created_at`,
      [projectId],
    );
    const invites = await this.dataSource.manager
      .createQueryBuilder(ProjectInviteEntity, 'i')
      .where('i.project_id = :projectId and i.accepted_at is null and i.revoked_at is null and i.expires_at > :now', { projectId, now: nowIso() })
      .orderBy('i.created_at')
      .getMany();
    const link = await this.linkOf(projectId);
    return {
      members: members.map((m) => ({
        userId: m.user_id, role: m.role, viaLink: Boolean(m.via_link_id), name: m.name, email: m.email, image: m.image, since: m.created_at,
      })),
      invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, createdAt: i.createdAt, expiresAt: i.expiresAt })),
      link: link ? { role: link.role, token: link.token, createdAt: link.createdAt } : null,
    };
  }

  linkOf(projectId: string, m: EntityManager = this.dataSource.manager): Promise<ShareLinkEntity | null> {
    return m.findOneBy(ShareLinkEntity, { projectId, revokedAt: IsNull() });
  }

  /**
   * Creates (or replaces) the invitation and emails it. Without real email delivery the
   * owner gets the link back, to pass on themselves.
   */
  async invite(project: ProjectEntity, email: string, role: SharedRole, from: SessionUser): Promise<string | null> {
    if (!this.limiter.allow(from.id)) throw new ApiError('RATE_LIMITED', 'Too many invitations sent in the last hour. Try again later.');
    const raw = secretToken();
    const at = new Date();
    const expires = new Date(at.getTime() + INVITE_DAYS * 86400_000);
    await this.dataSource.transaction(async (m) => {
      // One live invite per email and project: a new one replaces the old.
      await m
        .createQueryBuilder()
        .update(ProjectInviteEntity)
        .set({ revokedAt: at.toISOString() })
        .where('project_id = :pid and lower(email) = lower(:email) and accepted_at is null and revoked_at is null', { pid: project.id, email })
        .execute();
      await m.insert(ProjectInviteEntity, {
        id: serverId('inv'), projectId: project.id, email, role, tokenHash: sha256(raw), invitedBy: from.id,
        createdAt: at.toISOString(), expiresAt: expires.toISOString(), acceptedAt: null, acceptedBy: null, revokedAt: null,
      });
    });
    const url = `${this.config.appUrl}/invite/${raw}`;
    const name = from.name || from.email;
    await this.mail.send(actionMail(email, `${name} shared “${project.title}” with you`, [
      `${name} (${from.email}) invited you to ${role === 'editor' ? 'edit' : 'view'} “${project.title}” on paperclip.`,
      `The invitation is valid for ${INVITE_DAYS} days.`,
    ], { label: 'Open the project', url }));
    return this.mail.delivery === 'console' ? url : null;
  }

  inviteByToken(raw: string): Promise<ProjectInviteEntity | null> {
    return this.dataSource.manager.findOneBy(ProjectInviteEntity, { tokenHash: sha256(raw) });
  }

  /** An invitation by its token, its project, and where it stands. */
  async inviteStatus(raw: string): Promise<{ invite: ProjectInviteEntity; project: ProjectEntity; status: InviteStatus }> {
    const invite = await this.inviteByToken(raw);
    const project = invite ? await this.projects.findLive(invite.projectId) : null;
    if (!invite || !project) throw new ApiError('NOT_FOUND', 'This invitation does not exist or the project was deleted.');
    const status: InviteStatus = invite.acceptedAt
      ? 'accepted'
      : invite.revokedAt
        ? 'revoked'
        : invite.expiresAt < nowIso()
          ? 'expired'
          : 'pending';
    return { invite, project, status };
  }
}

/** The roles an owner can give: never "owner". */
export function sharedRole(v: unknown): SharedRole {
  if (v === 'editor' || v === 'viewer') return v;
  throw new ApiError('INVALID_REQUEST', 'The role must be "editor" or "viewer".');
}
