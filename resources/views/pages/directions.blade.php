<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#27323B">
    <meta name="robots" content="noindex, nofollow">
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/campus-venue-engine-logo.svg') }}">
    <title>Directions to {{ $room['code'] }} · CVR</title>
    @vite(['resources/css/app.css', 'resources/js/wayfinding.js'])
</head>
<body class="wayfinding-page">
    <a class="skip-link" href="#wayfinding-main">Skip to directions</a>
    <header class="wayfinding-topbar" aria-label="Directions navigation">
        <a class="wayfinding-back" href="{{ route('home') }}" aria-label="Back to CVR system"><span aria-hidden="true">←</span> Back to CVR</a>
        <a class="wayfinding-brand" href="{{ route('home') }}" aria-label="Campus Venue Engine home">
            <img src="{{ asset('images/campus-venue-engine-logo.svg') }}" alt="" width="34" height="34">
            <span>Campus Venue Engine <small>NPC VISITOR DIRECTIONS</small></span>
        </a>
    </header>

    <main class="wayfinding-main" id="wayfinding-main">
        <section class="wayfinding-map-card" aria-labelledby="wayfinding-map-title">
            <div class="wayfinding-map-heading">
                <div>
                    <p class="eyebrow">{{ $room['building'] }}</p>
                    <h1 id="wayfinding-map-title">Find your room</h1>
                </div>
                <div class="wayfinding-map-controls">
                    <div class="floor-plan-switcher wayfinding-floor-switcher" role="group" aria-label="Choose floor">
                        @foreach (['2F', '3F', '4F', 'RD'] as $floorLabel)
                            <button type="button" data-wayfinding-floor="{{ $floorLabel }}" aria-pressed="{{ $room['floorPlan'] === $floorLabel ? 'true' : 'false' }}">{{ $floorLabel }}</button>
                        @endforeach
                    </div>
                    <div class="wayfinding-view-toggle" role="group" aria-label="Floor plan view">
                        <button type="button" data-wayfinding-view="3d" aria-pressed="true">3D</button>
                        <button type="button" data-wayfinding-view="2d" aria-pressed="false">2D</button>
                    </div>
                </div>
            </div>
            <div class="wayfinding-map-stage" id="wayfinding-stage">
                <div id="wayfinding-map"
                    data-floor-2f-url="{{ asset('assets/2F.json') }}?v=20261213-user-floor-plans"
                    data-floor-3f-url="{{ asset('assets/3F.json') }}?v=20261213-user-floor-plans"
                    data-floor-4f-url="{{ asset('assets/4F.json') }}?v=20261213-user-floor-plans"
                    data-floor-rd-url="{{ asset('assets/RD.json') }}?v=20261213-user-floor-plans"
                    data-reservation-floor="{{ $room['floorPlan'] }}"
                    data-room-code="{{ $room['code'] }}"
                    data-room-name="{{ $room['name'] }}"
                    data-floor-number="{{ $room['floorNumber'] }}"
                    aria-label="Interactive NPC floor plan showing a route to {{ $room['code'] }}"
                    role="application"
                    tabindex="0"></div>
                <p class="wayfinding-map-status" id="wayfinding-status" role="status" aria-live="polite">Loading floor plan…</p>
                <div class="wayfinding-map-legend" aria-hidden="true"><span><i class="wayfinding-legend-start"></i> Start</span><span><i class="wayfinding-legend-route"></i> Route</span><span><i class="wayfinding-legend-destination"></i><span data-wayfinding-legend-destination>Room</span></span></div>
            </div>
            <p class="wayfinding-map-help" id="wayfinding-map-help">Drag to pan · Right-drag to rotate · Scroll to zoom</p>
        </section>

        <aside class="wayfinding-directions-panel" aria-labelledby="wayfinding-room-code">
            <p class="eyebrow">APPROVED RESERVATION</p>
            <h2 id="wayfinding-room-code">{{ $room['code'] }}</h2>
            <p class="wayfinding-room-name">{{ $room['name'] }}</p>
            <div class="wayfinding-location">
                <span aria-hidden="true">⌖</span>
                <p>{{ $room['building'] }}<strong>{{ $room['floor'] }}</strong></p>
            </div>

            <label class="wayfinding-start-field" for="wayfinding-start">
                <span>Start on 2F</span>
                <select id="wayfinding-start" data-wayfinding-start disabled>
                    <option>Loading 2F entrances…</option>
                </select>
            </label>

            <div class="wayfinding-steps-heading"><h3>Directions</h3><span data-wayfinding-distance>Calculating route…</span></div>
            <ol class="wayfinding-steps" data-wayfinding-steps aria-live="polite">
                <li><span>1</span><p>Loading the route to this room…</p></li>
            </ol>
            <p class="wayfinding-access-note" data-wayfinding-note hidden></p>
        </aside>
    </main>
</body>
</html>
