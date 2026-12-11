<?php

namespace App\Http\Controllers;

use App\Http\Requests\SendPasswordResetCodeRequest;
use App\Http\Requests\UpdatePasswordAfterResetRequest;
use App\Http\Requests\VerifyPasswordResetCodeRequest;
use App\Models\User;
use App\Notifications\PasswordResetCodeNotification;
use Carbon\Carbon;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Throwable;

class PasswordResetController extends Controller
{
    public function create(Request $request): Response
    {
        if (Auth::check()) {
            return response()->view('auth.forgot-password', [
                'stage' => 'signed-in',
                'resetEmail' => null,
                'maskedResetEmail' => null,
            ])->header('Cache-Control', 'no-store, private');
        }

        if ($request->boolean('change-email')) {
            $request->session()->forget([
                'password_reset_email',
                'password_reset_verified_email_lookup',
                'password_reset_verified_grant',
                'password_reset_verified_at',
            ]);
        }

        $resetEmail = $request->session()->get('password_reset_email');
        $stage = 'email';
        $maskedResetEmail = null;

        if (is_string($resetEmail) && $resetEmail !== '') {
            $stage = 'code';
            $maskedResetEmail = $this->maskEmail($resetEmail);
            $emailLookup = User::emailLookup($resetEmail);
            $verifiedLookup = $request->session()->get('password_reset_verified_email_lookup');
            $verifiedGrant = $request->session()->get('password_reset_verified_grant');
            $verifiedAt = $request->session()->get('password_reset_verified_at');
            $verificationIsCurrent = is_string($verifiedLookup)
                && is_string($verifiedGrant)
                && hash_equals($emailLookup, $verifiedLookup)
                && is_numeric($verifiedAt)
                && Carbon::createFromTimestamp((int) $verifiedAt)->addMinutes(10)->isFuture();

            if ($verificationIsCurrent) {
                $stage = 'password';
            } else {
                $request->session()->forget([
                    'password_reset_verified_email_lookup',
                    'password_reset_verified_grant',
                    'password_reset_verified_at',
                ]);
            }
        }

        return response()->view('auth.forgot-password', [
            'stage' => $stage,
            'resetEmail' => $resetEmail,
            'maskedResetEmail' => $maskedResetEmail,
        ])->header('Cache-Control', 'no-store, private');
    }

    public function signOutForRecovery(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('password.request')->with(
            'status',
            'You are signed out. Enter the campus email for the account you want to recover.',
        );
    }

    public function sendCode(SendPasswordResetCodeRequest $request): RedirectResponse
    {
        if (
            config('app.env') === 'production'
            && in_array(config('mail.default'), ['log', 'array'], true)
        ) {
            return redirect()->route('password.request')->withErrors([
                'email' => 'Password recovery is not configured. Contact campus support.',
            ]);
        }

        $email = Str::lower(trim($request->validated('email')));
        $emailLookup = User::emailLookup($email);
        $request->session()->put('password_reset_email', $email);
        $request->session()->forget([
            'password_reset_verified_email_lookup',
            'password_reset_verified_grant',
            'password_reset_verified_at',
        ]);

        $sendRateKey = 'password-reset-send:'.$emailLookup;

        if (! RateLimiter::tooManyAttempts($sendRateKey, 3)) {
            RateLimiter::hit($sendRateKey, 3600);

            $user = User::query()
                ->where('email_lookup', $emailLookup)
                ->where('is_active', true)
                ->first();

            if ($user instanceof User) {
                $resetTable = (string) config('auth.passwords.users.table', 'password_reset_tokens');
                $existingCode = DB::table($resetTable)->where('email', $emailLookup)->first();
                $lastCodeIsRecent = is_string($existingCode?->created_at)
                    && Carbon::parse($existingCode->created_at)->addMinute()->isFuture();

                if (! $lastCodeIsRecent) {
                    $code = (string) random_int(100000, 999999);

                    DB::table($resetTable)->updateOrInsert(
                        ['email' => $emailLookup],
                        [
                            'token' => Hash::make($code),
                            'created_at' => now(),
                        ],
                    );

                    try {
                        Notification::route('mail', $user->email)
                            ->notify(new PasswordResetCodeNotification($code));
                        Log::channel('stderr')->info('Password reset code accepted by the mail transport.');
                    } catch (Throwable $exception) {
                        DB::table($resetTable)->where('email', $emailLookup)->delete();
                        Log::channel('stderr')->warning('Password reset code delivery failed.', [
                            'exception_type' => $exception::class,
                        ]);
                    }
                }
            }
        }

        return redirect()->route('password.request')->with(
            'status',
            'If an active account matches this email, check its institutional inbox for a verification code.',
        );
    }

    public function verifyCode(VerifyPasswordResetCodeRequest $request): RedirectResponse
    {
        $email = $request->session()->get('password_reset_email');

        if (! is_string($email) || $email === '') {
            return redirect()->route('password.request');
        }

        $emailLookup = User::emailLookup($email);
        $attemptRateKey = 'password-reset-verify:'.$emailLookup;

        if (RateLimiter::tooManyAttempts($attemptRateKey, 5)) {
            return $this->invalidCodeResponse();
        }

        RateLimiter::hit($attemptRateKey, 900);
        $resetTable = (string) config('auth.passwords.users.table', 'password_reset_tokens');
        $verifiedGrant = Str::random(64);
        $codeWasVerified = DB::transaction(function () use ($emailLookup, $resetTable, $verifiedGrant, $request): bool {
            $resetRecord = DB::table($resetTable)
                ->where('email', $emailLookup)
                ->lockForUpdate()
                ->first();

            if ($resetRecord === null || ! is_string($resetRecord->created_at)) {
                return false;
            }

            if (Carbon::parse($resetRecord->created_at)->addMinutes(10)->isPast()) {
                DB::table($resetTable)->where('email', $emailLookup)->delete();

                return false;
            }

            if (! Hash::check($request->validated('code'), $resetRecord->token)) {
                return false;
            }

            $userExists = User::query()
                ->where('email_lookup', $emailLookup)
                ->where('is_active', true)
                ->lockForUpdate()
                ->exists();

            if (! $userExists) {
                DB::table($resetTable)->where('email', $emailLookup)->delete();

                return false;
            }

            DB::table($resetTable)
                ->where('email', $emailLookup)
                ->where('token', $resetRecord->token)
                ->update([
                    'token' => Hash::make($verifiedGrant),
                    'created_at' => now(),
                ]);

            return true;
        });

        if (! $codeWasVerified) {
            return $this->invalidCodeResponse();
        }

        RateLimiter::clear($attemptRateKey);
        $request->session()->put([
            'password_reset_verified_email_lookup' => $emailLookup,
            'password_reset_verified_grant' => $verifiedGrant,
            'password_reset_verified_at' => now()->timestamp,
        ]);

        return redirect()->route('password.request')->with('status', 'Identity confirmed. Create a new password to finish.');
    }

    public function reset(UpdatePasswordAfterResetRequest $request): RedirectResponse
    {
        $email = $request->session()->get('password_reset_email');
        $verifiedLookup = $request->session()->get('password_reset_verified_email_lookup');
        $verifiedGrant = $request->session()->get('password_reset_verified_grant');

        if (! is_string($email) || $email === '' || ! is_string($verifiedLookup) || ! is_string($verifiedGrant)) {
            return $this->invalidGrantResponse($request);
        }

        $emailLookup = User::emailLookup($email);

        if (! hash_equals($emailLookup, $verifiedLookup)) {
            return $this->invalidGrantResponse($request);
        }

        $resetTable = (string) config('auth.passwords.users.table', 'password_reset_tokens');
        $user = DB::transaction(function () use ($emailLookup, $verifiedGrant, $resetTable, $request): ?User {
            $resetRecord = DB::table($resetTable)
                ->where('email', $emailLookup)
                ->lockForUpdate()
                ->first();

            if ($resetRecord === null || ! is_string($resetRecord->created_at)) {
                return null;
            }

            if (Carbon::parse($resetRecord->created_at)->addMinutes(10)->isPast()) {
                DB::table($resetTable)->where('email', $emailLookup)->delete();

                return null;
            }

            if (! Hash::check($verifiedGrant, $resetRecord->token)) {
                return null;
            }

            $user = User::query()
                ->where('email_lookup', $emailLookup)
                ->where('is_active', true)
                ->lockForUpdate()
                ->first();

            if (! $user instanceof User) {
                DB::table($resetTable)->where('email', $emailLookup)->delete();

                return null;
            }

            $deletedGrant = DB::table($resetTable)
                ->where('email', $emailLookup)
                ->where('token', $resetRecord->token)
                ->delete();

            if ($deletedGrant !== 1) {
                return null;
            }

            $user->password = $request->validated('password');
            $user->remember_token = Str::random(60);
            $user->security_version = (int) $user->security_version + 1;
            $user->save();

            return $user;
        });

        if (! $user instanceof User) {
            return $this->invalidGrantResponse($request);
        }

        event(new PasswordReset($user));
        $request->session()->forget([
            'password_reset_email',
            'password_reset_verified_email_lookup',
            'password_reset_verified_grant',
            'password_reset_verified_at',
        ]);

        return redirect()->route('login')->with('status', 'Your password has been reset. Sign in with your new password.');
    }

    private function invalidCodeResponse(): RedirectResponse
    {
        return redirect()
            ->route('password.request')
            ->withErrors(['code' => 'That code is invalid or expired. Request a new code and try again.']);
    }

    private function invalidGrantResponse(Request $request): RedirectResponse
    {
        $request->session()->forget([
            'password_reset_verified_email_lookup',
            'password_reset_verified_grant',
            'password_reset_verified_at',
        ]);

        return redirect()
            ->route('password.request')
            ->withErrors(['code' => 'Your verification session expired. Verify a new code to continue.']);
    }

    private function maskEmail(string $email): string
    {
        [$localPart, $domain] = explode('@', $email, 2);
        $visibleCharacters = min(2, Str::length($localPart));
        $maskedCharacters = min(8, max(4, Str::length($localPart) - $visibleCharacters));

        return Str::substr($localPart, 0, $visibleCharacters).str_repeat('*', $maskedCharacters).'@'.$domain;
    }
}
