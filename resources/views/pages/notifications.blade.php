<x-layouts.app title="CVR" page-title="Notification Center" current-page="notifications">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="CAMPUS UPDATES" title="Notification Center" description="Reservation and equipment updates for your account." />

        <section class="content-panel notification-center" aria-labelledby="notification-center-title">
            <div class="content-panel-heading"><div><p class="eyebrow">RECENT ACTIVITY</p><h2 id="notification-center-title">Your notifications</h2></div></div>
            @forelse ($notifications as $notification)
                <article class="notification-center-item {{ $notification->read_at ? '' : 'is-unread' }}">
                    <div>
                        <h3>{{ $notification->title }}</h3>
                        <p>{{ $notification->message }}</p>
                        @if (str_starts_with($notification->type, 'reservation.') && data_get($notification->data, 'reservation_id'))
                            <nav class="notification-item-links" aria-label="Reservation notification actions">
                                <a href="{{ route('reservations', absolute: false) }}#reservation-list">{{ $notification->type === 'reservation.requested' ? 'Review reservation request' : 'View reservation' }}</a>
                            </nav>
                        @endif
                        @if (str_contains(strtolower($notification->title), 'complete your account setup'))
                            <nav class="notification-item-links" aria-label="Account setup links">
                                <a href="{{ route('profile') }}">Open Profile</a>
                                <a href="{{ route('settings') }}">Open Settings</a>
                            </nav>
                        @endif
                        <time datetime="{{ $notification->created_at->toIso8601String() }}">{{ $notification->created_at->format('M j, Y g:i A') }}</time>
                    </div>
                    @if (! $notification->read_at)
                        <form method="POST" action="{{ route('notifications.read', $notification) }}">
                            @csrf
                            <button class="secondary-button" type="submit">Mark as read</button>
                        </form>
                    @else
                        <span class="notification-read-state">Read</span>
                    @endif
                </article>
            @empty
                <p class="notification-empty-state">No notifications yet. Reservation and equipment updates will appear here.</p>
            @endforelse
            {{ $notifications->links() }}
        </section>
    </main>
</x-layouts.app>
