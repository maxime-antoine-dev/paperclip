import type { SessionUser } from '../../../common/session/session-user';
import type { FileRef } from '../../file-ref';

/**
 * A table into the person's library (lot 25): a source of kind statistics holding a CSV, TSV
 * or JSON file, from a link an AI app gives or from the table's text in the call.
 */
export class AddDatasetCommand {
  constructor(
    readonly user: SessionUser,
    readonly fields: Record<string, unknown>,
    readonly input: { file: FileRef } | { text: string },
  ) {}
}
