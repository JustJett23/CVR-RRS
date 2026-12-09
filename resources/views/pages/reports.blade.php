<x-layouts.app title="CVR" page-title="Insights & Reports" current-page="reports">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="INSIGHTS" title="Insights & Reports" description="Live summaries from room, reservation, and equipment records." />

        <form class="filter-row report-range" method="get" action="{{ route('reports') }}" aria-label="Report date range">
            <label class="filter-field" for="report-start-date"><span>From</span><input id="report-start-date" type="date" name="start_date" value="{{ $startDate->toDateString() }}" max="{{ today()->toDateString() }}" required></label>
            <label class="filter-field" for="report-end-date"><span>To</span><input id="report-end-date" type="date" name="end_date" value="{{ $endDate->toDateString() }}" min="{{ $startDate->toDateString() }}" max="{{ today()->toDateString() }}" required></label>
            <button class="secondary-button" type="submit">Apply range</button>
        </form>

        <section class="metrics-grid report-metrics" aria-label="Report totals">
            @foreach(['rooms' => 'Rooms', 'reservations' => 'Reservations', 'approved' => 'Approved', 'pending' => 'Pending', 'cancelled' => 'Cancelled', 'equipment_requests' => 'Equipment requests'] as $key => $label)
                <article class="metric-card">
                    <div class="metric-top"><span class="metric-label">{{ $label }}</span></div>
                    <div class="metric-value">{{ number_format($totals[$key]) }}</div>
                    <div class="metric-foot"><span class="metric-caption">{{ $key === 'rooms' ? 'Current inventory' : 'Created in selected period' }}</span><span class="metric-context">{{ $key === 'rooms' ? 'All time' : $dateRange }}</span></div>
                </article>
            @endforeach
        </section>

        <section class="report-grid" aria-label="Reservation reports">
            <article class="content-panel report-detail"><h2>Reservations by status</h2>
                @forelse($byStatus as $row)<p><strong>{{ str($row->status)->headline() }}</strong><span>{{ number_format($row->total) }}</span></p>@empty<p>No reservations in this period.</p>@endforelse
            </article>
            <article class="content-panel report-detail"><h2>Most requested rooms</h2>
                @forelse($byRoom as $row)<p><strong>{{ $row->room_name }}</strong><span>{{ number_format($row->total) }}</span></p>@empty<p>No room requests in this period.</p>@endforelse
            </article>
            <article class="content-panel report-detail"><h2>Peak booking hours</h2>
                @forelse($peakTimes as $row)<p><strong>{{ $row['hour'] }}</strong><span>{{ number_format($row['total']) }}</span></p>@empty<p>No reservations in this period.</p>@endforelse
            </article>
            <article class="content-panel report-detail"><h2>Organization activity</h2>
                @forelse($byOrganization as $row)<p><strong>{{ $row['organization'] }}</strong><span>{{ number_format($row['total']) }}</span></p>@empty<p>No organization names were recorded in this period.</p>@endforelse
            </article>
            <article class="content-panel report-detail"><h2>Equipment requests by item</h2>
                @forelse($byEquipment as $row)<p><strong>{{ $row->equipment_name }}</strong><span>{{ number_format($row->total) }}</span></p>@empty<p>No equipment requests in this period.</p>@endforelse
            </article>
        </section>
    </main>
</x-layouts.app>
