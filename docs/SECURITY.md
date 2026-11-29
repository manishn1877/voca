# Security policy

## Reporting a vulnerability

Please **do not** open a public issue with exploit details. Use GitHub's private reporting: on the repository page open **Security -> Report a vulnerability** (maintainer: enable "Private vulnerability reporting" under Settings -> Code security if you do not see it). If that is unavailable, open a public issue that says only "security report" with no details and ask for a private channel.

Include: what you found, steps to reproduce, the affected file or feature, and the impact. You will get an acknowledgement as soon as the maintainer can; this is a small volunteer project, so no response-time guarantee is made.

## Scope

In scope: the Voca web app, its build scripts and workflows, and the code in this repository. Out of scope: vulnerabilities in third-party services (LanguageTool, dictionaryapi.dev, Hugging Face, CDNs, AI providers) and in browsers.

## Design notes for reviewers

* The page sets a Content-Security-Policy (`<meta>` tag) that restricts script, connect and image hosts.
* No secrets are stored in the repository; the build tests scan for common key formats.
* Optional AI calls go straight from your browser to the provider with a key you supply; the Anthropic call uses the provider's "direct browser access" header, so treat such keys as exposed to your browser profile.
* The Content-Security-Policy still contains `'unsafe-inline'` for scripts and styles because the app is a single inline-script HTML file; moving code into external files (see the roadmap) would allow removing it.
* Dependencies are loaded from CDNs at pinned versions without Subresource Integrity hashes. Adding SRI or self-hosting is a recommended improvement.
