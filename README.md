# Budget tracker

A budget app that reads your bank statements, sorts your spending and shows you where to save. Everything happens on your own device.

![Home screen showing $127.87 safe to spend today, an account balance, upcoming bills and spending by category](docs/screenshot.png)

*All accounts and figures shown are made-up sample data.*

## What makes it different

- **Safe to spend today.** One number: your balance, less the bills and savings due before payday, spread over the days left.
- **Subscription and price-rise finder.** Spots charges that repeat, what they cost a year, and which ones went up.
- **Savings coach.** Suggestions worked out from your own transactions, each with the amount it would save.
- **Automatic categories.** Change one and every visit to that place follows.

## Status

This is a working web prototype. I'm using it to settle the features and design before building a native iPhone version in SwiftUI.

- [x] Read CSV statements, including overlapping ones
- [x] Categories, search and filters
- [x] Safe to spend, subscriptions and savings ideas
- [ ] PDF statements
- [ ] Live bank feeds through an accredited Open Banking provider
- [ ] Native iOS version in Swift and SwiftUI
- [ ] Face ID lock and encrypted storage

See [Releases](https://github.com/Rohilsh5/budget-tracker-ios/releases) for how the app has changed. The [first version](https://github.com/Rohilsh5/budget-tracker-ios/tree/v0.1.0) was a manual tracker.

## Run it

There is nothing to install. Download the repo and open `prototype/index.html` in a browser.

To run the tests you need Node.js 20 or later:

```
npm test
```

GitHub Actions runs the same tests on every push.

## Security and privacy

- **Statements stay on the device.** There is no account, server, analytics or third-party code.
- **Content Security Policy.** The page only runs its own scripts and styles, and it blocks all network requests made from code.
- **Uploaded files are not trusted.** Size and row limits apply, each row is validated, and descriptions are written with `textContent` so markup in a statement never runs.
- **Saved data is not trusted either.** It is validated again each time it loads.

**Known limit:** the prototype uses the browser's `localStorage`, which is not encrypted. Anyone who can use your browser profile could read it. Fixing this is one of the reasons for the native version.

## How it's organised

| Path | What it does |
|---|---|
| `prototype/money.js` | Statement reading, categories and savings maths, with no screen code |
| `prototype/app.js` | Screens and storage |
| `prototype/sample.js` | Made-up statement, read the same way as a real one |
| `tests/` | Unit tests for `money.js` |

Money is stored as whole cents, because decimal dollars cause rounding errors in JavaScript (`0.1 + 0.2` is not exactly `0.3`).

## How it was built

Built by Rohil Sharma with help from Claude, an AI coding assistant.
