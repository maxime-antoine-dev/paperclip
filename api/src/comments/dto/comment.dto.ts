import { ApiProperty } from '@nestjs/swagger';
import { PersonDto } from '../../friends/dto/friends.dto';

export class CommentDto {
  @ApiProperty() id!: string;
  @ApiProperty() capsuleId!: string;
  @ApiProperty({ type: PersonDto }) author!: PersonDto;
  @ApiProperty() body!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) editedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) resolvedAt!: string | null;
  @ApiProperty({ type: PersonDto, nullable: true }) resolvedBy!: PersonDto | null;
  @ApiProperty({ type: String, nullable: true, description: 'The AI app that wrote it for its author (lot 31).' }) via!: string | null;
}

export class CommentListDto {
  @ApiProperty({ type: [CommentDto], description: 'Oldest first.' }) comments!: CommentDto[];
}

export class AddCommentDto {
  @ApiProperty() capsuleId!: string;
  @ApiProperty({ description: 'At most 4000 characters, Markdown like the capsules.' }) body!: string;
}

export class EditCommentDto {
  @ApiProperty() body!: string;
}

export class ResolveCommentDto {
  @ApiProperty() resolved!: boolean;
}
