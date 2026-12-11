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
    @php
        $recoveryPageContent = [
            'email' => [
                'kicker' => 'ACCOUNT RECOVERY',
                'title' => 'Forgot your password?',
                'description' => 'Enter your campus email. We send a one-time code when it matches an active account. The confirmation looks the same for every address to protect account privacy.',
                'trust' => 'Verification codes expire after 10 minutes and can only be used once.',
            ],
            'code' => [
                'kicker' => 'VERIFY YOUR IDENTITY',
                'title' => 'Continue account recovery',
                'description' => 'If an active account matches '.$maskedResetEmail.', its inbox may receive a six-digit code. The code expires after 10 minutes.',
                'trust' => 'Verification codes expire after 10 minutes and can only be used once.',
            ],
            'signed-in' => [
                'kicker' => 'ACCOUNT ALREADY SIGNED IN',
                'title' => 'This browser is signed in.',
                'description' => 'To change this account’s password, use Settings. To recover another account, sign out first so recovery stays separate from this session.',
                'trust' => 'Recovery codes will only be sent after you sign out.',
            ],
            'password' => [
                'kicker' => 'IDENTITY CONFIRMED',
                'title' => 'Create a new password',
                'description' => 'Set a new password for '.$maskedResetEmail.'.',
                'trust' => 'Verification codes expire after 10 minutes and can only be used once.',
            ],
        ][$stage];
        $backHref = route($stage === 'signed-in' ? 'dashboard' : 'login', absolute: false);
        $backLabel = $stage === 'signed-in' ? 'Back to your account' : 'Back to quick sign-in';
    @endphp

    <x-auth.verification-page
        :back-href="$backHref"
        :back-label="$backLabel"
        :kicker="$recoveryPageContent['kicker']"
        :title="$recoveryPageContent['title']"
        :description="$recoveryPageContent['description']"
        :trust-message="$recoveryPageContent['trust']"
        title-id="password-reset-title"
    >
        <x-auth.verification-feedback :status="session('status')" :messages="$errors->all()" />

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
                <x-auth.verification-code-field id="reset-code" help="Type or paste all six digits." />
                <button class="primary-button" type="submit">Verify code <span aria-hidden="true">↗</span></button>
            </form>
            <nav class="auth-reset-links" aria-label="Recovery links">
                <a href="{{ route('password.request', ['change-email' => 1], absolute: false) }}">Use a different institutional email</a>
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
            </nav>
        @endif
    </x-auth.verification-page>
</body>
</html>
