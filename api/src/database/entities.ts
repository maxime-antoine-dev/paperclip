// Every TypeORM entity and migration, listed by hand: a glob would make TypeORM load .ts
// files itself, which works neither in the build nor in the tests.

import { UserEntity } from '../auth/entities/user.entity';
import { OpLogEntryEntity } from '../board/entities/op-log-entry.entity';
import { ProjectMemberEntity } from '../projects/entities/project-member.entity';
import { ProjectEntity } from '../projects/entities/project.entity';
import { ProjectInviteEntity } from '../sharing/entities/project-invite.entity';
import { ShareLinkEntity } from '../sharing/entities/share-link.entity';
import { ProjectSourceEntity } from '../sources/entities/project-source.entity';
import { SourceEntity } from '../sources/entities/source.entity';
import { UploadEntity } from '../uploads/entities/upload.entity';
import { Baseline1796169600000 } from '../migrations/1796169600000-Baseline';

export const ENTITIES = [
  UserEntity, ProjectEntity, ProjectMemberEntity, ShareLinkEntity, ProjectInviteEntity, OpLogEntryEntity,
  UploadEntity, SourceEntity, ProjectSourceEntity,
];

export const MIGRATIONS = [Baseline1796169600000];
