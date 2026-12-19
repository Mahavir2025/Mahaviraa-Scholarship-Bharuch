export function resultsStatus(env?: NodeJS.ProcessEnv, host?: string): Response;
export function createResultsPortal(options?: { env?: NodeJS.ProcessEnv; transport?: typeof fetch; now?: () => number }): {
  handle(request: Request): Promise<Response>;
  challenge(request: Request, render: (answer: string) => Response | Promise<Response>): Promise<Response>;
};
