<?php

namespace App\Http\Controllers;

use App\Services\ActivityLogger;
use App\Services\AdminMfaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AccountMfaController extends Controller
{
    public function begin(Request $request, AdminMfaService $adminMfa): JsonResponse|RedirectResponse
    {
        $request->validate(['current_password' => ['required', 'current_password']]);
        $user = $request->user();

        if ($user->admin_mfa_confirmed_at !== null) {
            return redirect()->route('settings')->with('status', 'Multi-factor authentication is already enabled.');
        }

        $secret = $adminMfa->generateSecret();
        $request->session()->put([
            'account_mfa.setup_user_id' => $user->getKey(),
            'account_mfa.setup_security_version' => (int) $user->security_version,
            'account_mfa.setup_secret' => $secret,
        ]);

        if ($request->expectsJson()) {
            return response()->json([
                'provisioning_uri' => $adminMfa->provisioningUri($user, $secret),
                'secret' => $secret,
            ])->header('Cache-Control', 'no-store, private');
        }

        return redirect()->route('settings.mfa.setup');
    }

    public function setup(Request $request, AdminMfaService $adminMfa): Response|RedirectResponse
    {
        $user = $request->user();
        $secret = $request->session()->get('account_mfa.setup_secret');

        if (
            ! is_string($secret)
            || $request->session()->get('account_mfa.setup_user_id') !== $user->getKey()
            || $request->session()->get('account_mfa.setup_security_version') !== (int) $user->security_version
        ) {
            return redirect()->route('settings');
        }

        return response()
            ->view('auth.admin-mfa', [
                'phase' => 'setup',
                'secret' => $secret,
                'provisioningUri' => $adminMfa->provisioningUri($user, $secret),
                'recoveryCodes' => [],
                'isAccountMfaSetup' => true,
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function confirm(Request $request, AdminMfaService $adminMfa, ActivityLogger $activityLogger): Response
    {
        $request->validate(['code' => ['required', 'digits:6']]);
        $user = $request->user();
        $secret = $request->session()->get('account_mfa.setup_secret');
        $setupUserId = $request->session()->get('account_mfa.setup_user_id');
        $setupSecurityVersion = $request->session()->get('account_mfa.setup_security_version');

        abort_unless(
            is_string($secret)
            && $secret !== ''
            && $setupUserId === $user->getKey()
            && $setupSecurityVersion === (int) $user->security_version
            && $user->admin_mfa_confirmed_at === null,
            403,
        );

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
            'security_version' => (int) $user->security_version + 1,
            'remember_token' => Str::random(60),
        ])->save();
        $request->session()->put('auth.security_version', (int) $user->security_version);
        $request->session()->forget([
            'account_mfa.setup_user_id',
            'account_mfa.setup_security_version',
            'account_mfa.setup_secret',
        ]);
        $activityLogger->record($user, 'account.mfa_enabled', $user, ['method' => 'totp']);

        return response()
            ->view('auth.admin-mfa', [
                'phase' => 'recovery-codes',
                'secret' => '',
                'provisioningUri' => '',
                'recoveryCodes' => $recoveryCodes,
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function disable(Request $request, AdminMfaService $adminMfa, ActivityLogger $activityLogger): RedirectResponse
    {
        $request->validate([
            'current_password' => ['required', 'current_password'],
            'code' => ['required', 'string', 'min:6', 'max:32'],
        ]);

        $user = $request->user();

        if (in_array($user->role, ['admin', 'creator'], true)) {
            abort(403);
        }

        $code = (string) $request->string('code');
        $isValid = preg_match('/^\d{6}$/', $code) === 1
            ? $adminMfa->verifyAndConsumeCode($user, $code)
            : $adminMfa->verifyAndConsumeRecoveryCode($user, $code);

        if (! $isValid) {
            throw ValidationException::withMessages([
                'code' => 'Enter a current authenticator code or an unused recovery code.',
            ]);
        }

        $user->forceFill([
            'admin_mfa_secret' => null,
            'admin_mfa_confirmed_at' => null,
            'admin_mfa_last_counter' => null,
            'admin_mfa_recovery_codes' => null,
            'security_version' => (int) $user->security_version + 1,
            'remember_token' => Str::random(60),
        ])->save();
        $request->session()->put('auth.security_version', (int) $user->security_version);
        $activityLogger->record($user, 'account.mfa_disabled', $user, ['method' => 'totp']);

        return redirect()->route('settings')->with('status', 'Multi-factor authentication has been turned off.');
    }
}
