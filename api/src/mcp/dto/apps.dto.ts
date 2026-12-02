import { ApiProperty } from '@nestjs/swagger';

export class ConnectedAppDto {
  @ApiProperty({ description: 'The OAuth client id the app registered with.' }) clientId!: string;
  @ApiProperty({ description: 'The name the app gave itself when it registered.' }) name!: string;
  @ApiProperty({ type: String, nullable: true, description: "The app's own address, if it gave one." }) uri!: string | null;
  @ApiProperty() connectedAt!: string;
  @ApiProperty({ type: String, nullable: true, description: 'When it last got a token.' }) lastUsedAt!: string | null;
}

export class ConnectedAppsDto {
  @ApiProperty({ type: String, nullable: true, description: 'The address to give an AI app, or null when MCP is off on this server.' }) mcpUrl!: string | null;
  @ApiProperty({ type: [ConnectedAppDto] }) apps!: ConnectedAppDto[];
}
