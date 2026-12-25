# 3,344の光

[![光の粒でできた「26%」の文字](og.jpg)](https://kai-kou.github.io/3344-lights/)

2026年にkai-kouがClaude CodeとChatGPT・Codexへ出した指示3,344件を、1件ずつ光の粒にして、3Dの空間でたどる解説サイトです。

**見る: https://kai-kou.github.io/3344-lights/**

- 3,344件のうち870件（26.0%）は、「進めて」「根本原因と再発防止まで」のような、何度も出てくる5つの型でした。
- スクロールするか「自動で見る」を押すと、同じ3,344個の光が、渦、塔、門、壁に並び替わります。
- 最後の画面では、相手、型、月で絞って1件ずつ確かめられます。

## 動かす

ビルドもライブラリも要りません。

```bash
git clone --depth 1 https://github.com/kai-kou/3344-lights.git
cd 3344-lights
python3 -m http.server 8000   # http://localhost:8000/ を開く
```

3Dが使えない環境では、静止画と文章で読めます。「動きを減らす」設定にも従います。

## ファイル

| ファイル | 中身 |
|---|---|
| `index.html` / `style.css` | 文章と見た目 |
| `world.js` | 3Dの場面（WebGL。ライブラリなし） |
| `app.js` | スクロール、自動再生、絞り込み |
| `data.js` | 指示3,344件の日付、相手、型、2件目以降かどうか、「進めて」だけの合図かどうか（Claude Codeの2件目以降だけ）。ほかに、最初と最後に追う1件の番号、「26%」の形の座標、「今後は承認不要」39回の日付と相手 |
| `still-*.jpg` / `og.jpg` | 3Dが使えない環境での画像と、共有用の画像 |

`data.js` に、発言の本文、時刻、会話やリポジトリの名前は入れていません。

## 数字の読み方

1人分の記録で、人による検証はしていません。読めていない会話もあります。詳しくは、サイトの「この数字で、言えないこと」にまとめています。

自分の指示を数えたいときは、[ai-instruction-river](https://github.com/kai-kou/ai-instruction-river) を使えます。数え方は、このサイトと同じではありません。

## ライセンス

コード（HTML、CSS、JavaScriptの処理）は [MIT](LICENSE) です。文章、画像（`*.jpg`、`favicon.svg`）、データ（`data.js`）は対象外で、著作権は kai-kou にあります。引用と、リンクを添えた紹介は歓迎します。書体は SIL Open Font License 1.1 です（[fonts/LICENSES.txt](fonts/LICENSES.txt)）。
