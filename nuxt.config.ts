// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxtjs/supabase'],
  runtimeConfig: {
    privateMediaSecret: '',
    privateMediaSupabaseUrl: '',
    privateMediaServiceKey: ''
  },
  
  // 聊天室會先收集留言再寄信，背景工作需要足夠時間
  nitro: { vercel: { functions: { maxDuration: 60 } } },

  // supabase 模組的設定，告訴它不要強制所有頁面都要登入才能看
  supabase: {
    redirect: false 
  }
})
