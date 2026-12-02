import { Body, Controller, Delete, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { OK, OkDto } from '../common/dto/ok.dto';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import type { ChatEvent, ProposalView } from './chat-views';
import { ClearChatCommand } from './commands/clear-chat/clear-chat.command';
import { DecideProposalCommand } from './commands/decide-proposal/decide-proposal.command';
import { SendChatMessageCommand } from './commands/send-chat-message/send-chat-message.command';
import { ChatDto, DecideProposalDto, ProposalResultDto, SendChatDto } from './dto/ai.dto';
import { GetChatQuery } from './queries/get-chat/get-chat.query';
import type { ChatView } from './queries/get-chat/get-chat.handler';

/** The chat with your AI about a project (lot 3): members only, one chat per person. */
@ApiTags('AI')
@Controller('projects/:id/chat')
export class ChatController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Your chat in this project, and the proposals made in it' })
  @ApiOkResponse({ type: ChatDto })
  @Get()
  get(@CurrentUser() user: SessionUser, @Param('id') id: string): Promise<ChatView> {
    return this.queries.execute(new GetChatQuery(user, id));
  }

  @ApiOperation({
    summary: 'Ask a question. The answer streams as Server-Sent Events: start, text, tool, proposal, then done (or error). Errors before the stream starts are ordinary JSON errors',
  })
  @ApiBody({ type: SendChatDto })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({ description: 'A stream of events, ending with `done`.' })
  @Post()
  async send(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() body: Record<string, unknown>, @Res() res: Response): Promise<void> {
    const abort = new AbortController();
    // The person closed the panel or the page: stop the AI too, so it bills nothing more.
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    const events = await this.commands.execute<SendChatMessageCommand, AsyncIterable<ChatEvent>>(new SendChatMessageCommand(user, id, body, abort.signal));
    res.status(200).set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    for await (const e of events) {
      if (res.writableEnded) break;
      res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    }
    res.end();
  }

  @ApiOperation({ summary: 'Start your chat in this project over. Accepted changes stay' })
  @ApiOkResponse({ type: OkDto })
  @Delete()
  async clear(@CurrentUser() user: SessionUser, @Param('id') id: string): Promise<OkDto> {
    await this.commands.execute(new ClearChatCommand(user, id));
    return OK;
  }

  @ApiOperation({ summary: 'Accept or reject a proposal. Accepted changes are credited to the AI that proposed them' })
  @ApiBody({ type: DecideProposalDto })
  @ApiOkResponse({ type: ProposalResultDto })
  @Post('proposals/:pid')
  @HttpCode(200)
  decide(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('pid') pid: string, @Body() body: Record<string, unknown>): Promise<{ proposal: ProposalView }> {
    return this.commands.execute(new DecideProposalCommand(user, id, pid, body.accept));
  }
}
