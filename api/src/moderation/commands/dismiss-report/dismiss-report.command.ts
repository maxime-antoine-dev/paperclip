/** The operator closes a report and leaves the page up (lot 7). */
export class DismissReportCommand {
  constructor(
    readonly reportId: string,
    readonly adminId: string,
  ) {}
}
