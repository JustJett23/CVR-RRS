<div>
    <!-- Let all your things have their places; let each part of your business have its time. - Benjamin Franklin -->
</div>
@props([
    'backHref',
    'backLabel' => 'Back to sign in',
    'kicker' => 'VERIFY YOUR IDENTITY',
    'title',
    'description',
    'trustMessage' => 'Verification codes expire after 10 minutes and can only be used once.',
    'titleId' => 'verification-title',
])

<main {{ $attributes->merge(['class' => 'auth-screen auth-reset-screen']) }}>
    <div class="auth-topbar">
        <x-auth.back-link :href="$backHref" :label="$backLabel" />
        <div class="landing-brand"><img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="27" height="27"><span>Campus Venue Engine</span></div>
    </div>

    <section class="auth-layout register-layout auth-reset-layout" aria-labelledby="{{ $titleId }}">
        <div class="auth-welcome auth-reset-heading">
            <p class="landing-kicker"><span></span> {{ $kicker }}</p>
            <h1 id="{{ $titleId }}">@isset($heading){{ $heading }}@else{{ $title }}@endisset</h1>
            <p>{{ $description }}</p>
            @if ($trustMessage)
                <div class="auth-trust"><span><x-icon name="shield" /></span><small>{{ $trustMessage }}</small></div>
            @endif
        </div>

        <div class="content-panel auth-reset-panel">
            {{ $slot }}
        </div>
    </section>
</main>
