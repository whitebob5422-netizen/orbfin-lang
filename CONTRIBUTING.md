# Contributing

Thank you for looking at Orbfin. English and Japanese are both fine. / 日本語でも歓迎します。

## Report a problem or ask for something

Open an [issue](https://github.com/whitebob5422-netizen/orbfin-lang/issues/new/choose). The text of the figure and the version you use help most. Remove anything private first: issues are public.

One person maintains Orbfin in spare time. An answer can take a week.

## Change the code

For anything larger than a small fix, open an issue first, so that nobody works in vain.

You need Node.js 18 or later. The library has no packages to install.

```sh
node build.cjs     # builds dist/ from src/
npm test           # tests without a browser
```

The tests with a browser need Playwright and Chromium:

```sh
npm install --no-save playwright@1.63.0
npx playwright install chromium
npm run verify     # every test, compared with the list of requirements
```

- `src/` holds the library, `integrations/` the VS Code, Obsidian, PowerPoint and Electron parts, `site/` the page to try Orbfin.
- Commit `dist/` together with the source it was built from.
- Existing features must survive. They are listed in [requirements/README.md](requirements/README.md) (Japanese). For a new feature or a fixed bug, add a requirement and a test that proves it. If the Japanese is in the way, describe it in the pull request and a maintainer adds it.
- The code you send is published under the [MIT license](LICENSE).
