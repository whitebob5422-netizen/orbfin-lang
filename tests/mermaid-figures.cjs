// One or more figures for every diagram type of Mermaid, with the targets each
// must offer. A missing target means that Mermaid renamed something which
// src/mermaid-scan.inc.js or src/mermaid-kinds.inc.js relies on.
//   move, group, still  a part and a group to move, a connector that must stay
//   since               the first major version of Mermaid with this type
// Figures without %% orbfin lines get a set of them from the test.
// In the first one a_b->c could also be read as a->b_c in the ids of version 12.
'use strict';
module.exports={
  flowchart:{
    source:`flowchart LR
  shot[撮影] --> judge{合格?}
  subgraph line[検査ライン]
    shot
    judge
  end
  judge -->|はい| ok([出荷])
  judge -.->|いいえ| ng[(記録)]
  ng ==> shot
  shot --> ok
  shot --> ok
  line --> a_b
  a_b --> c
  c --> b_c
  b_c --> a
  日本語 --> with-dash
%% orbfin shot icon=camera
%% orbfin ng image="camera"
%% orbfin note1: note "幅 0.2mm 以上をキズとみなす" labels judge
%% orbfin img1: image src="camera" shows shot offset=[-40,195] size=[210,140]
%% orbfin note2: note "このねじを先に締める" labels img1 at=[74.4%,48%] offset=[20,112] color=blue
%% orbfin num1: badge "1" labels ok
%% orbfin mark1: frame labels ng color=amber dashed
%% orbfin note3: note "二本目" labels shot->ok#2
%% orbfin note4: note "表示名で指定" labels "いいえ"
%% orbfin note5: note "囲み" labels line
%% orbfin note6: note "下線を含む名前" labels a_b->c`,
    nodes:['shot','judge','ok','ng','a_b','c','a','b_c','日本語','with-dash'],groups:['line'],
    edges:['shot->judge','judge->ok','judge->ng','ng->shot','shot->ok','shot->ok#2','line->a_b','a_b->c','c->b_c','b_c->a','日本語->with-dash'],
    move:'ok',group:'line',still:'c->b_c'},
  class:{
    source:`classDiagram
  class Camera["カメラ"] {
    +string model
    +shoot()
  }
  Camera --> Image : 作る
  Image <|-- Png
  Camera "1" --> "*" Image
  Camera *-- Lens
  namespace Optics {
    class Lens
  }
  Image_Set o-- Image
%% orbfin note1: note "撮るたびに1枚" labels "+shoot()"
%% orbfin note2: note "1対多" labels Camera->Image#2 color=blue
%% orbfin note3: note "作る" labels "作る"
%% orbfin num1: badge "A" labels Lens
%% orbfin mark1: frame labels Image_Set->Image`,
    nodes:['Camera','Image','Png','Lens','Image_Set'],groups:['Optics'],
    edges:['Camera->Image','Image->Png','Camera->Image#2','Camera->Lens','Image_Set->Image'],move:'Png',group:'Optics',still:'Camera->Image'},
  sequence:{
    source:`sequenceDiagram
  autonumber
  participant c as カメラ
  actor p as 検査員
  participant 記録
  c->>p: 画像
  p-->>c: 判定
  loop 毎日
    c->>p: 長い説明<br/>二行目
  end
  Note over c,p: メモ
  p->>p: 自己確認
  p-)記録: 保存
%% orbfin c icon=camera
%% orbfin note1: note "毎分30枚" labels c->p#2
%% orbfin note2: note "人が最後に見る" labels p color=blue
%% orbfin note3: note "メモへ" labels "メモ"
%% orbfin note4: note "自分へ" labels p->p
%% orbfin num1: badge "1" labels p->c
%% orbfin mark1: frame labels "保存"
%% orbfin img1: image src="camera" shows 記録`,
    nodes:['c','p','記録'],groups:[],edges:['c->p','p->c','c->p#2','p->p','p->記録']},
  swimlane:{
    source:`swimlane-beta LR
  subgraph お客様
    browse[商品を選ぶ]
    pay[支払う]
  end
  subgraph 倉庫
    pick[棚から集める]
    ship[発送する]
  end
  subgraph 経理
    bill[請求を立てる]
  end
  browse --> pay
  pay --> pick
  pick --> ship
  pay --> bill`,
    nodes:['browse','pay','pick','ship','bill'],groups:['お客様','倉庫','経理'],
    edges:['browse->pay','pay->pick','pick->ship','pay->bill']},
  agentflow:{since:12,
    source:`agentflow LR
  a["A a"]@{ shape: task }
  flow g["G"]
    b["B"]@{ shape: tool }
  end
  a -->|渡す| b
  a --> g`,
    nodes:['a','b'],groups:['g'],
    edges:['a->b','a->g'],
    move:'b',group:'g'},
  state:{
    source:`stateDiagram-v2
  state "撮影 する" as shot
  [*] --> shot
  shot --> judge: 画像
  judge --> [*]
  judge --> judge: 再判定
  state work {
    [*] --> w1
    w1 --> w2
    w2 --> [*]
  }
  judge --> work
  state c <<choice>>
  work --> c
  note right of shot : メモ`,
    nodes:['[*]','[*]#2','shot','judge','[*]#3','w1','w2','[*]#4','c','"メモ"'],groups:['work'],
    edges:['[*]->shot','shot->judge','judge->[*]','judge->judge','[*]->w1','w1->w2','w2->[*]','judge->work','work->c','shot->"メモ"'],
    move:'w1',group:'work'},
  er:{
    source:`erDiagram
  A_B ||--o{ C-D : has
  "顧客 表" ||--|| A_B : x
  C-D ||--o{ C-D : self`,
    nodes:['A_B','C-D','"顧客 表"'],groups:[],
    edges:['A_B->C-D','"顧客 表"->A_B','C-D->C-D'],
    move:'"顧客 表"'},
  usecase:{since:12,
    source:`usecase-beta
direction LR
actor user("お客様")
systemBoundary shop["ネットショップ"]
  browse("商品を見る")
  pay("支払う")
end
user --> browse
user --> pay`,
    nodes:['user','browse','pay'],groups:['shop'],
    edges:['user->browse','user->pay'],
    move:'pay',group:'shop'},
  requirement:{
    source:`requirementDiagram
  requirement speed {
    id: R1
    text: "1個 0.5秒以内に判定"
    risk: high
    verifymethod: test
  }
  requirement miss {
    id: R2
    text: "不良の見逃しをゼロに近づける"
    risk: high
    verifymethod: analysis
  }
  element camera {
    type: "カメラ"
  }
  element model {
    type: "判定ソフト"
  }
  camera - satisfies -> speed
  model - satisfies -> speed
  model - satisfies -> miss`,
    nodes:['speed','miss','camera','model'],groups:[],
    edges:['camera->speed','model->speed','model->miss'],
    move:'model'},
  c4:{
    source:`C4Container
  Person(u, "お客様")
  System_Boundary(b1, "通販") {
    Container(web, "画面", "JS", "説明")
    ContainerDb(db, "倉庫")
  }
  Rel(u, web, "使う", "HTTPS")
  Rel(web, db, "読む")
  BiRel(u, db, "両方")`,
    nodes:['u','web','db'],groups:['"通販"'],
    edges:['u->web','web->db','u->db'],
    move:'web',group:'"通販"'},
  architecture:{
    source:`architecture-beta
  group cloud(cloud)[クラウド]
  service a(internet)[入口]
  service b(server)[サーバー] in cloud
  service c(database)[DB] in cloud
  junction j
  a:R -[通信]-> L:b
  b:B -- T:c
  a:B -- T:j
  j:R --> L:c`,
    nodes:['a','b','c','j'],groups:['cloud'],
    edges:['a->b','b->c','a->j','j->c'],
    move:'c',group:'cloud'},
  block:{
    source:`block
columns 3
  a["A"] space b(("B"))
  block:grp:2
    c d
  end
  e<["矢印"]>(right)
  a -- "送る" --> b
  a --> c`,
    nodes:['a','b','c','d','e'],groups:['grp'],
    edges:['a->b','a->c'],
    move:'b',group:'grp'},
  mindmap:{
    source:`mindmap
  root)中心(
    A["角 の 名前"]
      同じ
    B((丸))
      同じ
    C{{六角}}`,
    nodes:['"中心"','"角 の 名前"','"同じ"','"丸"','"同じ"#2','"六角"'],groups:[],
    edges:['"中心"->"角 の 名前"','"角 の 名前"->"同じ"','"中心"->"丸"','"丸"->"同じ"#2','"中心"->"六角"'],
    move:'"丸"'},
  'mindmap 2':{
    source:`mindmap
  root((orbfin))
    図の種類
      構成図
      ポンチ絵
      写真注釈
    使う人
      開発者
      現場の担当
    出し方
      Markdown
      スライド`,
    nodes:['"orbfin"','"図の種類"','"構成図"','"ポンチ絵"','"写真注釈"','"使う人"','"開発者"','"現場の担当"','"出し方"','"Markdown"','"スライド"'],groups:[],
    edges:['"orbfin"->"図の種類"','"図の種類"->"構成図"','"図の種類"->"ポンチ絵"','"図の種類"->"写真注釈"','"orbfin"->"使う人"','"使う人"->"開発者"','"使う人"->"現場の担当"','"orbfin"->"出し方"','"出し方"->"Markdown"','"出し方"->"スライド"'],
    move:'"使う人"'},
  'er 2':{
    source:`erDiagram
  CUSTOMER ||--o{ ORDERS : "注文する"
  ORDERS ||--|{ LINE : "含む"
  PRODUCT ||--o{ LINE : "売れる"
  CUSTOMER["顧客"] {
    int id PK
    string name
    string email
  }
  ORDERS["注文"] {
    int id PK
    int customer_id FK
    date ordered_at
  }
  LINE["注文明細"] {
    int order_id FK
    int product_id FK
    int quantity
  }
  PRODUCT["商品"] {
    int id PK
    string name
    int price
  }`,
    nodes:['CUSTOMER','ORDERS','LINE','PRODUCT'],groups:[],
    edges:['CUSTOMER->ORDERS','ORDERS->LINE','PRODUCT->LINE'],
    move:'ORDERS'},
  'agentflow 2':{since:12,
    source:`agentflow TB
  brief["リリース概要"]@{ shape: input }
  flow writer["下書き担当"]
    draft["告知文を書く"]@{ shape: task }
    lookup["変更履歴を検索"]@{ shape: tool }
    draft --> lookup
  end
  flow reviewer["確認担当"]
    check["事実を確かめる"]@{ shape: task }
    ok["正しい?"]@{ shape: decision }
    check --> ok
  end
  publish["公開する"]@{ shape: action }
  brief --> writer
  writer --> reviewer
  ok --> publish`,
    nodes:['brief','draft','lookup','check','ok','publish'],groups:['writer','reviewer'],
    edges:['draft->lookup','check->ok','brief->writer','writer->reviewer','ok->publish'],
    move:'check',group:'reviewer'},
  eventmodeling:{
    source:`eventmodeling
tf 01 ui Shop.Cart
tf 02 cmd AddItem { a: 1 }
tf 03 evt ItemAdded
tf 04 rmo CartItems ->> 03`,
    nodes:['"Cart"','"AddItem"','"ItemAdded"','"CartItems"'],groups:['"UI/A: Shop"','"Command/Read Model"','"Events"'],
    edges:['"Cart"->"AddItem"','"AddItem"->"ItemAdded"','"ItemAdded"->"CartItems"']},
  packet:{
    source:`packet
0-7: "種別"
8-15: "長さ"
16-31: "送信元"
32-47: "宛先"
48-63: "検査値"
64-95: "本文"`,
    nodes:['"種別"','"長さ"','"送信元"','"宛先"','"検査値"','"本文"'],groups:[],
    edges:[]},
  railroad:{
    source:`railroad-ebnf-beta
title "注文番号の書き方"
order = "A" , "-" , digit , { digit } ;
digit = "0" | "1" | "2" | "3" ;`,
    nodes:['"A"','"-"','"digit"','"digit"#2','"0"','"1"','"2"','"3"'],groups:['"order"','"digit"#3'],
    edges:[]},
  'railroad abnf':{
    source:`railroad-abnf-beta
order = "A" digit ;
digit = "0" / "1" ;`,
    nodes:['"A"','"digit"','"0"','"1"'],groups:['"order"','"digit"#2'],
    edges:[]},
  'railroad peg':{
    source:`railroad-peg-beta
order <- "A" digit ;
digit <- "0" / "1" ;`,
    nodes:['"A"','"digit"','"0"','"1"'],groups:['"order"','"digit"#2'],
    edges:[]},
  'railroad syntax':{
    source:`railroad-beta
order = sequence(terminal("A"), nonterminal("digit")) ;`,
    nodes:['"A"','"digit"'],groups:['"order"'],
    edges:[]},
  treeview:{
    source:`treeView-beta
"root dir"
    "a.js"
    "sub"
        "a.js"`,
    nodes:['"/"','"root dir"','"a.js"','"sub"','"a.js"#2'],groups:[],
    edges:[]},
  gantt:{
    source:`gantt
  title 新機能の公開まで
  dateFormat YYYY-MM-DD
  axisFormat %m/%d
  section 設計
  画面の設計 :a1, 2027-01-11, 5d
  データの設計 :a2, 2027-01-13, 5d
  section 開発
  実装 :b1, after a2, 10d
  テスト :b2, after b1, 5d
  section 公開
  社内で試す :c1, after b2, 4d
  公開 :milestone, c2, after c1, 0d`,
    nodes:['a1','a2','b1','b2','c1','c2'],groups:[],
    edges:[]},
  'gantt 2':{
    source:`gantt
  title T
  dateFormat YYYY-MM-DD
  section S
  設計 : 2027-01-01, 5d
  実装 する :crit, active, b1, 2027-01-06, 10d
  短 : done, 2027-01-06, 1d`,
    nodes:['"設計"','b1','"短"'],groups:[],
    edges:[]},
  timeline:{
    source:`timeline
  section 初期
    2020 : 開始 : 二つ目
  section 後期
    2021 : 終了`,
    nodes:['"初期"','"後期"','"2020"','"開始"','"二つ目"','"2021"','"終了"'],groups:[],
    edges:[]},
  kanban:{
    source:`kanban
  Todo
    [文書を書く]
    docs[試す]@{ assigned: '佐藤', priority: 'High', ticket: 'MC-1' }
  id9[作業中]
    id8[x y]`,
    nodes:['文書を書く','docs','id8'],groups:['Todo','id9'],
    edges:[]},
  journey:{
    source:`journey
  title 初めての注文
  section 探す
    検索する: 4: お客様
    比べる: 2: お客様
  section 買う
    住所を入力: 1: お客様
    支払う: 3: お客様
  section 届く
    受け取る: 5: お客様, 配送`,
    nodes:['"検索する"','"比べる"','"住所を入力"','"支払う"','"受け取る"'],groups:['"探す"','"買う"','"届く"'],
    edges:[]},
  gitgraph:{
    source:`gitGraph TB:
  commit
  commit tag: "v1"
  branch dev
  commit type: HIGHLIGHT
  checkout main
  commit id: "fix-1" type: REVERSE
  merge dev`,
    nodes:['commit','commit#2','commit#3','fix-1','commit#5','main','dev'],groups:[],
    edges:['commit->commit#2','commit#2->commit#3','commit#2->fix-1','fix-1->commit#5','commit#3->commit#5']},
  'gitgraph 2':{
    source:`gitGraph
  commit id: "初版"
  branch develop
  commit id: "画面を追加"
  commit id: "注釈を追加"
  checkout main
  commit id: "緊急修正"
  merge develop id: "公開 v1.0"
  commit id: "文言修正"`,
    nodes:['初版','画面を追加','注釈を追加','緊急修正','"公開 v1.0"','文言修正','main','develop'],groups:[],
    edges:['初版->画面を追加','画面を追加->注釈を追加','初版->緊急修正','緊急修正->"公開 v1.0"','注釈を追加->"公開 v1.0"','"公開 v1.0"->文言修正']},
  quadrant:{
    source:`quadrantChart
  title やることの優先順位
  x-axis 手間が小さい --> 手間が大きい
  y-axis 効果が小さい --> 効果が大きい
  quadrant-1 計画して進める
  quadrant-2 すぐやる
  quadrant-3 あとで
  quadrant-4 やらない
  注釈: [0.3, 0.85]
  アイコン: [0.2, 0.6]
  自動配置: [0.8, 0.75]
  3D表示: [0.85, 0.2]`,
    nodes:['"3D表示"','"自動配置"','"アイコン"','"注釈"'],groups:['quadrant-1','quadrant-2','quadrant-3','quadrant-4'],
    edges:[]},
  ishikawa:{
    source:`ishikawa-beta
  写真がぼける
    カメラ
      レンズの汚れ
      ピントのずれ
    照明
      明るさ不足
    ワーク
      動きが速い
    作業
      固定ねじのゆるみ`,
    nodes:['"写真がぼける"','"カメラ"','"ピントのずれ"','"レンズの汚れ"','"照明"','"明るさ不足"','"ワーク"','"動きが速い"','"作業"','"固定ねじのゆるみ"'],groups:[],
    edges:[]},
  venn:{
    source:`venn-beta
  title 良い機能の条件
  set Want["欲しい"]
  set Can["作れる"]
  set Pay["続けられる"]
  union Want,Can["試作向き"]
  union Can,Pay["堅実"]
  union Want,Pay["将来"]
  union Want,Can,Pay["本命"]`,
    nodes:['Want','Can','Pay','Want,Can','Can,Pay','Want,Pay','Want,Can,Pay'],groups:[],
    edges:[]},
  'venn 2':{
    source:`venn-beta
  set A_B
  set C["c c"]
  union A_B,C`,
    nodes:['A_B','C','A_B,C'],groups:[],
    edges:[]},
  wardley:{
    source:`wardley-beta
title t
size [900, 600]
component Web App [0.79, 0.55]
component DB [0.3, 0.6] (build)
Web App -> DB
evolve DB 0.8
note "メモ" [0.2, 0.2]`,
    nodes:['"Web App"','"DB"'],groups:[],
    edges:['"Web App"->"DB"']},
  cynefin:{
    source:`cynefin-beta
  title t
  complex
    "原因を探る"
  complicated
    "性能"
  clear
    "再起動"
  chaotic
    "止血"
  confusion
    "不明"
  complex --> complicated : "知識"
  clear --> chaotic`,
    nodes:['"原因を探る"','"性能"','"止血"','"再起動"','"不明"'],groups:['complex','complicated','chaotic','clear','confusion'],
    edges:[]},
  pie:{
    source:`pie
  "少" : 5
  "多" : 60
  "中" : 35`,
    nodes:['"少"','"多"','"中"'],groups:[],
    edges:[]},
  xychart:{
    source:`xychart horizontal
  x-axis [a, b, "c d"]
  y-axis 0 --> 10
  bar [1, 5, 9]
  bar [2, 3, 4]
  line [3, 3, 3]`,
    nodes:['"a"','"b"','"c d"','"a"#2','"b"#2','"c d"#2','"a"#3','"b"#3','"c d"#3'],groups:[],
    edges:[]},
  'xychart numbers':{
    source:`xychart
  x-axis 0 --> 10
  bar [1, 5, 9]
  line [3, 4, 5]`,
    nodes:['bar','bar#2','bar#3','line','line#2','line#3'],groups:[],
    edges:[]},
  radar:{
    source:`radar-beta
  axis a, b, c
  curve m{1,2,3}
  curve n["N n"]{3,2,1}`,
    nodes:['"m"','"N n"'],groups:[],
    edges:[]},
  sankey:{
    source:`sankey
A,B b,5
A,"C, c",5
B b,D,5`,
    nodes:['"A"','"B b"','"C, c"','"D"'],groups:[],
    edges:['"A"->"B b"','"A"->"C, c"','"B b"->"D"']},
  treemap:{
    source:`treemap-beta
"サーバー費"
  "計算": 40
  "保存": 25
"人件費"
  "開発": 80
  "サポート": 30
"外部サービス"
  "決済": 15`,
    nodes:['"開発"','"サポート"','"計算"','"保存"','"決済"'],groups:['"人件費"','"サーバー費"','"外部サービス"'],
    edges:[]},
  json:{since:13,
    source:`json
{"a b":{"x":[{"k":1}]},"s":"t"}`,
    nodes:['"[\\"a b\\"]"','s','"[\\"a b\\"].x"','"[\\"a b\\"].x[0].k"'],groups:['$','"a b"#2','"x[0]"'],
    edges:[]},
  'json yaml':{since:13,
    source:`yaml
name: orbfin
list:
  - a
  - b`,
    nodes:['name','list','list[0]','list[1]'],groups:['$','"list"#2'],
    edges:[]},
  zenuml:{since:13,
    source:`zenuml
  A->B: Hello
  B.run() {
    C.go()
    return r
  }
  if(x) {
    A->B: again
  }`,
    nodes:['_STARTER_','A','B','C'],groups:[],
    edges:['A->B','_STARTER_->B','B->C','A->B#2','B->_STARTER_']}
};
