# Budget tracker

A private budget tracker that works offline. You record money in and out, set a monthly budget for each category, and see what you have left.

![The budget tracker showing $213.76 left from a $1,280 monthly budget](docs/screenshot.png)

*All figures shown are made-up sample data.*

This follows my earlier [Flask and SQLite budget tracker](https://github.com/Rohilsh5/budget-tracker).

## Status

This is a working web prototype. I'm using it to settle the features and design before building a native iPhone version in SwiftUI.

- [x] Income and expenses with categories, notes and dates
- [x] Monthly budget for each category, with a warning when you go over
- [x] Six-month history
- [x] Delete with undo
- [x] Light and dark mode, on phone and desktop
- [ ] Native iOS version in Swift and SwiftUI
- [ ] Face ID lock
- [ ] Encrypted storage on the device

## Run it

There is nothing to install. Download the repo and open `prototype/index.html` in a browser.

To run the tests you need Node.js 20 or later:

```
npm test
```

GitHub Actions runs the same tests on every push.

## Security and privacy

- **Data stays on the device.** There is no account, server, analytics or third-party code.
- **Content Security Policy.** The page only runs its own scripts and styles, and it blocks all network requests made from code.
- **No HTML injection.** Text you enter is written with `textContent`, so markup in a note is displayed and never run.
- **Saved data is not trusted.** Each record is validated when it loads, and anything malformed is dropped.

**Known limit:** the prototype uses the browser's `localStorage`, which is not encrypted. Anyone who can use your browser profile could read it. Fixing this is one of the reasons for the native version.

## How it's organised

| Path | What it does |
|---|---|
| `prototype/budget.js` | Calculations and validation, with no screen code |
| `prototype/app.js` | Updates the screen and saves data |
| `prototype/sample.js` | Made-up starting data |
| `tests/` | Unit tests for the calculations and validation |

Money is stored as whole cents, because decimal dollars cause rounding errors in JavaScript (`0.1 + 0.2` is not exactly `0.3`).

## How it was built

Built by Rohil Sharma with help from Claude, an AI coding assistant.
