// Write the plugin as a repository of its own. Obsidian reads manifest.json and
// README.md at the top of a repository, and reviews all the code in it.
//   node standalone.cjs FOLDER
'use strict';
const fs=require('node:fs'),path=require('node:path');
const out=process.argv[2];
if(!out){console.error('Usage: node standalone.cjs FOLDER');process.exit(2)}
const from=(...p)=>path.join(__dirname,...p),write=(f,text)=>{const to=path.join(out,f);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,text)};
const manifest=require('./manifest.json'),own=require('./package.json'),{version}=require('../../package.json');
for(const f of ['README.md','README.ja.md','manifest.json','build.cjs','src/styles.css'])write(f,fs.readFileSync(from(f)));
write('LICENSE',fs.readFileSync(from('../../LICENSE')));
let code=fs.readFileSync(from('src/main.js'),'utf8');
for(const [inside,name] of [["'../../../dist/orbfin-editor.mjs'","'orbfin/editor'"],["'../../../note/video.mjs'","'orbfin/video'"]]){
  if(!code.includes(inside))throw Error('src/main.js no longer imports '+inside);
  code=code.replace(inside,name);
}
write('src/main.js',code);
write('package.json',JSON.stringify({...own,private:undefined,description:manifest.description,repository:{type:'git',url:'git+https://github.com/whitebob5422-netizen/orbfin-obsidian.git'},dependencies:{...own.dependencies,orbfin:version},devDependencies:{...own.devDependencies,'@codemirror/commands':'^6.0.0','@codemirror/language':'^6.0.0','@codemirror/state':'^6.0.0','@codemirror/view':'^6.0.0',obsidian:'latest'},private:true},null,2)+'\n');
write('versions.json',JSON.stringify({[manifest.version]:manifest.minAppVersion},null,2)+'\n');
write('.gitignore','node_modules/\nplugin/\n');
write('.github/workflows/release.yml',`name: release
# A tag such as ${manifest.version}, the same as in manifest.json, builds the plugin and puts
# its three files on a release. Obsidian offers that release to everyone.
on:
  push:
    tags: ['[0-9]+.[0-9]+.[0-9]+']
permissions:
  contents: write
  id-token: write
  attestations: write
jobs:
  plugin:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: {node-version: 22}
      - name: Tag matches the version of the plugin
        run: test "$GITHUB_REF_NAME" = "$(node -p "require('./manifest.json').version")"
      - run: npm install --ignore-scripts --no-audit --no-fund
      - run: npm run build
      - uses: actions/attest-build-provenance@v4
        with: {subject-path: 'plugin/*'}
      - run: gh release create "$GITHUB_REF_NAME" --title "$GITHUB_REF_NAME" plugin/main.js plugin/manifest.json plugin/styles.css
        env:
          GH_TOKEN: \${{ github.token }}
`);
console.log('Wrote '+out);
