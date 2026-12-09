// shows reminders sent by the push server, loaded into the main service worker
self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    d = { body: e.data ? e.data.text() : '' }
  }
  const scope = self.registration.scope
  e.waitUntil(
    self.registration.showNotification(d.title || 'FitApp', {
      body: d.body || '',
      tag: d.tag,
      icon: scope + 'icons/icon-192.png',
      badge: scope + 'icons/badge-96.png',
      data: { url: scope + '#' + (d.path || '/') },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate?.(url)
          return c.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
