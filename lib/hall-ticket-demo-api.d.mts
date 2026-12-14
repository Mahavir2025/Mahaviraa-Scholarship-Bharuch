export function createDemoHallTicketHandler(options?: {
  env?: Record<string, string | undefined>;
  now?: () => number;
}): (request: Request) => Promise<Response>;
