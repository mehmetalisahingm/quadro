import test from "node:test";
import assert from "node:assert/strict";
import { assertProductionClean, assertFullAuditClean } from "./audit-ci.mjs";

const report = (vulnerabilities = {}) => ({
  metadata: { vulnerabilities: { total: Object.keys(vulnerabilities).length } },
  vulnerabilities
});

test("production and full audits accept zero findings", () => {
  assert.doesNotThrow(() => assertProductionClean(report()));
  assert.doesNotThrow(() => assertFullAuditClean(report()));
});

test("production findings block CI", () => {
  assert.throws(() => assertProductionClean(report({ sharp: {} })), /sharp/);
});

test("full audit blocks new advisories and reports suggested fix", () => {
  assert.throws(() => assertFullAuditClean(report({
    example: { severity: "critical", via: [{ title: "Example advisory", url: "https://github.com/advisories/example", range: "<2.0.0" }], fixAvailable: { name: "example", version: "2.0.0" } }
  })), /example \(critical\).*suggested fix: example@2\.0\.0/);
});

test("formerly waived braces findings also block CI", () => {
  assert.throws(() => assertFullAuditClean(report({ braces: { severity: "high", via: [{ url: "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm" }] } })), /braces \(high\)/);
});

test("transitive findings are reported and rejected", () => {
  assert.throws(() => assertFullAuditClean(report({ parent: { severity: "high", via: ["child"] } })), /parent \(high\): child/);
});

test("inconsistent reports and malformed reports fail closed", () => {
  const inconsistent = report();
  inconsistent.metadata.vulnerabilities.total = 1;
  assert.throws(() => assertFullAuditClean(inconsistent));
  assert.throws(() => assertFullAuditClean({ error: true }));
  assert.throws(() => assertProductionClean({}));
});
