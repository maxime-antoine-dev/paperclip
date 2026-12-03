/** An AI app read or changed a project (lot 30): its board shows the app for a while. */
export class AppAtWorkEvent {
  constructor(
    readonly projectId: string,
    readonly appId: string,
    readonly appName: string,
  ) {}
}
