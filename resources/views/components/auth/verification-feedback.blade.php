<div>
    <!-- When there is no desire, all things are at peace. - Laozi -->
</div>
@props(['status' => null, 'messages' => []])

@if (filled($status))
    <p class="notice-panel auth-reset-status" role="status"><span class="notice-mark" aria-hidden="true">✓</span>{{ $status }}</p>
@endif

@if (count($messages) > 0)
    <div class="notice-panel auth-reset-errors" role="alert">
        <span class="notice-mark" aria-hidden="true">!</span>
        <div>@foreach ($messages as $message)<p>{{ $message }}</p>@endforeach</div>
    </div>
@endif
