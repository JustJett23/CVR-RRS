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
    <x-auth.verification-page
        data-registration-verification-page
        :back-href="route('register', absolute: false)"
        back-label="Back to registration"
        kicker="EMAIL VERIFICATION"
        title="One last step."
        description="Enter the six-digit code sent to your institutional email. The code expires after 10 minutes."
        title-id="verify-registration-title"
    >
        <x-slot:heading>One last<br><em>step.</em></x-slot:heading>

        <x-auth.verification-feedback :status="session('status')" :messages="$errors->all()" />

        <form method="POST" action="{{ route('register.verify.store', absolute: false) }}" class="stack-form auth-reset-form">
            @csrf
            <x-auth.verification-code-field id="registration-code" />
            <button class="primary-button" type="submit">Verify and create account <span aria-hidden="true">↗</span></button>
        </form>

        <nav class="auth-reset-links" aria-label="Registration links">
            <a href="{{ route('login', absolute: false) }}">Return to quick sign-in</a>
        </nav>
    </x-auth.verification-page>
    <x-loading-indicator />
</body>
</html>
