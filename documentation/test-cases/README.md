# Timar test cases

`Timar_Test_Cases.docx` has 29 test cases in the SDS reference format (ID, name, description, prerequisites, scenario, steps with expected and actual results, pass or fail).

All 29 were executed on 8 December 2026 against the latest code: 208 steps passed, none failed. TC-01 to TC-20 cover accounts, adoptions, payments, plots, volunteers and the journal; TC-21 to TC-29 cover trips and bookings, photo surveys, survey requests, notifications, volunteer hours and plot map privacy. The backend's own suite (`npm test`, 33 tests) also passed.

How they were run: `run-test-cases.mjs` starts the real API on a fresh in-memory PGlite database with the demo data and sends, for each step, the same request the website sends. Card payments use a stand-in for the Stripe test API (the same one `backend/test/stripe.test.js` uses). The results are in `results.json`.

To run them again (the backend packages must be installed):

```
cd backend
node ../documentation/test-cases/run-test-cases.mjs
```

It takes about two minutes, because a few steps wait out the 30 second code and sign in limits. To rebuild the Word file from new results, copy `results.json` next to `../diagram-generator/tc-docx.cjs` and run `node tc-docx.cjs Timar_Test_Cases.docx` there, with the `docx` npm package installed.
