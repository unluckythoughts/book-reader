import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { initBackButton } from './services/backNav'
import './styles/base.less'

createApp(App).use(createPinia()).use(router).mount('#app')
initBackButton()
