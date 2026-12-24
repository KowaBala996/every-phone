# every-phone

**Check any web page on 15 phone screens with one command.** It finds what is broken, tells you how to fix it, and makes one picture you can share.

```bash
npx github:KowaBala996/every-phone https://example.com
```

![A tea shop page on 15 phone screens. Red boxes mark a table that is too wide and a Pay button hidden behind a cookie bar.](docs/example.png)

```text
✗ A control stays covered by a fixed bar
    "Pay now" is under "We use cookies"  body > main > button.pay
      on every screen
    Fix: Leave room for the bar, for example padding at the bottom of the page equal to its height.
    An open menu can go above the bar instead, with a higher z-index.
```

You need Node 20 or later, Git, and Chrome or Edge. Everything runs on your computer: no account, no key, nothing is uploaded.

## What it finds

| | Problem |
|---|---|
| ✗ | The page scrolls sideways, and what causes it |
| ✗ | A button is cut off at the edge and cannot be reached |
| ✗ | A button stays covered by a cookie bar or another fixed bar |
| ✗ | A menu is taller than the phone and does not scroll |
| ✗ | The page breaks after a menu is opened |
| ✗ | Two texts are printed over each other |
| ✗ | iPhones zoom in when a field is tapped |
| ✗ | A button is too small, or small and too close to another |
| ✗ | The viewport tag is missing |
| ! | A button is under the iPhone home bar |
| ! | A button is smaller than 44 × 44 |
| ! | Text is under 12px, or zoom is turned off |

✗ is an error. ! is a warning.

## The screens

Ten upright, from 320 px (the first iPhone SE) to an open foldable, and five sideways, where menus usually break. See [src/screens.js](src/screens.js).

## Let Claude fix it

The [skill](skills/every-phone/SKILL.md) teaches Claude Code to check a page, fix the code, and check again. Copy the `skills/every-phone` folder into `~/.claude/skills/`, then ask:

> Check my page on every phone and fix it.

## Options

| Option | |
|---|---|
| `--out <file>` | Where to save the picture (default `every-phone.png`) |
| `--no-picture` | Do not save a picture |
| `--screens 320x568,667x375` | Check only these sizes |
| `--no-menus` | Do not open menus |
| `--json` | Print the result as JSON |

The exit code is 0 with no errors, 1 with errors, and 2 when the page could not be checked, so it can stop a build:

```yaml
- run: npx github:KowaBala996/every-phone http://localhost:3000 --no-picture
```

It also accepts an HTML file: `npx github:KowaBala996/every-phone page.html`. If Chrome is somewhere unusual, set `CHROME_PATH`.

## Limits

- It uses Chrome. A real iPhone can still behave differently, so try important pages on one.
- It opens up to four menus on each screen. It does not sign in, fill in forms or follow links.
- While it opens menus it stops the page from sending anything but simple reads.
- It can be wrong. If it reports something that is fine, please open an issue with the address.

## Contributing

Found a phone bug it misses? Add a small page with only that bug to `test/pages` and one line to `test/pages.test.js`. That is the most useful thing you can send.

```bash
npm install
npm test
```

## License

MIT
