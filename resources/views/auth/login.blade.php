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
            <a class="auth-back" href="{{ route('landing') }}">← Back to CVR</a>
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
                        <p>Already have an account? Sign in with your institutional email and password.</p>
                    </div>
                    <button class="secondary-button auth-email-toggle" type="button" data-email-login-toggle aria-expanded="false" aria-controls="email-login-panel">
                        <span>Show email sign-in</span><span aria-hidden="true">＋</span>
                    </button>
                    <div id="email-login-panel" class="auth-credentials-panel" hidden>
                        <p class="notice-panel" data-login-message role="alert" aria-live="assertive" hidden></p>
                        <form id="login-form" method="POST" action="{{ route('login.store', absolute: false) }}" data-dashboard-url="{{ route('dashboard', absolute: false) }}" class="stack-form">
                            @csrf
                            <label class="filter-field"><span>Institutional email</span><input type="email" name="email" value="{{ old('email') }}" autocomplete="username" required maxlength="255"></label>
                            <label class="filter-field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required maxlength="1024"></label>
                            <label class="check-field"><input type="checkbox" name="remember" value="1"><span>Remember me</span></label>
                            <button class="primary-button" type="submit">Sign in <span aria-hidden="true">↗</span></button>
                        </form>
                        <a class="auth-forgot-password" href="{{ route('password.request', ['change-email' => 1], absolute: false) }}">Forgot password?</a>
                        <p class="auth-footnote">Need an account? Contact campus support while ID and face verification are being connected.</p>
                    </div>
                </aside>
            </div>

            <section class="auth-scanner-section" aria-labelledby="student-id-title">
                <div class="auth-form-heading">
                    <p class="eyebrow">STUDENT ACCESS</p>
                    <h2 id="student-id-title">Scan the front of your campus ID</h2>
                    <p>We only need the student number printed on the front. QR and barcode scans are fastest; printed numbers use on-device OCR.</p>
                </div>
                <p class="scanner-validation-message" data-id-verification-message role="alert" aria-live="assertive" hidden></p>
                <form id="student-id-form" method="POST" action="{{ route('login.verify-id', absolute: false) }}" class="stack-form">
                    @csrf
                    <div class="org-scanner" data-student-id-scanner>
                        <div class="scanner-frame" data-student-id-frame>
                            <video data-student-id-video playsinline muted aria-label="Front of student ID camera preview"></video>
                            <div class="scanner-placeholder">
                                <span class="scanner-corner"></span>
                                <x-icon name="scan" />
                                <strong>Front of ID</strong>
                                <small>Show the student number</small>
                            </div>
                            <div class="scanner-line" aria-hidden="true"></div>
                        </div>
                        <p class="scanner-status" data-student-id-status role="status">Start the camera, or choose a clear photo of the front.</p>
                        <button class="secondary-button scanner-action" type="button" data-student-id-start>Start camera</button>
                        <button class="secondary-button scanner-action" type="button" data-student-id-capture disabled>Capture &amp; read ID</button>
                        <label class="secondary-button scanner-upload-action"><span>Choose front photo</span><input data-student-id-upload type="file" accept="image/*" capture="environment"></label>
                        <div class="student-id-readout" aria-live="polite">
                            <span>Detected student ID</span>
                            <output data-student-id-number-display>Not scanned</output>
                        </div>
                        <input type="hidden" name="student_number" data-student-id-number>
                        <button class="primary-button scanner-continue" type="submit" disabled>Check student ID <span aria-hidden="true">↗</span></button>
                        <p class="student-id-scan-note">The image stays on this device. Scanning alone will not sign you in or create an account.</p>
                    </div>
                </form>
            </section>
        </section>
    </main>
    <x-loading-indicator />
</body>
</html>
