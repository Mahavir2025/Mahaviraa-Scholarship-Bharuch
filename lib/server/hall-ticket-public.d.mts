export function createPublicHallTicketPortal(options?: {
  env?: Record<string, string | undefined>;
  transport?: typeof fetch;
  now?: () => number;
}): {
  servesHost(host: string | null): boolean;
  challenge(request: Request, render: (answer: string) => Response | Promise<Response>): Promise<Response>;
  handle(request: Request, pdfRef?: string): Promise<Response>;
} | null;
