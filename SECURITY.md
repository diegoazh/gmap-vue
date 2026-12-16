# Security Policy

## Supported versions

| Package            | Version            | Security fixes              |
| ------------------ | ------------------ | --------------------------- |
| `@gmap-vue/v3`     | Latest 2.x release | ✅                          |
| `@gmap-vue/v3`     | Older releases     | ❌ Update to the latest one |
| `gmap-vue` (Vue 2) | All                | ❌ Discontinued             |

Fixes are published in a new release. They are not backported.

## Report a vulnerability

**Do not open a public issue, discussion or pull request.**

[Report it privately on GitHub](https://github.com/diegoazh/gmap-vue/security/advisories/new).
Include the affected version, the steps to reproduce it, and the impact.
Never include a real API key.

## What to expect

One person maintains this project in their free time, so there are no
guaranteed times:

- We try to answer within 30 days, but it can take much longer.
- A confirmed vulnerability is fixed in a new release, without a fixed date.
- When the fix is released, we publish an advisory, with credit if you want it.

There is no bug bounty program.

## Scope

In scope: the code of `@gmap-vue/v3`, its release process and the
documentation site.

Out of scope:

- **Google Maps Platform:** report it to [Google](https://bughunters.google.com).
- **A Google Maps API key that is visible in the browser.** This is how the
  Maps JavaScript API works. Restrict your key by website and by API.
- **Development dependencies that are not part of the published package.**
  Open a normal issue.

## Verify a release

Releases are published from GitHub Actions with npm provenance. To check the
packages that you installed, run `npm audit signatures`.
