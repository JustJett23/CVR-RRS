<?php

namespace App\Http\Controllers;

use App\Http\Requests\RegisterStudentRequest;
use App\Http\Requests\VerifyStudentRegistrationRequest;
use App\Models\User;
use App\Notifications\RegistrationVerificationCodeNotification;
use App\Services\CampusEmailService;
use App\Services\UserNotificationService;
use Illuminate\Database\QueryException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\View\View;
use Throwable;

class RegistrationController extends Controller
{
    private const PENDING_REGISTRATION_KEY = 'registration.pending';

    public function create(Request $request): View
    {
        return view('auth.register', [
            'studentNumber' => old('student_number', $request->query('student_number', '')),
        ]);
    }

    public function store(RegisterStudentRequest $request, CampusEmailService $campusEmail): RedirectResponse
    {
        $validated = $request->validated();
        $expectedEmail = $campusEmail->build($validated['full_name'], $validated['student_number']);
        if ($expectedEmail === '' || ! hash_equals($expectedEmail, Str::lower($validated['email']))) {
            return back()
                ->withErrors(['email' => 'Use the institutional email generated from your name and student number.'])
                ->withInput($this->registrationInput($request));
        }

        $studentNumberLookup = User::studentNumberLookup($validated['student_number']);
        $emailLookup = User::emailLookup($validated['email']);
        try {
            $accountExists = User::query()
                ->where('student_number_lookup', $studentNumberLookup)
                ->orWhere('email_lookup', $emailLookup)
                ->exists();
        } catch (QueryException $exception) {
            Log::channel('stderr')->warning('Student registration account lookup failed.', [
                'exception_type' => $exception::class,
                'sql_state' => $exception->getCode(),
            ]);

            return back()
                ->withErrors(['registration' => 'Registration is temporarily unavailable. Please try again later.'])
                ->withInput($this->registrationInput($request));
        }

        if ($accountExists) {
            return back()
                ->withErrors(['student_number' => 'An account already exists for this student number or institutional email.'])
                ->withInput($this->registrationInput($request));
        }

        $code = (string) random_int(100000, 999999);
        try {
            Notification::route('mail', $validated['email'])
                ->notify(new RegistrationVerificationCodeNotification($code));
        } catch (Throwable $exception) {
            report($exception);

            return back()
                ->withErrors(['email' => 'The verification email could not be sent. Try again later or contact campus support.'])
                ->withInput($this->registrationInput($request));
        }

        $photo = $request->file('profile_photo');
        $pending = [
            'student_number_lookup' => $studentNumberLookup,
            'email_lookup' => $emailLookup,
            'student_number' => $validated['student_number'],
            'full_name' => $validated['full_name'],
            'email' => $validated['email'],
            'course' => $validated['course'],
            'password_hash' => Hash::make($validated['password']),
            'contact_number' => $validated['contact_number'] ?? null,
            'emergency_contact' => $validated['emergency_contact'] ?? null,
            'photo_data' => base64_encode($photo->getContent()),
            'photo_mime_type' => $photo->getMimeType(),
            'code_hash' => Hash::make($code),
            'expires_at' => now()->addMinutes(10)->timestamp,
            'attempts' => 0,
        ];

        $request->session()->put(self::PENDING_REGISTRATION_KEY, $this->encryptPendingRegistration($pending));

        return redirect()->route('register.verify')
            ->with('status', 'A verification code was sent to your institutional email.');
    }

    public function verifyForm(Request $request): Response|RedirectResponse
    {
        if (! $this->pendingRegistration($request)) {
            return redirect()->route('register')->withErrors(['registration' => 'Start registration again to request a new verification code.']);
        }

        return response()
            ->view('auth.register-verify')
            ->header('Cache-Control', 'no-store, private');
    }

    public function verify(
        VerifyStudentRegistrationRequest $request,
        UserNotificationService $notifications,
    ): RedirectResponse {
        $pending = $this->pendingRegistration($request);

        if ($pending === null || ! is_numeric($pending['expires_at'] ?? null) || (int) $pending['expires_at'] < now()->timestamp) {
            $request->session()->forget(self::PENDING_REGISTRATION_KEY);

            return redirect()->route('register')->withErrors(['registration' => 'The verification code expired. Start registration again.']);
        }

        if ((int) ($pending['attempts'] ?? 0) >= 5) {
            $request->session()->forget(self::PENDING_REGISTRATION_KEY);

            return redirect()->route('register')->withErrors(['registration' => 'Too many incorrect codes. Start registration again.']);
        }

        if (! Hash::check($request->validated('code'), (string) ($pending['code_hash'] ?? ''))) {
            $pending['attempts'] = (int) ($pending['attempts'] ?? 0) + 1;

            if ($pending['attempts'] >= 5) {
                $request->session()->forget(self::PENDING_REGISTRATION_KEY);
            } else {
                $request->session()->put(self::PENDING_REGISTRATION_KEY, $this->encryptPendingRegistration($pending));
            }

            return back()->withErrors(['code' => 'That code is incorrect or expired. Check the email and try again.']);
        }

        try {
            $accountExists = User::query()
                ->where('student_number_lookup', $pending['student_number_lookup'] ?? '')
                ->orWhere('email_lookup', $pending['email_lookup'] ?? '')
                ->exists();
        } catch (QueryException $exception) {
            Log::channel('stderr')->warning('Student registration duplicate check failed.', [
                'exception_type' => $exception::class,
                'sql_state' => $exception->getCode(),
            ]);

            return back()->withErrors(['registration' => 'Registration is temporarily unavailable. Please try again later.']);
        }

        if ($accountExists) {
            $request->session()->forget(self::PENDING_REGISTRATION_KEY);

            return redirect()->route('register')->withErrors(['registration' => 'An account already exists for this student number or institutional email.']);
        }

        try {
            $user = DB::transaction(function () use ($pending): User {
                $user = User::query()->create([
                    'name' => $pending['full_name'],
                    'email' => $pending['email'],
                    'student_number' => $pending['student_number'],
                    'course' => $pending['course'],
                    'organization_id' => null,
                    'contact_number' => $pending['contact_number'] ?? null,
                    'emergency_contact' => $pending['emergency_contact'] ?? null,
                    'password' => $pending['password_hash'],
                    'role' => 'student',
                    'is_active' => true,
                    'preferences' => [
                        'in_app_notifications' => true,
                        'reservation_updates' => true,
                        'equipment_updates' => true,
                        'default_duration_minutes' => 120,
                    ],
                    'sign_in_identifier' => $this->newSignInIdentifier(),
                ]);
                $user->forceFill(['email_verified_at' => now()])->save();

                $user->profilePhoto()->create([
                    'mime_type' => $pending['photo_mime_type'],
                    'photo_data' => $pending['photo_data'],
                ]);

                return $user;
            });
        } catch (QueryException $exception) {
            Log::channel('stderr')->error('Student account registration transaction failed.', [
                'exception_type' => $exception::class,
                'sql_state' => $exception->getCode(),
            ]);

            return back()->withErrors([
                'registration' => 'We could not finish creating your account. Your verification code is still available; please try again shortly.',
            ]);
        }

        try {
            $notifications->send(
                $user,
                'account.onboarding',
                'Complete your account setup',
                'Your profile photo is set from registration. Download your sign-in QR from Profile to start passwordless sign-in; a one-time code is sent to your campus inbox. Review your details and optional contact information under Profile. Change your password in Settings if campus support gave you a temporary one.',
                ['profile_url' => route('profile', absolute: false)],
            );
        } catch (Throwable $exception) {
            report($exception);
        }

        $request->session()->forget(self::PENDING_REGISTRATION_KEY);
        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('auth.security_version', (int) $user->security_version);

        return redirect()->route('profile')->with('status', 'Your student account is ready. Your setup checklist is in Notifications.');
    }

    /** @return array<string, mixed>|null */
    private function pendingRegistration(Request $request): ?array
    {
        $encrypted = $request->session()->get(self::PENDING_REGISTRATION_KEY);

        if (! is_string($encrypted)) {
            return null;
        }

        try {
            $pending = json_decode(Crypt::decryptString($encrypted), true, 512, JSON_THROW_ON_ERROR);
        } catch (Throwable) {
            $request->session()->forget(self::PENDING_REGISTRATION_KEY);

            return null;
        }

        return is_array($pending) ? $pending : null;
    }

    /** @param array<string, mixed> $pending */
    private function encryptPendingRegistration(array $pending): string
    {
        return Crypt::encryptString(json_encode($pending, JSON_THROW_ON_ERROR));
    }

    /** @return array<string, mixed> */
    private function registrationInput(RegisterStudentRequest $request): array
    {
        return $request->safe()->only([
            'student_number',
            'full_name',
            'course',
            'email',
            'contact_number',
            'emergency_contact',
        ]);
    }

    private function newSignInIdentifier(): string
    {
        do {
            $identifier = Str::upper(Str::random(12));
        } while (User::query()->where('sign_in_identifier', $identifier)->exists());

        return $identifier;
    }
}
