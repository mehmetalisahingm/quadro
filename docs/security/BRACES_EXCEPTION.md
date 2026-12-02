# Retired dependency-security exception: braces

The previous temporary exception for GHSA-vfj7-8cjw-p6xm expired on 2026-11-12. The [GitHub advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) was withdrawn on 2026-10-23. As of 2026-12-02 the exception has been removed, not extended. This does not establish that the current lockfile has no other findings.

CI continues to run separate production and full npm audits, both requiring zero reported vulnerabilities. The full audit reports package names, severity, advisory details and npm's suggested fix, if available. Any finding (including a newly reported braces finding) blocks the release. No new waiver is granted.

Refresh dependencies based on the actual current audit, rerun CI, and only release after successful checks.
