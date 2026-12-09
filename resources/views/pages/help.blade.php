<x-layouts.app title="CVR" page-title="Help & Support" current-page="help">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="SYSTEM" title="Help & Support" description="Quick guidance for navigating the campus space database." />

        <div class="help-grid">
            <section class="content-panel faq-panel" aria-labelledby="faq-title">
                <div class="content-panel-heading"><div><p class="eyebrow">QUICK ANSWERS</p><h2 id="faq-title">Frequently asked questions</h2></div></div>
                <details class="faq-item"><summary>How current is room availability?</summary><p>The directory and availability page use current room, reservation, and maintenance records. The server checks the schedule again when you submit a request.</p></details>
                <details class="faq-item"><summary>Where do I submit a room reservation request?</summary><p>Open the <a href="{{ route('reservations') }}">Reservations page</a>, sign in, and submit the room, time, and purpose for review.</p></details>
                <details class="faq-item"><summary>What should I prepare before requesting a room?</summary><p>Choose a room and time, then enter the request purpose. Organization and notes are optional.</p></details>
                <details class="faq-item"><summary>How can I get guided help?</summary><p>Open the <a href="{{ route('help.chatbot') }}">Help Assistant</a> for common room and reservation questions, or review the <a href="{{ route('help.reservation-steps') }}">reservation steps</a>.</p></details>
            </section>

            <aside class="support-card">
                <div class="support-heading">
                    <span class="support-mark"><x-icon name="help" /></span>
                    <div><p class="eyebrow">SUPPORT CHANNEL</p><h2>Campus support</h2></div>
                </div>
                <p>Choose a guided help page for reservation planning or common campus questions.</p>
                <a class="support-link" href="{{ route('help.chatbot') }}">Open help assistant</a>
                <a class="support-link" href="{{ route('help.reservation-steps') }}">Read reservation steps</a>
            </aside>
        </div>
        <div class="page-actions"><a class="secondary-button" href="{{ route('help.chatbot') }}">Help assistant</a><a class="text-link" href="{{ route('help.reservation-steps') }}">Reservation steps</a></div>
    </main>
</x-layouts.app>
