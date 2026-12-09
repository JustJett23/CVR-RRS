<x-layouts.app title="CVR" page-title="Manage Student Roster" current-page="settings" breadcrumb-parent="Settings" :breadcrumb-parent-url="route('settings')">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="CAMPUS ACCESS" title="Manage Student Roster" description="Import the registrar-approved directory used to check student IDs." />

        @if(session('status'))
            <div class="notice-panel" role="status">{{ session('status') }}</div>
        @endif
        @if($errors->any())
            <div class="notice-panel" role="alert">{{ $errors->first() }}</div>
        @endif

        <section class="content-panel roster-import-panel" aria-labelledby="roster-import-title">
            <div class="content-panel-heading"><div><p class="eyebrow">REGISTRAR DATA</p><h2 id="roster-import-title">Import student records</h2></div></div>
            <div class="roster-summary" aria-label="Roster record totals">
                <article><span>Active records</span><strong>{{ number_format($activeStudents) }}</strong></article>
                <article><span>Total records</span><strong>{{ number_format($totalStudents) }}</strong></article>
            </div>
            <p class="roster-data-note">Only upload a file from an authorized campus source. Student IDs, names, email addresses, courses, and organization names are encrypted in the database.</p>
            <div class="notice-panel roster-verification-note" role="note"><span class="notice-mark" aria-hidden="true">i</span><p><strong>Face verification is not configured.</strong> Importing a roster does not create or sign in accounts. A campus-approved liveness provider is still required.</p></div>

            <a class="text-link roster-template-link" href="{{ route('student-roster.template') }}">Download the CSV template</a>
            <form class="settings-group roster-import-form" action="{{ route('student-roster.import') }}" method="post" enctype="multipart/form-data">
                @csrf
                <label class="filter-field" for="roster-file"><span>Registrar roster file</span>
                <input id="roster-file" type="file" name="roster_file" accept=".csv,.txt,text/csv,text/plain" aria-describedby="roster-file-formats" required>
                <small id="roster-file-formats">Accepted: CSV (.csv) or plain text (.txt). Save Excel files as CSV first; Word and XML files are not supported.</small>
                </label>
                <button class="primary-button" type="submit">Import roster</button>
            </form>

            <details class="settings-group roster-columns">
                <summary>Required CSV columns</summary>
                <p>Keep the template’s column order: <code>student_number,name,campus_email,course,organization,status</code>. Use <code>active</code> or <code>inactive</code> for status. Each row is validated before anything is saved; a failed file imports no rows.</p>
            </details>

            <section class="roster-example" aria-labelledby="roster-example-title">
                <div>
                    <p class="eyebrow">FILE EXAMPLE</p>
                    <h3 id="roster-example-title">Format your CSV like this</h3>
                    <p>Keep the header row and order exactly as shown. Replace these fictional rows with registrar-approved records.</p>
                </div>
                <pre tabindex="0"><code>student_number,name,campus_email,course,organization,status
20260001,Sample Student,sample.student@example.test,BSIT,Example Organization,active
20260002,Another Student,another.student@example.test,BSBA,,inactive</code></pre>
                <p class="roster-example-note">Course and organization may be left blank. If a CSV value contains a comma, enclose that value in double quotes.</p>
            </section>
        </section>
    </main>
</x-layouts.app>
