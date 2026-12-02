/** GET /api/ai/connections/:id/models, or the models of Ollama on this server (`connectionId` null). */
export class ListModelsQuery {
  constructor(
    readonly userId: string,
    readonly connectionId: string | null,
  ) {}
}
