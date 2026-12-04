# Loadouts final deliverable runbook

Use two browser profiles or a regular and private window. Sign in as the owner in one and as a different user in the other. Keep the test report and issue log available for the final deliverable presentation.

## Functional checks

| Requirement and case | Show | Expected | Observed in verification |
| --- | --- | --- | --- |
| Create and protect a draft, then publish (Loadout.Create, Loadout.View, SE-3; L01, L04, L09) | Create a named draft with a product. Copy its URL into the other window. Publish it, search for it, and reopen the URL. | The other user cannot see the draft. After publish the user can view it, but cannot update it. | Edge showed an unavailable draft and a visible published loadout. The API suite also verified owner-only changes and a 403 for a non-owner edit after publication. |
| Display missing and zero prices, then update totals (Price.Missing, Price.Total.Update; PR01–PR03) | Create a loadout with Mixer at $24.50, a free sample at $0 and a spoon without a price. Edit the spoon to $10.25, then remove the mixer. | The first subtotal is $24.50 with one unknown; after the edit the total is $34.75; after removal it is $10.25. | The Spring API test verified all three totals. Edge separately showed the missing price and known subtotal for a zero-price item. |
| Community and privacy (Social.Like.Add, Bookmark.View, Profile.Status, SE-2; C01, C05, C07, A08) | With the second account, like and bookmark the published loadout, then comment. Set the owner profile to private; reopen the other account's bookmarks. | Actions save for the signed-in user. When the owner goes private, the profile and loadout are hidden and the bookmark stops appearing. | Edge showed successful community actions and the bookmark disappeared after privacy was enabled. The API test rejected anonymous community writes. |

Use local disposable data. If the browser or dataset changes, run these flows again and record what you observe during the presentation.

## Final build additions (December 1–2, 2026)

The current interface creates a loadout in two steps: details first, then a product list with a selected product editor. It supports saving a draft or publishing a loadout with at least one product, and editing multiple saved products from the same screen. Product fields now include storefront, availability, and image URL. The optional **Retrieve details from link** action previews supported public page metadata; the user must choose whether to copy the result into editable fields and then save.

The detail page now has a separate Private/Public visibility control and a **Publish Draft** action. Published loadouts on private profiles remain hidden from others. Community actions include likes, bookmarks, and comments; reviews are no longer offered. Public detail pages can show up to four **Similar Loadouts** based on category and product-name overlap, with known price proximity used for ranking.

For the final deliverable presentation, check the two-step create and edit flow, a successful or partial product link preview plus manual fallback, the visibility and private-profile rules in two accounts, and similar loadouts with matching and nonmatching candidates. These checks need a new run; the observed results in the table above are from an earlier local verification.

## Code coverage

From the repository root, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\mvnw-demo.ps1 -Test
```

Open target/site/jacoco/index.html. The December 3 clean run with Java 27 and JaCoCo 0.8.16 passed 20 backend tests across five test classes. The generated report covers 456 of 545 Java lines (83.7%) and 312 of 533 branches (58.5%). These figures measure the backend test run; regenerate the report after code or test changes.

Line coverage tells you how many executable source lines ran. Branch coverage tells you which alternatives in decisions ran. Open the loadout package and show a covered authorization decision and a missed branch. Reported coverage comes from the Java backend suite and its in-memory H2 database; it does not measure React, prove every expected behavior, or validate a production deployment. The Edge browser check ran separately against the Vite proxy and local demo profile.

## Issue tracking

Open ISSUES.md and show LO-01 (session indicator disappearing after reload): observed behavior, reproduction, expected behavior, fix, and verification. Then point to LO-03 to distinguish closed work from an open release check. If your team uses a shared tracker, you can present an equivalent real issue there.

## Presentation order

Start with the user-facing checks, then show the terminal and coverage report, then show the issue record. For every check, say what requirement it covers, what should happen, and what actually happened. Loadout reporting, stronger email format rules, full retailer integrations, and the tutorial are outside the final deliverable build's scope.

