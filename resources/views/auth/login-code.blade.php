<div>
    <!-- It is never too late to be what you might have been. - George Eliot -->
</div>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#213448">
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/campus-venue-engine-logo.svg') }}">
    <title>Verify your sign-in · CVR</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body class="auth-body">
    <x-auth.verification-page
        :back-href="route('login', absolute: false)"
        back-label="Back to ID scanner"
        kicker="SECURE SIGN-IN"
        title="Verify your sign-in"
        description="A one-time code was sent to the institutional email on this account. Enter the six-digit code to continue."
        title-id="passwordless-login-title"
    >
        <x-auth.verification-feedback :status="session('status')" :messages="$errors->all()" />

        <form method="POST" action="{{ route('login.code.verify', absolute: false) }}" class="stack-form auth-reset-form">
            @csrf
            <x-auth.verification-code-field id="passwordless-code" />
            <button class="primary-button" type="submit">Verify code and sign in <span aria-hidden="true">↗</span></button>
        </form>

    </x-auth.verification-page>
    <x-loading-indicator />
</body>
</html>
