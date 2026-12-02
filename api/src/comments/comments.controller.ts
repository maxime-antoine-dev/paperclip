import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import type { CommentList } from './comments.types';
import { AddCommentCommand } from './commands/add-comment/add-comment.command';
import { DeleteCommentCommand } from './commands/delete-comment/delete-comment.command';
import { EditCommentCommand } from './commands/edit-comment/edit-comment.command';
import { ResolveCommentCommand } from './commands/resolve-comment/resolve-comment.command';
import { AddCommentDto, CommentListDto, EditCommentDto, ResolveCommentDto } from './dto/comment.dto';
import { ListCommentsQuery } from './queries/list-comments/list-comments.query';

/** Comments on capsules (lot 5). Every route answers the project's whole list. */
@ApiTags('Comments')
@Controller('projects/:id/comments')
export class CommentsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Every comment of the project, oldest first (viewer)' })
  @ApiOkResponse({ type: CommentListDto })
  @Get()
  list(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<CommentList> {
    return this.queries.execute(new ListCommentsQuery(id, viewer));
  }

  @ApiOperation({ summary: 'Comment on a capsule (editor)' })
  @ApiCreatedResponse({ type: CommentListDto })
  @Post()
  add(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: AddCommentDto): Promise<CommentList> {
    return this.commands.execute(new AddCommentCommand(id, viewer, dto.capsuleId, dto.body));
  }

  @ApiOperation({ summary: 'Change the text of your own comment' })
  @ApiOkResponse({ type: CommentListDto })
  @Patch(':cid')
  edit(@Param('id') id: string, @Param('cid') cid: string, @Viewer() viewer: ViewerType, @Body() dto: EditCommentDto): Promise<CommentList> {
    return this.commands.execute(new EditCommentCommand(id, viewer, cid, dto.body));
  }

  @ApiOperation({ summary: 'Mark a comment resolved, or open again (editor)' })
  @ApiOkResponse({ type: CommentListDto })
  @Put(':cid/resolved')
  resolve(@Param('id') id: string, @Param('cid') cid: string, @Viewer() viewer: ViewerType, @Body() dto: ResolveCommentDto): Promise<CommentList> {
    return this.commands.execute(new ResolveCommentCommand(id, viewer, cid, dto.resolved));
  }

  @ApiOperation({ summary: 'Delete a comment: its author, or the owner' })
  @ApiOkResponse({ type: CommentListDto })
  @Delete(':cid')
  remove(@Param('id') id: string, @Param('cid') cid: string, @Viewer() viewer: ViewerType): Promise<CommentList> {
    return this.commands.execute(new DeleteCommentCommand(id, viewer, cid));
  }
}
