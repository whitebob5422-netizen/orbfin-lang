// What the page starts with. `source` is an ordinary code block of a note.
globalThis.EXAMPLES=[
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
`}
];
