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
    <main class="auth-screen auth-reset-screen">
        <div class="auth-topbar">
            <a class="auth-back" href="{{ route('login', absolute: false) }}">← Back to quick sign-in</a>
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>

        <section class="auth-reset-panel" aria-labelledby="password-reset-title">
            @if ($stage === 'email')
                <div class="auth-reset-heading">
                    <p class="eyebrow">Account recovery</p>
                    <h1 id="password-reset-title">Forgot your password?</h1>
                    <p>Enter the institutional email connected to your campus account. We only send a one-time code when the address matches an active account. For privacy, the confirmation is the same either way; unmatched addresses do not send an email.</p>
                </div>
            @elseif ($stage === 'code')
                <div class="auth-reset-heading">
                    <p class="eyebrow">Verify your identity</p>
                    <h1 id="password-reset-title">Continue account recovery</h1>
                    <p>This verification screen appears for every email address to protect account privacy. If an active account matches <strong>{{ $maskedResetEmail }}</strong>, its inbox may receive a six-digit code that expires after 10 minutes. If there is no active match, no email was sent.</p>
                </div>
            @else
                <div class="auth-reset-heading">
                    <p class="eyebrow">Identity confirmed</p>
                    <h1 id="password-reset-title">Create a new password</h1>
                    <p>Set a new password for <strong>{{ $maskedResetEmail }}</strong>.</p>
                </div>
            @endif

            @if (session('status'))
                <p class="auth-reset-status" role="status">{{ session('status') }}</p>
            @endif

            @if ($errors->any())
                <div class="auth-reset-errors" role="alert">
                    @foreach ($errors->all() as $error)
                        <p>{{ $error }}</p>
                    @endforeach
                </div>
            @endif

            @if ($stage === 'email')
                <form method="POST" action="{{ route('password.email', absolute: false) }}" class="stack-form auth-reset-form">
                    @csrf
                    <label class="filter-field" for="reset-email">
                        <span>Which account are you recovering?</span>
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
                        <small id="reset-code-help">You can type or paste all six digits at once.</small>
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
                    </ul>
                    <p>Use a long, unique passphrase. Common or breached passwords are rejected; no uppercase, number, or symbol mix is required.</p>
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
        </section>
    </main>
</body>
</html>
