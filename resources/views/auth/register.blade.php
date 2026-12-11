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
            <a class="auth-back auth-back-original" href="{{ route('login', absolute: false) }}">← Back to sign in</a>
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>
        <section class="auth-layout register-layout" aria-labelledby="register-title">
            <div class="auth-welcome">
                <p class="landing-kicker"><span></span> NPC STUDENT / ORG LEADER ACCESS</p>
                <h1 id="register-title">Create your<br><em>account.</em></h1>
                <p>After scanning your ID on the sign-in page, review the details here. The campus email is generated from your name and student number, then verified before the account is created.</p>
                <div class="auth-trust"><span><x-icon name="shield" /></span><small>Your password and registration photo are protected with your account data.</small></div>
            </div>

            <form class="stack-form content-panel register-form" method="POST" action="{{ route('register.store', absolute: false) }}" enctype="multipart/form-data" data-student-registration-form data-registration-retry="{{ $errors->any() ? 'true' : 'false' }}">
                @csrf
                <div>
                    <p class="eyebrow">STUDENT REGISTRATION</p>
                    <h2>Confirm your ID details</h2>
                    <p class="form-help">Review the details read from both sides. We will send a verification code to your generated campus email. Student roster matching is temporarily unavailable.</p>
                </div>
                @if ($errors->has('registration'))<p class="notice-panel" role="alert">{{ $errors->first('registration') }}</p>@endif

                <div class="registration-access-note" role="status" data-registration-verification-status>
                    <strong>Student / Org Leader registration</strong>
                    <span>Your campus email is generated from your name and student number.</span>
                </div>

                <label class="filter-field"><span>Student number</span><input name="student_number" value="{{ old('student_number', $studentNumber) }}" required maxlength="32" autocomplete="off"></label>
                <div class="registration-name-fields" aria-label="Name on ID">
                    <label class="filter-field"><span>First name</span><input data-registration-first-name required maxlength="100" autocomplete="given-name"></label>
                    <label class="filter-field"><span>Middle name <small>(optional)</small></span><input data-registration-middle-name maxlength="100" autocomplete="additional-name"></label>
                    <label class="filter-field"><span>Last name</span><input data-registration-last-name required maxlength="100" autocomplete="family-name"></label>
                </div>
                <input type="hidden" name="full_name" data-registration-name value="{{ old('full_name') }}">
                <label class="filter-field"><span>Course</span><input name="course" data-registration-course value="{{ old('course') }}" required maxlength="120" autocomplete="off"></label>
                <label class="filter-field"><span>Institutional email</span><input type="email" name="email" value="{{ old('email') }}" data-registration-email required maxlength="255" autocomplete="email"></label>
                <label class="filter-field"><span>Contact number <small>(optional)</small></span><input name="contact_number" value="{{ old('contact_number') }}" maxlength="40" autocomplete="tel"></label>
                <label class="filter-field"><span>Emergency contact name and number <small>(optional)</small></span><input name="emergency_contact" value="{{ old('emergency_contact') }}" maxlength="255" autocomplete="off"></label>
                <label class="filter-field"><span>Profile picture</span><input type="file" name="profile_photo" data-registration-photo accept="image/jpeg,image/png,image/webp" capture="user" required><small data-registration-photo-status>Automatically filled from the front ID scan. You can choose another image here. Maximum 2 MB.</small></label>
                <div class="register-password-field">
                    <label class="filter-field" for="student-registration-password"><span>Password (15 characters minimum)</span><input id="student-registration-password" type="password" name="password" minlength="15" maxlength="128" autocomplete="new-password" data-password-input required></label>
                    <ul class="password-requirements register-password-requirements" data-password-requirements aria-label="Password requirements">
                        <li data-password-rule="length"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 15 characters</span></li>
                        <li data-password-rule="uppercase"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 uppercase letter</span></li>
                        <li data-password-rule="number"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 number</span></li>
                        <li data-password-rule="special"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 special character</span></li>
                    </ul>
                    <p class="sr-only" data-password-status aria-live="polite"></p>
                </div>
                <label class="filter-field" for="student-registration-password-confirmation"><span>Confirm password</span><input id="student-registration-password-confirmation" type="password" name="password_confirmation" minlength="15" maxlength="128" autocomplete="new-password" data-password-confirmation required></label>
                <p class="password-match" data-password-match role="status" aria-live="polite" hidden></p>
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
