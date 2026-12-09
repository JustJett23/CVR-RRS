<?php

namespace Tests\Feature;

use App\Models\StudentRosterEntry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class StudentRosterImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_authorized_staff_can_import_an_encrypted_roster(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $file = UploadedFile::fake()->createWithContent(
            'roster.csv',
            "student_number,name,campus_email,course,organization,status\nSTU-250731,Jordan Student,jordan@campus.example,BSIT,Computer Society,active\n",
        );

        $this->actingAs($admin)
            ->post(route('student-roster.import', absolute: false), ['roster_file' => $file])
            ->assertRedirect(route('student-roster.index', absolute: false));

        $this->assertDatabaseCount('student_roster_entries', 1);
        $entry = StudentRosterEntry::query()->firstOrFail();
        $stored = DB::table('student_roster_entries')->where('id', $entry->id)->first();

        $this->assertSame('STU-250731', $entry->student_number);
        $this->assertSame('jordan@campus.example', $entry->campus_email);
        $this->assertNotSame($entry->student_number, $stored->student_number);
        $this->assertNotSame($entry->campus_email, $stored->campus_email);
        $this->assertSame(User::studentNumberLookup($entry->student_number), $stored->student_number_lookup);
    }

    public function test_student_cannot_import_roster_data(): void
    {
        $student = User::factory()->create(['role' => 'student']);
        $file = UploadedFile::fake()->createWithContent(
            'roster.csv',
            "student_number,name,campus_email,course,organization,status\nSTU-250731,Jordan Student,jordan@campus.example,BSIT,,active\n",
        );

        $this->actingAs($student)
            ->post(route('student-roster.import', absolute: false), ['roster_file' => $file])
            ->assertForbidden();

        $this->assertDatabaseCount('student_roster_entries', 0);
    }

    public function test_roster_console_is_staff_only(): void
    {
        $student = User::factory()->create(['role' => 'student']);
        $admin = User::factory()->create(['role' => 'admin']);

        $this->actingAs($student)
            ->get(route('student-roster.index', absolute: false))
            ->assertForbidden();

        $this->actingAs($admin)
            ->get(route('student-roster.index', absolute: false))
            ->assertOk()
            ->assertSee('Face verification is not configured');
    }

    public function test_invalid_roster_row_rolls_back_the_whole_import(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $file = UploadedFile::fake()->createWithContent(
            'roster.csv',
            "student_number,name,campus_email,course,organization,status\nSTU-250731,Jordan Student,jordan@campus.example,BSIT,,active\nSTU-250732,Alex Student,not-an-email,BSIT,,active\n",
        );

        $this->actingAs($admin)
            ->from(route('student-roster.index', absolute: false))
            ->post(route('student-roster.import', absolute: false), ['roster_file' => $file])
            ->assertRedirect(route('student-roster.index', absolute: false))
            ->assertSessionHasErrors('roster_file');

        $this->assertDatabaseCount('student_roster_entries', 0);
    }
}
