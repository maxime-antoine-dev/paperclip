import { ApiError } from '../common/api-error';
import type { SessionUser } from '../common/session/session-user';
import type { SourceEntity } from './entities/source.entity';

/** A source of the person's own library, or 404: other people's sources are invisible here. */
export function ownSource(row: SourceEntity | null, user: SessionUser): SourceEntity {
  if (!row || row.ownerId !== user.id) throw new ApiError('NOT_FOUND', 'This source is not in your library.');
  return row;
}
