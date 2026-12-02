/** Who can open a project, or as what, changed: members, invitations accepted, the share link. */
export class ProjectAccessChangedEvent {
  constructor(readonly projectId: string) {}
}
