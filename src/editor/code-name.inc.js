// The name to show above a code block, from the words after its fence.
const codeNames=Object.fromEntries(Object.entries({
  Python:'python py python3',JavaScript:'javascript js mjs cjs node',TypeScript:'typescript ts mts cts',JSX:'jsx',TSX:'tsx',Java:'java',Kotlin:'kotlin kt',Swift:'swift',C:'c h','C++':'cpp c++ cc cxx hpp','C#':'csharp cs c#','F#':'fsharp fs f#','Visual Basic':'vb vbnet','Objective-C':'objc objectivec objective-c',
  Go:'go golang',Rust:'rust rs',Ruby:'ruby rb',PHP:'php',Perl:'perl pl',R:'r',Julia:'julia jl',MATLAB:'matlab',Scala:'scala',Haskell:'haskell hs',Lua:'lua',Dart:'dart',Elixir:'elixir ex exs',Clojure:'clojure clj',
  Shell:'shell sh shellscript zsh',Bash:'bash',Console:'console shellsession',PowerShell:'powershell ps1 pwsh',Batch:'bat batch cmd',HTML:'html htm',CSS:'css',Sass:'sass scss',Less:'less',XML:'xml svg',Vue:'vue',Svelte:'svelte',
  JSON:'json json5 jsonc',YAML:'yaml yml',TOML:'toml',INI:'ini properties',CSV:'csv',SQL:'sql mysql postgresql postgres sqlite plsql',GraphQL:'graphql gql',Markdown:'markdown md',LaTeX:'latex tex',Diff:'diff patch',Dockerfile:'dockerfile docker',Makefile:'makefile make',CMake:'cmake',Terraform:'terraform hcl tf',Mermaid:'mermaid',Orbfin:'orbfin',Text:'text txt plaintext plain'
}).flatMap(([name,words])=>words.split(' ').map(w=>[w,name])));
/** '```py title="a"' has the info 'py title="a"' and the name Python. Unknown words stay as they are. */
function codeName(info) {
  const word=info.trim().match(/^\{?\.?([^\s{},:]+)/)?.[1]??'';
  return Object.hasOwn(codeNames,word.toLowerCase())?codeNames[word.toLowerCase()]:word;
}
