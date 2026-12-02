import { ApiProperty } from '@nestjs/swagger';

export class StorageUseDto {
  @ApiProperty({ description: 'Capsule images, in bytes.' }) images!: number;
  @ApiProperty({ description: 'Documents of the source library, in bytes.' }) documents!: number;
  @ApiProperty({ description: 'Boards and their history, in bytes.' }) boards!: number;
  @ApiProperty({ description: 'Published pieces and their files, in bytes.' }) publications!: number;
  @ApiProperty() total!: number;
}
