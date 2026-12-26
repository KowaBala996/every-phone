# every-phone

**Check any web page on 15 phone screens with one command.** It finds what is broken, tells you how to fix it, and makes one picture you can share.

```bash
npx every-phone https://example.com
```

![A tea shop page on 15 phone screens. Red boxes mark a table that is too wide and a Pay button hidden behind a cookie bar.](docs/example.png)

```text
✗ A control stays covered by a fixed bar
    "Pay now" is under "We use cookies"  body > main > button.pay
      on every screen
    Fix: Leave room for the bar, for example padding at the bottom of the page equal to its height.
    An open menu can go above the bar instead, with a higher z-index.
    This CSS put it right when it was tried on the page:
      body {
        padding-bottom: 84px;
      }
```

You need Node 20 or later and Chrome or Edge. Everything runs on your computer: no account, no key, nothing is uploaded.

## What it finds

| | Problem |
|---|---|
| ✗ | The page scrolls sideways, and what causes it |
| ✗ | A button is cut off at the edge and cannot be reached |
| ✗ | A button stays covered by a cookie bar or another fixed bar |
| ✗ | A menu or dialog is taller than the phone and does not scroll |
| ✗ | The page breaks after a menu, tab or dialog is opened |
| ✗ | Two texts are printed over each other |
| ✗ | iPhones zoom in when a field is tapped |
| ✗ | A button is too small, or small and too close to another |
| ✗ | The viewport tag is missing |
| ! | A button is under the iPhone home bar |
| ! | A button is smaller than 44 × 44 |
| ! | Text is under 12px, or zoom is turned off |
| ! | Text is hard to read on its background (WCAG contrast, 4.5:1, or 3:1 for large text) |
| ! | A button, link or field has no name for a screen reader, for example when its word is hidden on phones |

✗ is an error. ! is a warning.

## CSS you can paste

Where it can, every-phone gives you the CSS for your own element, not only advice. It tries each rule on the page first, on the screens with the problem, and shows it only when the problem went away and the page did not get wider. A rule that did not help on one of those screens says so.

Paste it at the end of your CSS, or put the same lines where the element gets its style. Then look at the page: the rule works, but only you can say whether it still looks right. With Tailwind, or class names made by a build tool, use the lines and leave the selector.

When it shows no CSS, the answer depends on your design, or nothing it tried was good enough. It never suggests `overflow-x: hidden` for the page, because that only hides the problem.

## The whole site

Name more pages after the first one, or let every-phone find them:

```bash
npx every-phone https://example.com /shop /contact
npx every-phone https://example.com --all-pages
```

```text
Found 20 pages. 103 others are built like one of them
✗ /shop      1 error, 2 warnings
✓ /contact   no problems
```

A problem that is on every page, for example in the header, is reported once, with the pages it is on. There is one picture, with each page on the screen where it looks worst, and one report. `--save` and `--before` work for many pages too.

`--all-pages` follows the links of the site. Of a hundred product pages it checks one, because they are built the same. It stops at 20 pages; `--max-pages 50` changes that. It finds only what a link leads to: name other pages yourself.

## Pages behind a login

```bash
npx every-phone https://example.com/account --login --all-pages
```

A window opens. Log in there yourself, then press Enter in the terminal. every-phone does not ask for your password and does not keep it; it uses the login that the site leaves in the browser, for this check only.

To use the login again, keep it in a file:

```bash
npx every-phone https://example.com/account --login --session login.json
npx every-phone https://example.com/account --session login.json
```

- **The file is as good as your password.** Do not share it, add it to `.gitignore`, and delete it when you are done.
- **Use a test account on a test site.** The picture and the report show what that account can see.
- With `--all-pages` it leaves out links that say things like "log out", "delete", "cancel" or "add to cart", in a few languages. It cannot know every such link, so do not use it with an account that can change something important by opening a link.
- Some sites, Google among them, may refuse to log in to a browser that is driven by a program.

## The screens

Without options: ten upright, from 320 px (the first iPhone SE) to an open foldable, and five sideways, where menus usually break. That takes a few seconds and is enough for daily work.

For a closer look, check a group instead. Each one is checked upright and sideways:

| Option | Sizes | Screens | For example |
|---|---|---|---|
| `--apple` | 13 | 26 | iPhone SE to iPhone 18 Pro Max, iPhone Air, iPhone Duo |
| `--samsung` | 6 | 12 | Galaxy S24, S25 Ultra, A12, Z Fold5 closed and open |
| `--google` | 7 | 14 | Pixel 6 to Pixel 10, Pixel Fold closed and open |
| `--android` | 18 | 36 | All of Samsung and Google, and Xiaomi, Redmi, POCO, OPPO, realme, Motorola |
| `--foldables` | 6 | 12 | iPhone Duo, Galaxy Z Fold5, Pixel Fold, each closed and open |
| `--tablets` | 10 | 20 | iPad, iPad mini, Air and Pro, Pixel Tablet, Galaxy Tab S4 (added to the 15) |
| `--all-devices` | 41 | 82 | Everything above |

```bash
npx every-phone https://example.com --apple
npx every-phone https://example.com --samsung --foldables
npx every-phone https://example.com --all-devices
```

**One size, many phones.** A page does not know the name of a phone, only its size. So phones with the same size share one screen, and the 41 sizes stand for more than 80 models. They are listed in [src/screens.js](src/screens.js).

**Where the sizes come from.** Each size is in CSS pixels, not the physical pixels in an advert, and says its source: Apple, Google, or measurements of real traffic by DeviceAtlas. Models whose sources disagree are left out, such as the Galaxy Z Flip, the Z Fold6 and later, the Galaxy Tab S9 and later, and OnePlus. You can check any size yourself with `--screens 360x880`.

**What it is not.** It is Chrome (or WebKit) at the size of that phone, not the phone. The browser's own bars, which take part of the screen, are not taken off, and a visitor can change the size with larger text or display zoom.

## Between the screens

A page can be fine on every phone and still break at a width in between, for example in a half-open window. `--widths` tries them all and names the exact range:

```bash
npx every-phone https://example.com --widths
```

```text
↔ Widths at which the page breaks
    640 to 767 px  The page scrolls sideways  body > main > div.g
```

It looks for sideways scrolling, controls that are cut off, and text over text. A problem less than 24 px wide can be missed when it does not start at one of the page's own media queries.

## In Safari's engine

Every browser on an iPhone uses WebKit, and some pages break only there. Install it once, then add `--webkit`:

```bash
npx every-phone --install-webkit
npx every-phone https://example.com --webkit
```

It downloads 60 to 110 MB from Playwright and checks the sizes of iPhones; add `--tablets` for iPads. This is the same engine as Safari, but not Safari on an iPhone: fonts, the keyboard and the browser's bars are different, and the home bar is not checked.

## While you work

```bash
npx every-phone http://localhost:3000 --watch
```

It checks again each time you save a file, and says what is fixed and what is new. Start it in your project's folder.

## Before and after

Save a check before you change the page, and compare when you are done:

```bash
npx every-phone http://localhost:3000 --save before.json
npx every-phone http://localhost:3000 --before before.json
```

![The same page before and after a fix on 15 screens: 2 problems fixed, 0 new, 0 still there.](docs/before-after.png)

`--before` also takes an address, so you can compare your live site with the version you are working on:

```bash
npx every-phone http://localhost:3000 --before https://example.com
```

Only screens that loaded both times are compared, so a page that did not load never counts as a fix. The saved file holds pictures of your page, so do not commit it if the page is private.

## Is this not what Playwright does?

Playwright checks what you tell it to check. every-phone finds phone layout problems you did not know about, with no test to write. It uses Playwright inside to drive Chrome.

## In every pull request

every-phone is also a GitHub Action. Add it to a workflow, after the step that starts your site:

```yaml
- uses: KowaBala996/every-phone@v0
  with:
    url: http://localhost:3000
```

It waits until the page answers, checks it, and shows the result in the summary of the run, with a link to the picture and to the HTML report. The step fails when there are errors. A complete workflow:

```yaml
name: Phones
on: pull_request
permissions:
  contents: read
  pull-requests: write # only for the comment
jobs:
  phones:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: npm ci && npm run build
      - run: npm start &
      - uses: KowaBala996/every-phone@v0
        with:
          url: http://localhost:3000
          comment: true
```

| Input | |
|---|---|
| `url` | The page to check: an address, or an HTML file in the repository |
| `pages` | Other pages of the same site, for example `/shop /contact`. For all of them, add `--all-pages` to `options` |
| `comment` | `true` writes the result as one comment in the pull request, and updates it after each push. A pull request from a fork has no right to do that; there the summary has the same text |
| `options` | Other options of the command, for example `--tablets --before https://example.com` |
| `wait` | How many seconds to wait until the address answers (default 60) |
| `name` | A name for the picture and the comment, when you check two pages with the same path |

The outputs are `errors`, `warnings`, `picture-url` and `report-url`. To see the result without stopping the build, add `continue-on-error: true` to the step.

The page's text is in the picture, the report and the comment. In a public repository everyone can read them, so do not check a private page there.

## Let Claude fix it

The [skill](skills/every-phone/SKILL.md) teaches Claude Code to check a page, fix the code, and check again. Copy the `skills/every-phone` folder into `~/.claude/skills/`, then ask:

> Check my page on every phone and fix it.

## Options

| Option | |
|---|---|
| `--out <file>` | Where to save the picture (default `every-phone.png`) |
| `--no-picture` | Do not save a picture |
| `--report report.html` | Also save an HTML report: one file, to open or send |
| `--save before.json` | Also save this check, to compare with later |
| `--before <file or address>` | Say what is fixed and what is new since then, and show both in the picture |
| `--watch` | Check again each time a file in this folder changes |
| `--all-pages` | Follow the links of the site, and check one page of each kind |
| `--max-pages 50` | How many pages `--all-pages` checks at most (default 20) |
| `--login` | Open a window to log in first |
| `--session login.json` | With `--login`, keep the login in this file. Without it, use the file |
| `--screens 320x568,667x375` | Check only these sizes |
| `--tablets` | Also check 20 tablet screens |
| `--apple`, `--samsung`, `--google`, `--android`, `--foldables` | Check only these phones, upright and sideways |
| `--all-devices` | Check all 41 sizes, upright and sideways |
| `--widths` | Also find every width from 320 to 1280 px at which the page breaks |
| `--webkit` | Use WebKit, the engine of Safari, on the sizes of iPhones and iPads |
| `--install-webkit` | Download WebKit once |
| `--no-menus` | Do not open menus, tabs and dialogs |
| `--json` | Print the result as JSON |

The exit code is 0 with no errors, 1 with errors, and 2 when the page could not be checked, so it can stop a build:

```yaml
- run: npx every-phone http://localhost:3000 --no-picture
```

See also [In every pull request](#in-every-pull-request). It also accepts an HTML file: `npx every-phone page.html`. If Chrome is somewhere unusual, set `CHROME_PATH`.

## Limits

- Contrast is measured on plain colours only. Text on a photo, a gradient or a blur is left out, because it cannot be sure. These two checks are not a full accessibility test; [axe](https://github.com/dequelabs/axe-core) looks at much more.
- It uses Chrome, or WebKit with `--webkit`. A real iPhone can still behave differently, so try important pages on one.
- On each screen it opens up to four menus and dropdowns, three tabs and three dialogs. It only taps a button that says what it opens, with `aria-expanded`, `aria-haspopup`, `role="tab"`, `popovertarget`, `command="show-modal"` or Bootstrap's `data-bs-toggle`. Any other button could be "Delete", so it is left alone.
- It does not fill in forms, so a page that comes after one, such as "Thank you for your order", has to be named. It follows links only with `--all-pages`.
- `--all-pages` looks at links, not at buttons that a script turns into links.
- When a menu, tab or dialog does not open, for example because something lies over its button, it says so: what is in it was not checked.
- While it opens things it stops the page from sending anything but simple reads.
- Content that changes by itself, such as adverts, can show up as fixed or new in a comparison.
- It can be wrong. If it reports something that is fine, please open an issue with the address.

## Contributing

Found a phone bug it misses? Add a small page with only that bug to `test/pages` and one line to `test/pages.test.js`. That is the most useful thing you can send.

```bash
npm install
npm test
```

## License

MIT
