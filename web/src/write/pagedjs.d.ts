// The part of Paged.js (lot 28) the paged preview uses; the package ships no types.
declare module 'pagedjs' {
  export class Polisher {
    constructor(setup?: boolean);
    setup(): CSSStyleSheet;
    insert(text: string): { remove(): void };
    destroy(): void;
  }
  export class Previewer {
    constructor(options?: Record<string, unknown>);
    polisher: Polisher;
    preview(content: DocumentFragment | Element | undefined, stylesheets: (string | Record<string, string>)[], renderTo: Element): Promise<{ total: number; performance: number }>;
  }
}
