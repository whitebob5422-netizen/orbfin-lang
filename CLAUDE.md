# Working on Orbfin

- Existing features must survive every change. Read `requirements/GUIDE.md` first. The list is `requirements/requirements.json`.
- A new feature or a fixed bug gets a requirement and a test that calls `proved('ID')` after its checks. A bug fix starts with a test that fails.
- Never delete a requirement, turn it into `open` or `human`, or fill in `retired`, `removed` or `approved` unless the owner of the repository decided so. Write who decided and when.
- Before a pull request: `node build.cjs`, `npm run verify -- --write`, `npm run verify`. Commit `dist/` and `requirements/` with the source. After a merge conflict in `dist/`, build again.
- Fill in `.github/pull_request_template.md`. Say which requirements were added or changed.
- The repository is public. Keep names, addresses and private notes out of it.
