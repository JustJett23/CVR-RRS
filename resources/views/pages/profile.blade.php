<x-layouts.app title="CVR" page-title="Profile" current-page="profile">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="ACCOUNT" title="Your profile" description="Review your campus details, update your picture, and download your sign-in QR." action-label="Settings" :action-href="route('settings')" />
        @if (session('status'))
            <div class="notice-panel profile-status-notice" role="status">
                <span class="notice-mark" aria-hidden="true">✓</span>
                <div>
                    <p>{{ session('status') }}</p>
                    @if (str_contains(strtolower(session('status')), 'account is ready'))
                        <a href="{{ route('notifications.index') }}">Open account setup notifications</a>
                    @endif
                </div>
            </div>
        @endif
        <div class="profile-page-grid">
            <section class="content-panel profile-card" aria-labelledby="profile-details-title">
                @php
                    $profilePhotoUrl = $user->profilePhoto
                        ? route('profile.photo', ['v' => hash('sha256', $user->id.'|'.$user->profilePhoto->updated_at?->timestamp)], absolute: false)
                        : null;
                    $profileInitials = collect(preg_split('/\s+/', trim($user->name)))->filter()->map(fn ($part) => strtoupper(substr($part, 0, 1)))->take(2)->join('');
                @endphp
                <div class="profile-photo-row">
                    <div class="profile-avatar-wrap">
                        <button class="profile-avatar-open" type="button" data-profile-photo-open aria-label="View full-size profile picture">
                            @if ($profilePhotoUrl)
                                <img class="profile-page-avatar" src="{{ $profilePhotoUrl }}" alt="Profile picture for {{ $user->name }}">
                            @else
                                <span class="profile-page-avatar profile-page-avatar-initials" aria-hidden="true">{{ $profileInitials }}</span>
                            @endif
                        </button>
                        <button class="profile-photo-edit" type="button" data-profile-photo-choose aria-label="Change profile picture" title="Change profile picture">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
                        </button>
                    </div>
                    <div class="profile-identity">
                        <p class="eyebrow">CAMPUS ACCOUNT</p>
                        <h2 id="profile-details-title">{{ $user->name }}</h2>
                        <span class="profile-role">{{ ucfirst(str_replace('_', ' ', $user->role)) }}</span>
                    </div>
                    <form class="profile-photo-form" method="POST" action="{{ route('profile.photo.update', absolute: false) }}" enctype="multipart/form-data" data-profile-photo-form>
                        @csrf
                        <input class="sr-only" type="file" name="profile_photo" accept="image/jpeg,image/png,image/webp" required data-profile-photo-input aria-label="Choose a profile picture">
                        <p class="profile-photo-hint">Choose a new photo or image up to 2 MB.</p>
                        @error('profile_photo')<p class="form-error" role="alert">{{ $message }}</p>@enderror
                        <button class="secondary-button" type="submit" data-profile-photo-save hidden>Save picture</button>
                    </form>
                </div>
                <dialog class="profile-photo-dialog" data-profile-photo-dialog aria-labelledby="profile-photo-dialog-title">
                    <div class="profile-photo-dialog-content">
                        <div class="profile-photo-dialog-heading"><h2 id="profile-photo-dialog-title">{{ $user->name }}</h2><button type="button" data-profile-photo-close aria-label="Close full-size profile picture">Close</button></div>
                        @if ($profilePhotoUrl)
                            <img src="{{ $profilePhotoUrl }}" alt="Full-size profile picture for {{ $user->name }}">
                        @else
                            <span class="profile-photo-dialog-initials" aria-hidden="true">{{ $profileInitials }}</span>
                        @endif
                    </div>
                </dialog>
                <dl class="profile-details-list">
                    <div><dt>Campus email</dt><dd>{{ $user->email }}</dd></div>
                    <div><dt>Student number</dt><dd>{{ $user->student_number ?: 'Not provided' }}</dd></div>
                    <div><dt>Course</dt><dd>{{ $user->course ?: 'Not provided' }}</dd></div>
                    <div><dt>Organization</dt><dd>{{ $user->organization_id ?: 'Not provided' }}</dd></div>
                    <div><dt>Contact number</dt><dd>{{ $user->contact_number ?: 'Not provided' }}</dd></div>
                    <div><dt>Emergency contact</dt><dd>{{ $user->emergency_contact ?: 'Not provided' }}</dd></div>
                </dl>
                <p class="profile-details-note">Update contact details and notification preferences in <a href="{{ route('settings') }}">Settings</a>.</p>
            </section>

            <section class="content-panel profile-qr-card" aria-labelledby="profile-qr-title">
                <p class="eyebrow">ACCOUNT ACCESS</p>
                <h2 id="profile-qr-title">Your account QR</h2>
                <p>Use this QR ID to request a one-time sign-in code sent to your campus email. Your QR alone cannot sign in to your account.</p>
                <div class="profile-qr-code" data-sign-in-qr data-value="CVRLOGIN:{{ $user->sign_in_identifier }}" role="img" aria-label="Campus Venue Engine account QR code with logo"></div>
                <button class="secondary-button" type="button" data-sign-in-qr-download>Download QR image</button>
                <small>The QR identifies your account. The one-time code is delivered separately to your institutional inbox.</small>
            </section>
        </div>
    </main>
</x-layouts.app>
