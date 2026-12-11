<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\PasswordResetCodeNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordResetWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_password_recovery_does_not_issue_a_code_for_unknown_or_inactive_accounts(): void
    {
        config(['mail.default' => 'smtp']);
        Notification::fake();
        User::factory()->create([
            'email' => 'inactive@example.test',
            'is_active' => false,
        ]);

        foreach (['unknown@example.test', 'inactive@example.test'] as $email) {
            $this->post(route('password.email'), ['email' => $email])
                ->assertRedirect(route('password.request'))
                ->assertSessionHas(
                    'status',
                    'If an active account matches this email, check its institutional inbox for a verification code.',
                );
        }

        Notification::assertNothingSent();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_mail_recovery_code_is_hashed_verified_and_consumed_once(): void
    {
        config(['mail.default' => 'smtp']);
        Http::fake();
        Notification::fake();

        $user = User::factory()->create([
            'email' => 'student@example.test',
            'security_version' => 5,
        ]);
        $resetCode = null;

        $this->from(route('password.request'))->post(route('password.email'), [
            'email' => ' STUDENT@example.test ',
        ])->assertRedirect(route('password.request'))
            ->assertSessionHas(
                'status',
                'If an active account matches this email, check its institutional inbox for a verification code.',
            );

        Notification::assertSentOnDemand(
            PasswordResetCodeNotification::class,
            function (
                PasswordResetCodeNotification $notification,
                array $channels,
                AnonymousNotifiable $notifiable,
            ) use (&$resetCode, $user): bool {
                $resetCode = $notification->code;

                return in_array('mail', $channels, true)
                    && $notifiable->routeNotificationFor('mail') === $user->email;
            },
        );

        $this->assertIsString($resetCode);
        $resetRecord = DB::table('password_reset_tokens')->where('email', $user->email_lookup)->first();
        $this->assertNotNull($resetRecord);
        $this->assertNotSame($resetCode, $resetRecord->token);
        $this->assertTrue(Hash::check($resetCode, $resetRecord->token));

        $this->post(route('password.code.verify'), ['code' => $resetCode])
            ->assertRedirect(route('password.request'))
            ->assertSessionHas('status', 'Identity confirmed. Create a new password to finish.');

        $newPassword = 'N4v0t@s-campus-Reset!2026-Qx';

        $this->post(route('password.update'), [
            'password' => $newPassword,
            'password_confirmation' => $newPassword,
        ])->assertRedirect(route('login'))
            ->assertSessionHas('status', 'Your password has been reset. Sign in with your new password.');

        $this->assertTrue(Hash::check($newPassword, $user->fresh()->password));
        $this->assertSame(6, (int) $user->fresh()->security_version);
        $this->assertDatabaseCount('password_reset_tokens', 0);

        $this->post(route('password.update'), [
            'password' => $newPassword,
            'password_confirmation' => $newPassword,
        ])->assertRedirect(route('password.request'))
            ->assertSessionHasErrors('code');
    }
}
