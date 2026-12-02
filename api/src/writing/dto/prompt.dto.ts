import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const SCOPES = ['block', 'topic', 'piece'];
const ANSWERS = ['text', 'check', 'chat'];

/** A custom prompt as its owner writes it. Checked by core (cleanPrompt). */
export class SavePromptDto {
  @ApiProperty({ maxLength: 80 }) name!: string;
  @ApiProperty({ maxLength: 8000, description: 'What to ask the AI. Variables in double braces are filled: {{topic}}, {{capsules}}, {{sources}}, {{text}}, {{outline}}, {{style}}, {{length}}.' })
  body!: string;
  @ApiProperty({ type: [String], enum: SCOPES, description: 'Where it is offered: on a block, a section, the whole piece.' }) scope!: string[];
  @ApiProperty({ enum: ANSWERS, description: 'Block texts, "to check" notes, or a message to the project chat.' }) answers!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Share it with this project (you must be able to edit it), or null to keep it private.' })
  projectId?: string | null;
}

export class PromptOwnerDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class PromptDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ type: [String], enum: SCOPES }) scope!: ('block' | 'topic' | 'piece')[];
  @ApiProperty({ enum: ANSWERS }) answers!: 'text' | 'check' | 'chat';
  @ApiProperty({ type: String, nullable: true, description: 'The project it is shared with, or null.' }) projectId!: string | null;
  @ApiProperty({ type: String, nullable: true }) projectTitle!: string | null;
  @ApiProperty({ type: PromptOwnerDto }) owner!: PromptOwnerDto;
  @ApiProperty({ description: 'Yours, so you can change it.' }) mine!: boolean;
  @ApiProperty() updatedAt!: string;
}

export class PromptListDto {
  @ApiProperty({ type: [PromptDto] }) prompts!: PromptDto[];
}

export class PromptResultDto {
  @ApiProperty({ type: PromptDto }) prompt!: PromptDto;
}
