# PureLee release verification

The [regression harness commit](https://github.com/Krishna-Sahu0-0/purelee-website/commit/bc311d8a0ca95967817c9b52cb2e1a566710255f) was published by [Pages run 49318743470](https://github.com/Krishna-Sahu0-0/purelee-website/actions/runs/49318743470). Use the [history of this file](https://github.com/Krishna-Sahu0-0/purelee-website/commits/main/.github/smoke/RELEASE.md) to find the fallback commit and match its full SHA to a successful [Pages run](https://github.com/Krishna-Sahu0-0/purelee-website/actions).

## Icon CDN outage checks

The shared stylesheet supplies a visible label or symbol while Lucide's icon elements are empty. The test compares the 11 audited routes at 320×568 with the icon CDN blocked.

| Control | Routes with a visible fallback before | Routes with a visible fallback after |
| --- | ---: | ---: |
| Search | 3/11 | 11/11 |
| Wishlist | 3/11 | 11/11 |
| Cart | 3/11 | 11/11 |
| Open navigation | 3/11 | 11/11 |
| Close navigation | 3/11 | 11/11 |
| Back to top | 3/11 | 11/11 |

## Check a release

1. Fetch and compare local HEAD with remote `main`. Run the [local smoke checks](README.md) on the commit being released.
2. Verify the GitHub Pages build and deployment completed successfully for the full commit SHA. A Git push confirms only remote source.
3. From a fresh browser or with read-only HTTP GETs, check the storefront, product, quiz, and portal landing page. Compare important published HTML and versioned asset bytes to that checkout. Check that `robots.txt` points to the sitemap, the sitemap parses and a missing nested URL returns HTTP 404 with root-safe links.
4. If a third-party asset fails, repeat the blocked-CDN smoke checks. Record the commit, Pages run, affected route, viewport and reproduction. Verify sign-in and pairing using approved staging accounts and devices.

## Roll back through review

Start from current remote `main` on a separate review branch and use `git revert <full-commit-sha>` for the specific release that needs rollback. Run the smoke checks and submit the revert for review. After it reaches `main`, verify the resulting SHA, Pages run and public files using the same steps.
