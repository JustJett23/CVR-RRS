<x-layouts.app title="CVR" page-title="3D Floor Plan" current-page="floor-plan">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="SPATIAL VIEW" title="3D Floor Plan" description="Explore the NPC 2F, 3F, 4F, and roof deck in 3D or 2D. Live room availability is shown for 2F." />
        <div class="page-actions"><a class="text-link" href="{{ asset('assets/npc-floorplans.pdf') }}" target="_blank" rel="noopener">Open NPC source floor plans</a></div>
        <x-floor-plan-workspace
            :rooms-by-floor="$roomsByFloor"
        />
        <div class="sample-notice" role="note"><span class="notice-mark" aria-hidden="true">i</span><span><strong>Live data connection.</strong> Second-floor room status and reservations refresh from the CVR database.</span></div>
    </main>
</x-layouts.app>
