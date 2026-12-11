<x-layouts.app title="CVR" page-title="Settings" current-page="settings">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="SYSTEM" title="Settings" description="Update your account details and choose which campus updates you receive." />
        @if(in_array(auth()->user()->role, ['admin', 'creator'], true))
            <section class="content-panel settings-roster-card" aria-labelledby="roster-management-title">
                <p class="eyebrow">CAMPUS ACCESS</p>
                <h2 id="roster-management-title">Student roster</h2>
                <p>Import the campus-approved roster used to check student IDs. This does not enable face verification or account sign-in by itself.</p>
                <a class="secondary-button" href="{{ route('student-roster.index') }}">Import Student Records</a>
            </section>
        @endif
        @if(session('status'))<div class="notice-panel" role="status">{{ session('status') }}</div>@endif
        @if($errors->any())<div class="notice-panel" role="alert">Please review the highlighted account details.</div>@endif
        <form class="content-panel settings-form" action="{{ route('settings.update') }}" method="post">
            @csrf @method('PUT')
            <div class="content-panel-heading"><div><p class="eyebrow">ACCOUNT</p><h2>Profile and preferences</h2></div></div>
            <div class="settings-profile-grid">
                <label class="filter-field" for="settings-name"><span>Display name</span><input id="settings-name" name="name" value="{{ old('name', auth()->user()->name) }}" required autocomplete="name"></label>
                <label class="filter-field" for="settings-email"><span>Institutional email</span><input id="settings-email" type="email" value="{{ auth()->user()->email }}" readonly autocomplete="email"><small>Email changes require campus support verification.</small></label>
                <label class="filter-field" for="settings-course"><span>Course</span><input id="settings-course" name="course" value="{{ old('course', auth()->user()->course) }}" autocomplete="organization-title"></label>
                <label class="filter-field" for="settings-contact"><span>Contact number</span><input id="settings-contact" name="contact_number" value="{{ old('contact_number', auth()->user()->contact_number) }}" autocomplete="tel"></label>
            </div>
            <fieldset class="settings-group"><legend>Change password</legend>
                <label class="filter-field" for="current-password"><span>Current password</span><input id="current-password" name="current_password" type="password" autocomplete="current-password"></label>
                <label class="filter-field" for="new-password"><span>New password (15 characters minimum)</span><input id="new-password" name="new_password" type="password" minlength="15" maxlength="128" autocomplete="new-password"><small>Use a long, unique passphrase. Common or breached passwords are rejected.</small></label>
                <label class="filter-field" for="new-password-confirmation"><span>Confirm new password</span><input id="new-password-confirmation" name="new_password_confirmation" type="password" minlength="15" maxlength="128" autocomplete="new-password"></label>
            </fieldset>
            <fieldset class="settings-group"><legend>Notifications</legend>
                @foreach(['in_app_notifications' => 'In-app alerts', 'reservation_updates' => 'Reservation status updates', 'equipment_updates' => 'Equipment request updates'] as $key => $label)
                    <label><input type="hidden" name="preferences[{{ $key }}]" value="0"><input type="checkbox" name="preferences[{{ $key }}]" value="1" @checked(old('preferences.'.$key, auth()->user()->preferences[$key] ?? true))>{{ $label }}</label>
                @endforeach
                <div class="browser-push-settings" data-browser-push
                    data-configured="{{ $browserPushConfigured ? 'true' : 'false' }}"
                    data-enabled="{{ old('preferences.push_notifications', auth()->user()->preferences['push_notifications'] ?? false) ? 'true' : 'false' }}"
                    data-public-key="{{ $browserPushPublicKey }}"
                    data-store-url="{{ route('browser-push-subscriptions.store') }}"
                    data-destroy-url="{{ route('browser-push-subscriptions.destroy') }}"
                    data-service-worker-url="{{ url('/service-worker.js') }}">
                    <label><input type="hidden" name="preferences[push_notifications]" value="0"><input type="checkbox" name="preferences[push_notifications]" value="1" data-browser-push-preference @checked(old('preferences.push_notifications', auth()->user()->preferences['push_notifications'] ?? false)) @disabled(!$browserPushConfigured)>Browser push notifications</label>
                    <p>Allow this browser to show reservation and equipment updates when CVR is closed. This permission is separate from Remember me.</p>
                    @if ($browserPushConfigured)
                        <button class="secondary-button" type="button" data-browser-push-toggle>Enable on this device</button>
                        <p role="status" aria-live="polite" data-browser-push-status>Use the button to allow browser notifications.</p>
                    @else
                        <p role="status">Browser notifications need VAPID keys configured by the site administrator.</p>
                    @endif
                </div>
            </fieldset>
            @if (in_array(auth()->user()->role, ['admin', 'creator'], true))
                <label class="filter-field settings-duration-field" for="default-duration"><span>Default reservation duration</span><select id="default-duration" name="preferences[default_duration_minutes]"><option value="60" @selected((int) old('preferences.default_duration_minutes', auth()->user()->preferences['default_duration_minutes'] ?? 120) === 60)>1 hour</option><option value="120" @selected((int) old('preferences.default_duration_minutes', auth()->user()->preferences['default_duration_minutes'] ?? 120) === 120)>2 hours</option><option value="240" @selected((int) old('preferences.default_duration_minutes', auth()->user()->preferences['default_duration_minutes'] ?? 120) === 240)>4 hours</option></select></label>
            @endif
            <button class="primary-button" type="submit">Save settings</button>
        </form>
    </main>
</x-layouts.app>
