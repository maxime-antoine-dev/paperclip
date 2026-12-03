import { ApiProperty } from '@nestjs/swagger';

export class ActivityWhoDto {
  @ApiProperty({ type: String, nullable: true }) id!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty({ description: 'An AI assistant made the change, on someone’s request.' }) ai!: boolean;
}

export class ActivityCapsuleDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class ActivityItemDto {
  @ApiProperty({ enum: ['board', 'comment', 'joined', 'published'] }) kind!: string;
  @ApiProperty() at!: string;
  @ApiProperty({ description: 'The first change of a group of board changes; `at` otherwise.' }) since!: string;
  @ApiProperty({ type: ActivityWhoDto }) who!: ActivityWhoDto;
  @ApiProperty({ description: 'What they did, as a sentence to show after their name.' }) text!: string;
  @ApiProperty({ type: [ActivityCapsuleDto], description: 'At most three.' }) capsules!: ActivityCapsuleDto[];
  @ApiProperty({ description: 'How many more capsules it concerns.' }) more!: number;
  @ApiProperty({ type: [String], description: 'On an AI app\'s line, its changes that can still be undone (lot 30); empty otherwise.' }) undo!: string[];
}

export class ActivityDto {
  @ApiProperty({ type: [ActivityItemDto], description: 'Newest first, at most 150.' }) items!: ActivityItemDto[];
}
