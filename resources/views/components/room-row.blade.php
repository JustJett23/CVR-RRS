@props(['room', 'floor'])

@php
    $displayFloor = (int) $floor + 1;
    $floorSuffix = match ($displayFloor) {
        1 => 'st',
        2 => 'nd',
        3 => 'rd',
        default => 'th',
    };
@endphp

<button class="room-status-row" type="button" data-room-id="{{ $room['id'] }}" aria-label="{{ $room['id'] }}, {{ $room['name'] }}, {{ $displayFloor }}{{ $floorSuffix }} floor, {{ $room['capacity'] }} seats, {{ ucfirst($room['status']) }}">
    <span class="room-number" title="{{ $room['id'] }}">{{ $room['id'] }}</span>
    <span class="room-name-group"><small>{{ $displayFloor }}{{ $floorSuffix }} floor · {{ $room['capacity'] }} seats</small></span>
    <x-status-badge :status="$room['status']" />
</button>
