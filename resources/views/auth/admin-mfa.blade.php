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
    <main class="auth-screen">
        <div class="auth-topbar">
            <a class="auth-back" href="{{ route('login') }}">← Sign-in</a>
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>

        <section class="auth-layout" aria-labelledby="admin-mfa-title">
            <div class="auth-primary-column">
                <div class="auth-welcome">
                    <p class="landing-kicker"><span></span> ACCOUNT SECURITY</p>
                    @if ($phase === 'setup')
                        <h1 id="admin-mfa-title">Protect your<br><em>account.</em></h1>
                        <p>Use an authenticator app to protect your campus account with a second sign-in check.</p>
                    @elseif ($phase === 'recovery-codes')
                        <h1 id="admin-mfa-title">Save your<br><em>recovery codes.</em></h1>
                        <p>Each code works once if you cannot access your authenticator. Store them somewhere private.</p>
                    @else
                        <h1 id="admin-mfa-title">Verify your<br><em>identity.</em></h1>
                        <p>Enter the current six-digit code from your authenticator app, or use one unused recovery code.</p>
                    @endif
                </div>
            </div>

            <section class="auth-scanner-section" aria-label="Account multi-factor authentication">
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
                    @if ($errors->any())
                        <p class="notice-panel" role="alert">{{ $errors->first('code') }}</p>
                    @endif
                    <form class="stack-form" action="{{ $isAccountMfaSetup ? route('settings.mfa.confirm') : route('admin.mfa.setup.confirm') }}" method="post">
                        @csrf
                        <label class="filter-field" for="admin-mfa-setup-code"><span>Authenticator code</span><input id="admin-mfa-setup-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required autofocus></label>
                        <button class="primary-button" type="submit">Confirm &amp; continue <span aria-hidden="true">↗</span></button>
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
                    @if ($errors->any())
                        <p class="notice-panel" role="alert">{{ $errors->first('code') }}</p>
                    @endif
                    <form class="stack-form" action="{{ route('admin.mfa.challenge.verify') }}" method="post">
                        @csrf
                        <label class="filter-field" for="admin-mfa-code"><span>Authenticator or recovery code</span><input id="admin-mfa-code" name="code" type="text" inputmode="text" autocomplete="one-time-code" autocapitalize="characters" required autofocus></label>
                        <button class="primary-button" type="submit">Verify &amp; sign in <span aria-hidden="true">↗</span></button>
                    </form>
                @endif
            </section>
        </section>
    </main>
</body>
</html>
