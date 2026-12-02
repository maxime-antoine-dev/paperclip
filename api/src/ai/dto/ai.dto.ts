import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AI_PROVIDERS } from '@paperclip/core/ai';
import { SOURCE_KINDS } from '@paperclip/core/sources';

const PROVIDERS = AI_PROVIDERS.map((p) => p.id);

export class ActorDto {
  @ApiProperty({ enum: ['user', 'ai'] }) kind!: 'user' | 'ai';
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class AiConnectionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: PROVIDERS }) provider!: string;
  @ApiProperty({ description: 'The provider, in words.' }) label!: string;
  @ApiProperty() model!: string;
  @ApiProperty({ description: 'The last four characters of the key; empty for Ollama. The key itself is never sent.' }) keyHint!: string;
  @ApiProperty() isDefault!: boolean;
  @ApiProperty({ description: 'False when its key can no longer be read here, or Ollama is no longer offered.' }) usable!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) lastUsedAt!: string | null;
}

export class AiSettingsDto {
  @ApiProperty({ type: [AiConnectionDto] }) connections!: AiConnectionDto[];
  @ApiProperty({ description: 'True when this server offers its Ollama (OLLAMA_URL).' }) ollama!: boolean;
}

export class AddConnectionDto {
  @ApiProperty({ enum: PROVIDERS }) provider!: string;
  @ApiPropertyOptional({ description: 'The API key. Not for Ollama.' }) key?: string;
  @ApiPropertyOptional({ description: 'The model to use; else one is suggested.' }) model?: string;
}

export class AddedConnectionDto {
  @ApiProperty({ type: AiConnectionDto }) connection!: AiConnectionDto;
  @ApiProperty({ type: [String], description: 'The chat models the key can use.' }) models!: string[];
}

export class UpdateConnectionDto {
  @ApiPropertyOptional() model?: string;
  @ApiPropertyOptional({ description: 'true makes it the default.' }) isDefault?: boolean;
  @ApiPropertyOptional({ description: 'A new key, checked before it replaces the old one.' }) key?: string;
}

export class ConnectionResultDto {
  @ApiProperty({ type: AiConnectionDto }) connection!: AiConnectionDto;
}

export class ModelsDto {
  @ApiProperty({ type: [String] }) models!: string[];
}

export class FormatSourceDto {
  @ApiPropertyOptional({ description: 'A pasted reference, or a link.' }) text?: string;
  @ApiPropertyOptional({ description: 'A source of your library to fix and complete.' }) sourceId?: string;
  @ApiPropertyOptional({ description: 'The connection to use; else your default.' }) connectionId?: string;
}

export class FormattedFieldsDto {
  @ApiProperty({ enum: SOURCE_KINDS.map((k) => k.id) }) kind!: string;
  @ApiProperty() kindUnsure!: boolean;
  @ApiProperty() title!: string;
  @ApiProperty({ type: [String] }) authors!: string[];
  @ApiProperty({ type: Number, nullable: true }) year!: number | null;
  @ApiProperty() publishedIn!: string;
  @ApiProperty() publisher!: string;
  @ApiProperty() doi!: string;
  @ApiProperty() isbn!: string;
  @ApiProperty() url!: string;
  @ApiProperty() accessed!: string;
  @ApiProperty() pages!: string;
  @ApiProperty({ type: [String] }) tags!: string[];
  @ApiProperty() note!: string;
  @ApiProperty() check!: string;
  @ApiProperty({ enum: ['friends', 'private'] }) visibility!: string;
}

export class FormattedSourceDto {
  @ApiProperty({ type: FormattedFieldsDto, description: 'The fields the AI proposes. Nothing is saved.' }) fields!: FormattedFieldsDto;
  @ApiProperty({ type: [String], description: 'What the reader of the answer noticed (an unknown kind, a year that is not one...).' }) notes!: string[];
  @ApiProperty() model!: string;
}

export class ChartAiDto {
  @ApiProperty({ enum: ['suggest', 'change'], description: '"suggest": charts that suit the data. "change": change `chart` as `ask` says.' }) mode!: string;
  @ApiProperty({ type: 'object', additionalProperties: true, description: 'core summarizeTable of the data as read, before any step: the columns, their ranges and a few rows. Never the file.' })
  summary!: Record<string, unknown>;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true, description: 'The chart to change (core Chart). For "change".' }) chart?: Record<string, unknown>;
  @ApiPropertyOptional({ description: 'What to change, in words. For "change".' }) ask?: string;
  @ApiPropertyOptional({ description: 'The connection to use; else your default.' }) connectionId?: string;
}

export class ChartIdeaDto {
  @ApiProperty({ type: 'object', additionalProperties: true, description: 'A chart (core Chart), checked like any other. Nothing is saved.' }) chart!: Record<string, unknown>;
  @ApiProperty({ description: 'Why this chart, or what changed, in one sentence.' }) reason!: string;
}

export class ChartAiResultDto {
  @ApiProperty({ type: [ChartIdeaDto], description: 'One to three charts; one when changing.' }) charts!: ChartIdeaDto[];
  @ApiProperty() model!: string;
}

export class ChatMessageDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['user', 'assistant'] }) role!: 'user' | 'assistant';
  @ApiProperty() text!: string;
  @ApiProperty({ type: ActorDto, nullable: true }) actor!: ActorDto | null;
  @ApiProperty({ type: String, nullable: true, description: 'Why an answer stopped early: refused, limit, steps, stopped, running, or "error: ...".' }) stop!: string | null;
  @ApiProperty() createdAt!: string;
}

export class ProposalDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) messageId!: string | null;
  @ApiProperty() summary!: string;
  @ApiProperty({ type: [String], description: 'Each change in plain words.' }) lines!: string[];
  @ApiProperty({ enum: ['pending', 'accepted', 'rejected'] }) status!: 'pending' | 'accepted' | 'rejected';
  @ApiProperty({ type: [String], description: 'Changes that could not be applied when accepted.' }) problems!: string[];
  @ApiProperty({ type: ActorDto }) actor!: ActorDto;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) decidedAt!: string | null;
}

export class ChatDto {
  @ApiProperty({ type: [ChatMessageDto] }) messages!: ChatMessageDto[];
  @ApiProperty({ type: [ProposalDto] }) proposals!: ProposalDto[];
}

export class SendChatDto {
  @ApiProperty() text!: string;
  @ApiPropertyOptional({ description: 'The connection to use; else your default.' }) connectionId?: string;
}

export class DecideProposalDto {
  @ApiProperty() accept!: boolean;
}

export class ProposalResultDto {
  @ApiProperty({ type: ProposalDto }) proposal!: ProposalDto;
}

export class WriteTargetDto {
  @ApiPropertyOptional({ description: 'A capsule id: run on that block.' }) block?: string;
  @ApiPropertyOptional({ description: 'A topic id: run on that section.' }) topic?: string;
}

export class WriteAiDto {
  @ApiProperty({ description: 'A built-in prompt id (draft, introduction, conclusion, shorter, tone, check-sources) or the id of a custom prompt.' })
  prompt!: string;
  @ApiProperty({ type: WriteTargetDto }) target!: WriteTargetDto;
  @ApiPropertyOptional({ maxLength: 1000, description: 'Something the writer adds to the prompt this once.' }) ask?: string;
  @ApiPropertyOptional({ description: 'Which of your AI connections to use; your default one otherwise.' }) connectionId?: string;
}

export class WriteSuggestionDto {
  @ApiProperty() capsuleId!: string;
  @ApiPropertyOptional({ description: 'A text for the block, in Markdown (prompts that answer text).' }) text?: string;
  @ApiPropertyOptional({ description: 'A "to check" note (prompts that answer notes).' }) check?: string;
}

export class WriteAiResultDto {
  @ApiProperty({ enum: ['text', 'check'] }) answers!: 'text' | 'check';
  @ApiProperty({ type: [WriteSuggestionDto], description: 'In board order. Nothing is saved: each is accepted, edited or rejected in the editor.' })
  suggestions!: WriteSuggestionDto[];
  @ApiProperty({ description: 'A sentence from the AI about its answer, or empty.' }) note!: string;
  @ApiProperty() model!: string;
}
