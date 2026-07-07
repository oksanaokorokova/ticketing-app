# Known Issues

A running list of known, non-blocking issues to address during a later
polish stage. Add new entries at the bottom. Mark items as fixed rather than
deleting them, so we keep the history.

| # | Area | Description | Severity | Status |
|---|------|-------------|----------|--------|
| 1 | Backend / email verification | Opening the verification link could send the request more than once (React StrictMode in dev, and in production: email security scanners, browser prefetch, refresh, double-clicks). The first call consumed the single-use token; later calls reported a false "invalid/expired" error even though the account was verified. | Low | Fixed — `GET /auth/verify` is now idempotent: an already-used token returns success ("your email has been verified") instead of an error. Unknown or expired-and-unused tokens still error. The verification mutation still runs exactly once, so single-use behavior is preserved. |
| 2 | Frontend / forms | Success and error messages stayed on screen ("stuck") after the user started a new action. | Low | Fixed — shared `useFeedback` hook clears messages on new actions and on input change. |

## Notes

- This file is for cosmetic and minor issues only. Anything that breaks a
  mandatory requirement should be fixed immediately, not listed here.
