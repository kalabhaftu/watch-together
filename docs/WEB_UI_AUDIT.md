# Web interface review

## Scope and evidence

Reviewed the web route inventory and the shared controls used by account, discovery, friends, direct messages, rooms, media library, watchlist, history, notifications, public entry and administration. The review focused on clipped menus, input hit areas, narrow layouts, missing artwork and long text. This pass changes the web client only.

## Findings and changes

| Area | Finding | Change |
| --- | --- | --- |
| Shared selections | The custom menu was positioned inside scrolling and clipped panels. | Use native select controls with shared styling, labels, keyboard navigation and platform pickers. |
| Shared search | A high-specificity global rule overrode component padding and sizing. | Use low-specificity defaults so each search field can retain its own layout. |
| Discovery | Search responded to the viewport rather than the space available to the form. Missing cast images could show broken-image icons. | Reflow search within its container and show initials when a cast image fails. |
| Friends and messages | Narrow friend entry and conversation search controls competed with their actions. | Let the fields take a full row when their containers are narrow. |
| Home | Long room names competed with member counts. | Allow names to shrink and wrap counts onto a separate line on narrow screens. |
| Administration | Search, audit forms, detail lists and result rows lacked consistent styling. | Add an administration frame with responsive forms, readable detail rows and distinct result cards. |
| Media library and watchlist | Expanded action panels could extend beyond the card or viewport. | Place expanded actions in the card flow so nested subtitle controls and actions remain reachable. |
| Scheduling | The custom date picker used fixed-width fields and a compact calendar. | Use labeled native date and time fields that reflow in narrow containers. |
| Forms and public entry | Generic field styling also applied to checkboxes and radio buttons. | Preserve their native dimensions and allow public footer links to wrap. |

## Verification and limits

A separate headless Chrome session checked public pages and signed-out redirects at 320, 768 and 1280 CSS pixels. It found no horizontal document overflow or off-screen form controls in those rendered states. Administration was also inspected at a narrow width with unavailable service data. Protected pages require an authorized session at the server, so their populated states were reviewed in source and still need visual verification with a real account. Native pickers and menu behavior also need checks on Firefox and touch devices. The Web TypeScript check passed before the final documentation update.

No desktop or Android interface changes were made in this pass.
