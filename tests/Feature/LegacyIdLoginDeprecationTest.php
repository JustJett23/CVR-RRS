<?php

namespace Tests\Feature;

use App\Models\StudentRosterEntry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LegacyIdLoginDeprecationTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_id_scan_stays_fail_closed_without_face_provider(): void
    {
        $student = StudentRosterEntry::factory()->create(['student_number' => 'STU-250731']);
        $userCount = User::query()->count();

        $this->postJson(route('login.verify-id'), [
            'student_number' => $student->student_number,
        ])
            ->assertStatus(503)
            ->assertJsonPath('message', 'Campus face verification is not configured yet. No account was created or signed in. Use your institutional email and password or contact campus support.')
            ->assertJsonMissingPath('authenticated');

        $this->assertDatabaseCount('users', $userCount);
        $this->assertGuest();
    }

    public function test_student_id_lookup_does_not_reveal_whether_a_roster_record_exists(): void
    {
        StudentRosterEntry::factory()->create(['student_number' => 'STU-250731']);

        $matched = $this->postJson(route('login.verify-id'), ['student_number' => 'STU-250731']);
        $unmatched = $this->postJson(route('login.verify-id'), ['student_number' => 'STU-999999']);

        $matched->assertStatus(503);
        $unmatched->assertStatus(503);
        $this->assertSame($matched->getContent(), $unmatched->getContent());
        $this->assertGuest();
    }
}
