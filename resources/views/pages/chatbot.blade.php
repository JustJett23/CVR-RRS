<x-layouts.app title="CVR" page-title="Help Assistant" current-page="help">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="SUPPORT" title="Help Assistant" description="Get general guidance and safe links to campus system pages." />
        <section class="content-panel chatbot-panel" aria-labelledby="chatbot-title">
            <div class="content-panel-heading"><div><p class="eyebrow">GEMINI HELP</p><h2 id="chatbot-title">Ask about using the campus system</h2></div><span class="live-indicator"><i></i> {{ filled(config('services.gemini.api_key')) ? 'Gemini key set' : 'Guided mode · Gemini key pending' }}</span></div>
            <div class="chatbot-messages" aria-live="polite" data-greeting-name="{{ preg_split('/\s+/', trim(auth()->user()->name))[0] ?? '' }}"><p class="chatbot-message" data-chatbot-welcome></p></div>
            <p class="availability-note">This assistant can answer general system questions and guide you to pages. It cannot access account records. Don’t enter passwords, student numbers, contact details, or reservation information. When Gemini is enabled, your question is sent to Google; its free tier may use prompts to improve Google services.</p>
            <form class="chatbot-form" data-chatbot-form data-endpoint="{{ route('help.ask.compat', absolute: false) }}"><label class="sr-only" for="chatbot-question">Your question</label><input id="chatbot-question" name="question" placeholder="For example: how do I reserve a room?" autocomplete="off"><button class="primary-button" type="submit">Ask</button></form>
        </section>
    </main>
</x-layouts.app>
