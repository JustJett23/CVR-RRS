<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\ResolveScannedStudentIdRequest;
use App\Http\Requests\SendPasswordlessLoginCodeRequest;
use App\Http\Requests\StudentIdVerificationRequest;
use App\Http\Requests\VerifyPasswordlessLoginCodeRequest;
use App\Models\StudentRosterEntry;
use App\Models\User;
use App\Notifications\PasswordlessLoginCodeNotification;
use App\Services\ActivityLogger;
use App\Services\AdminMfaService;
use App\Services\CampusEmailService;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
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
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class AuthController extends Controller
{
    public function create(): View
    {
        return view('auth.login');
    }

    public function passwordlessCodeForm(Request $request): Response|RedirectResponse
    {
        $userId = $request->session()->get('passwordless_login.user_id');

        if ($request->session()->get('passwordless_login.ready') !== true || ! is_numeric($userId)) {
            return redirect()->route('login')->with(
                'status',
                'No sign-in verification is pending. Scan your ID or use Quick sign-in.',
            );
        }

        try {
            $challenge = DB::table('passwordless_login_challenges')
                ->where('user_id', $userId)
                ->first();
        } catch (QueryException $exception) {
            report($exception);

            return redirect()->route('login')->with(
                'status',
                'Sign-in verification is temporarily unavailable. Scan your ID again in a moment.',
            );
        }

        if (
            $challenge === null
            || ! is_string($challenge->expires_at)
            || Carbon::parse($challenge->expires_at)->isPast()
            || (int) $challenge->attempts >= 5
        ) {
            $request->session()->forget(['passwordless_login.ready', 'passwordless_login.user_id']);

            return redirect()->route('login')->with(
                'status',
                'The sign-in code expired or is no longer valid. Scan the account ID again to request a new one.',
            );
        }

        return response()
            ->view('auth.login-code')
            ->header('Cache-Control', 'no-store, private');
    }

    public function store(LoginRequest $request): JsonResponse
    {
        $credentials = $request->safe()->only(['email', 'password']);
        $user = User::query()
            ->where('email_lookup', User::emailLookup($credentials['email']))
            ->first();

        if ($user === null && preg_match('/^CVRLOGIN:([A-Z0-9]{12})$/', Str::upper($credentials['email']), $matches) === 1) {
            $user = User::query()->where('sign_in_identifier', $matches[1])->first();
        }

        if ($user === null || ! Hash::check($credentials['password'], $user->password) || ! $user->is_active) {
            Log::notice('Authentication failed.', [
                'event' => 'auth.login_failed',
                'account_lookup_hash' => User::emailLookup($credentials['email']),
                'ip_address' => $request->ip(),
            ]);

            return response()->json([
                'message' => 'The provided credentials are incorrect.',
                'errors' => ['email' => ['The provided credentials are incorrect.']],
            ], 422)->header('Cache-Control', 'no-store, private');
        }

        if (Hash::needsRehash($user->password)) {
            $user->password = $credentials['password'];
            $user->save();
        }

        Auth::logout();
        $request->session()->forget([
            'auth.security_version',
            'admin_mfa.pending_user_id',
            'admin_mfa.remember',
            'admin_mfa.security_version',
            'admin_mfa.setup_secret',
        ]);

        $mfaIsRequired = in_array($user->role, ['admin', 'creator'], true);

        if ($mfaIsRequired || $user->admin_mfa_confirmed_at !== null) {
            $request->session()->regenerate();
            $request->session()->put([
                'admin_mfa.pending_user_id' => $user->getKey(),
                'admin_mfa.remember' => $request->boolean('remember'),
                'admin_mfa.security_version' => (int) $user->security_version,
            ]);

            if ($mfaIsRequired && $user->admin_mfa_confirmed_at === null) {
                return response()->json([
                    'mfa_setup_required' => true,
                    'next' => route('admin.mfa.setup', absolute: false),
                ])->header('Cache-Control', 'no-store, private');
            }

            return response()->json([
                'mfa_required' => true,
                'next' => route('admin.mfa.challenge', absolute: false),
            ])->header('Cache-Control', 'no-store, private');
        }

        Auth::login($user, $request->boolean('remember'));
        $request->session()->regenerate();
        $request->session()->put('auth.security_version', (int) $user->security_version);

        return response()->json(['authenticated' => true])
            ->header('Cache-Control', 'no-store, private');
    }

    public function sendPasswordlessCode(SendPasswordlessLoginCodeRequest $request): JsonResponse|RedirectResponse
    {
        $identifier = trim($request->validated('identifier'));
        $identifierLookup = hash('sha256', Str::lower($identifier));
        $sendRateKey = 'passwordless-login-send:'.$identifierLookup;
        $request->session()->forget(['passwordless_login.ready', 'passwordless_login.user_id']);

        if (RateLimiter::tooManyAttempts($sendRateKey, 3)) {
            if ($request->expectsJson()) {
                return $this->passwordlessScanResponse('unavailable');
            }

            return $this->passwordlessCodeSentResponse();
        }

        RateLimiter::hit($sendRateKey, 3600);
        $user = null;

        if (preg_match('/^CVRLOGIN:([A-Z0-9]{12})$/i', $identifier, $matches) === 1) {
            $user = User::query()->where('sign_in_identifier', Str::upper($matches[1]))->first();
        } else {
            $user = User::query()
                ->where('email_lookup', User::emailLookup($identifier))
                ->first();
        }

        $status = 'unavailable';

        try {
            if ($user instanceof User && $user->is_active) {
                $status = $this->issuePasswordlessCode($request, $user);
            }
        } catch (QueryException $exception) {
            report($exception);
        }

        if ($request->expectsJson()) {
            return $this->passwordlessScanResponse($status);
        }

        return $this->passwordlessCodeSentResponse();
    }

    public function resolveScannedStudentId(ResolveScannedStudentIdRequest $request, CampusEmailService $campusEmail): JsonResponse
    {
        $request->session()->forget(['passwordless_login.ready', 'passwordless_login.user_id']);
        $studentNumber = trim($request->validated('student_number'));
        $studentNumberLookup = User::studentNumberLookup($studentNumber);
        $campusAddress = $campusEmail->build($request->validated('full_name'), $studentNumber);

        try {
            $userQuery = User::query()->where('student_number_lookup', $studentNumberLookup);

            if ($campusAddress !== '') {
                $userQuery->orWhere('email_lookup', User::emailLookup($campusAddress));
            }

            $user = $userQuery->first();
        } catch (QueryException $exception) {
            report($exception);

            return response()->json([
                'action' => 'retry',
                'message' => 'Account lookup is temporarily unavailable. Please scan the back again in a moment.',
            ], 503)->header('Cache-Control', 'no-store, private');
        }

        if (! $user instanceof User) {
            return response()->json([
                'action' => 'register',
                'message' => 'No existing student account matched. Opening account verification.',
            ])->header('Cache-Control', 'no-store, private');
        }

        $savedStudentNumberLookup = filled($user->student_number)
            ? User::studentNumberLookup((string) $user->student_number)
            : '';

        if ($savedStudentNumberLookup !== $studentNumberLookup || $this->normalizeScannedName((string) $user->name) !== $this->normalizeScannedName($request->validated('full_name'))) {
            return response()->json([
                'action' => 'rescan',
                'message' => 'The scanned name and student number did not match. Check the front of the ID and scan it again.',
            ], 409)->header('Cache-Control', 'no-store, private');
        }

        if (! $user->is_active) {
            return response()->json([
                'action' => 'support',
                'message' => 'This account is inactive. Please contact campus support.',
            ], 403)->header('Cache-Control', 'no-store, private');
        }

        if ($user->role !== 'student') {
            return response()->json([
                'action' => 'quick_sign_in',
                'message' => 'This account uses Quick sign-in. Enter its institutional email or account QR ID and password.',
            ])->header('Cache-Control', 'no-store, private');
        }

        try {
            $status = $this->issuePasswordlessCode($request, $user);
        } catch (QueryException $exception) {
            report($exception);

            return response()->json([
                'action' => 'retry',
                'message' => 'Sign-in is temporarily unavailable. Please try the scan again.',
            ], 503)->header('Cache-Control', 'no-store, private');
        }

        if (in_array($status, ['sent', 'recent'], true)) {
            return response()->json([
                'action' => 'verify',
                'message' => $status === 'sent'
                    ? 'Existing account found. A one-time code was sent to its institutional email.'
                    : 'A recent sign-in code is still valid. Check the institutional email to continue.',
                'next' => route('login.code', absolute: false),
            ])->header('Cache-Control', 'no-store, private');
        }

        return response()->json([
            'action' => 'retry',
            'message' => $status === 'limited'
                ? 'Too many sign-in codes were requested. Wait before scanning again.'
                : 'A sign-in code could not be sent. Use Quick sign-in or try again later.',
        ], $status === 'limited' ? 429 : 503)->header('Cache-Control', 'no-store, private');
    }

    public function verifyPasswordlessCode(VerifyPasswordlessLoginCodeRequest $request): RedirectResponse
    {
        $userId = $request->session()->get('passwordless_login.user_id');

        if (! is_numeric($userId)) {
            return $this->invalidPasswordlessCodeResponse($request);
        }

        $attemptRateKey = 'passwordless-login-verify:'.$userId;

        if (RateLimiter::tooManyAttempts($attemptRateKey, 5)) {
            return $this->invalidPasswordlessCodeResponse($request);
        }

        RateLimiter::hit($attemptRateKey, 900);
        $code = (string) $request->validated('code');
        $user = DB::transaction(function () use ($userId, $code): ?User {
            $challenge = DB::table('passwordless_login_challenges')
                ->where('user_id', $userId)
                ->lockForUpdate()
                ->first();

            if ($challenge === null || ! is_string($challenge->expires_at) || Carbon::parse($challenge->expires_at)->isPast()) {
                DB::table('passwordless_login_challenges')->where('user_id', $userId)->delete();

                return null;
            }

            if ((int) $challenge->attempts >= 5) {
                DB::table('passwordless_login_challenges')->where('user_id', $userId)->delete();

                return null;
            }

            if (! Hash::check($code, $challenge->code_hash)) {
                $attempts = (int) $challenge->attempts + 1;

                if ($attempts >= 5) {
                    DB::table('passwordless_login_challenges')->where('user_id', $userId)->delete();
                } else {
                    DB::table('passwordless_login_challenges')->where('user_id', $userId)->update([
                        'attempts' => $attempts,
                        'updated_at' => now(),
                    ]);
                }

                return null;
            }

            $user = User::query()->whereKey($userId)->where('is_active', true)->lockForUpdate()->first();
            DB::table('passwordless_login_challenges')->where('user_id', $userId)->delete();

            return $user;
        });

        if (! $user instanceof User) {
            return $this->invalidPasswordlessCodeResponse($request);
        }

        RateLimiter::clear($attemptRateKey);
        $request->session()->forget(['passwordless_login.ready', 'passwordless_login.user_id']);
        Auth::logout();
        $request->session()->regenerate();

        $mfaIsRequired = in_array($user->role, ['admin', 'creator'], true);

        if ($mfaIsRequired || $user->admin_mfa_confirmed_at !== null) {
            $request->session()->put([
                'admin_mfa.pending_user_id' => $user->getKey(),
                'admin_mfa.remember' => false,
                'admin_mfa.security_version' => (int) $user->security_version,
            ]);

            return redirect()->route($mfaIsRequired && $user->admin_mfa_confirmed_at === null
                ? 'admin.mfa.setup'
                : 'admin.mfa.challenge');
        }

        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('auth.security_version', (int) $user->security_version);

        return redirect()->route('dashboard');
    }

    public function adminMfaSetup(Request $request, AdminMfaService $adminMfa): Response|RedirectResponse
    {
        $user = $this->pendingMfaUser($request);
        abort_unless(in_array($user->role, ['admin', 'creator'], true), 403);

        if ($user->admin_mfa_confirmed_at !== null) {
            return redirect()->route('admin.mfa.challenge');
        }

        $secret = $request->session()->get('admin_mfa.setup_secret');

        if (! is_string($secret) || $secret === '') {
            $secret = $adminMfa->generateSecret();
            $request->session()->put('admin_mfa.setup_secret', $secret);
        }

        return response()
            ->view('auth.admin-mfa', [
                'phase' => 'setup',
                'secret' => $secret,
                'provisioningUri' => $adminMfa->provisioningUri($user, $secret),
                'recoveryCodes' => [],
                'isAccountMfaSetup' => false,
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function confirmAdminMfaSetup(
        Request $request,
        AdminMfaService $adminMfa,
        ActivityLogger $activityLogger,
    ): Response {
        $request->validate(['code' => ['required', 'digits:6']]);
        $user = $this->pendingMfaUser($request);
        abort_unless(in_array($user->role, ['admin', 'creator'], true), 403);
        $secret = $request->session()->get('admin_mfa.setup_secret');
        $counter = is_string($secret) ? $adminMfa->setupCounter($secret, (string) $request->string('code')) : null;

        if ($counter === null) {
            throw ValidationException::withMessages([
                'code' => 'Enter the current six-digit code from your authenticator app.',
            ]);
        }

        $recoveryCodes = $adminMfa->generateRecoveryCodes();
        $user->forceFill([
            'admin_mfa_secret' => $secret,
            'admin_mfa_confirmed_at' => now(),
            'admin_mfa_last_counter' => $counter,
            'admin_mfa_recovery_codes' => $adminMfa->hashRecoveryCodes($recoveryCodes),
        ])->save();

        $activityLogger->record($user, 'staff.mfa_enabled', $user, ['method' => 'totp']);
        $this->completeMfaLogin($request, $user);

        return response()
            ->view('auth.admin-mfa', [
                'phase' => 'recovery-codes',
                'secret' => '',
                'provisioningUri' => '',
                'recoveryCodes' => $recoveryCodes,
                'isAccountMfaSetup' => false,
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function adminMfaChallenge(Request $request): Response|RedirectResponse
    {
        $user = $this->pendingMfaUser($request);

        if ($user->admin_mfa_confirmed_at === null) {
            return redirect()->route('admin.mfa.setup');
        }

        return response()
            ->view('auth.admin-mfa', [
                'phase' => 'challenge',
                'secret' => '',
                'provisioningUri' => '',
                'recoveryCodes' => [],
                'isAccountMfaSetup' => false,
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function verifyAdminMfaChallenge(Request $request, AdminMfaService $adminMfa): RedirectResponse
    {
        $request->validate(['code' => ['required', 'string', 'min:6', 'max:32']]);
        $user = $this->pendingMfaUser($request);

        if ($user->admin_mfa_confirmed_at === null) {
            return redirect()->route('admin.mfa.setup');
        }

        $code = (string) $request->string('code');
        $isValid = preg_match('/^\d{6}$/', $code) === 1
            ? $adminMfa->verifyAndConsumeCode($user, $code)
            : $adminMfa->verifyAndConsumeRecoveryCode($user, $code);

        if (! $isValid) {
            throw ValidationException::withMessages([
                'code' => 'The authenticator or recovery code is invalid or has already been used.',
            ]);
        }

        $this->completeMfaLogin($request, $user);

        return redirect()->route('dashboard');
    }

    public function verifyId(StudentIdVerificationRequest $request): JsonResponse
    {
        // Resolve only against the server-managed roster and do not reveal enrollment state while face verification is unavailable.
        StudentRosterEntry::query()
            ->active()
            ->where('student_number_lookup', User::studentNumberLookup($request->validated('student_number')))
            ->first();

        return response()->json([
            'message' => 'Campus face verification is not configured yet. No account was created or signed in. Use your institutional email and password or contact campus support.',
        ], 503)->header('Cache-Control', 'no-store, private');
    }

    public function destroy(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }

    private function pendingMfaUser(Request $request): User
    {
        $userId = $request->session()->get('admin_mfa.pending_user_id');
        $user = is_numeric($userId) ? User::query()->find($userId) : null;

        abort_unless(
            $user instanceof User
                && $user->is_active
                && $request->session()->get('admin_mfa.security_version') === (int) $user->security_version,
            403,
        );

        return $user;
    }

    private function completeMfaLogin(Request $request, User $user): void
    {
        $remember = (bool) $request->session()->get('admin_mfa.remember', false);
        $request->session()->forget([
            'admin_mfa.pending_user_id',
            'admin_mfa.remember',
            'admin_mfa.security_version',
            'admin_mfa.setup_secret',
        ]);
        Auth::login($user, $remember);
        $request->session()->regenerate();
        $request->session()->put('auth.security_version', (int) $user->security_version);
    }

    private function issuePasswordlessCode(Request $request, User $user): string
    {
        $accountRateKey = 'passwordless-login-user:'.$user->getKey();
        $existingChallenge = DB::table('passwordless_login_challenges')
            ->where('user_id', $user->getKey())
            ->first();
        $hasRecentChallenge = is_string($existingChallenge?->sent_at)
            && Carbon::parse($existingChallenge->sent_at)->addMinute()->isFuture()
            && is_string($existingChallenge?->expires_at)
            && Carbon::parse($existingChallenge->expires_at)->isFuture();

        if ($hasRecentChallenge) {
            $request->session()->put([
                'passwordless_login.ready' => true,
                'passwordless_login.user_id' => $user->getKey(),
            ]);

            return 'recent';
        }

        if (RateLimiter::tooManyAttempts($accountRateKey, 3)) {
            return 'limited';
        }

        RateLimiter::hit($accountRateKey, 3600);

        if (config('app.env') === 'production' && in_array(config('mail.default'), ['log', 'array'], true)) {
            return 'unavailable';
        }

        $code = (string) random_int(100000, 999999);
        DB::table('passwordless_login_challenges')->updateOrInsert(
            ['user_id' => $user->getKey()],
            [
                'code_hash' => Hash::make($code),
                'attempts' => 0,
                'sent_at' => now(),
                'expires_at' => now()->addMinutes(10),
                'created_at' => now(),
                'updated_at' => now(),
            ],
        );

        try {
            Notification::route('mail', $user->email)->notify(new PasswordlessLoginCodeNotification($code));
            $request->session()->put([
                'passwordless_login.ready' => true,
                'passwordless_login.user_id' => $user->getKey(),
            ]);

            return 'sent';
        } catch (\Throwable $exception) {
            DB::table('passwordless_login_challenges')->where('user_id', $user->getKey())->delete();
            Log::channel('stderr')->warning('Passwordless sign-in code delivery failed.', [
                'exception_type' => $exception::class,
            ]);

            return 'unavailable';
        }
    }

    private function normalizeScannedName(string $name): string
    {
        $normalizedName = Str::ascii(Str::lower($name));
        $normalizedName = preg_replace('/[^a-z0-9]+/', ' ', $normalizedName) ?? '';

        return trim(preg_replace('/\s+/', ' ', $normalizedName) ?? '');
    }

    private function passwordlessScanResponse(string $status): JsonResponse
    {
        if (in_array($status, ['sent', 'recent'], true)) {
            return response()->json([
                'action' => 'verify',
                'message' => 'A one-time sign-in code is ready in the institutional inbox.',
                'next' => route('login.code', absolute: false),
            ])->header('Cache-Control', 'no-store, private');
        }

        return response()->json([
            'action' => 'retry',
            'message' => 'This account QR could not start sign-in. Use Quick sign-in or scan a valid account QR.',
        ], $status === 'limited' ? 429 : 503)->header('Cache-Control', 'no-store, private');
    }

    private function passwordlessCodeSentResponse(): RedirectResponse
    {
        return redirect()->route('login')->with('status', 'If an active account matches that email or QR ID, a one-time sign-in code was sent to its institutional inbox.');
    }

    private function invalidPasswordlessCodeResponse(Request $request): RedirectResponse
    {
        if (
            $request->session()->get('passwordless_login.ready') === true
            && is_numeric($request->session()->get('passwordless_login.user_id'))
        ) {
            return redirect()->route('login.code')->withErrors([
                'code' => 'That code is invalid or expired. Check the code and try again, or scan the ID again to request a new one.',
            ]);
        }

        return redirect()->route('login')->with(
            'status',
            'Sign-in verification ended. Scan the account ID again to request a new code.',
        );
    }
}
