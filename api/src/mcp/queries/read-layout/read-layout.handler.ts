import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { FONTS } from '@paperclip/core/fonts';
import { layoutOf, TEXT_KINDS } from '@paperclip/core/layout';
import type { Board } from '@paperclip/core/model';
import { writingOf } from '@paperclip/core/writing';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ReadLayoutQuery } from './read-layout.query';

/** The layout as it applies (the preset's sheet with the project's changes), the text types and the fonts. */
@QueryHandler(ReadLayoutQuery)
export class ReadLayoutHandler implements IQueryHandler<ReadLayoutQuery, string> {
  constructor(private readonly access: ProjectAccessService) {}

  async execute({ user, projectId }: ReadLayoutQuery): Promise<string> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'viewer');
    const writing = writingOf(JSON.parse(project.state) as Board);
    return JSON.stringify({
      preset: writing.preset,
      layout: layoutOf(writing),
      textTypes: TEXT_KINDS.map((k) => ({ id: k.id, label: k.label, help: k.help })),
      fonts: FONTS.map((f) => ({ id: f.id, family: f.family, kind: f.kind })),
    }, null, 1);
  }
}
