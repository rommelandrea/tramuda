# Security policy

Tramuda handles files that people consider private, so security reports are
taken seriously and handled before anything else.

## Supported versions

Until 1.0, only the latest release receives security fixes. After 1.0, the
latest minor release of the current major version is supported.

## Reporting a vulnerability

**Do not open a public issue, discussion or pull request.**

Report privately through GitHub:
[Security → Report a vulnerability](https://github.com/rommelandrea/tramuda/security/advisories/new).

Please include:

- affected component and version (or commit),
- steps to reproduce or a proof of concept,
- the impact you think it has.

## What to expect

This is a project maintained by one person in their spare time; these are
targets, not contractual guarantees.

| Step                             | Target                                      |
| -------------------------------- | ------------------------------------------- |
| Acknowledgement                  | within 3 working days                       |
| First assessment                 | within 10 working days                      |
| Fix for critical and high issues | as fast as possible, usually within 30 days |

Fixes are published as a GitHub Security Advisory with a CVE when applicable.
Reporters are credited unless they ask not to be.

## Scope

In scope: code in this repository, the published container images and Helm
chart. Out of scope: vulnerabilities in a self-hosted instance caused by its own
configuration, denial of service by volume, social engineering, and reports from
automated scanners without a demonstrated impact.

Please give a reasonable time to fix before any disclosure, and do not access or
modify data that is not yours while testing.

## Supply chain

Releases are built in GitHub Actions only. Images are signed with cosign
(keyless) and ship with an SBOM and build provenance; verify them before
deploying, as described in the release notes.
