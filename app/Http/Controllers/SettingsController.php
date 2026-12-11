<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateAccountSettingsRequest;
use App\Http\Requests\UpdateSettingsPasswordRequest;
use App\Services\ActivityLogger;
use App\Services\AdminMfaService;
use App\Services\WebPushService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

class SettingsController extends Controller
{
    public function edit(Request $request, WebPushService $webPush, AdminMfaService $adminMfa): Response
    {
        $user = $request->user();
        $nameParts = $this->splitName($user->name);
        $setupSecret = $request->session()->get('account_mfa.setup_secret');
        $mfaSetupPending = is_string($setupSecret)
            && $request->session()->get('account_mfa.setup_user_id') === $user->getKey()
            && $request->session()->get('account_mfa.setup_security_version') === (int) $user->security_version
            && $user->admin_mfa_confirmed_at === null;

        return response()->view('pages.settings', [
            'browserPushConfigured' => $webPush->isConfigured(),
            'browserPushPublicKey' => $webPush->publicKey(),
            'mfaEnabled' => $user->admin_mfa_confirmed_at !== null,
            'mfaRequired' => in_array($user->role, ['admin', 'creator'], true),
            'nameParts' => $nameParts,
            'mfaSetupPending' => $mfaSetupPending,
            'mfaSetupSecret' => $mfaSetupPending ? $setupSecret : '',
            'mfaSetupUri' => $mfaSetupPending ? $adminMfa->provisioningUri($user, $setupSecret) : '',
        ])->header('Cache-Control', 'no-store, private');
    }

    public function update(UpdateAccountSettingsRequest $request, ActivityLogger $activityLogger): RedirectResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $data['name'] = collect([$data['first_name'], $data['middle_name'] ?? null, $data['last_name']])
            ->filter(fn (?string $part): bool => is_string($part) && trim($part) !== '')
            ->map(fn (string $part): string => trim($part))
            ->implode(' ');
        unset($data['first_name'], $data['middle_name'], $data['last_name']);
        $preferences = array_replace($user->preferences ?? [], $data['preferences'] ?? []);
        if (! in_array($user->role, ['admin', 'creator'], true)) {
            unset($preferences['default_duration_minutes']);
        }
        foreach (['in_app_notifications', 'reservation_updates', 'equipment_updates', 'push_notifications'] as $booleanPreference) {
            if (array_key_exists($booleanPreference, $preferences)) {
                $preferences[$booleanPreference] = filter_var($preferences[$booleanPreference], FILTER_VALIDATE_BOOL);
            }
        }
        unset($data['preferences']);
        $user->update([...$data, 'preferences' => $preferences]);

        $activityLogger->record($user, 'account.settings_updated', $user, ['fields' => array_keys($data)]);

        return back()->with('status', 'Your account settings have been saved.');
    }

    public function updatePassword(UpdateSettingsPasswordRequest $request, ActivityLogger $activityLogger): RedirectResponse
    {
        $user = $request->user();
        $user->forceFill([
            'password' => $request->validated('new_password'),
            'security_version' => (int) $user->security_version + 1,
            'remember_token' => Str::random(60),
        ])->save();
        $request->session()->put('auth.security_version', (int) $user->security_version);
        $activityLogger->record($user, 'account.password_changed', $user);

        return redirect()->route('settings')->with('status', 'Your password has been changed.');
    }

    /** @return array{first: string, middle: string, last: string} */
    private function splitName(string $name): array
    {
        $parts = preg_split('/\s+/', trim($name), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $middleInitialIndex = null;

        foreach ($parts as $index => $part) {
            if ($index > 0 && $index < count($parts) - 1 && preg_match('/^\p{L}\.?$/u', $part) === 1) {
                $middleInitialIndex = $index;
                break;
            }
        }

        if ($middleInitialIndex !== null) {
            return [
                'first' => implode(' ', array_slice($parts, 0, $middleInitialIndex)),
                'middle' => $parts[$middleInitialIndex],
                'last' => implode(' ', array_slice($parts, $middleInitialIndex + 1)),
            ];
        }

        $first = array_shift($parts) ?? '';
        $last = count($parts) > 0 ? array_pop($parts) : '';

        return [
            'first' => $first,
            'middle' => implode(' ', $parts),
            'last' => $last,
        ];
    }
}
