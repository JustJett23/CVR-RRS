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
                    <p class="landing-kicker"><span></span> NPC STUDENTS &amp; STAFF</p>
                    <h1 id="login-title">Welcome<br><em>back.</em></h1>
                    <p>For Navotas Polytechnic College students and staff.</p>
                    <div class="auth-trust"><span><x-icon name="shield" /></span><small>Student accounts are created after confirming the generated campus email.</small></div>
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
                        <p class="auth-footnote">New student? <a href="#student-id-access">Scan your campus ID to create an account</a>.</p>
                    </div>
                </aside>
            </div>

            <section class="auth-scanner-section" aria-label="ID scanning options">
                <div class="auth-audience-switcher" role="group" aria-label="Choose account type">
                    <button class="auth-audience-option" type="button" data-auth-audience="student" aria-controls="student-id-access" aria-pressed="true">Student / Org Leader</button>
                    <button class="auth-audience-option" type="button" data-auth-audience="staff" aria-controls="staff-id-access" aria-pressed="false">Professor / Admin</button>
                </div>

                <div id="student-id-access" data-auth-audience-panel="student">
                    <div class="auth-form-heading">
                        <p class="eyebrow">CAMPUS ACCESS</p>
                        <h2 id="student-id-title">Scan your Organizational ID</h2>
                        <p>Students must scan both sides. The front reads your name, course, student number, campus email, and photo; the back reads your contact details. Review them on the next page.</p>
                    </div>
                    <p class="scanner-validation-message" data-id-verification-message role="alert" aria-live="assertive" hidden></p>
                    <div class="org-scanner" data-student-id-scanner>
                        <form id="student-id-form" method="GET" action="{{ route('register', absolute: false) }}" class="stack-form">
                            <div class="student-id-registration-flow">
                                <div class="student-id-scan-progress" role="list" aria-label="Required ID scan steps">
                                    <div class="student-id-scan-step is-current" data-student-id-step="front" role="listitem" aria-current="step">
                                        <span class="student-id-scan-step-index" data-student-id-step-index>1</span>
                                        <span class="student-id-scan-step-copy"><strong>Front side</strong><small data-student-id-step-state>Required</small></span>
                                    </div>
                                    <div class="student-id-scan-step" data-student-id-step="back" role="listitem">
                                        <span class="student-id-scan-step-index" data-student-id-step-index>2</span>
                                        <span class="student-id-scan-step-copy"><strong>Back side</strong><small data-student-id-step-state>Required</small></span>
                                    </div>
                                </div>
                                <p class="student-id-scan-requirement" id="student-id-scan-requirement">Both sides are required. Continue unlocks after the front number is read and the back is scanned.</p>
                                <div class="scanner-frame student-id-scanner-frame" data-student-id-frame>
                                    <video data-student-id-video playsinline muted aria-label="Front of Organizational ID camera preview"></video>
                                    <div class="scanner-placeholder">
                                        <span class="scanner-corner"></span>
                                        <div class="student-id-guide-copy">
                                            <x-icon name="scan" />
                                            <strong data-student-id-guide-title>Front of Organizational ID</strong>
                                            <small data-student-id-guide-hint>Keep your name, course, and student number readable</small>
                                        </div>
                                    </div>
                                    <div class="scanner-line" aria-hidden="true"></div>
                                </div>
                                <p class="scanner-status" data-student-id-status role="status">Start the camera to scan the front of your Organizational ID.</p>
                                <button class="secondary-button scanner-action" type="button" data-student-id-start>Start camera</button>
                                <button class="secondary-button scanner-action" type="button" data-student-id-capture disabled>Capture &amp; read front ID</button>
                                <label class="secondary-button scanner-upload-action"><span data-student-id-upload-label>Choose front ID photo</span><input data-student-id-upload type="file" accept="image/*" capture="environment"></label>
                                <div class="student-id-readout" data-student-id-number-readout aria-live="polite">
                                    <span>Detected student number</span>
                                    <output data-student-id-number-display>Not scanned</output>
                                </div>
                                <input type="hidden" name="student_number" data-student-id-number>
                                <button class="primary-button scanner-continue" type="button" data-student-id-continue aria-describedby="student-id-scan-requirement" disabled>Continue securely <span aria-hidden="true">↗</span></button>
                                <p class="student-id-scan-note">Faculty and admins can use Quick sign-in. Their ID scanner will be added when a staff ID template is available. Scan images stay on this device.</p>
                            </div>
                        </form>
                        <form class="scanner-mechanism" method="POST" action="{{ route('login.code.send', absolute: false) }}" data-scanner-passwordless-send hidden>
                            @csrf
                            <input type="hidden" name="identifier" data-scanner-passwordless-identifier>
                        </form>
                        <form class="scanner-mechanism" method="POST" action="{{ route('login.scan.resolve', absolute: false) }}" data-scanner-account-resolve hidden>
                            @csrf
                            <input type="hidden" name="student_number" data-scanned-student-number>
                            <input type="hidden" name="full_name" data-scanned-student-name>
                        </form>
                        <section class="scanner-account-login" data-scanner-account-login @if (! $passwordlessLoginReady && ! $errors->has('passwordless_code')) hidden @endif aria-label="Verify existing account sign-in">
                            <p class="scanner-account-login-status" data-scanner-account-login-status role="status" aria-live="polite">
                                @if ($passwordlessLoginReady)
                                    A one-time sign-in code is ready in the institutional inbox. Enter it below to continue.
                                @endif
                            </p>
                            @error('passwordless_code')<p class="form-error" role="alert">{{ $message }}</p>@enderror
                            <form class="stack-form" method="POST" action="{{ route('login.code.verify', absolute: false) }}">
                                @csrf
                                <label class="filter-field"><span>Six-digit sign-in code</span><input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
                                <button class="primary-button" type="submit">Verify code and sign in</button>
                            </form>
                        </section>
                    </div>
                </div>

                <div id="staff-id-access" class="auth-staff-id-placeholder" data-auth-audience-panel="staff" hidden>
                    <span class="staff-id-template-outline" aria-hidden="true"></span>
                    <p class="eyebrow">FACULTY / ADMIN ACCESS</p>
                    <h2>Faculty and admin access</h2>
                    <p>There is no staff ID scanner until a faculty or admin ID sample is available. For now, sign in with your institutional email and password under Quick sign-in.</p>
                </div>
            </section>
        </section>
    </main>
    <x-loading-indicator />
</body>
</html>
