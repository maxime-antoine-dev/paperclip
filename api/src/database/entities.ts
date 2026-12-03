// Every TypeORM entity and migration, listed by hand: a glob would make TypeORM load .ts
// files itself, which works neither in the build nor in the tests.

import { TermsAcceptanceEntity } from '../accounts/entities/terms-acceptance.entity';
import { AiConnectionEntity } from '../ai/entities/ai-connection.entity';
import { AiMessageEntity } from '../ai/entities/ai-message.entity';
import { AiProposalEntity } from '../ai/entities/ai-proposal.entity';
import { UserEntity } from '../auth/entities/user.entity';
import { OpLogEntryEntity } from '../board/entities/op-log-entry.entity';
import { CommentEntity } from '../comments/entities/comment.entity';
import { AppRunEntity } from '../mcp/entities/app-run.entity';
import { FriendRequestEntity } from '../friends/entities/friend-request.entity';
import { FriendshipEntity } from '../friends/entities/friendship.entity';
import { AbuseReportEntity } from '../moderation/entities/abuse-report.entity';
import { AccountSuspensionEntity } from '../moderation/entities/account-suspension.entity';
import { ProjectMemberEntity } from '../projects/entities/project-member.entity';
import { ProjectEntity } from '../projects/entities/project.entity';
import { PublicationEntity } from '../publishing/entities/publication.entity';
import { ProjectInviteEntity } from '../sharing/entities/project-invite.entity';
import { ShareLinkEntity } from '../sharing/entities/share-link.entity';
import { ProjectSourceEntity } from '../sources/entities/project-source.entity';
import { SourceEntity } from '../sources/entities/source.entity';
import { SourceTextEntity } from '../sources/entities/source-text.entity';
import { UploadEntity } from '../uploads/entities/upload.entity';
import { WritingPromptEntity } from '../writing/entities/writing-prompt.entity';
import { Baseline1796169600000 } from '../migrations/1796169600000-Baseline';
import { AiChat1796256000000 } from '../migrations/1796256000000-AiChat';
import { WritingPrompts1796342400000 } from '../migrations/1796342400000-WritingPrompts';
import { Publications1796428800000 } from '../migrations/1796428800000-Publications';
import { Together1796515200000 } from '../migrations/1796515200000-Together';
import { PublicServer1796601600000 } from '../migrations/1796601600000-PublicServer';
import { AppRuns1796688000000 } from '../migrations/1796688000000-AppRuns';
import { AppComments1796774400000 } from '../migrations/1796774400000-AppComments';
import { SourceText1796860800000 } from '../migrations/1796860800000-SourceText';

export const ENTITIES = [
  UserEntity, ProjectEntity, ProjectMemberEntity, ShareLinkEntity, ProjectInviteEntity, OpLogEntryEntity,
  UploadEntity, SourceEntity, ProjectSourceEntity, AiConnectionEntity, AiMessageEntity, AiProposalEntity,
  WritingPromptEntity, PublicationEntity, FriendRequestEntity, FriendshipEntity, CommentEntity,
  AbuseReportEntity, AccountSuspensionEntity, TermsAcceptanceEntity, AppRunEntity, SourceTextEntity,
];

export const MIGRATIONS = [Baseline1796169600000, AiChat1796256000000, WritingPrompts1796342400000, Publications1796428800000, Together1796515200000,
  PublicServer1796601600000, AppRuns1796688000000, AppComments1796774400000, SourceText1796860800000];
