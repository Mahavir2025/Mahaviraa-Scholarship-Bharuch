// Browser-test process only. The application has no fixed-code or CAPTCHA bypass setting.
import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';

if (process.env.NODE_ENV !== 'development' || process.env.MAHAVIRAA_RESULTS_DEMO !== 'true' ||
    process.env.MAHAVIRAA_RESULTS_BROWSER_CHECKS !== '1') throw new Error('Fictional browser checks only');
const randomInt = crypto.randomInt;
crypto.randomInt = (...args) => args.length === 1 && args[0] === 32 ? 0 : randomInt(...args);
syncBuiltinESMExports();
