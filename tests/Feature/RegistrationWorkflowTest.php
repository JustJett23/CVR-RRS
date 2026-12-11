<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\UserProfilePhoto;
use App\Notifications\RegistrationVerificationCodeNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class RegistrationWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_can_create_account_after_verifying_registration_code(): void
    {
        Notification::fake();
        $verificationCode = null;
        $email = 'jrcarlos250154@navotaspolytechniccollege.edu.ph';

        $this->post(route('register.store'), [
            'student_number' => '250154',
            'full_name' => 'JET RIGOR B. CARLOS',
            'course' => 'Associate in Information System',
            'email' => $email,
            'contact_number' => '09670566433',
            'emergency_contact' => 'CAROLINE M. BARTOLAY · 09756326393',
            'profile_photo' => UploadedFile::fake()->createWithContent(
                'student-id.png',
                base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8ioAAAAASUVORK5CYII=', true),
            ),
            'password' => 'N4v0t@sCampusPassphrase!2026',
            'password_confirmation' => 'N4v0t@sCampusPassphrase!2026',
        ])->assertRedirect(route('register.verify'));

        Notification::assertSentOnDemand(
            RegistrationVerificationCodeNotification::class,
            function (
                RegistrationVerificationCodeNotification $notification,
                array $channels,
                AnonymousNotifiable $notifiable,
            ) use (&$verificationCode, $email): bool {
                $verificationCode = $notification->code;

                return in_array('mail', $channels, true)
                    && $notifiable->routeNotificationFor('mail') === $email;
            },
        );

        $this->post(route('register.verify.store'), ['code' => $verificationCode])
            ->assertRedirect(route('profile'))
            ->assertSessionHas('status', 'Your student account is ready. Your setup checklist is in Notifications.');

        $this->assertAuthenticated();
        $this->assertDatabaseHas('users', [
            'email_lookup' => User::emailLookup($email),
            'student_number_lookup' => User::studentNumberLookup('250154'),
            'role' => 'student',
        ]);
        $this->assertDatabaseCount('user_profile_photos', 1);
        $user = User::query()->where('email_lookup', User::emailLookup($email))->firstOrFail();
        $this->assertInstanceOf(UserProfilePhoto::class, $user->profilePhoto()->first());
    }
}
