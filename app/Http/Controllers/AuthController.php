<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\StudentIdVerificationRequest;
use App\Models\StudentRosterEntry;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\AdminMfaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class AuthController extends Controller
{
    public function create(): View
    {
        return view('auth.login');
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

        if (in_array($user->role, ['admin', 'creator'], true)) {
            $request->session()->regenerate();
            $request->session()->put([
                'admin_mfa.pending_user_id' => $user->getKey(),
                'admin_mfa.remember' => $request->boolean('remember'),
                'admin_mfa.security_version' => (int) $user->security_version,
            ]);

            if ($user->admin_mfa_confirmed_at === null) {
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

    public function adminMfaSetup(Request $request, AdminMfaService $adminMfa): Response|RedirectResponse
    {
        $user = $this->pendingStaff($request);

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
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function confirmAdminMfaSetup(
        Request $request,
        AdminMfaService $adminMfa,
        ActivityLogger $activityLogger,
    ): Response {
        $request->validate(['code' => ['required', 'digits:6']]);
        $user = $this->pendingStaff($request);
        $secret = $request->session()->get('admin_mfa.setup_secret');

        if (! is_string($secret) || ! $adminMfa->verifySetupCode($secret, (string) $request->string('code'))) {
            throw ValidationException::withMessages([
                'code' => 'Enter the current six-digit code from your authenticator app.',
            ]);
        }

        $recoveryCodes = $adminMfa->generateRecoveryCodes();
        $user->forceFill([
            'admin_mfa_secret' => $secret,
            'admin_mfa_confirmed_at' => now(),
            'admin_mfa_last_counter' => intdiv(now()->timestamp, 30),
            'admin_mfa_recovery_codes' => $adminMfa->hashRecoveryCodes($recoveryCodes),
        ])->save();

        $activityLogger->record($user, 'staff.mfa_enabled', $user, ['method' => 'totp']);
        $this->completeAdminLogin($request, $user);

        return response()
            ->view('auth.admin-mfa', [
                'phase' => 'recovery-codes',
                'secret' => '',
                'provisioningUri' => '',
                'recoveryCodes' => $recoveryCodes,
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function adminMfaChallenge(Request $request): Response|RedirectResponse
    {
        $user = $this->pendingStaff($request);

        if ($user->admin_mfa_confirmed_at === null) {
            return redirect()->route('admin.mfa.setup');
        }

        return response()
            ->view('auth.admin-mfa', [
                'phase' => 'challenge',
                'secret' => '',
                'provisioningUri' => '',
                'recoveryCodes' => [],
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function verifyAdminMfaChallenge(Request $request, AdminMfaService $adminMfa): RedirectResponse
    {
        $request->validate(['code' => ['required', 'string', 'min:6', 'max:32']]);
        $user = $this->pendingStaff($request);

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

        $this->completeAdminLogin($request, $user);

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

    private function pendingStaff(Request $request): User
    {
        $userId = $request->session()->get('admin_mfa.pending_user_id');
        $user = is_numeric($userId) ? User::query()->find($userId) : null;

        abort_unless(
            $user instanceof User
                && in_array($user->role, ['admin', 'creator'], true)
                && $user->is_active
                && $request->session()->get('admin_mfa.security_version') === (int) $user->security_version,
            403,
        );

        return $user;
    }

    private function completeAdminLogin(Request $request, User $user): void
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
}
