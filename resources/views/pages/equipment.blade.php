<x-layouts.app title="CVR" page-title="Equipment" current-page="equipment">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="OPERATIONS" title="Equipment" description="Track shared campus resources, condition, storage location, and quantities." />

        <section class="resource-grid" aria-label="Equipment categories" aria-live="polite" data-equipment-summary data-items="{{ $equipment->values()->toJson() }}">
            <template data-equipment-category-template>
                <details class="resource-tile resource-dropdown">
                    <summary><span class="resource-icon"><x-icon name="package" /></span><span><h2 data-category-name></h2><p data-category-count></p></span><span class="resource-count" aria-hidden="true">⌄</span></summary>
                    <div class="resource-dropdown-list" data-category-items></div>
                </details>
            </template>
        </section>

        <section class="content-panel" aria-labelledby="equipment-inventory-title">
            <div class="content-panel-heading"><div><p class="eyebrow">RESOURCE INVENTORY</p><h2 id="equipment-inventory-title">Campus equipment</h2></div><span class="live-indicator"><i></i> Live database</span></div>
            @if ($canManageEquipment)
                <p class="availability-note" data-inventory-summary-count>{{ $equipment->count() }} active inventory record{{ $equipment->count() === 1 ? '' : 's' }} · {{ number_format($equipment->sum('available_quantity')) }} unit{{ $equipment->sum('available_quantity') === 1 ? '' : 's' }} currently available.</p>
            @elseif ($equipment->isEmpty())
                <x-empty-state icon="package" eyebrow="NO INVENTORY" title="No equipment records" description="Equipment will appear here when it is entered in the campus database." />
            @else
                <p class="availability-note">{{ $equipment->count() }} active inventory record{{ $equipment->count() === 1 ? '' : 's' }} · {{ number_format($equipment->sum('available_quantity')) }} unit{{ $equipment->sum('available_quantity') === 1 ? '' : 's' }} currently available.</p>
            @endif
        </section>

        @if ($canRequestEquipment)
            <section class="content-panel" aria-labelledby="equipment-borrow-title">
                <div class="content-panel-heading">
                    <div><p class="eyebrow">BORROWING</p><h2 id="equipment-borrow-title">Request equipment</h2></div>
                </div>
                @if ($reservations->isNotEmpty() && $equipment->isNotEmpty())
                    <p class="availability-note">Requests go to campus administrators for approval. Equipment is reserved only after an administrator approves it.</p>
                    <form class="stack-form equipment-request-form" data-equipment-request-form data-endpoint="{{ route('api.equipment-requests.store', absolute: false) }}" data-update-endpoint="{{ route('api.equipment-requests.update', ['equipmentRequest' => '__record__'], absolute: false) }}">
                        @csrf
                        <div class="form-grid-two">
                            <label class="filter-field">
                                <span>{{ auth()->user()->role === 'student' ? 'Approved reservation for faculty' : 'Approved reservation' }}</span>
                                <select name="reservation_id" required>
                                    <option value="">Choose a reservation</option>
                                    @foreach ($reservations as $reservation)
                                        <option value="{{ $reservation->id }}">{{ $reservation->room->code }} · {{ $reservation->purpose }}@if ($reservation->faculty_name) · for {{ $reservation->faculty_name }}@endif · {{ $reservation->starts_at->format('M j, g:i A') }}</option>
                                    @endforeach
                                </select>
                            </label>
                            <label class="filter-field"><span>Equipment</span><select name="equipment_id" required><option value="">Choose equipment</option>@foreach ($equipment as $item)<option value="{{ $item->id }}">{{ $item->name }} · {{ $item->available_quantity }} available</option>@endforeach</select></label>
                            <label class="filter-field"><span>Quantity</span><input name="quantity" type="number" min="1" max="1000000" value="1" required></label>
                        </div>
                        <label class="filter-field"><span>Notes for campus staff (optional)</span><textarea name="notes" rows="2" maxlength="2000"></textarea></label>
                        <p class="form-message" data-equipment-request-message role="status" aria-live="polite"></p>
                        <div class="reservation-actions"><button class="primary-button" type="submit">Send request for approval</button></div>
                    </form>
                @else
                    <div class="notice-panel" role="note"><span class="notice-mark" aria-hidden="true">i</span><p>Request equipment after you have an upcoming approved room reservation. Student requests must be for a reservation that names the faculty member they are assisting.</p></div>
                @endif

                <div class="content-panel-heading equipment-request-history-heading"><div><p class="eyebrow">REQUEST HISTORY</p><h2>Your requests</h2></div></div>
                <div class="request-status-filters" role="group" aria-label="Filter equipment requests by status" data-equipment-status-filters>
                    <button class="status-filter-chip" type="button" data-equipment-status-filter="all" aria-pressed="true">All</button>
                    <button class="status-filter-chip" type="button" data-equipment-status-filter="pending" aria-pressed="false">Pending</button>
                    <button class="status-filter-chip" type="button" data-equipment-status-filter="approved" aria-pressed="false">Approved</button>
                    <button class="status-filter-chip" type="button" data-equipment-status-filter="released" aria-pressed="false">Released</button>
                    <button class="status-filter-chip" type="button" data-equipment-status-filter="returned" aria-pressed="false">Returned</button>
                    <button class="status-filter-chip" type="button" data-equipment-status-filter="rejected" aria-pressed="false">Declined</button>
                    <button class="status-filter-chip" type="button" data-equipment-status-filter="cancelled" aria-pressed="false">Cancelled</button>
                </div>
                <p class="directory-message" data-equipment-request-list-message role="status" aria-live="polite">Loading equipment requests…</p>
                <div class="request-list equipment-request-list" data-equipment-request-list data-endpoint="{{ route('api.equipment-requests.index', absolute: false) }}" data-show-endpoint="{{ route('api.equipment-requests.show', ['equipmentRequest' => '__record__'], absolute: false) }}" data-cancel-endpoint="{{ route('api.equipment-requests.cancel', ['equipmentRequest' => '__record__'], absolute: false) }}" data-review-endpoint="{{ route('api.equipment-requests.review', ['equipmentRequest' => '__record__'], absolute: false) }}" data-release-endpoint="{{ route('api.equipment-requests.release', ['equipmentRequest' => '__record__'], absolute: false) }}" data-return-endpoint="{{ route('api.equipment-requests.return', ['equipmentRequest' => '__record__'], absolute: false) }}" data-reviewer="false">
                    @foreach ($equipmentRequests as $request)
                        <article class="request-row"><strong>{{ $request->equipment->name }}</strong><span>{{ $request->quantity }} requested · {{ ucfirst($request->status) }}</span></article>
                    @endforeach
                </div>
            </section>
        @endif

        @if ($canManageEquipment)
            <section class="content-panel inventory-management-panel" aria-labelledby="inventory-management-title">
                <div class="content-panel-heading"><div><p class="eyebrow">ADMINISTRATION</p><h2 id="inventory-management-title">Manage inventory</h2></div><span class="live-indicator"><i></i> Database writes</span></div>
                <form class="stack-form inventory-form" data-inventory-form data-endpoint="{{ route('api.equipment.store', absolute: false) }}">
                    @csrf
                    <div class="form-grid-two">
                        <label class="filter-field"><span>Equipment name</span><input name="name" maxlength="255" required></label>
                        <label class="filter-field"><span>Category</span><input name="category" list="equipment-categories" maxlength="48" placeholder="Choose or enter a category"><datalist id="equipment-categories"><option value="Audio &amp; visual"><option value="Cables &amp; adapters"><option value="Technology"><option value="Supplies"><option value="Other equipment"></datalist><small>Use Audio &amp; visual for projectors, or Cables &amp; adapters for HDMI and extension cables.</small></label>
                        <label class="filter-field"><span>Quantity</span><input name="quantity" type="number" min="0" max="1000000" required></label>
                        <label class="filter-field"><span>Status</span><select name="status"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
                    </div>
                    <label class="filter-field"><span>Description (optional)</span><textarea name="description" rows="2" maxlength="2000"></textarea></label>
                    <p class="form-message" data-inventory-form-message role="status" aria-live="polite"></p>
                    <div class="reservation-actions"><button class="primary-button" type="submit">Add equipment</button></div>
                </form>
                <p class="directory-message" data-inventory-list-message role="status" aria-live="polite">Loading inventory…</p>
                <div class="request-list inventory-admin-list" data-inventory-list data-endpoint="{{ route('api.equipment.index', absolute: false) }}" data-show-endpoint="{{ route('api.equipment.show', ['equipment' => '__record__'], absolute: false) }}" data-update-endpoint="{{ route('api.equipment.update', ['equipment' => '__record__'], absolute: false) }}"></div>
            </section>
        @endif
    </main>
</x-layouts.app>
