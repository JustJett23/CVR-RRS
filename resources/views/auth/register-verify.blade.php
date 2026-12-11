<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#213448">
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/campus-venue-engine-logo.svg') }}">
    <title>Verify your email · CVR</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="auth-body">
    <main class="auth-screen" data-registration-verification-page>
        <div class="auth-topbar">
            <a class="auth-back" href="{{ route('register', absolute: false) }}">← Back to registration</a>
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>
        <section class="auth-layout register-layout" aria-labelledby="verify-registration-title">
            <div class="auth-welcome">
                <p class="landing-kicker"><span></span> EMAIL VERIFICATION</p>
                <h1 id="verify-registration-title">One last<br><em>step.</em></h1>
                <p>Enter the six-digit code sent to your institutional email. The code expires after 10 minutes.</p>
            </div>
            <form class="stack-form content-panel register-form" method="POST" action="{{ route('register.verify.store', absolute: false) }}">
                @csrf
                @if (session('status'))<p class="notice-panel" role="status">{{ session('status') }}</p>@endif
                @if ($errors->any())<p class="notice-panel" role="alert">{{ $errors->first() }}</p>@endif
                <label class="filter-field"><span>Verification code</span><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required></label>
                <button class="primary-button" type="submit">Verify and create account</button>
            </form>
        </section>
    </main>
    <x-loading-indicator />
</body>
</html>
