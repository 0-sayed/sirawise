# Testing backlog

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
