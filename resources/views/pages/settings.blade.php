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
                <div class="settings-name-fields">
                    <label class="filter-field" for="settings-first-name"><span>First name</span><input id="settings-first-name" name="first_name" value="{{ old('first_name', $nameParts['first']) }}" required maxlength="100" autocomplete="given-name"></label>
                    <label class="filter-field" for="settings-middle-name"><span>Middle name <small>(optional)</small></span><input id="settings-middle-name" name="middle_name" value="{{ old('middle_name', $nameParts['middle']) }}" maxlength="100" autocomplete="additional-name"></label>
                    <label class="filter-field" for="settings-last-name"><span>Last name</span><input id="settings-last-name" name="last_name" value="{{ old('last_name', $nameParts['last']) }}" required maxlength="100" autocomplete="family-name"></label>
                </div>
                <label class="filter-field" for="settings-email"><span>Institutional email</span><input id="settings-email" type="email" value="{{ auth()->user()->email }}" readonly autocomplete="email"><small>Email changes require campus support verification.</small></label>
                <label class="filter-field" for="settings-course"><span>Course</span><input id="settings-course" name="course" value="{{ old('course', auth()->user()->course) }}" autocomplete="organization-title"></label>
                <label class="filter-field" for="settings-contact"><span>Contact number</span><input id="settings-contact" name="contact_number" value="{{ old('contact_number', auth()->user()->contact_number) }}" autocomplete="tel"></label>
            </div>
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
                    @if ($browserPushConfigured)
                        <label><input type="hidden" name="preferences[push_notifications]" value="0"><input type="checkbox" name="preferences[push_notifications]" value="1" data-browser-push-preference @checked(old('preferences.push_notifications', auth()->user()->preferences['push_notifications'] ?? false))>Browser push notifications</label>
                        <p>Turn this on to let this browser show reservation and equipment updates when CVR is closed.</p>
                        <button class="secondary-button" type="button" data-browser-push-toggle>Enable on this device</button>
                        <p role="status" aria-live="polite" data-browser-push-status>Choose the checkbox or button to allow browser notifications.</p>
                    @else
                        <p class="browser-push-unavailable" role="note">Browser notifications are not available on this site yet. Contact campus support to enable them.</p>
                    @endif
                </div>
            </fieldset>
            @if (in_array(auth()->user()->role, ['admin', 'creator'], true))
                <label class="filter-field settings-duration-field" for="default-duration"><span>Default reservation duration</span><select id="default-duration" name="preferences[default_duration_minutes]"><option value="60" @selected((int) old('preferences.default_duration_minutes', auth()->user()->preferences['default_duration_minutes'] ?? 120) === 60)>1 hour</option><option value="120" @selected((int) old('preferences.default_duration_minutes', auth()->user()->preferences['default_duration_minutes'] ?? 120) === 120)>2 hours</option><option value="240" @selected((int) old('preferences.default_duration_minutes', auth()->user()->preferences['default_duration_minutes'] ?? 120) === 240)>4 hours</option></select></label>
            @endif
            <button class="primary-button" type="submit">Save settings</button>
        </form>

        <section class="content-panel settings-security-card" aria-labelledby="settings-security-title">
            <div class="content-panel-heading"><div><p class="eyebrow">ACCOUNT SECURITY</p><h2 id="settings-security-title">Sign-in protection</h2></div></div>
            <p>Use an authenticator app to require a time-based code after your password or emailed sign-in code.</p>
            @if ($mfaEnabled)
                <p class="security-state is-enabled" role="status">Authenticator verification is enabled for this account.</p>
                @if ($mfaRequired)
                    <p class="availability-note">Administrator accounts must keep multi-factor authentication enabled.</p>
                @else
                    <details class="settings-disclosure">
                        <summary>Turn off multi-factor authentication</summary>
                        <form class="stack-form settings-password-form" action="{{ route('settings.mfa.disable') }}" method="post">
                            @csrf @method('DELETE')
                            <label class="filter-field"><span>Current password</span><input name="current_password" type="password" autocomplete="current-password" required></label>
                            <label class="filter-field"><span>Authenticator or recovery code</span><input name="code" type="text" autocomplete="one-time-code" required></label>
                            @error('code')<p class="form-error" role="alert">{{ $message }}</p>@enderror
                            <button class="secondary-button" type="submit">Turn off authenticator</button>
                        </form>
                    </details>
                @endif
            @elseif ($mfaRequired)
                <p class="availability-note">Multi-factor authentication is required for administrator accounts and will be set up at sign-in.</p>
            @else
                <button class="secondary-button" type="button" data-mfa-open-password>Set up an authenticator</button>
                <dialog class="settings-modal" data-mfa-password-dialog aria-labelledby="settings-mfa-password-title">
                    <div class="settings-modal-content">
                        <div class="settings-modal-heading"><div><p class="eyebrow">ACCOUNT SECURITY</p><h3 id="settings-mfa-password-title">Confirm your password</h3></div><button class="settings-modal-close" type="button" data-mfa-close-password aria-label="Close">×</button></div>
                        <p>Enter your current password to start setting up an authenticator app.</p>
                        <form class="stack-form settings-password-form" data-mfa-password-form action="{{ route('settings.mfa.begin') }}" method="post">
                            @csrf
                            <label class="filter-field" for="settings-mfa-password"><span>Current password</span><input id="settings-mfa-password" name="current_password" type="password" autocomplete="current-password" required></label>
                            <p class="form-error" data-mfa-password-error role="alert" hidden></p>
                            <div class="settings-modal-actions"><button class="secondary-button" type="button" data-mfa-close-password>Cancel</button><button class="primary-button" type="submit" data-mfa-password-submit>Continue</button></div>
                        </form>
                    </div>
                </dialog>
                <dialog class="settings-modal" data-mfa-setup-dialog data-open="{{ $mfaSetupPending ? 'true' : 'false' }}" aria-labelledby="settings-mfa-setup-title">
                    <div class="settings-modal-content">
                        <div class="settings-modal-heading"><div><p class="eyebrow">AUTHENTICATOR SETUP</p><h3 id="settings-mfa-setup-title">Scan this QR code</h3></div><button class="settings-modal-close" type="button" data-mfa-close-setup aria-label="Close">×</button></div>
                        <p>Scan with an authenticator app, then enter the six-digit code it gives you.</p>
                        <p class="notice-panel" data-mfa-qr-status role="status">Preparing your private setup QR code…</p>
                        <canvas class="auth-mfa-qr" data-mfa-qr-canvas data-provisioning-uri="{{ $mfaSetupUri }}" data-campus-mark-url="{{ asset('images/campus-venue-engine-logo.svg') }}" width="240" height="240" role="img" aria-label="Private authenticator setup QR code" hidden></canvas>
                        <p class="form-error" data-mfa-qr-error role="alert" hidden>The QR code could not be generated. Use the manual setup key below.</p>
                        <details class="settings-disclosure auth-mfa-manual-setup"><summary>Can’t scan? Show manual setup key</summary><p>Choose time-based setup with six digits and a 30-second interval.</p><code data-mfa-secret>{{ $mfaSetupSecret }}</code></details>
                        <form class="stack-form settings-password-form" action="{{ route('settings.mfa.confirm') }}" method="post">
                            @csrf
                            <label class="filter-field" for="settings-mfa-code"><span>Authenticator code</span><input id="settings-mfa-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required></label>
                            @error('code')<p class="form-error" role="alert">{{ $message }}</p>@enderror
                            <div class="settings-modal-actions"><button class="secondary-button" type="button" data-mfa-close-setup>Cancel</button><button class="primary-button" type="submit">Enable authenticator</button></div>
                        </form>
                    </div>
                </dialog>
            @endif
        </section>

        <details class="content-panel settings-disclosure settings-password-disclosure">
            <summary>Change password</summary>
            <p>Confirm your current password before choosing a new one.</p>
            <form class="stack-form settings-password-form" action="{{ route('settings.password.update') }}" method="post">
                @csrf @method('PUT')
                <label class="filter-field" for="current-password"><span>Current password</span><input id="current-password" name="current_password" type="password" autocomplete="current-password" required></label>
                <label class="filter-field" for="new-password"><span>New password</span><input id="new-password" name="new_password" type="password" minlength="15" maxlength="128" autocomplete="new-password" data-password-input required></label>
                <ul class="password-requirements" data-password-requirements aria-label="Password requirements">
                    <li data-password-rule="length"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 15 characters</span></li>
                    <li data-password-rule="uppercase"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 uppercase letter</span></li>
                    <li data-password-rule="number"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 number</span></li>
                    <li data-password-rule="special"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 special character</span></li>
                </ul>
                <p class="sr-only" data-password-status aria-live="polite"></p>
                <label class="filter-field" for="new-password-confirmation"><span>Confirm new password</span><input id="new-password-confirmation" name="new_password_confirmation" type="password" minlength="15" maxlength="128" autocomplete="new-password" data-password-confirmation required></label>
                <p class="password-match" data-password-match role="status" aria-live="polite" hidden></p>
                @error('new_password')<p class="form-error" role="alert">{{ $message }}</p>@enderror
                <button class="secondary-button" type="submit">Change password</button>
            </form>
        </details>
    </main>
    @vite('resources/js/settings-mfa.js')
</x-layouts.app>
