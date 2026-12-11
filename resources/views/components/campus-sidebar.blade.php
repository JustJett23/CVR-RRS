@props(['active' => 'dashboard'])
@php($isStaff = in_array(auth()->user()?->role, ['admin', 'creator'], true))

<aside class="sidebar" id="sidebar" aria-label="Main navigation">
    <a class="brand" href="{{ route('dashboard') }}" aria-label="Campus Venue Engine dashboard">
        <img class="brand-mark" src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="46" height="46">
        <span class="brand-copy">
            <span class="brand-name">Campus Venue Engine</span>
            <span class="brand-school">Navotas Polytechnic College</span>
        </span>
    </a>

    <nav class="sidebar-nav">
        <div class="nav-group">
            <p class="nav-heading">Workspace</p>
            <a class="nav-link {{ $active === 'dashboard' ? 'is-current' : '' }}" href="{{ route('dashboard') }}" title="Dashboard" @if ($active === 'dashboard') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="dashboard" /></span><span class="nav-label">Dashboard</span></a>
            <a class="nav-link {{ $active === 'rooms' ? 'is-current' : '' }}" href="{{ route('rooms') }}" title="Room Directory" @if ($active === 'rooms') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="door-open" /></span><span class="nav-label">Room Directory</span></a>
        </div>

        <div class="nav-group">
            <p class="nav-heading">Planning</p>
            <a class="nav-link {{ $active === 'reservations' ? 'is-current' : '' }}" href="{{ route('reservations') }}" title="Reservations" @if ($active === 'reservations') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="calendar-check" /></span><span class="nav-label">Reservations</span></a>
            <a class="nav-link {{ $active === 'schedule' ? 'is-current' : '' }}" href="{{ route('schedule') }}" title="Schedule Timeline" @if ($active === 'schedule') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="calendar" /></span><span class="nav-label">Schedule Timeline</span></a>
            <a class="nav-link {{ $active === 'availability' ? 'is-current' : '' }}" href="{{ route('availability') }}" title="Room Availability" @if ($active === 'availability') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="clock" /></span><span class="nav-label">Room Availability</span></a>
        </div>

        <div class="nav-group">
            <p class="nav-heading">Operations</p>
            <a class="nav-link {{ $active === 'equipment' ? 'is-current' : '' }}" href="{{ route('equipment') }}" title="Equipment" @if ($active === 'equipment') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="package" /></span><span class="nav-label">Equipment</span></a>
            @if (in_array(auth()->user()->role, ['admin', 'creator'], true))
                <a class="nav-link {{ $active === 'equipment-requests' ? 'is-current' : '' }}" href="{{ route('equipment-requests') }}" title="Equipment Requests" @if ($active === 'equipment-requests') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="list-checks" /></span><span class="nav-label">Equipment Requests</span></a>
            @endif
        </div>

        @if ($isStaff)
        <div class="nav-group">
            <p class="nav-heading">Insights</p>
            <a class="nav-link {{ $active === 'reports' ? 'is-current' : '' }}" href="{{ route('reports') }}" title="Insights and Reports" @if ($active === 'reports') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="chart" /></span><span class="nav-label">Insights &amp; Reports</span></a>
            <a class="nav-link {{ $active === 'activity-logs' ? 'is-current' : '' }}" href="{{ route('activity-logs') }}" title="Activity Logs" @if ($active === 'activity-logs') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="activity" /></span><span class="nav-label">Activity Logs</span></a>
        </div>
        @if (auth()->user()?->role === 'admin')
            <div class="nav-group">
                <p class="nav-heading">Administration</p>
                <a class="nav-link {{ $active === 'user-management' ? 'is-current' : '' }}" href="{{ route('admin.users.index') }}" title="User Management" @if ($active === 'user-management') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="user" /></span><span class="nav-label">User Management</span></a>
            </div>
        @endif
        @endif

        <div class="nav-group">
            <p class="nav-heading">System</p>
            <a class="nav-link {{ $active === 'settings' ? 'is-current' : '' }}" href="{{ route('settings') }}" title="Settings" @if ($active === 'settings') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="settings" /></span><span class="nav-label">Settings</span></a>
            <a class="nav-link {{ $active === 'help' ? 'is-current' : '' }}" href="{{ route('help') }}" title="Help and Support" @if ($active === 'help') aria-current="page" @endif><span class="nav-glyph" aria-hidden="true"><x-icon name="help" /></span><span class="nav-label">Help &amp; Support</span></a>
        </div>
    </nav>

    <div class="sidebar-footer">
        @php($profileName = auth()->user()?->name ?? 'Guest')
        @php($profilePhoto = auth()->user()?->profilePhoto)
        <a class="profile-home-link" href="{{ route('profile') }}" aria-label="View your profile">
            @if ($profilePhoto)
                <img class="profile-avatar" src="{{ route('profile.photo', ['v' => hash('sha256', $profilePhoto->user_id.'|'.$profilePhoto->updated_at?->timestamp)], absolute: false) }}" alt="">
            @else
                <span class="profile-avatar" aria-hidden="true">{{ collect(preg_split('/\s+/', trim($profileName)))->filter()->map(fn ($part) => strtoupper(substr($part, 0, 1)))->take(2)->join('') }}</span>
            @endif
            <span class="profile-copy"><span class="profile-name">{{ $profileName }}</span><span class="profile-role">{{ ucfirst(auth()->user()?->role ?? 'guest') }} account</span></span>
        </a>
        <div class="popover-anchor profile-menu-anchor">
            <button class="profile-menu" id="profile-menu-toggle" type="button" aria-label="Open profile menu" title="Open profile menu" data-tooltip="Open profile menu" aria-controls="profile-menu" aria-expanded="false"><x-icon name="more-horizontal" /></button>
            <div class="popover profile-popover" id="profile-menu" role="menu" hidden>
                <a class="popover-link" role="menuitem" href="{{ route('profile') }}"><x-icon name="user" /> Profile</a>
                <form method="POST" action="{{ route('logout') }}" role="none">
                    @csrf
                    <button class="popover-link popover-link-danger" role="menuitem" type="submit"><x-icon name="log-out" /> Logout</button>
                </form>
            </div>
        </div>
    </div>
</aside>
