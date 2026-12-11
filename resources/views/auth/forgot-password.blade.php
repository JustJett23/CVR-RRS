<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#213448">
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/campus-venue-engine-logo.svg') }}">
    <title>CVR · Reset password</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="auth-body">
    <main class="auth-screen">
        <div class="auth-topbar">
            @if ($stage === 'signed-in')
                <a class="auth-back" href="{{ route('dashboard', absolute: false) }}">← Back to your account</a>
            @else
                <a class="auth-back" href="{{ route('login', absolute: false) }}">← Back to quick sign-in</a>
            @endif
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>

        <section class="auth-layout register-layout auth-reset-layout" aria-labelledby="password-reset-title">
            <div class="auth-welcome auth-reset-heading">
                @if ($stage === 'email')
                    <p class="landing-kicker"><span></span> ACCOUNT RECOVERY</p>
                    <h1 id="password-reset-title">Forgot your password?</h1>
                    <p>Enter your campus email. We send a one-time code when it matches an active account. The confirmation looks the same for every address to protect account privacy.</p>
                @elseif ($stage === 'code')
                    <p class="landing-kicker"><span></span> VERIFY YOUR IDENTITY</p>
                    <h1 id="password-reset-title">Continue account recovery</h1>
                    <p>If an active account matches <strong>{{ $maskedResetEmail }}</strong>, its inbox may receive a six-digit code. The code expires after 10 minutes.</p>
                @elseif ($stage === 'signed-in')
                    <p class="landing-kicker"><span></span> ACCOUNT ALREADY SIGNED IN</p>
                    <h1 id="password-reset-title">This browser is signed in.</h1>
                    <p>To change this account’s password, use Settings. To recover another account, sign out first so recovery stays separate from this session.</p>
                @else
                    <p class="landing-kicker"><span></span> IDENTITY CONFIRMED</p>
                    <h1 id="password-reset-title">Create a new password</h1>
                    <p>Set a new password for <strong>{{ $maskedResetEmail }}</strong>.</p>
                @endif
                <div class="auth-trust"><span><x-icon name="shield" /></span><small>@if ($stage === 'signed-in') Recovery codes will only be sent after you sign out. @else Verification codes expire after 10 minutes and can only be used once. @endif</small></div>
            </div>

            <div class="content-panel auth-reset-panel">
                @if (session('status'))
                    <p class="notice-panel auth-reset-status" role="status">{{ session('status') }}</p>
                @endif

                @if ($errors->any())
                    <div class="notice-panel auth-reset-errors" role="alert">
                        <span class="notice-mark" aria-hidden="true">!</span>
                        <div>@foreach ($errors->all() as $error)<p>{{ $error }}</p>@endforeach</div>
                    </div>
                @endif

                @if ($stage === 'signed-in')
                    <p class="notice-panel auth-reset-status" role="status">You are signed in. No password recovery has been started.</p>
                    <nav class="auth-reset-links" aria-label="Account settings">
                        <a href="{{ route('settings', absolute: false) }}">Open Settings to change this account’s password</a>
                    </nav>
                    <form method="POST" action="{{ route('password.recovery.sign-out', absolute: false) }}" class="stack-form auth-reset-form">
                        @csrf
                        <button class="primary-button" type="submit">Sign out and continue recovery <span aria-hidden="true">↗</span></button>
                    </form>
                @elseif ($stage === 'email')
                    <form method="POST" action="{{ route('password.email', absolute: false) }}" class="stack-form auth-reset-form">
                        @csrf
                        <label class="filter-field" for="reset-email">
                            <span>Institutional email</span>
                            <input id="reset-email" type="email" name="email" value="{{ old('email', $resetEmail) }}" autocomplete="email" maxlength="255" required>
                        </label>
                        <button class="primary-button" type="submit">Send verification code <span aria-hidden="true">↗</span></button>
                    </form>
                @elseif ($stage === 'code')
                    <form method="POST" action="{{ route('password.code.verify', absolute: false) }}" class="stack-form auth-reset-form">
                        @csrf
                        <label class="filter-field otp-field" for="reset-code">
                            <span>Six-digit verification code</span>
                            <span class="otp-entry" data-otp-entry>
                                <input id="reset-code" class="otp-input" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" aria-label="Six-digit verification code" aria-describedby="reset-code-help" required>
                                <span class="otp-cells" aria-hidden="true">
                                    @for ($cellIndex = 0; $cellIndex < 6; $cellIndex++)
                                        <span class="otp-cell" data-otp-cell>_</span>
                                    @endfor
                                </span>
                            </span>
                            <small id="reset-code-help">Type or paste all six digits.</small>
                        </label>
                        <button class="primary-button" type="submit">Verify code <span aria-hidden="true">↗</span></button>
                    </form>
                    <nav class="auth-reset-links" aria-label="Recovery links">
                        <a href="{{ route('password.request', ['change-email' => 1], absolute: false) }}">Use a different institutional email</a>
                        <a href="{{ route('login', absolute: false) }}">Return to quick sign-in</a>
                    </nav>
                @else
                    <form method="POST" action="{{ route('password.update', absolute: false) }}" class="stack-form auth-reset-form">
                        @csrf
                        <label class="filter-field" for="reset-password">
                            <span>New password</span>
                            <input id="reset-password" type="password" name="password" autocomplete="new-password" minlength="15" maxlength="128" data-password-input required>
                        </label>
                        <ul class="password-requirements" data-password-requirements aria-label="Password requirements">
                            <li data-password-rule="length"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 15 characters</span></li>
                            <li data-password-rule="uppercase"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 uppercase letter</span></li>
                            <li data-password-rule="number"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 number</span></li>
                            <li data-password-rule="special"><span class="password-rule-icon" aria-hidden="true">×</span><span>At least 1 special character</span></li>
                        </ul>
                        <p class="sr-only" data-password-status aria-live="polite"></p>
                        <label class="filter-field" for="reset-password-confirmation">
                            <span>Confirm new password</span>
                            <input id="reset-password-confirmation" type="password" name="password_confirmation" autocomplete="new-password" minlength="15" maxlength="128" data-password-confirmation required>
                        </label>
                        <p class="password-match" data-password-match role="status" aria-live="polite" hidden></p>
                        <button class="primary-button" type="submit">Reset password <span aria-hidden="true">↗</span></button>
                    </form>
                    <nav class="auth-reset-links" aria-label="Recovery links">
                        <a href="{{ route('password.request', ['change-email' => 1], absolute: false) }}">Use a different institutional email</a>
                        <a href="{{ route('login', absolute: false) }}">Return to quick sign-in</a>
                    </nav>
                @endif

                @if ($stage === 'email')
                    <nav class="auth-reset-links" aria-label="Sign-in link">
                        <a href="{{ route('login', absolute: false) }}">Return to quick sign-in</a>
                    </nav>
                @endif
            </div>
        </section>
    </main>
</body>
</html>
