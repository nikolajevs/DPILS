/* The city of the server for the tests, read once a process: it takes 4–5 s, and npm test runs all the tests that import
   this module on the same one or two cities (tools/run-tests.mjs). So a test only reads it: whatever it changes in the
   world or in the plans, the next test finds changed. */
import * as server from '../server/world.mjs';

const once = f => { let v; return () => v ??= f(); };
export const loadWorld = once(server.loadWorld), loadBuildingPlans = once(server.loadBuildingPlans);
