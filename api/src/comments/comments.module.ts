import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { AddCommentHandler } from './commands/add-comment/add-comment.handler';
import { DeleteCommentHandler } from './commands/delete-comment/delete-comment.handler';
import { EditCommentHandler } from './commands/edit-comment/edit-comment.handler';
import { ResolveCommentHandler } from './commands/resolve-comment/resolve-comment.handler';
import { ListCommentsHandler } from './queries/list-comments/list-comments.handler';

@Module({
  imports: [ProjectsModule],
  controllers: [CommentsController],
  providers: [CommentsService, AddCommentHandler, EditCommentHandler, ResolveCommentHandler, DeleteCommentHandler, ListCommentsHandler],
})
export class CommentsModule {}
