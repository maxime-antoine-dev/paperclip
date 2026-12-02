import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FriendDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty() since!: string;
}

export class PersonDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class PersonWithEmailDto extends PersonDto {
  @ApiProperty() email!: string;
}

export class IncomingRequestDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: PersonWithEmailDto }) from!: PersonWithEmailDto;
  @ApiProperty() createdAt!: string;
}

export class OutgoingRequestDto {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'The address you typed, or the name of the person you asked from a project.' }) to!: string;
  @ApiProperty() createdAt!: string;
}

export class FriendsDto {
  @ApiProperty({ type: [FriendDto] }) friends!: FriendDto[];
  @ApiProperty({ type: [IncomingRequestDto] }) incoming!: IncomingRequestDto[];
  @ApiProperty({ type: [OutgoingRequestDto] }) outgoing!: OutgoingRequestDto[];
  @ApiProperty({ type: [PersonDto], description: 'People you share a project with, not friends, with no request either way.' })
  suggestions!: PersonDto[];
}

export class FriendRequestDto {
  @ApiPropertyOptional({ description: 'Their address. The answer is the same whether it has an account or not.' }) email?: string;
  @ApiPropertyOptional({ description: 'Or someone you share a project with (from `suggestions`).' }) userId?: string;
}
