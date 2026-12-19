import { createResultsService } from "../../lib/server/results-live.mjs";

try {
  // Operator-only command: signed header validation, never student/result data.
  const health = await createResultsService().health();
  console.log(JSON.stringify(health));
} catch {
  console.error(
    "Results header check failed. Verify private configuration, the approved mapping and the separate Results deployment.",
  );
  process.exitCode = 1;
}
