<script setup lang="ts">
import { ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { ArrowRight, Eye, EyeOff } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import LoginBackdrop from '@/components/LoginBackdrop.vue'
import PlatformMark from '@/components/PlatformMark.vue'
import DemoAccountDialog from '@/components/DemoAccountDialog.vue'
import { usePlatformStore } from '@/stores/platform'

const store = usePlatformStore()
const organization = useOrganizationAdminStore()
const router = useRouter()
const pickerOpen = ref(false)
const username = ref('')
const password = ref('')
const visible = ref(false)
const answer = ref('')
const accountField = ref<HTMLInputElement>()
const passwordField = ref<HTMLInputElement>()
const codeField = ref<HTMLInputElement>()
const error = ref('')
const help = ref(false)
const submitting = ref(false)
// 原型只模拟登录，新增账号和修改密码时不保存凭据。
const demoPassword = 'DemoOnly'
const lifetime = 120_000

function createChallenge(previous?: string) {
  const pick = (values: string) => values[Math.floor(Math.random() * values.length)]
  const letters = 'ACDEFHJKMNPRTWXY'
  const digits = '2346789'
  let code: string
  do {
    const pattern = Math.random() < .5 ? [letters, digits, letters, digits] : [digits, letters, digits, letters]
    code = pattern.map(pick).join('')
  } while (code === previous)
  return {
    code, expires: Date.now() + lifetime,
    glyphs: Array.from(code, (char, index) => ({
      char, x: 17 + index * 24, y: 19 + Math.random() * 5, angle: Math.random() * 26 - 13,
    })),
    dots: Array.from({ length: 48 }, () => ({ x: Math.random() * 106, y: Math.random() * 42 })),
  }
}
const challenge = ref(createChallenge())

function clearFeedback() {
  error.value = ''
  help.value = false
}

function refreshCode(message = '') {
  challenge.value = createChallenge(challenge.value.code)
  answer.value = ''
  help.value = false
  error.value = message
  codeField.value?.focus()
}

function chooseAccount(id: string) {
  const user = store.users.find(item => item.id === id && item.status !== 'disabled')
  if (!user) return
  username.value = user.loginName || user.id
  password.value = demoPassword
  visible.value = false
  clearFeedback()
  if (Date.now() >= challenge.value.expires) refreshCode()
}

// 退出后，浏览器后退不能重新打开上一个账号的页面。
onBeforeRouteLeave(to => submitting.value && to.path === organization.portalHome)

async function login() {
  if (submitting.value) return
  clearFeedback()
  const name = username.value.trim().toLowerCase()
  if (!name) {
    error.value = '请输入用户名。'
    accountField.value?.focus()
    return
  }
  if (!password.value) {
    error.value = '请输入密码。'
    passwordField.value?.focus()
    return
  }
  if (Date.now() >= challenge.value.expires) return refreshCode('验证码已过期，请输入新验证码。')
  const code = answer.value.trim().toUpperCase()
  if (!code) {
    error.value = '请输入图形验证码。'
    codeField.value?.focus()
    return
  }
  if (code !== challenge.value.code) {
    return refreshCode('验证码错误，请输入新验证码。')
  }
  const user = store.users.find(item => (item.loginName || item.id).toLowerCase() === name)
  if (!user || password.value !== demoPassword) {
    password.value = ''
    visible.value = false
    refreshCode('用户名或密码错误，请重新输入。')
    passwordField.value?.focus()
    return
  }
  if (user.status === 'disabled') return refreshCode('账号已停用，请联系企业管理员。')
  submitting.value = true
  try {
    store.setCurrentUser(user.id)
    await router.replace(organization.portalHome)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="login-page" :class="{ 'custom-background': organization.appearance.loginBackground }">
    <LoginBackdrop :image="organization.appearance.loginBackground" />
    <div class="login-content">
      <form class="login-card" aria-label="账号登录" autocomplete="off" novalidate @submit.prevent="login" @input="clearFeedback">
        <h1 class="brand-logo" :aria-label="organization.appearance.name">
          <PlatformMark :logo="organization.appearance.logo" />
        </h1>
        <p class="login-subtitle">使用企业账号登录</p>
        <label for="login-name">用户名</label>
        <input id="login-name" ref="accountField" v-model="username" placeholder="请输入用户名" required
          aria-describedby="login-feedback" autocapitalize="off" spellcheck="false" />
        <div class="field-heading">
          <label for="login-password">密码</label>
          <button type="button" :aria-expanded="help" aria-controls="login-feedback" @click="help = !help; error = ''">忘记密码？</button>
        </div>
        <div class="password-field">
          <input id="login-password" ref="passwordField" v-model="password" :type="visible ? 'text' : 'password'"
            required placeholder="请输入密码" aria-describedby="login-feedback" autocomplete="off" spellcheck="false" />
          <button type="button" :aria-label="visible ? '隐藏密码' : '显示密码'" @click="visible = !visible">
            <component :is="visible ? Eye : EyeOff" :size="18" aria-hidden="true" />
          </button>
        </div>
        <div class="field-heading">
          <label for="login-code">图形验证码</label>
          <button type="button" @click="refreshCode()">换一张</button>
        </div>
        <div class="captcha-field">
          <input id="login-code" ref="codeField" v-model="answer" required maxlength="4" placeholder="请输入验证码"
            aria-describedby="login-feedback" autocapitalize="characters" spellcheck="false" enterkeyhint="go" />
          <button class="captcha-image" type="button" aria-label="更换图形验证码" title="点击换一张" @click="refreshCode()">
            <svg viewBox="0 0 106 42" preserveAspectRatio="none" aria-hidden="true">
              <g fill="currentColor" opacity=".35">
                <circle v-for="(dot, i) in challenge.dots" :key="i" :cx="dot.x" :cy="dot.y" r=".8" />
              </g>
              <path d="M-3 26Q15 6 48 21T112 13M-3 11Q18 36 51 27T113 31" stroke="currentColor" opacity=".3" fill="none" />
              <text v-for="(glyph, i) in challenge.glyphs" :key="i" text-anchor="middle" y="8"
                :transform="`translate(${glyph.x} ${glyph.y}) rotate(${glyph.angle})`">{{ glyph.char }}</text>
            </svg>
          </button>
        </div>
        <p id="login-feedback" class="feedback" :class="{ error }" aria-live="polite">
          {{ help ? '请联系企业管理员重置密码。' : error }}
        </p>
        <button type="submit" class="login-submit theme-primary" :disabled="submitting">{{ submitting ? '登录中…' : '登录' }}</button>
      </form>
      <div class="demo-options">
        <button class="demo-entry" type="button" aria-haspopup="dialog" @click="pickerOpen = true">
          选择演示账号 <ArrowRight :size="15" aria-hidden="true" />
        </button>
        <p class="demo-hint">仅供演示，请勿输入真实密码</p>
      </div>
    </div>
    <DemoAccountDialog v-model="pickerOpen" signed-out @select="chooseAccount" @closed="username && codeField?.focus()" />
  </main>
</template>

<style scoped>
.login-page {
  position: relative; isolation: isolate; min-height: 100dvh; display: grid; place-items: center;
  padding: 32px 16px; color: var(--text);
  grid-template-columns: minmax(0, 1fr);
}
.custom-background .demo-options {
  display: inline-block; margin-top: 10px; padding: 0 18px 9px; border-radius: 12px; background: #fffffff5;
}
.custom-background .demo-entry { margin-top: 0; }
.login-content { width: min(100%, 392px); min-width: 0; text-align: center; }
.login-card {
  padding: 36px 38px 34px; text-align: left; background: var(--surface); border-radius: 16px;
  border: 1px solid var(--line);
  box-shadow: 0 16px 48px #1f232914, 0 2px 6px #00000005;
}
.brand-logo { width: min(176px, 100%); margin: 0 auto; }
.login-subtitle { margin: 10px 0 28px; color: var(--muted); text-align: center; }
.field-heading { display: flex; align-items: center; justify-content: space-between; margin-top: 18px; }
label { font-weight: 500; line-height: 20px; }
input {
  display: block; min-width: 0; width: 100%; height: 44px; margin-top: 7px; padding: 0 12px;
  background: var(--surface); color: var(--text); border: 1px solid var(--line); border-radius: var(--radius-surface);
}
input::placeholder { color: #878787; }
input:hover { border-color: var(--line-strong); }
input:focus { border-color: var(--accent); outline: 3px solid var(--soft); }
button { padding: 0; }
button:where(:not(.login-submit)) { border: none; background: transparent; color: var(--link); }
.field-heading button { font-size: 13px; line-height: 20px; }
.field-heading button:hover { color: var(--link-hover); text-decoration: underline; }
.field-heading button:active { color: var(--link-active); }
.password-field { position: relative; }
.password-field input { padding-right: 44px; }
.password-field button {
  position: absolute; right: 0; top: 0; display: grid; place-items: center; width: 44px; height: 44px; color: var(--muted);
}
.password-field button:hover, .demo-entry:hover { color: var(--text); }
.captcha-field { display: grid; grid-template-columns: minmax(0, 1fr) min(42%, 112px); gap: 10px; margin-top: 7px; }
.captcha-field input { margin: 0; }
.captcha-image { overflow: hidden; border-radius: var(--radius-surface); background: var(--surface-muted); }
.captcha-image svg { display: block; width: 100%; height: 44px; user-select: none; }
.captcha-image text { font: bold 25px Arial, sans-serif; fill: var(--muted); }
.captcha-image text:nth-of-type(even) { fill: var(--text); }
.feedback { min-height: 32px; margin: 0; padding: 6px 0; color: var(--muted); font-size: 13px; line-height: 20px; }
.feedback.error { color: var(--palette-red); }
.login-submit {
  width: 100%; height: 44px; border-radius: var(--radius-surface); font-size: 15px; font-weight: 600;
}
.demo-entry { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; margin-top: 12px; color: var(--text-secondary); }
.demo-hint { margin: 0; font-size: 12px; color: var(--muted); }
@media (max-width: 440px), (max-height: 640px) {
  .login-page { padding: 16px; }
  .login-card { padding: 24px 20px; }
  .login-subtitle { margin: 8px 0 20px; }
  .field-heading { margin-top: 14px; }
  .demo-entry { margin-top: 6px; }
}
@media (pointer: coarse) {
  .field-heading button { padding-block: 12px; margin-block: -12px; }
  .demo-entry { min-height: 44px; }
  input { font-size: 16px; }
}
</style>
