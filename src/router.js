import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'library', component: () => import('./views/LibraryView.vue') },
  { path: '/sources', name: 'sources', component: () => import('./views/SourcesView.vue') },
  { path: '/sources/add', name: 'add-source', component: () => import('./views/SourceFormView.vue') },
  { path: '/sources/:sourceId/edit', name: 'edit-source', component: () => import('./views/SourceFormView.vue'), props: true },
  { path: '/sources/:sourceId', name: 'novels', component: () => import('./views/NovelsView.vue'), props: true },
  { path: '/novel/:novelId', name: 'novel', component: () => import('./views/NovelDetailView.vue'), props: true },
  { path: '/read/:novelId/:chapterId?', name: 'reader', component: () => import('./views/ReaderView.vue'), props: true },
  { path: '/history', name: 'history', component: () => import('./views/HistoryView.vue') },
  { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue') },
  { path: '/settings/rules', name: 'rules', component: () => import('./views/TextRulesView.vue') },
  { path: '/novel/:novelId/rules', name: 'novel-rules', component: () => import('./views/TextRulesView.vue'), props: true },
  { path: '/settings/lock', name: 'app-lock', component: () => import('./views/AppLockView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

export default createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})
