# AI に渡す手引き

[orbfin/SKILL.md](orbfin/SKILL.md) は、AI に orbfin の書き方を教える手引きです。渡しておくと、AI が Markdown の文書を書くときに、図や写真へ注釈を付けられます。できた図は Orbfin のエディタで開いて直せます。

形式は [Agent Skills](https://agentskills.io/) に合わせています。フォルダーの名前 `orbfin` は変えずに置いてください。

## 入れ方

| AI | 置く場所 | 呼び出し方 |
|---|---|---|
| Claude Code | `~/.claude/skills/orbfin/SKILL.md` | 自動。確実に使うときは `/orbfin` |
| Codex | `~/.agents/skills/orbfin/SKILL.md` | 自動。確実に使うときは `$orbfin` |
| GitHub Copilot | Codex と同じ場所を読む | 自動。確実に使うときは「orbfin の手引きを使って」と書く |
| Microsoft 365 Copilot(Cowork) | プラグインの画面で `orbfin` フォルダーの ZIP をアップロードする。または OneDrive の `Documents/Cowork/skills/orbfin/SKILL.md` | 自動 |
| Microsoft 365 Copilot(Cowork を使えないとき) | 「新しいエージェント」の「構成」で、指示の欄に `SKILL.md` の2つ目の `---` より下を貼る | 作ったエージェントを選ぶ |

`~` は自分のホームフォルダーです。Windows では `C:\Users\自分の名前` に当たります。1つのプロジェクトだけで使うときは、プロジェクトの中の `.claude/skills/` と `.agents/skills/` に置きます。

会社の契約や管理者の設定によって、Cowork やエージェントの作成を使えないことがあります。Microsoft 365 Copilot の画面では orbfin の図は描かれません。返ってきた Markdown を `.md` ファイルに保存し、Orbfin のエディタで開きます。

## チャットの返事に図を出す

VS Code の拡張機能 Orbfin は、この手引きと、図を出す道具 `show_figure` を Copilot のチャットに渡します(試験的)。拡張機能を入れたら、Copilot のための手引きを別に置く必要はありません。道具のソースは [integrations/mcp](../integrations/mcp) です。

Claude Code と Codex にも、同じ道具を入れられます。Node.js 20 以降が要ります。

1. `integrations/vscode` で `npm install` と `node build.cjs` を実行し、できた `lib/mcp` フォルダーを `~/.orbfin/mcp` に写します。
2. 使う方のコマンドを実行します。Windows では PowerShell を使います。
   - Claude Code: `claude mcp add -s user orbfin -- node "$HOME/.orbfin/mcp/server.mjs"`
   - Codex: `codex mcp add orbfin -- node "$HOME/.orbfin/mcp/server.mjs"`

ターミナルには図を描けないので、返事には、図をブラウザーで開くリンクが付きます。道具を入れず手引きだけのときは、チャットの返事は注釈のない Mermaid になります。

## AI が自分から使わないとき

AI がいつも読むファイルに、次の1行を足します。Claude Code は `~/.claude/CLAUDE.md`、Codex は `~/.codex/AGENTS.md` です。

> 返事や Markdown の文書に図があると分かりやすいときは、orbfin スキルを読み、図を入れる。チャットの返事では道具 show_figure で見せる。

Codex には、この1行を必ず足してください。Codex CLI 0.180.0 で確かめると、初期設定では手引きの名前だけが AI に渡り、いつ使うかの説明は渡りませんでした。

## 試し方

次の2つを頼み、できた `.md` を Orbfin のエディタで開きます。

1. 「備品の貸し出し手順を、流れ図の入った Markdown の文書にして。返却が遅れたときの扱いも入れて」
2. 写真を文書と同じフォルダーに置き、「この写真の注意点を2つ、写真に注釈を付けた Markdown の文書にして」

図の下にエラーが出ないこと、注釈が正しい所を指すこと、注釈が本文の繰り返しになっていないことを見ます。写真の指す位置は、少しずれることがあります。

## 直すとき

手引きの例と一覧は `node tests/skill.cjs` で確かめます。Microsoft 365 Copilot のエージェントの指示に入るよう、8,000文字以内に保ちます。
