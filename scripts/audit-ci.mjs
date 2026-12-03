import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function fail(message) {
  throw new Error("[dependency-security] " + message);
}

function requireValidAudit(report, label) {
  if (!report || typeof report !== "object" || report.error ||
      !report.metadata || !report.metadata.vulnerabilities ||
      !report.vulnerabilities || typeof report.vulnerabilities !== "object") {
    fail(label + " did not return a valid npm audit JSON report");
  }
}

export function assertProductionClean(report) {
  requireValidAudit(report, "Production");
  const counts = report.metadata.vulnerabilities;
  const findings = Object.keys(report.vulnerabilities);
  if (findings.length || counts.total !== 0) {
    fail("Production dependencies contain " + findings.length + " vulnerable package(s): " + findings.join(", "));
  }
}

export function assertFullAuditClean(report) {
  requireValidAudit(report, "Full");
  const findings = Object.entries(report.vulnerabilities);
  if (findings.length || report.metadata.vulnerabilities.total !== 0) {
    const details = findings.map(([name, finding]) => {
      const advisories = (Array.isArray(finding.via) ? finding.via : []).map(via =>
        typeof via === "string" ? via : [via.title, via.url, via.range].filter(Boolean).join(" ")
      );
      const fix = finding.fixAvailable;
      const resolution = fix && typeof fix === "object" ? `; suggested fix: ${fix.name}@${fix.version}` : fix === true ? "; compatible fix available" : "; no automatic fix reported";
      return `${name} (${finding.severity ?? "unknown"}): ${advisories.join(" | ")}${resolution}`;
    });
    fail("Full dependency audit rejected findings:\n" + (details.join("\n") || "Audit metadata reports findings without details"));
  }
}

function runNpmAudit(args, label) {
  const executable = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(executable, ["audit", "--json", "--audit-level=moderate", ...args], {
    encoding: "utf8", maxBuffer: 8 * 1024 * 1024
  });
  if (result.error) fail("Unable to run " + label + " npm audit: " + result.error.message);
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    fail(label + " npm audit failed without JSON: " + (result.stderr || result.stdout).slice(0, 1000));
  }
  if (result.status !== 0 && !Object.keys(report.vulnerabilities || {}).length) {
    fail(label + " npm audit command failed (exit " + result.status + ") without any findings");
  }
  return report;
}

function main() {
  assertProductionClean(runNpmAudit(["--omit=dev"], "production"));
  assertFullAuditClean(runNpmAudit([], "full"));
  console.log("[dependency-security] Production and full npm dependency audits clean.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL("file://" + process.argv[1].replace(/\\/g, "/")))) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
