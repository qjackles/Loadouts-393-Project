# Loadouts

Loadouts is a web app for building and sharing collections of products for hobbies and activities. The final deliverable build includes session restoration, private drafts and profiles, owner-only editing and deletion, product details with optional link previews, discovery filters and sorting, community interactions, and similar loadouts.

## Final deliverable features (updated December 3, 2026)

- Create a loadout in two steps: enter its title, category, and description, then add and edit up to 50 products. Save it as a draft or publish it. The create form requires at least one product to publish; drafts are visible only to their creator.
- Edit loadout details and products after saving. Product names are required; store links, storefronts, notes, USD prices, availability, and image URLs are optional. The product editor keeps changes locally until **Save changes**. A failed multi-product save can leave earlier product requests saved, so review the list before retrying.
- Set each loadout's visibility to Private or Public from its detail page. Publishing a draft makes its visibility Public. A private profile still hides its published loadouts from other people. Creators alone can edit or delete their loadouts.
- Search public loadouts by title, description, category, or creator; filter by category and known total price; and sort by date, title, or price. Totals add stored USD prices and show how many product prices are missing. Tax and shipping are excluded.
- Like, bookmark, and comment on public loadouts while signed in. Creators cannot like or bookmark their own loadouts. Bookmarks for loadouts that become private disappear from the bookmark list. Reviews are not offered in the current interface.
- See up to four **Similar Loadouts** on a public loadout's detail page when public candidates share its category or a normalized product name. Results favor a matching category, then product-name overlap, then proximity of fully known totals. Private and draft loadouts are excluded; the section is hidden when there are no matches. The API route is `GET /api/loadouts/{id}/suggestions`.

### Optional product link preview

While creating or editing a product, paste a public HTTP or HTTPS product link and choose **Retrieve details from link**. The signed-in preview request (`POST /api/product-metadata`) reads supported public page metadata for a name, storefront, USD price, and image URL. The preview reports missing fields and does not save anything. Choose **Use these details in editable fields**, review them, and save the product yourself. Prices are page snapshots; some stores block retrieval or expose incomplete data. Manual entry remains available.

## Run the final deliverable locally

Open two terminals in the repository. You need a Java 21 or newer JDK and Node.js.

In the first terminal, from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\mvnw-demo.ps1
```

Wait until Spring Boot starts on port 8080. The launcher downloads Maven on its first run. This local run uses a persistent H2 database in .demo-data and binds to loopback. You do not need Docker. If an older backend is already running in VS Code, stop it there with Ctrl+C before starting the new one.

In the second terminal:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open Vite's printed URL. Restart Vite after updating the proxy configuration. Run the tests and view coverage using [the final deliverable runbook](FINAL_DELIVERABLE.md). The test launcher runs a clean build so stale JaCoCo execution data cannot affect the report. The [issue log](ISSUES.md) records defects, their status, and supporting evidence.

## Database and deployment

The default Spring profile uses PostgreSQL. For local PostgreSQL testing, start it with docker compose up -d and run Maven with COOKIE_SECURE=false and LOADOUTS_AUTH_REQUIRE_HTTPS=false only for loopback HTTP. The demo profile already has those local settings.

For deployment set DATABASE_URL, DATABASE_USERNAME, and DATABASE_PASSWORD. Keep the default HTTPS requirement and secure cookies. Serve the frontend and backend under the same public origin and have the deployment proxy provide trusted forwarded headers. A local run does not verify a production deployment.

## Final deliverable scope

Store links, prices, availability, and notes can be entered manually. The optional public page preview can suggest some product fields, but it does not provide ongoing retailer synchronization or verified live prices. Unknown values remain unknown; displayed totals use stored USD prices and exclude tax and shipping. Loadout reporting, full retailer integrations, stronger email format rules, and the tutorial are outside this build's scope.

