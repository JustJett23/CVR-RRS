@props(['roomsByFloor'])

@php
    $initialRooms = $roomsByFloor[1] ?? [];
@endphp

<section class="workspace-section" id="workspace-snapshot" aria-labelledby="workspace-title">
    <div class="section-heading">
        <div><p class="eyebrow">SPATIAL VIEW</p><h2 id="workspace-title">Workspace snapshot</h2></div>
        <span class="live-indicator"><i></i> Database availability</span>
    </div>

    <div class="workspace-grid">
        <article class="map-card">
            <div class="map-toolbar">
                <div class="map-title-group"><span class="map-title-mark" aria-hidden="true"><x-icon name="building" /></span><div><h3>NPC floor plan</h3><p id="floor-plan-subtitle">Editor floor plans · 2F, 3F, 4F, and RD</p></div></div>
                <div class="map-filters">
                    <div class="floor-plan-switcher" role="group" aria-label="Choose floors to display">
                        <button type="button" data-floor-plan-view="2F" aria-pressed="true">2F</button>
                        <button type="button" data-floor-plan-view="3F" aria-pressed="false">3F</button>
                        <button type="button" data-floor-plan-view="4F" aria-pressed="false">4F</button>
                        <button type="button" data-floor-plan-view="RD" aria-pressed="false">RD</button>
                        <button type="button" data-floor-plan-view="outside" aria-pressed="false">Outside look</button>
                    </div>
                    <label class="select-wrap select-status"><span class="sr-only">Filter rooms by status</span><select id="status-select" aria-label="Filter rooms by status"><option value="all">All statuses</option><option value="available">Available</option><option value="occupied">Occupied</option><option value="reserved">Reserved</option><option value="maintenance">Maintenance</option><option value="unavailable">Unavailable</option></select><span aria-hidden="true">⌄</span></label>
                </div>
            </div>

            <div class="map-stage" id="map-stage">
                <div class="map-caption"><span class="map-caption-kicker" id="map-caption-kicker">NPC · MAIN BUILDING · LIVE DATA</span><span class="map-caption-floor" id="map-floor-label">2ND FLOOR · 2F</span></div>
                <div class="map-model-status" id="floor-plan-status" data-state="loading" role="status" aria-live="polite">Loading NPC floor plans…</div>
                <div id="floor-plan" data-floor-plan-json-url="{{ asset('assets/2F.json') }}?v=20261213-user-floor-plans" data-third-floor-plan-json-url="{{ asset('assets/3F.json') }}?v=20261213-user-floor-plans" data-fourth-floor-plan-json-url="{{ asset('assets/4F.json') }}?v=20261213-user-floor-plans" data-roof-deck-plan-json-url="{{ asset('assets/RD.json') }}?v=20261213-user-floor-plans" data-floor-data-endpoint="{{ route('dashboard.floor-plan-data') }}" data-npc-seal-url="{{ asset('assets/npc/npc-seal.png') }}" aria-label="Interactive NPC floor plan, shown in 3D. Choose 2F, 3F, 4F, or RD and switch to 2D from the view toggle." role="application" tabindex="0"></div>
                <div class="map-tooltip" id="map-tooltip" role="status" aria-live="polite" hidden></div>
                <div class="map-controls" aria-label="Floor plan view controls">
                    <x-map-control action="zoom-in" label="Zoom in" icon="plus" />
                    <x-map-control action="zoom-out" label="Zoom out" icon="minus" />
                    <span class="control-rule"></span>
                    <x-map-control action="center" label="Recenter floor plan" icon="center" />
                    <x-map-control action="rotate" label="Rotate floor plan" icon="rotate" />
                    <x-map-control action="viewpoint" label="Turn into 2D" icon="layers" aria-pressed="false" />
                    <x-map-control action="fullscreen" label="View floor plan fullscreen" icon="maximize" />
                </div>
                <div class="map-help"><span class="drag-mark" aria-hidden="true">↔</span> Drag to pan <span class="help-separator">·</span> Right-drag to rotate <span class="help-separator">·</span> Scroll to zoom</div>
            </div>

            <div class="map-legend" id="room-status-legend" aria-label="Room status legend">
                <span class="legend-title">ROOM STATUS</span>
                <span class="legend-item"><i class="legend-dot available"></i>Available</span>
                <span class="legend-item"><i class="legend-dot occupied"></i>Occupied</span>
                <span class="legend-item"><i class="legend-dot reserved"></i>Reserved</span>
                <span class="legend-item"><i class="legend-dot maintenance"></i>Maintenance</span>
                <span class="legend-item"><i class="legend-dot unavailable"></i>Unavailable</span>
                <span class="legend-item"><i class="legend-dot restricted"></i>Restricted</span>
            </div>
            <p class="map-data-note" id="map-data-note">Floor views follow the NPC floor plan editor, including each floor’s blocks, walls, openings, and stair regions.</p>
        </article>

        <aside class="snapshot-side" aria-label="Current room status and upcoming reservations">
            <section class="selection-card" id="room-detail" aria-live="polite" hidden>
                <div class="selection-top"><span class="eyebrow">SELECTED ROOM</span><button type="button" class="selection-close" id="close-room-detail" aria-label="Close room details">×</button></div>
                <div class="selection-room-id" id="detail-room-id"></div>
                <h3 id="detail-room-name"></h3>
                <div class="detail-status" id="detail-status"></div>
                <dl class="room-facts"><div><dt>Capacity</dt><dd id="detail-capacity"></dd></div><div><dt>Equipment</dt><dd id="detail-equipment"></dd></div><div><dt>Next availability</dt><dd id="detail-next"></dd></div></dl>
                <div class="selection-actions">
                    <a class="secondary-button" href="{{ route('reservations') }}">Review reservation steps</a>
                    <button class="secondary-button" type="button" id="detail-share-directions" hidden>Share directions</button>
                </div>
            </section>

            <section class="side-panel availability-panel" aria-labelledby="availability-title" aria-busy="false">
                <div class="panel-heading"><div class="panel-heading-title"><span class="panel-heading-mark" aria-hidden="true"><x-icon name="list-checks" /></span><span><p class="eyebrow">RIGHT NOW · DATABASE</p><h3 id="availability-title">Room availability</h3></span></div><span class="panel-count" id="room-count">{{ count($initialRooms) }} <small>rooms</small></span></div>
                <p class="room-load-message" id="room-load-message" role="status" hidden></p>
                <div class="room-status-list" id="room-status-list" data-endpoint="{{ route('dashboard.floor-plan-data') }}" role="region" aria-label="Room availability list" aria-live="polite" tabindex="0">
                    @foreach ($initialRooms as $room)
                        <x-room-row :room="$room" :floor="(string) $room['floor']" />
                    @endforeach
                    @if (count($initialRooms) === 0)
                        <p class="room-empty-state">No rooms are available right now.</p>
                    @endif
                </div>
                <div class="side-panel-foot"><span>Based on database status</span></div>
            </section>

            <section class="side-panel schedule-panel">
                <div class="panel-heading"><div class="panel-heading-title"><span class="panel-heading-mark upcoming-mark" aria-hidden="true"><x-icon name="calendar" /></span><span><p class="eyebrow">UPCOMING · DATABASE</p><h3>Upcoming Reservations</h3></span></div><span class="schedule-date" id="schedule-date">Next bookings</span></div>
                <ol class="upcoming-list" id="upcoming-list" data-endpoint="{{ route('dashboard.floor-plan-data') }}"><li class="upcoming-empty">No upcoming reservations for this floor.</li></ol>
                <div class="side-panel-foot"><span>Approved and pending reservations</span></div>
            </section>
        </aside>
    </div>

    {{ $slot }}
</section>
