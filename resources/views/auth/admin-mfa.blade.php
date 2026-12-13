<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#27323B">
    <title>Account verification · CVR</title>
    @vite(['resources/css/app.css', 'resources/js/app.js', 'resources/js/staff-mfa-qr.js'])
</head>
<body class="auth-body">
    @php
        $mfaPageContent = [
            'setup' => [
                'title' => 'Protect your account.',
                'description' => 'Use an authenticator app to protect your campus account with a second sign-in check.',
                'trust' => 'Authenticator setup remains pending until you confirm a current code.',
            ],
            'recovery-codes' => [
                'title' => 'Save your recovery codes.',
                'description' => 'Each code works once if you cannot access your authenticator. Store them somewhere private.',
                'trust' => 'These one-time backup codes will only be shown here.',
            ],
            'challenge' => [
                'title' => 'Verify your identity.',
                'description' => 'Enter the current six-digit code from your authenticator app, or use one unused recovery code.',
                'trust' => 'Complete this check before access is granted.',
            ],
        ][$phase];
        $accountMfaSetup = $isAccountMfaSetup ?? false;
        $backHref = $accountMfaSetup
            ? route('settings', absolute: false)
            : ($phase === 'recovery-codes' ? route('dashboard', absolute: false) : route('login', absolute: false));
        $backLabel = $accountMfaSetup
            ? 'Back to settings'
            : ($phase === 'recovery-codes' ? 'Back to dashboard' : 'Back to sign in');
    @endphp

    <x-auth.verification-page
        :back-href="$backHref"
        :back-label="$backLabel"
        kicker="ACCOUNT SECURITY"
        :title="$mfaPageContent['title']"
        :description="$mfaPageContent['description']"
        :trust-message="$mfaPageContent['trust']"
        title-id="admin-mfa-title"
    >
        <x-auth.verification-feedback :status="session('status')" :messages="$errors->all()" />

        @if ($phase === 'setup')
            <div class="auth-form-heading">
                <p class="eyebrow">AUTHENTICATOR SETUP</p>
                <h2>Scan with your authenticator app</h2>
                <p>Scan this code with Google Authenticator, Microsoft Authenticator, 1Password, or another compatible app. It contains a private setup secret for this account.</p>
            </div>
            <div class="content-panel auth-mfa-qr-panel">
                <p class="notice-panel" data-mfa-qr-status role="status">Preparing the authenticator QR code…</p>
                <canvas class="auth-mfa-qr" data-mfa-qr-canvas data-provisioning-uri="{{ $provisioningUri }}" data-campus-mark-url="{{ asset('images/campus-venue-engine-logo.svg') }}" width="240" height="240" role="img" aria-label="Private authenticator setup QR code with Campus Venue Engine logo" hidden></canvas>
                <p class="notice-panel" data-mfa-qr-error role="alert" hidden>The QR code could not be generated. Open the manual setup option below.</p>
            </div>
            <details class="content-panel auth-mfa-manual-setup">
                <summary>Can’t scan? Show manual setup key</summary>
                <p>Choose time-based setup with six digits and a 30-second interval.</p>
                <p><span>Secret key</span><br><code>{{ $secret }}</code></p>
            </details>
            <form class="stack-form auth-reset-form" action="{{ $isAccountMfaSetup ? route('settings.mfa.confirm') : route('admin.mfa.setup.confirm') }}" method="post">
                @csrf
                <x-auth.verification-code-field
                    id="admin-mfa-setup-code"
                    label="Authenticator code"
                    help="Enter the current six-digit code from your app."
                    :autofocus="true"
                />
                <button class="primary-button" type="submit">Confirm and continue <span aria-hidden="true">↗</span></button>
            </form>
        @elseif ($phase === 'recovery-codes')
            <div class="auth-form-heading">
                <p class="eyebrow">ONE-TIME BACKUP CODES</p>
                <h2>Keep these private</h2>
                <p>These codes are shown once. Each code can be used for one sign-in or sensitive account change.</p>
            </div>
            <ul class="content-panel" aria-label="Account recovery codes">
                @foreach ($recoveryCodes as $recoveryCode)
                    <li><code>{{ $recoveryCode }}</code></li>
                @endforeach
            </ul>
            <a class="primary-button" href="{{ route('dashboard') }}">Open dashboard <span aria-hidden="true">↗</span></a>
        @else
            <div class="auth-form-heading">
                <p class="eyebrow">MULTI-FACTOR AUTHENTICATION</p>
                <h2>Enter your verification code</h2>
                <p>Complete this check before access is granted.</p>
            </div>
            <form class="stack-form auth-reset-form auth-mfa-challenge-form" action="{{ route('admin.mfa.challenge.verify') }}" method="post" data-mfa-challenge-form>
                @csrf
                <div class="auth-mfa-code-mode" data-mfa-authenticator-mode>
                    <x-auth.verification-code-field
                        id="admin-mfa-code"
                        label="Authenticator code"
                        help="Enter the current six-digit code from your app."
                        :autofocus="true"
                    />
                    <button class="auth-mfa-mode-toggle" type="button" data-mfa-show-recovery>Use a recovery code</button>
                </div>
                <div class="auth-mfa-code-mode" data-mfa-recovery-mode hidden>
                    <x-auth.verification-code-field
                        id="admin-mfa-recovery-code"
                        name="code"
                        label="Recovery code"
                        help="Enter one unused recovery code."
                        :six-digits="false"
                        input-mode="text"
                        maxlength="32"
                        autocapitalize="characters"
                        :disabled="true"
                    />
                    <button class="auth-mfa-mode-toggle" type="button" data-mfa-show-authenticator>Use an authenticator code</button>
                </div>
                <button class="primary-button" type="submit">Verify and sign in <span aria-hidden="true">↗</span></button>
            </form>
        @endif
    </x-auth.verification-page>
</body>
</html>
