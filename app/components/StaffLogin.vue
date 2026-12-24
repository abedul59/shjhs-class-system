<template>
  <div class="login-container">
    <form class="login-card" novalidate @submit.prevent="$emit('submit', password)">
      <h2>{{ title }}</h2>
      <p class="subtitle">{{ note }}</p>
      <div class="form-group">
        <label for="staff-password">請輸入密碼：</label>
        <input id="staff-password" v-model="password" type="password" placeholder="請輸入密碼" autocomplete="off" :disabled="busy" />
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" :style="{ background: color }" :disabled="busy">{{ busy ? '驗證中...' : '解鎖進入' }}</button>
      <div class="back-link"><NuxtLink to="/">⬅️ 返回首頁</NuxtLink></div>
    </form>
  </div>
</template>

<script setup>
import { ref } from 'vue'

defineProps({ title: String, note: String, color: String, error: String, busy: Boolean })
defineEmits(['submit'])
const password = ref('')
</script>

<style scoped>
.login-container { display: flex; justify-content: center; align-items: center; min-height: 100vh; min-height: 100dvh; padding: 20px; box-sizing: border-box; background: #f8fafc; font-family: sans-serif; color: #0f172a; }
.login-card { width: 100%; max-width: 400px; box-sizing: border-box; padding: 40px; border-radius: 12px; background: white; box-shadow: 0 4px 6px rgba(0, 0, 0, .1); text-align: center; }
h2 { margin: 0 0 16px; font-size: 1.5rem; }
.subtitle { margin: 0 0 20px; color: #64748b; }
.form-group { margin-bottom: 20px; text-align: left; }
input { width: 100%; box-sizing: border-box; margin-top: 4px; padding: 12px; border: 1px solid #cbd5e1; border-radius: 6px; font: inherit; font-size: 16px; }
button { width: 100%; min-height: 46px; padding: 12px; border: 0; border-radius: 6px; color: white; font: inherit; font-weight: bold; cursor: pointer; }
button:disabled { opacity: .6; cursor: default; }
.back-link { margin-top: 15px; }
.error { margin: 0 0 12px; color: #b42318; }
@media (max-width: 480px) { .login-card { padding: 28px 20px; } }
</style>
