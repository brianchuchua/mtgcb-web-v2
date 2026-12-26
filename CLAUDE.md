# MTG CB Web v2

## Overview

Next.js web app for Magic: The Gathering Collection Builder - Track collections with TCGPlayer pricing.

## For Every Feature (Once I Confirm It's Complete)

- First run `pnpm type-check` to ensure TypeScript types are correct
- Run `date` command to get the current date
- Update the version number using semver conventions in `package.json` and `src/app/changelog/changelog.ts`
  - Only read the first ~60 lines of changelog.ts to see the current version and format (no need to read the entire file)
  - The headers auto-update based on what's in the changelog.ts file
  - Use the current date from the `date` command for the changelog entry
  - Update the minor version if it's a feature, and the patch version if it's a bug fix
  - IMPORTANT: Write changelog entries in user-friendly language, avoiding technical jargon
    - Good: "Fixed pagination text wrapping to two lines on wider screens"
    - Bad: "Fixed pagination text wrapping by allowing dynamic width expansion for item range display"
  - After updating, provide a commit message under 50 characters in this style: "feat: add feature name here"

## Tech Stack

- Next.js 16 + React 19.2 (Turbopack default; React Compiler v1.0 stable)
- MUI 6 + Emotion
- Redux Toolkit + RTK Query
- TypeScript (strict mode)
- React Hook Form + React Virtuoso
- Playwright testing

Package manager: **pnpm 10.33.4** (pinned via `packageManager` field; Corepack auto-fetches). Node: **24.22.1** (pinned via `engines.node` and `.node-version`).

## Commands

- `pnpm dev` - Development server
- `pnpm build` - Production build
- `pnpm type-check` - TypeScript checking
- `pnpm lint` - ESLint
- `pnpm test` - Jest unit tests
- `pnpm test:all` - Type-check + Jest unit tests. **This is what "run all tests" means** (a few minutes)
- `pnpm test:full` - Type-check + Jest + the full Playwright suite (~25 min). Only when asked by name
- `pnpm test:e2e` - Playwright E2E tests
- `pnpm test:e2e tests/path/to/test.ts` - Run specific test file

### Slow tests: only when asked

"Run all tests" = `pnpm test:all`. Do not run the full Playwright suite (`pnpm test:e2e`, `pnpm test:full`) or an old-vs-new URL comparison (scripted browser runs against old and new production builds, ~45 min per run) unless Brian asks for them by name. Running the specific Playwright files for the code you changed is still fine.

## E2E Testing (Playwright)

### Prerequisites

- Local web server running a production build (`pnpm build && pnpm start-local`). Some tests fail against `pnpm dev`, because React runs effects twice in dev mode (duplicate toasts, page size applied late)
- Local API server running
- After Playwright updates: `pnpm exec playwright install chromium`

### Workflow

1. Write/run the specific test file: `pnpm test:e2e tests/path/to/test.ts`
2. Run the other Playwright files that cover the code you changed
3. Full suite (`pnpm test:e2e`, ~25 min) only when Brian asks for it

### Test File Location

- E2E tests live in `/tests/` with subdirectories mirroring features
- Example: `/tests/browse/browse.e2e.test.ts`, `/tests/login.test.ts`

### Writing Tests

```typescript
import { expect, test } from '@playwright/test';

test.describe('Feature Name', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/route');
    await page.waitForLoadState('networkidle');
  });

  test('should do something', async ({ page }) => {
    await expect(page.getByTestId('element-id')).toBeVisible();
  });
});
```

### Key Patterns

- **Use `data-testid` attributes** for reliable element selection
- **Scope selectors** when elements repeat (e.g., pagination top/bottom):
  ```typescript
  const paginationTop = page.getByTestId('pagination-top');
  await paginationTop.getByTestId('pagination-next').click();
  ```
- **Mock API calls** for auth/mutation tests:
  ```typescript
  await page.route('http://local.mtgcb.com:5000/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { userId: '123' } }),
    });
  });
  ```
- **Wait for dynamic content** with `waitForFunction`:
  ```typescript
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="card-name"]').length > 0, {
    timeout: 10000,
  });
  ```

## Agent-Driven Manual Testing

A separate test suite under `tests/manual/` for **agent-driven exploratory verification** of user stories. These are **not** regression tests — they exist so an AI agent (or a human) can drive a flow end-to-end, capture screenshots, and inspect outcomes without writing brittle assertions.

### Why a separate suite?

- Regular e2e tests assert specific behavior and gate CI. They fail loudly if anything regresses.
- Manual tests **explore and capture state**. They take screenshots, log structured observations, and let a reviewer (Claude or human) inspect the output.
- Mixing them dilutes both: assertion-driven suites get noisy with screenshots, and exploratory suites get pruned every time someone tightens a flaky assertion.
- Best practice (2026): keep them separate. Industry-standard visual-regression tooling (Playwright's `toHaveScreenshot`, Chromatic, Percy) is _also_ separate from functional e2e. We're doing the same with a lighter-weight pattern.

### Do NOT add `tests/manual/` to the regular e2e run.

`pnpm test:e2e` continues to run only `tests/` (excluding `tests/manual/`). Manual tests are run on-demand:

```bash
pnpm test:manual                                 # the whole suite
pnpm test:manual tests/manual/goals/goal-flow.e2e.test.ts   # a single story
```

### File layout

```
tests/manual/
  <user-story>/
    <flow>.e2e.test.ts
```

One file per _flow_, grouped under the user story it belongs to. Examples:

- `tests/manual/browse/cards-grid.e2e.test.ts`
- `tests/manual/browse/jump-to-set-menu.e2e.test.ts`
- `tests/manual/goals/goal-flow.e2e.test.ts`
- `tests/manual/collection/edit-cards.e2e.test.ts`

Screenshots go to `test-results/manual-screenshots/<descriptive-name>.png` (gitignored).

### The pattern

```typescript
import { test } from '@playwright/test';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);

test.describe('User story: <one sentence>', () => {
  // For auth'd flows, skip cleanly when the JWT isn't set.
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test('happy path: <flow description>', async ({ page }) => {
    // Listen for the React errors that matter — hook ordering, etc.
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (
        text.includes('Rendered more hooks') ||
        text.includes('Rendered fewer hooks') ||
        text.includes('Rules of Hooks') ||
        text.includes('hook order')
      ) {
        reactErrors.push(text);
      }
    });

    await page.goto('/some-route');
    await page.waitForLoadState('networkidle');

    // Snapshot at meaningful moments.
    await page.screenshot({ path: shot('01-landing'), fullPage: false });

    // Drive the flow: click, type, navigate.
    await page.getByRole('button', { name: /start/i }).click();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('02-after-click') });

    // Emit structured observations the agent can grep out of `--reporter=line` output.
    console.log(
      JSON.stringify({
        url: page.url(),
        reactErrors,
        label: 'flow-result',
      }),
    );
  });
});
```

### How the agent inspects results

When run with `--reporter=line`, the `console.log(JSON.stringify(...))` lines surface inline. The agent reads them out of the test output (Bash result) and inspects screenshots with the Read tool (PNG files render as images for vision-capable models). Examples:

```bash
pnpm test:manual tests/manual/goals/goal-flow.e2e.test.ts --reporter=line
# Read tool: test-results/manual-screenshots/goal-03-after-switch.png
```

### Conventions / checklist for new manual tests

- **One file per flow.** Don't pack 12 tests into one file — they're tedious to inspect.
- **Use `fullPage: false` by default.** Top-of-page is usually what matters; `fullPage: true` for verifying scroll content.
- **Wait for _content_ before screenshotting**, not just `networkidle`. Virtualized tables/grids populate lazily — wait for `>= N rows/items` before capturing.
- **Always log structured JSON** at decision points: URLs after navigation, counts, geometry data. Use a `label` field so the agent can grep specific entries.
- **Always listen for console errors** — at minimum the React hook-ordering ones. Check the array at the end and `expect(reactErrors).toEqual([])` if you want it to actually _fail_ on regression. Otherwise just log it.
- **For auth'd flows**, use `test.skip(!getLocalTestJwt(), ...)` so the test doesn't fail when the JWT isn't set.
- **Keep them stable.** If the screenshot would only make sense in your specific dev DB, note that in a comment so future-you (or future-Claude) doesn't go chasing imaginary regressions.

### When to write a new manual test

- After a non-trivial refactor of a user-facing flow (hook restructure, component swap, big re-render-path change).
- When you suppress a lint rule with "this is intentional, here's why" — write a manual test that exercises the path the suppression protects.
- When the regular e2e suite passes but you want a human-or-agent eyeball on visual layout (popper anchoring, grid spacing, etc.).
- When debugging a flaky bug — the captured screenshots become the bug-report attachment.

### When _not_ to write one

- Pure unit logic, validation rules, API responses → use jest or regular e2e.
- Anything you'd want CI to fail on → write a regular e2e in `tests/`.

## Code Conventions

- Functional components with arrow functions: `const Component = () => {}`
- Interfaces after components that use them
- Top-down readability (main logic first, helpers below)
- Descriptive names, self-documenting (no comments unless essential)
- Defensive programming with null checks
- MUI styled components for styling

### The search summary describes filters by exclusion, not by inclusion

`formatSearchDescription` builds the "Searching cards: …" line from the API params
`buildApiParamsFromSearchParams` produces. It used to copy a hand-written list of
fields across, which meant every filter added after that list was written was
simply absent from the sentence — Borders, Frame Effects, Full Art and Reserved
List all shipped filtering correctly while the summary still read "cards: all".

It now copies everything except `NON_CRITERIA_PARAMS`, the small fixed set of
paging/ordering/context keys. **When you add a filter, you add nothing here** —
but if you add a param that controls _how_ the search runs rather than what it
matches, add it to that exclusion set. `formatSearchDescription.test.ts` has a
drift guard that fails when a filter does not change the sentence.

The sentence needs a noun. Colour, rarity, type and layout supply one; the rest
of the criteria render as parenthesised qualifiers. A search built only from
qualifiers falls back to "cards: all" (or "every card" for a goal) so it does not
read as "Searching (1997 Retro frame)".

### Card and set name sorting belongs to the API

Sorting by name is done entirely server-side and follows a Wizards-style rule (shipped 2026-08-29):
word-by-word, so a space ends a word and sorts before any letter ("Boom Scholar" before
"Boommobile"), punctuation significant, and a leading "The"/"A"/"An" ignored ("The Aetherspark"
files under A). The client just renders whatever order the API returns.

**Do not re-sort card or set names in the browser.** A plain `localeCompare` looks right but does
not strip the leading article, so any client-side sort will quietly disagree with the server's
paging and with the collector numbers printed on the cards. If a list genuinely has to be sorted
locally, mirror `compareWotcNames()` from `mtgcb-api-v3/src/utils/nameCollation.ts` rather than
inventing one.

### Info Icons (Click Behavior Only)

All info icons must use **click behavior with Popovers**, not hover tooltips, for mobile compatibility:

```tsx
// 1. Add state for the popover anchor
const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

// 2. Use IconButton with onClick (NOT Tooltip with hover)
<IconButton
  size="small"
  onClick={(e) => setAnchorEl(e.currentTarget)}
  sx={{
    padding: 0,
    color: 'action.disabled',
    '&:hover': {
      backgroundColor: 'transparent',
      color: 'primary.main',
    },
  }}
>
  <InfoOutlinedIcon fontSize="small" />
</IconButton>

// 3. Add Popover at component level (NOT nested in other components)
<Popover
  open={Boolean(anchorEl)}
  anchorEl={anchorEl}
  onClose={() => setAnchorEl(null)}
  anchorOrigin={{
    vertical: 'bottom',
    horizontal: 'center',
  }}
  transformOrigin={{
    vertical: 'top',
    horizontal: 'center',
  }}
>
  <Box sx={{ p: 2, maxWidth: 300 }}>
    <Typography variant="body2" component="div">
      Info text here
    </Typography>
  </Box>
</Popover>
```

**Key requirements:**

- NEVER use `<Tooltip>` for info icons (not mobile-friendly)
- ALWAYS use `component="div"` on Typography to avoid hydration errors
- Place Popover at the same level as main component return (not inside Dialogs/nested components)

### Field Length Validation (REQUIRED)

All text input fields **MUST** enforce API character limits using HTML `maxLength` attribute:

```tsx
<TextField
  {...register('fieldName', {
    maxLength: { value: LIMIT, message: 'Error message' },
  })}
  slotProps={{
    htmlInput: {
      maxLength: LIMIT, // REQUIRED - prevents typing beyond limit
    },
  }}
/>
```

**Common Limits:**

- Short text (username, email, location/goal names): 255
- Long text (descriptions): 1000
- Search fields (card name, oracle text, artist): 2000
- File uploads (CSV import): 30MB

### Numeric Input Validation (REQUIRED)

All numeric inputs that hit the API **MUST** clamp and mirror the API's bounds. Import constants from `@/utils/validationLimits`:

```tsx
import { COLLECTION_QUANTITY_MAX, COLLECTION_QUANTITY_MIN, clampCollectionQuantity } from '@/utils/validationLimits';

<TextField
  type="number"
  onChange={(e) => setValue(clampCollectionQuantity(parseInt(e.target.value) || 0))}
  inputProps={{ min: COLLECTION_QUANTITY_MIN, max: COLLECTION_QUANTITY_MAX }}
/>;
```

**Numeric Limits (must match mtgcb-api-v3):**

- Collection quantities (set mode): 0..9999
- Collection quantity deltas (increment mode): -9999..9999
- Goal target quantities: 1..9999
- List quantities (regular and foil, and ticks): 0..9999. List name 255, list note and card note 1000.
  Mass add takes up to 500 cards per call, and a user can have 500 lists. A list holds up to 500
  different cards (`LIST_CARDS_MAX`); the API refuses more on every way of adding.

## Project Structure

```
/src/api/         - RTK Query endpoints
/src/app/         - Next.js pages
/src/components/  - Reusable UI components
/src/features/    - Feature modules
/src/redux/       - Store & slices
/src/types/       - TypeScript types
/src/utils/       - Utilities
```

## Architecture

```
Pages → Features → API (RTK Query) → Backend
```

## Key Pages

### Public Pages

- `/` - Home page
- `/browse` - Cards/sets browser with filters
- `/browse/cards/[cardSlug]/[cardId]` - Individual card details
- `/collections/[userId]` - Public collection view
- `/collections/[userId]/cards/[cardSlug]/[cardId]` - Card details in collection context
- `/lists/[listId]` - A list, for its owner only. Anyone else is told it was not found
- `/lists/shared/[token]` - A list opened by its share link

### Auth Required Pages

- `/collections/edit-cards` - Quick quantity updates
- `/account` - User settings
- `/import` - Import collection data
- `/export` - Export collection data
- `/goals` - Collection goals management
- `/lists` - Lists (wishlists, trade lists, plain lists)
- `/locations` - Physical storage tracking

## API Structure

### Local Routes

- `/src/app/api/` - Handle reCAPTCHA validation

### Backend API (RTK Query)

Uses `NEXT_PUBLIC_MTGCB_API_BASE_URL` environment variable

### Main Endpoints

- **Auth**: login, logout, register, forgot-password, reset-password
- **Browse**: cards/search, sets/search, sets/types
- **Collection**: update, mass-update, summary, export, import, nuke
- **Locations**: CRUD operations, hierarchy, cards-in-location
- **Goals**: CRUD operations with progress tracking
- **Lists**: CRUD, a page of lists (`/lists/page`), cards on a list (add, add by name, set, remove, mass add, copy, bulk copy/move/remove),
  share link, shared view

## Notion Integration

Claude Code has access to the project's Notion workspace via the Notion MCP plugin. The main task tracking database is **MTG CB - Action Items**.

### Creating Tickets

Use the `mcp__plugin_Notion_notion__notion-create-pages` tool with `data_source_id: "291e7f6b-51f2-8051-84be-000bea5a5d69"` to create tickets. Required/common properties:

- **Name** (title) - ticket description
- **Type** - Bug, Feature, Enhancement, Tech Debt, Data Issue, Infrastructure, Chore, New Set
- **Status** - Captured (default for new), Planned, In Progress, Done, Won't Do
- **Priority** - P0 (This Week), P1 (This Month), P2 (This Quarter), P3 (Someday)
- **Source** - Patron, Sentry, Facebook, Email, Internal, Other
- **Blocked** - "Blocked" if blocked (optional)

**Preference:** Put detailed context in the **page body content** (not the Notes property). Use the `content` field when creating tickets.

### Searching/Reading Tickets

- Use `mcp__plugin_Notion_notion__notion-search` to find tickets by keyword
- Use `mcp__plugin_Notion_notion__notion-fetch` with a page ID to read full ticket details
- Use `mcp__plugin_Notion_notion__notion-query-database-view` to query filtered views

## Important Notes

- All authenticated routes require auth token
- ReCAPTCHA required for auth flows
- Collection endpoints marked "UNUSED" should be avoided
- Use existing patterns when adding new features
- Defensive null checks throughout components

### Server→API calls must go through `mtgcbApiServer.ts` (2026-08-31 outage)

Next.js route handlers calling the MTG CB API server-to-server (the five `/api/auth/*`
proxies) traverse the public internet, where Cloudflare's bot protection can intercept
them with an HTML challenge page. On 2026-08-31 that broke registration for ~10 hours:
every route did `await apiResponse.json()` **before** checking `apiResponse.ok`, so the
challenge HTML threw a SyntaxError, hit the catch block, and returned an opaque 500 that
Sentry never saw (`console.error` is not collected).

Rules, enforced by `src/utils/server/__tests__/mtgcbApiServer.test.ts` and
`src/app/api/auth/__tests__/authProxyRoutes.test.ts`:

1. **Every server-side fetch to the API goes through `proxyPostToMtgcbApi` /
   `postToMtgcbApi`** in `src/utils/server/mtgcbApiServer.ts`. It checks content-type
   before parsing, has a 10s timeout, distinguishes a Cloudflare challenge
   (`cf-mitigated: challenge`) from other failures, and reports to Sentry with tag
   `hop: server-to-api`.
2. **Server-side calls prefer `MTGCB_API_SERVER_URL`** (Render private-network address,
   no Cloudflare in the path) and fall back to `NEXT_PUBLIC_MTGCB_API_BASE_URL`. Never
   repoint `NEXT_PUBLIC_MTGCB_API_BASE_URL` itself — it is inlined into the browser
   bundle and used by RTK Query for direct browser→API calls.
3. **`GET /api/health/api-hop` is the synthetic canary** for this hop (no writes, no
   email, no reCAPTCHA). External uptime monitoring should hit it and alert on non-200.
   After ANY Cloudflare zone/bot-protection change, curl it in production — the OG image
   routes return 200 even when the API is unreachable, so they prove nothing.

### Lists (wishlists)

Built 2026-11-19. Code lives in `src/api/lists`, `src/features/lists` and `src/app/lists`. The API side is
documented in `mtgcb-api-v3/CLAUDE.md` under "Lists (wishlists)". Things that are easy to get wrong:

1. **A list's share link is `/lists/shared/<token>`, not `/shared/list/<token>`.** Every path under `/shared/` is
   treated as a shared collection: the search sidebar, `getShareTokenFromWindow`, `useIsCollectionContext` and
   the card tiles all key off it. A list page there would inherit all of that.
2. **Marking a gift card as bought goes through `POST /api/lists/gift-mark`**, never straight to the API. The
   visitor has no account, so the route adds `MTGCB_API_PRIVATE_KEY` and passes the reCAPTCHA token on (action
   `gift_mark`). The share token and card id become part of the API path, so the route only lets an exact
   64-character hex token and a whole-number card id through. It uses `proxyPostToMtgcbApi` like the auth
   routes. Tests: `src/app/api/lists/__tests__/giftMarkRoute.test.ts`.
3. **What a visitor may see is decided by the API, not hidden in the browser.** Prices, progress, owned counts and
   gift marks are left out of the response. Do not add a client-side "hide" for something the API still sends.
4. **A list is private or shared by link. There are no public lists** (removed 2026-12-17, Brian: nobody
   needs to browse someone else's lists, and a link can always be sent). `/lists/[listId]` is the owner's
   page only. It is not behind `withAuth`: it reads the owner's endpoint when logged in and says "not
   found" to everyone else, logged out included. The Share dialog has two choices. The collection page
   shows nothing about lists, and a trade list no longer offers the owner's wishlists. Do not add a way
   to open a list by its id for anyone but the owner.
5. **A POST with no body needs `body: {}`.** The base query always sends `Content-Type: application/json`, and
   the API answers 400 to that with an empty body. This broke "Make a new link" until a test caught it.
6. **A tick box follows the server.** It changes when the save comes back, not on click, so Playwright's
   `check()`/`uncheck()` give up on it. Tests click it and then assert on what the page shows.
7. **Buying a list follows the goal buy button's split-by-finish flow** (`TCGPlayerSplitByFinishDialog`,
   `TCGPlayerSplitByFinishChunksDialog`). TCGplayer's mass entry cannot ask for a finish, so `BuyListDialog`
   sends regular and foil copies as separate imports (`buyGroups` in `listMath.ts`), in batches of 500, with
   the same "Item Options" reminder, and stays open with a tick on what has been sent. Do not merge the two
   finishes into one import. An exact printing is sent with TCGplayer's own set code, or `[Unknown Set Code]`
   when that is missing so the mismatch is visible; an any-printing card is sent by name alone.
8. **Lists are sorted by the API.** The index, the Add Card to List dropdown and the entries on a list come back in
   name order. Do not re-sort them in the browser (see "Card and set name sorting belongs to the API").

9. **The "last list used" lives in the browser, not the API** (`src/features/lists/lastList.ts`, localStorage
   key `mtgcb_last_list`, with the user id so two accounts on one browser do not share it). It is what the
   Add Card to List dialog and the mass panel start on. It is set when either adds to a list and by "Browse
   Cards" on a list page, follows a rename, and is dropped on delete. It is only a hint: never trust it for
   anything the API has not confirmed. **A card never shows a chip for a list it is not on.** There was a
   one-click chip naming the last list under every card; Brian had it removed on 2026-12-09 because a
   location pill only ever means "the card is here" and the chip broke that. Do not bring it back.
10. **How many of a card are on the list is a button in its row, not a stepper** (2026-12-12, option E of the
    fifth UX deck, `OnListControl.tsx`). The cell reads "2", "2 foil" or "1 + 1 foil" and a click opens
    Regular and Foils boxes (`DualQuantitySelector`, "Enable Foil Quantity?" included) in the card's
    panel (rule 25). The row used to carry a minus and a plus that only
    added more of the finish already there, so a bare "2" hid that it meant two regular copies and there
    was no way to ask for a foil from the row. Do not bring the inline stepper back. The row menu's
    "Quantity and printing" dialog uses the same boxes; it is where the printing is changed.
    **The boxes save by themselves** (`useSteppedValue`): each change shows at once, and after 400 ms
    the last value is saved, one save after another. Do not switch the buttons off while a save is
    running. Two earlier versions did, and both lost fast clicks. `saveEntry` in `ListDetailClient`
    resolves only after the save and the re-read. The row's text follows what is saved; the box shows
    the click. The two finishes save in turn, never together: the API reads a card and writes both
    numbers back, so two saves at once undo each other. The single-copy tick box is different on purpose: it follows the server (rule 6).
    **Taking the last copy off does not save a zero.** It closes the boxes and opens the same "Remove?"
    dialog as "Remove from list" in the row menu, by minus or by a typed 0. It only does so once the
    changes before it are saved, so a save still on its way cannot put the card back after it was
    removed. A fast run of clicks down to nothing shows 1, saves it, and then asks by itself
    (2026-12-20, `removeAsked` in `OnListBoxes`; it used to stop at 1 and wait for another click).
    Nothing is asked if a save failed, and another change forgets the request.
    **Each box has a spinner while it saves and a check once saved** (2026-12-20,
    `list-quantity-saving-<finish>`, `list-quantity-saved-<finish>`, `labelAdornments` on
    `DualQuantitySelector`), as the collection's boxes have. A field's label is in the page
    twice, so a test takes `.first()`. The list's spinner runs longer than the collection's on
    purpose: it covers the pause, the save and the re-read of the list (Brian: no fix needed). With one regular and one foil, taking
    one finish to none is an ordinary save.
    **A card is added as regular copies unless it only comes in foil**, on every way of adding:
    `quickAddQuantities` in the browser, and `resolveNamedCards` in the API for the add box's
    by-name add and for pasting. Mass add sends the numbers the owner typed.
    **A dialog or popover holding these boxes needs a paper with no elevation overlay**
    (`elevation: 0` or `backgroundImage: 'none'`), or the minus and plus look darker than the paper.

11. **Saving a shared list copies its link and closes the dialog** (`ShareListDialog`, `copyLink.ts`). The
    copy starts before the save returns, because Safari only allows a copy that starts inside the click.
    The local site is plain http and has no clipboard API, so `copyWhenReady` falls back to a selection
    copy. When every way of copying fails the dialog stays open with the link in it.
12. **The owner on their own share link gets a preview** (`SharedListClient` passes `ownerPreview`). Nothing
    can be marked from it, and on a surprise list the marks are left out there too. The page waits for the
    login check before drawing, so the owner never sees the visitor's buttons for a moment. This is the one
    place a client-side hide is right: the data is the owner's own, and logged out they are just a visitor.
13. **The Create List dialog starts on a kind** (the one made last, else a plain list) and is a form, so a
    name and Enter creates the list. A list made from the Add Card to List dialog comes back selected there.
    The kind cards are `ListKindCards`, drawn by Create List and by List settings, so a kind is
    described in the same words in both. User-facing text says "check" and "checked", never "tick"
    (Brian, 2026-12-12); code names and the API's `ticks` value keep the old word.
    A wishlist's finished cards are "acquired", never "got". List settings asks about tracking as
    one question in the kind's word ("When does a card count as acquired?") with a card per answer
    and a made-up sample row in each (`TrackingCards`, `trackingQuestion`).
14. **A list's grid is the Browse grid, not a second one.** `EntryGrid` draws `CardItem` inside
    `VirtualizedRowGallery` and reads the same display settings (card fields, cards per row, card size,
    price type), so a change on either page shows on both. Do not give the list its own tile or its own
    layout settings. What is list-only goes through two `CardItem` props: `footer` (the card's place on
    the list, the row menu and the card's note cut to two lines with the whole note on a click, in place
    of the "Add to..." row) and `setLabel`
    ("Any printing" in place of a set). `entryTile.ts` maps an entry to the tile: only the finishes on the
    list are priced, an any-printing card buys as its cheapest printing, and collection quantities are
    never passed, so no quantity boxes appear. For the owner the tile's label is a button
    (2026-12-12): it names each number ("Want 1 + 1 foil · Own 2", `ownerLabel`) and opens the card's
    one panel (rule 25). That is all the tile edits: there are no boxes on a list's tile, and no
    label reads "2 of 2", which Brian found ambiguous. A footer with the row's check box and
    collection count, and then the collection's boxes on the tile, were both tried that day and
    taken out. A finished card is not faded in the grid (Brian, 2026-12-12): its label turns green. The table or grid choice is its own setting (`listViewMode`,
    starts as table) and is not Browse's: a list is ticked off in the table. The table stays its own
    component because its columns are the list's.
    A plain list's quantity column is headed "On list" and its grid label reads "3 on list", never
    "Qty" or a bare number, so it is not taken for how many are owned (2026-12-12, option A of the
    second UX deck). A wishlist says "Want" and a trade list "Offering".
    Its name and thumbnail show the Browse table's larger picture on hover (`useCardPreviewEffect`),
    for the owner and for visitors, with a mouse only.
    A card's name and picture open it in the owner's collection (`/collections/<userId>/cards/...`) on
    the owner's page, and on Browse for everyone else, the owner's share link preview included
    (`entryCardUrl`).
15. **A list page adds cards itself** (`AddCardBox`, `PasteListDialog`, added 2026-12-09). The box adds one
    copy of the card picked and keeps the cursor in it. On a list whose default is any printing it offers
    each name once and adds through `POST /lists/:id/cards/by-name`, so the API picks the printing and the
    card joins the entry that is already there. A list that adds exact printings has a "Set" box
    beside it (2026-12-13, `list-add-set`): the search stays inside the chosen set, the box lists
    the set when nothing is typed, and the set stays chosen between adds. A list that takes any
    printing has no set box (Brian), since the API picks the printing there. The set box is
    `NestedSetPicker` (`src/components/sets`, tree in `src/utils/sets/nestSets.ts`): it opens on
    main sets only, newest first. A parent's arrow shows its children indented under it without
    choosing it, and typing shows a set under its parent with its children. It draws 100 main sets
    (or 100 rows of a search) and "Show more sets" under the last adds 100, as Jump to Set does;
    typing or closing goes back to 100. A set sits under `parentSetId`, or under `subsetGroupId` when it has no parent
    (the Secret Lair drops), and a group with nothing left under it is not listed. Picking a
    parent means that one set, not its children (Brian). It is built to be shared; edit cards
    still has its flat dropdown (Notion ticket). The box offers
    cards only when they answer what is in the two boxes now (`isCurrent`), never the last
    search's while a new one runs. It is 260px wide with the set box at 200, so the row fits one
    line at 1280 with the menu open. Pasting goes through the same endpoint: `pasteList.ts`
    only reads the lines ("4 Lightning Bolt", "1 Lightning Bolt (3ED) 162", "*F*" for foil), the API
    matches the names, and what it could not find is left in the box. The three ways to add sit in one row under an "Add cards"
    heading (2026-12-12, option A of the UX deck): the box, "or", "Find in My Collection" and "Paste a List",
    the two buttons styled alike. There is no info button: the third button says where it goes.
    "Find in My Collection" (was "Browse Cards", test id still `list-add-cards`) opens the owner's
    collection (`/collections/<userId>?contentType=cards`), not Browse (2026-12-12: Brian may remove
    Browse for logged-in users), and remembers this list as the one used last.
16. **The list's sort is the API's** (`listSort` in the display settings, `?sortBy=` and `?sortDirection=`
    on `GET /lists/:id`). The page never sorts. "Collector number" (by set, then number) and
    "Rarity" (rarest first) were added on 2026-12-14, for the owner and for visitors; the
    printout follows whichever sort the page is on and has no sort of its own. "Find on this list" (nine cards or more) only hides rows.
17. **Select is a mode of the table** (`list-select-toggle`). It adds a tick column and a bar with Copy to
    List, Move to List and Remove, which call the bulk endpoints with up to 500 card ids. On a list
    checked off by hand the bar also has "Mark as Acquired" and "Mark as Not Acquired" ("Traded" on
    a trade list; 2026-12-14, `POST /lists/:id/cards/done`). They act at once with no dialog, since
    the other button undoes it, and marking makes the same collection offer as a single check
    (rule 32), added up over the cards newly checked. There is no
    selecting in the grid. The bulk dialogs are drawn only while open, so a closing dialog never shows
    the emptied selection.
18. **A new wishlist reads the collection** (the API's default since 2026-12-09). `createTestList` sends
    `tracking: 'ticks'` for wishlists and trade lists because most list tests check cards off by hand; pass
    `tracking: 'collection'` to test the default. A plain list takes no tracking at all (rule 27). Turning gift marking on in the Share dialog turns
    "Cards I already have" on, as the API does.

19. **Adding a card to a list is the location flow** (`AddCardToListDialog`, `CardListsControl`, 2026-12-09).
    "Add to..." opens a two-item menu, Location or List, where the card can go in a location (your own
    collection, with or without a location made, since 2026-12-18: the location dialog can make one); everywhere else
    (Browse, the table's Lists column, card pages) it opens the dialog directly. The dialog is shaped like
    Add Card to Location on purpose: one list dropdown ending in "New list", the shared `DualQuantitySelector`
    boxes, Cancel and Add. Nothing is saved until Add. Choosing a list the card is on, or clicking its pill,
    makes it "Change Quantity on List" with a Save button, and none of either finish takes the card
    off. The words follow the action (Brian, 2026-12-13): adding reads "Add <card> to:" with
    boxes headed "How many to add", since the card is not on the list until Add; changing reads
    "<card> is on:" with boxes headed "On this list" and the kind's word, edged blue as on a list
    page. Under the boxes, the other lists the card is on ("Also on", or "Already on" with no
    list chosen), a row each with the amount; a click on a row moves the boxes to that list.
    The list the boxes are for is not repeated there. From "Add to..." it starts
    on the list used last unless the card is already on that one. A list pill has an X, as a location
    pill has (2026-12-18, `list-pill-remove`): it asks "Remove <card> from <list>?" and then takes the
    card off. The "+N more" pill has none. The chip itself can be hidden from the gear (`cardAddToIsVisible`,
    the '"Add to..." button' switch, on by default); the pills stay. The older popover with a tick and two
    steppers per list (`ListPicker`) is gone.
20. **"Enable Foil Quantity?" works for lists as it does for locations and collection quantities.** The
    prompt lives in `DualQuantitySelector`. After the owner says yes the dialog sends `allowAnyFinish: true`
    on `PUT /lists/:id/cards/:cardId`, the only list endpoint that takes it. Once a list holds that finish
    the API lets it go up without the flag, so the list page's plus button keeps working.
21. **Anyone with the link can mark a gift as bought; only the browser that marked it can undo it**
    (`giftMarker.ts`, 2026-12-09). A visitor has no account, so on its first mark the browser makes up a
    marker id and a secret and keeps them in localStorage (`mtgcb_gift_marker`). The id goes on the shared
    list read as `?marker=` and the API answers with `myBoughtReg`/`myBoughtFoil` on the cards this browser
    marked. The secret goes only to `/api/lists/gift-mark`, with a mark or an undo. Undo is drawn only for
    the visitor's own marks and sends only their own count; the API refuses anyone else, so this is not a
    client-side hide. The marker is made with `crypto.getRandomValues`, because `crypto.subtle` and
    `randomUUID` are missing on the plain http local site. A visitor who cleared their browser or changed
    device cannot undo. The owner can, once they can see the
    marks (`list.boughtRevealed`): "Unmark" beside "Someone marked 1 as bought" in the table row
    (`list-entry-clear-bought`, added 2026-12-13 because Brian did not find it in the menu) or
    "Unmark as bought" in the row menu, which is the way in the grid. Both ask first and take
    off every mark on the card.
    **The owner is told which finish was marked** (2026-12-20, `finishText`): the row and the
    tile read "Someone marked 1 foil as bought" and the Unmark dialog "Marked as bought: 1 foil."
    (`entry-clear-bought-amount`). A bare "1" did not say. The gift notice is the count only:
    "Buying any more may result in duplicates." was taken out, since Buy skips bought copies.
    **With more than one copy left, "Mark as bought" asks how many and in which finish**
    (2026-12-13, `MarkBoughtDialog`): a box per finish that still has copies, up to what is
    left, starting on one. The last copy is marked by the click. It used to mark one copy per
    click, regular first, and said so nowhere. Undo still takes back all of the visitor's own
    marks on the card at once. The API takes any delta and clamps it to what is left.
22. **A card on a list has a priority, and a list has an order of the owner's own** (2026-12-09,
    `listOrder.ts`, `PriorityTag.tsx`). Priority is High, Medium, Low or none: set from the row menu or
    by clicking the tag, shown to visitors, and a sort ("Priority"). The tag is a boxed `Tag` with
    `soft` (2026-12-13): a tinted box, red, amber or grey, with plain grey words, so a column
    of them does not shout. Do not go back to coloured words. "My order" is another sort
    (`listSort: 'manual'`). Only while it is chosen do the table's rows get a drag handle (dnd-kit:
    mouse, touch and keyboard) and the row menu its four moves, which is also how a card is moved in
    the grid. There is no dragging in the grid, while selecting, or in any other sort.
    **A move is "put this card before that one", never an index**, and `planMove` works out both what
    the screen shows and what the API is told from the same rule. That matters because the cards on
    screen are often part of the list (a ticked list's two tables, "Find on this list"): a card
    dropped last among them goes after the card above it, not to the end of the whole list. The new
    order shows at once (`pendingOrder`) and the moves save one after another. Do not sort or
    renumber in the browser.
23. **A visitor can sort a list too** (2026-12-10, `visitorSort.ts`, the dropdown in `VisitorListView`),
    on a share link. Until they pick, the page asks for no sort and the API
    chooses: the owner's own order once the owner has made one, otherwise by priority. The API says
    which in `list.defaultSort`, and that is what the dropdown shows. Price orders are offered only
    where the owner shares prices; the API ignores a price sort otherwise, since the order alone
    would give the prices away. The choice lasts for the visit and is kept outside the component
    (a module-level map keyed by list), because the page is drawn from scratch when the window
    crosses the phone width. It is not the owner's `listSort` setting.

24. **A list that counts the collection can change it** (2026-12-12). A list set to "When it is in my
    collection", and any trade list (`showsOwned` in `listMath.ts`), has an "In my collection" column in
    the table (under the card's name on a phone) reading "2 + 1 foil". A click opens the card's panel
    (rule 25), whose second half holds the collection's own `EditableCardQuantity` boxes, "Enable Foil
    Quantity?" included. A collection save invalidates the `Lists` tag so the list is read again. An
    any-printing card is every printing added together, so it shows the total as a link to the card
    and its half of the panel has no boxes. Owner only.

25. **A card on a list page has one panel, with the list's number and the collection's number in
    two named halves** (2026-12-12, option C of the seventh UX deck, `OnListPopover` in
    `OnListControl.tsx`). The two numbers are different things that take the same Regular and Foils
    boxes, and opened one at a time they were taken for each other. So they are never opened apart:
    "On this list" (blue edge, with the kind's word) sits above "In my collection" (green edge), and
    a row or tile has one pencil, on the list's number. Do not give the collection its own popover or
    its own pencil again, and do not draw collection boxes in a row or on a list's tile. A list that
    does not count the collection (a plain list, a wishlist checked off by hand) has the list's
    boxes and, under them, what is owned to read only: "In my collection", the number and "Go to
    card page" (`list-owned-line`, 2026-12-12). Brian worried the list's boxes would be taken for
    the collection's when only one number was on screen. No boxes there, and nothing about the
    collection in that list's rows or tiles. The API already sends the owner's counts on every list. The panel is placed by screen position,
    not anchored to the button, because owning enough moves the row to the finished table while it
    is open. Its paper has no elevation overlay. The collection's boxes are sized to match the
    list's there (`SAME_SIZE_AS_LIST_BOXES`): on a tile they are narrower and centred, and Brian
    noticed the mismatch at once.

26. **A list checked off by hand has one checkbox per card** (2026-12-12, `TrackCell.tsx`, test id
    `list-entry-tick`). A card is done or it is not: checking it saves `doneReg` and `doneFoil` as
    the full amounts in one save, unchecking saves both as 0. There used to be a box or a "1 of 4"
    count with a minus and plus for each finish; Brian had it removed. Do not split it by finish
    or by copy again. A card left partly checked by the API shows as not done.

27. **A list's kind decides how it keeps track** (2026-12-12, option C of the eighth UX deck,
    `trackingFor` in `listText.ts`, mirroring the API's). A plain list never does: cards, amounts and
    notes, no checkbox, no collection column, no progress, and no sentence about counting in its
    summary. A trade list always has the one "Traded" checkbox and shows what you own. Only a
    wishlist is asked "When does a card count as acquired?", with two answers: in my collection
    (the default) or checked off. "Never" is not an answer; that is a plain list. Every kind used
    to take every answer, and Brian cut it down after a favorites list ended up with checkboxes.
    List settings shows the question for a wishlist and nothing about tracking for the other two
    (a line of text there, and "What you checked off is kept", were removed on 2026-12-17:
    Brian found them noise). The summary box has only the numbers: a sentence there about how the
    list counts, with a "Change" link, was removed on 2026-12-13 (Brian), since Settings says it. The API
    refuses any other pairing. Do not add a tracking choice to plain or trade lists; a to-do style
    list, if it is ever wanted, would be its own kind.

28. **An any-printing card is drawn as its cheapest printing, and its printing is picked from a
    dropdown** (2026-12-12). `entryImageId` gives the picture in the table, the hover preview and
    the grid (`CardItem`'s `imageId`), and `entryCardUrl` opens that same printing, so what is
    shown, priced, linked and bought are one printing. Underneath, an any-printing card still has
    the card id it was added as, which the owner never chose when adding by name. So nothing on
    the page may name that printing: the "Quantity and printing" dialog used to offer "This exact
    printing (that set)" and Brian found it confusing. It is now one dropdown, "Any printing" and
    then every printing of the card with its price (`GET /lists/:id/cards/:cardId/printings`),
    with the chosen printing's picture beside it. Picking a printing pins the card to it through
    `PUT /lists/:id/cards/:cardId/printing`, which changes the card's id on the list and keeps
    its amounts, checks, note, priority, place and gift marks. A printing already on the list is
    marked "Already on this list" and saving joins the two. The dialog saves the amounts first
    and pins second, both against the old card id.
    The dropdown is a type-to-find box (`Autocomplete`), not a plain select: a basic land has
    close to 800 printings. The endpoint sends them all in one response, with no paging, and the
    box draws the first 100 and says "N printings. Type a set name to find one." Its `value` is
    memoised on purpose: the box resets its text whenever `value` changes identity, which wiped
    what was being typed when the printings arrived.

29. **A pasted set code that does not settle on one printing is asked about, never guessed**
    (2026-12-12, `PasteChoices.tsx`, `pasteChoices.ts`). A code is matched against MTG CB's set
    code and TCGplayer's; other tools mostly write Scryfall's, which we do not store, and 368 of
    our codes are shared by more than one set (a set and its promos, every Secret Lair under
    SLD). When the card exists but the code names none of its printings, or several, the API
    adds nothing for that line and sends it back in `choices`. Paste a List shows each with a
    type-to-find box of the card's printings (`GET /lists/:id/printings/:cardId`), "Any
    printing" first and the ones that matched the code next. A shared code starts on the oldest
    match, which is the set itself; a code that named nothing starts empty. The pick is sent
    back as `cardId` on the same by-name endpoint. A line with nothing picked is left out.
    Only a card name that matches nothing is "not found" and stays in the text box.

30. **A list holds up to 500 different cards** (2026-12-13, Brian's call after measuring: the
    table draws every row and a 2,000 card list took seconds per click). The API enforces it and
    its message is what the toast or dialog shows; the page adds nothing of its own except a
    count beside "Add cards" from 450 up ("· 487 of 500") and a note when the list is full
    (`list-size-near`, `list-size-full`). Cards already on a full list can still be changed. Do
    not raise the limit without measuring again: the table is virtualized now (rule 41), but
    the API's side and the re-read after every save still grow with the list.

31. **A list link has a preview, and it is read as a visitor** (2026-12-13, `src/app/api/og/list/route.tsx`,
    `src/utils/seo/listPreview.ts`, `listPageMetadata.ts`). Only `/lists/shared/[token]` has
    `generateMetadata`; the picture is `/api/og/list?token=`. It reads the API's shared endpoint
    with no login, so the title,
    description and picture hold only what a visitor is sent: prices and progress only where the
    owner shares them, and never a gift list's bought marks. A link to a list made private again, a
    replaced link and a token that names nothing get the "Private List" picture and the plain
    "Lists" title. `/lists/[listId]` has only `noindex` and the "Lists" title, for every list, and
    the picture route refuses a list id (public lists were removed on 2026-12-17).
    Do not read the owner's endpoint there. The picture draws up to six cards in the visitor's
    order, the sixth slot becoming "+N more". List pages carry `noindex`. Tests:
    `src/utils/seo/__tests__/listPreview.test.ts`, `tests/lists/list-preview.e2e.test.ts`.

32. **Checking a card off offers to change the collection, and only offers** (2026-12-13,
    `collectionOffer.ts`, `offerCollectionChange` in `ListDetailClient`). "Acquired" on a wishlist
    checked off by hand shows a toast with "Add 2 to my collection"; "Traded" on a trade list shows
    "Take 2 out of my collection", never more than the owner holds. The button sends the
    collection an increment, for the copies the check newly covers only (the amount less what
    was checked before: a card checked at 2, raised to 3 and checked again offers 1). Nothing changes unless it is clicked, and it goes away after ten
    seconds, or when its X is clicked (`list-collection-offer-dismiss`; a toast's own action replaces
    the site's X, so the offer draws one). No offer on unchecking, on an any-printing card (which printing was it?), or on a
    traded card the owner has none of. Tests: `tests/lists/list-check-collection.e2e.test.ts`.
    **The row's "You have N in your collection. Check it off?" shows only when every wanted copy
    is owned, in each finish** (2026-12-20, `ownsAllWanted`, `list-entry-can-check`). Owning 2
    of 4 wanted used to show it. The offer above is unchanged on purpose: a hand-checked list
    can be on top of what is already owned (Brian).

33. **A gift mark goes away when the gift arrives** (2026-12-13, API only: its CLAUDE.md rule 3a).
    When the owner's count of a marked card goes up, by the collection or by checking it off,
    the API takes that many marks off, oldest first. The page does nothing for this: it shows
    the marks the API sends. A visitor's "Undo" disappears with their mark.

34. **A visitor's row says what is left to get and names the finish; the rest is behind a click**
    (2026-12-14, `finishText`, `FinishAmount` and `VisitorBreakdown` in `EntryTable`). The number
    is the copies nobody has yet ("2 regular"), less what the owner has and, on a gift list, what
    is marked as bought. A bare "1" did not say regular or foil, and a big "4" was read as four
    to buy when the owner already had two. The amount first asked for, what the owner has and
    what is bought were small lines under the number; Brian had them moved behind an info button
    (`list-entry-detail`), which opens a popover with Wanted, Already has (or "Already acquired"),
    Bought and Left to get (`list-entry-wanted`, `-had`, `-bought`, `-left`). No button when there
    is nothing to explain. Do not put those lines back in the row. The owner's own rows keep the
    short form ("2", "1 + 1 foil").

35. **Someone else's wishlist says "Wants", your own says "Want"** (2026-12-14, `quantityWord`).
    The visitor's column heading reads as "Manath wants". The owner's page, panel and tile labels
    keep "Want". Trade and plain lists read the same for both.

36. **A card's note is in the theme's secondary colour** (2026-12-14, `NOTE_COLOR`), in the table
    and on a tile, for the owner and for visitors. Grey was easy to miss (Brian). Green, amber,
    red and blue already mean something in a row, so do not move it to one of those.

37. **Fixes from Brian's walk through every kind of list** (2026-12-17, tests in
    `tests/lists/list-walk-fixes.e2e.test.ts`):
    - **The add box only searches for what was typed.** MUI calls `onInputChange` with
      `'selectOption'` and the picked card's name when an option is picked. Taking that as typing
      left the box on "Searching" after one add with a set chosen. `AddCardBox` acts on `'input'`
      and `'clear'` only.
    - **A printing picker keys its options by card id** (`getOptionKey`). Two printings can share
      a set and a collector number, and the label is not unique.
    - **"Mark as bought" stays off until the list has been read again**, and its dialog takes its
      amounts from the list as it is now (`markAskCardId` in `VisitorListView`). A fast second
      click used to ask about a copy that was already marked.
    - **A printing with a name of its own shows both**: "Ragavan, Nimble Pilferer (Zidane Tribal)"
      (`entryName`), in the table, on the tile and on paper, as edit cards does. Only for an
      exact printing; the API sends no `flavorName` for any printing. Left alone when the card's
      name already holds it.
    - **The table has a Rarity column** after the card (`rarityText`, wide screens only, a dash
      for any printing), for the owner and for visitors.
    - **A visitor's "Each" is the finishes still left.** One regular and one foil wanted with the
      foil acquired shows the regular price only. The owner's row prices everything on the list.
    - **A row menu has "Move to another list"** beside "Copy to another list" (`CopyEntryDialog`
      with `move`, the bulk copy endpoint with one card id). Removing a card shows "Removed
      <card>".
    - **The acquired checkboxes are off while selecting** (`TrackCell` `disabled`), so a click
      meant to select a row cannot check it off.
    - **Buy warns on a gift list whose marks are hidden from the owner**
      (`buy-list-hidden-marks`): they may be buying what someone already bought.
    - **"Any printing" is the cheapest printing you can play with.** Gold-bordered printings
      (World Championship decks, collector sets) and oversized ones are passed over for the
      price, the picture and the link unless the card has nothing else with a price. The API
      decides (`playable` on each printing; its CLAUDE.md rule 5a) and `cheapestPrinting` in
      `printings.ts` mirrors it for the printing dialog. Every printing can still be picked.

38. **"Quantity and printing" is drawn like the card's panel** (2026-12-17, `EntryQuantityDialog`).
    Brian liked the table's panel better than the plain dialog the grid led to: colour and a clear
    line between what is on the list and what is in the collection. The dialog now has the same
    two halves (`PanelHalf`): "On this list" with the kind's word and the boxes under a blue edge,
    then "In my collection" under a green one, with the count and "Go to card page", to read only.
    Its title is the card and its printing. The printing dropdown sits under both. Test in
    `list-walk-fixes`; `tests/manual/lists/quantity-dialog.e2e.test.ts` takes pictures of both.

39. **Built from Brian's picks on 2026-12-18** (two mock-up decks; tests in
    `tests/lists/list-triage-builds.e2e.test.ts`, pictures from
    `tests/manual/lists/triage-builds.e2e.test.ts`):
    - **A partly bought gift card is in both of a visitor's tables.** "Still wanted" has the copies
      left and "Mark as bought"; "Already bought" has the copies bought (column headed "Bought"),
      the "Bought" or "Bought by you" tag and "Undo". `EntryTable`'s `boughtSection` prop draws
      the second. One row used to hold both buttons and squeezed them. Do not put "Undo" back
      beside "Mark as bought". A test that finds a row by card id on a gift list must name the
      table, since the card can be in both.
    - **A grid tile on a list checked off by hand has a status button** (`list-entry-tile-status`):
      a small "Mark as acquired" outlined, then "Acquired" filled green; "Traded" on a trade
      list. On these tiles the pill is the amount only ("Want 2", `amountLabel`) and never turns
      green, so "Acquired" is said once (Brian's option 1, 2026-12-18; this overrides rule 14's
      green label there). It
      calls the same `handleTick` as the table's checkbox, so it follows the server and makes
      the same collection offer (rule 32). This replaces what rule 14 says about the tile never
      checking a card off. Hovering the finished button shows a tooltip, "Click to set back to
      still wanted" ("up for trade" on a trade list; 2026-12-20, test id `<button id>-hint`).
      It is a real `Tooltip`, which is fine here: the info-icon rule is about info icons. The checkbox that was tried on 2026-12-12 stays out: Brian found it
      ugly and asked for a status button. Not on a list that reads the collection, a plain
      list, or a visitor's tiles.
    - **Create List asks a wishlist how it keeps track** (`create-list-tracking`): the same
      `TrackingCards` as List settings, open, starting on "When it is in my collection". Brian
      did not want to open Settings after creating a list to find out. A plain list and a trade
      list show nothing more, and `trackingFor` decides what is sent. This replaces the part of
      rule 13 and rule 27 that kept the question out of the dialog.
    - **An empty list has the Goals and Locations panel** (`list-empty`): a heading and one
      sentence, and no button. Brian did not want "Find in My Collection" there (he is unsure
      about that button's flow in general; it is a talk item). A find with no match
      (`list-find-empty`) names what was typed and has a "Clear" button. A visitor's empty list
      keeps the plain line in `EntryTable`.

40. **On a phone a list's table is stacked rows** (2026-12-18, direction A of the phone deck,
    `PHONE_ROWS` in `EntryTable`, tests in `tests/lists/list-phone.e2e.test.ts`, pictures from
    `tests/manual/lists/phone-audit.e2e.test.ts`). Under 600px the table has no column headings
    and each row is a block: picture, then name, set, priority and note, then the amount and
    price on one line, then the row's action at full size. It is the same markup laid out by
    CSS grid (cells carry `row-image`, `row-card`, `row-amount`, `row-action`, `row-menu`,
    `row-lead`; `wide-only` cells are hidden), so there is one row to keep right. Do not go
    back to columns on a phone: the name got 115px, "Mark as bought" wrapped to three lines
    and the table was wider than the screen.
    - With no heading, the owner's amount says what it is: "Want 2", "Offering 1"
      (`OnListControl` reads `useIsPhone`). It is not a hidden span, since tests read the text.
    - A list checked off by hand has the grid's status button in place of the checkbox
      (`StatusButton` in `TrackCell.tsx`, test id `list-entry-tick-status`; `list-entry-tick` is
      the checkbox on wider screens). The grid tile draws the same component.
    - A visitor's "Buy" and "Mark as bought" share one line; "Mark as bought" takes the rest of it.
    - The picture stays while selecting or dragging. The menu and the select box are 44px targets.
    - The grid is still offered on a phone, one or two across by the shared setting.
    - **Visitors have the table or grid switch too** (`VisitorListView`, the same `listViewMode`
      setting and the same `EntryGrid`). A visitor's tile has the row's words and buttons:
      `visitorTileLabel` ("Wants 2 regular", "Bought 1 regular") and `VisitorAction` with
      `stacked`, so "Buy" sits over "Mark as bought". A gift list has two grids as it has two
      tables (`list-entry-grid`, `list-entry-grid-bought`). No prices on a tile where the owner
      shares none (`showPrices`). The display settings gear shows in the grid only.
    - **The owner's page top is short on a phone** (`useIsPhone` in `ListDetailClient`): Print and
      Settings are icons (`compact`, with `aria-label`s), the numbers sit side by side, and the
      three ways to add are behind one "Add cards" button (`list-add-toggle`), open by itself
      only while the list is empty. The add row stays in the page, hidden, so its test ids are
      the same. The first card starts on the first screen; it used to be about 870px down.

41. **A long list draws only the rows near the screen** (2026-12-18, `EntryTable`, tests in
    `tests/lists/list-long.e2e.test.ts`, numbers from `tests/manual/lists/scale-500.e2e.test.ts`,
    pictures from `tests/manual/lists/long-list.e2e.test.ts`). On the dev server a 500-card list
    took 2.0s to check a card, 0.7s to open the panel and 0.85s to enter Select, with 14,200
    elements in the page. It now takes 0.9s, 0.1s and 0.15s with about 2,000, the same as a
    50-card list. Two changes did it:
    - **A row's cells are a remembered component** (`EntryCells`, `memo`). It is drawn again
      only when its own card changes or the table's shape does. For that to hold, what it is
      handed must be the same between draws: `listView` (the list's own fields, not the list,
      which is a new object on every re-read), `view` (the table's flags) and `actions`
      (stable functions that call the newest handlers through a ref; a handler is passed on
      only where the table was given one, since its absence is how a row knows what to
      offer). Do not hand `EntryCells` the `list`, an inline function or a new object.
    - **From `VIRTUAL_FROM` (100) cards a table is `TableVirtuoso`**, scrolling with the window
      as the Browse table does, with 1,500px drawn above and below the screen and 3,000px in
      "My order". It uses the short table's own parts (`VIRTUAL_PARTS`), so the rows, test
      ids and the phone layout are the same. A shorter table draws every row, so the
      browser's own find reaches every card. "Find on this list" can take a long list under
      100, and it then becomes a short table.
    Things that are easy to break:
    - **A test must not expect a row far down a long list to be in the page.** Scroll to it.
      `list-select-all` and the bulk actions work on every card, drawn or not.
    - **Dragging in a long list has a copy that follows the pointer** (`DragOverlay`,
      `list-entry-drag-copy`), because the row picked up stops being drawn once the page has
      scrolled far enough. The dragged card is kept from the start of the drag (`dragged`).
      A short list drags the row itself, as before. A row can only be dropped on a row that
      is drawn, which is what the deeper margin in "My order" is for.
    - **The column widths are automatic, not fixed.** Fixed widths were tried: with seven sized
      columns and the side menu open the card's name got about 130px. Every column but the
      card's has a width that fits its content, so the columns do not move while scrolling.
      If a new column's content can outgrow its heading's width, the test that compares the
      heading's widths at the top, middle and end of a list will say so.
    - **The heading is not stuck to the top of the screen** (the select bar is).
    - **The phone rules name the card rows** (`tr[data-testid="list-entry-row"]`). The table
      library adds spacer rows of its own, and padding on those makes the page jump.
    - **A phone has "Select all" while selecting**: the one heading line that stays
      (`head-select`, `is-selecting`). The stacked layout hid it with the other headings
      until a test on a long list found it missing.
    - The grid was already virtualized (`VirtualizedRowGallery`).

42. **What is left and what is finished are two tabs** (2026-12-18, option B of the finished-cards
    deck, `ListTabs.tsx`). Brian's note: on a 500-card trade list the Traded section was a long
    scroll away at the bottom. Finished cards used to be a second table under the first on a
    list checked off by hand, mixed into the one table on a list that reads the collection,
    and always mixed in the grid. Now every list that keeps track has "Still wanted · 463" and
    "Acquired · 37" ("Up for trade" and "Traded" on a trade list) over the cards, in the table
    and the grid, and one group is on screen at a time. A visitor's gift list has the same
    control for "Still wanted" and "Already bought". Do not put the second table back.
    - No tabs until a card is finished (or bought). A tab with no cards is off, and when
      everything is finished the page shows the finished tab (`shownTab`).
    - The counts are cards, after "Find on this list".
    - The tab is not remembered: a list opens on what is left.
    - Switching tabs clears a selection, so a bulk action never reaches cards off screen.
    - The finished tab's table keeps the test id `list-entry-table-done` (a visitor's:
      `list-entry-table-bought`, grid `list-entry-grid-bought`), but it is only in the page
      while its tab is. A test clicks `list-tab-done` first. `list-done-heading` is gone.
    - This replaces what rules 14, 26 and 39 say about a finished card's place: it leaves the
      first table or grid for the other tab on every tracked list, the collection-reading one
      included. The words on the tabs are a draft for Brian.

43. **"Quantity and printing" saves as it is changed** (2026-12-18, option B of the dialog deck,
    `EntryQuantityDialog`). This replaces rule 38's read-only collection half and the Save and
    Cancel buttons. The dialog draws the panel's own two halves (`CardPanelHalves` in
    `OnListControl.tsx`, shared with `OnListPopover`), so the list's boxes and, on a list that
    counts the collection, the collection's boxes save by themselves exactly as in the panel
    (rules 10, 24 and 25). The one button is "Done" (`entry-quantity-done`), which only closes.
    - **Only the printing asks first.** Picking another printing shows "Change to <printing>?"
      with "Cancel" and "Change printing" (`entry-printing-confirm`, `-ask`, `-cancel`,
      `-apply`). It can join the card to another entry, so it is never done on a pick alone.
      Closing with the question still up changes nothing.
    - **The dialog stays open after a printing change** and follows the card to its new id
      (`cardId` state; `kept` is the last entry read, drawn while the list is read again).
      It reads the card from the list as it is now (`entries`), not from the entry it was
      opened with.
    - **Taking the last copy off closes the dialog and asks "Remove?"**, as the panel does.
      There is no zero to save and no "Remove" button in the dialog.
    - An any-printing card's collection half is the total and a link, as in the panel.
    - Do not give this dialog its own boxes or its own save again: change `CardPanelHalves`
      and both places follow. Tests: `lists.e2e` (printing), `list-owned` (collection boxes).

44. **A list page has no button to the collection** (2026-12-18, Brian). "Find in My Collection"
    (test id `list-add-cards`) is gone: it left the list, and nothing on the collection page said
    why or led back. The add row is the box, "or" and "Paste a List". An info button beside the
    "Add cards" heading (`list-add-info`, a click Popover) says: You can also add cards while
    browsing the site. Use "Add to..." under any card. This replaces what rules 9 and 15 say
    about that button, so the last list is now set only by adding to a list. Do not bring the
    button back without something on the collection page that names the list and leads back.

45. **A card's panel has the collection's boxes on every list, a plain list included** (Brian,
    2026-12-20; `panelEditsOwned` is always true now, and the read-only `list-owned-line` this
    rule and rule 25 describe is no longer drawn). An any-printing card is the one case
    without boxes: the total across every printing and a link (`list-owned-any`). The rest of
    this rule is the 2026-12-18 wording, when a plain list only read the count.
    A card's panel has the collection's boxes on every wishlist and trade list (2026-12-18, Brian,
    `panelEditsOwned` in `listMath.ts`). A wishlist checked off by hand used to show the collection
    to read only (rule 25's `list-owned-line`); Brian found "On this list · Want" over the first
    half enough to tell the two apart. The panel and the "Quantity and printing" dialog both follow
    it. A plain list still only reads the count, since its first half has no such word. The table's
    "In my collection" column is unchanged (`showsOwned`): a hand-checked wishlist has none. A test
    that reads the panel's Regular or Foils box must name the half (`list-quantity-boxes`), because
    there are now two of each.

46. **A list is sorted by a "Sort" box and an "Order" box** (2026-12-18, `sortFields.ts`,
    `ListSortControls.tsx`, drawn by the owner's page and a visitor's). Every field runs both ways
    except "My order", whose Order box is off. The fields are Name, Set and collector number,
    Rarity, Priority, My order, Price and Date added; picking a field starts it the way it always
    ran (A to Z, rarest, most wanted, dearest and newest first). What is stored is still one word
    (`listSort`): the field alone, or the field and a direction when it is not the usual one
    ("name-desc"), and always for price and date ("price-desc", "added-asc"), which were saved
    that way before. Test ids: `list-sort-<field>`, `list-sort-order`, `list-sort-order-asc`.
    This replaces the paired options in rules 16 and 23 ("Price, high to low", "Newest added").
    - "Set and collector number" is by set, then number, on purpose: by number alone every set's
      number 1 would sit together.
    - **A row says "Added Dec 12, 2026" only while the list is sorted by date added**
      (`list-entry-added`, `showAdded` on `EntryTable`, in the table for the owner and visitors).
      Not in the grid.
    - On a phone the two boxes have a line of their own. Beside the other buttons the Sort box
      was 25px wide.

47. **The lists page is paged, found, filtered and sorted by the API** (2026-12-18, `ListsClient`,
    `useListsIndex.ts`, `GET /lists/page`, tests in `tests/lists/lists-index.e2e.test.ts`). The
    page sends the page size, offset, sort, direction, the find box's text and the kind, and draws
    what comes back. Do not filter or sort the lists in the browser.
    - Page sizes are 9, 18, 36 and 72, starting on 9, as the goals page does (Brian, 2026-12-20).
      The size and the sort are remembered (localStorage `mtgcb-lists-index`); the page number,
      find box and type are not. A stored size from the old set (12, 24, 48, 96) falls back to 9.
    - **Paging shows from 10 lists** (more than the smallest page), the find box and type filter
      from the first list (Brian, 2026-12-20; they used to wait for 9), and the Sort and Order
      boxes from 2. Sort is Name or Last edited; a new field starts the way it usually runs.
    - A test that types in the find box waits for the search's own response before it clicks
      anything: the box goes back to page one a moment after typing stops.
    - "No lists yet" is for someone with no lists (`totalLists`). A find or kind with no match
      is `lists-none-found` with a "Clear" button.
    - **Each card has Share, Settings and Delete buttons** (`list-card-share`, `-settings`,
      `-delete`), as a goal's box has. Share and Settings are the list page's own dialogs.
      Delete is `DeleteListDialog`, which asks in the words List settings uses.
    - Deleting the last list on the last page steps back a page.
    - **`useGetListsQuery` is for dropdowns and has no totals** (`?summary=false`, type `List[]`).
      Anything that needs a list's totals reads `useGetListsPageQuery` or the list itself.
      `getTestLists` in the test helpers asks the same way.
    - A test on this page finds its own lists with the find box first: local user 1337 can hold
      other lists, and a list past the first page is not in the page.

48. **A list's total names its price** (2026-12-18, `priceTypeText`, test id `list-price-type`). The
    owner's money figure reads "Cost to buy · Market price"; a visitor's total is followed by
    "(Market price)". A visitor's prices are in their own browser's price type, not the owner's.
    The visitor's gear shows in the table too, where it holds only the price type, and only on a
    list that shares prices. In the grid it always shows, for the tile settings.
    **A price of another type has an info button** (2026-12-20, Brian, `PriceFallbackInfo.tsx`,
    `list-entry-price-info`). The API falls back to another price type when a card has none of
    the type chosen and names it in `priceRegType`. The table's "Each" (and the phone's price
    line) draws the button, a click Popover: "Market price is not available. Showing low price
    instead." The grid needs nothing of its own: `tilePrices` puts the regular price under the
    type it came from and `CardPrice` draws its usual button. This replaces what `entryTile.ts`
    used to say about the tile never claiming a fallback. Foil prices are not flagged, as on the
    card pages. Test: `tests/lists/list-price-fallback.e2e.test.ts`.

49. **Wording Brian set on 2026-12-19** (his marks on the string sheet). Where an older rule above quotes
    other words, these are the current ones: the manual sort is labelled "My custom order"; the
    types are "Plain List", "Wishlist" and "Trade List", and the word shown to users is "type", not
    "kind" (code names keep `kind`); the Buy button reads "Buy All N" on every list; a full list
    says "This list is full. A list holds up to 500 cards."; a gift list's link preview has no
    "Mark what you buy" sentence; load errors end "Try again later."; lists write "TCGPlayer" until
    the sitewide spelling ticket is done. `TRACKING_LABEL` and `TRACKING_HELP` have no `off` entry,
    since a list that keeps no track is never asked.
    **Capitals** (same day, from the wording deck): every word is capitalized in a dialog's title,
    the list type names and a dropdown's "New …" option ("List Settings", "Print This List",
    "Print a Checklist", "New List", "New Location", "List Type" over the type cards). Only the
    first word in row menu items, headings inside a page, captions, notices, toasts and sentences
    ("Add a note", "Copy to another list", "Add cards"). **Bought or acquired**: what a visitor
    did on a gift list is "bought", the owner's own progress is "acquired", and nothing says
    "purchased" ("to avoid duplicates.", "What they bought is hidden from you by default.").
    **A gift list has two pills, not three** (2026-12-20, `ListTags`): "Wishlist" and "Shared
    link as gift list". The green "Gift list" pill (`list-gift-tag`) is only on a visitor's
    page, where it stands alone: no "Wishlist" pill beside it and no visibility pill.

50. **The Share dialog asks a wishlist "Who is the link for?"** (2026-12-20, `LinkForCard` in
    `ShareListDialog`). Two cards under the link, before "What they see": "Trading or Selling"
    (`share-list-for-open`, the start) and "Gift List" (`share-list-for-gift`), which is what makes
    a gift list. The surprise switch shows under the cards when "Gift List" is picked. This replaces
    the "Convert wishlist to gift list" switch (`share-list-gift`, gone) that older rules name.
    Do not make every shared wishlist a gift list: anyone with the link can mark a card as
    bought, so a want list posted in public must not offer it. Only a wishlist shared by link
    is asked. The dialog has no note about what stays private: both were removed the same
    day (Brian), so do not add one.

51. **An any-printing card takes any finish some printing of it comes in** (2026-12-20, API). It is
    held under one printing the owner never chose, and that printing's finishes do not limit it:
    the API sends `canBeFoil`/`canBeNonFoil` for the name, not the held printing, and a pasted
    or added foil joins the row that is there ("2 + 2 foil"). Never two any-printing rows for
    one name. Test: `list-page-tools.e2e`, "a foil line joins the any-printing card already there".
    Its name is the card's own name too (the API sends `pureName` as `name`), never the held
    printing's ("Sol Ring (Retro Frame) (Love Your LGS 2026)"). Test in `list-walk-fixes`.

52. **Search Options has a "List" filter: only cards on one of your own lists** (2026-12-20,
    `src/features/browse/ListSelector.tsx`, test ids `list-filter-selector`, `list-filter-select`,
    `list-filter-option-<id>`). It sits under the location filter, in the cards view, on your
    own collection only (Brian): not on Browse and not on someone else's collection. The
    location filter is different there: a visitor to a collection they may see is offered the
    owner's locations. The state is `selectedListId`, built like the location's: written to both
    views' params, in the URL as `listId` (cards mode), in sessionStorage and in
    `SHARED_CROSS_VIEW_FIELDS`. Picking a list resets the other filters and keeps the goal and
    location; a goal or location change keeps the list (`preserveList` on `resetSearch`);
    "Reset Search" clears it. `useCardData` sends `listId` only on your own collection, and
    `collectionContextFilter` strips it outside a collection, as it does the location. A
    list id that is not one of the user's lists (someone else's link, a deleted list) is
    dropped by the selector once the lists are read. Its last option, "Create new list", goes to `/lists?new=1`, which
    opens Create List on the lists page and takes the mark out of the address. The summary
    line ends "on list". The API matches the exact card ids
    on the list (its CLAUDE.md lists rule 19). Tests: `tests/lists/list-filter.e2e.test.ts`,
    pictures from `tests/manual/browse/list-filter.e2e.test.ts`.

**Videos of the whole feature** are recorded by `tests/manual/lists/walkthrough-video.e2e.test.ts` (2026-12-18):
one clip per flow, a yellow dot for the pointer. Set `WALK_OUT` to a folder outside `test-results`, which
Playwright empties at the start of every run. Its lists have ordinary names and are deleted by id.

List tests create their lists through `tests/utils/lists.ts` (names start with `E2E `) as local user 1337 and
delete them afterwards. Each file passes its own marker to `deleteTestLists` so files running at the same time
do not delete each other's lists.

### Printing (2026-12-14)

Printing is the browser's own print window, not a PDF library: "Save as PDF" there makes the file.
The pieces are in `src/components/print` and are meant for every part of the app; lists are the
first user (`PrintListButton`, `ListPrintout`, `listPrint.ts`).

1. **To print something, call `printDocument({ title, content })`** (`usePrint.ts`). `content` is
   React drawn with the `print-*` classes from `printCss.ts`, usually a `PrintSheet` holding a
   `print-table`. `title` is the tab title while printing (the PDF's file name) and the footer.
2. **`PrintHost` is mounted once in the root layout and draws the job.** The job is kept outside
   React on purpose. A page laid out at paper width can cross the phone breakpoint, and a page
   that redraws from scratch there (a list page does) took its own print page down mid-print
   when the job was in its state. Do not move the job into a component. `content` is built at
   the click, so it is a snapshot.
3. **The print stylesheet is a plain string in a `<style>` tag**, only present while printing. It
   hides every child of `<body>` but the print root, prints black on white with no backgrounds,
   sets no paper size (Letter and A4 both work), repeats `<thead>` on each page, never cuts a
   row, and puts the title, the site and "Page 1 of 4" in the page margin (Chrome and Edge
   131+; other browsers leave those out).
   **It forces the light colour scheme and a white `@page`.** The app is dark, and with
   "Background graphics" checked Chrome painted the page margins in the dark theme's colour, so
   the sheet looked framed in black (Brian, 2026-12-14). Do not take either line out.
   The site is written "mtgcollectionbuilder.com" (`PRINT_SITE`), never "mtgcb.com".
4. **Tests cannot drive the print window.** `tests/lists/list-print.e2e.test.ts` replaces
   `window.print` with a counter, reads the paper page with `page.emulateMedia({ media: 'print' })`
   and fires `afterprint` by hand. `tests/manual/lists/print-pdf.e2e.test.ts` writes real PDFs
   with `page.pdf()` to look at.
5. **A printed list is what the page was sent.** A visitor's printout has prices only where the
   owner shares them, because it is drawn from the same response. On a list that keeps track the
   dialog offers "Cards still wanted" (what Buy would send) or "All cards".
6. **A sheet's top is `PrintSheet`'s**: the title, a line under it (a list's is "Wishlist by
   Manath", so the owner is named), the site at the right, then labelled facts (`PrintFact`).
   A list's table has a Rarity column (a dash for a card wanted in any printing, whose rarity
   depends on the printing). Its amounts are headed with the list's own word ("Want", "Wants"
   for a visitor, "Offering", "On list"; `printQuantityHeader`), never "Qty". On "All cards" a
   finished card's box is printed checked with "Acquired" or "Traded" under its amount, and a
   partly finished one says "1 of 2 acquired" (2026-12-17). A sheet of what is left has neither.
   A card wanted in both finishes names the finish instead: "1 foil acquired" (2026-12-20,
   `printStatus`), since "1 of 2" under "1 regular + 1 foil" did not say which.
   The footer's three boxes have fixed widths and a long title is cut (`footerTitle`), so the
   site stays in the middle. A list's facts are Cards, Total, Price type (Market, Low, Average or High, as the page was
   priced) and Printed. Total and Price type are left out when prices are.
   Under the last row, when prices are printed, is the site footer's disclaimer in short
   (`PRINT_PRICE_NOTE`, `footnote` on `PrintSheet`): estimates, from TCGPlayer, no guarantee.
   **A price of another type than the one chosen has an asterisk** (2026-12-20,
   `src/components/print/priceNote.ts`, test id `print-price`), on a list's sheet and on the
   paging bar's sheet, and the small print starts "* No market price. Another price type is
   shown." only when some price has one. It is what the info button says on screen. A list
   reads the API's `priceRegType`; the paging bar's sheet works it out itself
   (`cardPriceInfo`), falling back market, low, average, high as the page does, then foil.
   A foil price is never starred, and neither is the total.

7. **A shared list's printout can carry a QR code that opens it** (2026-12-18, `PrintQrCode.tsx`,
   `corner` on `PrintSheet`, `qr` in `PrintOptions`). It is drawn in the browser as an SVG by
   `qrcode.react` (ISC, no dependencies), under the site's name at the top right, 24mm square,
   with "Scan to open this list". The link is never sent to the API or anywhere else to be made
   into a picture, and an SVG is ready at the click, where a fetched image could still be
   loading when the print window opens. Do not move it to the API or to an image service.
   The print dialog offers "A QR code that opens this list", unchecked (Brian, 2026-12-20: off
   by default on every printout), only when there is a
   share link (`shareUrl` on `PrintListButton`): the owner's page for a list shared by link, and
   a visitor's page for the link they opened. A private list has no box and no code.
   Whoever holds the paper can open the list, as whoever holds the link can.

8. **The paging bar prints what the page is showing** (2026-12-18, `src/features/print`:
   `PrintViewButton`, `ViewPrintout`, `usePrintItems`, `viewPrint.ts`). Every card and set page
   that spreads a browse controller's `paginationProps` gets a print icon beside the gear,
   because the controllers put a `print` source there: the search the page ran (`apiArgs`), the
   page of results it holds, and the total. Browse, a set, a subset section, a collection and a
   collection's set all have it; Goals, Locations and the lists index pass no source and have
   no button. A page names its sheet with `printTitle` on `Pagination` (the set pages do);
   without one it is "Cards", "Sets" or "<name>'s collection". Things that are easy to get wrong:
   - **"All" re-runs the page's own search**, 500 at a time (`PRINT_FETCH_SIZE`, the API's
     limit), without lists or locations. It is not a new endpoint. Up to 500 results the dialog
     starts on "All" and reads them when it opens; past that it starts on "Only the N on this
     page" and reads the rest only when "All" is picked. More than 2,000 cards
     (`PRINT_CARDS_MAX`) cannot all be printed: "All" is off and the dialog points to Export.
     Sets have no ceiling, since there are only about 2,200.
   - **Owned or missing is decided in the browser from what the API sent**, after the read:
     a card is owned with any copy, and on a goal it is done when `goalFullyMet`. The choice
     shows only where the search has a `userId`, and a goal starts on "Cards the goal still
     needs". A page already narrowed by `showGoals` has no such choice.
   - **Two layouts.** Detailed is a row per card with columns picked in the dialog (number,
     rarity, type, price, owned, need). Compact is box, number and name in three columns and
     has no prices. Every pick but "Which cards" is remembered
     (localStorage `mtgcb-print-view`, Brian, walk sheet, 2026-12-26). "Which cards" starts from
     the number of cards, and a remembered "Only the N on this page" would cut short the next set
     without anyone noticing. The side picked with a goal (`goalOwned`) is kept apart from the one
     without (`owned`).
   - **Mana cost, Color and Color identity are three columns, all off by default** (2026-12-26).
     Compact offers Color only (`COMPACT_COLUMNS`). A colorless card gets the diamond (C as
     text) under Color, a land too; under Color identity a land gets its symbols. Only an empty
     mana cost is a dash (Brian, string sheet, 2026-12-26). Colors are put in
     WUBRG order here, since the API sends them in none. The page's `select` asks for
     `colors_array` and `color_identities_array` (`useCardData`,
     `useIndependentBrowseController`); a new controller has to as well.
   - **"Show colors as: Symbols / Text"** (2026-12-26) is for people who print in black and
     white. Symbols is the default. It shows only while a color column is on the sheet
     (`hasColorColumn`) and is remembered with the layout. Text is letters (`symbolsAsLetters`):
     UR, 3WW, 1(U/R), C for colorless. Words did not fit Compact.
   - **"More options" says which copies count** (`PrintFinish`, 2026-12-26): any, regular or
     foil. It keeps its name when open. Its heading follows the side being printed: "Missing
     means", "Owned means", "Check off cards with". It decides the checked boxes and the price
     too, not only the rows: foil prints foil prices, and one finish's price never stands in for
     the other's. A card never made in a finish is not missing it. Not offered with a goal or
     on Browse, where a remembered pick must count as `any`. The section starts open when the
     remembered pick is not `any`. A foil sheet says so at every price: "Foil price" over the
     column and "one foil of each" by both totals. On any other sheet a price that is the foil
     one, because the card has no regular price, has "foil" after it (`foilPrice`).
   - **The mana font has to be asked for** (`fontsReady` in `PrintHost`). `document.fonts.ready`
     does not wait for a font that only the hidden print root uses. The wait stops at 3 seconds.
     The circles behind the symbols are the one background that prints (`print-color-adjust`).
   - **Sets on a sheet** (`planCards`): one set has no heading. Several sets get a heading each
     only when each set's cards sit together and sets average four cards or more
     (`HEADING_MIN_PER_SET`); otherwise the set is named on every row. One card under each of
     forty headings took six pages where the other way takes four.
   - **The price is one copy** (regular at the page's price type, then market, then foil) and
     the total says "one of each". It is not a collection's value.
   - **The dialog gives no page count** (Brian, 2026-12-20). It said "About 17 pages" from
     measured row heights and was often far off. It has no count line either: the choices
     above carry the counts. A line shows only while reading ("Getting cards: 500 of 1,200")
     or when there is nothing to print (`print-status-line`). Tests read the count from
     `data-rows` on `print-view-confirm`. Do not bring an estimate back.
   - **The QR code is off unless asked for**, and offered only for a page someone else can
     open (`qrUrlFor`): Browse, a shared collection, someone else's collection, or your own
     when it is public, and only while the address is 300 characters or fewer.
   - **A sheet of sets always has a box per row** to check off by hand. It is empty outside a
     collection and checked for a complete set in one (Brian, 2026-12-20).
   - **A set page's value column** is shown to the owner, and to others only when the API says
     the collection's value is not hidden.
   - In a test, do not clear localStorage from `addInitScript`: it also runs in the page's
     blank iframes, which share the page's storage, and wiped the remembered layout mid-test.
   Tests: `src/features/print/__tests__/viewPrint.test.ts`, `tests/print/view-print.e2e.test.ts`.

### Currency (built 2026-12-21)

Plan and decisions: `mtgcb-api-v3/docs/currency-selector/PLAN.md`. Code: `src/utils/money.ts`,
`src/hooks/useMoney.ts`, `src/hooks/useCurrency.ts`, `src/utils/currencies.ts`,
`src/features/currency`. Strings: `src/features/currency/currencyText.ts`.

Prices are stored in US dollars. The API sends US dollars and this app shows each price as USD
times the day's rate. Nothing is converted on the server.

1. **Every price on a page goes through one formatter.** A component calls `useMoney()` and
   formats with what it returns, so it draws again when the currency or the rate changes. Code
   that runs on a click (a printout, a pasted list) uses `formatMoney` from `utils/money.ts`.
   Never type a `$` beside a number and never call `toFixed(2)` on a price. A price that must stay
   in US dollars says so by using `formatUsd`.
1a. **A store's own price is converted like any other, with no sign** (Brian, 2026-12-21). The buy
   buttons on a card page and the three store price tables use `useMoney()`:
   `Buy on TCGPlayer (€233.56)`. For a few hours they carried "≈"; Brian took it off again when
   he marked the strings ("I changed my mind and don't want the ≈ anymore"). Do not bring it
   back. `STORE_PRICE_NOTE` under the buttons, shown only in another currency, says vendors
   charge US dollars and conversions are estimates.
2. **What stays in US dollars, on purpose:** CSV exports, link preview images (`app/api/og`,
   `utils/seo/listPreview.ts`), Patreon tiers and written copy.
2a. **The home page's value buckets give their limits in the viewer's currency** (Brian,
   2026-12-21: "Convert the currency for these too"). The API still cuts them at 1 and 20 US
   dollars, so in euros the labels read like `Money Cards (€18.69+)` and move with the rate.
   In US dollars they are `$20+`, `$1-19` and `<$1` as before.
2b. **Currency wording Brian set when he marked the strings (2026-12-21):** conversions are
   "estimates provided by third-parties"; the rate line is "1 USD = €0.93, exchange rate last
   updated Dec 21, 2026."; an error that asks for a retry ends "Please try again later.".
2c. **An amount is written the way the browser's language writes it** (Brian, 2026-12-24: "do
   the local formats please", "with the browser's language"). `CurrencyState.locale` is the
   browser's first language (`browserLocale` in `utils/money.ts`), so en-US reads
   `IDR 16,569,000` and `€1,234.56`, id-ID reads `Rp 16.569.000`, de-DE reads `1.234,56 €`.
   **US dollars are the exception: always `$1,234.56`, in every language** (Brian, same day:
   "local formats for everything except USD, which we would fix as en-US"). Other languages
   would have turned every dollar price into `US$1,234.56`, `USD 1,234.56` or `1.234,56 $`
   for visitors who changed nothing. `formatMoneyIn` does this, so the fallback to dollars
   with no rate is covered too. The server and the browser's first draw use en-US (`DEFAULT_LOCALE`) so
   they match, then the page draws again in the browser's language. Nobody sees that first
   draw today, because no page draws a price on the server: prices come from the API once the
   page is running (checked 2026-12-24; `currency.e2e` watches a reload for a US-style price).
   A page that starts drawing prices on the server would flash the US format, and the fix
   then is for the server to read the currency from a cookie and the language from
   `Accept-Language`. That is why the locale is
   passed to `formatMoneyIn` from the state a component holds and never read from the shared
   one. Brian does not want other localization for now (walk sheet, 2026-12-24), so these are
   still written the US way: counts and other plain numbers, dates, an amount typed into
   a filter or goal rule (`typedAmount`, the digits as typed), CSV exports, link previews. A
   test that reads a price in a currency other than US dollars should not assume the sign
   comes first unless its locale is en-US.
3. **With no usable rate the site shows US dollars and says so.** `activeConversion` falls back
   to USD when the chosen currency has no rate, or the rates could not be read, and
   `CurrencyNote` says which. Never show a number in a currency without its rate.
4. **The setting is on the account when logged in, in this browser when not.** `useCurrency`
   writes both; on login the account wins (`CurrencySync`). New user settings go in the backend,
   not in localStorage (Brian, 2026-12-21). The keys here are `mtgcb-currency` and
   `mtgcb-exchange-rates` (the last rates read, so a reload does not flash dollars).
5. **The site never guesses a currency and never asks about one.** Everyone starts in US
   dollars and finds the picker themselves (Brian, 2026-12-24: "Let's actually remove the
   detection and pop-up. We'll let them discover the feature and change it on their own").
   A bar that asked once, from the browser language's region, was built and taken out. Do not
   bring back detection by language or by IP without asking him. The browser's language is
   still read, but only for how an amount is written (2c).
6. **The picker is in two places:** the account page and the "Price Settings" group of every
   settings panel (`priceGroupCurrency.tsx`, the group's `extra`).
7. **A typed price amount keeps the currency it was typed in**
   (`features/currency/priceFilterCurrency.ts`). A price filter carries it in the `stats` URL
   parameter as `priceCurrency=EUR`, so a shared link means the same amount to everyone, and a
   link with none is US dollars. A goal's price rule carries it as
   `searchCriteria.conditions.priceCurrency`. The first amount typed takes the currency prices are
   shown in; amounts already there keep theirs, also when the viewer changes currency. The API
   does the converting. A caption under the amounts names the currency unless everything is in
   US dollars. Goal rule text shows the rule's own currency (`typedAmount`).
8. **The currency list is copied in three repos:** `src/utils/currencies.ts` here,
   `src/features/currency/currencies.ts` in the API and `src/config/currencies.ts` in mtgcb-jobs.
   Change all three together.

Tests: `src/utils/money.test.ts`, `src/utils/currencies.test.ts`,
`src/features/currency/__tests__/`, `tests/account/currency.e2e.test.ts`,
`tests/account/currency-amounts.e2e.test.ts`. The Playwright specs mock the account's currency:
the local test accounts are shared with every other spec, and one of them in euros breaks their
`$` checks.

### Collection effects (built 2026-12-24)

Falling snow on a patron's collection, for everyone who visits it. Code: `src/features/effects`,
`src/api/effects`. The API decides who may have one (its CLAUDE.md, "Collection effects"). Snow is the
first of a set that may follow the colors of mana, so names say "effect", not "snow".

1. **The owner picks whether it falls above or under the cards, and it starts above** (Brian,
   2026-12-25: "it looks cool"). It is one canvas on the body: `z-index` 1000 for `layer: 'above'`,
   which is over the cards and under the top bar, the side menu and dialogs, or -1 for `'under'`, where
   cards, panels and filled buttons cover it. It takes no clicks and is not printed.
2. **What it costs is pixels times frames.** The engine draws one pixel per CSS pixel at 30 frames a
   second. On the real page with a slowed CPU that was about 30 ms of work a second under the cards (Heavy
   above them adds about 50 to the page's own work, under them about 20), where
   `react-confetti` was 145 to 475 and `react-snowfall` 120 to 281. Do not raise the resolution or the
   frame rate, or swap in a library, without measuring again. On a device that cannot keep up it halves
   the pieces, then stops (`paceWatch.ts`).
3. **An effect is data** (`effectPieces.ts`): kinds of piece with a size, speed, sway, opacity and
   perhaps a sprite. A new one also needs its options in `effects.ts` and the API's list.
4. **The switch is about the person looking**, so it is in the browser and not on the account
   (`effectsSwitch.ts`, localStorage `mtgcb-effects`). It covers every effect. Someone whose system asks
   for less motion starts with effects off and can turn them on. The button must stay in plain sight on
   every page with an effect (WCAG 2.2.2): `EffectSwitchButton`, in the paging bar (`effectSwitch` on
   `Pagination`), beside the breadcrumbs on a card page and beside the welcome on the home page.
5. **It is on the collection, its set pages and its card pages**, public or by share link, and on the
   owner's own logged-in home page (Brian, 2026-12-25). Not on lists, goals, edit cards or Browse. The
   home page has no background of its own, since that would cover an effect below the cards.
6. **The owner's setting is in the Patreon section of the account page** and starts at None. Each change
   saves by itself with no success toast ("too noisy"); only a failed save says so.
6a. **Wording Brian set on 2026-12-25:** the amount is labelled "Intensity" and the two positions are
   "Above cards" and "Below cards" (never "under"; the code and the API keep `amount` and `'under'`). A
   setting that could not be saved reads "Could not save your ... Please try again later.", as the currency
   one does.
7. **The endpoint is `/collection/<userId>/effect` and not under `/users`**: `appendShareToken` leaves
   the share token off any URL holding "/user".

Tests: `src/features/effects/__tests__/effects.test.ts`, `tests/effects/collection-effect.e2e.test.ts`.

### Import chunker card-identity map (KEEP IN SYNC WITH API)

`src/utils/import/csvChunker.ts` splits a collection import into 500-row chunks and **must group every row of the same card (foil + non-foil + etched) into the same chunk** — otherwise the API's `replace`-mode upsert overwrites the card across chunks and silently drops a finish. It does this by grouping on each format's card-identity columns (`FORMAT_IDENTITY` + the `custom` mapping logic).

That map is **duplicated** from the API import schemas (`mtgcb-api-v3/src/features/import/formats/<format>.ts` → `resolution.idFields` + `manualResolutionFields`). There is no shared source. **If you add an import format, or change a format's id / name / set / collector columns or CSV headers in the API, update `FORMAT_IDENTITY` (and `customIdentity`) here too.** Unknown formats fall back to file-order chunking and emit a warning (the split-finish bug can recur for them).
