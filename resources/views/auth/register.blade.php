<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#213448">
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/campus-venue-engine-logo.svg') }}">
    <title>Create a student account · CVR</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="auth-body">
    <main class="auth-screen">
        <div class="auth-topbar">
            <a class="auth-back" href="{{ route('login', absolute: false) }}">← Back to sign in</a>
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>
        <section class="auth-layout register-layout" aria-labelledby="register-title">
            <div class="auth-welcome">
                <p class="landing-kicker"><span></span> NPC STUDENT ACCESS</p>
                <h1 id="register-title">Create your<br><em>account.</em></h1>
                <p>Your identity and course details are matched to the active campus roster. A code is sent to the campus email on that record.</p>
                <div class="auth-trust"><span><x-icon name="shield" /></span><small>Your password and registration photo are protected with your account data.</small></div>
            </div>

            <form class="stack-form content-panel register-form" method="POST" action="{{ route('register.store', absolute: false) }}" enctype="multipart/form-data">
                @csrf
                <div>
                    <p class="eyebrow">STUDENT REGISTRATION</p>
                    <h2>Verify your campus record</h2>
                    <p class="form-help">Name, course, and organization are filled from the roster after email verification. Contact details are optional.</p>
                </div>
                @if ($errors->has('registration'))<p class="notice-panel" role="alert">{{ $errors->first('registration') }}</p>@endif
                <label class="filter-field"><span>Student number</span><input name="student_number" value="{{ $studentNumber }}" required maxlength="32" autocomplete="off"></label>
                <label class="filter-field"><span>Institutional email</span><input type="email" name="email" value="{{ old('email') }}" required maxlength="255" autocomplete="email"></label>
                <label class="filter-field"><span>Contact number <small>(optional)</small></span><input name="contact_number" value="{{ old('contact_number') }}" maxlength="40" autocomplete="tel"></label>
                <label class="filter-field"><span>Emergency contact <small>(optional)</small></span><input name="emergency_contact" value="{{ old('emergency_contact') }}" maxlength="255"></label>
                <label class="filter-field"><span>Profile picture</span><input type="file" name="profile_photo" accept="image/jpeg,image/png,image/webp" capture="user" required><small>Take a photo now or choose a clear image. Maximum 2 MB.</small></label>
                <label class="filter-field"><span>Password (15 characters minimum)</span><input type="password" name="password" minlength="15" maxlength="128" autocomplete="new-password" required></label>
                <label class="filter-field"><span>Confirm password</span><input type="password" name="password_confirmation" minlength="15" maxlength="128" autocomplete="new-password" required></label>
                @if ($errors->any())
                    <ul class="form-errors" role="alert">
                        @foreach ($errors->all() as $error)<li>{{ $error }}</li>@endforeach
                    </ul>
                @endif
                <button class="primary-button" type="submit">Send verification code</button>
            </form>
        </section>
    </main>
    <x-loading-indicator />
</body>
</html>
