self.addEventListener('push', (event) => {
    let payload = {};

    try {
        payload = event.data?.json() ?? {};
    } catch {
        payload = { body: event.data?.text() ?? '' };
    }

    const title = payload.title || 'Campus Venue Engine';
    const options = {
        body: payload.body || 'You have a new campus update.',
        icon: '/images/campus-venue-engine-logo.svg',
        badge: '/images/campus-venue-engine-logo.svg',
        data: { url: payload.url || '/notifications' },
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    event.waitUntil((async () => {
        const targetUrl = new URL(event.notification.data?.url || '/notifications', self.location.origin);
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const existingWindow = windows.find((client) => new URL(client.url).origin === self.location.origin);

        if (existingWindow) {
            await existingWindow.navigate(targetUrl.href);
            await existingWindow.focus();
            return;
        }

        await self.clients.openWindow(targetUrl.href);
    })());
});
