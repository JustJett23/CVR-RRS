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
                <x-empty-state icon="package" eyebrow="NO INVENTORY" title="No equipment records" description="Equipment will appear here when it is entered in the campus database." action-label="Open equipment requests" :action-href="route('equipment-requests')" />
            @else
                <p class="availability-note">{{ $equipment->count() }} active inventory record{{ $equipment->count() === 1 ? '' : 's' }} · {{ number_format($equipment->sum('available_quantity')) }} unit{{ $equipment->sum('available_quantity') === 1 ? '' : 's' }} currently available.</p>
            @endif
        </section>

        @if ($canManageEquipment)
            <section class="content-panel" aria-labelledby="inventory-management-title">
                <div class="content-panel-heading"><div><p class="eyebrow">ADMINISTRATION</p><h2 id="inventory-management-title">Manage inventory</h2></div><span class="live-indicator"><i></i> Database writes</span></div>
                <form class="stack-form" data-inventory-form data-endpoint="{{ route('api.equipment.store', absolute: false) }}">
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
