import { createApp } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import '@/styles.css'
import '@/scrollbars.css'
import '@/views/development.css'
import App from './App.vue'
import './project.css'

const router=createRouter({history:createMemoryHistory(), routes:[{path:'/:projectId',component:App}]})
const app=createApp(App)
app.use(router)
router.replace('/process').then(()=>app.mount('#app'))
