# Changesets

This directory contains changeset markdown files for AuraGraph releases.

## Adding a Changeset

Run:
```bash
pnpm changeset
```

Select the affected packages (`@auragraph/core`, `@auragraph/ui`, `@auragraph/adapter-*`), choose the semver bump (`major`, `minor`, or `patch`), and write a release note summary.

## Release Automation

When changes are pushed to `main`, GitHub Actions (`release.yml`) automatically generates or updates the "Version Packages" pull request. Merging that PR creates tags and publishes to npm with cryptographic provenance attestation.
