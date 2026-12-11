<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateAccountSettingsRequest;
use App\Http\Requests\UpdateSettingsPasswordRequest;
use App\Services\ActivityLogger;
use App\Services\WebPushService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Str;
use Illuminate\View\View;

class SettingsController extends Controller
{
    public function edit(WebPushService $webPush): View
    {
        $user = request()->user();

        return view('pages.settings', [
            'browserPushConfigured' => $webPush->isConfigured(),
            'browserPushPublicKey' => $webPush->publicKey(),
            'mfaEnabled' => $user->admin_mfa_confirmed_at !== null,
            'mfaRequired' => in_array($user->role, ['admin', 'creator'], true),
        ]);
    }

    public function update(UpdateAccountSettingsRequest $request, ActivityLogger $activityLogger): RedirectResponse
    {
        $user = $request->user();
        $data = $request->validated();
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
}
