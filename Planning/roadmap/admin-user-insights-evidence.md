# Admin Users insights

D45 approves an admin-only aggregate reading page after T019. Sirawise shared shell, section cards, progress bars, typography and bilingual copy define the implementation. This route has no existing Figma master.

| Surface                | Route                            | Navigation                                                                         |
| ---------------------- | -------------------------------- | ---------------------------------------------------------------------------------- |
| Admin Users            | `/dashboard/users`               | Sidebar, rail, mobile account menu and command palette after verified admin access |
| Legal privacy          | `/privacy-and-terms?tab=privacy` | Existing privacy links, with the approximate-country disclosure                    |
| User insights access   | `/api/rpc/userInsights/access`   | Dashboard only, boolean response                                                   |
| User insights snapshot | `/api/rpc/userInsights/read`     | Aggregate response after a fresh server authorization check                        |

The country table and weekly equivalent are accessible to screen readers. The page distinguishes loading, no data, retryable failures and unavailable access. The new aggregate function has no input or personal output. Owner protections remain covered by the runtime-role test suite. Existing owner downloads do not write a durable counter.

## UX verification, 2026-12-20

- D36 and D44 apply to the D45 reading page. The five totals use the shared display role. Warning counts sit beside their labels above the country section so the owner can see which accounts need attention.
- The country table keeps Unknown last and visible during scrolling. The local snapshot had 39 users with a country and 32 without one. Country, interface language and device totals each reconciled to 71. Sign-in methods overlap by design.
- The chart identifies the partial week in Riyadh. The sign-up steps count confirmed accounts with a current CV. The separate return count covers all accounts. Exactly 30 days without activity falls in the inactive group.
- The country map stays geographic in both directions. Text equivalents, pointer and focus details cover small or overlapping markers. The weekly series starts on the reading side of the interface.
- The aggregate response contained no personal fields. A normal account received an unavailable page, its unavailable title and a forbidden response from the aggregate endpoint. The server still checks current verified admin status on each request.
- Local checks covered both interface languages and themes at 1920 × 1080, 1440 × 900, 1366 × 768 and 390 × 844. Slow loading, empty results, retry after failure, a single country, many countries and unknown-only results used synthetic data.
- Owner downloads and actual AI spend have no reliable stored totals. Both stay outside the report.
