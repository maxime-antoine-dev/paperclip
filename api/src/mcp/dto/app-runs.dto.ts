import { ApiProperty } from '@nestjs/swagger';

export class UndoAppRunsDto {
  @ApiProperty({ type: [String], description: 'The runs to undo (an activity line\'s `undo`), at most 50.' }) runs!: string[];
}

export class UndoAppRunsResultDto {
  @ApiProperty({ description: 'Changes made to undo them.' }) undone!: number;
  @ApiProperty({ description: 'Changes of the apps kept: someone changed the same thing since, or it is gone.' }) kept!: number;
}
