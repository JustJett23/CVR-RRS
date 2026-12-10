<x-layouts.app title="CVR" page-title="Profile" current-page="profile">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="ACCOUNT" title="Your profile" description="Review your campus details, update your picture, and download your sign-in QR." action-label="Settings" :action-href="route('settings')" />
        @if (session('status'))<div class="notice-panel" role="status">{{ session('status') }}</div>@endif
        <div class="profile-page-grid">
            <section class="content-panel profile-card" aria-labelledby="profile-details-title">
                <div class="content-panel-heading"><div><p class="eyebrow">STUDENT ACCOUNT</p><h2 id="profile-details-title">{{ $user->name }}</h2></div><span class="live-indicator"><i></i> {{ ucfirst($user->role) }}</span></div>
                <div class="profile-photo-row">
                    @if ($user->profilePhoto)
                        <img class="profile-page-avatar" src="{{ route('profile.photo', ['v' => hash('sha256', $user->id.'|'.$user->profilePhoto->updated_at?->timestamp)], absolute: false) }}" alt="Profile picture for {{ $user->name }}">
                    @else
                        <div class="profile-page-avatar profile-page-avatar-initials" aria-hidden="true">{{ collect(preg_split('/\s+/', trim($user->name)))->filter()->map(fn ($part) => strtoupper(substr($part, 0, 1)))->take(2)->join('') }}</div>
                    @endif
                    <form class="profile-photo-form" method="POST" action="{{ route('profile.photo.update', absolute: false) }}" enctype="multipart/form-data">
                        @csrf
                        <label class="filter-field"><span>Change profile picture</span><input type="file" name="profile_photo" accept="image/jpeg,image/png,image/webp" capture="user" required><small>Take a new photo or choose an image up to 2 MB.</small></label>
                        @error('profile_photo')<p class="form-error" role="alert">{{ $message }}</p>@enderror
                        <button class="secondary-button" type="submit">Save picture</button>
                    </form>
                </div>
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
                <p class="eyebrow">FASTER SIGN-IN</p>
                <h2 id="profile-qr-title">Your account QR</h2>
                <p>Scan this QR from the sign-in screen to fill your account ID. Your password is still required.</p>
                <div class="profile-qr-code" data-sign-in-qr data-value="CVRLOGIN:{{ $user->sign_in_identifier }}" role="img" aria-label="Downloadable sign-in QR code"></div>
                <button class="secondary-button" type="button" data-sign-in-qr-download>Download QR image</button>
                <small>Keep this QR private. It identifies your account but cannot sign you in without your password.</small>
            </section>
        </div>
    </main>
</x-layouts.app>
