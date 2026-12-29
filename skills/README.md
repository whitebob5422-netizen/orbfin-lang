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

ほかの AI には、まだ道具を配っていません。手引きだけのときは、チャットの返事は注釈のない Mermaid になります。

## 試し方

次の2つを頼み、できた `.md` を Orbfin のエディタで開きます。

1. 「備品の貸し出し手順を、流れ図の入った Markdown の文書にして。返却が遅れたときの扱いも入れて」
2. 写真を文書と同じフォルダーに置き、「この写真の注意点を2つ、写真に注釈を付けた Markdown の文書にして」

図の下にエラーが出ないこと、注釈が正しい所を指すこと、注釈が本文の繰り返しになっていないことを見ます。写真の指す位置は、少しずれることがあります。

## 直すとき

手引きの例と一覧は `node tests/skill.cjs` で確かめます。Microsoft 365 Copilot のエージェントの指示に入るよう、8,000文字以内に保ちます。
