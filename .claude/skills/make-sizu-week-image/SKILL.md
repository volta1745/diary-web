---
name: make-sizu-week-image
description: 日記の1週間分（月曜〜日曜の24時間記録・一言・PERMAの平均）を横に並べて、色鉛筆の手書き風の画像1枚 sizu-week-YYYYMMDD-YYYYMMDD.png にする。「11/23の週の画像を作って」「先週の画像を作って」「11/23集」「1週間の画像」など、週の画像を頼まれたときに使う。1日分は make-sizu-image を使う。
---

# 1週間を1枚の色鉛筆風の画像にする

先に[../make-sizu-image/SKILL.md](../make-sizu-image/SKILL.md)を読む：`private.json`などの決まり。ここには週だけの違いを書く。

1. 週を決める。月曜始まり、日曜終わり。日付が無ければ、日曜まで終わっている最新の週。
2. 7日のうち`data/YYYYMMDD.json`が無い日があれば`git pull --no-rebase`で取り込む。それでも無い日は、列に「no data」と書かれる。7日とも無ければ、伝えて止まる。
3. その週の一言を読み、決まりに沿って`private.json`に足す。
4. リポジトリのルートで実行する。日付はその週のどの日でもよい。複数の週は4つまで同時に実行してよい（1枚約15秒）。

   ```
   node make-sizu-image/make-image.mjs --week YYYYMMDD
   ```

5. できた画像をReadで開き、データと見比べる。日本語でない一言は載らないのが正しい。
6. 画像のパスを伝える。「データが無い日」の警告と、PERMAが4日分に足りず五角形を省いた週も伝える。五角形が無い週も、右側の場所は空けたままにする。

画像は`make-sizu-image/weekly/`にできる。1枚約20MB。週の並べ方を変えるときは`make-sizu-image/draw-week.js`を直す。
