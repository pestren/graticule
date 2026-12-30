# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for a security problem.

- Preferred: [report it privately on GitHub](https://github.com/pestren/graticule/security/advisories/new).
- Or email **core@pestren.com** with "Security" in the subject.

Include what you found, how to reproduce it, and what an attacker could do. We'll reply within 3 working days, keep you updated, and credit you when it's fixed if you'd like.

## Scope

In scope: this repository and graticule.pestren.com.

Please don't:

- access, change or delete other people's data, or keep any you come across;
- run load or denial-of-service tests, spam, or automated scanning that degrades the service;
- use social engineering against members or staff.

Act in good faith within these rules and we won't pursue legal action over your research.

## How the project protects itself

See [docs/SECURITY.md](docs/SECURITY.md) for the design: sign-in without passwords, server-side checks, rate limits, upload processing, link-fetch guards, and secrets that never live in this public repository.
