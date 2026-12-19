export function resultsRuntime(request: Request, env?: NodeJS.ProcessEnv, dependencies?: { transport?: typeof fetch }): Promise<{
  portal: {
    handle(request: Request): Promise<Response>;
    challenge(request: Request, render: (answer: string) => Response | Promise<Response>): Promise<Response>;
  };
  status: Response;
  availability: { status: 'closed' | 'unavailable'; remoteClosed?: boolean } | { status: 'published'; publication: 'provisional' | 'final' };
  demo: boolean;
  localPreview?: boolean;
}>;
