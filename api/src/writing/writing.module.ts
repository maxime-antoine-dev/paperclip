import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { DeletePromptHandler } from './commands/delete-prompt/delete-prompt.handler';
import { SavePromptHandler } from './commands/save-prompt/save-prompt.handler';
import { ListPromptsHandler } from './queries/list-prompts/list-prompts.handler';
import { WritingController } from './writing.controller';
import { WritingPromptsService } from './writing-prompts.service';

@Module({
  imports: [ProjectsModule],
  controllers: [WritingController],
  providers: [WritingPromptsService, SavePromptHandler, DeletePromptHandler, ListPromptsHandler],
  exports: [WritingPromptsService],
})
export class WritingModule {}
