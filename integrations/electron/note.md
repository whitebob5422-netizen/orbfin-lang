# 検査装置のメモ

写真のどこを見るかを、文字で書いておきます。

```orbfin
photo: image src="images/camera.jpg" alt="工業用カメラ" size=[540,360]
note1: note "この一点を先に締める" labels photo at=[74.5%,48%] offset=[180,-120]
mark1: frame labels photo at=[30%,50%] size=[36%,56%] color=blue
note2: note "レンズは触らない" labels mark1 color=blue
```

判定の流れは Mermaid で書き、注釈だけを足します。

```mermaid
flowchart LR
  shot[撮影] --> judge{合格?}
  judge -->|はい| ok([出荷])
  judge -->|いいえ| ng[(不良の記録)]
%% orbfin shot image="images/camera.jpg"
%% orbfin ng icon=database move=[0,30]
%% orbfin note1: note "幅 0.2mm 以上をキズとみなす" labels judge
%% orbfin note2: note "全体の1割ほど" labels judge->ng color=blue
```
