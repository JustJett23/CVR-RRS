<x-layouts.app title="CVR" page-title="Activity Logs" current-page="activity-logs">
    <main id="main-content" class="dashboard page-content">
        <x-page-title eyebrow="INSIGHTS" title="Activity Logs" description="Recent reservation, equipment, and account changes recorded by the server." />
        <section class="content-panel activity-log-panel" aria-labelledby="activity-feed-title">
            <div class="content-panel-heading"><div><p class="eyebrow">SYSTEM HISTORY</p><h2 id="activity-feed-title">Recent activity</h2></div><span class="live-indicator"><i></i> Live database</span></div>
            <section class="assistant-activity-group" aria-labelledby="assistant-activity-title">
                <div class="assistant-activity-heading"><div><p class="eyebrow">HELP DESK</p><h3 id="assistant-activity-title">AI Assistant &amp; Help Desk</h3></div><span class="live-indicator">{{ number_format($assistantActivityCount) }} request{{ $assistantActivityCount === 1 ? '' : 's' }}</span></div>
                <p class="assistant-activity-privacy">Questions and answers are encrypted in the activity log and visible to authorized staff accounts. Earlier entries may only contain the request topic.</p>
                @if ($assistantActivityCount > 0)
                    <div class="assistant-activity-list" id="assistant-activity-list" data-assistant-activity-list data-endpoint="{{ route('api.activity-logs.help-assistant') }}" data-before="{{ $assistantActivities->last()?->id }}" data-has-more="{{ $assistantActivityCount > $assistantActivities->count() ? 'true' : 'false' }}">
                        @foreach ($assistantActivities as $activity)
                            <article class="assistant-activity-row">
                                <div class="assistant-activity-meta"><time datetime="{{ $activity->created_at->toIso8601String() }}">{{ $activity->created_at->format('M j, Y g:i A') }}</time><span>{{ $activity->user?->name ?? 'System' }}</span></div>
                                <strong>{{ str($activity->action)->replace('.', ' · ')->headline() }}</strong>
                                <div class="assistant-activity-conversation">
                                    @if (filled(data_get($activity->metadata, 'question')))
                                        <p><span>Question</span>{{ data_get($activity->metadata, 'question') }}</p>
                                        @if (filled(data_get($activity->metadata, 'answer')))
                                            <details><summary>Show assistant response</summary><p>{{ data_get($activity->metadata, 'answer') }}</p></details>
                                        @endif
                                    @else
                                        <p class="assistant-activity-legacy">Conversation text wasn’t stored for this earlier request.@if (filled(data_get($activity->metadata, 'intent'))) Topic: {{ str((string) data_get($activity->metadata, 'intent'))->replace('_', ' ')->headline() }}.@endif</p>
                                    @endif
                                </div>
                            </article>
                        @endforeach
                    </div>
                    @if ($assistantActivityCount > $assistantActivities->count())
                        <button class="secondary-button assistant-activity-more" type="button" data-assistant-activity-more>Show more Help Desk activity</button>
                    @endif
                    <p class="form-message" data-assistant-activity-message role="status" aria-live="polite" hidden></p>
                @else
                    <p class="assistant-activity-empty">No Help Desk activity has been recorded yet.</p>
                @endif
            </section>
            @if($activities->isEmpty())
                @if ($assistantActivityCount > 0)
                    <p class="assistant-activity-empty">No other campus activity has been recorded yet.</p>
                @else
                    <x-empty-state icon="activity" eyebrow="NO AUDIT EVENTS" title="No recorded activity yet" description="Reservation, equipment, and account changes will be listed here." />
                @endif
            @else
                <h3 class="activity-subheading">Campus changes</h3>
                <div class="table-scroll"><table class="data-table"><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Record</th></tr></thead><tbody>
                    @foreach($activities as $activity)
                        <tr><td data-label="When"><time datetime="{{ $activity->created_at->toIso8601String() }}">{{ $activity->created_at->format('M j, Y g:i A') }}</time></td><td data-label="Who">{{ $activity->user?->name ?? 'System' }}</td><td data-label="Action">{{ str($activity->action)->replace('.', ' · ')->headline() }}</td><td data-label="Record">
                            {{ class_basename($activity->subject_type ?? '') }}{{ $activity->subject_id ? ' #'.$activity->subject_id : '' }}
                            @if ($activity->action === 'equipment_inventory.updated')
                                @php
                                    $allowedEquipmentFields = ['name', 'category', 'quantity', 'status', 'description'];
                                    $changedEquipmentFields = collect(data_get($activity->metadata, 'changed_fields', []))
                                        ->filter(fn ($field): bool => is_string($field) && in_array($field, $allowedEquipmentFields, true))
                                        ->map(fn (string $field): string => str($field)->headline()->toString())
                                        ->implode(', ');
                                @endphp
                                <small class="audit-change-details">{{ $changedEquipmentFields !== '' ? 'Updated: '.$changedEquipmentFields : 'Changed fields weren’t recorded for this earlier update.' }}</small>
                            @endif
                        </td></tr>
                    @endforeach
                </tbody></table></div>
                {{ $activities->links() }}
            @endif
        </section>
    </main>
</x-layouts.app>
