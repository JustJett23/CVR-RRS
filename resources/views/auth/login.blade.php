<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#213448">
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/campus-venue-engine-logo.svg') }}">
    <title>CVR · Sign in</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="auth-body">
    <main class="auth-screen">
        <div class="auth-topbar">
            <a class="auth-back auth-back-original" href="{{ route('landing') }}">← Back to CVR</a>
            <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
        </div>
        @if (session('status'))
            <p class="auth-status-banner" role="status">{{ session('status') }}</p>
        @endif
        <section class="auth-layout" aria-labelledby="login-title">
            <div class="auth-primary-column">
                <div class="auth-welcome">
                    <p class="landing-kicker"><span></span> NPC STUDENT &amp; ORGANIZATION ACCESS</p>
                    <h1 id="login-title">Welcome<br><em>back.</em></h1>
                    <p>For active Navotas Polytechnic College students and members of recognized campus organizations.</p>
                    <div class="auth-trust"><span><x-icon name="shield" /></span><small>Student IDs are checked against the campus roster before account access.</small></div>
                </div>

                <aside class="auth-quick-signin" aria-labelledby="email-login-title">
                    <div class="auth-form-heading">
                        <p class="eyebrow">EXISTING ACCOUNTS</p>
                        <h2 id="email-login-title">Quick sign-in</h2>
                        <p>Already have an account? Enter your institutional email or account QR ID and password.</p>
                    </div>
                    <button class="secondary-button auth-email-toggle" type="button" data-email-login-toggle aria-expanded="false" aria-controls="email-login-panel">
                        <span>Show email sign-in</span><span aria-hidden="true">＋</span>
                    </button>
                    <div id="email-login-panel" class="auth-credentials-panel" hidden>
                        <p class="notice-panel" data-login-message role="alert" aria-live="assertive" hidden></p>
                        <form id="login-form" method="POST" action="{{ route('login.store', absolute: false) }}" data-dashboard-url="{{ route('dashboard', absolute: false) }}" class="stack-form">
                            @csrf
                            <label class="filter-field"><span>Institutional email or account QR</span><input type="text" name="email" value="{{ old('email') }}" autocomplete="username" required maxlength="255"></label>
                            <label class="filter-field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required maxlength="1024"></label>
                            <label class="check-field"><input type="checkbox" name="remember" value="1"><span>Remember me</span></label>
                            <button class="primary-button" type="submit">Sign in <span aria-hidden="true">↗</span></button>
                        </form>
                        <a class="auth-forgot-password" href="{{ route('password.request', ['change-email' => 1], absolute: false) }}">Forgot password?</a>
                        <p class="auth-footnote">New student? <a href="{{ route('register', absolute: false) }}">Create an account with your campus record</a>.</p>
                    </div>
                </aside>
            </div>

            <section class="auth-scanner-section" aria-labelledby="student-id-title">
                <div class="auth-form-heading">
                    <p class="eyebrow">CAMPUS ACCESS</p>
                    <h2 id="student-id-title">Scan a sign-in QR or student ID</h2>
                    <p>Scan your downloadable account QR to fill your account ID, or scan your student ID to start registration. Your password is always required.</p>
                </div>
                <p class="scanner-validation-message" data-id-verification-message role="alert" aria-live="assertive" hidden></p>
                <form id="student-id-form" method="GET" action="{{ route('register', absolute: false) }}" class="stack-form">
                    <div class="org-scanner" data-student-id-scanner>
                        <div class="scanner-frame" data-student-id-frame>
                            <video data-student-id-video playsinline muted aria-label="Account QR or campus ID camera preview"></video>
                            <div class="scanner-placeholder">
                                <span class="scanner-corner"></span>
                                <x-icon name="scan" />
                                <strong>QR or front of ID</strong>
                                <small>Scan an account QR or show the student number</small>
                            </div>
                            <div class="scanner-line" aria-hidden="true"></div>
                        </div>
                        <p class="scanner-status" data-student-id-status role="status">Start the camera to scan a QR or campus ID.</p>
                        <button class="secondary-button scanner-action" type="button" data-student-id-start>Start camera</button>
                        <button class="secondary-button scanner-action" type="button" data-student-id-capture disabled>Capture &amp; read ID</button>
                        <label class="secondary-button scanner-upload-action"><span>Choose QR or ID photo</span><input data-student-id-upload type="file" accept="image/*" capture="environment"></label>
                        <div class="student-id-readout" aria-live="polite">
                            <span>Detected account or student ID</span>
                            <output data-student-id-number-display>Not scanned</output>
                        </div>
                        <input type="hidden" name="student_number" data-student-id-number>
                        <button class="primary-button scanner-continue" type="submit" disabled>Continue to registration <span aria-hidden="true">↗</span></button>
                        <p class="student-id-scan-note">The image stays on this device. A student ID only prefills registration; a profile QR only prefills sign-in.</p>
                    </div>
                </form>
            </section>
        </section>
    </main>
    <x-loading-indicator />
</body>
</html>
