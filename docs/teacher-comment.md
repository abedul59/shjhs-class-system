# AI 導師評語產生器

位置：導師後台 →「AI 導師評語產生器」。

## 設定

在 Vercel 專案的 Settings → Environment Variables 新增 `ANTHROPIC_API_KEY`（Production，勾選 Sensitive），再重新部署。
金鑰在 https://platform.claude.com 建立，不可寫進程式碼或 `NUXT_PUBLIC_` 開頭的變數。請同時設定每月花費上限。

未設定金鑰時，仍可使用「複製提示詞」搭配其他 AI。

## 隱私

- 學生名單上的姓名在瀏覽器中就會被換掉，不會送出；綽號無法辨識。
- 學生自評與導師觀察的文字會送到 Anthropic 產生評語，所用模型要求保留資料 30 天。
- 網站資料庫不儲存內容，只暫存在目前的瀏覽器分頁，登出或關閉分頁即清除。
