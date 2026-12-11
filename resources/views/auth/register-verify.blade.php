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
    <main class="auth-screen auth-reset-screen" data-registration-verification-page>
        <div class="auth-topbar">
            <a class="auth-back" href="{{ route('register', absolute: false) }}">← Back to registration</a>
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>
        <section class="auth-layout register-layout auth-reset-layout" aria-labelledby="verify-registration-title">
            <div class="auth-welcome auth-reset-heading">
                <p class="landing-kicker"><span></span> EMAIL VERIFICATION</p>
                <h1 id="verify-registration-title">One last<br><em>step.</em></h1>
                <p>Enter the six-digit code sent to your institutional email. The code expires after 10 minutes.</p>
                <div class="auth-trust"><span><x-icon name="shield" /></span><small>Verification codes expire after 10 minutes and can only be used once.</small></div>
            </div>
            <div class="content-panel auth-reset-panel">
                @if (session('status'))
                    <p class="notice-panel auth-reset-status" role="status"><span class="notice-mark" aria-hidden="true">✓</span>{{ session('status') }}</p>
                @endif

                @if ($errors->any())
                    <div class="notice-panel auth-reset-errors" role="alert">
                        <span class="notice-mark" aria-hidden="true">!</span>
                        <div>@foreach ($errors->all() as $error)<p>{{ $error }}</p>@endforeach</div>
                    </div>
                @endif

                <form method="POST" action="{{ route('register.verify.store', absolute: false) }}" class="stack-form auth-reset-form">
                    @csrf
                    <label class="filter-field otp-field" for="registration-code">
                        <span>Six-digit verification code</span>
                        <span class="otp-entry" data-otp-entry>
                            <input id="registration-code" class="otp-input" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" aria-label="Six-digit verification code" aria-describedby="registration-code-help" required>
                            <span class="otp-cells" aria-hidden="true">
                                @for ($cellIndex = 0; $cellIndex < 6; $cellIndex++)
                                    <span class="otp-cell" data-otp-cell>_</span>
                                @endfor
                            </span>
                        </span>
                        <small id="registration-code-help">Type or paste all six digits.</small>
                    </label>
                    <button class="primary-button" type="submit">Verify and create account <span aria-hidden="true">↗</span></button>
                </form>

                <nav class="auth-reset-links" aria-label="Registration links">
                    <a href="{{ route('register', absolute: false) }}">Back to registration</a>
                    <a href="{{ route('login', absolute: false) }}">Return to quick sign-in</a>
                </nav>
            </div>
        </section>
    </main>
    <x-loading-indicator />
</body>
</html>
