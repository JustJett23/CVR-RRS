<div>
    <!-- Nothing in life is to be feared, it is only to be understood. Now is the time to understand more, so that we may fear less. - Maria Skłodowska-Curie -->
</div>
@props([
    'id',
    'name' => 'code',
    'label' => 'Six-digit verification code',
    'help' => 'Type or paste all six digits.',
    'sixDigits' => true,
    'inputMode' => 'numeric',
    'autocomplete' => 'one-time-code',
    'maxlength' => 6,
    'pattern' => '[0-9]{6}',
    'autocapitalize' => null,
    'autofocus' => false,
    'disabled' => false,
])

<label class="filter-field {{ $sixDigits ? 'otp-field' : '' }}" for="{{ $id }}">
    <span>{{ $label }}</span>
    @if ($sixDigits)
        <span class="otp-entry" data-otp-entry>
            <input id="{{ $id }}" class="otp-input" type="text" name="{{ $name }}" inputmode="{{ $inputMode }}" autocomplete="{{ $autocomplete }}" pattern="{{ $pattern }}" minlength="6" maxlength="{{ $maxlength }}" aria-label="{{ $label }}" @if ($help) aria-describedby="{{ $id }}-help" @endif @if ($autofocus) autofocus @endif @if ($disabled) disabled @endif required>
            <span class="otp-cells" aria-hidden="true">
                @for ($cellIndex = 0; $cellIndex < 6; $cellIndex++)
                    <span class="otp-cell" data-otp-cell>_</span>
                @endfor
            </span>
        </span>
    @else
        <input id="{{ $id }}" type="text" name="{{ $name }}" inputmode="{{ $inputMode }}" autocomplete="{{ $autocomplete }}" maxlength="{{ $maxlength }}" @if ($help) aria-describedby="{{ $id }}-help" @endif @if ($autocapitalize) autocapitalize="{{ $autocapitalize }}" @endif @if ($autofocus) autofocus @endif @if ($disabled) disabled @endif required>
    @endif
    @if ($help)
        <small id="{{ $id }}-help">{{ $help }}</small>
    @endif
</label>
