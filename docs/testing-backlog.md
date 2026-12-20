# Testing backlog

## Phone editor section track retry-only pass

[Browser partition 7](https://github.com/0-sayed/sirawise/actions/runs/50651083357/job/156292571578) measured the same track at 51.999969 and 52 CSS pixels.
The test now compares bounding rectangles to three decimal places and keeps exact checks for padding and dividers.

## Career navigation totals retry-only pass

Browser partition 4 reported a retry-only pass for the career navigation layout test. [CI run 46697608255](https://github.com/0-sayed/sirawise/actions/runs/46697608255)
The test measured the badges before all three totals loaded. It now waits for the totals before it measures the layout.

## Completed wording review scroll retry-only pass

Browser partition 6 reported a retry-only pass for the Arabic desktop wording review. [CI run 46687404774](https://github.com/0-sayed/sirawise/actions/runs/46687404774)
The test tried to scroll while the history refresh moved the completed review to Past reviews. The test now uses the completed card for scrolling and assertions.

## Demo workspace footer retry-only pass

CI run [46657414799](https://github.com/0-sayed/sirawise/actions/runs/46657414799), browser partition 7, reported a retry-only pass.
The footer test compared career facts in database retrieval order.
The test now uses the shared snapshot that sorts facts and links by ID and preserves section order.

## CV save deadlock in review history

CI run [46290081628](https://github.com/0-sayed/sirawise/actions/runs/46290081628), browser partition 6, reported a retry-only pass.
The CV save locked the CV row before the account write guard locked the account row. Concurrent review work waited on the CV row.
Saves, patches, and restores now lock the account first. Integration tests hold the account lock and read the CV while each write waits.

## Queue expiry recovery retry-only pass

CI run [46284601713](https://github.com/0-sayed/sirawise/actions/runs/46284601713), browser partition 6, reported one retry-only pass.
The trace shows that oRPC sent the operation read in a batch. The route mock only matched a direct read.
The test now uses the operation ID from the request and returns the expiry state for direct and batched reads.

## CV review and career layout retry-only passes

CI run [46278692662](https://github.com/0-sayed/sirawise/actions/runs/46278692662) reported two retry-only passes.

- Browser 3: The CV workspace test expected an unchecked PDF after it added a name. The test now waits for the PDF result and checks the missing email finding.
- Browser 7: The career layout test compared database rows in retrieval order. It now compares facts and links by identity and keeps the saved section order in the comparison.

## Account deletion cleanup deadline

CI run [43847075117](https://github.com/0-sayed/master-cv/actions/runs/43847075117), browser partition 3, reports one retry-only pass.
The private AI report remains after the existing 30-second deletion deadline in `ai-reports.spec.ts`.
Keep the original assertion and deadline. Capture queue state during the exact GitHub partition reproduction.
Status: root-cause investigation. No local browser partition runs under the owner heat limit.

The exact weighted partition passes all 97 tests without retry in run [43851127606](https://github.com/0-sayed/master-cv/actions/runs/43851127606).
The private report test completes in 5.5 seconds. Its attached queue shows deletion complete after one attempt, without a failure code.
The original retry-only failure is not reproduced. Its cause remains open, so this pass does not close the backlog item.

## Release branch unit timeouts

The API long-paragraph translation test timed out and passed in isolation. Preflight planned the same translation three times. It now plans once, and the test asserts one call.

The Arabic ATS guide keyboard and history test timed out and passed on retry. It rendered the full rule lists during navigation. The test now uses one rule per tab and keeps its keyboard, focus, description, and history assertions. The full catalog tests still use every rule.
