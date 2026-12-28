# Orbfin の見本

右の図の部品を、マウスで引いてみてください。この文字も一緒に変わります。文字を直すと、図も変わります。

```mermaid
flowchart LR
  shot[撮影] --> judge{合格?}
  judge -->|はい| ok([出荷])
  judge -->|いいえ| ng[(不良の記録)]
%% orbfin note1: note "幅 0.2mm 以上をキズとみなす" labels judge offset=[0,110]
%% orbfin ng icon=database
```

`%% orbfin` で始まる行が注釈です。Orbfin のないアプリでは読み飛ばされ、元の図はそのまま表示されます。

## 写真に注釈を付ける

下のブロックにカーソルを置くと、右の画面が写真に変わります。写真の上で右クリックすると、説明、番号、囲み枠、拡大図を付けられます。

```orbfin
figure annotation "カメラを固定するときの注意点"
slide size=[900,600]
photo: image src="camera.jpg" at=[450,300] size=[900,600] alt="レール上の金具に固定した工業用カメラ"
note1: note "上下を均等に締める" labels photo at=[74.4%,48%] offset=[90,152] color=red
note2: note "レンズに触れない" labels photo at=[29%,49%] offset=[-100,-190] color=blue
```

## 自分の画像で試す

どの画像にも付けられます。次の行の上に出る「この画像に注釈を付ける」を押してください。

![レール上の金具に固定した工業用カメラ](camera.jpg)

別の図を足すには、ここで右クリックして「図 (Orbfin)」を選びます。
