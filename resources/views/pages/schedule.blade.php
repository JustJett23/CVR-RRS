<x-layouts.app title="CVR" page-title="Schedule" current-page="schedule">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="PLANNING" title="Schedule" description="Review room reservations by month and floor." action-label="Reserve a room" :action-href="route('reservations')" />

        <section class="content-panel" aria-labelledby="schedule-title">
            <div class="content-panel-heading"><div><p class="eyebrow">CAMPUS SCHEDULE</p><h2 id="schedule-title">Monthly room schedule</h2></div><span class="live-indicator"><i></i> Live database</span></div>
            <div class="filter-row" id="schedule-filters" data-endpoint="{{ route('dashboard.floor-plan-data') }}">
                <label class="filter-field"><span>Month</span><input id="schedule-month-input" type="month" value="{{ today()->format('Y-m') }}"></label>
                <label class="filter-field"><span>Floor</span><select id="schedule-floor"><option value="1">2nd Floor</option><option value="2">3rd Floor</option><option value="3">4th Floor</option></select></label>
            </div>
            <p class="availability-note" id="schedule-message" role="status" aria-live="polite">Loading reservations…</p>
            <ol class="upcoming-list schedule-page-list" id="schedule-list" data-empty-message="No reservations scheduled for this floor in this month." aria-live="polite"></ol>
        </section>
    </main>
</x-layouts.app>
