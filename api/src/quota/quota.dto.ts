import { ApiProperty } from '@nestjs/swagger';

export class StorageUseDto {
  @ApiProperty({ description: 'Capsule images, in bytes.' }) images!: number;
  @ApiProperty({ description: 'The source library: its documents and its entries, in bytes.' }) documents!: number;
  @ApiProperty({ description: 'Boards, their history, comments and AI chats, in bytes.' }) boards!: number;
  @ApiProperty({ description: 'Published pieces and their files, in bytes.' }) publications!: number;
  @ApiProperty() total!: number;
  @ApiProperty({ description: 'The part of the total held by deleted projects, until they are purged (lot 12).' }) deleted!: number;
  @ApiProperty({ description: 'How many deleted projects wait for the purge.' }) deletedProjects!: number;
}
