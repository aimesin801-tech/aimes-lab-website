# AIMES Lab Website（先進智慧能源永續材料實驗室官網）

國立中興大學 材料科學與工程學系 劉恒睿老師實驗室（AIMES Lab）自動化網站與管理系統。

## 核心功能

1. **ORCID 論文自動同步（整合 Web of Science → ORCID）**
   - 預設綁定 PI ORCID：`0000-0002-0745-9370`
   - 後台一鍵呼叫 ORCID Public API 與 Crossref 補齊作者、卷期頁碼與 DOI，自動以 DOI／標題去重並套用「期刊 IF 對照表」。
   - 支援年份篩選、關鍵字搜尋、通訊作者 `*` 篩選、高 IF 精選論文篩選與一鍵複製引用。
2. **成員與歷屆畢業生管理**
   - 單一資料結構同時管理現任成員（`Current`）與歷屆畢業生（`Alumni`）。
   - 支援從 [AIMES Lab Website Database Google Sheet](https://docs.google.com/spreadsheets/d/1W7Oi59IzBhwApALLplXGI7WZXpwMdTXWvYm-ZFH8ENM/edit) 的 `Members` 分頁匯出 CSV 批次匯入。
   - 學生畢業時，在後台點擊「設為已畢業」填入畢業年份、論文題目與去向，即自動移至歷屆畢業生分頁。
3. **期刊 Impact Factor 對照表**
   - 每年 6 月 JCR 公布新 IF 時，只需更新期刊對照表並點擊「套用最新 IF 至所有論文」，全站論文自動刷新。
4. **實驗室活動相簿與最新消息**
   - 連結 Google Drive `Web photos/Group activity/` 資料夾結構，方便歷屆網管交接維護。

## 本機開發

```bash
npm install
npm run build
npm start
```

## 獨立 ORCID 匯出腳本

```bash
ORCID_ID=0000-0002-0745-9370 npm run sync:orcid
```
