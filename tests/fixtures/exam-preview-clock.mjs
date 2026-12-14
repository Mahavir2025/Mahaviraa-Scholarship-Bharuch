// Loaded only by the loopback preview process. Fresh requests read the app's standard clock.
const anchor = Number(process.env.MAHAVIRAA_FIXTURE_EPOCH);
const realNow = Date.now;
if (Number.isFinite(anchor) && process.env.MAHAVIRAA_FIXTURE_EPOCH) {
  const initial = realNow();
  Date.now = process.env.MAHAVIRAA_FIXTURE_ADVANCE === 'true'
    ? () => anchor + realNow() - initial
    : () => anchor;
}
