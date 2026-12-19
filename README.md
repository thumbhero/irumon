# いるモン

日常に隠れている顔を見つけて、キャラクターにするサービス。

拍一張照片 → Claude 找出照片裡「像臉的東西」，幫它取名字、寫個性 → 圖片生成模型把它做成公仔風的角色。

## 運作方式

```
手機瀏覽器（app/page.tsx）
  │ 照片在瀏覽器端縮成 1024px JPEG
  ▼
POST /api/analyze（app/api/analyze/route.ts）
  │ Claude 看圖 → 物件、材質、哪些部位是五官、角色概念、日文名字/個性/口頭禪
  ▼
POST /api/generate（app/api/generate/route.ts）
  │ lib/prompts.ts 組 prompt ＋ 原照片當參考圖
  │ → Gemini 或 OpenAI 的圖片模型
  ▼
顯示、保存、分享
```

- 「仕上げ」可以切換：フィギュア（預設）／ソフビ／ぬいぐるみ／クレイ
- 品牌名稱、logo、商標、車子廠牌標誌的去除有三層：(1) Claude 標出位置，送去生成前先在照片上打粗馬賽克 (2) prompt 具體點名要去掉的標誌和替代的表面 (3) 角色名字和說明文字不寫品牌名
- 「別のキャラにする」：同一張照片，換體型和姿勢再生成一次（不重新分析）
- prompt 原則：保留物件的身分、材質、當五官的部位；形狀和配置自由發揮

## 實物商品預覽與需求調查

- **實物商品預覽**：頁面下方顯示ステッカー、アクリルスタンド、ぬいぐるみ、手づくりキット、交換カード的**見本照片**，所有人看到的都一樣（不會每個使用者都生成）。
  - 見本照片是用 Gemini 與 `public/examples/` 的兩隻範例角色一次性生成的寫實生活照（筆電、書桌、客廳沙發、親子手作、咖啡廳），存在 Blob，網址記在 Redis 的 `irumon:scenes`，由 `/api/scenes` 唯讀提供。
  - 還沒生成的商品會顯示插畫版場景（`components/Scenes.tsx`）。
  - 場景的提示詞在 `lib/scenes.ts`。
- **需求調查**（`/api/interest`）：使用者可以選想要的實體商品（ステッカー、アクリルスタンド、ぬいぐるみ、手づくりキット、交換），email 可填可不填。
  - 沒有設定儲存空間時，只會寫進 Vercel 的 Logs（搜尋 `IRUMON_INTEREST`）。
  - 要長期保存：在 Vercel 專案的 Storage（或 Marketplace）加入 Upstash Redis，環境變數會自動加上。
  - 看統計：設定 `ADMIN_CODE`，打開 `/api/interest?code=<ADMIN_CODE>`。

## みんなの図鑑（投稿 → 審核 → 公開）

- 生成完成後，若站上已開通圖鑑，角色下方會出現「みんなの図鑑に載せる」勾選框。勾選並按「図鑑に送る」後，原照片和角色圖會存進 Vercel Blob，資料存進 Upstash Redis，狀態是「確認待ち」。
- 站主打開 `/admin`，輸入 `ADMIN_CODE`，按「承認して公開」後才會出現在首頁的「これまでに生まれたいるモン」。「却下」會一併刪除圖片。
- 需要：Vercel Blob（`BLOB_READ_WRITE_TOKEN`）、Redis（Upstash 的 `KV_REST_API_URL` / `KV_REST_API_TOKEN`，或一般連線字串 `REDIS_URL`，兩種都支援，也認得有自訂前綴的名稱）、`ADMIN_CODE`。少一個，投稿介面就不會出現，網站其他功能照常。
- **公開前的自動保護**（`lib/prompts.ts` 的分析 prompt＋`app/page.tsx` 的 `cropForGallery`）：
  1. 只公開臉狀物件周圍的 3:4 裁切，不公開整張照片。
  2. Claude 分析時同時檢查人臉、小孩、車牌、地址、名牌、螢幕、文件、QR code、商標、可定位景色、不當內容，並標出位置。
  3. 裁切範圍內的車牌、地址、名牌、螢幕、文件、QR code、商標和車子標誌、景色，在手機端先打馬賽克才上傳。
  4. 範圍內有人臉、小孩或不當內容就不能投稿（伺服器也會再檢查）。
  5. 照片在手機端重新壓縮，不帶 GPS 等 EXIF；伺服器收到帶 EXIF 的圖會拒收。
  6. 審核頁顯示「⚠ 警告」「モザイク済み」「切り抜きで除外」標籤和公開前檢查清單。
  - Claude 標的位置不一定精準，所以最後仍以人工審核為準。
- 注意：Blob 的圖片網址是公開的（含隨機字串，不容易猜到），確認待ち的圖片知道網址的人也看得到。

## 保護者 LINE 登入

- 家長用 LINE 登入（只要求 `openid`，不取得名字、照片、email）。登入後角色、等級、朋友名單、卡片會同步到 Redis，換手機也在。
- 設定好 LINE 後，生成角色一定要保護者登入（每天上限 `DAILY_LIMIT_PER_USER`，預設 10，只算成功的生成），アクセスコード不再使用。LINE 未設定時照舊用 `ACCESS_CODE`。
- 需要的環境變數：`LINE_CHANNEL_ID`、`LINE_CHANNEL_SECRET`、`AUTH_SECRET`。沒設定時不會出現登入按鈕。
- 檔案：`lib/line.ts`（OAuth）、`lib/session.ts`（簽章 cookie）、`app/api/auth/*`、`app/api/me`（同步、刪除帳號）、`app/privacy`。
- 刪除帳號會一併刪除：帳號資料、上傳的角色縮圖（Blob `users/<id>/`）、自己做的 QR 卡片。

## 需要準備的 API key

| 用途 | 服務 | 環境變數 |
|---|---|---|
| 看圖分析 | Anthropic（Claude） | `ANTHROPIC_API_KEY` |
| 圖片生成（擇一） | Google Gemini | `GEMINI_API_KEY` ＋ `IMAGE_PROVIDER=gemini` |
| | OpenAI | `OPENAI_API_KEY` ＋ `IMAGE_PROVIDER=openai` |

模型名稱都可以用環境變數換，詳見 `.env.example`。圖片模型更新很快，部署前請到各家官方文件確認當下可用的模型名稱。

## 本機執行

```bash
npm install
cp .env.example .env.local   # 填入 API key
npm run dev                  # http://localhost:3000
```

手機測試：同一個 Wi-Fi 下，用手機打開 `http://<電腦的IP>:3000`。

## 部署到 Vercel

1. 把這個資料夾推到 GitHub（`.env.local` 不要推，`.gitignore` 已經排除）。
2. 在 Vercel「Add New → Project」匯入這個 repo，Framework 會自動偵測為 Next.js。
3. 在「Environment Variables」填入 `.env.example` 裡的變數。
4. Deploy。完成後就有一個任何人都能打開的網址。

注意：圖片生成通常要 10–40 秒。`/api/generate` 設了 `maxDuration = 120`，Vercel 免費方案的函式執行時間上限可能比這短，如果常常逾時，請到 Vercel 的方案說明確認上限，或改用付費方案。

## 公開之前（很重要）

每生成一張圖都會花你的 API 費用，網址外流就可能被刷爆。

- **`ACCESS_CODE`**：設定後，只有在頁面上輸入這組代碼的人才能使用。測試期間強烈建議設定。
- **`RATE_LIMIT_PER_HOUR`**：每個 IP 每小時的次數上限。這是存在單一伺服器記憶體裡的簡易版，serverless 環境下每個實例各自計算，只能當減速帶。正式上線請換成共用儲存（例如 Upstash Redis）。
- **在各家 API 後台設定每月預算上限**，這是最後一道保險。
- **人臉**：預設拒絕真人臉的照片（`ALLOW_HUMAN_FACES=false`），避免有人拿別人的照片亂做。服務概念是「モノの中の顔」，也比較一致。

## 檔案說明

| 檔案 | 內容 |
|---|---|
| `app/page.tsx` | 前端畫面（日文介面） |
| `app/api/analyze/route.ts` | 呼叫 Claude 分析照片 |
| `app/api/generate/route.ts` | 組 prompt、呼叫圖片模型 |
| `lib/prompts.ts` | 分析用 prompt、生成用 prompt、仕上げ的定義 |
| `lib/providers.ts` | Anthropic / Gemini / OpenAI 的 API 呼叫（純 fetch，沒用 SDK） |
| `lib/guard.ts` | 存取代碼、簡易流量限制、圖片大小檢查 |

想調整角色風格，主要改 `lib/prompts.ts` 的 `FINISHES` 和 `buildCharacterPrompt`。

## 已知限制 / 下一步

- 生成結果沒有存起來，重新整理就會消失。要做圖鑑或分享頁的話，需要加儲存空間（例如 Vercel Blob、S3）和資料庫。
- 流量限制是簡易版（見上方）。
- 還沒有接帳號系統或付費機制。
