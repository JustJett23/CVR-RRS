<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ClientSideLoginRedirectTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_page_uses_same_origin_form_and_dashboard_paths(): void
    {
        $this->get(route('login', absolute: false))
            ->assertOk()
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), notifications=(self)')
            ->assertSee('action="/login"', false)
            ->assertSee('data-student-id-scanner', false)
            ->assertSee('action="/register"', false)
            ->assertSee('Scan your Organizational ID')
            ->assertSee('Front side')
            ->assertSee('Back side')
            ->assertDontSee('Back of ID')
            ->assertSee('type="hidden" name="student_number"', false)
            ->assertDontSee('name="student_number" type="text"', false)
            ->assertSee('aria-expanded="false" aria-controls="email-login-panel"', false)
            ->assertSee('id="email-login-panel" class="auth-credentials-panel" hidden', false)
            ->assertSee('NPC STUDENTS &amp; STAFF', false)
            ->assertSee('Scan images stay on this device.', false)
            ->assertSee('data-dashboard-url="/dashboard"', false);
    }

    public function test_email_login_authenticates_and_returns_json_without_a_redirect_target(): void
    {
        $user = User::factory()->create([
            'email' => 'student@navotaspolytechniccollege.edu.ph',
            'password' => Hash::make('correct-password'),
            'role' => 'student',
            'is_active' => true,
        ]);

        $this->postJson(route('login.store', absolute: false), [
            'email' => $user->email,
            'password' => 'correct-password',
        ])
            ->assertOk()
            ->assertJsonPath('authenticated', true)
            ->assertJsonMissingPath('redirect');

        $this->assertAuthenticatedAs($user);
    }

    public function test_invalid_email_login_returns_json_errors_without_a_redirect(): void
    {
        $this->postJson(route('login.store', absolute: false), [
            'email' => 'student@navotaspolytechniccollege.edu.ph',
            'password' => 'incorrect-password',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email')
            ->assertJsonMissingPath('redirect');

        $this->assertGuest();
    }

    public function test_inactive_accounts_cannot_sign_in(): void
    {
        $user = User::factory()->create([
            'email' => 'inactive@navotaspolytechniccollege.edu.ph',
            'password' => Hash::make('correct-password'),
            'role' => 'student',
            'is_active' => false,
        ]);

        $this->postJson(route('login.store', absolute: false), [
            'email' => $user->email,
            'password' => 'correct-password',
        ])->assertUnprocessable()->assertJsonValidationErrors('email');

        $this->assertGuest();
    }

    public function test_login_is_rate_limited_per_email_and_ip(): void
    {
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $this->postJson(route('login.store', absolute: false), [
                'email' => 'missing@student.example.edu',
                'password' => 'incorrect-password',
            ])->assertUnprocessable();
        }

        $this->postJson(route('login.store', absolute: false), [
            'email' => 'missing@student.example.edu',
            'password' => 'incorrect-password',
        ])->assertTooManyRequests();
    }

    public function test_user_identity_fields_are_encrypted_at_rest_and_lookup_is_keyed(): void
    {
        $user = User::factory()->create([
            'name' => 'Private Student',
            'email' => 'private@student.example.edu',
            'student_number' => 'STU-250731',
            'contact_number' => '09171234567',
        ]);
        $storedUser = DB::table('users')->where('id', $user->id)->first();

        $this->assertNotSame($user->email, $storedUser->email);
        $this->assertNotSame($user->name, $storedUser->name);
        $this->assertNotSame($user->student_number, $storedUser->student_number);
        $this->assertNotSame($user->contact_number, $storedUser->contact_number);
        $this->assertNotSame($user->getRememberToken(), $storedUser->remember_token);
        $this->assertSame(User::emailLookup($user->email), $storedUser->email_lookup);
        $this->assertSame(User::studentNumberLookup($user->student_number), $storedUser->student_number_lookup);
        $this->assertArrayNotHasKey('email', $user->toArray());
        $this->assertArrayNotHasKey('student_number', $user->toArray());
    }

    public function test_inactive_authenticated_sessions_are_revoked(): void
    {
        $user = User::factory()->create(['role' => 'student', 'is_active' => true]);
        $this->actingAs($user)
            ->get(route('dashboard', absolute: false))
            ->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private');

        $user->update(['is_active' => false]);

        $this->getJson(route('api.reservations.index', absolute: false))->assertForbidden();

        $this->assertGuest();
    }
}
