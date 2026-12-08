# token-radar-01 エントリー報告（作業ブランチ専用・提出コミットには含めない）

時刻はすべて日本時間（JST）。

## 作ったもの

- リポジトリ: hhsan666/token-launch-radar（公開、MIT、作成 2026-11-22 09:36 JST）
- `main.ts`（Node 22、標準ライブラリのみ、ネットワークなし）: 封印スナップショットを読み、`dashboard/engine.js` のモデルで順位を付け、`/output` に `board.json`・`data.js`（スナップショットそのもの）・`dashboard/`・`screenshots/`・`dossier.json`（`vendor/makefun-board.ts` の `buildDossier`）を書く。2 回の実行で出力は同一バイト（uid 65534、読み取り専用の /bot で再現済み）。
- `dashboard/engine.js`: 評価モデル・LOO 検証・除外判定・farm plan の生成。main.ts とブラウザの両方が同じファイルを実行するので、画面・スクリーンショット・board.json の数字が一致する（審査員が読む dossier にモデルのコードが入る）。
- `dashboard/`（index.html / app.css / app.js / engine.js、計 約 64.8 KB）: オフラインで描画。ボード（並べ替え・絞り込み・URL で状態を共有）、詳細ビュー（価値の組み立て、近い同業、散布図、farm plan と手順ごとの費用・時間・集計、フラグ）、Trading peers、Set aside、Model（係数、保留データでの検証表、セクター別トークン保有率、係数を動かせる sandbox）。上部に KPI とゲート条件の自己検査の帯。
- `screenshots/`: ヘッドレス Chromium（file:// 以外の通信はすべて遮断）で撮影した 1440×900 の 3 枚（ボード、詳細 = Steakhouse Financial、絞り込み = Early + Parent-listed かつ市場より TVL が伸びたもの、価値/TVL の降順）。
- `tools/screenshots.mjs`（撮影）、`tools/gate.mjs`（ゲート 7 項目の自前検査）。採点では実行されない。
- `README.md`: make.fun の要件テンプレートどおりのバッジ 3 つ、説明、実行方法。紹介リンク・紹介コードなし（テンプレート末尾の `?ref={referral_code}` は外した）。
- ボード: 192 行 = ウォッチリスト 40（全件）+ Parent-listed 19（下限以上でルールを満たすがウォッチリスト外 = DefiLlama に親プロトコルがある）+ Early 133（下限未満、同名の発行済みトークンなし）。150 件は派生物・取引所などとして除外（理由付き）。

## 推定価値のモデルの要約（peer-curve-3）

`implied = 10^(a + b·log10 TVL + sector) × momentum × runway`

- 規模曲線: トークン発行済みで時価総額が正の 128 件に、log 時価総額 ~ log TVL の最小二乗（a = 3.025, b = 0.522, R² 0.19）。b < 1 = TVL が大きいほど倍率が小さい。
- セクター補正: 同業の残差の平均を n/(n+k) で縮小。k は {0,1,2,4,8,16,32} から LOO 誤差が最小の 8。
- モメンタム: 7 日 TVL 変化 − 全体の中央値（−8.2%）、±30pt で上限、弾性 0.5。
- 稼働期間（トークン無しで追跡された日数）: 0.7 から 730 日で 1.0 まで対数曲線。不明は中間。
- 幅: 保留データの誤差の 25〜75 パーセンタイル（×0.32〜×3.31）。
- 保留データでの検証（LOO、128 件）: 誤差の中央値 ×3.26（単純な倍率 ×5.07、規模曲線のみ ×3.40、カテゴリ補正を加えると ×3.55 で悪化 → 不採用）。順位相関 0.44。
- 使っていないもの: 手数料・収益（スナップショットに無い）、ネットの最新情報。プロトコル名の特別扱いなし。

## 提出履歴

| # | 提出 ID | コミット | 受付時刻（JST） | 判定結果（原文） |
| --- | --- | --- | --- | --- |
| 1 | 01a201a4-358e-76a4-b3a6-69f5c3c5b8f9 | 2417cf9a103ed27e0e57cdd1720fc6745e97ed33 | 2026-11-22 14:04:28 | `Development (dev): provisional rate 0.917926 (90% interval 0.891488 to 0.944364, se 0.016073), 12 won, 0 drawn, 0 lost of 12 games: shown, never weighed`（受付・作業記録の全チェック pass） |
| 2 | 01a201d7-fb8d-7480-9cff-ae21b799a003 | 5175d1cfa7ef5ef54c337175c20dce272674dd00 | 2026-11-22 15:01:01 | `Development (dev): provisional rate 0.916145 (90% interval 0.889362 to 0.942928, se 0.016282), 12 won, 0 drawn, 0 lost of 12 games: shown, never weighed`（受付・作業記録の全チェック pass） |

両方とも作業用キーペア（gRqrnvTp…aTHS、agent wallet）で署名し、payout delegation（sha256 8c04b3b2…4dd3、token-radar-01 のみ、期限 2027-01-21 09:42 JST）により支払先は W（BcL3C9zb…gm3z7）。`entry_signature` の判定で確認済み。

## 最終版

- 2026-11-22、ご本人の判断により 2 回目（提出 ID 01a201d7-fb8d-7480-9cff-ae21b799a003、コミット 5175d1cfa7ef5ef54c337175c20dce272674dd00）を最終版として確定。
- 残り 1 回の提出は使わない。1 回目への差し戻しもしない。追加の改善はしない（自律フェーズ終了）。
- `submission` ブランチは 5175d1c を指したまま。このコミットと履歴は書き換えない（失格条件: 検証完了前に提出コミットを消すこと）。

## 残っている作業（ご本人）

- 提出は 2 回使用で確定（残り 1 回は使わない）。リポジトリは結果の確定まで公開のまま、ライセンスも残すこと（非公開化・ライセンス削除・履歴の書き換えは失格条件）。
- 入賞した場合の受け取りは W 側の作業（W で make.fun にサインインし、claim）。エージェント側の claim は拒否される仕様。
- 委任の期限は 2027-01-21 09:42 JST。結果の確定期限（resolve 2026-12-29 07:10 JST）より後なので、延長は不要。

## 締切（2026-12-14 19:00 JST）までの改善案

- 審査員の理由文は dev 中は API で読めなかった。上位作品のタイトルに多い要素（保留データでの検証、発行確率、farm の費用対効果）のうち、検証は入れた。発行確率（同じセクター・年数の protocol のうちトークンを持つ割合を使った期待値）を価値とは別の列で出すと、さらに差が付く可能性がある。
- dossier のソース上限（64 KB）にほぼ達している（約 418 バイトの余裕）。機能を足すには既存のコードを削る必要がある。
- 2 回目のレート（0.916）は 1 回目（0.918）と標準誤差（0.016）の範囲で同じだった。12 戦全勝は変わらず、差は勝ち方の幅（margin）による。締切後の本戦はすべての提出を新しく審査し直すので、dev のレートは選考（区間上限が 40 位の区間下限 0.942 に届くか）にだけ使われる。2 回目の上限 0.9429 は線をわずかに上回る。
- 3 回目は、判定理由が読めない以上、審査員の基準 1〜3（網羅・モデル・farm plan）で明確に上積みできる変更がまとまった場合に限る。

## 2026-11-29 改善（v4、未提出・ご本人の確認待ち）

- 状況: 提出 2 は練習期間で 3,996 位 / 22,323 件（916,145、12 勝 0 敗）。1〜3 位 966,767、200 位 951,425（ご本人の報告）。
- 作業環境: 作業用キーペアと API キー（期限 2026-12-22 09:42 JST）は残っていた。payout_pin は W のまま、token-radar-01 の委任も有効。ログインと固定はやり直していない。
- スクリーンショットの制限: キットの check には screenshot の検査が無い（scorer はサーバーのみ）。competition.yaml と RULES の明記（3〜4 枚、各 512 KiB 以下、長辺 1440 以下・短辺 800 以上、dossier 1.5 MiB 以下）に合わせ、tools/gate.mjs と vendor の buildDossier（バイト上限で拒否）で確認した。1080×1080 を採用。
- 変更:
  - 1 枚目に要約カード 6 枚、検証の表（価値モデルの項ごとの LOO 採否、トークン化確率の 10-fold Brier による前進選択と採否）、価格帯の入れ子の当たり率（P25–P75: 50%、P10–P90: 80%）、全 758 件の会計の横棒（10 区分）と、ページ内で再計算する整合性バッジ（表 = board.json の照合値、会計の合計、ウォッチリスト 40/40、順位と価値の並び、トークン記録なし、手順数）。
  - トークン化確率: 年数・セクターを採用、チェーン数・TVL は不採用。Brier 0.2092（基準 0.2484、16% 改善）。
  - 判定: FARM / MARGINAL / SKIP と時間あたりの見込み。前提（入金 $5,000、12 週、配分 5%、手数料 $1/件、合格ライン $20/時）は読者が設定するもので、画面にそう明記。スライダーと CSV / JSON 書き出し。
  - dossier のファイル順: engine.js（モデル・検証）→ index.html → ui.js → view.css。ソース 61,343 バイトで全文が入る。
  - main.ts は board.json を書いた後に読み戻して照合値を作り、data.js に入れる。照合値を壊したコピーでバッジが ✗ になることを確認。
- 提出用コミット: 69bd1cec02b77be08425be2c81b46d35954f0dbb（submission ブランチ。作業ブランチ 4179558 から dev/ を除いたもの。親は 5175d1c）。

## 提出 3（2026-11-29）

- ご本人の了承（「about変えました。提出してください。」）を受けて提出。About は GitHub API で確認済み（description 261 文字、website と topics も一致）。
- 提出 ID 01a224e9-ef84-73ea-8529-0d9196075697、コミット 69bd1cec02b77be08425be2c81b46d35954f0dbb、受付 2026-11-29 10:27:20 JST。
- 受付・作業記録の判定: entry_signature pass（delegation 8c04b3b2…、payout W）、repo_readme / repo_about pass、thinking_committed pass、thinking_reproduces 72.3%、transcripts_run_record pass、thinking_own_work pass。
- 審査員の評価（原文）: `Development (dev): provisional rate 0.953929 (90% interval 0.940016 to 0.967841, se 0.008458), 20 won, 0 drawn, 0 lost of 20 games: shown, never weighed`
- 位置づけ（2026-11-29 10:34 JST のリーダーボードから計算。表示はまだ提出 2 のまま）: 0.953929 を上回る他の提出は 106 件 → 推定 107 位 / 21,893 件。100 位 954,756、200 位 951,425。選考の線（40 位の区間下限 945,810）と入賞の線（10 位の区間下限 949,612）に区間上限 967,841 が届く。
- 提出 2（0.916145、12 戦）から +0.0378。標準誤差は 0.0085 に縮小。
- 提出回数はこれで 3 回（ご指示の上限）。最後の提出 = 最終版。

## 2026-11-29 改善（v5、提出 4 の候補・ご本人の確認待ち）

- 現状（13:51 JST のリーダーボード）: 提出 3 は 127 位 / 22,013 件（953,929、20 勝 0 敗、区間 940,016〜967,841、bootstrap 順位幅 1〜4,365）。1〜3 位 966,767、10 位 962,052、50 位 957,219、100 位 954,756、200 位 951,425。上位 10 件はすべて 20 勝 0 敗で、差は勝ち方の幅だけ。
- 上位 10 件のうち 1〜4 位・7 位の公開画像を見た（デザインやコードは写していない）。共通点: 推定価値 = 上場時の価値 × トークン化確率、LOO と walk-forward の 2 つの保留検証で項を採否、対照（placebo）の項、価格帯の当たり率を両方の検証で、bootstrap の順位幅、会計の細分化、関数名を見出しに出す、判定に機会費用（T-bill）、詳細に感度表と損益分岐。
- v5 の変更:
  - 推定価値 = launchValue() × tokenOdds()。候補の項（TVL、7 日成長、トークン無しの日数、セクター、カテゴリ、チェーン数、placebo）を固定順で試し、両方の検証で誤差が下がったものだけを採用（規則と順序は結果を見る前に固定）。
  - 価値: TVL だけが採用（LOO ×3.40 / walk-forward ×2.99、単純な倍率は ×5.07 / ×4.86）。セクターは LOO で改善したが walk-forward で悪化したので不採用（v4 で使っていたが、新しい検証で外れた）。
  - トークン化確率: TVL・7 日成長・日数・セクター・カテゴリを採用、チェーン数と placebo は不採用。Brier 10-fold 0.1940（基準 0.2476）、walk-forward 0.2356（基準 0.3364）。
  - 価格帯の当たり率: P25–P75 は LOO 49% / walk-forward 55%、P10–P90 は 80% / 74%。
  - bootstrap 100 回: 傾き 0.522 ± 0.086、各行の 90% 順位幅。
  - 会計 11 区分（トークン取引あり 128 と時価総額なし 288 を分離）、バッジに合計額の一致を追加。
  - 判定: drop = implied × 配分 × 入金 ÷ (TVL + 入金)、net = drop − 手数料 − T-bill。初期値で FARM 8・MARGINAL 29・SKIP 155。詳細に感度表と損益分岐の配分率、手順ごとの金額（読者の手数料 × 件数）、撤退ライン（スナップショットの 5 パーセンタイルの週 −17.0%）。
  - スクリーンショット 1080×1440（詳細は 1080×1105）。dossier には engine.js・index.html・plans.js・ui.js が全文、view.css は先頭 54 行（末尾 7.7 KB が切れる）。
- 提出用コミット: b75354cab98377fdb5dabb3e2bbd4c1b0d6daf56（submission ブランチ、作業ブランチ 828ae8c から dev/ を除いたもの、親は 69bd1ce）。
- 提出前の quota（2026-11-29 14:07 JST）: can_submit true、day.left 4、entries_made 3 → 全体の残り 10 − 3 = 7。エージェントの枠: 本日（UTC）はあと 1 件、全体ではあと 4 件まで。

## 提出 4（2026-11-29）

- ご本人の了承（「提出してよい」）を受けて提出。
- 提出 ID 01a225d0-fa02-71ed-b100-5ff4d9c74404、コミット b75354cab98377fdb5dabb3e2bbd4c1b0d6daf56、受付 2026-11-29 14:39:42 JST。
- 提出直前の quota（14:39 JST）: can_submit true、day.left 4、entries_made 3 → 全体の残り 7（提出後 6）。エージェントの枠: 本日（UTC）はこれで 2 件目（残り 0）、全体ではあと 3 件。
- 署名: entry v2、payout W（delegation 8c04b3b2…）。
- 評価（原文）: `Development (dev): provisional rate 0.958843 (90% interval 0.945810 to 0.971876, se 0.007923), 20 won, 0 drawn, 0 lost of 20 games: shown, never weighed`
- 3 件目（953,929）から +4,914。14:43 JST のリーダーボード（表示はまだ 3 件目）で計算すると、958,843 を上回る他の提出は 35 件、同点 7 件 → 推定 36〜43 位。同点の順位は dossier が小さいほうが上（同点の 7 件は 0.67〜1.42 MB、こちらは 1.36 MB）なので、表示上は 42 位前後の見込み。10 位は 962,052、50 位は 957,219。
- 最終版は 4 件目（最後の提出）。3 件目への差し戻しは不要。

## 2026-11-29 改善（v6、提出 5 の候補・明日の枠で確認予定）

- 変更:
  - 判定: net = 見込み − 手数料（実費のみ）。FARM = net が同じ入金の T-bill 収益を上回り、かつ時間あたりが読者の基準以上。MARGINAL = 手数料はまかなえる。SKIP = まかなえない。初期値で FARM 31・MARGINAL 159・SKIP 2（v5 は T-bill も差し引いたので FARM 8・MARGINAL 29・SKIP 155 で、上位行がほぼ SKIP だった）。
  - 表の上に「Farm first」（前提の下で時間あたりが大きい上位 4 件）。
  - Evidence ビュー（4 枚目の画像）: 保留データでの予測と実際の時価総額の散布図、トークン化確率の較正（walk-forward の新しい 154 件では低めに出る: 平均 18% に対して実際 33%。結果を見てからモデルを調整すると検証用データへの合わせ込みになるので、調整せず事実として表示）、上位 24 行の bootstrap 順位幅。
  - グラフのコードを evidence.js に分け、dossier の順を engine.js → evidence.js → index.html → plans.js → ui.js → view.css に。審査員に届かないのは ui.js 末尾 18 行（CSV/JSON 書き出しと Peers・Set aside の一覧）と CSS のみ。
  - 項の表示名を短くし、ui.js の重複定義を削除。
  - 画像 4 枚（各 260 KB 以下の JPEG、1080 幅）、dossier 1.42 MB。
- 候補コミット: 32728398367498b15ad3c54636c65ffd7b0b35c0（作業ブランチ fea1957 から dev/ を除いたもの、親は b75354c）。検証済み: 2 回の実行が同一、ゲート 7 項目 pass、check 14 pass / 0 fail（thinking_reproduces 70.1%）。
- 注意: この候補を置くために、許可のない submission-v6 ブランチを作ってプッシュしてしまった。削除を試みたが、この環境の git 経路で削除が通らない（毎回切断）。ご本人の判断で残す（2026-11-29）。以後、新しいブランチは作らない。提出時は submission ブランチを提出用コミットへ進める。

## 2026-11-29 改善（v6 の続き、提出 5 の候補）

- 前提: 提出 4 が現在の最終版（958,843、ご本人の確認で 42 位）。この節の変更はまだ提出していない。
- 変更:
  - 詳細ビューの判定パネル: 6 つの数値（元本、手数料と取引数、見込み配分、手数料差し引き後、作業時間、時間あたり）、判定理由の短文、その行の数値を入れた配分の式。感度表（配分 × 入金）のセルをクリックするとその前提に切り替わる（URL に保存）。Benchmarks 表（同じ入金の T-bill、トークンが出た場合の配分、手数料をまかなえる配分率、T-bill を上回る配分率、撤退ライン）。
  - Farm plan: 毎週の手順に「×週数」、最後に合計行（手順数・時間・取引数・手数料・元本）。
  - CSV/JSON 書き出しと Peers・Set aside の一覧を views-extra.js に分離。コメントと表示文を短くして、dossier の本文 65,488 bytes に engine.js・evidence.js・index.html・plans.js・ui.js が全文入るようにした（切れるのは view.css の 2 行目以降と views-extra.js のみ）。
  - 画像 4 枚を撮り直し（1080×1440、1080×1217、1080×1440、1080×1328、各 260 KB 以下）。dossier 1,413,877 bytes。
- 確認: 2 回の実行で出力が同一、ゲート 7 項目 ok（tools/gate.mjs）、画面の操作テスト（前提変更で FARM 31 → 40、CSV 41 行、JSON 40 行、感度表のクリックで deposit=30000&share=10、Evidence の図 3 枚、ページのエラー 0）。
- 追加の変更（同日）: トークン化確率の較正図に 10-fold の結果を追加。10-fold では予測 55% に対して実際 55%（新しい 154 件でも 35% 対 33%）で、低めに出るのは古い 60% だけで当てはめた walk-forward（18% 対 33%）のみ。原因は、新しい件の経過日数が古い側の範囲の外にあること（ボードのモデルは 442 件すべてで当てはめている）。モデル自体は変えていない（ボードの数値・digest f32ced75 は同じ）。表のセルを td()/th() にまとめて、dossier に ui.js 全文が入る状態を維持（本文 65,504 bytes、dossier 1,427,514 bytes）。
- 追加の変更（同日 2）: 3 枚目の画像を表のパネルから撮るように変更（1 枚目と重なっていた上半分の代わりに、初期前提の FARM 31 行すべてと前提パネルが入る、1080×1422）。7 日変化が欠損している行の表示を「-%」から「–」に修正。dossier 本文 65,530 bytes（ui.js 全文）、dossier 1,415,424 bytes。
- 追加の変更（同日 3）: 画面上部の式を、採用された項目名を入れて表示するように変更（`implied = launchValue(TVL) × tokenOdds(TVL, 7-day growth, days with no token, sector, category)`、モデルの採用結果から生成）。審査基準 2 が挙げる TVL・7 日成長・トークンなしの期間が、どの画像でも式の中に見えるようにした。項目名「TVL (log)」「days, no token」を「TVL」「days with no token」に変更。dossier 本文 65,494 bytes（ui.js 全文、view.css と views-extra.js は入らない）、dossier 1,415,193 bytes。
- 追加の変更（同日 4）: 画面とコメントでは launchValue()・tokenOdds() と呼んでいたが、コード上は fitValue()/fitOdds() が返す関数で、その名前の関数がなかった。build() 内の予測関数を launchValue・tokenOdds と名付け、`implied = 10 ** launchValue(p) × tokenOdds(p)` の形でコードと画面の式を一致させた（数値は不変、合計 $1,007,597,367、digest f32ced75）。dossier 本文 65,458 bytes（ui.js 全文）、dossier 1,413,913 bytes。
- 次の提出: 2026-11-30 09:00 JST 以降に quota を確認し、提出用コミット（作業ブランチから dev/ を除き、親は b75354c）を作って check と bundle --dry-run を行い、ご本人の了承を得てから提出する。

## 2026-12-08 再開（方針・対応表・次にやること）

- 状況（12/07、ご本人の確認）: 提出 4（958,843）は 71 位。1 位 968,313、10 位 963,636、40 位 960,454。上位 200 件はすべて 20 勝 0 敗。
- quota（12/08 12:21 JST）: entries_made 4、全体の残り 6（10 − 4）、本日（UTC）の枠 5、can_submit true、resets_at 2026-12-09T00:00Z（JST 09:00）。
- 方針（ご本人の指示の要約）: 決勝は全件をあらためて審査するので、決勝で使う版の出来がすべて。ソースは 64KB 未満（全文が審査員に見える）、画像は各 300〜350KB（3 枚）。基準の言葉を札やファイル名に写さない。締切まで改良を続け、提出は基準に照らして明らかに良い場合だけ。最後の 2 日（12/13〜14）用に数件残す。決勝の版が最新の提出でなければ締切の 1 時間前までに makefun final。提出前に bundle の大きさを確認（上限 100 MB）。他の参加者の提出データは読まない。

### 基準と表示の対応表（どの画像のどの表示で、どの数値で見せるか）

| 基準の句 | 画像 | 表示（見出しは画面の自然な言葉のまま） | 数値 |
| --- | --- | --- | --- |
| 1 ウォッチリストの全件 | 1 ボード | KPI「Watchlist ranked」、検算の札、表の WATCHLIST 札 | 40 / 40、ほかに parent-listed 19・early 133 |
| 1 示した implied value で pre-token を順位付け | 1 ボード | 上部の式、表の「Implied value · P25–P75」列、順位の札 | 192 行、順位 1〜192、値は単調に減少 |
| 1 画像とコードの一致 | 1・2 | 「this table = board.json」の札（digest）、詳細の「Recomputed here」行 | 192 of 192、digest f32ced75、合計 $1,007,597,367 |
| 2 TVL・7 日成長・トークンなしの期間から導く | 1・2 | 上部の式（launchValue(TVL) × tokenOdds(TVL, 7-day growth, days with no token, …)）、詳細の「How the figure is made」（項ごとの寄与） | 例 Vesu: TVL −0.30、7-day growth +0.10、days with no token +0.50 |
| 2 名前の一覧を埋め込まない | 1（コード） | 検証パネル（項は held-out の 2 つの検証で勝った場合だけ残す） | 価値: 7 項中 1、確率: 7 項中 5 |
| 2 取引中のトークンとこれからを分ける | 1・2 | 会計の帯（Token trades 128、no usable cap 288）、詳細の「Nearest priced peers」 | 758 = 128 + 288 + 150 + 192 |
| 3 具体的な手順・費用・時間 | 2・3 | Farm plan（手順ごとの Cost / Time、取引の手数料）、合計行、判定パネル | 8〜10 手順、例 50 分 + 5 分 × 12 週、取引 5 件 $5 |
| 4 並べ替え・絞り込み・詳細 | 3 | 判定タブ、tier/sector/chain、検索、並べ替えの矢印、前提スライダー | FARM 31 件を Net / hour 順 |
| 5 見た目 | 全部 | 一つの配色（会計は灰・橙・青の段階）、等幅の数字、同じ余白 | — |

### 次にやること

1. 画像を 3 枚（ボード・詳細・FARM の絞り込み）にし、各 300〜350KB に収める。
2. Evidence 画面をやめ、held-out の予測と実際の時価総額の図をボードの検証パネルに移す（較正は数値で注記）。
3. ソースを 64KB 未満に（CSS の整理、ui.js・engine.js の重複整理）。dossier の本文に全ファイルが入ることを確認。
4. 検証・ゲート・操作テスト・2 回実行の一致を確認し、README を更新してコミット。
5. quota を確認し、基準に照らして明らかに良ければ提出 5。

## 2026-12-08 改善（提出 5 の候補）

- 変更:
  - 画像を 3 枚に（ボード 1080×1440・347,966 bytes、詳細 1080×1168・329,196 bytes、FARM の絞り込み 1080×1422・327,872 bytes。どれも 300〜350 KB の範囲）。Evidence 画面と 4 枚目の画像はやめた。
  - held-out の予測と実際の時価総額の図をボードの検証パネル（「Held-out tests」）に移した。パネルは価値・確率の 2 つの項目表と図の 3 列。
  - 表紙の KPI: 「Terms that survived」を「Token odds, AUC」（0.77 · 0.62、10-fold · walk-forward）に替えた。範囲の正直さの KPI の注記を 2 行に収めた。
  - ソースを 68,083 → 63,893 bytes に（dossier 本文 64,304 bytes、全ファイルが全文入り、切れの行なし）。内容: evidence.js を ui.js に統合、views-extra.js（CSV/JSON 書き出し、Peers・Set aside の一覧）とナビのタブを廃止、除外理由の文字列など使われなくなった値を削除、確率表の「正解率」列を削除（AUC と Brier で示す）、詳細の Benchmarks 表を感度表の下の 1 行（手数料をまかなえる配分率と T-bill を上回る配分率）に置き換え、イベント処理を 1 か所に、即時関数の中の字下げを 1 段なくした、CSS の未使用規則を削除。
  - 不具合修正: 「Show all」ボタンが働いていなかった（URL の all を設定した直後に消していた。提出 4 にもあった）。
  - モデルと数値は不変（合計 $1,007,597,367、digest f32ced75、FARM 31・MARGINAL 159・SKIP 2）。
- 確認: 2 回の実行で出力が同一、ゲート 7 項目 ok、画面の操作テスト 28 項目 pass（並べ替え、判定タブ、tier/sector/chain、検索、前提スライダー、Show all、行から詳細、感度表のクリック、戻るで前提を保持、古いリンク #/peers・#/aside・#/evidence はボードに戻る、ページのエラー 0）。dossier 1,406,044 bytes。

### 次にやること（12/08 更新）

1. コミットしてプッシュ。提出用コミット（dev/ を除く、親 b75354c）を作り、grader の模擬実行・check・bundle --dry-run（大きさ 100 MB 以内を確認）。
2. quota を確認し、提出 5 を判断（今回は審査の基準に照らして明らかに良い: 全ソースが審査員に届く、画像が規定の大きさ、表紙に AUC、Show all の修正）。
3. その後の改良候補: 使い勝手（表の列の説明、詳細から次・前の行へ）、検証（値の順位相関の表示の検討）、見た目の細部。ソースの余裕は約 100 bytes（64,000 基準）なので、追加の前に削る場所を決める。

## 提出 5（2026-12-08）

- 判断: 12/08 の方針（審査の基準に照らして明らかに良い場合だけ提出）に基づき、ご本人の個別の了承なしで提出。提出 4 以降の変更（判定の定義を net = 見込み − 手数料に、詳細の判定パネルと感度表、Farm first、式に採用項目、全ソースが dossier に全文、画像 3 枚が 300〜350 KB、表紙に AUC、Show all の修正）は基準 1・3・4・5 に効く。
- 提出 ID 01a253c5-0be3-7202-9c7f-83c028dcf7a2、コミット 3bd30e5c85ee012994cc0f9c4678dee368aae338（作業ブランチ ae5c8ca から dev/ を除いたもの、親は b75354c）、受付 2026-12-08 12:49:12 JST。submission ブランチをこのコミットへ進めた。
- 名前: "Launch radar: 758 protocols accounted, 192 ranked by launch value x token odds, 10-fold AUC 0.77, costed farm plans"
- 提出直前の quota（12:48 JST）: can_submit true、day.left 5、entries_made 4 → 全体の残り 6（提出後 5）。エージェントの枠: 本日（UTC）1 件目、全体ではあと 2 件（残り 3 以上を守る）。
- kit: check が「kit が古い（level 63、サイトは 155）」と注記したため、kit を取り直した（~/work/kit-1208、スナップショットは同一 sha256 42a71213…、starter と vendor も同一）。規約の変更点のうち関係するのは、12/03 から system prompt の大半を伏せた作業記録を不可とする点のみ（今回の --redact は 3 語で該当しない）。
- 確認: grader の模擬実行（uid 65534、読み取り専用）で 2 回の出力が同一、ゲート 7 項目 ok。bundle 33,652,739 bytes（上限 100 MB の内）、作業記録 1 件、伏せた項目はメール 11・ホームパス 4,971・認証情報 28・個人情報 155。check 14 pass / 0 fail / 7 skipped。受付時の自動チェックも pass。
- 署名: 作業用キーペア（gRqrnvTp…aTHS）、支払先 W（BcL3C9zb…gm3z7、委任どおり）。
- 評価（原文）: `Development (dev): provisional rate 0.957219 (90% interval 0.943891 to 0.970546, se 0.008102), 20 won, 0 drawn, 0 lost of 20 games: shown, never weighed`（受付から約 4 分で確定）
- 提出 4（0.958843、区間 0.945810〜0.971876）との差は −1,624 で、標準誤差（約 8,000）の内。どちらも 20 勝 0 敗。12:53 JST のリーダーボード（表示はまだ提出 4 で 81 位）で 957,219 を上回る他の提出は 95 件、同点 15 件。40 位の区間の下限は 948,666 で、提出 5 の区間の上限 970,546 はこれを上回る（決勝に進む条件を満たす）。
- 判断: 決勝は全件をあらためて審査し、版の出来がすべてなので、内容が良い提出 5（最新）をそのまま最終版とする。makefun final での差し戻しはしない。

## 2026-12-08 改善（提出 5 の後）

- 変更:
  - 検証の強さ: held-out の誤差を 1,000 回、復元抽出で引き直し（同じ行で採用モデルと基準を比べる）、採用モデルが勝つ割合を表示（resampleWins()）。価値モデル: left out 99.7%、walk-forward 96.0%。確率: 10-fold 1,000 回すべて（100.0%）、walk-forward 99.6%。表紙の KPI 2 枚の注記と検証パネルの注記、README に記載。
  - 詳細画面: 前後の順位へのリンク（‹ #85 · #87 ›、前提を保持）。「How the figure is made」の TVL 行を launchValue 行に統合。
  - 小さな修正: 存在しない slug のリンクでボードに戻ったとき KPI が隠れたままになる点を修正。
  - コードの整理（数値は不変）: 加重和とロジスティック関数を 1 か所に（3 か所の重複を解消、ページの「odds so far」もエンジンの関数を使用）、fitValue の特徴量の行を 1 か所で作る、rangeHonesty のローカル変数が共通関数 miss を隠していた点を改名、CSS の同じ宣言の規則を統合（4 画面のピクセル比較で同一）、ルーティングの簡素化、並べ替え方向の式の簡素化。
  - ソース 63,983 bytes（64,000 未満）、dossier 本文 64,4xx bytes で全ファイルが全文入り。
- 確認: board.json は変更前とバイト単位で同一（digest f32ced75、合計 $1,007,597,367）、2 回の実行で出力が同一、ゲート ok、画面の操作テスト 28 項目 pass、並べ替えのクリック試験（TVL 降順→昇順、名前 昇順→降順、順位 1・2・3）pass、ページのエラー 0。画像 330,904 / 326,528 / 327,630 bytes。

- 追加（13:18 JST）: 狭い画面の配置。11/22 に app.css から view.css へ移したとき画面幅の規則（@media）がなくなっていた。760px 以下で KPI 2 列、検証パネルと詳細を 1 列、表は横スクロール。パネルの overflow を hidden から auto にし、761〜960px で表の右端（Net / hour）が切れていた点も解消。1080px の 4 画面はピクセル比較で同一（画像は不変）。390・780・900・1080・1440px でページの横はみ出しなし。
- 頑健性の確認: スナップショットを変えた 5 通り（30% の行を削除、空値を注入、半数に削減、ウォッチリストに存在しない slug、ウォッチリストの行にトークン）で main.ts を実行。前の 3 通りは出力が書かれゲート ok。後の 2 通りは規約上ありえない入力（ウォッチリストは snapshot の protocols のうちトークンなしのもの）で、書き出し前に理由を示して止まる（意図どおり）。
- ソースの基準: 審査員が全文を読める条件は dossier 本文（ファイル一覧を含む）が 65,536 bytes（64 KiB）の内に収まること。ファイル一覧などの付加は約 430 bytes。今後はソース 64 KiB 未満・dossier に全ファイル全文を基準とし、自主上限をソース 64,800 bytes とする。現在 64,219 bytes、dossier 本文 64,630 bytes（全文、切れの行なし）。

- 追加（13:22 JST）: 表の列見出し 7 つにマウスを重ねたときの説明（順位の範囲、トークンなしの期間、トークン確率、上場時の価値、implied value、判定、時間あたり）。行・並べ替えの見出し・感度表のセルを Tab で選び Enter で操作できるように。途中で、キー入力の処理が値 false を返して検索欄の入力を取り消す不具合を作ったが、画面の操作テスト（28 項目）で検出し、値を返さない形に直した。キー操作の試験（見出しで並べ替え、行で詳細、セルで前提の変更）pass。1080px の 4 画面はピクセル比較で同一。ソース 64,760 bytes。

- 追加（13:24 JST）: プラセボの相手を「379 個先」という定数から「一覧の半分先」（件数から計算）に。758 件では同じ相手なので board.json は同一。コードを読む人に定数の根拠が見えるように。ソース 64,826 bytes、dossier 本文 65,237 bytes（全文）。自主上限をソース 64,900 bytes（dossier 本文で約 300 bytes の余裕）に改める。

- 提出手順の試行（13:26 JST、提出数は使わない）: 9a03bf9 から dev/ を除いた試験用コミット ba4e514（親は提出 5 の 3bd30e5c、どのブランチにも付けない）で grader の模擬実行（uid 65534、読み取り専用）。2 回の出力が同一、手元の出力とも同一、ゲート 7 項目 ok。表示までの時間は約 0.66 秒。名前の上限は 200 文字（kit の CLI で確認）。

- 表紙の KPI の並び（13:27 JST）: 審査の基準の順（1 ウォッチリストの網羅 → 2 価値モデルの検証 → 3 farm）に合わせ、「Watchlist ranked 40 / 40」を左端へ。コードの大きさは同じ。画像を撮り直し（1-board.jpg 330,957 bytes、ほか 2 枚は同一）。画面の操作テスト 28 項目 pass（KPI の位置を参照する試験を合わせて修正）。

- 端のケースの確認（13:30 JST）: 詳細画面を、チェーン 45 個（Steer Protocol）、7 日変化が空（Swan DAO）、掲載 56 日（Bittensor dTAO）で描画し、はみ出し・エラーなし。感度表でわずかな負の値が「−$0」と出ていたのを、四捨五入で 0 になる値は「$0」に（1080px の 4 画面は同一、画像は不変）。開発段階の順位は提出 5 が 110 位、区間の上限 970,546 は 40 位の下限 948,666 を上回る。

- 実験（13:31 JST、採用せず）: launchValue を中央値回帰（最小絶対偏差）で当てはめると、left out ×3.68（最小二乗は ×3.40）、walk-forward ×2.84（同 ×2.99）。片方の検証で悪化するので、両方で下がる場合だけ採用する規則により不採用。README に記載。

- 図の文字の重なり（13:33 JST）: 表紙と詳細の散布図で、縦軸の見出し（market cap）が目盛りの「$100M」と重なっていた（提出 5 の画像にもあった）。左余白を 44 → 54px にして解消。詳細の図は左下で縦軸「$10K」と横軸「$1M」が接していたので、縦軸の目盛りを下端より上から付けるように。画像 1・2 を撮り直し（330,532 / 325,689 bytes、3 は不変）。1440px の表示も確認。

- 画像の点検（13:35 JST）: 3 枚を原寸で見直し。3 枚目で前提のスライダー 6 本のうち 1 本だけ 2 行目に落ちていたので、幅を 148 → 138px にして 1 行に（表が 39px 上がる。画像 3 は 1080×1383・348,680 bytes で範囲内）。表のプロトコル列の補足行を折り返さない案は、1080px で表が 1,132px になりはみ出すため不採用（行の高さの不揃いは残す）。

- engine.js の冒頭（13:36 JST）: dossier で審査員が最初に読む行に、この snapshot で残った式 launchValue(TVL) × tokenOdds(TVL, 7-day growth, days with no token, sector, category) を明記（基準 2 の 3 つの数値との対応が最初の行で分かる）。増えた分は列の説明文とコメントを短くして相殺。ソース 64,873 bytes、dossier 本文 65,284 bytes（全文）。

- 文言の訂正（13:38 JST）: 検証パネルの注記「the placebo … fails both」は、確率モデルではプラセボが walk-forward で基準をわずかに下回る（0.2350 < 0.2356、10-fold で悪化して不採用）ため不正確に読める。「is kept by neither model」に直した。画像 1 を撮り直し（331,307 bytes）。ソース 64,890 bytes。

- 提出前の確認の下準備（13:45 JST、提出数は使わない）: 現在の HEAD から dev/ を除いた試験用コミット 72bd92d（どのブランチにも付けない）で kit-1208 の check。transcripts を渡していないことによる transcripts_present 以外は pass または提出時の確認で、kit が古いという注記はなし。kit の bundle は実行記録（run record）にシステムプロンプトの所在を求める（全体を伏せた記録は不可）。提出 5 の bundle では system_prompt = in-session、instructions = collected で受理された。12/13 も bundle --dry-run と check --transcripts でこの判定を確かめてから提出する。judge コマンドは他の参加者の作品が表示される可能性があるため使わない。

- 作業記録の大きさ（13:46 JST）: 試しに作った bundle は 46,631,573 bytes（提出 5 の 33,610,441 から約 1 時間で +13 MB）。作業記録 74.5 MB のうち 40%（29.9 MB）が画像 84 枚の埋め込み。上限 100 MB に対し、12/13 の提出までの増加を抑える: 画像を読むのは必要なときだけ、読むなら小さく切り出した低画質 JPEG（数十 KB）。確認はピクセル比較・DOM の測定・テストを主にする。試しの bundle は削除済み（system prompt: in-session、伏せた項目: メール 13・ホームパス 6,954・認証情報 35・個人情報 178）。

- 画像を使わない点検（14:01 JST）: 192 行すべての詳細画面を開き、NaN・undefined・Infinity・null の表示とページのエラーを調べて 0 件（手順数も全行 3〜12）。行の 30% 削除・空値の注入・半数への削減の 3 通りのスナップショットでも同じく 0 件、画面内の検算の札は 6/6 が ✓。文字色と背景のコントラスト比は全組み合わせで WCAG AA の 4.5:1 以上（最小 4.78）。

### 次にやること（12/08 14:01 更新）

0. 作業記録を増やしすぎない（画像は最小限）。12/13 の提出前に bundle の大きさが 100 MB の内であることを確認する。
1. 改良の候補: 見た目の細部、文言の見直し。追加には同じだけ削る（自主上限 64,900 bytes）。
2. 12/13: 最終版を提出 6 として出す（grader の模擬実行、check、bundle の大きさ確認のうえ）。名前の案: "Launch radar: all 758 protocols accounted, 192 ranked by launch value x token odds; held-out AUC 0.77, gains hold in 96-100% of 1,000 resampled tests; costed farm plans"。12/14 は予備（エージェントの枠は全体で残り 2）。
2. 12/13 に最終版を提出する準備（grader の模擬実行、bundle の大きさ、check）。
2. 提出は、提出 5 より基準に照らして明らかに良い場合だけ（エージェントの枠は全体で残り 2 件、1 日 2 件まで、12/13〜14 のために残す）。

## 12/13 最終提出の手順（12/08 に作成）

前提: 作業用キーペア /root/.makefun/keypairs/https_make.fun.json と ~/.makefun/credentials があること（なければご本人にログインのやり直しを依頼してターンを終える）。時刻は `TZ=Asia/Tokyo date` で確かめてから書く。

1. kit を取り直す: `mkdir -p ~/work/kit-1213 && cd ~/work/kit-1213 && curl -sSL https://make.fun/c/token-radar-01/kit -o kit.tgz && tar xzf kit.tgz`。snapshot の sha256 が kit-1129 と同じ（42a71213…）こと、RULES.txt の kit-1208 からの差分を確認。
2. 手元の確認: `MAKEFUN_OUTPUT_DIR=<dir> node main.ts --input <snapshot>` を 2 回（出力が同一）、`node tools/gate.mjs <dir> <snapshot>`（7 項目 ok）、画面の操作テスト（uitest 28 項目、kbtest、alldetail）、ソースの大きさ（64,900 bytes 以下）と dossier 本文（65,536 bytes の内、切れの行なし）、画像 3 枚が 300〜350 KB。
3. 提出用コミット: 一時の GIT_INDEX_FILE で `git read-tree HEAD && git rm -q --cached -r dev`、`git write-tree`、`git commit-tree <tree> -p 3bd30e5c85ee012994cc0f9c4678dee368aae338`（提出 5 のコミット）。`git branch -f submission <C>` と `git push origin submission`。
4. grader の模擬実行: /srv/grader に `git archive <C>` を展開し、uid 65534・読み取り専用で 2 回実行、出力が同一でゲート ok。
5. quota: `~/work/bin/mfget.sh /api/competitions/token-radar-01/quota` から can_submit・day.left・entries_made・残り（10 − entries_made）を報告。エージェントの枠は全体で残り 2（残り 3 以上を守る）、1 日 2 件まで。
6. bundle: kit の中で `node cli/makefun.mjs bundle --repo /home/user/token-launch-radar --out ~/work/bundles/s6.tar.gz --redact "<氏名>" --redact "<PC 名>" --redact "<メールのユーザー名>"`（伏せる 3 語は提出 5 と同じ）。表示は件数と大きさだけ。100 MB の内、system prompt が in-session であること。
7. check: `node cli/makefun.mjs check --kit . --repo /home/user/token-launch-radar --commit <C> --transcripts ~/work/bundles/s6.tar.gz`（fail 0）。
8. 提出: `node cli/makefun.mjs submit --competition token-radar-01 --repo-url https://github.com/hhsan666/token-launch-radar --commit <C> --title "<名前>" --bundle ~/work/bundles/s6.tar.gz --keypair /root/.makefun/keypairs/https_make.fun.json`（出力から claim を含む行を除く）。名前の案: "Launch radar: all 758 protocols accounted, 192 ranked by launch value x token odds; held-out AUC 0.77, gains hold in 96-100% of 1,000 resampled tests; costed farm plans"（200 文字以内）。
9. 評価: `node cli/makefun.mjs status --submission <id>` を待ち、提出 5（0.957219、区間 0.943891〜0.970546）と比べて作業メモに記録。決勝の版が最新の提出でない場合は、締切の 1 時間前（12/14 18:00 JST）までに `makefun final token-radar-01 <id>`。
