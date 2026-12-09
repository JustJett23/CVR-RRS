<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordResetMailConfigurationTest extends TestCase
{
    use RefreshDatabase;

    public function test_production_does_not_issue_reset_codes_through_the_log_mailer(): void
    {
        config([
            'app.env' => 'production',
            'mail.default' => 'log',
        ]);
        Notification::fake();
        User::factory()->create(['email' => 'student@example.test']);

        $response = $this->from(route('password.request'))->post(route('password.email'), [
            'email' => 'student@example.test',
        ]);

        $response->assertRedirect(route('password.request'))
            ->assertSessionHasErrors('email');
        $this->assertDatabaseCount('password_reset_tokens', 0);
        Notification::assertNothingSent();
    }
}
