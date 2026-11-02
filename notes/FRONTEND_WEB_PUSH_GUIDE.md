# Frontend Implementation Guide: Web Push Notifications (Nuxt 3 PWA)

This guide provides step-by-step instructions for Nuxt 3 AI agents and developers to implement Web Push notifications integrated with the NestJS backend.

---

## 1. Prerequisites & Environment Setup

### Environment Variables
Add the public VAPID key to your Nuxt environment:

```env
# .env
NUXT_PUBLIC_VAPID_PUBLIC_KEY=your_vapid_public_key_here
```

Expose it via `nuxt.config.ts`:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  runtimeConfig: {
    public: {
      vapidPublicKey: process.env.NUXT_PUBLIC_VAPID_PUBLIC_KEY,
    },
  },
});
```

---

## 2. Nuxt PWA Configuration (`injectManifest`)

If using `@vite-pwa/nuxt`, configure it to use `injectManifest` so your custom Service Worker events (`push` and `notificationclick`) are not overwritten:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@vite-pwa/nuxt'],
  pwa: {
    strategies: 'injectManifest',
    srcDir: 'service-worker',
    filename: 'sw.ts',
    manifest: {
      name: 'Reportes PWA',
      short_name: 'Reportes',
      theme_color: '#ffffff',
      icons: [
        {
          src: '/favicon/web-app-manifest-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
        {
          src: '/favicon/web-app-manifest-512x512.png',
          sizes: '512x512',
          type: 'image/png',
        },
      ],
    },
  },
});
```

---

## 3. Service Worker Implementation

Create `service-worker/sw.ts` (or your project's custom SW path):

```ts
/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope;

import { precacheAndRoute } from 'workbox-precaching';

// Precaching injected assets
precacheAndRoute(self.__WB_MANIFEST || []);

// 1. Listen for background push notifications
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();

  const options: NotificationOptions = {
    body: data.body,
    icon: data.icon || '/favicon/web-app-manifest-192x192.png',
    badge: '/favicon/web-app-manifest-192x192.png',
    data: {
      url: data.url || '/technician/notifications',
      reportId: data.reportId,
    },
    // Groups/replaces notifications regarding the same report
    tag: data.reportId ? `report-${data.reportId}` : 'general-notification',
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

// 2. Handle user clicking the OS notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // Focus existing tab if open
      for (const client of windowClients) {
        if ('focus' in client && client.url.includes(targetUrl)) {
          return client.focus();
        }
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      // Open new window if app was closed
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    }),
  );
});
```

---

## 4. Web Push Composable (`composables/useWebPush.ts`)

Create `composables/useWebPush.ts` to manage subscription state, user prompt, and backend synchronization:

```ts
// composables/useWebPush.ts
export const useWebPush = () => {
  const config = useRuntimeConfig();
  const api = useApi(); // Replace with your project's $fetch/api client

  const isSupported = ref(false);
  const isSubscribed = ref(false);
  const permission = ref<NotificationPermission>('default');

  const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const checkStatus = async () => {
    if (import.meta.server) return;

    isSupported.value = 'serviceWorker' in navigator && 'PushManager' in window;
    if (!isSupported.value) return;

    permission.value = Notification.permission;

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    isSubscribed.value = !!subscription;
  };

  const subscribe = async (): Promise<boolean> => {
    if (!isSupported.value) {
      throw new Error('Web Push is not supported in this browser.');
    }

    const perm = await Notification.requestPermission();
    permission.value = perm;
    if (perm !== 'granted') return false;

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      const publicKey = config.public.vapidPublicKey;
      if (!publicKey) {
        throw new Error('Missing VAPID public key in runtime configuration.');
      }

      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    // Send subscription object to NestJS backend
    // Expected payload: { endpoint: string, keys: { p256dh: string, auth: string } }
    await api('/notifications/subscribe', {
      method: 'POST',
      body: subscription.toJSON(),
    });

    isSubscribed.value = true;
    return true;
  };

  const unsubscribe = async (): Promise<boolean> => {
    if (!isSupported.value) return false;

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();

    if (subscription) {
      // Notify backend to remove subscription
      await api('/notifications/unsubscribe', {
        method: 'DELETE',
        body: { endpoint: subscription.endpoint },
      });

      // Unsubscribe locally from browser
      await subscription.unsubscribe();
      isSubscribed.value = false;
      return true;
    }

    return false;
  };

  onMounted(() => {
    checkStatus();
  });

  return {
    isSupported,
    isSubscribed,
    permission,
    subscribe,
    unsubscribe,
    checkStatus,
  };
};
```

---

## 5. UI Integration Example

Place a toggle or button inside your Settings or Notifications view:

```vue
<!-- components/PushNotificationToggle.vue -->
<template>
  <div v-if="isSupported" class="flex items-center justify-between p-4 bg-white rounded-lg border">
    <div>
      <h3 class="font-medium text-gray-900">Push Notifications</h3>
      <p class="text-sm text-gray-500">
        Receive updates even when the web application is closed.
      </p>
    </div>

    <button
      :disabled="loading"
      @click="handleToggle"
      class="px-4 py-2 rounded text-sm font-semibold text-white transition"
      :class="isSubscribed ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'"
    >
      {{ isSubscribed ? 'Disable' : 'Enable' }}
    </button>
  </div>
</template>

<script setup lang="ts">
const { isSupported, isSubscribed, subscribe, unsubscribe } = useWebPush();
const loading = ref(false);

const handleToggle = async () => {
  loading.value = true;
  try {
    if (isSubscribed.value) {
      await unsubscribe();
    } else {
      await subscribe();
    }
  } catch (error) {
    console.error('Failed to update push subscription:', error);
  } finally {
    loading.value = false;
  }
};
</script>
```

---

## 6. Testing & Verification

1. Start Nuxt dev server.
2. Click **Enable** in the UI and allow OS notification permissions in your browser.
3. Check your database: a record should appear in the `push_subscriptions` table.
4. Test delivery: Send a request to the backend test endpoint using an authenticated Bearer token:
   ```bash
   curl -X POST http://localhost:4000/notifications/push-test \
     -H "Authorization: Bearer <JWT_TOKEN>"
   ```
5. Minimize or close the browser tab. The operating system notification should pop up.
6. Click the notification: the browser should bring the app to the foreground and navigate to the target URL.
