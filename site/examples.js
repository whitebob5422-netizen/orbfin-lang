// What the page starts with. `source` is an ordinary code block of a note.
globalThis.EXAMPLES=[
  {id:'note',language:'markdown',title:{en:'Whole note',ja:'ノート全体'},source:{en:`# Releasing the shop

Every change goes through the same **three steps**. Type here, or change the figures.

\`\`\`mermaid
flowchart LR
  push[Push] --> test{Tests pass?}
  test -->|Yes| deploy([Deploy])
  test -->|No| fix[Fix]
  deploy --> log[(Release log)]
%% orbfin log icon=database
%% orbfin note1: note "Stops here at night" labels deploy color=red
\`\`\`

## Who does what

| Step | Who | Limit |
|---|---|---|
| Tests | CI | 10 min |
| Deploy | On call | 30 min |

- [x] Ask for a token
- [ ] Set up the deployment as below

\`\`\`orbfin
figure annotation "Where to set up a deployment"
photo: image src="settings.png" alt="The settings page of a deployment tool" size=[600,350]
mark1: frame labels photo at=[61%,27%] size=[70%,19%] color=red
note1: note "Copy the token first" labels photo at=[92%,28%] offset=[-20,-130] color=red
\`\`\`
`,ja:`# お店のサイトを公開する

変更はいつも、同じ**3つの手順**で公開します。文章も図も、ここで直せます。

\`\`\`mermaid
flowchart LR
  push[変更を送る] --> test{試験に合格?}
  test -->|はい| deploy([公開])
  test -->|いいえ| fix[直す]
  deploy --> log[(公開の記録)]
%% orbfin log icon=database
%% orbfin note1: note "夜間はここで止める" labels deploy color=red
\`\`\`

## 担当

| 手順 | 担当 | 目安 |
|---|---|---|
| 試験 | 自動 | 10分 |
| 公開 | 当番 | 30分 |

- [x] トークンをもらう
- [ ] 下の画面で公開の設定をする

\`\`\`orbfin
figure annotation "公開の設定をする所"
photo: image src="settings.png" alt="公開ツールの設定画面" size=[600,350]
mark1: frame labels photo at=[61%,27%] size=[70%,19%] color=red
note1: note "先にトークンを控える" labels photo at=[92%,28%] offset=[-20,-130] color=red
\`\`\`
`}},
  {id:'api',language:'mermaid',title:{en:'API and queue',ja:'API とキュー'},source:`flowchart LR
  app[Web app] --> api[Orders API]
  api --> queue[[Job queue]]
  queue --> worker[Worker]
  worker --> db[(Orders DB)]
  worker -->|fails| retry[Retry]
%% orbfin db icon=database
%% orbfin note1: note "Answers in 200 ms, before the work is done" labels api color=blue
%% orbfin note2: note "3 tries, then an alert" labels retry color=red
`},
  {id:'login',language:'mermaid',title:{en:'Login sequence',ja:'ログインの流れ'},source:`sequenceDiagram
  participant B as Browser
  participant A as API
  participant I as Identity provider
  B->>A: GET /me
  A-->>B: 401
  B->>I: Sign in
  I-->>B: Code
  B->>A: POST /session
  A->>I: Exchange code
  A-->>B: Cookie
%% orbfin note1: note "Short-lived, used once" labels "Code" offset=[330,40] color=red
`},
  {id:'agent',language:'mermaid',title:{en:'AI agent loop',ja:'AI エージェントの流れ'},source:`flowchart TD
  ask([Request]) --> plan[Plan]
  plan --> tool[Call a tool]
  tool --> check{Done?}
  check -->|No| plan
  check -->|Yes| answer([Answer])
%% orbfin note1: note "Stop after 10 rounds" labels check color=red
%% orbfin note2: note "Read-only tools run without asking" labels tool color=blue
`},
  {id:'screen',language:'orbfin',title:{en:'Screenshot',ja:'画面写真'},source:`figure annotation "Where to set up a deployment"
photo: image src="settings.png" alt="The settings page of a deployment tool" size=[720,420]
mark1: frame labels photo at=[61%,27%] size=[70%,19%] color=red
note1: note "Copy the token first. It is shown only once." labels photo at=[92%,28%] offset=[40,-150] color=red
note2: note "Turn this off for manual releases" labels photo at=[92%,72%] offset=[60,130] color=blue
`},
  {id:'sketch',language:'orbfin',title:{en:'Drawing',ja:'作図'},source:{en:`figure annotation "Photographing parts on a conveyor from above"
slide size=[900,520]
view: polygon at=[400,275] size=[240,230] points=[[42,0],[58,0],[100,100],[0,100]] fill=#FFF3B0 border=#E0A800 alpha=60 dashed
cam: box "Camera" at=[400,80] size=[120,70] color=navy solid bold
lens: trapezoid at=[400,138] size=[60,34] color=gray solid
light1: box "Light" at=[215,250] size=[90,34] color=amber solid rotate=-35
light2: box "Light" at=[585,250] size=[90,34] color=amber solid rotate=35
work: box "Part" at=[400,380] size=[150,40] color=mint solid bold
belt: box at=[400,416] size=[640,28] color=gray solid
r1: circle at=[100,416] size=52 color=gray
r2: circle at=[700,416] size=52 color=gray
flow: arrow "Travel" at=[400,480] size=[180,44] color=blue
pc: box "Vision PC" at=[770,130] size=[140,64] color=blue
cam -> pc "Images"
`,ja:`figure annotation "コンベア上のワークを上から撮るポンチ絵"
slide size=[900,520]
view: polygon at=[400,275] size=[240,230] points=[[42,0],[58,0],[100,100],[0,100]] fill=#FFF3B0 border=#E0A800 alpha=60 dashed
cam: box "カメラ" at=[400,80] size=[120,70] color=navy solid bold
lens: trapezoid at=[400,138] size=[60,34] color=gray solid
light1: box "照明" at=[215,250] size=[90,34] color=amber solid rotate=-35
light2: box "照明" at=[585,250] size=[90,34] color=amber solid rotate=35
work: box "ワーク" at=[400,380] size=[150,40] color=mint solid bold
belt: box at=[400,416] size=[640,28] color=gray solid
r1: circle at=[100,416] size=52 color=gray
r2: circle at=[700,416] size=52 color=gray
flow: arrow "搬送" at=[400,480] size=[180,44] color=blue
pc: box "判定用PC" at=[770,130] size=[140,64] color=blue
cam -> pc "画像"
`}}
];
